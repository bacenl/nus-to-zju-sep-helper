import assert from "node:assert/strict";
import test from "node:test";
import { backupsFor } from "../web/backup.mjs";

const at = (day, start) => ({
  term: "春夏",
  meetings: [{ day, start, end: start + 1 }],
});
const make = (title, sections, department = "CS") => ({
  code: title,
  title,
  zh: title,
  department,
  sections,
});
const pick = make("Computer Networks", [at(0, 1), at(1, 1), at(2, 1)]);
const courses = [
  pick,
  make("Network Security", [at(3, 1)]),
  make("Data Communications", [at(2, 1), at(3, 3)]),
  make("Wireless Networks", [at(2, 1)]),
  make("Mobile Networks", [{ term: "春夏", meetings: [] }]),
  make("Tea Culture", [at(3, 1)]),
];
const run = (extra = {}) =>
  backupsFor({
    course: pick,
    section: 0,
    others: [at(2, 1)],
    courses,
    sectionsOf: (c) => c.sections,
    modules: (c) =>
      /Computer Networks|Data/.test(c.title) ? ["CS2105"] : [],
    ...extra,
  }).map((x) => [x.course.title, x.section]);

test("offers other classes first, then similar courses that fit", () => {
  assert.deepEqual(run(), [
    ["Computer Networks", 1],
    ["Data Communications", 1],
    ["Network Security", 0],
  ]);
  const all = run({ others: [] }).map(([title]) => title);
  assert(all.includes("Wireless Networks"));
  assert(!all.includes("Tea Culture"));
});
