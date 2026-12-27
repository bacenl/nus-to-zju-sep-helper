import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  assessment,
  falseCampus,
  findTimetables,
  outlineLanguage,
  campuses,
  language,
  nameHalves,
  newQuestion,
  placesLeft,
  profile,
  rules,
  run,
  shortOutline,
  tools,
  view,
  week,
} from "../web/advisor.mjs";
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
// Order is a matter of taste, so most tests only ask what was found.
const codes = (r) => r.courses.map((c) => c.class.split("#")[0]).sort();

test("campus and language come from the class, unknown stays unknown", () => {
  assert.deepEqual(campuses({ room: "玉泉教7-101 紫金港西1" }), [
    "Zijingang",
    "Yuquan",
  ]);
  assert.equal(language({ teachingMode: "双语" }), "bilingual");
  assert.equal(language({}), "not stated");
  assert.deepEqual(codes(find({ language: "foreign" })), ["BBB1001M"]);
  assert.deepEqual(find({ campus: "Yuquan" }).courses[0].class, "BBB1001M#2");
});
test("classes that fit around chosen ones", () => {
  // Beta's spring class overlaps period 5. Its summer class does not.
  const r = find({ no_clash_with: ["AAA1001M#1"] });
  assert.deepEqual(codes(r), ["AAA1001M", "BBB1001M", "CCC1001M"]);
  assert(r.courses.some((x) => x.class === "BBB1001M#2"));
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
  // Every pair that can be timetabled is offered, once.
  assert.equal(new Set(sets).size, 3);
  assert.deepEqual(some.time_unknown, ["DDD1001M"]);
  assert.deepEqual(
    run(planner(), "find_timetables", { must_have: ["DDD1001M"] }).timetables,
    [],
  );
});
test("an unshared profile never reaches the AI", () => {
  const p = planner({ done: ["CS1010S"], maps: { AAA1001M: ["CS1010S"] } });
  assert(rules(p, true).includes("CS1010S"));
  assert(!rules(p, false).includes("CS1010S"));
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
  assert.match(show(["BBB1001M#1", "BBB1001M#2"]).error, /BBB1001M twice/);
  // Nobody can check a class that ZJU lists without a time, so the card says so.
  assert.deepEqual(show(["AAA1001M#1", "DDD1001M#1"]).options[0].untimed, [
    "Delta",
  ]);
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
  assert.deepEqual(profile(p).schedules[0].classes, []);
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
  assert(all.trips.every((x) => !("rider" in x)));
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
    min_places_left: 1,
  });
  assert.equal(open.timetables.length, 1);
  const [first] = view(p, "show_courses", {
    courses: [{ class: "AAA1001M#1" }],
  }).items;
  assert.equal(first.left, 0);
});
test("what the student told the app about themselves is optional", () => {
  const about = { year: 2, faculty: "Computing" };
  assert.deepEqual(profile(planner({ about })).about, about);
  assert(!("about" in profile(planner())));
  assert(!rules(planner({ about }), false).includes("Computing"));
});
test("every tool lists all its fields, as strict mode requires", () => {
  for (const { parameters: x, strict } of tools())
    if (strict) assert.deepEqual(Object.keys(x.properties), x.required);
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

test("a class in odd weeks only can be asked for", () => {
  const p = planner();
  p.courses[0].sections[0].meetings[0].weeks = "odd";
  const odd = run(p, "find_zju_courses", { weeks: "odd" });
  assert.deepEqual(codes(odd), ["AAA1001M"]);
  assert.equal(odd.left_out_because_time_unknown, 1);
  // Nothing in even weeks, so it says what to give up and for how many.
  const even = run(p, "find_zju_courses", { weeks: "even" });
  assert.equal(even.matching, 0);
  assert.deepEqual(even.nearest[0].give_up, ["only in even weeks (双周)"]);
});
const CS = { code: "CS1010S", title: "Alpha" };
const mapped = (over = {}) =>
  planner({
    byCode: new Map([["CS1010S", CS]]),
    match: (c) =>
      c.code === "AAA1001M"
        ? { ...CS, how: "strong", prerequisites: "none" }
        : null,
    leads: () => [],
    ...over,
  });
test("every course says its mapping, or that none was found", () => {
  const p = mapped();
  const all = run(p, "find_zju_courses", {}).courses;
  const said = Object.fromEntries(all.map((x) => [x.class[0], x.mapping]));
  assert.equal(said.A, "CS1010S Alpha, strong match, no prerequisites");
  assert.equal(said.B, "no mapping found");
  assert.deepEqual(codes(run(p, "find_zju_courses", { purpose: "map" })), [
    "AAA1001M",
  ]);
  const { items } = view(p, "show_courses", {
    courses: [{ class: "AAA1001M" }, { class: "BBB1001M" }],
  });
  assert.deepEqual(
    items.map((x) => x.mapping?.code ?? null),
    ["CS1010S", null],
  );
  // No module like it exists at ZJU, so nothing else is passed off as one.
  p.byCode.set("GEA1000", { code: "GEA1000", title: "Quantitative Reasoning" });
  const none = run(p, "find_zju_courses", { for_nus_module: "GEA1000" });
  assert.equal(none.no_match_for, "GEA1000");
  assert.deepEqual(none.courses, []);
});
test("a mapping the student can't use is not offered", () => {
  for (const prerequisites of ["missing", "completed"]) {
    const p = mapped({
      match: () => ({ ...CS, how: "strong", prerequisites }),
    });
    assert.equal(run(p, "find_zju_courses", { purpose: "map" }).matching, 0);
  }
});
test("an answer is held to what the student asked for", () => {
  const p = mapped({ asked: newQuestion() });
  run(p, "find_zju_courses", { campus: "Yuquan" });
  const show = (id, note) =>
    view(p, "show_courses", { note, courses: [{ class: id, reason: "" }] });
  assert.match(show("BBB1001M#1").error, /isn't at Yuquan/);
  assert.equal(show("BBB1001M#1", "Not at Yuquan").items.length, 1);
  // Without a number, the class that suits is picked.
  assert.equal(show("BBB1001M").items[0].index, 1);
  p.courses[1].sections[1].audience = "仅限MBBS学生";
  assert.match(show("BBB1001M#2").error, /kept for other students/);
});
test("a reason can't claim a module the course isn't like", () => {
  const p = mapped();
  const reason = (text) =>
    view(p, "show_courses", { courses: [{ class: "BBB1001M", reason: text }] })
      .items[0].reason;
  assert.equal(reason("Could map to CS1010S"), "");
  assert.equal(reason("Good fun"), "Good fun");
});
test("a schedule is checked against the search and its own words", () => {
  const p = planner({ asked: newQuestion() });
  run(p, "find_timetables", { must_have: ["AAA1001M"], avoid_days: ["Mon"] });
  const show = (classes, reason = "") =>
    view(p, "show_timetables", { options: [{ name: "One", reason, classes }] });
  assert.match(show(["AAA1001M#1"]).error, /isn't Mon free/);
  assert.match(show(["CCC1001M#1"]).error, /leaves out AAA1001M/);
  assert.equal(
    show(["AAA1001M#2"], "Leaves Tuesday free").options[0].reason,
    "",
  );
  assert.equal(
    show(["AAA1001M#2"], "Leaves Friday free").options[0].reason,
    "Leaves Friday free",
  );
});
test("a class in one half says so, so nobody thinks it was left out", () => {
  // Open Source Software meets only in 夏, so the 春 tab didn't show it.
  const c = course("CS3146M", "Open Source Software", [cls("夏", 0, 3, 5)]);
  const parts = [{ c, i: 0, s: c.sections[0] }];
  assert.equal(
    nameHalves("Keeps Open Source Software.", parts),
    "Keeps Open Source Software. Open Source Software runs only in 夏.",
  );
  const said = "Open Source Software is in 夏.";
  assert.equal(nameHalves(said, parts), said);
  const p = planner({ courses: [c], plans: [{}] });
  const [t] = run(p, "find_timetables", { must_have: ["CS3146M"] }).timetables;
  assert.deepEqual(t.only_one_half, ["Open Source Software: 夏"]);
});
test("when must-haves always clash, it says which to drop", () => {
  const p = planner();
  p.courses[1].sections.pop();
  p.courses[0].sections.pop();
  const r = run(p, "find_timetables", { must_have: ["AAA1001M", "BBB1001M"] });
  assert.deepEqual(r.timetables, []);
  assert.deepEqual(r.always_clash, [["AAA1001M", "BBB1001M"]]);
  assert.deepEqual(
    r.nearest.map((x) => x.give_up),
    ["AAA1001M", "BBB1001M"],
  );
});
test("two courses for one NUS module don't share a week meant for mapping", () => {
  const p = mapped({ match: () => ({ ...CS, how: "strong" }), plans: [{}] });
  const r = run(p, "find_timetables", {
    fill_with: { purpose: "map" },
    how_many: 2,
  });
  assert.deepEqual(r.timetables, []);
  // Courses the student named may, with a warning.
  const [named] = run(p, "find_timetables", {
    must_have: ["AAA1001M#1", "BBB1001M#2"],
  }).timetables;
  assert.deepEqual(named.same_nus_module, ["CS1010S: Alpha, Beta"]);
});

test("a week isn't said to stay on one campus when it doesn't", () => {
  const p = planner();
  const show = (name, classes) =>
    view(p, "show_timetables", { options: [{ name, reason: "", classes }] })
      .options[0].name;
  const mixed = ["AAA1001M#1", "BBB1001M#2"];
  assert.equal(show("Stay on Zijingang", mixed), "Option 1");
  assert.equal(show("Stay on Zijingang", ["AAA1001M#1"]), "Stay on Zijingang");
  const parts = [{ s: p.courses[1].sections[1] }];
  assert(falseCampus("都在紫金港", parts));
  assert(!falseCampus("One class at Zijingang", parts));
  assert(!falseCampus("Only one class at Zijingang", parts));
});

test("copies a friend's exact classes and says which can't fit", () => {
  const p = planner({
    names: ["Mine", "Wei Ling"],
    plans: [{ DDD1001M: 0 }, { AAA1001M: 1, BBB1001M: 1, DDD1001M: 0 }],
    asked: newQuestion(),
  });
  const build = (args, share = true) => findTimetables(p, args, share);
  const ids = (r) => r.timetables[0].classes.map((x) => x.choose);
  const r = build({ same_classes_as: "wei ling" });
  assert.deepEqual(ids(r), ["AAA1001M#2", "BBB1001M#2"]);
  assert.match(r.could_not_fit[0].why, /hasn't listed/);
  // The student is told what was left out even when the AI forgets.
  const shown = view(p, "show_timetables", {
    options: [{ name: "Same", reason: "", classes: ids(r) }],
  });
  assert.match(shown.note, /Left out: Delta/);
  const early = build({ same_classes_as: "Wei Ling", latest_end: "18:00" });
  assert.deepEqual(ids(early), ["AAA1001M#2"]);
  // Swapping keeps the others and never brings the old course back.
  const swap = build({
    same_classes_as: "Wei Ling",
    not_courses: ["BBB1001M"],
  });
  assert.deepEqual(ids(swap), ["AAA1001M#2"]);
  assert(build({ same_classes_as: "Nobody" }).error);
  // Schedules stay private when the student doesn't share them.
  assert.deepEqual(build({ same_classes_as: "Wei Ling" }, false).schedules, []);
  p.shared = [{ name: "Friend's schedule 1", picks: { AAA1001M: 0 }, out: [] }];
  assert.deepEqual(
    ids(build({ same_classes_as: "Friend's schedule 1" }, false)),
    ["AAA1001M#1"],
  );
});
test("shapes the week: lunch, gaps, one campus, classes a day", () => {
  const at = (code, day, start, end, more) =>
    course(code, code, [cls("春夏", day, start, end, more)]);
  const p = planner({
    plans: [{}],
    courses: [
      at("AAA1001M", 0, 3, 4),
      at("BBB1001M", 0, 5, 5),
      at("CCC1001M", 0, 6, 7),
      at("DDD1001M", 0, 9, 10, { room: "玉泉教7-101" }),
    ],
  });
  const fits = (must_have, wish) =>
    findTimetables(p, { must_have, ...wish }).timetables.length > 0;
  const [a, b, c, d] = p.courses.map((x) => x.code);
  assert(fits([a, c], { lunch_minutes: 90 }));
  assert(!fits([a, b, c], { lunch_minutes: 90 }));
  assert(fits([a, b], { max_gap_minutes: 30 }));
  assert(!fits([a, c], { max_gap_minutes: 30 }));
  assert(fits([a, c], { one_campus: true }));
  assert(!fits([a, d], { one_campus: true }));
  assert(!fits([a, b], { max_classes_a_day: 1 }));
  // Only a wish, so the week is still found, and the card names the day.
  p.asked = newQuestion();
  assert(fits([a, d], { prefer_one_campus_a_day: true }));
  const { options } = view(p, "show_timetables", {
    options: [{ name: "x", reason: "", classes: [a, d] }],
  });
  assert.match(options[0].reason, /trip between campuses on Mon\./);
  // False means the student doesn't mind.
  assert(fits([a, d], { one_campus: false }));
});
test("finds the class a friend is in by its start", () => {
  const r = find({ starts_at: ["Tue 08:00"] });
  assert.deepEqual(
    r.courses.map((x) => x.class),
    ["AAA1001M#2"],
  );
});
