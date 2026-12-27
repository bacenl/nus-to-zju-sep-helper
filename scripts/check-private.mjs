// Fails when a file that Git would publish looks private. Prints where, never what.
//   node scripts/check-private.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const FILES =
  /(^|\/)(course-data|data|scratch|\.playwright-mcp|\.crossing|profile)\/|(^|\/)([^/]*\.?local\.json|chatgpt\.json|cookies[^/]*|\.env[^/]*)$|\.(har|jsonl|pdf|log|pem|key)$/i;
const TEXT = {
  "email address": /[\w.+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}/i,
  "home folder path": /[a-z]:[\\/]+users[\\/]+\w|\/(home|Users)\/\w/i,
  "NUS student or staff number": /\b(A\d{7}[A-Z]|[EN]\d{7})\b/i,
  "ZJU student number": /(?<![\w.])[1-3]\d{9}(?!\w)/,
  "Chinese phone or ID number": /(?<!\w)(1[3-9]\d{9}|\d{17}[\dX])(?!\w)/i,
  "token or key":
    /\b(sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|eyJ[\w-]{16,}\.)|-----BEGIN [A-Z ]*PRIVATE KEY|(JSESSIONID|iPlanetDirectoryPro)=\w/,
};
// ZJU's public address for syllabuses, which the app shows to students.
const PUBLIC = JSON.parse(
  readFileSync(new URL("../web/config.json", import.meta.url), "utf8"),
).syllabusFrom;
const REFERENCES =
  /https?:\/\/[^\s"\\]+|ISBN[\s\w:：\-–—?？]*|PLoS[^\\]*|doi:\S+|(courseHome\/|seid=|[A-Z]{3,5}-)\d+/gi;
export function problems(name, text) {
  const found = FILES.test(name) ? [name + ": private or generated file"] : [];
  // Package checksums look like random keys.
  if (name === "package-lock.json") return found;
  // Course outlines are full of links and book numbers that look like IDs.
  const outlines = /(^|\/)outlines\.json$/.test(name);
  text.split("\n").forEach((raw, i) => {
    const all =
      PUBLIC && name === "web/config.json" ? raw.replace(PUBLIC, "") : raw;
    const line = outlines
      ? all.replaceAll("\\n", " ").replace(REFERENCES, " ")
      : all;
    for (const [what, pattern] of Object.entries(TEXT))
      if (pattern.test(line)) found.push(`${name}:${i + 1}: ${what}`);
  });
  return found;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
  const names = git("ls-files", "-z", "-co", "--exclude-standard")
    .split("\0")
    .filter((name) => name && existsSync(name));
  const found = names.flatMap((name) =>
    problems(name, readFileSync(name, "utf8")),
  );
  // Every commit carries its author's address.
  const authors = git("log", "--all", "--format=%ae%n%ce").split("\n");
  if (authors.some((a) => a && !/@(users\.noreply\.)?github\.com$/.test(a)))
    found.push("commit history: personal email address");
  if (found.length) {
    console.error(found.join("\n"));
    process.exitCode = 1;
  } else console.log(names.length + " files checked, nothing private found");
}
