import test from "node:test";
import assert from "node:assert/strict";
import { leadsFor } from "../web/leads.mjs";

const courses = [
  "Computer Control System Design",
  "Quality Control of Food",
  "Feedback Control",
  "Ancient Poetry",
  "History of Art",
  "Signals and Systems",
].map((title) => ({ title, zh: "" }));

test("lists the closest courses first and leaves out the rest", () => {
  const found = leadsFor({ title: "Feedback Control Systems" }, courses, (c) =>
    c.title.startsWith("Computer"),
  ).map((c) => c.title);
  assert.equal(found[0], "Feedback Control");
  assert(found.includes("Computer Control System Design"));
  assert(!found.includes("Ancient Poetry"));
  assert(!found.includes("Quality Control of Food"));
});
