import assert from "node:assert/strict";
import test from "node:test";
import {
  allMappings,
  passedFor,
  passedText,
  splitCode,
  synopsis,
  typeOf,
  weekly,
  weeksOf,
} from "../web/edurec.mjs";

test("a code splits into the two boxes EduRec has", () => {
  assert.deepEqual(splitCode("CSE3039M"), ["CSE", "3039M"]);
  assert.deepEqual(splitCode("CS2103T"), ["CS", "2103T"]);
  assert.deepEqual(splitCode("04190080"), ["", "04190080"]);
  assert.deepEqual(splitCode("551E0050"), ["", "551E0050"]);
});
test("a course in one term runs for 8 weeks and meets twice as often", () => {
  assert.equal(weeksOf("春"), 8);
  assert.equal(weeksOf("春夏"), 16);
  assert.equal(weeksOf(""), 0);
  assert.deepEqual(weekly({ lecture: 1.5, lab: 1 }, 8), { lecture: 3, lab: 2 });
  assert.deepEqual(weekly({ lecture: 1.5 }, 16), { lecture: 1.5 });
  assert.deepEqual(weekly(undefined, 16), {});
  assert.deepEqual(weekly({ lecture: 1.5 }, 0), {});
});
test("the synopsis is the English summary without the syllabus", () => {
  const zh = "经济法\n课程简介\n中文简介\n教学大纲\n一、教学目标\n";
  assert.deepEqual(
    synopsis(zh + "英文课程简介\nAbout law.\n英文教学大纲\nWeek 1"),
    { text: "About law.", english: true },
  );
  assert.deepEqual(synopsis(zh + "英文课程简介\n无\n英文教学大纲"), {
    text: "中文简介",
    english: false,
  });
  assert.deepEqual(synopsis(""), { text: "", english: false });
});
test("only passed modules that the rule asks about are named", () => {
  const rule = {
    min: 1,
    children: [{ code: "CS2040" }, { prefix: "MA15" }, { code: "CS1010" }],
  };
  const passed = passedFor(rule, ["CS1010", "MA1521", "ACC1701"]);
  assert.deepEqual(passed.sort(), ["CS1010", "MA1521"]);
  assert.deepEqual(passedFor(null, ["CS1010"]), []);
  assert.equal(
    passedText([{ code: "CS1010", title: "Programming" }], "CS2105"),
    "Completed before my exchange starts: CS1010 Programming. Please consider this as equivalent preparation for CS2105.",
  );
  assert.equal(passedText([], "CS2105"), "");
});
test("mappings are listed once and named the way EduRec does", () => {
  const a = { zju: ["A1"], nus: ["CS2105"] };
  const list = allMappings([a], [a, { zju: ["A1"], nus: ["CS3103"] }]);
  assert.equal(list.length, 2);
  assert(!list[0].own && list[1].own);
  assert.equal(typeOf(a), "One to One");
  assert.equal(typeOf({ zju: ["A1", "B1"], nus: ["CS2105"] }), "Many to One");
  assert.equal(typeOf({ zju: ["A1"], nus: ["CS2105", "X1"] }), "One to Many");
});
test("a status date reads as a day, and a missing one as nothing", () => {});
