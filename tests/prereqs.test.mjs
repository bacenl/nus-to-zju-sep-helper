import test from "node:test";
import assert from "node:assert/strict";
import { gradeText, jointText, progress, simplify } from "../web/prereqs.mjs";
import { met, normalize, readRule } from "../web/requirements.mjs";

const names = (node) => node.children.map((x) => x.code || x);

test("joins a choice inside a choice, and keeps the answer the same", () => {
  const rule = normalize({
    and: [
      "CS1010:D",
      { or: ["MA1521:D", { or: ["MA1511:D", "MA1521:D"] }] },
      { and: ["CS2030:D", { or: ["CS2040:D"] }] },
    ],
  });
  const simple = simplify(rule);
  assert.equal(simple.children.length, 4);
  assert.deepEqual(names(simple.children[1]), ["MA1521", "MA1511"]);
  for (const done of [
    [],
    ["CS1010", "MA1511"],
    ["CS1010", "MA1511", "CS2030"],
    ["CS1010", "MA1521", "CS2030", "CS2040"],
  ])
    assert.equal(met(simple, done), met(rule, done), done.join());
});
test("two of a list is not mixed with the choices inside it", () => {
  const simple = simplify(
    normalize({ nOf: [2, ["BB1000", { or: ["CC1000", "DD1000"] }, "EE1000"]] }),
  );
  assert.equal(jointText(simple), "2 of");
  assert.equal(simple.children.length, 3);
  assert.deepEqual(progress(simple, ["CC1000", "DD1000"]), [1, 2]);
});
test("says how much is done", () => {
  const all = simplify(normalize({ and: ["EE2026", { or: ["CG2028", "EE2028"] }] }));
  assert.equal(jointText(all), "all of");
  assert.equal(jointText(all.children[1]), "one of");
  assert.deepEqual(progress(all, []), [0, 2]);
  assert.deepEqual(progress(all, ["CG2028", "EE2028"]), [1, 2]);
  const one = simplify(normalize({ or: ["CG2028", "EE2028"] }));
  assert.deepEqual(progress(one, ["CG2028", "EE2028"]), [1, 1]);
  assert.deepEqual(progress(simplify(normalize("CS1010")), ["CS1010"]), [1, 1]);
});
test("lists the modules a code can stand for, unless there are many", () => {
  const rule = readRule(
    "If undertaking an Undergraduate Degree THEN must have completed 2 of any Courses beginning with GE4 at a grade of at least D",
    2026,
  );
  const few = simplify(rule, ["GE4220", "GE4221", "GE3204"]);
  assert.deepEqual(names(few), ["GE4220", "GE4221"]);
  assert.equal(jointText(few), "any 2 GE4…");
  const many = Array.from({ length: 20 }, (_, i) => "GE" + (4200 + i));
  assert.equal(simplify(rule, many).prefix, "GE4");
  const own = simplify(rule, many, ["GE4201"]);
  assert.equal(own.children[0].code, "GE4201");
  assert.deepEqual(progress(own, ["GE4201"]), [1, 2]);
  assert(!met(own, ["GE4201"]));
  assert(met(own, ["GE4201", "GE4202"]));
});
test("only an unusual grade is written out", () => {
  assert.equal(gradeText("D"), "");
  assert.equal(gradeText(), "");
  assert.equal(gradeText("B-"), "B- or better");
});
test("no rule gives no graph", () => assert.equal(simplify(null), null));
