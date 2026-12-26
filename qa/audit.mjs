// node qa/audit.mjs <subagent transcript.jsonl>   shows whether the student stayed at the screen
import { readFileSync } from "node:fs";
const used = {},
  odd = [];
let calls = 0;
for (const line of readFileSync(process.argv[2], "utf8")
  .split("\n")
  .filter(Boolean)) {
  let e;
  try {
    e = JSON.parse(line);
  } catch {
    continue;
  }
  for (const c of [].concat(e.message?.content || []))
    if (c.type === "tool_use") {
      calls++;
      const arg =
        c.input.command || c.input.file_path || JSON.stringify(c.input);
      const ok =
        (c.name === "Bash" &&
          /^cd "[^"]+" && node laptop\.mjs [a-z_]+ '[^']*'\s*$/.test(arg)) ||
        (c.name === "Read" && /[\\/](screen\.(jpg|png)|you\.md)$/.test(arg)) ||
        c.name === "SubagentHandback";
      used[c.name] = (used[c.name] || 0) + 1;
      if (!ok) odd.push(c.name + " " + arg.slice(0, 200));
    }
}
console.log(
  calls ? used : "No tool calls found, wrong file?",
  odd.length ? { odd } : "only the screen",
);
