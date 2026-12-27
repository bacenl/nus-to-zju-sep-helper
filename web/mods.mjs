// An answer for every NUS module the student asked about. The AI only says which
// modules. Finding their courses, fitting them into a week and saying what did not
// work happens here, so none can be forgotten. No page code.
import { clash } from "./core.mjs";
import { assess, related } from "./requirements.mjs";
import { englishPart } from "./zju.mjs";
import {
  breaks,
  classesOf,
  closeMapping,
  forOthers,
  list,
  mappingOf,
  placesLeft,
  saying,
  select,
  times,
  upper,
} from "./conditions.mjs";

// The student's whole list when none, or "all", is named. Starred ones come first.
export function modsAsked(p, codes) {
  const named = list(codes)
    .map((x) => upper(x).replace(/\s/g, ""))
    .filter(Boolean);
  const all = !named.length || named.some((x) => /^(ALL|\*)$/.test(x));
  const must = p.profile?.must || [];
  return [
    ...new Set(
      all
        ? p.goals.toSorted((a, b) => must.includes(b) - must.includes(a))
        : named,
    ),
  ];
}
// NUS sometimes splits or renames a code: ACC1701 is now ACC1701A to ACC1701Z.
export function moduleOf(p, text) {
  const code = upper(text).replace(/[\s-]/g, "");
  if (p.byCode.has(code)) return p.byCode.get(code);
  const plain = code.replace(/[A-Z]+$/, "");
  const all = p.nus?.courses || [];
  return (
    all.find((m) => m.versions?.includes(code)) ||
    all.find((m) => m.code.replace(/[A-Z]+$/, "") === plain)
  );
}
// Mapped by the student, or marked as approved in their EduRec list.
const known = (p, m, c) =>
  Boolean(p.maps[c.code]?.includes(m.code) || p.approved?.(m.code, c.code));
// Titles alone miss a lot, so the search also compares what courses teach. The AI then
// says which of them make sense, in p.opinions: { CS2106: [["CS2053M", "why"]] }.
export function candidates(p, m) {
  const like = p.courses.filter((c) => known(p, m, c) || related(c, m));
  const rank = (c) =>
    known(p, m, c)
      ? 0
      : p.maps[c.code]?.length
        ? 3
        : mappingOf(p, c, true, m.code)?.how === "strong"
          ? 1
          : 2;
  like.sort((x, y) => rank(x) - rank(y));
  const close = (p.close?.(m) || []).filter((x) => !like.includes(x.c));
  return { like, close };
}
// Whether a course can stand for a module, by title, by choice or as a suggestion.
export function standsFor(p, c, code) {
  const m = moduleOf(p, code);
  return (
    Boolean(m) &&
    (known(p, m, c) ||
      related(c, m) ||
      Boolean(p.opinions?.[m.code]?.some(([zju]) => zju === c.code)))
  );
}
// One module and its ZJU courses, best first: one the student already chose, the AI's
// picks with a reason, then the other title matches. Without any, why says so.
// Up to three, or more for a schedule, which needs other choices when classes clash.
// now holds the ones in the schedule already, which always count as a choice.
// skip holds ZJU courses to pass over, and only names the one to use.
export function matchesFor(
  p,
  code,
  f = {},
  share = true,
  { most, skip = [], only, checked, now = [] } = {},
) {
  const m = moduleOf(p, code);
  const none = (why, more) => ({
    code,
    title: m?.title || "",
    items: [],
    why,
    ...more,
  });
  if (!m) return none("NUS doesn't list this code this year");
  if (assess(m, p.done) === "Already completed")
    return none("You've already done this one");
  const { like, close } = candidates(p, m);
  const picks = p.opinions?.[m.code];
  const reasons = new Map(picks || []);
  const chosen = like.filter((c) => known(p, m, c));
  const strong = (c) => mappingOf(p, c, true, m.code)?.how === "strong";
  const all = [
    ...new Set([
      ...chosen,
      ...like.filter((c) => now.includes(c.code)),
      ...[...reasons.keys()].flatMap(
        (x) =>
          like.find((c) => c.code === x) ||
          close.find((y) => y.c.code === x)?.c ||
          [],
      ),
      // Once judged, a course that is only alike in title no longer counts.
      ...(picks?.length ? like.filter(strong) : like),
      // Nobody has judged these, so only the clearest ones count.
      ...(picks ? [] : close.filter((x) => x.score >= 1.2).slice(0, 2)).map(
        (x) => x.c,
      ),
    ]),
  ];
  if (!all.length) return none("Nothing close this semester", { none: true });
  // A schedule never rests on a course that only shares some words.
  const certain = (c) => like.includes(c) || reasons.has(c.code);
  const few = Math.min(3, new Set([...chosen, ...reasons.keys()]).size || 3);
  const left = all.filter(
    (c) =>
      !skip.includes(c.code) &&
      (!only || c.code === only) &&
      (!checked || certain(c)),
  );
  if (!left.length && checked && !all.some(certain))
    return none("No sure match. Ask for matches to see what is closest");
  if (!left.length) return none("No other ZJU course matches it");
  const found = select({ ...p, courses: left }, f, share);
  const order = (list) =>
    list.toSorted((a, b) => all.indexOf(a.c) - all.indexOf(b.c));
  const item = (x) => {
    const { c } = x,
      index = x.classes[0].i,
      s = classesOf(p, c)[index];
    return {
      c,
      s,
      index,
      left: placesLeft(s),
      reason:
        reasons.get(c.code) ||
        (like.includes(c)
          ? ""
          : "Similar words only. The AI hasn't checked it"),
      mapping: like.includes(c)
        ? mappingOf(p, c, true, m.code)
        : closeMapping(p, m),
      before: Boolean(p.approved?.(m.code, c.code)),
    };
  };
  if (found.hits.length)
    return {
      code,
      title: m.title,
      items: order(found.hits)
        .slice(0, most || few)
        .map(item),
    };
  if (!found.near.length)
    return none("Its classes are kept for other students");
  const [near] = order(found.near);
  return none(
    "No class is " + near.broken.map((name) => saying(name, f)).join(" and "),
    { near: item(near) },
  );
}

