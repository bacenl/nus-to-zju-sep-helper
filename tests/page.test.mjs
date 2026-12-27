import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pageProblems, settings } from "../scripts/page.mjs";

const real = JSON.parse(readFileSync("web/config.json", "utf8"));
const page = (changes = {}) => ({
  "index.html": `<!doctype html><html lang="en"><!-- ${real.chat} -->`,
  "config.json": JSON.stringify(real),
  "pilot.json": '{"year":"2026-2027"}',
  "nus.json": '{"year":"2026-2027","courses":[{"code":"CS2105"}]}',
  "nusabout.json": "{}",
  ...changes,
});
const check = (files) =>
  pageProblems(Object.keys(files), (name) => files[name], [
    "index.html",
    "config.json",
    "pilot.json",
    "debug.mjs",
  ]);

test("the page keeps every setting and only changes the repository", () => {
  assert.deepEqual(settings(real, "someone/copy"), {
    ...real,
    repo: "someone/copy",
  });
  assert.deepEqual(settings(real), real);
  assert.deepEqual(check(page()), []);
});
test("a page without a setting, or with something extra, is refused", () => {
  const { syllabusFrom, ...lost } = real;
  const wrong = [
    { "config.json": JSON.stringify(lost) },
    { "config.json": JSON.stringify({ syllabusFrom }) },
    { "config.json": "" },
    { "index.html": '<!doctype html><html data-debug lang="en">' },
    { "index.html": '<!doctype html><html lang="en">' },
    { "nus.json": '{"year":"2025-2026","courses":[{"code":"CS2105"}]}' },
    { "semesters/2026-2027-2/local.json": "{}" },
    { "debug.mjs": "" },
    { "notes.txt": "" },
  ];
  for (const change of wrong)
    assert.notDeepEqual(check(page(change)), [], JSON.stringify(change));
});
