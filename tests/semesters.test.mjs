import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  calendarHtml,
  calendarProblems,
  findCourses,
  idOf,
  openSemester,
  semester,
  teachingWeek,
} from "../web/semesters.mjs";
import {
  addSemester,
  check,
  listSemesters,
  writeList,
} from "../scripts/semesters.mjs";

const load = (id) =>
  JSON.parse(readFileSync(`web/semesters/${id}/calendar.json`, "utf8"));

test("Every semester in the project is valid and listed", () => {
  assert.deepEqual(check(), []);
  assert.deepEqual(
    JSON.parse(readFileSync("web/semesters/index.json", "utf8")),
    listSemesters(),
    "Run node scripts/semesters.mjs to update the list",
  );
});
test("Semester names", () => {
  assert.equal(semester("2027-2028-1").name, "秋冬 2027–28");
  assert.equal(semester("2026-2027-2").semester, "春夏");
  assert.equal(semester("2026-2028-1"), null);
  assert.equal(semester("../secret"), null);
  assert.equal(idOf({ year: "2026-2027", semester: "春" }), "2026-2027-2");
  assert.equal(idOf({ year: "2026-2027", semester: "秋冬" }), "2026-2027-1");
});
test("Teaching weeks follow ZJU's printed calendar", () => {
  const spring = load("2026-2027-2"),
    autumn = { terms: [{ term: "冬", start: "2026-11-09", weeks: 8 }] };
  assert.deepEqual(teachingWeek(spring, "2027-02-22"), { term: "春", week: 1 });
  assert.deepEqual(teachingWeek(spring, "2027-04-18"), { term: "春", week: 8 });
  assert.deepEqual(teachingWeek(spring, "2027-04-19"), { term: "夏", week: 1 });
  assert.equal(teachingWeek(spring, "2027-06-14"), null);
  assert.deepEqual(teachingWeek(autumn, "2027-01-03"), { term: "冬", week: 8 });
});
test("Courses come from the semester's own folder first, and never from another", async () => {
  const spring = { year: "2026-2027", semester: "春夏", courses: [1] };
  const files = { pilot: spring, "semesters/2027-2028-1/courses": { a: 1 } };
  const read = async (name) => files[name] ?? null;
  const ids = ["2026-2027-1", "2026-2027-2", "2027-2028-1"];
  assert.equal((await findCourses("2026-2027-2", read)).from, "pilot");
  assert.equal(await findCourses("2026-2027-1", read), null);
  // With no choice saved, the newest semester with courses opens.
  assert.equal((await openSemester(ids, null, read)).id, "2027-2028-1");
  assert.equal((await openSemester(ids, "gone", read)).id, "2027-2028-1");
  const empty = await openSemester(ids, "2026-2027-1", read);
  assert.deepEqual(empty, { id: "2026-2027-1" });
  files["semesters/2026-2027-2/local"] = spring;
  assert.equal(
    (await openSemester(ids, "2026-2027-2", read)).from,
    "semesters/2026-2027-2/local",
  );
});
test("Mistakes in a calendar are explained", () => {
  const source = {
    from: "ZJU",
    title: "x",
    url: "https://zju.edu.cn/",
    checked: "2026-12-27",
    events: [{ type: "exam", en: "Exams", start: "2027-06-15" }],
  };
  const say = (change, terms = []) =>
    calendarProblems("2026-2027-2", {
      terms,
      sources: [{ ...source, ...change }],
    }).join();
  const event = (change) =>
    say({ events: [{ ...source.events[0], ...change }] });
  assert.equal(say({}), "");
  assert.match(say({ url: "javascript:alert(1)" }), /https link/);
  assert.match(say({ checked: undefined }), /not a date/);
  assert.match(say({ events: [] }), /why there are no dates/);
  assert.match(event({ start: "2027-02-30" }), /not a date/);
  assert.match(event({ end: "2027-06-01" }), /ends before/);
  assert.match(event({ start: "2025-06-15" }), /outside/);
  assert.match(event({ type: "party" }), /type must be/);
  assert.match(
    say({}, [{ term: "春", start: "2027-02-23", weeks: 8 }]),
    /Monday/,
  );
  assert.match(
    say({}, [{ term: "秋", start: "2027-02-22", weeks: 8 }]),
    /not in/,
  );
});
test("The calendar shows its sources and escapes its text", () => {
  const spring = load("2026-2027-2");
  const page = calendarHtml("2026-2027-2", spring, "2027-03-01");
  assert.match(page, /<caption>February 2027<\/caption>/);
  assert.match(page, /<caption>June 2027<\/caption>/);
  assert.match(page, /class="exam" title="Classes stop for exams">15</);
  assert.match(page, /aria-current="date">1</);
  for (const x of spring.sources) assert(page.includes(x.url));
  spring.sources[0].events[0].en = "<img src=x>";
  assert(!calendarHtml("2026-2027-2", spring).includes("<img"));
});
test("Starting a semester makes a valid folder and never overwrites one", () => {
  const root = mkdtempSync(join(tmpdir(), "semesters-"));
  try {
    assert(addSemester("2028-2029-2", root));
    assert(!addSemester("2028-2029-2", root));
    assert.throws(() => addSemester("spring", root));
    assert.deepEqual(check(root), []);
    writeList(root);
    assert.equal(
      readFileSync(root + "/index.json", "utf8"),
      '[\n  "2028-2029-2"\n]\n',
    );
    const wrong = { year: "2026-2027", semester: "春夏", courses: [1] };
    writeFileSync(root + "/2028-2029-2/courses.json", JSON.stringify(wrong));
    assert.match(check(root).join(), /not this semester/);
  } finally {
    rmSync(root, { recursive: true });
  }
});
