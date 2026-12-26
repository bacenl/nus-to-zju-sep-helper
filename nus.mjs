import { readFileSync, writeFileSync } from "node:fs";
const year = process.argv[2] || "2026-2027";
if (!/^\d{4}-\d{4}$/.test(year)) throw Error("Use YYYY-YYYY");
const data = process.argv[3]
  ? JSON.parse(readFileSync(process.argv[3]))
  : await fetch("https://api.nusmods.com/v2/" + year + "/moduleInfo.json").then(
      (r) => {
        if (!r.ok) throw Error(r.status);
        return r.json();
      },
    );
const courses = data
  .filter((m) => m.semesterData?.length)
  .map(
    ({
      moduleCode: code,
      title,
      description,
      prerequisite,
      preclusion,
      moduleCredit: units,
    }) => ({ code, title, description, prerequisite, preclusion, units }),
  );
if (!courses.length || courses.some((m) => !m.code || !m.title))
  throw Error("Unexpected NUSMods format");
writeFileSync("web/nus.json", JSON.stringify({ year, courses }));
console.log(courses.length, "offered courses");
