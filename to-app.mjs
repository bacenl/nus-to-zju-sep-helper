// Turns course-data/catalogue.json into the courses file of its own semester,
// such as web/semesters/2026-2027-2/local.json. The planner loads it from there.
//
//   node to-app.mjs                 convert the latest finished collection
//   node to-app.mjs --from x.jsonl  convert saved progress, e.g. after a stopped run
//   node to-app.mjs --out y.json    write somewhere else
//
// Works offline. Git ignores every local.json.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";
import { parseTime } from "./web/core.mjs";
import { idOf } from "./web/semesters.mjs";
import { addSemester, writeList } from "./semesters.mjs";

// A few classes list a term twice, like "春夏,夏".
const seasonsOf = (term) =>
  [..."秋冬春夏"].filter((s) => term.includes(s)).join("") || term;
const line = (s) => s.replace(/\n/g, "；");

// The planner reads the long text as lines under ZJU's own headings.
function outline(c) {
  const d = c.details;
  if (!d || !(d.summaryZh || d.summaryEn || d.syllabusZh || d.syllabusEn))
    return undefined;
  return [
    d.zh,
    "课程代码",
    d.code,
    "课程英文名称",
    d.en,
    "开课学院",
    d.department,
    "学分",
    d.credits,
    "周学时",
    d.weeklyHours,
    "课程归属",
    d.category,
    "预修要求",
    d.prerequisites,
    "课程简介",
    d.summaryZh,
    "教学大纲",
    d.syllabusZh,
    "英文课程简介",
    d.summaryEn,
    "英文教学大纲",
    d.syllabusEn,
  ]
    .filter(Boolean)
    .join("\n");
}

export function toApp({ year, semester, date, courses }) {
  const seasons = new Set(
    courses.flatMap((c) => c.classes.flatMap((k) => [...k.term])),
  );
  const label = [..."秋冬春夏"].filter((s) => seasons.has(s)).join("");
  return {
    year,
    // Fall back to the portal's number, where 1 is autumn/winter.
    semester: label || (String(semester) === "1" ? "秋冬" : "春夏"),
    date: date.slice(0, 10),
    courses: courses.map((c) => ({
      code: c.code,
      old: c.old,
      zh: c.zh,
      title: c.details?.en || undefined,
      credit: Number(c.credits) || 0,
      weeklyHours: c.weeklyHours,
      requires: c.requires,
      prerequisites: c.details?.prerequisites || undefined,
      department: c.department,
      type: c.type,
      group: c.group || undefined,
      tag: c.tag || undefined,
      outline: outline(c),
      sections: c.classes.map((k) => ({
        teacher: line(k.teacher),
        term: seasonsOf(k.term),
        raw: line(k.time),
        room: line(k.room),
        exam: line(k.exam),
        // An unusual time stays unscheduled, with its original text in raw.
        meetings: parseTime(k.time),
        teachingMode: k.teachingMode,
        format: k.format,
        audience: k.audience,
        international: k.international,
        places: k.places,
        textbook: k.textbook,
      })),
    })),
  };
}

function main(args) {
  const option = (name) => {
    const i = args.indexOf(name);
    return i < 0 ? undefined : args[i + 1];
  };
  const from = option("--from") || "course-data/catalogue.json";
  const source = readFileSync(from, "utf8");
  let data;
  if (from.endsWith(".jsonl")) {
    const [, year, semester] =
      basename(from).match(/^(\d{4}-\d{4})-(\d)\.jsonl$/) || [];
    if (!year) throw Error("Expected a name like 2026-2027-2.jsonl");
    const byCode = new Map();
    for (const row of source.split("\n")) {
      try {
        const c = JSON.parse(row);
        byCode.set(c.code, c);
      } catch {} // blank or cut-off line
    }
    const courses = [...byCode.values()];
    const date = courses.at(-1)?.collected;
    data = { year, semester, date, courses };
  } else data = JSON.parse(source);
  if (!data.courses.length) throw Error("No courses in " + from);
  const app = toApp(data);
  const id = idOf(app);
  const out = option("--out") || `web/semesters/${id}/local.json`;
  if (!option("--out")) {
    if (addSemester(id))
      console.log(
        `New semester. Add its dates to web/semesters/${id}/calendar.json`,
      );
    writeList();
  }
  if (existsSync(out)) renameSync(out, `course-data/${id}.previous.json`);
  writeFileSync(out, JSON.stringify(app));
  const classes = app.courses.flatMap((c) => c.sections);
  console.log(
    `${app.courses.length} courses and ${classes.length} classes for ${app.year} ${app.semester} written to ${out}`,
  );
  const odd = classes.filter((s) => s.raw && !s.meetings.length);
  console.log(
    `${classes.filter((s) => !s.raw).length} classes have no time, ${odd.length} have a time the planner cannot place`,
  );
  for (const raw of [...new Set(odd.map((s) => s.raw))].slice(0, 10))
    console.log("  " + raw);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  main(process.argv.slice(2));
