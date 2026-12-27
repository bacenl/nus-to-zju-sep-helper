// Every NUS module a student asks about gets an answer, whatever the AI does.
import test from "node:test";
import assert from "node:assert/strict";
import {
  newQuestion,
  opinionQuestions,
  plainAsk,
  readOpinions,
  unanswered,
  view,
} from "../web/advisor.mjs";
import { closestFinder } from "../web/closest.mjs";
import { clash } from "../web/core.mjs";
import { related } from "../web/requirements.mjs";

const cls = (term, day, start, end, more = {}) => ({
  term,
  room: "紫金港西1-101",
  meetings: day == null ? [] : [{ day, start, end }],
  ...more,
});
const course = (code, title, ...sections) => ({
  code,
  title,
  zh: title,
  old: "",
  credit: 2,
  department: "",
  sections,
});
const subjects =
  "Astronomy Botany Chemistry Dance Ecology Forestry Geology History Immunology Journalism Kinetics Linguistics Metallurgy Nutrition Optics Philosophy Quarrying Robotics Statistics Toxicology".split(
    " ",
  );
const code = (i) => "AB" + (1001 + i);
// Every fourth subject has no ZJU course. The others get one hour each.
const has = (i) => i % 4 !== 3;
const slot = (i) => [i % 5, 1 + 2 * Math.floor(i / 5)];
function planner(goals, over = {}) {
  const courses =
    over.courses ||
    subjects.flatMap((s, i) => {
      const [day, start] = slot(i);
      return has(i)
        ? [course("Z" + (1000 + i), s, cls("春夏", day, start, start + 1))]
        : [];
    });
  const mods =
    over.mods || subjects.map((title, i) => ({ code: code(i), title }));
  const byCode = new Map(mods.map((m) => [m.code, m]));
  return {
    data: { year: "2026-2027", semester: "春夏" },
    courses,
    nus: { courses: mods },
    byCode,
    done: over.done || [],
    goals,
    profile: { must: over.must || [] },
    plans: [{}],
    active: 0,
    short: [],
    maps: over.maps || {},
    outline: () => "",
    sectionOf: (c, i) => c.sections[i] || { term: "春夏", meetings: [] },
    match: (c, { module } = {}) => {
      const m = module ? byCode.get(module) : mods.find((x) => related(c, x));
      return m && { code: m.code, title: m.title, how: "strong" };
    },
    asked: newQuestion(),
  };
}
const all = { for_nus_modules: ["all"] };
const some = (n) => subjects.slice(0, n).map((_, i) => code(i));

for (const n of [1, 5, 10, 20])
  test(`${n} mods: each has its courses or a clear no`, () => {
    const p = planner(some(n));
    const card = view(p, "show_matches", all);
    assert.deepEqual(
      card.groups.map((g) => g.code),
      some(n),
    );
    card.groups.forEach((g, i) => {
      assert.equal(g.items.length > 0, has(i), g.code);
      if (!has(i)) assert.equal(g.why, "Nothing close this semester");
    });
    const week = view(p, "make_schedule", { ...all, name: "Mine" });
    assert.deepEqual(
      week.mods.map((m) => m.code),
      some(n),
    );
    const { parts } = week.options[0];
    assert.equal(parts.length, some(n).filter((_, i) => has(i)).length);
    parts.forEach((a, i) =>
      parts.slice(i + 1).forEach((b) => assert(!clash(a.s, b.s))),
    );
    for (const m of week.mods) assert(m.fits || m.why, m.code);
  });

test("a schedule drops as few mods as it can and says why", () => {
  const mods = ["Astronomy", "Botany", "Chemistry"].map((title, i) => ({
    code: code(i),
    title,
  }));
  // Astronomy's first class blocks both others. Its second blocks one.
  const courses = [
    course("Z1", "Astronomy", cls("春夏", 0, 1, 5), cls("春夏", 0, 1, 2)),
    course("Z2", "Botany", cls("春夏", 0, 1, 2)),
    course("Z3", "Chemistry", cls("春夏", 0, 4, 5)),
  ];
  const make = (over, args) =>
    view(planner(some(3), { mods, courses, ...over }), "make_schedule", {
      ...all,
      name: "Mine",
      ...args,
    });
  const week = make();
  assert.equal(week.options[0].parts.length, 2);
  const [out] = week.mods.filter((m) => !m.fits);
  assert.match(out.why, /^Clashes with /);
  assert(out.closest.c);
  assert.match(week.note, /^2 of 3 mods/);
  // A must-have is never the one that goes.
  for (const must of [code(0), code(1)])
    assert(make({ must: [must] }).mods.find((m) => m.code === must).fits);
  // A wish that rules every class out is named, not blamed on the matching.
  const free = make({}, { avoid_days: ["Mon"] });
  assert.equal(free.kind, "mods");
  assert(free.groups.every((g) => /Mon free/.test(g.why) && g.near));
  assert.match(
    make({}, { max_classes_a_day: 1 }).mods.find((m) => !m.fits).why,
    /at most 1 classes? a day|Clashes/,
  );
});

