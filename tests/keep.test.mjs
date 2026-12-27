import test from "node:test";
import assert from "node:assert/strict";
import {
  BadBackup,
  clearsUnvisited,
  contents,
  doneBefore,
  lastWorkedOn,
  makeBackup,
  readBackup,
  shouldSuggest,
  tidyColumns,
  tidyProfile,
  tidyShades,
  tidyState,
} from "../web/keep.mjs";

const spring = "crossing-2026-2027春夏-local";
const state = {
  picked: { AAA1001G: 0 },
  plans: [{ AAA1001G: 0 }, { AAA1001G: 1, BBB1002G: 0 }],
  names: ["Mine", "Plan 2"],
  active: 1,
  notes: { AAA1001G: "Ask about the exam" },
  maps: { AAA1001G: ["CS2105"] },
  times: { BBB1002G: { term: "春夏", from: 0, meetings: [{ day: 1, start: 3, end: 4 }] } },
  mappings: [{ zju: ["AAA1001G"], nus: ["CS2105"] }],
  progress: { "AAA1001G>CS2105": { stage: "approved" } },
  colours: { AAA1001G: "#ffb3d1" },
  hidden: ["AAA1001G"],
};
const store = {
  [spring]: JSON.stringify(state),
  completed: "CS1010 MA1521",
  targets: "CS2105",
  nusProfile: JSON.stringify({ current: ["CS2030"], must: [], about: { year: "Year 2", degrees: ["Computer Science"] } }),
  semester: "2026-2027-2",
  setup: "finished",
  shades: '{"AAA1001G zijingang":3}',
};
const backup = (more = {}) => {
  const all = { ...store, ...more };
  return makeBackup(Object.keys(all), (name) => all[name], "2026-12-27");
};

