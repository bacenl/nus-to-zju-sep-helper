// Turns course-data/catalogue.json into the courses file of its own semester,
// such as web/semesters/2026-2027-2/local.json. The planner loads it from there.
//
//   node scripts/to-app.mjs                 convert the latest finished collection
//   node scripts/to-app.mjs --from x.jsonl  convert saved progress, e.g. after a stopped run
//   node scripts/to-app.mjs --out y.json    write somewhere else
//   node scripts/to-app.mjs --share         write the copy that goes in Git, for everyone
//
// Works offline. Git ignores every local.json. The shared copy is courses.json and
// outlines.json. The long outlines are apart so that the page can open first.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";
import { decode } from "./collect.mjs";
import { parseTime } from "../web/core.mjs";
import { idOf } from "../web/semesters.mjs";
import { writeComponents } from "./components.mjs";
import { addSemester, writeList } from "./semesters.mjs";

// A few classes list a term twice, like "春夏,夏".
const seasonsOf = (term) =>
  [..."秋冬春夏"].filter((s) => term.includes(s)).join("") || term;
const line = (s) => s.replace(/\n/g, "；");

// Some syllabuses list a teacher's phone, email or staff number, or the password of
// a shared account. Students can still see those on ZJU's own page, so leave them out
// of a file that may be shared.
export const withoutContacts = (text) =>
  text
    .replace(/[\w.+-]+\s?@\s?[\w-]+(?:\.[\w-]+)+/g, "[email removed]")
    .replace(
      /((?:电话|手机|微信|QQ(?!\.com)|Tel|Phone|Mobile)[^\d\n]{0,12})\+?\d[\d\s()（）-]{4,}\d/gi,
      "$1[number removed]",
    )
    .replace(/(?<!\d)0571[- ]?\d{7,8}(?!\d)/g, "[number removed]")
    .replace(/(?<!\d)1[3-9]\d[- ]?\d{4}[- ]?\d{4}(?!\d)/g, "[number removed]")
    // A seven digit staff number right after a name.
    .replace(/([\u4e00-\u9fa5]{2,4}\s?)\d{7}(?!\d)/g, "$1[number removed]")
    // Block ciphers are 分组密码, and book titles have 密码 before Chinese words.
    .replace(
      /(?<!分组)((?:密码|口令|password|passwd|pwd|提取码|访问码|token)(?:均为|都是|为|是)?\s*[:：=]\s*)[a-z\d][^\s；;，,。）)]*/gi,
      "$1[removed]",
    );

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
    .map((s) => withoutContacts(decode(s)))
    .join("\n");
}

// One course per line, so that Git shows which courses an update changed.
const byLine = ({ courses, ...about }) =>
  JSON.stringify({ ...about, courses: [] }).slice(0, -2) +
  "\n" +
  courses.map((c) => JSON.stringify(c)).join(",\n") +
  "\n]}\n";
export function shared(app) {
  return {
    "courses.json": byLine({
      ...app,
      courses: app.courses.map(({ outline, ...c }) => c),
    }),
    "outlines.json":
      "{\n" +
      app.courses
        .filter((c) => c.outline)
        .map((c) => JSON.stringify(c.code) + ":" + JSON.stringify(c.outline))
        .join(",\n") +
      "\n}\n",
  };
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
      zh: c.zh.trim(),
      title: c.details?.en || undefined,
      credit: Number(c.credits) || 0,
      weeklyHours: c.weeklyHours,
      // The portal only says the box is filled in, and some say "none".
      requires:
        c.requires &&
        !/^(无|没有|none|no)[。.]?$/i.test(
          (c.details?.prerequisites || "").trim(),
        ),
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
  if (args.includes("--share")) {
    addSemester(id);
    writeList();
    for (const [name, text] of Object.entries(shared(app)))
      writeFileSync(`web/semesters/${id}/${name}`, text);
    // Hours and weightages for the EduRec helper, read from the outlines just written.
    writeComponents(id);
    console.log(
      `${app.courses.length} courses written to web/semesters/${id}. Run scripts/check-private.mjs before you commit them.`,
    );
    return;
  }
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
