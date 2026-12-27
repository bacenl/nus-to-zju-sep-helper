import test from "node:test";
import assert from "node:assert/strict";
import {
  addShare,
  checkShare,
  classMark,
  findShare,
  makeShare,
  pack,
  resolveShare,
  shareSite,
  unpack,
} from "../web/share.mjs";

const cls = (teacher, day, more = {}) => ({
  teacher,
  term: "春夏",
  raw: "day " + day,
  room: "",
  meetings: [{ day, start: 3, end: 5, weeks: "odd" }],
  ...more,
});
const course = (code, sections) => ({
  code,
  title: "Title " + code,
  zh: "课",
  sections,
});
const list = () => [
  course("AAA1001M", [cls("甲", 0), cls("乙", 1), cls("丙", 2)]),
  course("BBB1001M", [cls("丁", 3)]),
  course("CCC1001M", [cls("戊", 4, { raw: "", meetings: [] })]),
];
const mapOf = (courses) => new Map(courses.map((c) => [c.code, c]));
const empty = () => ({
  plans: [{}],
  names: ["Schedule 1"],
  maps: {},
  locked: [],
  times: {},
  notes: {},
});
const nusCodes = new Set(["CS2105", "CS3244", "EC1101E"]);
const s = "2026-2027-2";
const sender = () => ({
  ...empty(),
  plans: [{ AAA1001M: 1, BBB1001M: 0 }],
  maps: { AAA1001M: ["CS2105"], CCC1001M: ["CS3244"] },
  locked: ["AAA1001M", "CCC1001M"],
  notes: { AAA1001M: "a private note" },
});
const share = (state, more = {}, courses = list()) =>
  makeShare({
    semester: s,
    plans: state.plans.map((picks, i) => ({ name: state.names[i], picks })),
    state,
    byCode: mapOf(courses),
    ...more,
  });
const open = (content, state = empty(), courses = list(), more = {}) =>
  resolveShare(content, { state, byCode: mapOf(courses), nusCodes, ...more });

test("a schedule survives the link exactly, with its mapping and star", async () => {
  const text = await pack(share(sender()));
  assert.match(text, /^1z\.[\w-]+$/);
  const [plan] = open(await unpack(text)).plans;
  assert.deepEqual(plan.out, []);
  const [a, b] = plan.picks;
  assert.deepEqual([a.index, a.mapping, a.star], [1, "CS2105", true]);
  assert.deepEqual(a.section, list()[0].sections[1]);
  assert.deepEqual([b.index, b.mapping, b.star], [0, "", false]);
});

test("only what was ticked is in the link, and never a note", async () => {
  const plain = await unpack(await pack(share(sender())));
  assert.deepEqual([plain.w, plain.d], [[], []]);
  const text = JSON.stringify(plain);
  assert(!text.includes("private"));
  // A course outside the shared schedule says nothing about itself.
  assert(!text.includes("CCC1001M"));
  const more = await unpack(
    await pack(share(sender(), { want: ["CS3244"], passed: ["EC1101E"] })),
  );
  assert.deepEqual([more.w, more.d], [["CS3244"], ["EC1101E"]]);
});

test("a class that moved in the list is found again", () => {
  const moved = list();
  moved[0].sections.unshift(cls("新", 5));
  const [plan] = open(share(sender()), empty(), moved).plans;
  assert.equal(plan.picks[0].index, 2);
  assert.equal(plan.picks[0].section.teacher, "乙");
});

test("a changed or missing class is left out, never swapped for another", () => {
  const now = list().slice(0, 1);
  now[0].sections[1] = cls("乙", 6);
  const [plan] = open(share(sender()), empty(), now).plans;
  assert.deepEqual(plan.picks, []);
  assert.deepEqual(
    plan.out.map((x) => x.why),
    ["ZJU has changed this class", "Not in this course list"],
  );
});

test("a time the student typed in goes along", () => {
  const state = sender();
  const meetings = [{ day: 6, start: 1, end: 2 }];
  // One more class beside ZJU's own, and one that ZJU lists without a time.
  state.times = {
    AAA1001M: { term: "春", room: "Manual", from: 2, meetings },
    CCC1001M: { term: "夏", room: "Manual", from: 0, meetings },
  };
  state.plans = [{ AAA1001M: 3, CCC1001M: 0 }];
  const content = checkShare(share(state));
  const mine = empty();
  const [plan] = open(content, mine).plans;
  assert.deepEqual(
    plan.picks.map((p) => [p.index, p.section.term, p.section.meetings]),
    [
      [3, "春", meetings],
      [0, "夏", meetings],
    ],
  );
  addShare(mine, [plan]);
  assert.deepEqual(mine.times, state.times);
  // My own different time stays, and theirs is left out.
  const other = empty();
  other.times.AAA1001M = { ...state.times.AAA1001M, term: "夏" };
  assert.equal(
    open(content, other).plans[0].out[0].why,
    "You added a different time for it",
  );
});

