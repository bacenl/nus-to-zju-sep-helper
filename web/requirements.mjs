import { completed } from "./core.mjs";
// Return null for unsupported rules. Missing text is not proof of eligibility.
export function normalize(raw) {
  if (typeof raw === "string") {
    // NUSMods writes "any course beginning with FIN2704" as FIN2704%.
    const any = /^([A-Z]{2,6}\d{0,4}[A-Z]?)%(?::([A-Z][+-]?))?$/.exec(raw);
    if (any) return { prefix: any[1], grade: any[2] };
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
// Read the rule from NUS's own sentence, which follows a fixed wording. Every word
// must be understood, or the answer is null and the student reads it instead.
export function readRule(text, year) {
  const start = /^\s*if undertaking an undergraduate degree then\s*/i;
  if (!text || !start.test(text)) return null;
  // NUS puts retired codes in quotes.
  let rest = text.replace(start, "").replaceAll('"', "").trim();
  const take = (pattern) => {
    const m = new RegExp("^\\s*(?:" + pattern + ")", "i").exec(rest);
    if (m) rest = rest.slice(m[0].length);
    return m;
  };
  const fail = () => {
    throw Error("unsupported");
  };
  const grade = () => take("at a grade of at least ([A-F][+-]?|CS)\\b")?.[1];
  function course() {
    const any = take(
      "any courses?(?: \\(modules\\))? beginning with ([A-Z]{2,6}\\d{0,4}[A-Z]?)(?![A-Z0-9])",
    );
    if (any) return { prefix: any[1].toUpperCase() };
    const one = take("([A-Z]{2,6}\\d{4}[A-Z]{0,3})(?![A-Z0-9])") || fail();
    return { code: one[1].toUpperCase() };
  }
  function courses() {
    const count = take("(\\d+|all) of\\b")?.[1].toLowerCase();
    // Commas part the groups, slashes the choices within one.
    const groups = [];
    do {
      const group = [course()];
      while (take("/")) group.push(course());
      const g = grade();
      groups.push(group.map((x) => (g ? { ...x, grade: g } : x)));
    } while (take(","));
    const list =
      groups.length === 1
        ? groups[0]
        : groups.map((g) => (g.length > 1 ? { children: g, min: 1 } : g[0]));
    const min = count === "all" ? list.length : +(count || 1);
    if (list.length === 1 && list[0].prefix && min > 0)
      return { ...list[0], min };
    // Several commas without a number say nothing about how many are needed.
    if (min < 1 || min > list.length || (!count && groups.length > 1)) fail();
    // One "any course beginning with" can be met several times over.
    if (min > 1 && count !== "all" && list.some((x) => x.prefix)) fail();
    return list.length === 1 ? list[0] : { children: list, min };
  }
  function term() {
    if (take("\\(")) {
      const inner = all();
      take("\\)") || fail();
      return inner;
    }
    const from = take(
      "must be in one of the cohorts from (\\d{4}) inclusive",
    )?.[1];
    // Everyone still studying joined since then.
    if (from) return +from <= year - 4 ? "always" : fail();
    const since = take(
      "if in one of the cohorts from (\\d{4}) inclusive then\\b",
    )?.[1];
    if (since) return +since <= year - 4 ? term() : fail();
    take("must have completed\\b") || fail();
    return courses();
  }
  function all() {
    const list = [term()];
    let word;
    for (let m; (m = take("(and|or)\\b"));) {
      const next = m[1].toLowerCase();
      // "A and B or C" can be read two ways.
      if (word && word !== next) fail();
      word = next;
      list.push(term());
    }
    if (word === "or" && list.includes("always")) return "always";
    const real = list.filter((x) => x !== "always");
    if (real.length < 2) return real[0] || "always";
    return { children: real, min: word === "or" ? 1 : real.length };
  }
  try {
    const rule = all();
    return rest.trim() || rule === "always" ? null : rule;
  } catch {
    return null;
  }
}
// ST means ST2334 but not STX1000.
export const begins = (code, prefix) =>
  code.startsWith(prefix) &&
  (/\d/.test(prefix) || /^\d/.test(code.slice(prefix.length)));
export function met(node, done) {
  if (!node) return false;
  if (node.prefix)
    return (
      done.filter((code) => begins(code, node.prefix)).length >= (node.min || 1)
    );
  if (node.code) return done.includes(node.code);
  return node.children.filter((child) => met(child, done)).length >= node.min;
}
// NUS lists some modules in lettered versions, such as MKT1705A to MKT1705X. Same
// number and title means one module. Each gets the codes of its other versions.
export function linkVersions(modules) {
  const groups = new Map();
  for (const m of modules) {
    const key =
      m.code.replace(/[A-Z]+$/, "") +
      " " +
      m.title.toLowerCase().replace(/[^a-z0-9]/g, "");
    groups.set(key, [...(groups.get(key) || []), m]);
  }
  for (const list of groups.values())
    if (list.length > 1)
      for (const m of list)
        m.versions = list.map((x) => x.code).filter((code) => code !== m.code);
}
export function assess(m, done) {
  if (!m) return "Review required";
  if ([m.code, ...(m.versions || [])].some((code) => done.includes(code)))
    return "Already completed";
  if (completed(m.preclusion || "").some((code) => done.includes(code)))
    return "Check preclusion";
  if (m.rule) return met(m.rule, done) ? "Codes met" : "Missing prerequisites";
  return m.prerequisite ? "Review required" : "No prerequisites listed";
}
export const ready = (status) =>
  ["Codes met", "No prerequisites listed"].includes(status);
const filler = new Set(
  "and the for with introduction principles advanced intermediate international".split(
    " ",
  ),
);
// The words of a title that say what the course is about.
export const keywords = (s) =>
  new Set(
    s
      .toLowerCase()
      .match(/[a-z]{3,}/g)
      ?.filter((x) => !filler.has(x)) || [],
  );
// Cut endings, so "robots" meets "robotics", but never down to a stub: "state"
// and "statistics" are not alike.
const cut = new Map();
function stem(word) {
  if (!cut.has(word)) cut.set(word, stemOf(word));
  return cut.get(word);
}
function stemOf(word) {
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
  transportation: "transport",
};
export const stems = (text) =>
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
// Words that say little beside a subject: Real Estate Evaluation Theory and Methods.
const padding = new Set([
  ...level,
  ...stems("theory method methods problems practice technology"),
]);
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
// A class in a language and nothing more, such as Chinese (B) Ⅱ or French 2.
const tongues = new Set(
  "Arabic Chinese English French German Hindi Indonesian Italian Japanese Korean Malay Portuguese Russian Spanish Tamil Thai Vietnamese"
    .split(" ")
    .map((name) => [...topic(name)][0]),
);
export function plainLanguage(title) {
  const about = [...topic(title)];
  return about.length === 1 && tongues.has(about[0]);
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
const vague = new Set(
  ["analysis", "conversation", "management"].flatMap((w) => [...topic(w)]),
);
// The words turn up in another order among several more, so the title is about
// something else: Urban Design is not Concrete Design for Urban Infrastructure.
const scattered = (a, b) =>
  b.length >= a.length + 2 &&
  a.some((w, i) => i > 0 && b.indexOf(w) < b.indexOf(a[i - 1]));
export function related(c, m) {
  const a = topic(c.title),
    b = topic(m.title);
  if (a.size === 1 && b.size > 1 && vague.has([...a][0])) return false;
  if (scattered([...a], [...b])) return false;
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
    const words = [...stems(title)];
    const own = words.filter((w) => !padding.has(w));
    const mine = own.length ? own : words;
    const all = mine.reduce((n, w) => n + weight(w), 0);
    if (!all) return [];
    // A word in no NUS title, such as "reinforced", should not sink a module that
    // shares two others.
    const known = mine
      .filter((w) => seen.has(w))
      .reduce((n, w) => n + weight(w), 0);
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
          score:
            score / (inTitle.length > 1 ? (all + known) / 2 : all) -
            extra * 0.04,
        };
      })
      .filter((x) => x.shared && x.score >= 0.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.m);
  };
}
