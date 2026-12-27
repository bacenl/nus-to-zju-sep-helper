// How likely a ZJU course is to stand in for an NUS module. It only ranks and
// labels matches the title rules already allow, and NUS still decides.
import { keywords, partOf, topic } from "./requirements.mjs";
import { englishPart } from "./zju.mjs";

const filler =
  /^(able|about|also|analysis|basic|can|chinese|concept|course|cover|credit|design|develop|discuss|ensure|examin|focus|include|knowledge|learn|lecture|main|major|method|module|more|other|provid|research|skill|student|study|such|teach|their|them|theor|these|this|topic|understand|use|various|which|will|with|work)/;
// The words a text uses, with endings cut so that "networks" meets "network".
function words(text) {
  const out = new Set();
  for (const w of keywords(text))
    if (w.length > 3 && !filler.test(w)) out.add(w.slice(0, 7));
  return out;
}

// about(c) gives a course's outline. NUS descriptions sit on the modules.
export function matcher(modules, about) {
  let seen;
  const nus = new Map(),
    zju = new Map();
  function prepare() {
    seen = new Map();
    for (const m of modules) {
      const own = words(m.title + " " + (m.description || ""));
      nus.set(m.code, own);
      for (const w of own) seen.set(w, (seen.get(w) || 0) + 1);
    }
  }
  const weight = (w) => Math.log(1 + modules.length / (1 + (seen.get(w) || 0)));
  const size = (set) =>
    Math.sqrt([...set].reduce((n, w) => n + weight(w) ** 2, 0));
  // 0 to 1, or null when either side has nothing to compare.
  function contents(c, m) {
    if (!seen) prepare();
    if (!zju.has(c.code))
      zju.set(c.code, words(c.title + " " + englishPart(about(c) || "")));
    const a = zju.get(c.code),
      b = nus.get(m.code);
    if (!b || !m.description || a.size < 12 || b.size < 8) return null;
    const both = [...a].filter((w) => b.has(w));
    return (
      both.reduce((n, w) => n + weight(w) ** 2, 0) / (size(a) * size(b) || 1)
    );
  }
  // "strong" is a title about the same thing, or a wider one whose contents agree.
  // Contents that share next to nothing pull a match down to "possible".
  function strength(c, m) {
    const a = topic(c.title),
      b = topic(m.title);
    const same = a.size === b.size && [...a].every((w) => b.has(w));
    const alike = contents(c, m);
    // Part II of a subject is not part I. A course that names no part may be I.
    if (partOf(m.title) && partOf(c.title) !== partOf(m.title))
      if (partOf(m.title) !== 1 || partOf(c.title)) return "possible";
    // A lab course does not stand in for the lectures.
    const lab = (x) => /\blab|experiment|practic/i.test(x.title);
    if (lab(c) !== lab(m)) return "possible";
    // Advanced Japanese II is not Japanese 2.
    const level = (x) => /advanced|intermediate/i.exec(x.title)?.[0] || "";
    if (level(c).toLowerCase() !== level(m).toLowerCase()) return "possible";
    if (same) return alike != null && alike < 0.04 ? "possible" : "strong";
    return alike != null && alike >= 0.2 ? "strong" : "possible";
  }
  return { contents, strength };
}
