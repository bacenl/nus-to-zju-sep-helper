// Builds the folder that becomes the public web page, and stops if anything is wrong.
// The "Publish page" action runs it. It is safe to run here too, and publishes nothing.
//
//   node scripts/nus.mjs 2026-2027
//   node scripts/page.mjs            builds scratch/page
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

const OUT = "scratch/page";
// Downloaded by scripts/nus.mjs, so Git doesn't have them.
const MADE = ["nus.json", "nusabout.json"];
// Tools for the maintainer. They only ever load on their own computer.
const OWN = ["debug.mjs", "design.mjs"];

// A copy of the repository sends feedback to itself. Everything else stays.
export const settings = (config, repo) => (repo ? { ...config, repo } : config);

// What is wrong with the page. `files` are its paths and `read` gives one as text.
export function pageProblems(files, read, tracked) {
  const found = [];
  const json = (name) => {
    try {
      return JSON.parse(read(name));
    } catch {
      found.push(name + ": missing or damaged");
      return {};
    }
  };
  const config = json("config.json");
  if (!/^[\w.-]+\/[\w.-]+$/.test(config.repo ?? ""))
    found.push("config.json: repo should look like owner/name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.syllabusFrom ?? ""))
    found.push("config.json: syllabusFrom should be an email address");
  // The chat works only if the page is also allowed to talk to it.
  if (
    config.chat &&
    (!/^https:\/\/[\w.-]+$/.test(config.chat) ||
      !read("index.html").includes(config.chat))
  )
    found.push("config.json: chat should be an address index.html allows");
  const { year } = json("pilot.json");
  const nus = json("nus.json");
  if (!nus.courses?.length || nus.year !== year)
    found.push(`nus.json: needs the NUS modules for ${year}`);
  json("nusabout.json");
  if (!files.includes("index.html")) found.push("index.html: missing");
  else if (/<html[^>]*data-debug/.test(read("index.html")))
    found.push("index.html: debug is on");
  const allowed = new Set([...tracked, ...MADE]);
  for (const name of files)
    if (
      !allowed.has(name) ||
      OWN.includes(name) ||
      /(^|\/)\.|local\.json$|test/i.test(name)
    )
      found.push(name + ": should not be on the page");
  return found;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  // Only files in Git, so nothing private lying in web/ can come along.
  const tracked = execFileSync("git", ["ls-files", "-z", "web"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean)
    .map((name) => name.slice("web/".length));
  rmSync(OUT, { recursive: true, force: true });
  for (const name of [...tracked, ...MADE]) {
    if (OWN.includes(name)) continue;
    mkdirSync(dirname(`${OUT}/${name}`), { recursive: true });
    cpSync(`web/${name}`, `${OUT}/${name}`);
  }
  const config = JSON.parse(readFileSync("web/config.json", "utf8"));
  writeFileSync(
    OUT + "/config.json",
    JSON.stringify(settings(config, process.env.GITHUB_REPOSITORY)),
  );
  const files = readdirSync(OUT, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) =>
      `${f.parentPath}/${f.name}`.replaceAll("\\", "/").slice(OUT.length + 1),
    );
  const found = pageProblems(
    files,
    (name) => readFileSync(`${OUT}/${name}`, "utf8"),
    tracked,
  );
  if (found.length) {
    console.error(found.join("\n"));
    process.exitCode = 1;
  } else console.log(files.length + " files ready in " + OUT);
}
