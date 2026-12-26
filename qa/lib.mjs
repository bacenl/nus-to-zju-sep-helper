// Shared pieces of the simulated student loop.
import { spawn } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  existsSync,
} from "node:fs";
import { createServer } from "node:net";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as issues from "./issues.mjs";
export const here = dirname(fileURLToPath(import.meta.url));
export const freePort = () =>
  new Promise((r) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => r(port));
    });
  });
export async function serve(app) {
  const port = await freePort();
  // Its own data folder keeps the student's feedback out of the real file, and its own home keeps it away from the owner's ChatGPT sign-in.
  const p = spawn(process.execPath, ["server.mjs"], {
    cwd: app,
    windowsHide: true,
    env: {
      ...process.env,
      PORT: port,
      CROSSING_DATA: app + "-data",
      CROSSING_HOME: app + "-home",
      CROSSING_AUTH_URL: "http://127.0.0.1:9",
      CROSSING_API_URL: "http://127.0.0.1:9",
    },
  });
  const url = "http://127.0.0.1:" + port + "/";
  for (let i = 0; i < 50; i++) {
    if (
      await fetch(url).then(
        (r) => r.ok,
        () => false,
      )
    )
      return { url, stop: () => p.kill() };
    await new Promise((r) => setTimeout(r, 100));
  }
  p.kill();
  throw Error("App did not start");
}
export const read = (f) => (existsSync(f) ? readFileSync(f, "utf8") : "");
export const story = (out) =>
  read(out + "/trace.jsonl")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .map((s) =>
      s.kind === "step"
        ? `#${s.step} ${s.at} (+${s.cost}s) ${s.tool} ${JSON.stringify({ x: s.x, y: s.y, text: s.text, key: s.key, option: s.option, direction: s.direction })} — "${s.thought}"${s.planted ? " | planted slip: " + s.planted : ""}${s.note ? " | screen: " + s.note : ""}${s.notices?.length ? " | " + s.notices.join(" ") : ""}`
        : `[${s.kind}] ${s.error || ""}`,
    )
    .join("\n");
export const schema = {
  type: "object",
  required: ["summary", "issues", "noise"],
  properties: {
    summary: { type: "string" },
    noise: { type: "array", items: { type: "string" } },
    issues: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        required: [
          "existing",
          "title",
          "kind",
          "problem",
          "steps",
          "quote",
          "suggestion",
          "check",
        ],
        properties: {
          existing: { type: ["string", "null"] },
          title: { type: "string" },
          kind: { enum: ["blocker", "friction", "idea"] },
          problem: { type: "string" },
          steps: { type: "array", items: { type: "integer" } },
          quote: { type: "string" },
          suggestion: { type: "string" },
          check: { type: "string" },
        },
      },
    },
  },
};
// Only what the app needs. Never private data, sessions or git history.
const skip =
  /^(\.git|\.claude|\.crossing|\.playwright-mcp|node_modules|qa|scratch|data|course-data|modules\.json|\.env.*)$/;
export function copy(from, to) {
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(from))
    if (!skip.test(f)) cpSync(join(from, f), join(to, f), { recursive: true });
}
export const studentPrompt = (name) => {
  const who = JSON.parse(readFileSync(join(here, "personas", name + ".json")));
  who.device = who.viewport.width < 768 ? "phone" : "laptop";
  // A student who has used the app before brings an opening and saved answers.
  who.opening ??= `It is late evening. Your friend sent you a link and said "use this for the exchange thing". You have just opened it on your ${who.device}. Nobody has told you what the site is or how it works.`;
  return readFileSync(join(here, "student.md"), "utf8").replace(
    /\{(\w+)\}/g,
    (_, k) => who[k],
  );
};
export const triagePrompt = (out) => {
  const open =
    issues
      .all()
      .filter((i) => i.status !== "wontfix")
      .map((i) => `${i.id} [${i.status}] ${i.title}`)
      .join("\n") || "none";
  return `Known issues:\n${open}\n\nMetrics:\n${read(out + "/metrics.json")}\n\nParting words:\n${read(out + "/exit.json") || "none, the session was cut off"}\n\nPlanted mistakes, which the student was told to make:\n${read(out + "/slips.json") || "none"}\n\nTrace:\n${story(out)}`;
};
