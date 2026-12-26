// The simulated student loop, one step at a time. See README.md.
//   node qa/session.mjs start <app folder> <persona> <out> <desk folder>   serves a copy and the screen until the student leaves
//   node qa/session.mjs triage <out>                                        what to tell the triager
//   node qa/session.mjs file <out> <issues.json>                            files what the triager returned
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  watchFile,
  rmSync,
} from "node:fs";
import { spawn } from "node:child_process";
import { basename, join, resolve } from "node:path";
import {
  here,
  serve,
  copy,
  freePort,
  studentPrompt,
  triagePrompt,
  schema,
} from "./lib.mjs";
import * as issues from "./issues.mjs";
const [, , cmd, a, b, c, d] = process.argv;
if (cmd === "start") {
  const out = resolve(c),
    desk = resolve(d),
    app = out + "/app";
  rmSync(desk, { recursive: true, force: true });
  mkdirSync(desk, { recursive: true });
  mkdirSync(out, { recursive: true });
  copy(resolve(a), app);
  // A catalogue kept elsewhere, so real data never sits in the repo's web folder.
  if (process.env.CROSSING_CATALOGUE)
    copyFileSync(process.env.CROSSING_CATALOGUE, app + "/web/local.json");
  const server = await serve(app),
    port = await freePort();
  writeFileSync(
    desk + "/laptop.mjs",
    `import { writeFileSync } from "node:fs";
const [, , name, json = "{}"] = process.argv;
const r = await (await fetch("http://127.0.0.1:${port}", { method: "POST", body: JSON.stringify({ name, arguments: JSON.parse(json) }) })).json();
for (const c of r.content) if (c.type === "text") console.log(c.text); else { const f = "screen." + (c.mimeType.endsWith("png") ? "png" : "jpg"); writeFileSync(new URL(f, import.meta.url), Buffer.from(c.data, "base64")); console.log("Now open " + f); }
`,
  );
  const { viewport } = JSON.parse(
    readFileSync(join(here, "personas", b + ".json")),
  );
  // Three silly mistakes for tonight, fixed by the run's name so it can be repeated.
  const mistakes = JSON.parse(readFileSync(join(here, "slips.json"), "utf8"));
  let dice = [...basename(out)].reduce(
    (n, ch) => (n * 31 + ch.charCodeAt()) % 99991,
    7,
  );
  const planted = Array.from({ length: 3 }, () => {
    dice = (dice * 16807) % (2 ** 31 - 1);
    return mistakes.splice(dice % mistakes.length, 1)[0];
  });
  writeFileSync(out + "/slips.json", JSON.stringify(planted, null, 1));
  const person = JSON.parse(
    readFileSync(join(here, "personas", b + ".json"), "utf8"),
  );
  person.wrongFile = planted.some((x) => x.wrongFile);
  person.seed = (dice % 100000) + 1;
  writeFileSync(out + "/persona.json", JSON.stringify(person));
  const rules = readFileSync(join(here, "subagent.md"), "utf8")
    .replace("{device}", viewport.width < 768 ? "phone" : "laptop")
    .replace("{size}", viewport.width + "x" + viewport.height)
    .replace("{desk}", desk.replaceAll("\\", "/"));
  writeFileSync(
    desk + "/you.md",
    rules +
      "\nWHO YOU ARE\n" +
      studentPrompt(b) +
      "\nTONIGHT YOU ARE TIRED AND A BIT SILLY\nYou are mostly sensible, but you will also do these, each once, when the moment fits. You do not know they are mistakes until something shows you. If the moment never comes, let it go.\n" +
      planted.map((x) => "- " + x.do).join("\n") +
      "\nNow and then you also misread a label or press something on a whim.\n" +
      "\nBegin with look. When you have used leave, reply with one sentence.",
  );
  const p = spawn(
    process.execPath,
    [
      join(here, "desk.mjs"),
      "serve",
      server.url,
      out + "/persona.json",
      out,
      port,
    ],
    { stdio: "inherit", windowsHide: true },
  );
  const stop = () => {
    p.kill();
    server.stop();
    process.exit();
  };
  p.on("exit", stop);
  watchFile(
    out + "/exit.json",
    { interval: 1000 },
    (now) => now.size && setTimeout(stop, 3000),
  );
} else if (cmd === "triage") {
  console.log(
    readFileSync(join(here, "triage.md"), "utf8") +
      "\nReply with only JSON matching this schema:\n" +
      JSON.stringify(schema) +
      "\n\n" +
      triagePrompt(resolve(a)),
  );
} else if (cmd === "file") {
  console.log(
    issues
      .record(
        JSON.parse(readFileSync(b, "utf8")).issues,
        a.replaceAll("\\", "/").split("/").slice(-2).join("/"),
      )
      .join(" "),
  );
} else console.log("start, triage or file");
