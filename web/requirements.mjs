import { completed } from "./core.mjs";
// Return null for unsupported rules. Missing text is not proof of eligibility.
export function normalize(raw) {
  if (typeof raw === "string") {
    const m = /^([A-Z]{2,6}\d{4}[A-Z]{0,3})(?::([A-Z][+-]?))?$/.exec(raw);
    return m ? { code: m[1], grade: m[2] } : null;
  }
  if (!raw || typeof raw !== "object" || Object.keys(raw).length !== 1)
    return null;
  const list = raw.and ?? raw.or ?? raw.nOf?.[1];
  if (!Array.isArray(list) || !list.length) return null;
  const min = raw.and ? list.length : raw.or ? 1 : raw.nOf[0];
  if (!Number.isInteger(min) || min < 1 || min > list.length) return null;
  const children = list.map(normalize);
  return children.every(Boolean) ? { children, min } : null;
}
export function met(node, done) {
  if (!node) return false;
  if (node.code) return done.includes(node.code);
  return node.children.filter((child) => met(child, done)).length >= node.min;
}
export function assess(m, done) {
  if (!m) return "Review required";
  if (done.includes(m.code)) return "Already completed";
  if (completed(m.preclusion || "").some((code) => done.includes(code)))
    return "Check preclusion";
  if (m.rule) return met(m.rule, done) ? "Codes met" : "Missing prerequisites";
  return m.prerequisite ? "Review required" : "No prerequisites listed";
}
export const ready = (status) =>
  ["Codes met", "No prerequisites listed"].includes(status);
// The words of a title that say what the course is about.
export const keywords = (s) =>
  new Set(
    s
      .toLowerCase()
      .match(/[a-z]{3,}/g)
      ?.filter(
        (x) =>
          ![
            "and",
            "the",
            "for",
            "with",
            "introduction",
            "principles",
            "advanced",
            "intermediate",
            "international",
          ].includes(x),
      ) || [],
  );
// Cut endings, so "robots" meets "robotics", but never down to a stub: "state"
// and "statistics" are not alike.
function stem(word) {
  // ZJU mostly writes American English and NUS British.
  const w = word.replace(/our/g, "or").replace(/is(?=e|at|ing)/g, "iz");
  const root = w.replace(
    /(ically|ical|ics|ing|ment|ial|ies|es|al|ic|s|y|e)$/,
    "",
  );
  return root.length < 5 ? w : root;
}
// ZJU and NUS often name the same subject differently.
const alike = {
  statistical: "statist",
  resource: "capit",
  resources: "capit",
  manager: "manag",
};
const stems = (text) =>
  new Set(
    [...keywords(text)].map((w) => {
      const root = alike[w] || stem(w);
      return alike[root] || root;
    }),
  );
// Words for the level or kind of a class, not its subject.
const level = stems(
  "applied basic course elementary experiment fundamentals general",
);
const topics = new Map();
// What a title is about, for comparing a ZJU course with an NUS one.
export function topic(title) {
  if (!topics.has(title)) {
    const all = [...stems(title)];
    const subject = all.filter((w) => !level.has(w));
    topics.set(title, new Set(subject.length ? subject : all));
  }
  return topics.get(title);
}
// Which part of a series a title names: 2 for "Quantum Mechanics II", else 0.
export function partOf(title) {
  const end = title.trim().match(/(?:^|\s)(I{1,3}|IV|V|[1-5])$|([Ⅰ-Ⅴ])$/);
  if (!end) return 0;
  const [, plain, one] = end;
  if (one) return "ⅠⅡⅢⅣⅤ".indexOf(one) + 1;
  return +plain || ["I", "II", "III", "IV", "V"].indexOf(plain) + 1;
}
// Said alone these could be about anything: Analysis Ⅱ is not Economic Analysis.
const vague = new Set([...topic("analysis"), ...topic("conversation")]);
export function related(c, m) {
  const a = topic(c.title),
    b = topic(m.title);
  if (a.size === 1 && b.size > 1 && vague.has([...a][0])) return false;
  return (
    (a.size > 0 &&
      [...a].every((x) => b.has(x)) &&
      (!c.title.toLowerCase().includes("international") ||
        /international/i.test(m.title))) ||
    (/计算机网络/.test(c.zh) && /computer networks/i.test(m.title)) ||
    (/计算机视觉/.test(c.zh) && /computer vision/i.test(m.title))
  );
}
// The nearest modules when no title contains every keyword. Weak leads to look
// at, so callers must never present them as a match.
export function closest(modules) {
  const index = modules.map((m) => ({
    m,
    title: stems(m.title),
    text: stems(m.description || ""),
  }));
  const seen = new Map();
  for (const { title } of index)
    for (const w of title) seen.set(w, (seen.get(w) || 0) + 1);
  const weight = (w) => Math.log(1 + index.length / (1 + (seen.get(w) || 0)));
  return (title, limit = 5) => {
    const mine = [...stems(title)];
    const all = mine.reduce((n, w) => n + weight(w), 0);
    if (!all) return [];
    return index
      .map((x) => {
        const inTitle = mine.filter((w) => x.title.has(w));
        const extra = [...x.title].filter((w) => !mine.includes(w)).length;
        const score = mine.reduce(
          (n, w) =>
            n + weight(w) * (x.title.has(w) ? 1 : x.text.has(w) ? 0.4 : 0),
          0,
        );
        return {
          m: x.m,
          shared: inTitle.length,
          score: score / all - extra * 0.04,
        };
      })
      .filter((x) => x.shared && x.score >= 0.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.m);
  };
}
