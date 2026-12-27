import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contrast, swatches } from "../web/paint.mjs";
import { clash } from "../web/core.mjs";
import { optionsFor } from "../web/switcher.mjs";
import { week } from "../web/week.mjs";

const at = (day, start, end, weeks) => ({ day, start, end, ...(weeks && { weeks }) });
const cls = (term, teacher, ...meetings) => ({ term, teacher, meetings, room: "" });
const course = {
  i: 0,
  code: "A1",
  title: "Course",
  sections: [
    cls("春夏", "Now", at(0, 1, 2), at(2, 3, 4)),
    cls("春夏", "Free", at(1, 1, 2), at(3, 3, 4)),
    cls("春", "Clash", at(0, 3, 4), at(4, 1, 2)),
    cls("夏", "Later", at(0, 1, 2)),
    cls("春夏", "No time"),
  ],
};
const other = { c: { i: 1, code: "B1", title: "<Other>" }, s: cls("春夏", "", at(4, 2, 3)) };
const find = (term) =>
  optionsFor({ sections: course.sections, now: 0, term, others: [other], clash });

test("the options are the other classes that meet in this half", () => {
  assert.deepEqual(find("春").map((x) => x.option), [1, 2]);
  assert.deepEqual(find("夏").map((x) => x.option), [1, 3]);
  assert.deepEqual(find("春").map((x) => x.clashes), [[], ["<Other>"]]);
});
test("every meeting of an option can be pressed, and a clash is said in words", () => {
  const { html } = week(
    [{ c: course, s: course.sections[0] }, other, ...find("春").map((x) => ({ ...x, c: course }))],
    "春",
    { hue: () => "", change: true, switching: "A1" },
  );
  assert.equal(html.match(/data-option="1"/g).length, 2);
  assert.equal(html.match(/data-option="2"/g).length, 2);
  assert.equal(html.match(/Clashes with &lt;Other&gt;/g).length, 2);
  assert.equal(html.match(/ switching"/g).length, 2);
  assert(!html.includes("data-open"));
});
test("outside the calendar a class still opens its course", () => {
  const { html } = week([{ c: course, s: course.sections[0] }], "春", { hue: () => "" });
  assert.equal(html.match(/data-open="0"/g).length, 2);
});
test("the words on a time to pick can be read, whatever the course's colour", () => {
  const css = readFileSync("web/style.css", "utf8"),
    dark = readFileSync("web/theme.css", "utf8");
  const part =
    css.match(/\.block\.option \{[^}]*var\(--shade\) (\d+)%, var\(--card\)/)[1] / 100;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b) =>
    "#" +
    rgb(a)
      .map((x, i) => Math.round(x * part + rgb(b)[i] * (1 - part)))
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
  const value = (text, name) =>
    text.match(new RegExp(`--${name}: (#[0-9a-f]{6}|white);`))[1].replace("white", "#ffffff");
  const shades = [
    ...[...css.matchAll(/--shade: (#[0-9a-f]{6})/g)].map((x) => x[1]),
    ...Object.keys(swatches),
    "#000000",
    "#ffffff",
  ];
  assert(shades.length > 30);
  for (const theme of [css, dark])
    for (const shade of shades)
      assert(
        contrast(value(theme, "ink"), mix(shade, value(theme, "card"))) >= 4.5,
        shade,
      );
});
test("the class being changed keeps pulsing, with nothing but its size", () => {
  const css = readFileSync("web/style.css", "utf8");
  assert.match(css, /^\.block\.switching \{[^}]*animation: pulse 1s ease infinite;/m);
  assert.match(css, /@keyframes pulse \{\s*50% \{\s*transform: scale\(1\.05\);\s*\}\s*\}/);
});
