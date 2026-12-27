// Refining one schedule in the chat, step by step.
import test from "node:test";
import assert from "node:assert/strict";
import {
  friendAsk,
  funAsk,
  funCards,
  funQuestion,
  newQuestion,
  newWork,
  pressedChoice,
  profile,
  readFun,
  view,
} from "../web/advisor.mjs";
import { pack, unpack } from "../web/chatlog.mjs";
import { clash } from "../web/core.mjs";
import { related } from "../web/requirements.mjs";

const at = (day, start, teacher = "", term = "春夏") => ({
  term,
  teacher,
  room: "紫金港西1-101",
  meetings: [{ day, start, end: start + 1 }],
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
// Days count from Monday, and periods 1, 3, 6 and 11 start the parts of a day.
const courses = [
  course(
    "AI1",
    "Introduction to Artificial Intelligence",
    at(0, 1, "Li"),
    at(2, 1, "Wang"),
    at(2, 6, "Zhao"),
    at(4, 1, "Li"),
  ),
  course("ST1", "Statistics", at(1, 1), at(2, 1), at(3, 6)),
  course("ST2", "Statistics", at(3, 1)),
  course("BO1", "Botany", at(4, 3), at(3, 3)),
  course("DA1", "Dance", at(4, 6), at(1, 6)),
];
const mods = [
  ["CS3243", "Introduction to Artificial Intelligence"],
  ["ST2334", "Statistics"],
  ["LS1001", "Botany"],
].map(([code, title]) => ({ code, title }));
const goals = mods.map((m) => m.code);
function planner(over = {}) {
  const byCode = new Map(mods.map((m) => [m.code, m]));
  return {
    data: { year: "2026-2027", semester: "春夏" },
    courses,
    nus: { courses: mods },
    byCode,
    done: [],
    goals,
    profile: { must: [] },
    plans: [{}],
    names: ["Schedule 1"],
    active: 0,
    short: [],
    maps: {},
    outline: () => "",
    sectionOf: (c, i) => c.sections[i] || { term: "春夏", meetings: [] },
    match: (c, { module } = {}) => {
      const m = module ? byCode.get(module) : mods.find((x) => related(c, x));
      return m && { code: m.code, title: m.title, how: "strong" };
    },
    asked: newQuestion(),
    work: newWork(),
    ...over,
  };
}
const make = (p, more) =>
  view(p, "make_schedule", { for_nus_modules: ["all"], ...more });
const change = (p, args) => view(p, "change_schedule", args);
const picks = (p) => p.work.now.picks;
const whole = (card) => {
  const { parts } = card.options[0];
  parts.forEach((a, i) =>
    parts.slice(i + 1).forEach((b) => assert(!clash(a.s, b.s))),
  );
  return card;
};

test("a class is named, locked, and the rest moves around it", () => {
  const p = planner();
  whole(make(p));
  assert.equal(Object.keys(picks(p)).length, 3);
  // Wednesday morning is one class. Statistics also has one then, so it can't be there.
  const card = whole(
    change(p, {
      set_classes: [{ course: "intro to ai", day: "Wed", time: "08:00" }],
    }),
  );
  assert.equal(picks(p).AI1, 1);
  assert.deepEqual(p.work.now.locks, { AI1: 1 });
  assert(card.changes.some((x) => /^Locked Introduction/.test(x)));
  assert(card.mods.every((m) => m.fits));
  assert(card.options[0].parts.find((x) => x.c.code === "AI1").locked);
  // "Move the other things around" never moves it.
  const were = Object.keys(picks(p)).sort();
  whole(change(p, { others: "different" }));
  assert.deepEqual(Object.keys(picks(p)).sort(), were, "same courses");
  assert.equal(picks(p).AI1, 1);
});

test("one short question when several classes fit", () => {
  const p = planner();
  make(p);
  const before = structuredClone(p.work.now);
  const ask = change(p, { set_classes: [{ course: "CS3243", day: "Wed" }] });
  assert.equal(ask.kind, "choices");
  assert.equal(ask.options.length, 2);
  assert.deepEqual(Object.values(ask.told.means), ["AI1#2", "AI1#3"]);
  assert.deepEqual(p.work.now, before, "nothing moves until they choose");
  change(p, { set_classes: [{ course: "AI1#3" }] });
  assert.equal(picks(p).AI1, 2);
  // A teacher alone can also name one.
  change(p, { set_classes: [{ course: "AI1", teacher: "wang" }] });
  assert.equal(picks(p).AI1, 1);
});

test("another course is offered, never put in quietly", () => {
  const p = planner({
    courses: [...courses, course("AI9", "Artificial Intelligence", at(5, 1))],
  });
  make(p);
  const before = structuredClone(p.work.now);
  const code = Object.keys(before.picks).find((x) => x.startsWith("AI"));
  const [day, says] = code === "AI1" ? ["Sat", /^Artificial/] : ["Fri", /./];
  const ask = change(p, { set_classes: [{ course: code, day }] });
  assert.equal(ask.kind, "choices");
  assert.match(ask.title, /has no class on/);
  assert.match(ask.options[0], says);
  assert.deepEqual(p.work.now, before);
});

test("locks and wishes hold until the student gives them up", () => {
  const p = planner();
  make(p);
  change(p, { set_classes: [{ course: "AI1", day: "Mon" }] });
  change(p, { avoid_days: ["Fri"] });
  const card = whole(change(p, { drop: ["Statistics"] }));
  assert.deepEqual(p.work.now.wishes, { avoid_days: ["Fri"] });
  assert.deepEqual(p.work.now.locks, { AI1: 0 });
  assert(card.options[0].parts.every((x) => x.s.meetings[0].day !== 4));
  assert(!picks(p).ST1 && !picks(p).ST2);
  // A lock wins over a wish, and the card says so.
  const against = change(p, { avoid_days: ["Mon"] });
  assert.equal(picks(p).AI1, 0);
  assert.match(against.note, /is locked, so it stays/);
  change(p, { unlock: ["all"], stop_wishes: ["all"] });
  assert.deepEqual([p.work.now.locks, p.work.now.wishes], [{}, {}]);
});

test("a lock that makes something impossible is never dropped quietly", () => {
  const p = planner();
  make(p);
  change(p, { set_classes: [{ course: "ST1", day: "Wed" }] });
  const ask = change(p, {
    set_classes: [{ course: "AI1", day: "Wed", time: "08:00" }],
  });
  assert.equal(ask.kind, "choices");
  assert.match(ask.title, /Statistics is locked/);
  assert.deepEqual(p.work.now.locks, { ST1: 1 });
  // A module without room says why, with its closest class.
  const only = planner({
    courses: [courses[0], course("ST1", "Statistics", at(0, 1))],
  });
  make(only);
  const card = change(only, {
    set_classes: [{ course: "AI1", day: "Mon" }],
  });
  const out = card.mods.find((m) => m.code === "ST2334");
  assert.match(out.why, /Clashes with Introduction/);
  assert.equal(out.closest.c.code, "ST1");
});

test("swap, add and go back", () => {
  const p = planner();
  make(p);
  const first = structuredClone(p.work.now);
  const old = Object.keys(picks(p)).find((x) => x.startsWith("ST"));
  change(p, { swap: [old] });
  const other = old === "ST1" ? "ST2" : "ST1";
  assert(other in picks(p) && !(old in picks(p)));
  const added = whole(change(p, { add: ["Dance"] }));
  assert("DA1" in picks(p));
  assert(added.changes.includes("Added Dance"));
  change(p, { go_back: true });
  change(p, { go_back: true });
  assert.deepEqual(p.work.now, first);
  assert.match(change(p, { go_back: true }).error, /first schedule/);
  assert.match(change(p, { drop: ["Quarrying"] }).error, /Nothing here/);
});

test("a new schedule keeps the locks unless they start over", () => {
  const p = planner();
  make(p);
  change(p, { set_classes: [{ course: "AI1", day: "Fri" }] });
  make(p);
  assert.equal(picks(p).AI1, 3);
  make(p, { start_over: true });
  assert.deepEqual(p.work.now.locks, {});
});

test("the student's own schedule and its locks are the start without one", () => {
  const plans = [{ AI1: 0, DA1: 0 }];
  const p = planner({ plans, pins: { AI1: 0 } });
  change(p, { avoid_days: ["Fri"] });
  assert.deepEqual(picks(p), { AI1: 0, DA1: 1 });
  assert.deepEqual(p.work.now.locks, { AI1: 0 });
  assert.deepEqual(plans, [{ AI1: 0, DA1: 0 }], "their own is untouched");
  // Saving takes the locks along.
  const card = change(p, { lock: ["all"] });
  assert.deepEqual(card.options[0].change.held.sort(), ["AI1", "DA1"]);
});

test("it survives a reload, and the AI is told what holds", () => {
  const p = planner();
  make(p);
  change(p, { lock: ["CS3243"], avoid_days: ["Fri"] });
  const byCode = new Map(courses.map((c) => [c.code, c]));
  const back = unpack(pack({ work: p.work }, byCode), byCode).work;
  assert.deepEqual(back, p.work);
  const facts = profile({ ...p, work: back }).working_schedule;
  assert.deepEqual(facts.wishes, { avoid_days: ["Fri"] });
  assert.equal(facts.classes.filter((x) => x.locked).length, 1);
});

test("only the student's own words open a lock", () => {
  const p = planner();
  make(p);
  change(p, { set_classes: [{ course: "AI1", day: "Mon" }] });
  p.asked.words = "nothing on Mondays please";
  const card = change(p, { avoid_days: ["Mon"], unlock: ["all"] });
  assert.deepEqual(p.work.now.locks, { AI1: 0 });
  assert.match(card.note, /is locked, so it stays/);
  for (const words of [
    "unlock it",
    "you don't have to keep that one",
    "解锁",
  ]) {
    p.work.now.locks = { AI1: picks(p).AI1 };
    p.asked.words = words;
    change(p, { unlock: ["AI1"] });
    assert.deepEqual(p.work.now.locks, {}, words);
  }
});

test("without sharing, the AI hears nothing about the student's own schedule", () => {
  // What web/assist.mjs sends back after each call.
  const heard = (card) =>
    JSON.stringify(card.error ? card : { shown: true, ...card.told });
  const mine = {
    plans: [{ BO1: 1, ST2: 0, DA1: 0 }],
    pins: { BO1: 1, ST2: 0 },
  };
  for (const args of [
    // Clashes with one the student locked, which the AI must not learn.
    { set_classes: [{ course: "ST1", day: "Tue" }] },
    { set_classes: [{ course: "AI1" }] },
    { swap: ["dance"] },
    { lock: ["BO1#1"] },
    { drop: ["DA1"] },
    { others: "different" },
  ]) {
    const card = view(planner(mine), "change_schedule", args, false);
    assert.doesNotMatch(
      heard(card),
      /Botany|BO1|Dance|DA1|Statistics|ST2/,
      JSON.stringify(args),
    );
  }
});

// ---- The two suggested questions

test("a friend's class starts a schedule, with everything else around it", () => {
  for (const q of [
    "My friend is taking a certain class, plan my schedule around that",
    "my friend is taking a certain class, plan my schedule around that",
  ])
    assert(friendAsk(q));
  for (const q of [
    "My friend is taking yoga on Monday, plan my schedule around that",
    "Take the same classes as my friend on Friday",
    "make a schedule",
  ])
    assert(!friendAsk(q), q);
  // Nothing on screen yet, and the class is named in the answer.
  const p = planner();
  p.work.friend = true;
  const card = whole(
    change(p, { set_classes: [{ course: "AI1", day: "Mon" }] }),
  );
  assert.deepEqual(p.work.now.locks, { AI1: 0 });
  assert.deepEqual(card.changes, [
    "Locked Introduction to Artificial Intelligence",
  ]);
  assert(card.mods.length === 3 && card.mods.every((m) => m.fits));
  assert.deepEqual(p.work.past, [], "no empty week to go back to");
  // With a schedule on screen, its classes stay and the missing mods join.
  const own = planner({ plans: [{ DA1: 0 }] });
  own.work.friend = true;
  change(own, { set_classes: [{ course: "AI1", day: "Mon" }] });
  assert("DA1" in picks(own) && "BO1" in picks(own));
});

test("pressing one of several classes needs no AI", () => {
  const p = planner();
  const ask = change(p, {
    set_classes: [{ course: "AI1", day: "Wed" }],
    avoid_days: ["Fri"],
  });
  assert.equal(pressedChoice(p, "something else"), null);
  change(p, pressedChoice(p, ask.options[1]));
  assert.equal(picks(p).AI1, 2);
  assert.deepEqual(p.work.now.wishes, { avoid_days: ["Fri"] });
  assert.equal(pressedChoice(p, ask.options[1]), null, "used once");
});

test("a schedule never rests on a course nobody has judged", () => {
  const close = () => [{ c: courses[4], score: 2 }];
  const p = planner({
    goals: ["LS1001"],
    courses: courses.filter((c) => c.code !== "BO1"),
    close,
  });
  const card = make(p);
  assert(!card.options, "the guess is not put in a week");
  p.opinions = { LS1001: [["DA1", "Both move"]] };
  assert.equal(make(p).options[0].parts[0].c.code, "DA1");
});

test("fun classes fit the schedule and each other", () => {
  const p = planner({
    courses: [
      course("PE1G", "Yoga", at(0, 1), at(1, 1)),
      course("PE2G", "Boxing", at(1, 1), at(2, 1)),
      course("PE3G", "Rugby", at(3, 1)),
      course("BIO4G", "Colorful mushroom world", at(4, 1)),
      course("BIO5G", "Animal days", at(0, 1)),
      course("MATH6G", "Calculus Ⅱ", at(4, 6)),
      course("BO1", "Botany", at(0, 1)),
    ],
    plans: [{ BO1: 0 }],
  });
  assert(funAsk("Add some insane fun classes to my schedule"));
  assert(funAsk("More fun classes"));
  assert(!funAsk("Something fun that only meets in 单周"));
  assert(!funAsk("add my mods to my schedule"));
  const sent = JSON.stringify(funQuestion(p));
  assert(!/Calculus|Botany/.test(sent), "nothing dull, nothing of theirs");
  const picks = readFun(
    p,
    'Here: [["BIO4G","Meet weird fungi"],["PE1G","Stretch"],["BO1","x"],["NO1","y"]]',
  );
  assert.deepEqual(
    picks.map((x) => x[0]),
    ["BIO4G", "PE1G"],
  );
  assert.deepEqual(readFun(p, "sorry"), []);
  const all = [...picks, ["PE2G", "Punch"], ["PE3G", "Tackle"]];
  const card = funCards(p, all);
  assert.deepEqual(
    card.items.map((x) => [x.c.code, x.index]),
    [
      ["BIO4G", 0],
      ["PE1G", 1],
      ["PE2G", 1],
    ],
  );
  const more = funCards(
    p,
    all,
    card.items.map((x) => x.c.code),
  );
  assert.deepEqual(
    more.items.map((x) => x.c.code),
    ["PE3G"],
  );
  assert(funCards(p, []).items.length >= 3);
  assert.deepEqual(p.plans, [{ BO1: 0 }], "only suggested, never added");
});

test("one title under several codes counts as the course named", () => {
  const p = planner({
    courses: [
      ...courses,
      course("AI2", "Introduction to Artificial Intelligence", at(5, 1)),
    ],
  });
  make(p);
  const card = change(p, {
    set_classes: [
      { course: "introduction to artificial intelligence", day: "Sat" },
    ],
  });
  assert.equal(card.kind, "timetables");
  assert.deepEqual(p.work.now.locks, { AI2: 0 });
});

test("a course already in the schedule stays when the AI prefers another", () => {
  // Alike only in part, so the AI's own pick would otherwise be the only choice.
  const p = planner({
    plans: [{ ST2: 0 }],
    match: (c, { module } = {}) => {
      const m = mods.find((x) => related(c, x));
      return m && (!module || m.code === module)
        ? { code: m.code, title: m.title, how: "possible" }
        : null;
    },
    opinions: { ST2334: [["ST1", "Both cover statistics"]] },
  });
  change(p, { set_classes: [{ course: "DA1", day: "Fri" }] });
  assert("ST2" in picks(p) && !("ST1" in picks(p)));
});