// ---- One week with as many of the modules as possible

const most = { options: 25, steps: 40000, weeks: 500 };
// groups: one for each module, with weight and options. fixed: classes that stay.
// rules: grows(parts) and holds(parts) say whether a week keeps the student's
// wishes, and score(parts) ranks weeks that hold equally many modules.
export function fitWeek(groups, fixed, { grows, holds, score, same }) {
  const goes = (a, b) => !same(a.c, b.c) && !clash(a.s, b.s);
  const lists = groups
    .map((g) => ({
      ...g,
      options: g.options
        .filter((x) => fixed.every((y) => goes(x, y)))
        .slice(0, most.options),
    }))
    .filter((g) => g.options.length)
    .sort((a, b) => b.weight - a.weight || a.options.length - b.options.length);
  const all = lists.flatMap((g, group) =>
    g.options.map((x) => ({ ...x, group, code: g.code })),
  );
  // One bit for each class. with[i] holds the classes that can go beside class i.
  const bit = all.map((_, i) => 1n << BigInt(i));
  const beside = all.map((a, i) =>
    all.reduce(
      (n, b, j) => (a.group !== b.group && goes(a, b) ? n | bit[j] : n),
      0n,
    ),
  );
  const masks = lists.map((_, g) =>
    all.reduce((n, x, i) => (x.group === g ? n | bit[i] : n), 0n),
  );
  let best = null,
    steps = 0,
    weeks = 0;
  const visit = (g, open, parts, worth) => {
    if (++steps > most.steps) return;
    let hope = worth;
    for (let i = g; i < lists.length; i++)
      if (open & masks[i]) hope += lists[i].weight;
    if (
      best &&
      (hope < best.worth || (hope === best.worth && weeks > most.weeks))
    )
      return;
    if (g === lists.length) {
      weeks++;
      const now = [...fixed, ...parts];
      if (!holds(now)) return;
      const value = score(now);
      if (!best || worth > best.worth || value > best.value)
        best = { worth, value, parts: now };
      return;
    }
    if (open & masks[g])
      all.forEach((x, i) => {
        if (x.group !== g || !(open & bit[i])) return;
        const next = [...parts, x];
        if (grows([...fixed, ...next]))
          visit(g + 1, open & beside[i], next, worth + lists[g].weight);
      });
    visit(g + 1, open, parts, worth);
  };
  visit(0, (1n << BigInt(all.length)) - 1n, [], 0);
  return { parts: best?.parts || null, complete: steps <= most.steps };
}
// Every class of a module's courses that keeps the wishes, best first. One of each
// time is enough.
export function optionsFor(p, items, f, share, value) {
  const seen = new Set();
  return items
    .flatMap(({ c, mapping }, n) =>
      classesOf(p, c)
        .map((s, i) => ({ c, s, i, mapping }))
        .filter(
          (x) =>
            x.s.meetings.length &&
            !forOthers(x.s) &&
            !breaks(p, c, x.s, f, share).length,
        )
        .map((x) => [
          value(x) - n + (/possible|close/.test(mapping?.how) ? -2 : 0),
          x,
        ]),
    )
    .sort((a, b) => b[0] - a[0])
    .map(([, x]) => x)
    .filter((x) => {
      const key = [x.c.code, x.s.term, times(x.s), x.s.room].join();
      return !seen.has(key) && seen.add(key);
    });
}
// Why a module is not in the week, and the class that comes closest.
export function whyNot(group, parts, { same, broken }) {
  if (!group.options.length) {
    const [x] = group.items;
    if (!x) return { why: group.why, closest: group.near };
    return x.s.meetings.length
      ? { why: "None of its classes keep your other wishes", closest: x }
      : { why: "ZJU hasn't listed a time for " + x.c.title };
  }
  const [near] = group.options
    .map((x) => ({
      x,
      twice: parts.find((y) => same(x.c, y.c)),
      clashing: parts.filter((y) => clash(x.s, y.s)),
    }))
    .sort(
      (a, b) => !!a.twice - !!b.twice || a.clashing.length - b.clashing.length,
    );
  const { c, s, i: index, mapping } = near.x;
  const closest = { c, s, index, mapping };
  if (near.twice)
    return {
      why: `${near.twice.c.title} is already used${near.twice.code !== near.twice.c.code ? " for " + near.twice.code : ""}`,
    };
  if (near.clashing.length)
    return {
      why:
        "Clashes with " +
        near.clashing
          .map((y) => y.c.title + (y.locked ? ", which is locked" : ""))
          .join(" and "),
      closest,
    };
  const wish = broken([...parts, near.x]);
  return {
    why: wish.length
      ? "The week would not be " + wish.join(" and ")
      : "Doesn't fit",
    closest,
  };
}

