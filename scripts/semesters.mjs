// Checks every semester and lists them for the app. See docs/semesters.md.
//
//   node scripts/semesters.mjs               check everything and update the list
//   node scripts/semesters.mjs 2027-2028-2   start a new semester, then do the same
//
// The last digit is 1 for autumn and winter, 2 for spring and summer.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { pathToFileURL } from "node:url";
import { calendarProblems, idOf, semester } from "../web/semesters.mjs";

const ROOT = "web/semesters";
export const listSemesters = (root = ROOT) =>
  readdirSync(root, { withFileTypes: true })
    .filter((f) => f.isDirectory())
    .map((f) => f.name)
    .sort()
    .reverse();

// An empty calendar that says so, for someone to fill in.
export function addSemester(id, root = ROOT) {
  if (!semester(id))
    throw Error(
      `"${id}" should look like 2027-2028-1 (autumn and winter) or 2027-2028-2 (spring and summer)`,
    );
  const path = `${root}/${id}/calendar.json`;
  if (existsSync(path)) return false;
  mkdirSync(`${root}/${id}`, { recursive: true });
  const empty = {
    terms: [],
    sources: [
      {
        from: "ZJU",
        title: "浙大校历",
        url: "https://ugrs.zju.edu.cn/28218/list.htm",
        checked: new Date().toISOString().slice(0, 10),
        note: "Nobody has added ZJU's dates for this semester yet. Check the link for its calendar.",
        events: [],
      },
    ],
  };
  writeFileSync(path, JSON.stringify(empty, null, 2) + "\n");
  return true;
}
export function check(root = ROOT) {
  const found = [];
  for (const id of listSemesters(root)) {
    const say = (file, text) => found.push(`${root}/${id}/${file}: ${text}`);
    try {
      const calendar = JSON.parse(
        readFileSync(`${root}/${id}/calendar.json`, "utf8"),
      );
      for (const p of calendarProblems(id, calendar)) say("calendar.json", p);
    } catch (e) {
      say("calendar.json", e.message);
    }
    for (const file of ["courses.json", "local.json"]) {
      if (!existsSync(`${root}/${id}/${file}`)) continue;
      try {
        const data = JSON.parse(readFileSync(`${root}/${id}/${file}`, "utf8"));
        if (!data.courses?.length) say(file, "has no courses");
        else if (idOf(data) !== id)
          say(file, `holds ${data.year} ${data.semester}, not this semester`);
      } catch (e) {
        say(file, e.message);
      }
    }
  }
  return found;
}
export const writeList = (root = ROOT) =>
  writeFileSync(
    `${root}/index.json`,
    JSON.stringify(listSemesters(root), null, 2) + "\n",
  );

function main([id]) {
  if (id)
    console.log(
      addSemester(id)
        ? `Created ${ROOT}/${id}/calendar.json. Add the dates and where they came from.`
        : `${id} already exists.`,
    );
  const found = check();
  if (found.length) {
    console.error(found.join("\n"));
    process.exitCode = 1;
    return;
  }
  writeList();
  for (const id of listSemesters()) {
    const has = (file) => existsSync(`${ROOT}/${id}/${file}`);
    const { sources } = JSON.parse(
      readFileSync(`${ROOT}/${id}/calendar.json`, "utf8"),
    );
    const zju = sources.some((x) => x.from === "ZJU" && x.events.length);
    console.log(
      `${id}  ${semester(id).name}: ZJU calendar ${zju ? "added" : "missing"}, ${
        has("local.json")
          ? "courses on this computer"
          : has("courses.json")
            ? "courses included"
            : "no courses in this folder"
      }`,
    );
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  main(process.argv.slice(2));
