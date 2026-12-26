import assert from "node:assert/strict";
import test from "node:test";
import { campusOf, matches } from "./web/core.mjs";
import { busFor, trips, tripText } from "./web/travel.mjs";

const pick = (title, room, start, end, extra = {}) => ({
  course: { title },
  section: {
    term: "春夏",
    room,
    meetings: [{ day: 0, start, end, ...extra }],
  },
});
test("reads the campus only when every room agrees", () => {
  assert.equal(campusOf({ room: "紫金港西1-503; 紫金港东4-511" }), "zijingang");
  assert.equal(campusOf({ room: "玉泉教7-202" }), "yuquan");
  assert.equal(campusOf({ room: "玉泉教7-202; 紫金港西1-503" }), "");
  assert.equal(campusOf({ room: "留学生楼" }), "");
  assert.equal(campusOf({}), "");
});
test("filters classes by campus", () => {
  const c = { credit: 2 };
  const [here, there] = ["玉泉教7", "紫金港西1"].map((room) => ({
    room,
    meetings: [],
  }));
  assert(matches(c, [there, here], { campus: "yuquan" }));
  assert(!matches(c, [there], { campus: "yuquan" }));
});
test("finds a change of campus between neighbouring classes", () => {
  const a = pick("A", "紫金港西1", 3, 5),
    b = pick("B", "玉泉教7", 6, 8);
  const [t, ...rest] = trips([b, a], "春");
  assert.equal(rest.length, 0);
  assert.deepEqual(
    [t.from, t.to, t.leave, t.start],
    ["zijingang", "yuquan", "12:25", "13:25"],
  );
  assert.deepEqual(trips([a, pick("C", "紫金港西1", 6, 8)]), []);
  assert.deepEqual(trips([a, pick("C", "Unknown", 6, 8)]), []);
  // Odd and even weeks never meet.
  assert.deepEqual(
    trips([
      pick("A", "紫金港西1", 3, 5, { weeks: "odd" }),
      pick("B", "玉泉教7", 6, 8, { weeks: "even" }),
    ]),
    [],
  );
});
test("prefers a student bus and needs one that arrives before class", () => {
  const trip = { day: 0, from: "a", to: "b", leave: "12:25", start: "13:25" };
  const bus = (rider, depart, arrive) => ({
    bus: "1",
    days: "daily",
    rider,
    stops: [
      ["a", depart],
      ["b", arrive],
    ],
  });
  const find = (...list) => busFor({ trips: list }, trip)?.depart;
  assert.equal(find(bus("student", "12:30", "13:10")), "12:30");
  assert.equal(find(bus("student", "12:50", "13:30")), undefined);
  assert.equal(find(bus("student", "12:30", null)), undefined);
  assert.equal(find(bus("student", "12:26", "13:00")), undefined);
  assert.equal(find(bus("staff", "12:30", "13:10")), undefined);
  assert.equal(
    find(bus("spare", "12:30", "13:10"), bus("student", "12:40", "13:20")),
    "12:40",
  );
  assert.equal(find(bus("spare", "12:30", "13:10")), "12:30");
});

test("a Zhoushan class is in another city, with no bus offered", () => {
  const picks = [
    pick("Sea", "舟山教学楼-124", 1, 2),
    pick("Maths", "紫金港东1-101", 6, 7),
  ];
  assert.equal(campusOf(picks[0].section), "zhoushan");
  const [trip] = trips(picks);
  const said = tripText({ trips: [] }, trip);
  assert.match(said.text, /different cities/);
  assert.equal(said.trip, null);
  assert.equal(said.day, 0);
});
test("an afternoon class has no morning meeting", () => {
  const class_ = (...starts) => ({
    term: "春",
    meetings: starts.map((start, day) => ({ day, start, end: start + 1 })),
  });
  const shows = (section) => matches({}, [section], { time: "afternoon" });
  assert.equal(shows(class_(6, 7)), true);
  assert.equal(shows(class_(6, 3)), false);
});