// ---- Did the answer cover every module?

const CODE = /\b[A-Z]{2,4}\d{4}[A-Z]{0,3}\b/g;
const ALL =
  /\b(my|all|every|each|these|those)\b[^.?!]{0,40}\b(mods?|modules?)\b|\bwant(ed)?[- ]to[- ]map\b|\bmods?\b[^.?!]{0,20}\bi (want|need|have) to (map|clear)\b/i;
const DO =
  /\b(match|map|find|schedule|timetable|plan|fit|clear|equivalent|replace|swap)/i;
const NOT =
  /\b(one|any|some|which|none) of (my|the|these|those)\b|\bnot\b[^.?!]{0,20}\bmy (mods?|modules?)\b|\b(done|finished|completed|taken|cleared) (with )?(all|my)\b/i;
const THEM = /\b(them|these|those|all of it)\b/i;
// The modules a question is about, when it is about several. "Make a schedule with
// them" means the ones in the question before.
export function modsIn(p, question, before = "") {
  if (
    before &&
    THEM.test(question) &&
    DO.test(question) &&
    !NOT.test(question)
  ) {
    const same = modsIn(p, before);
    if (same.length) return same;
  }
  const named = [
    ...new Set(
      (question.toUpperCase().match(CODE) || []).filter((x) => moduleOf(p, x)),
    ),
  ];
  if (!ALL.test(question) || !DO.test(question) || NOT.test(question))
    return [];
  return named.length ? named : modsAsked(p, []);
}
// "Find matches for my NUS mods", "what can I map CS2106 to" or "make a schedule with
// them" and nothing else. The app can answer those itself, at once and the same way
// every time. Any other word is a wish for the AI to read.
const PLAIN =
  /^(find|show|give|get|list|match|matches|mapping|mappings|map|matching|please|pls|can|could|you|me|i|we|for|to|of|the|a|all|every|each|everything|just|my|nus|mods?|modules?|courses?|class|classes|zju|on|list|want|wanted|wanna|need|with|and|help|that|what|which|is|are|there|any|good|best|closest|s|equivalents?|in|at|ok|okay|hi|hey|now|make|build|create|put|plan|schedule|timetable|week|fit|together|then|from|using|into|them|these|those|it|as|many|possible)$/;
