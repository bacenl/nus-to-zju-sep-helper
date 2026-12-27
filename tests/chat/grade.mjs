// Checks saved answers against the course data, never against the AI's word.
//   node tests/chat/grade.mjs scratch/chat/mine [another folder ...]
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { campusOf, clash, termOf } from "../../web/core.mjs";
import { matcher } from "../../web/match.mjs";
import { assess, related, versions } from "./modules.mjs";
import { audience, englishPart } from "../../web/zju.mjs";
import { outlineLanguage } from "../../web/advisor.mjs";
import { cases } from "./cases.mjs";

const json = (name) => JSON.parse(readFileSync("web/" + name));
const folder = "semesters/2026-2027-2/";
const { courses } = json(folder + "courses.json"),
  outlines = json(folder + "outlines.json");
const outline = (c) => outlines[c.code] || "";
const nus = versions(
  json("nus.json"),
  json("nusabout.json"),
  json("trees.json"),
);
const byCode = new Map(nus.map((m) => [m.code, m])),
  byZju = new Map(courses.map((c) => [c.code, c]));
const { strength } = matcher(nus, outline);
const days = ["mon", "tue", "wed", "thu", "fri"];

export function grade(saved) {
  const test = cases.find((x) => x.id === saved.id);
  const last = saved.turns.at(-1),
    done = (test.me.completed || "").split(" ").filter(Boolean);
  const problems = [...saved.errors.map((x) => "page error: " + x)];
  const look = ({ code, index, reason, mapping }) => {
    const c = byZju.get(code),
      s = c?.sections[index] || {
        term: "",
        meetings: [],
        room: "",
        teachingMode: "",
      };
    if (!c) problems.push(code + " does not exist");
    const all = nus.filter((m) => related(c, m));
    const usable = all.find((m) => assess(m, done) === "ok");
    const m = byCode.get(mapping?.code) || usable || all[0];
    return {
      id: code + "#" + (index + 1),
      c,
      s,
      reason,
      said: mapping,
      mapping: m && {
        code: m.code,
        how: strength(c, m),
        prerequisites: { ok: "met" }[assess(m, done)] || assess(m, done),
      },
      near: (x) => related(c, byCode.get(x)),
      english: Boolean(
        outlineLanguage(outline(c)) ||
        (/[a-z]{4}/i.test(englishPart(outline(c))) &&
          /english/i.test(outline(c))),
      ),
    };
  };
  const found = last.cards.flatMap((x) => x.items || []).map(look);
  const tables = last.cards
    .filter((x) => x.kind === "timetables")
    .flatMap((x) => x.options)
    .map((o) => {
      const parts = o.parts.map(look);
      return {
        ...o,
        parts,
        credits: parts.reduce((n, x) => n + x.c.credit, 0),
        days: (half) =>
          new Set(
            parts.flatMap((x) =>
              x.s.meetings
                .filter((m) => termOf(m, x.s).includes(half))
                .map((m) => m.day),
            ),
          ).size,
      };
    });
  const said = [
    last.text,
    ...last.cards.flatMap((x) => [
      x.title,
      x.note,
      ...(x.items || []).map((i) => i.reason),
      ...(x.kind === "timetables"
        ? x.options.flatMap((o) => [o.name, o.reason])
        : []),
    ]),
  ]
    .filter(Boolean)
    .join("\n");
  const r = {
    said,
    courses: found,
    tables,
    words: said,
    screen: last.screen,
    kinds: last.cards.map((x) => x.kind),
    shown: last.cards.length,
    // Cards count in full, with what "Show more" still hides.
    answered: (code) =>
      last.screen.includes(code) ||
      last.cards.some(
        (x) =>
          (x.items || [])
            .concat(
              (x.kind === "timetables" ? x.options : []).flatMap(
                (o) => o.parts,
              ),
            )
            .some((i) => i.mapping?.code === code) ||
          x.mods?.some(
            (m) => m.code === code && (m.why || m.fits || m.courses.length),
          ),
      ),
    asked:
      last.cards.some((x) => x.kind === "choices") || /\?\s*$/.test(last.text),
    confirm: last.cards.flatMap((x) => (x.kind === "confirm" ? x.rows : [])),
    clashesWith: (x, ids) =>
      ids.some((id) => {
        const [code, n] = id.split("#");
        return code !== x.c.code && clash(byZju.get(code).sections[n - 1], x.s);
      }),
  };
  // True of every answer.
  if (last.error) problems.push("ended with an error: " + last.error);
  if (!last.screen.trim()) problems.push("empty answer");
  const words = last.text.split(/\s+/).length;
  if (words > 75) problems.push(words + " words of text");
  for (const t of tables) {
    t.parts.forEach((a, i) =>
      t.parts
        .slice(i + 1)
        .forEach(
          (b) =>
            clash(a.s, b.s) &&
            problems.push(`"${t.name}" has a clash: ${a.id} ${b.id}`),
        ),
    );
    // A week said to stay on one campus must have every room there.
    const stays =
      /\b(?:stay|all|only|entire)\w* (?:on|at|in) (Zijingang|Yuquan|Xixi)\b/i.exec(
        t.name + ". " + t.reason,
      );
    const zh = { zijingang: "紫金港", yuquan: "玉泉", xixi: "西溪" };
    if (
      stays &&
      t.parts.some(
        (x) => x.s.room && !x.s.room.includes(zh[stays[1].toLowerCase()]),
      )
    )
      problems.push(`"${t.name}" isn't all at ${stays[1]}`);
    // A free day it promises must be free all semester, unless it names the half.
    for (const [, d] of (t.name + ". " + t.reason)
      .toLowerCase()
      .matchAll(/\b(mon|tue|wed|thu|fri)[a-z]*(?: is| are|s)? (?:free|off)\b/g))
      if (
        !/[春夏]/.test(t.name + t.reason) &&
        t.parts.some((x) => x.s.meetings.some((m) => m.day === days.indexOf(d)))
      )
        problems.push(`"${t.name}" says ${d} is free`);
    // Names a course that is not in the timetable.
    for (const c of courses)
      if (
        c.title.split(" ").length > 2 &&
        c.title.length > 16 &&
        t.reason.toLowerCase().includes(c.title.toLowerCase()) &&
        !t.parts.some((x) => x.c.title === c.title)
      )
        problems.push(`"${t.name}" talks about ${c.title}, which isn't in it`);
  }
  for (const x of [...found, ...tables.flatMap((t) => t.parts)]) {
    if (audience(x.s.audience)?.level === "closed")
      problems.push(x.id + " is closed to this student");
    // An NUS module it names must be one the app's own matching allows.
    for (const [code] of (x.reason || "").matchAll(
      /\b[A-Z]{2,3}\d{4}[A-Z]{0,2}\b/g,
    ))
      if (byCode.has(code) && !x.near(code))
        problems.push(`${x.id} claims ${code}`);
  }
  problems.push(...test.ok(r));
  const listed = [...found, ...tables.flatMap((t) => t.parts)];
  return {
    id: saved.id,
    problems: [...new Set(problems)],
    first: last.first,
    total: last.total,
    rounds: last.rounds,
    sent: last.sent,
    listed: listed.length,
    mapped: listed.filter((x) => x.said !== undefined).length,
  };
}
const middle = (list) =>
  list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];
for (const dir of process.argv.slice(2)) {
  const results = cases
    .filter((x) => existsSync(join(dir, x.id + ".json")))
    .map((x) => grade(JSON.parse(readFileSync(join(dir, x.id + ".json")))));
  for (const x of results)
    if (x.problems.length)
      console.log("✕ " + x.id + ": " + x.problems.slice(0, 4).join("; "));
  const good = results.filter((x) => !x.problems.length).length,
    sum = (k) => results.reduce((n, x) => n + x[k], 0);
  console.log(
    `${dir}: ${good} of ${results.length} right. Middle values: first words ${middle(results.map((x) => x.first))} ms, whole answer ${middle(results.map((x) => x.total))} ms, ${middle(results.map((x) => x.rounds))} rounds, ${Math.round(middle(results.map((x) => x.sent)) / 1000)} KB sent. Mapping stated on ${sum("mapped")} of ${sum("listed")} courses.`,
  );
}
