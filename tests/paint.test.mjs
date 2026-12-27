import test from "node:test";
import assert from "node:assert/strict";
import { contrast, inkOn, lookOf, rules, swatches } from "../web/paint.mjs";

test("words can be read on any colour a student picks", () => {
  const steps = ["00", "33", "66", "80", "99", "cc", "ff"];
  for (const r of steps)
    for (const g of steps)
      for (const b of steps) {
        const hex = "#" + r + g + b;
        assert(contrast(hex, inkOn(hex)) >= 4.5, hex);
      }
  for (const hex of Object.keys(swatches))
    assert(contrast(hex, inkOn(hex)) >= 4.5, hex);
});
test("only a real colour becomes a rule, and each course has its own", () => {
  assert.equal(rules({ A1: "red;}body{display:none" }), "");
  assert.equal(rules(), "");
  assert.match(rules({ A1: "#ffb3d1" }), /^\.of-A1\{--shade:#ffb3d1;/);
  assert.notEqual(lookOf("A.1"), lookOf("A1"));
  assert.match(lookOf("A(1)中"), /^[\w-]+$/);
});
