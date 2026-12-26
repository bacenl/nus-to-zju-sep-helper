// Builds timetables around the courses a student has locked. No page code here.
import { clash } from "./core.mjs";
import { audience } from "./zju.mjs";
import { campuses } from "./advisor.mjs";

export const timed = (s) => s.meetings.length > 0;
const fits = (s, chosen) => chosen.every((x) => !clash(s, x));

// How far a class is meant for other students: 0 open, 1 ask first, 10 closed.
const notForYou = (s) =>
  ({ closed: 10, ask: 1 })[audience(s.audience)?.level] || 0;
// Classes of a course that differ in when or on which campus they meet. A course with no listed
// time is still a choice, but the plan reports it as unknown.
function options(course, sections, avoid) {
  const known = sections
    .filter(timed)
    .toSorted(
      (a, b) => notForYou(a) + 5 * avoid(a) - notForYou(b) - 5 * avoid(b),
    );
  const all = known.length ? known : sections.slice(0, 1);
  const seen = new Set();
  return (all.length ? all : [{ term: "", meetings: [] }])
    .map((section) => ({
      course,
      section,
      index: Math.max(0, sections.indexOf(section)),
    }))
    .filter(({ section: s }) => {
      const key = [s.term, JSON.stringify(s.meetings), campuses(s)].join();
      return !seen.has(key) && seen.add(key);
    });
}
const weekdays = [0, 1, 2, 3, 4];
// Periods 11 to 13, after dinner.
const evening = (m) => m.end > 10;
// Courses that can never meet a wish, whichever class is picked. Without this a
// student sees 08:00 plans after asking for a late start and no reason why.
export function against(
  courses,
  sectionsOf,
  { free = [], earliest = 1, noEvenings = false },
) {
  const always = (test) =>
    courses.filter((c) => {
      const classes = sectionsOf(c).filter(timed);
      return classes.length && classes.every((s) => s.meetings.some(test));
    });
  return {
    early: always((m) => m.start < earliest),
    late: noEvenings ? always(evening) : [],
    days: free
      .map((day) => ({ day, courses: always((m) => m.day === day) }))
      .filter((x) => x.courses.length),
  };
}
export function describe(picks) {
  const meetings = picks.flatMap((p) => p.section.meetings);
  const busy = new Set(meetings.map((m) => m.day));
  return {
    free: weekdays.filter((d) => !busy.has(d)),
    earliest: meetings.length
      ? Math.min(...meetings.map((m) => m.start))
      : null,
    days: busy.size,
    evenings: [...new Set(meetings.filter(evening).map((m) => m.day))].sort(),
    unknown: picks.filter((p) => !timed(p.section)).map((p) => p.course.code),
    closed: picks
      .filter((p) => notForYou(p.section) === 10)
      .map((p) => p.course.code),
  };
}
// Courses beyond the first for one NUS module. NUS counts a module once.
export function repeats(picks, module) {
  const codes = picks.map((p) => module(p.course)).filter(Boolean);
  return codes.length - new Set(codes).size;
}
// Wishes rank plans and never hide one, so the student always sees the closest option.
function score(
  picks,
  { free = [], earliest = 1, noEvenings, module = () => null, avoid },
) {
  const about = describe(picks);
  const early = picks
    .flatMap((p) => p.section.meetings)
    .filter((m) => m.start < earliest).length;
  return (
    30 * repeats(picks, module) +
    20 * free.filter((d) => !about.free.includes(d)).length +
    5 * early +
    (noEvenings ? 5 * about.evenings.length : 0) +
    3 * about.unknown.length +
    picks.reduce(
      (n, p) => n + 4 * notForYou(p.section) + 8 * avoid(p.section),
      0,
    ) +
    about.days
  );
}
// must: always included. maybe: the plan adds `extra` of these. sectionsOf(course) gives its classes.
// avoid(section) is true for a class the student can't follow, such as one in Chinese.
// blocked names pairs of must-haves whose classes always clash.
export function build(
  { must, maybe = [], extra = 0, sectionsOf },
  {
    limit = 4,
    maxSteps = 60000,
    travel = () => 0,
    avoid = () => false,
    ...wishes
  } = {},
) {
  const lists = must
    .map((c) => options(c, sectionsOf(c), avoid))
    .sort((a, b) => a.length - b.length);
  const others = maybe
    .filter((c) => !must.includes(c))
    .map((c) => options(c, sectionsOf(c), avoid));
  const blocked = lists.flatMap((a, i) =>
    lists
      .slice(i + 1)
      .filter((b) =>
        a.every((x) => b.every((y) => !fits(x.section, [y.section]))),
      )
      .map((b) => [a[0].course, b[0].course]),
  );
  const count = Math.min(extra, others.length);
  const found = [];
  let steps = 0;
  const each = (list, picks, next) => {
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
  const add = (i, left, picks) => {
    if (steps > maxSteps) return;
    if (i < lists.length)
      return each(lists[i], picks, (p) => add(i + 1, left, p));
    if (!left)
      return void found.push({
        picks,
        score: score(picks, { ...wishes, avoid }),
      });
    for (let j = i - lists.length; j <= others.length - left; j++)
      each(others[j], picks, (p) => add(lists.length + j + 1, left - 1, p));
  };
  if (!blocked.length && lists.length + count) add(0, count, []);
  found.sort((a, b) => a.score - b.score);
  // Looking up buses is slow, so only the best plans are judged on travel.
  const best = found.splice(0, 200);
  for (const f of best) f.score += travel(f.picks);
  found.unshift(...best.sort((a, b) => a.score - b.score));
  // Show plans that feel different first: other courses, or other days.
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
    const look = codes + describe(f.picks).free;
    (seen.has(look) ? rest : first).push(f);
    seen.add(look);
  }
  return {
    blocked,
    complete: steps <= maxSteps,
    plans: [...first, ...rest].slice(0, limit).map(({ picks }) => ({
      picks,
      ...describe(picks),
      sections: Object.fromEntries(picks.map((p) => [p.course.code, p.index])),
    })),
  };
}
