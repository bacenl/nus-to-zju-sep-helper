import test from "node:test";
import assert from "node:assert/strict";
import { campuses, language, run, suggestion, tools } from "./web/advisor.mjs";
const cls = (term, day, start, end, more = {}) => ({
  term,
  teacher: "",
  raw: "x",
  room: "紫金港西1-101",
  exam: "",
  teachingMode: "",
  meetings: day == null ? [] : [{ day, start, end }],
  ...more,
});
const course = (code, title, sections, more = {}) => ({
  code,
  old: "",
  zh: title,
  title,
  credit: 2,
  requires: false,
  department: "经济学院",
  type: "专业课",
  sections,
  ...more,
});
const english = { teachingMode: "全外文 / 线上线下课程" };
const day = (d, h) => ({ exam: `2027年06月${d}日(${h})` });
const planner = (over = {}) => ({
  data: { year: "2026-2027", semester: "春夏", date: "2026-12-27" },
  courses: [
    course("AAA1001M", "Alpha", [
      cls("春夏", 0, 3, 5, day(16, "10:30-12:30")),
      cls("春", 1, 1, 2),
    ]),
    course("BBB1001M", "Beta", [
      cls("春", 0, 5, 6, english),
      cls("夏", 0, 11, 12, { room: "玉泉教7-101" }),
    ]),
    course("CCC1001M", "Gamma", [cls("春", 4, 1, 2, day(16, "08:00-11:00"))], {
      requires: true,
    }),
    course("DDD1001M", "Delta", [cls("春夏", null)]),
  ],
  nus: { courses: [] },
  byCode: new Map([
    ["CS1010S", { code: "CS1010S", title: "Programming" }],
    ["CS9999", { code: "CS9999", title: "Hard", prerequisite: "CS1010S" }],
  ]),
  done: [],
  goals: [],
  plans: [{ AAA1001M: 0 }],
  active: 0,
  short: [],
  maps: {},
  outline: () => "",
  possible: () => [{ code: "CS1010S", title: "Programming" }],
  sectionOf: (c, i) => c.sections[i],
  ...over,
});
const find = (args, share = true) =>
  run(planner(), "find_zju_courses", args, share);
const codes = (r) => r.courses.map((c) => c.code);

test("campus and language come from the class, unknown stays unknown", () => {
  assert.deepEqual(campuses({ room: "玉泉教7-101 紫金港西1" }), [
    "Zijingang",
    "Yuquan",
  ]);
  assert.equal(language({ teachingMode: "双语" }), "bilingual");
  assert.equal(language({}), "not stated");
  assert.deepEqual(codes(find({ language: "foreign" })), ["BBB1001M"]);
  assert.deepEqual(find({ campus: "Yuquan" }).courses[0].classes[0].class, 2);
});
test("classes that fit around chosen ones", () => {
  // Beta's spring class overlaps period 5. Its summer class does not.
  const r = find({ no_clash_with: ["AAA1001M#1"] });
  assert.deepEqual(codes(r), ["AAA1001M", "BBB1001M", "CCC1001M"]);
  assert.deepEqual(
    r.courses[1].classes.map((x) => x.class),
    [2],
  );
  assert.equal(r.left_out_because_time_unknown, 1);
  assert.deepEqual(find({ no_clash_with: ["ZZZ1"] }).not_found, ["ZZZ1"]);
});
test("time, day, credit and prerequisite conditions", () => {
  assert.deepEqual(
    codes(find({ earliest_start: "10:00", avoid_days: ["Fri"] })),
    ["AAA1001M", "BBB1001M"],
  );
  assert.deepEqual(codes(find({ latest_end: "10:00" })), [
    "AAA1001M",
    "CCC1001M",
  ]);
  assert(!codes(find({ no_zju_prerequisite: true })).includes("CCC1001M"));
  assert.equal(find({ min_credits: 3 }).matching, 0);
  assert.equal(find({ department: "economics" }).matching, 4);
  assert.equal(find({ keywords: ["nothing", "gamma"] }).matching, 1);
});
test("timetables avoid clashes and report exams and unknown times", () => {
  const r = run(planner(), "find_timetables", {
    must_have: ["AAA1001M#1", "BBB1001M", "CCC1001M"],
  });
  assert.equal(r.timetables.length, 1);
  assert.equal(r.timetables[0].classes[1].choose, "BBB1001M#2");
  assert.deepEqual(r.timetables[0].exam_clashes, ["AAA1001M and CCC1001M"]);
  const some = run(planner(), "find_timetables", {
    choose_from: ["AAA1001M", "BBB1001M", "CCC1001M", "DDD1001M"],
    how_many: 2,
  });
  const sets = some.timetables.map((t) =>
    t.classes.map((x) => x.choose.slice(0, 3)).join(),
  );
  assert.equal(new Set(sets).size, sets.length);
  assert.deepEqual(some.time_unknown, ["DDD1001M"]);
});
test("an unshared profile never reaches the AI", () => {
  assert(!tools(false).some((t) => t.name === "get_my_profile"));
  assert.deepEqual(run(planner(), "get_my_profile", {}, false), {
    error: "Not available",
  });
  assert(!JSON.stringify(find({}, false)).includes("CS1010S"));
  // The card shows the status. The AI's answer must not.
  const reply = run(
    planner(),
    "suggest_change",
    { kind: "mapping", codes: ["AAA1001M", "CS9999"] },
    false,
  );
  assert.deepEqual(Object.keys(reply), ["shown"]);
});
test("suggestions show app data and respect prerequisites", () => {
  const p = planner();
  const plan = suggestion(p, {
    kind: "new_plan",
    codes: ["aaa1001m#1", "BBB1001M#1", "NOPE1"],
  });
  assert.deepEqual(plan.change, { plan: { AAA1001M: 0, BBB1001M: 0 } });
  assert(plan.lines.at(-1).startsWith("Clash"));
  assert(
    suggestion(p, { kind: "mapping", codes: ["AAA1001M", "CS9999"] }).blocked,
  );
  assert(
    !suggestion(p, { kind: "mapping", codes: ["AAA1001M", "CS1010S"] }).blocked,
  );
  assert.deepEqual(
    suggestion(p, { kind: "completed", codes: ["CS1010S", "XX0000"] }).change,
    { completed: ["CS1010S"] },
  );
  assert.equal(suggestion(p, { kind: "completed", codes: ["what"] }), null);
});
test("every tool lists all its fields, as strict mode requires", () => {
  for (const { parameters: x } of tools(true))
    assert.deepEqual(Object.keys(x.properties), x.required);
});
test("odd and even weeks are shown and can share a slot", () => {
  const p = planner();
  p.courses[0].sections[0].meetings[0].weeks = "odd";
  p.courses[1].sections[0].meetings[0].weeks = "even";
  const r = run(p, "find_timetables", {
    must_have: ["AAA1001M#1", "BBB1001M#1"],
  });
  assert.equal(r.timetables.length, 1);
  assert(r.timetables[0].classes[0].times.includes("odd weeks only"));
});
