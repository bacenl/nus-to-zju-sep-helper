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
              "computer",
            ].includes(x),
        ) || [],
    );
export function related(c, m) {
  const a = keywords(c.title),
    b = keywords(m.title);
  return (
    (a.size > 0 &&
      [...a].every((x) => b.has(x)) &&
      (!c.title.toLowerCase().includes("international") ||
        /international/i.test(m.title))) ||
    (/计算机网络/.test(c.zh) && /computer networks/i.test(m.title)) ||
    (/计算机视觉/.test(c.zh) && /computer vision/i.test(m.title))
  );
}
