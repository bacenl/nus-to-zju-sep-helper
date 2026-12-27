// Fun classes for "Add some insane fun classes to my schedule". The app makes the list
// and checks the times, and the AI only says which ones sound most fun. The list holds
// nothing about the student, so it works the same without sharing. No page code.
import { clash } from "./core.mjs";
import {
  campuses,
  classesOf,
  forOthers,
  mappingOf,
  needsMore,
  placesLeft,
} from "./conditions.mjs";
import { partsOf } from "./draft.mjs";

// Asks for fun and nothing else. Any other wish, such as a day, is for the AI.
const PLAIN =
  /^(add|put|find|show|give|get|suggest|me|i|want|need|some|something|a|an|few|any|more|other|others|another|really|very|super|insane|insanely|crazy|wild|weird|cool|random|fun|funny|funnest|class|classes|courses?|to|in|into|for|on|my|the|this|schedule|timetable|week|semester|zju|please|pls|can|could|you|that|are|is|which|what|just|and|ok|okay|hi|hey|now)$/;
export function funAsk(question) {
  const words = question.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  return words.some((w) => /^fun/.test(w)) && words.every((w) => PLAIN.test(w));
}
// Courses every ZJU student must take, exams in disguise, and levels to work up to.
const DULL =
  /calculus|algebra|mathematical|statistic|operations research|physics|mechanics|magnetism|chemistry|experiment|college english|academic english|college writing|career|laborator|programming|management|economics|law\b|marx|electrical|engineering|for girls|intermediate|advanced|\((h)\)|[Ⅱ-Ⅴ]/i;
const FUN =
  /yoga|danc|\bsing|music|boxing|taekwondo|tai chi|martial|rugby|cheer|flute|piano|erhu|astronomy|space|mushroom|animal|art\b|colou?r|memory|audio|climb|outward/i;
const open = (p, c) =>
  classesOf(p, c)
    .map((s, i) => ({ s, i }))
    .filter(
      ({ s }) => s.meetings.length && !forOthers(s) && placesLeft(s) !== 0,
    );
export function funPool(p) {
  const seen = new Set();
  return p.courses
    .filter(
      (c) =>
        /^[A-Z]+\d+G/.test(c.code) &&
        !/^(MARX|EDU2001)/.test(c.code) &&
        !DULL.test(c.title) &&
        !needsMore(c) &&
        open(p, c).length &&
        !seen.has(c.title.toLowerCase()) &&
        seen.add(c.title.toLowerCase()),
    )
    .sort((a, b) => FUN.test(b.title) - FUN.test(a.title));
}
const JUDGE = `This request is from the app, not the student. Call no tools and write no sentences. Above are courses at Zhejiang University that an exchange student can join. They asked for insanely fun classes. Pick the 30 most fun, unusual or memorable ones, best first. Think of what they would tell friends about: trying a sport, dance, music, art, food, animals, space or something odd. Mix different kinds and leave out ordinary lectures. Give each a lively reason of at most 10 words, only about what the title says, promising nothing it doesn't. Reply with JSON only: [["code", "reason"]]`;
// The question for the AI, in messages that the relay accepts.
export function funQuestion(p) {
  const texts = [""];
  for (const c of funPool(p)) {
    const line = `${c.code} ${c.title} ${c.zh}\n`;
    if (texts.at(-1).length + line.length > 7000) texts.push("");
    texts[texts.length - 1] += line;
  }
  return [...texts, JUDGE].map((content) => ({
    type: "message",
    role: "user",
    content,
  }));
}
// Reads the answer. Only courses from the list count.
export function readFun(p, text) {
  try {
    const pool = new Set(funPool(p).map((c) => c.code));
    return JSON.parse(/\[[^]*\]/.exec(text)[0])
      .filter((x) => Array.isArray(x) && pool.has(x[0]))
      .map(([code, reason]) => [code, String(reason ?? "").slice(0, 120)]);
  } catch {
    return [];
  }
}
// Up to five that fit the student's schedule and each other, so all can be added.
// before: codes already shown in this chat.
export function funCards(p, picks, before = []) {
  const pool = funPool(p),
    reasons = new Map(picks),
    plan = p.plans[p.active] || {};
  const ranked = [
    ...picks.map(([code]) => pool.find((c) => c.code === code)),
    // When the AI gives few or none, the app's own idea of fun fills up.
    ...(picks.length > 11
      ? []
      : pool.filter((c) => !reasons.has(c.code) && FUN.test(c.title))),
  ].filter((c) => !before.includes(c.code) && !Object.hasOwn(plan, c.code));
  const taken = [
    ...Object.entries(plan).flatMap(([code, i]) => {
      const c = p.courses.find((x) => x.code === code);
      return c ? [p.sectionOf(c, i)] : [];
    }),
    ...(p.work?.now ? partsOf(p, p.work.now).map((x) => x.s) : []),
  ];
  const home = p.about?.campus?.toLowerCase();
  const far = (s) =>
    campuses(s).some(
      (x) => /Zhoushan|Haining/.test(x) && x.toLowerCase() !== home,
    );
  const near = (s) => campuses(s).some((x) => x.toLowerCase() === home);
  const items = [],
    kinds = {};
  for (const c of ranked) {
    if (items.length === 5) break;
    // Two of a kind at most, such as sports.
    const kind = /^[A-Z]+/.exec(c.code)[0];
    if (kinds[kind] >= 2) continue;
    const [x] = open(p, c)
      .filter(({ s }) => !far(s) && !taken.some((t) => clash(t, s)))
      .sort((a, b) => near(b.s) - near(a.s));
    if (!x) continue;
    kinds[kind] = (kinds[kind] || 0) + 1;
    taken.push(x.s);
    items.push({
      c,
      s: x.s,
      index: x.i,
      left: placesLeft(x.s),
      reason: reasons.get(c.code) || "",
      mapping: mappingOf(p, c),
    });
  }
  return items.length
    ? {
        kind: "courses",
        title: "Fun classes that fit your schedule",
        note: "None of these clash. Press + on the ones you like.",
        items,
        next: ["More fun classes"],
      }
    : null;
}