test("adding never changes what is already there", () => {
  const mine = {
    ...empty(),
    plans: [{ AAA1001M: 0, BBB1001M: 0 }],
    maps: { AAA1001M: ["EC1101E"] },
  };
  const before = structuredClone(mine);
  const found = open(share(sender()), mine);
  assert.deepEqual(
    found.plans[0].picks.map((p) => [p.mine, p.kept]),
    [
      ["other", "EC1101E"],
      ["same", ""],
    ],
  );
  assert.deepEqual(addShare(mine, found.plans), ["Shared schedule"]);
  assert.deepEqual(addShare(mine, found.plans), ["Shared schedule 2"]);
  assert.deepEqual(mine.plans.slice(0, 1), before.plans);
  assert.deepEqual(mine.plans[1], { AAA1001M: 1, BBB1001M: 0 });
  assert.deepEqual(mine.maps, before.maps);
  // The course was already mine without a star, so it stays that way.
  assert.deepEqual(mine.locked, []);
});

test("modules I already have are not offered again", () => {
  const content = share(sender(), {
    want: ["CS2105", "CS3244", "ZZ9999"],
    passed: ["EC1101E"],
  });
  const found = open(content, empty(), list(), { want: ["CS2105"] });
  assert.deepEqual([found.want, found.passed], [["CS3244"], ["EC1101E"]]);
});

test("damaged, cut, old and newer links say so", async () => {
  const good = await pack(share(sender()));
  for (const bad of [
    "",
    "1z.",
    "1z.AAAA",
    good.slice(0, -9),
    "1q.AAAA",
    "0z.AAAA",
    good + "!",
  ])
    await assert.rejects(unpack(bad), /incomplete or damaged/, bad);
  await assert.rejects(unpack("2z.AAAA"), /newer version/);
  await assert.rejects(unpack("1j." + "A".repeat(70000)), /damaged/);
});

test("a small link that unpacks into a huge one is stopped", async () => {
  const text = await pack({ s, p: [], junk: "a".repeat(5_000_000) });
  assert(text.length < 60000);
  await assert.rejects(unpack(text), /damaged/);
});

test("content in the wrong shape is refused or cleaned", () => {
  const ok = { s, p: [["A", [["AAA1001M", 0, "abc"]]]] };
  assert.deepEqual(checkShare({ ...ok, notes: "x", state: {} }), {
    ...ok,
    m: [],
    k: [],
    t: [],
    w: [],
    d: [],
  });
  const bad = [
    null,
    [],
    { ...ok, s: "2026-2030-2" },
    { ...ok, s: 5 },
    { ...ok, p: {} },
    { ...ok, p: [null] },
    { ...ok, p: [[{}, []]] },
    { ...ok, p: [["A", [["__proto__", 0, ""]]]] },
    { ...ok, p: [["A", [["<b>x</b>", 0, ""]]]] },
    { ...ok, p: [["A", [["AAA1001M", 1.5, ""]]]] },
    { ...ok, p: Array(21).fill(["A", []]) },
    { ...ok, m: [["AAA1001M", "<img>"]] },
    { ...ok, w: ["constructor"] },
    { ...ok, t: [["AAA1001M", ["春", 0, "", [[0, 5, 2]]]]] },
    { ...ok, t: [["AAA1001M", ["x", 0, "", []]]] },
  ];
  for (const x of bad)
    assert.throws(() => checkShare(x), /damaged/, JSON.stringify(x));
  const [[name]] = checkShare({
    ...ok,
    p: [["\u202e a\nb" + "x".repeat(50), []]],
  }).p;
  assert.equal(name, "ab" + "x".repeat(28));
});

test("a browser without compression can still make a link", async () => {
  const kept = globalThis.CompressionStream;
  globalThis.CompressionStream = undefined;
  try {
    const text = await pack(share(sender()));
    assert.match(text, /^1j\./);
    assert.deepEqual(await unpack(text), checkShare(share(sender())));
  } finally {
    globalThis.CompressionStream = kept;
  }
});

test("a link is found in a pasted message", () => {
  assert.equal(
    findShare("Look: https://a.github.io/b/#s=1z.ab-_c\nbye"),
    "1z.ab-_c",
  );
  assert.equal(findShare("https://a.github.io/b/#build"), null);
});

test("links from a student's own computer go to the public page", () => {
  const own = {
    hostname: "127.0.0.1",
    origin: "http://127.0.0.1:4180",
    pathname: "/",
  };
  assert.equal(
    shareSite(own, "Someone/crossing"),
    "https://someone.github.io/crossing/",
  );
  const hosted = {
    hostname: "someone.github.io",
    origin: "https://someone.github.io",
    pathname: "/crossing/",
  };
  assert.equal(
    shareSite(hosted, "other/fork"),
    "https://someone.github.io/crossing/",
  );
});

test("two classes with the same teacher have different marks", () => {
  assert.notEqual(classMark(cls("甲", 0)), classMark(cls("甲", 1)));
});
