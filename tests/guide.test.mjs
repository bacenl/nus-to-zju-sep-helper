import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { busesBetween, findAnswers, points } from "../web/guide.mjs";
const read = (name) => JSON.parse(readFileSync("web/" + name, "utf8"));
const bus = read("bus.json");
const guide = read("guide.json");
const day = /^20\d\d-\d\d-\d\d$/;
const time = /^([01]\d|2[0-3]):[0-5]\d$/;
const sourced = (list) => {
  assert.ok(list.length);
  for (const { title, url } of list) {
    assert.ok(title);
    assert.match(
      url,
      /^https?:\/\/[^/]+\.(edu\.cn|gov\.cn|hangzhou\.com\.cn|nus\.edu\.sg|gov\.sg|gov\.uk)\//,
    );
  }
};

test("the bus timetable is complete and in time order", () => {
  assert.match(bus.checked, day);
  assert.match(bus.updated, day);
  sourced(bus.sources);
  for (const trip of bus.trips) {
    const where = JSON.stringify(trip);
    assert.ok(
      ["weekday", "weekend", "daily", "mon-thu"].includes(trip.days),
      where,
    );
    assert.ok(["student", "spare", "grad", "staff"].includes(trip.rider), where);
    assert.ok(trip.stops.length > 1, where);
    for (const [id] of trip.stops) assert.ok(bus.campuses[id], where);
    const times = trip.stops.map(([, at]) => at).filter((at) => at !== null);
    assert.ok(times.length, where);
    for (const at of times) assert.match(at, time, where);
    assert.deepEqual(times, [...times].sort(), where);
  }
  for (const loop of bus.loops)
    for (const at of loop.times) assert.match(at, time);
});

test("every answer has a topic, a source and a plain id", () => {
  assert.match(guide.checked, day);
  const topics = guide.topics.map((t) => t.id);
  const ids = guide.questions.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const item of guide.questions) {
    assert.ok(topics.includes(item.topic), item.id);
    assert.ok(item.q.endsWith("?") && item.a, item.id);
    sourced(item.sources);
  }
  for (const id of topics)
    assert.ok(
      guide.questions.some((item) => item.topic === id),
      id,
    );
});

const small = {
  trips: [
    {
      bus: "B",
      days: "weekday",
      rider: "spare",
      stops: [
        ["x", "09:00"],
        ["y", "09:40"],
      ],
    },
    {
      bus: "A",
      days: "mon-thu",
      rider: "student",
      stops: [
        ["x", "08:00"],
        ["z", null],
        ["y", "08:40"],
      ],
    },
    {
      bus: "C",
      days: "daily",
      rider: "staff",
      stops: [
        ["x", "07:00"],
        ["y", "07:40"],
      ],
    },
    {
      bus: "D",
      days: "weekend",
      rider: "grad",
      stops: [
        ["y", "10:00"],
        ["x", "10:40"],
      ],
    },
  ],
};
const names = (...args) => busesBetween(small, ...args).map((b) => b.bus);
test("bus search respects direction, day and time, and shows every bus", () => {
  assert.deepEqual(names("x", "y", { day: 0 }), ["C", "A", "B"]);
  assert.deepEqual(names("x", "y", { day: 4 }), ["C", "B"]);
  assert.deepEqual(names("x", "y", { day: 0, after: "08:30" }), ["B"]);
  assert.deepEqual(names("x", "y", { day: 6 }), ["C"]);
  assert.deepEqual(names("y", "x", { day: 5 }), ["D"]);
  assert.deepEqual(names("x", "x"), []);
  assert.deepEqual(names("x", "nowhere"), []);
});
test("a stop without a time stays unknown and keeps its place", () => {
  const [found] = busesBetween(small, "z", "y", { day: 1 });
  assert.equal(found.depart, null);
  assert.equal(found.arrive, "08:40");
  assert.deepEqual(names("z", "y", { after: "08:41" }), []);
});

test("search finds the question a student means", () => {
  const first = (query) => findAnswers(guide, query)[0]?.id;
  assert.equal(first("Which visa?"), "visa");
  assert.equal(first("how do I get a mappings approved"), "mapping");
  assert.equal(first("mapping"), "mapping");
  for (const [query, id] of [
    ["pray", "pray"],
    ["mosque", "pray"],
    ["prayer room", "pray"],
    ["church", "church"],
    ["doctor", "doctor"],
    ["hospital", "doctor"],
    ["SIM card", "sim"],
    ["phone number", "sim"],
    ["payment", "payment"],
    ["alipay", "payment"],
    ["cash", "payment"],
    ["money", "payment"],
    ["fees", "roomcost"],
    ["emergency", "emergency"],
    ["police", "emergency"],
    ["lost passport", "lostpassport"],
    ["taxi", "city"],
    ["VPN", "internet"],
    ["mental health", "counselling"],
    ["laundry", "laundry"],
    ["gym", "gym"],
    ["plug", "weather"],
    ["accommodation", "room"],
    ["visa", "visa"],
    ["bus", "bus"],
    ["bus fare", "bus"],
    ["X2", "visa"],
    ["residence permit", "leave"],
    ["medical check", "medical"],
    ["bank card", "bank"],
    ["minimum credits", "load"],
  ])
    assert.equal(first(query), id, query);
  for (const [query, id] of [
    ["science mapping", "mapping-science"],
    ["FASS", "mapping-fass"],
    ["CDE", "mapping-cde"],
    ["engineering", "mapping-cde"],
    ["business", "mapping-business"],
    ["law", "mapping-law"],
    ["computing mapping", "mapping-computing"],
    ["NUS College", "mapping-nusc"],
    ["nursing", "mapping-other"],
  ])
    assert.equal(first(query), id, query);
  assert.equal(first("airport"), "airport");
  assert.equal(first("sick"), "doctor");
  assert.equal(first("which months does the semester cover"), "calendar");
  assert.equal(first("semester dates"), "calendar");
  assert.equal(first("exams"), "calendar");
  assert.equal(first("food"), "halal");
  assert.equal(first("halal"), "halal");
  assert.equal(first("I don't eat pork"), "halal");
  assert.equal(first("vegetarian"), "halal");
  assert.deepEqual(findAnswers(guide, "zzzz"), []);
  assert.equal(findAnswers(guide, " ").length, guide.questions.length);
});

test("long answers become a first line and points without losing words", () => {
  for (const { id, a } of guide.questions) {
    const { lead, rest } = points(a);
    assert(lead.length >= 20 || !rest.length, id);
    assert.equal([lead, ...rest].join(" "), a.replace(/\s+/g, " "), id);
  }
});