const WEEK = /\b(schedule|timetable)\b/i;
const MATCH = /\b(find|match|matches|matching|map|mappings?|equivalents?)\b/i;
export function plainAsk(p, question, before) {
  const words = question.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const named = words.filter((w) => /^[a-z]{2,4}\d{4}/.test(w));
  const tool = WEEK.test(question)
    ? "make_schedule"
    : MATCH.test(question) && "show_matches";
  if (
    !tool ||
    !words.every((w) => PLAIN.test(w) || (named.includes(w) && moduleOf(p, w)))
  )
    return null;
  const codes = named.length
    ? [...new Set(named.map((x) => x.toUpperCase()))]
    : modsIn(p, question, before);
  return codes.length ? { tool, codes } : null;
}
// The ones no card mentions. looked holds the codes the AI searched for.
export function unanswered(
  p,
  question,
  { cards, said = "", looked = [], before },
) {
  if (
    !cards.length ? !said : cards.every((x) => /choices|confirm/.test(x.kind))
  )
    return [];
  const asked = new Set(modsIn(p, question, before));
  // Several looked up at once were all meant for the answer.
  const searched = new Set(looked.map(upper).filter((x) => p.byCode.has(x)));
  if (searched.size > 1) for (const x of searched) asked.add(x);
  const shown = new Set(
    cards.flatMap((x) => [
      ...(x.groups || x.mods || []).map((g) => g.code),
      ...(x.items || []).map((i) => i.mapping?.code),
      ...(x.options || []).flatMap((o) =>
        (o.parts || []).map((y) => y.mapping?.code),
      ),
    ]),
  );
  return [...asked].filter(
    (code) => !shown.has(code) && !shown.has(moduleOf(p, code)?.code || code),
  );
}

// ---- The AI's opinion on the closest courses

const about = (p, c) => {
  const text = p.outline(c),
    english = englishPart(text).replace(/\s+/g, " ");
  return english
    ? english.slice(0, 160)
    : (/课程简介\s*\n([^\n]+)/.exec(text)?.[1] || "").slice(0, 80);
};
// The questions for the AI about these modules, or none when all have been judged.
// Each is a list of messages that the relay accepts, and they can be sent together.
// Without sharing, the student's own mappings don't shape the list.
export function opinionQuestions(planner, codes, share = true) {
  const p = share
    ? planner
    : {
        ...planner,
        maps: {},
        approved: null,
        match: (c, more) => planner.match?.(c, { ...more, plain: true }),
      };
  const wanted = [
    ...new Map(
      codes.flatMap((code) => {
        const m = moduleOf(p, code);
        return m && !p.opinions?.[m.code] ? [[m.code, m]] : [];
      }),
    ).values(),
  ];
  const pieces = wanted.flatMap((m) => {
    const { like, close } = candidates(p, m);
    const some = [...like.slice(0, 5), ...close.map((x) => x.c)].slice(0, 10);
    return some.length
      ? [
          JSON.stringify({
            nus: m.code,
            title: m.title,
            teaches: (m.description || "").slice(0, 300),
            zju: some.map((c) => [c.code, `${c.title} ${c.zh}`, about(p, c)]),
          }),
        ]
      : [];
  });
  const out = [];
  for (let i = 0; i < pieces.length; i += 7)
    out.push(
      [...pieces.slice(i, i + 7).map((x) => x.slice(0, 7900)), JUDGE].map(
        (content) => ({ type: "message", role: "user", content }),
      ),
    );
  return out;
}
const JUDGE = `This request is from the app, not the student. Call no tools and write no sentences. Above are NUS modules, each with ZJU courses that may teach similar things. For each module pick the 1 to 3 courses with the best chance as a match that a student could propose to NUS, best first. Prefer the same level and breadth. Leave out courses that only share a word, belong to another field or are far narrower. Try your best to find one, and use an empty list only when every course is about something else. Give each a reason of at most 10 words in English that names the content they share, such as "Both cover search and planning". Never say it is approved or equivalent. Reply with JSON only: {"NUS code": [["ZJU code", "reason"]]}`;
// Reads one answer. Only courses the app offered count.
export function readOpinions(p, text) {
  const out = {};
  let said;
  try {
    said = JSON.parse(/\{[^]*\}/.exec(text)[0]);
  } catch {
    return out;
  }
  for (const [code, picks] of Object.entries(said)) {
    const m = p.byCode.get(code);
    if (!m || !Array.isArray(picks)) continue;
    const { like, close } = candidates(p, m);
    const offered = new Set(
      [...like, ...close.map((x) => x.c)].map((c) => c.code),
    );
    out[code] = picks
      .filter((x) => Array.isArray(x) && offered.has(x[0]))
      .slice(0, 3)
      .map(([zju, reason]) => [zju, String(reason ?? "").slice(0, 120)]);
  }
  return out;
}
