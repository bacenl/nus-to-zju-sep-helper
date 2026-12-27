import { readFileSync, writeFileSync, existsSync, renameSync } from "node:fs";
import { completed } from "../web/core.mjs";
const { year, courses } = JSON.parse(readFileSync("web/nus.json"));
const path = "web/trees.json";
const stored = existsSync(path) ? JSON.parse(readFileSync(path)) : {};
const trees = stored.year === year ? stored.trees : {};
const codes = completed(process.argv.slice(2).join(" "));
if (!codes.length || codes.length > 25)
  throw Error("Specify 1 to 25 target codes");
for (const code of codes) {
  if (Object.hasOwn(trees, code) || !courses.some((m) => m.code === code))
    continue;
  const r = await fetch(
    "https://api.nusmods.com/v2/" + year + "/modules/" + code + ".json",
    { signal: AbortSignal.timeout(20000) },
  );
  if (!r.ok) throw Error(code + " " + r.status);
  const m = await r.json();
  if (m.moduleCode !== code) throw Error("Unexpected module");
  trees[code] = m.prereqTree ?? null;
  writeFileSync(path + ".tmp", JSON.stringify({ year, trees }, null, 2));
  renameSync(path + ".tmp", path);
  console.log(code, trees[code] ? "tree" : "no structured rules");
  await new Promise((r) => setTimeout(r, 650));
}
