import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  assessment,
  outlineLanguage,
  campuses,
  language,
  placesLeft,
  run,
  shortOutline,
  tools,
  view,
  week,
} from "./web/advisor.mjs";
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
  // Every pair that can be timetabled is offered, each at most twice.
  assert.equal(new Set(sets).size, 3);
  assert(sets.every((x) => sets.filter((y) => y === x).length <= 2));
  assert.deepEqual(some.time_unknown, ["DDD1001M"]);
  assert.deepEqual(
    run(planner(), "find_timetables", { must_have: ["DDD1001M"] }).timetables,
    [],
  );
});
test("an unshared profile never reaches the AI", () => {
  assert(!tools(false).some((t) => t.name === "get_my_profile"));
  assert.deepEqual(run(planner(), "get_my_profile", {}, false), {
    error: "Not available",
  });
  assert(!JSON.stringify(find({}, false)).includes("CS1010S"));
});
test("cards show app data and leave out what does not exist", () => {
  const p = planner();
  const shown = view(p, "show_courses", {
    title: "Try these",
    courses: [
      { class: "BBB1001M", reason: "x".repeat(300) },
      { class: "DDD1001M#1", reason: "" },
      { class: "NOPE1", reason: "" },
    ],
  });
  assert.deepEqual(shown.missing, ["NOPE1"]);
  const [beta, delta] = shown.items;
  // Class 1 clashes with the plan, so the card offers class 2.
  assert.equal(beta.index, 1);
  assert.deepEqual(beta.clashes, []);
  assert.equal(beta.reason.length, 140);
  assert.equal(delta.timed, false);
  assert(view(p, "show_courses", { courses: [] }).error);
  assert.equal(view(p, "find_zju_courses", {}), null);
});
test("a timetable with a clash goes back to the AI, not the student", () => {
  const p = planner();
  const show = (classes) =>
    view(p, "show_timetables", {
      options: [{ name: "One", reason: "", classes }],
    });
  assert.match(show(["AAA1001M#1", "BBB1001M#1"]).error, /has a clash/);
  assert.match(show(["AAA1001M#1", "NOPE1"]).error, /NOPE1 was not found/);
  const [good] = show(["aaa1001m#1", "BBB1001M#2"]).options;
  assert.deepEqual(good.change, {
    plan: { AAA1001M: 0, BBB1001M: 1 },
    name: "One",
  });
  assert.equal(good.credits, 4);
});
test("profile changes need real codes and respect prerequisites", () => {
  const p = planner();
  const suggest = (kind, codes) => view(p, "suggest_change", { kind, codes });
  assert(suggest("mapping", ["AAA1001M", "CS9999"]).blocked);
  assert(!suggest("mapping", ["AAA1001M", "CS1010S"]).blocked);
  assert.deepEqual(suggest("completed", ["CS1010S", "XX0000"]).rows, [
    ["CS1010S", "Programming"],
  ]);
  assert(suggest("completed", ["what"]).error);
});
test("weeks report free days and campus for each term", () => {
  const p = planner();
  const part = (code, i) => {
    const c = p.courses.find((x) => x.code === code);
    return { c, i, s: c.sections[i] };
  };
  const [spring, summer] = week(p, [part("AAA1001M", 0), part("BBB1001M", 1)]);
  assert.deepEqual(spring.free_days, ["Tue", "Wed", "Thu", "Fri"]);
  assert.equal(spring.campus_by_day.Mon, "Zijingang");
  assert.equal(summer.campus_by_day.Mon, "Zijingang + Yuquan");
});
test("wishes decide the order, strict times decide what is allowed", () => {
  const p = planner();
  const first = (args) =>
    run(p, "find_timetables", args).timetables[0]?.classes[0].choose;
  assert.equal(
    first({ must_have: ["AAA1001M"], prefer_free_days: ["Mon"] }),
    "AAA1001M#2",
  );
  assert.equal(
    first({ must_have: ["AAA1001M"], prefer_start_after: "09:00" }),
    "AAA1001M#1",
  );
  assert.equal(
    first({ must_have: ["BBB1001M"], prefer_campus: "Yuquan" }),
    "BBB1001M#2",
  );
  assert.equal(
    first({ must_have: ["CCC1001M|BBB1001M"], prefer_free_days: ["Mon"] }),
    "CCC1001M#1",
  );
  const none = run(p, "find_timetables", {
    must_have: ["AAA1001M", "CCC1001M"],
    avoid_days: ["Fri"],
  });
  assert.equal(none.timetables.length, 0);
  assert.deepEqual(none.no_class_at_allowed_times, ["CCC1001M"]);
});
test("an empty catalogue gives empty answers, not errors", () => {
  const p = planner({ courses: [], plans: [{}] });
  assert.equal(run(p, "catalogue_overview", {}).courses, 0);
  assert.equal(run(p, "find_zju_courses", {}, true).matching, 0);
  assert.deepEqual(
    run(p, "find_timetables", { must_have: ["AAA1001M"] }).not_found,
    ["AAA1001M"],
  );
  assert(view(p, "show_courses", { courses: [{ class: "AAA1001M" }] }).error);
  assert.deepEqual(run(p, "get_my_profile", {}, true).plans[0].classes, []);
});
test("a short trip between campuses is flagged", () => {
  const p = planner();
  const at = (start, end, room, more) => ({
    c: p.courses[0],
    s: { ...cls("春", 0, start, end, { room }), ...more },
  });
  // Periods 1-2 end at 09:35 and period 3 starts at 10:00.
  const [close] = week(p, [at(1, 2, "紫金港西1"), at(3, 4, "玉泉教7")]);
  assert.deepEqual(close.campus_changes, [
    {
      day: "Mon",
      from: "Zijingang",
      to: "Yuquan",
      minutes: 25,
      too_short: true,
    },
  ]);
  const [far] = week(p, [at(1, 2, "紫金港西1"), at(11, 12, "玉泉教7")]);
  assert.equal(far.campus_changes[0].too_short, false);
  const [same] = week(p, [at(1, 2, "玉泉教7"), at(3, 4, "玉泉教7")]);
  assert.deepEqual(same.campus_changes, []);
});
test("buses and guide answers come from the saved files", () => {
  const read = (name) => JSON.parse(readFileSync("web/" + name));
  const p = planner({ bus: read("bus.json"), guide: read("guide.json") });
  const trip = { from: "Yuquan", to: "Zijingang", day: "Mon" };
  const all = view(p, "show_buses", trip);
  assert.equal(all.kind, "buses");
  assert(all.trips.length > 1);
  assert(all.trips.every((x) => ["student", "spare"].includes(x.rider)));
  const early = run(p, "find_buses", { ...trip, arrive_by: "08:00" });
  assert(early.trips.length < all.trips.length);
  assert(early.trips.every((x) => x.arrive <= "08:00"));
  assert(view(p, "show_buses", { ...trip, to: "Yuquan" }).error);
  const { answers } = run(p, "search_guide", { query: "visa" });
  assert(answers.some((x) => x.id === "visa"));
  assert(run(p, "search_guide", { query: "zzzz" }).questions.length > 5);
  assert(answers.find((x) => x.id === "visa").matches_every_word);
  const loose = run(p, "search_guide", { query: "visa skiing" }).answers;
  assert(loose.length && loose.every((x) => !x.matches_every_word));
  assert(run(p, "search_guide", { query: "" }).no_match);
  assert.equal(view(p, "show_guide", { ids: ["visa"] }).items.length, 1);
  assert(view(p, "show_guide", { ids: ["nope"] }).error);
  assert(view(planner(), "show_buses", trip).error);
});
test("keywords match whole words and say where they were found", () => {
  const p = planner();
  p.courses[0].title = "Smart Computer Architecture";
  p.courses[1].title = "Visual Arts";
  p.courses[2].title = "艺术 Drawing";
  const r = run(p, "find_zju_courses", { keywords: ["art", "艺术"] }, true);
  assert.deepEqual(codes(r), ["BBB1001M", "CCC1001M"]);
  assert.deepEqual(r.courses[0].keywords_found_in.title, ["art"]);
  assert(find({ keywords: ["c++ (a"] }).matching === 0);
  const other = find({ not_departments: ["Economics"] });
  assert.equal(other.matching, 0);
  const none = find({ department: "Business" });
  assert.equal(none.no_such_department, "Business");
  assert.equal(none.departments.length, 1);
});
test("a short outline leaves out the weekly schedule", () => {
  const text =
    "课程简介\nA\n（二）育人目标\nB\n三、课程要求\nC\n（二）考试评分与建议\nH\n四、教学安排\nD\n五、参考教材\nE\n英文课程简介\nF\n英文教学大纲\nG";
  assert.equal(shortOutline(text).replace(/[^A-H]/g, ""), "ACF");
  assert.equal(assessment(text), "H");
  assert.equal(assessment("no such part"), "");
  assert.equal(outlineLanguage("英文教学大纲\n其他"), "");
  assert.match(outlineLanguage("介绍。本课采用全英文授课。"), /全英文授课/);
});
test("full classes are marked and come last", () => {
  assert.equal(placesLeft({ places: "-9/48" }), 0);
  assert.equal(placesLeft({ places: "60/80" }), 60);
  assert.equal(placesLeft({ places: "" }), null);
  const p = planner();
  p.courses[0].sections[0].places = "0/40";
  p.courses[0].sections[1].places = "3/40";
  const r = run(p, "find_timetables", { must_have: ["AAA1001M"] });
  assert.deepEqual(
    r.timetables.map((t) => t.classes[0].places_left),
    [3, 0],
  );
  const open = run(p, "find_timetables", {
    must_have: ["AAA1001M"],
    skip_full: true,
  });
  assert.equal(open.timetables.length, 1);
  const [first] = view(p, "show_courses", {
    courses: [{ class: "AAA1001M#1" }],
  }).items;
  assert.equal(first.left, 0);
});
test("what the student told the app about themselves is optional", () => {
  const about = { year: 2, faculty: "Computing" };
  const read = (p, share) => run(p, "get_my_profile", {}, share);
  assert.deepEqual(read(planner({ about }), true).about, about);
  assert(!("about" in read(planner(), true)));
  assert(!("about" in read(planner({ about }), false)));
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