test("unknown, completed and untimed mods are answered too", () => {
  const p = planner(["AB1001", "AB1002", "AB1003", "XY9999"], {
    done: ["AB1002"],
    courses: [
      course("Z1", "Astronomy", cls("春夏", 1, 1, 2)),
      course("Z3", "Chemistry", cls("春夏", null)),
    ],
  });
  const why = Object.fromEntries(
    view(p, "make_schedule", { ...all, name: "" }).mods.map((m) => [
      m.code,
      m.why,
    ]),
  );
  assert.equal(why.AB1001, undefined);
  assert.match(why.AB1002, /already done/);
  assert.match(why.AB1003, /hasn't listed a time/);
  assert.match(why.XY9999, /doesn't list/);
});

test("one ZJU course stands in for one mod only", () => {
  const mods = [
    { code: "AB1001", title: "Astronomy" },
    { code: "AB1002", title: "Introduction to Astronomy" },
  ];
  const p = planner(["AB1001", "AB1002"], {
    mods,
    courses: [course("Z1", "Astronomy", cls("春夏", 1, 1, 2))],
  });
  const week = view(p, "make_schedule", { ...all, name: "" });
  assert.equal(week.options[0].parts.length, 1);
  assert.match(week.mods.find((m) => !m.fits).why, /already used/);
});

test("the app adds the mods an answer left out", () => {
  const p = planner(some(5));
  const partial = {
    kind: "courses",
    items: [{ mapping: { code: code(0) } }],
  };
  const left = (question, more = {}) =>
    unanswered(p, question, { cards: [partial], ...more });
  for (const question of [
    "Find matches for my NUS mods",
    "just give me a schedule for my want-to-map list",
    "match all of my modules",
    "ok now make a schedule with all those mods",
    "can you find something for each of the mods I want to map?",
  ])
    assert.deepEqual(left(question), some(5).slice(1), question);
  // "No match" in words is not trying, so the app still shows what is closest.
  assert.deepEqual(
    left("Find matches for my NUS mods", { said: "AB1004 has no match." }),
    some(5).slice(1),
  );
  // Only the ones named, when some are.
  assert.deepEqual(left("find matches for these mods: AB1001 AB1003"), [
    "AB1003",
  ]);
  assert.deepEqual(
    left("ok now make a schedule with them", {
      before: "Find matches for my NUS mods",
    }),
    some(5).slice(1),
  );
  // Several searched for and one shown.
  assert.deepEqual(
    left("anything for those?", { looked: ["AB1001", "AB1002"] }),
    ["AB1002"],
  );
  for (const question of [
    "Find me something fun",
    "Which one of my mods is the hardest to match?",
    "I've finished all my mods, find me something light",
    "find a course that is not for my mods",
  ])
    assert.deepEqual(left(question), [], question);
  // A question back to the student is not an answer that forgot something.
  assert.deepEqual(
    unanswered(p, "Find matches for my NUS mods", {
      cards: [{ kind: "choices" }],
    }),
    [],
  );
  const full = view(p, "show_matches", all);
  assert.deepEqual(
    unanswered(p, "Find matches for my NUS mods", { cards: [full] }),
    [],
  );
});

test("without sharing, the list stays in the browser", () => {
  const p = planner(some(3));
  for (const name of ["show_matches", "make_schedule"]) {
    const card = view(p, name, { ...all, name: "" }, false);
    assert.deepEqual(card.told, {});
    assert.equal((card.groups || card.mods).length, 3);
  }
});

// ---- Courses close in content

const outlines = {
  Z1: "计算机系统\n课程简介\n本课程讲授操作系统、进程调度和内存管理。\n教学大纲\n",
  Z2: "操作系统实验\n课程简介\n操作系统课程的实验。\n教学大纲\n",
  Z3: "植物学\n课程简介\n植物的结构与生长。\n教学大纲\n",
};
function contentPlanner(over = {}) {
  const free = (n) => cls("春夏", n, 1, 2);
  const courses = [
    { ...course("Z1", "Kernel Principles", free(0)), zh: "操作系统原理" },
    { ...course("Z2", "Operating Systems Lab", free(1)), zh: "操作系统实验" },
    { ...course("Z4", "Distributed Operating Tools", free(2)), zh: "操作系统" },
    { ...course("Z3", "Botany", free(3)), zh: "植物学" },
    { ...course("Z5", "Plant Science", free(4)), zh: "植物科学" },
  ];
  const mods = [
    {
      code: "CS2106",
      title: "Introduction to Operating Systems",
      description: "Process scheduling and memory management.",
    },
    { code: "MU1001", title: "Baroque Counterpoint" },
    { code: "ACC1701A", title: "Accounting" },
  ];
  const p = planner(["CS2106", "MU1001"], { courses, mods, ...over });
  p.outline = (c) => outlines[c.code] || "";
  p.close = closestFinder(courses, p.outline);
  return Object.assign(p, over);
}

test("a mod no title matches still gets the courses that teach it", () => {
  const p = contentPlanner();
  const close = p.close(p.byCode.get("CS2106")).map((x) => x.c.code);
  assert(close.includes("Z1"), "found by its Chinese title");
  assert(!close.includes("Z3") && !close.includes("Z5"));
  assert.deepEqual(p.close(p.byCode.get("MU1001")), []);
});

test("the AI only chooses among courses the app found", () => {
  const p = contentPlanner();
  const [question, ...more] = opinionQuestions(p, ["CS2106", "MU1001"]);
  assert.equal(more.length, 0);
  assert(question.every((m) => m.role === "user" && m.content.length <= 8000));
  assert(!JSON.stringify(question).includes("MU1001"), "nothing to judge");
  p.opinions = readOpinions(
    p,
    'Sure: {"CS2106": [["Z1", "Both cover scheduling"], ["Z3", "no"], ["Z99", "made up"]], "XX1": []}',
  );
  assert.deepEqual(p.opinions, { CS2106: [["Z1", "Both cover scheduling"]] });
  const [os, music] = view(p, "show_matches", all).groups;
  assert.deepEqual(
    os.items.map((x) => [x.c.code, x.reason, x.mapping.how, x.before]),
    [["Z1", "Both cover scheduling", "close", false]],
  );
  assert.equal(music.why, "Nothing close this semester");
  assert.deepEqual(opinionQuestions(p, ["CS2106"]), [], "asked once only");
  for (const bad of ["", "no idea", "{oops}", '{"CS2106": "Z1"}', "[]"])
    assert.deepEqual(readOpinions(p, bad), {}, bad);
});

test("at most three for each mod, an approved mapping first and marked", () => {
  const courses = [1, 2, 3, 4, 5].map((n) =>
    course("Z" + n, "Astronomy", cls("春夏", n, 1, 2)),
  );
  const p = planner(["AB1001"], { courses });
  assert.equal(view(p, "show_matches", all).groups[0].items.length, 3);
  p.approved = (nus, zju) => nus === "AB1001" && zju === "Z5";
  p.opinions = { AB1001: [["Z2", "Both cover stars"]] };
  assert.deepEqual(
    view(p, "show_matches", all).groups[0].items.map((x) => [
      x.c.code,
      x.before,
    ]),
    [
      ["Z5", true],
      ["Z2", false],
    ],
  );
});

test("a code NUS has split still finds its module", () => {
  const p = contentPlanner();
  assert.deepEqual(plainAsk(p, "find a match for ACC1701").codes, ["ACC1701"]);
  const card = view(p, "show_matches", { for_nus_modules: ["acc 1701"] });
  assert.equal(card.groups[0].title, "Accounting");
  assert.deepEqual(
    unanswered(p, "find matches for these mods: ACC1701", { cards: [card] }),
    [],
  );
});

test("the app answers a plain request itself and leaves wishes to the AI", () => {
  const p = planner(some(3));
  const matches = (codes) => ({ tool: "show_matches", codes });
  const week = (codes) => ({ tool: "make_schedule", codes });
  for (const q of [
    "Find matches for my NUS mods",
    "just find matches for all my mods please",
    "what can i map my mods to",
  ])
    assert.deepEqual(plainAsk(p, q), matches(some(3)), q);
  assert.deepEqual(
    plainAsk(p, "map AB1002 and AB1003"),
    matches(["AB1002", "AB1003"]),
  );
  assert.deepEqual(
    plainAsk(p, "just give me a schedule for my want to map list"),
    week(some(3)),
  );
  assert.deepEqual(
    plainAsk(p, "ok now make a schedule with them", "match all my mods"),
    week(some(3)),
  );
  for (const q of [
    "Find matches for my NUS mods with no Fridays",
    "make a schedule with my mods and one easy course",
    "make me a schedule",
    "what is AB1001",
    "find something fun",
  ])
    assert.equal(plainAsk(p, q), null, q);
});

test("a course the AI suggested counts for its mod in a schedule", () => {
  const p = contentPlanner({
    opinions: { CS2106: [["Z1", "Both cover scheduling"]] },
  });
  const card = view(p, "show_timetables", {
    options: [{ name: "Mine", classes: ["Z1#1"], reason: "" }],
    follow_ups: [],
  });
  assert.equal(card.options[0].parts[0].mapping.code, "CS2106");
  assert.equal(card.options[0].parts[0].mapping.how, "close");
  assert.deepEqual(
    unanswered(p, "make a schedule with my mods", { cards: [card] }),
    ["MU1001"],
  );
});

test("without sharing, a saved mapping stays out of what the AI judges", () => {
  const p = contentPlanner({ maps: { Z3: ["CS2106"] } });
  const sent = (share) =>
    JSON.stringify(opinionQuestions(p, ["CS2106"], share));
  assert(sent(true).includes("Z3"));
  assert(!sent(false).includes("Z3"));
});
