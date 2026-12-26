import test from "node:test";
import assert from "node:assert/strict";
import { against, build } from "./web/schedule.mjs";
const s = (term, day, start, end, room) => ({
  term,
  room,
  meetings: [{ day, start, end }],
});
const c = (code, ...sections) => ({ code, sections });
const run = (args, wishes) =>
  build({ sectionsOf: (x) => x.sections, ...args }, wishes);
const codes = (plan) => Object.keys(plan.sections).sort().join();

test("locked courses never clash, and wishes only rank", () => {
  const a = c("A", s("春夏", 0, 1, 2), s("春夏", 4, 6, 8)),
    b = c("B", s("春", 0, 2, 3));
  const { plans } = run({ must: [a, b] }, { free: [4] });
  assert.deepEqual(
    plans.map((p) => p.sections),
    [{ A: 1, B: 0 }],
  );
  const both = run({ must: [a] }, { free: [4], earliest: 3 }).plans;
  assert.deepEqual(
    both.map((p) => p.sections.A),
    [0, 1],
  );
});
test("different halves of the semester do not clash", () =>
  assert.equal(
    run({ must: [c("A", s("春", 0, 1, 2)), c("B", s("夏", 0, 1, 2))] }).plans
      .length,
    1,
  ));
test("adds the asked number of other courses", () => {
  const a = c("A", s("春", 0, 1, 2)),
    maybe = [
      c("X", s("春", 0, 2, 3)),
      c("Y", s("春", 1, 1, 2)),
      c("Z", s("春", 2, 1, 2)),
    ];
  assert.deepEqual(
    run({ must: [a], maybe, extra: 1 })
      .plans.map(codes)
      .sort(),
    ["A,Y", "A,Z"],
  );
  assert.deepEqual(run({ must: [a], maybe, extra: 2 }).plans.map(codes), [
    "A,Y,Z",
  ]);
  assert.deepEqual(run({ must: [], maybe, extra: 0 }).plans, []);
});
test("names locked courses that can never go together, and unknown times", () => {
  const { plans, blocked } = run({
    must: [c("A", s("春", 0, 1, 2)), c("B", s("春夏", 0, 2, 3))],
  });
  assert.equal(plans.length, 0);
  assert.deepEqual(
    blocked.map((p) => p.map((x) => x.code)),
    [["A", "B"]],
  );
  const none = { term: "春夏", meetings: [] };
  assert.deepEqual(run({ must: [c("A", none), c("B")] }).plans[0].unknown, [
    "A",
    "B",
  ]);
});
test("the same time on another campus is another choice", () =>
  assert.equal(
    run({
      must: [
        c(
          "A",
          s("春", 0, 1, 2, "紫金港1"),
          s("春", 0, 1, 2, "玉泉1"),
          s("春", 0, 1, 2, "玉泉2"),
        ),
      ],
    }).plans.length,
    2,
  ));
test("a huge search stops and says so", () => {
  const many = Array.from({ length: 9 }, (_, i) =>
    c(
      "M" + i,
      ...Array.from({ length: 13 }, (_, p) =>
        s("春", p % 7, 1 + (p % 6) * 2, 2 + (p % 6) * 2),
      ),
    ),
  );
  assert.equal(run({ must: many }, { maxSteps: 3000 }).complete, false);
});
test("names the courses that can never meet a wish", () => {
  const early = c("A", s("春", 0, 1, 2), s("春", 1, 1, 2)),
    either = c("B", s("春", 1, 1, 2), s("春", 2, 6, 7)),
    monday = c("C", s("春", 0, 6, 7));
  const found = against([early, either, monday], (x) => x.sections, {
    free: [0, 4],
    earliest: 3,
  });
  assert.deepEqual(found.early, [early]);
  assert.deepEqual(found.days, [{ day: 0, courses: [monday] }]);
});
test("prefers one course for each NUS module", () => {
  const maybe = [
    c("A", s("春", 0, 1, 2)),
    c("B", s("春", 1, 1, 2)),
    c("X", s("春", 2, 1, 2)),
  ];
  const module = (x) => (x.code === "X" ? null : "CS2105");
  const { plans } = run({ must: [], maybe, extra: 2 }, { module });
  assert.equal(codes(plans.at(-1)), "A,B");
});
test("a week without a rushed trip comes first", () => {
  const a = c("A", s("春", 0, 1, 2), s("春", 1, 1, 2));
  const travel = ([p]) => (p.index === 0 ? 12 : 0);
  const { plans } = run({ must: [a] }, { travel });
  assert.deepEqual(
    plans.map((p) => p.sections.A),
    [1, 0],
  );
});

test("prefers the class a student can follow", () => {
  const at = (day, lang) => ({
    term: "春夏",
    lang,
    meetings: [{ day, start: 1, end: 2 }],
  });
  const course = {
    code: "A",
    title: "A",
    sections: [at(0, "zh"), at(1, "en")],
  };
  const { plans } = build(
    { must: [course], sectionsOf: (c) => c.sections },
    { avoid: (s) => s.lang === "zh" },
  );
  assert.deepEqual(
    plans.map((p) => p.sections.A),
    [1],
  );
});

test("keeps evenings free when asked, and says which are not", () => {
  const at = (day, start) => ({
    term: "春夏",
    meetings: [{ day, start, end: start + 1 }],
  });
  const course = { code: "A", title: "A", sections: [at(0, 11), at(1, 3)] };
  const sectionsOf = (c) => c.sections;
  const { plans } = build({ must: [course], sectionsOf }, { noEvenings: true });
  assert.deepEqual(
    plans.map((p) => p.evenings),
    [[], [0]],
  );
  const night = { code: "B", title: "B", sections: [at(2, 12)] };
  assert.deepEqual(
    against([course, night], sectionsOf, { noEvenings: true }).late,
    [night],
  );
});
