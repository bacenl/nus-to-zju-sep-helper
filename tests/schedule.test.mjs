import test from "node:test";
import assert from "node:assert/strict";
import { allowed, cook } from "../web/schedule.mjs";
const s = (term, day, start, end, room) => ({
  term,
  room,
  meetings: [{ day, start, end }],
});
const c = (code, ...sections) => ({ code, sections });
const run = (args, limits, how) =>
  cook({ sectionsOf: (x) => x.sections, ...args }, limits, how);
const codes = (plan) => Object.keys(plan.sections).sort().join();
const sections = ({ plans }) => plans.map((p) => p.sections);

test("must-haves are in every week, and never clash", () => {
  const a = c("A", s("春夏", 0, 1, 2), s("春夏", 4, 6, 8)),
    b = c("B", s("春", 0, 2, 3));
  assert.deepEqual(sections(run({ courses: [a, b], starred: ["A", "B"] })), [
    { A: 1, B: 0 },
  ]);
});
test("different halves of the semester do not clash", () =>
  assert.equal(
    run({
      courses: [c("A", s("春", 0, 1, 2)), c("B", s("夏", 0, 1, 2))],
      starred: ["A", "B"],
    }).total,
    1,
  ));
test("fills up to the most courses asked for", () => {
  const courses = [
    c("A", s("春", 0, 1, 2)),
    c("X", s("春", 0, 2, 3)),
    c("Y", s("春", 1, 1, 2)),
    c("Z", s("春", 2, 1, 2)),
  ];
  const weeks = (max) =>
    run({ courses, starred: ["A"], max }).plans.map(codes).sort();
  assert.deepEqual(weeks(2), ["A,Y", "A,Z"]);
  assert.deepEqual(weeks(3), ["A,Y,Z"]);
  // X always clashes with A, so four courses can't fit and three are shown.
  assert.deepEqual(weeks(4), ["A,Y,Z"]);
  assert.deepEqual(run({ courses: [] }).plans, []);
});
test("days off, hours and a chosen class are strict", () => {
  const a = c("A", s("春", 0, 1, 2), s("春", 1, 6, 7), s("春", 2, 11, 12));
  const only = { courses: [a], starred: ["A"] };
  assert.deepEqual(sections(run(only, { free: [0] })), [{ A: 1 }, { A: 2 }]);
  assert.deepEqual(sections(run(only, { from: 3, to: 10 })), [{ A: 1 }]);
  assert.deepEqual(sections(run({ ...only, pins: { A: 2 } })), [{ A: 2 }]);
  assert.deepEqual(allowed(a.sections, { free: [1] }, 1), []);
});
test("says which one choice is in the way", () => {
  const a = c("A", s("春", 0, 1, 2)),
    b = c("B", s("春", 1, 1, 2), s("春", 0, 1, 2));
  const both = { courses: [a, b], starred: ["A", "B"] };
  assert.deepEqual(run(both, { free: [0, 4] }).ways, [
    { day: 0 },
    { star: "A" },
  ]);
  assert.deepEqual(run(both, { from: 3 }).ways, [{ hours: true }]);
  assert.deepEqual(run({ ...both, pins: { B: 1 } }).ways, [
    { pin: "B" },
    { star: "A" },
    { star: "B" },
  ]);
  assert.deepEqual(run(both, { free: [0, 1], from: 3 }).ways, [
    { limits: true },
  ]);
});
test("names must-haves that can never go together", () => {
  const { plans, clashing, ways } = run({
    courses: [c("A", s("春", 0, 1, 2)), c("B", s("春夏", 0, 2, 3))],
    starred: ["A", "B"],
  });
  assert.equal(plans.length, 0);
  assert.deepEqual(
    clashing.map((x) => x.code),
    ["A", "B"],
  );
  assert.deepEqual(ways, [{ star: "A" }, { star: "B" }]);
});
test("a course without a time is kept and named", () => {
  const none = { term: "春夏", meetings: [] };
  const [plan] = run(
    { courses: [c("A", none), c("B")], starred: ["A", "B"] },
    { free: [0], from: 3 },
  ).plans;
  assert.deepEqual(
    plan.unknown.map((x) => x.code),
    ["A", "B"],
  );
});
test("the same time on another campus is another choice", () =>
  assert.equal(
    run({
      courses: [
        c(
          "A",
          s("春", 0, 1, 2, "紫金港1"),
          s("春", 0, 1, 2, "玉泉1"),
          s("春", 0, 1, 2, "玉泉2"),
        ),
      ],
    }).total,
    2,
  ));
test("a huge search stops and says so", () => {
  const courses = Array.from({ length: 9 }, (_, i) =>
    c(
      "M" + i,
      ...Array.from({ length: 13 }, (_, p) =>
        s("春", p % 7, 1 + (p % 6) * 2, 2 + (p % 6) * 2),
      ),
    ),
  );
  assert.equal(
    run({ courses, starred: courses.map((x) => x.code) }, {}, { maxSteps: 3000 })
      .complete,
    false,
  );
});
test("never adds two courses for one NUS module", () => {
  const courses = [
    c("A", s("春", 0, 1, 2)),
    c("B", s("春", 1, 1, 2)),
    c("X", s("春", 2, 1, 2)),
  ];
  const module = (x) => (x.code === "X" ? null : "CS2105");
  assert.deepEqual(run({ courses }, {}, { module }).plans.map(codes).sort(), [
    "A,X",
    "B,X",
  ]);
});
test("a week without a rushed trip comes first", () => {
  const a = c("A", s("春", 0, 1, 2), s("春", 1, 1, 2));
  const travel = ([p]) => (p.section === a.sections[0] ? 12 : 0);
  assert.deepEqual(sections(run({ courses: [a] }, {}, { travel })), [
    { A: 1 },
    { A: 0 },
  ]);
});
test("prefers the class a student can follow", () => {
  const at = (day, lang) => ({
    term: "春夏",
    lang,
    meetings: [{ day, start: 1, end: 2 }],
  });
  const a = c("A", at(0, "zh"), at(1, "en"));
  assert.deepEqual(
    sections(run({ courses: [a] }, {}, { avoid: (x) => x.lang === "zh" })),
    [{ A: 1 }],
  );
});