test("saved work opens with every part in place", () => {
  const s = tidyState(state);
  assert.equal(s.picked, s.plans[1]);
  assert.deepEqual(s.names, ["Mine", "Schedule 2"]);
  assert.deepEqual(s.short, []);
  assert.deepEqual(s.times, state.times);
  assert.deepEqual(s.colours, state.colours);
  assert.deepEqual(s.progress, state.progress);
  const kept = tidyState({ ...state, progress: { x: { stage: "submitted", date: "2027-01-09" }, y: 3 } });
  assert.deepEqual(Object.keys(kept.progress), ["x"]);
  // A backup is untrusted, and the status becomes part of the page.
  const odd = tidyState({ ...state, progress: { x: { stage: '"><b>' } } });
  assert.deepEqual(odd.progress, {});
  assert.deepEqual(s.hidden, state.hidden);
  assert.deepEqual(tidyState({ colours: { A: "red;x", B: "#fff" } }).colours, {});
  const first = tidyState({ picked: { AAA1001G: 2 }, maps: { X: ["A", "B"] } });
  assert.deepEqual(first.plans, [{ AAA1001G: 2 }]);
  assert.deepEqual([first.maps, first.legacy], [{ X: [] }, { X: ["A", "B"] }]);
  assert.deepEqual(tidyState({}).plans, [{}]);
});
test("damaged parts are left out and reported, and the rest stays", () => {
  let lost = 0;
  const s = tidyState(
    { ...state, active: 9, notes: "x", locked: ["A", 4], held: ["A"], plans: [{ A: 0, B: null }] },
    () => lost++,
  );
  assert.equal(lost, 3);
  assert.deepEqual([s.active, s.notes, s.locked, s.held, s.plans], [0, {}, ["A"], ["A"], [{ A: 0 }]]);
  for (const bad of [null, [], "x", { plans: "x" }, { plans: [null] }])
    assert.throws(() => tidyState(bad));
  assert.deepEqual(tidyProfile({ must: 3, planned: [], about: { year: 2, campus: "yuquan" } }), {
    current: [],
    must: [],
    about: { campus: "yuquan" },
  });
  // Something that isn't a module code used to stop the page from opening.
  const { current, must } = tidyProfile({
    current: ["<b>", "CS2105"],
    must: ["", "MA1521"],
  });
  assert.deepEqual([current, must], [["CS2105"], ["MA1521"]]);
  assert.deepEqual(tidyShades("{oops"), {});
});
test("a backup brings back everything", () => {
  const { saved, data } = readBackup(backup());
  assert.equal(saved, "2026-12-27");
  assert.deepEqual(Object.keys(data).sort(), Object.keys(store).sort());
  assert.deepEqual(JSON.parse(data[spring]).notes, state.notes);
  assert.deepEqual(JSON.parse(data[spring]).progress, state.progress);
  const has = contents(data);
  assert.deepEqual(has.semesters[0].plans, [
    { name: "Mine", size: 1 },
    { name: "Schedule 2", size: 2 },
  ]);
  assert.deepEqual([has.done, has.wanted, has.any], [3, 1, true]);
});
test("the old list of mods being taken joins the ones done", () => {
  const { data } = readBackup(backup({ completed: "CS1010 CS2030" }));
  assert.deepEqual(doneBefore(data.completed, JSON.parse(data.nusProfile)), ["CS1010", "CS2030"]);
  assert.deepEqual(doneBefore("MA1521", { current: ["CS2030"] }), ["MA1521", "CS2030"]);
  assert.deepEqual(doneBefore(null, {}), []);
});
test("a backup never holds sign-ins, keys, chats or anything unknown", () => {
  const text = backup({ "chatgpt-token": "secret1", apiKey: "secret2", chat: "secret3", cook: "secret4", "spare-x": "secret5" });
  assert(!text.includes("secret"));
  const file = JSON.parse(text);
  file.data.apiKey = "secret";
  assert(!("apiKey" in readBackup(JSON.stringify(file)).data));
});
test("a file that is no backup, or is damaged, says so", () => {
  const refuses = (text, words) =>
    assert.throws(() => readBackup(text), (e) => e instanceof BadBackup && words.test(e.message));
  refuses("hello", /isn't a backup/);
  refuses("null", /isn't a backup/);
  refuses(backup().slice(0, -40), /isn't a backup/);
  refuses("https://someone.github.io/crossing/#s=1abc", /shared schedule/);
  const change = (f) => {
    const file = JSON.parse(backup());
    f(file);
    return JSON.stringify(file);
  };
  refuses(change((x) => (x.version = 2)), /newer version/);
  refuses(change((x) => (x.data[spring] = "{}x")), /nothing was changed/);
  // A setting that makes no sense starts over.
  const { data } = readBackup(change((x) => (x.data.semester = "<b>")));
  assert(!("semester" in data));
});
test("the newest semester with work in it is found", () => {
  const all = {
    [spring]: JSON.stringify(state),
    "crossing-2027-2028秋冬-local": '{"plans":[{}]}',
    "crossing-2025-2026秋冬-local": "{damaged",
  };
  assert.equal(lastWorkedOn(Object.keys(all), (n) => all[n]), "2026-2027-2");
  assert.equal(lastWorkedOn([], () => null), undefined);
});
test("a backup is suggested only when there is something to lose", () => {
  const now = Date.now(),
    ask = (more) =>
      shouldSuggest({ state: tidyState(state), done: [], goals: [], last: 0, changed: () => true, now, ...more });
  assert(ask({}));
  assert(!ask({ state: tidyState({}) }));
  assert(ask({ state: tidyState({}), done: ["A", "B", "C", "D", "E"] }));
  assert(!ask({ last: now - 864e5 }));
  assert(ask({ last: now - 8 * 864e5 }));
  assert(!ask({ last: now - 8 * 864e5, changed: () => false }));
});
test("browsers that clear sites after a week are known", () => {
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
  assert(clearsUnvisited(safari + " Version/18.0 Mobile/15E148 Safari/604.1", false));
  assert(clearsUnvisited(safari + " CriOS/140.0 Mobile/15E148 Safari/604.1", false));
  assert(!clearsUnvisited(safari, true));
  assert(!clearsUnvisited("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36", false));
  assert(!clearsUnvisited("Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0", false));
});

test("the widths of the columns are kept in a backup, and nonsense is left out", () => {
  const text = '{"main":0.61,"cook":0.4}';
  const file = makeBackup(["columns"], () => text, "2026-12-27");
  assert.equal(readBackup(file).data.columns, text);
  assert.deepEqual(tidyColumns('{"main":7,"cook":"0;}body{","other":0.5}'), {});
  for (const bad of [null, "", "[]", "{", "3"]) assert.deepEqual(tidyColumns(bad), {});
});
