// Finds the weeks that fit a student's courses and choices. No page code here.
import { clash } from "./core.mjs";
import { audience } from "./zju.mjs";
import { campuses } from "./conditions.mjs";

export const timed = (s) => s.meetings.length > 0;
export const lastPeriod = 13;
const fits = (s, chosen) => chosen.every((x) => !clash(s, x));

// How far a class is meant for other students: 0 open, 1 ask first, 10 closed.
const notForYou = (s) =>
  ({ closed: 10, ask: 1 })[audience(s.audience)?.level] || 0;

// The classes of a course that these limits allow. free holds the days off, and
// from and to are the first and last period. A course with no listed time is still
// a choice, but the week reports it as unknown.
export function allowed(sections, { free = [], from = 1, to = lastPeriod }, pin) {
  const chosen = sections[pin] ? [sections[pin]] : sections;
  const known = chosen.filter(timed);
  if (!known.length)
    return [chosen[0] || { term: "", meetings: [] }];
  return known.filter((s) =>
    s.meetings.every(
      (m) => !free.includes(m.day) && m.start >= from && m.end <= to,
    ),
  );
}
// Classes of a course that differ in when or on which campus they meet.
function options(course, sections, avoid) {
  const seen = new Set();
  return sections
    .toSorted(
      (a, b) => notForYou(a) + 5 * avoid(a) - notForYou(b) - 5 * avoid(b),
    )
    .map((section) => ({ course, section }))
    .filter(({ section: s }) => {
      const key = [s.term, JSON.stringify(s.meetings), campuses(s)].join();
      return !seen.has(key) && seen.add(key);
    });
}
const daysOf = (picks) =>
  [
    ...new Set(picks.flatMap((p) => p.section.meetings.map((m) => m.day))),
  ].sort();

// must and maybe are lists of options. Every week has all of must and `extra` of
// maybe, and never two of maybe's courses for one NUS module.
function search(must, maybe, extra, { module, avoid, maxSteps, enough }) {
  const lists = must.toSorted((a, b) => a.length - b.length);
  const found = [];
  let steps = 0;
  const add = (i, left, picks) => {
    if (steps > maxSteps || found.length >= enough) return;
    const each = (list, next) => {
      for (const o of list) {
        if (++steps > maxSteps) return;
        if (
          fits(
            o.section,
            picks.map((p) => p.section),
          )
        )
          next([...picks, o]);
      }
    };
    if (i < lists.length)
      return each(lists[i], (p) => add(i + 1, left, p));
    if (!left) return void found.push(picks);
    for (let j = i - lists.length; j <= maybe.length - left; j++) {
      const code = module(maybe[j][0].course);
      if (code && picks.some((p) => module(p.course) === code)) continue;
      each(maybe[j], (p) => add(lists.length + j + 1, left - 1, p));
    }
  };
  if (lists.length + extra) add(0, extra, []);
  const score = (picks) =>
    picks.reduce(
      (n, { section: s }) =>
        n + 4 * notForYou(s) + 8 * avoid(s) + 3 * !timed(s),
      daysOf(picks).length,
    );
  return {
    complete: steps <= maxSteps,
    found: found
      .map((picks) => ({ picks, score: score(picks) }))
      .sort((a, b) => a.score - b.score),
  };
}

// starred: codes of the must-haves. pins: the one class allowed for a code. Days
// off, hours and pins are strict, so when nothing fits, ways lists the single
// changes that would help.
// avoid(section) is true for a class the student can't follow or reach.
export function cook(
  { courses, starred = [], pins = {}, max = courses.length, sectionsOf },
  limits = {},
  {
    module = () => null,
    avoid = () => false,
    travel = () => 0,
    limit = 60,
    maxSteps = 60000,
  } = {},
) {
  const attempt = (
    { limits: l = limits, pins: p = pins, starred: s = starred },
    how = {},
  ) => {
    const lists = (yes) =>
      courses
        .filter((c) => s.includes(c.code) === yes)
        .map((c) => options(c, allowed(sectionsOf(c), l, p[c.code]), avoid));
    const must = lists(true),
      maybe = lists(false).filter((x) => x.length);
    const most = Math.min(maybe.length, Math.max(0, max - must.length)),
      least = must.length ? 0 : 1;
    let result = { found: [], complete: true };
    // Too many to fit. Take the fullest weeks that do.
    for (let extra = how.least ? least : most; extra >= least; extra--) {
      result = search(must, maybe, extra, {
        module,
        avoid,
        maxSteps,
        enough: Infinity,
        ...how,
      });
      if (result.found.length) break;
    }
    return result;
  };
  const { found, complete } = attempt({});
  if (!found.length)
    return { plans: [], total: 0, complete, ...stuck(attempt) };
  // Looking up buses is slow, so only the best weeks are judged on travel.
  const best = found.splice(0, 200);
  for (const f of best) f.score += travel(f.picks);
  found.unshift(...best.sort((a, b) => a.score - b.score));
  // Show weeks that feel different first: other courses, or other days.
  const seen = new Set(),
    fewest = new Map(),
    first = [],
    rest = [];
  for (const f of found) {
    const codes = f.picks
      .map((p) => p.course.code)
      .sort()
      .join();
    // The same courses with one more class to avoid is no use beside a better week.
    const bad = f.picks.filter((p) => avoid(p.section)).length;
    if (bad > (fewest.get(codes) ?? Infinity)) continue;
    fewest.set(codes, bad);
    const look = codes + daysOf(f.picks);
    (seen.has(look) ? rest : first).push(f);
    seen.add(look);
  }
  const all = [...first, ...rest];
  return {
    complete,
    total: all.length,
    ways: [],
    plans: all.slice(0, limit).map(({ picks }) => ({
      picks,
      unknown: picks.filter((p) => !timed(p.section)).map((p) => p.course),
      sections: Object.fromEntries(
        picks.map(({ course, section }) => [
          course.code,
          Math.max(0, sectionsOf(course).indexOf(section)),
        ]),
      ),
    })),
  };

  function stuck(attempt) {
    const works = (change) =>
      attempt(change, { least: true, enough: 1 }).found.length > 0;
    const { free = [], from = 1, to = lastPeriod } = limits;
    const without = (code) =>
      Object.fromEntries(Object.entries(pins).filter(([k]) => k !== code));
    const ways = [
      ...Object.keys(pins)
        .filter((code) => courses.some((c) => c.code === code))
        .map((code) => [{ pin: code }, { pins: without(code) }]),
      ...free.map((day) => [
        { day },
        { limits: { ...limits, free: free.filter((d) => d !== day) } },
      ]),
      (from > 1 || to < lastPeriod) && [{ hours: true }, { limits: { free } }],
      ...(courses.length > 1 ? starred : []).map((code) => [
        { star: code },
        { starred: starred.filter((x) => x !== code) },
      ]),
    ]
      .filter((x) => x && works(x[1]))
      .map(([way]) => way);
    if (!ways.length && courses.length)
      ways.push(works({ limits: {}, pins: {} }) ? { limits: true } : { stars: true });
    // Two must-haves that clash whatever the days and hours.
    const lists = courses
      .filter((c) => starred.includes(c.code))
      .map((c) => options(c, allowed(sectionsOf(c), {}, pins[c.code]), avoid));
    let clashing;
    lists.forEach((a, i) =>
      lists.slice(i + 1).forEach((b) => {
        if (a.every((x) => b.every((y) => !fits(x.section, [y.section]))))
          clashing ??= [a[0].course, b[0].course];
      }),
    );
    return { ways, clashing };
  }
}
