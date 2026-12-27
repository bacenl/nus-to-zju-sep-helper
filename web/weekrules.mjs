// What makes a good week: clashes, free days, campuses, breaks and the student's
// wishes about the week as a whole. No page code.
import { clash, days, termOf } from "./core.mjs";
import { campuses, list, minutes, placesLeft, span } from "./conditions.mjs";
import { audience } from "./zju.mjs";

function exam(s) {
  const m = /(\d+)年(\d+)月(\d+)日\s*[(（](\d+:\d+)-(\d+:\d+)[)）]/.exec(
    s.exam || "",
  );
  return (
    m && {
      day: m.slice(1, 4).join("-"),
      from: minutes(m[4]),
      to: minutes(m[5]),
    }
  );
}
const examClash = (a, b) => {
  const x = exam(a),
    y = exam(b);
  return x && y && x.day === y.day && x.from < y.to && y.from < x.to;
};
export const examClashes = (parts) =>
  parts.flatMap((x, i) =>
    parts
      .slice(i + 1)
      .filter((y) => examClash(x.s, y.s))
      .map((y) => x.c.code + " and " + y.c.code),
  );
export const clashes = (parts) =>
  parts.flatMap((x, i) =>
    parts
      .slice(i + 1)
      .filter((y) => clash(x.s, y.s))
      .map((y) => x.c.code + " and " + y.c.code),
  );
// The room lists one place per meeting when they differ.
function campusOfMeeting(s, i) {
  const rooms = (s.room || "").split(/[；;\n]/).filter(Boolean);
  return rooms.length === s.meetings.length
    ? campuses({ room: rooms[i] })
    : campuses(s);
}
// What a week looks like, worked out here so that the AI never has to.
export function week(p, parts) {
  return [...p.data.semester].map((term) => {
    const used = {};
    for (const { s } of parts)
      if (s.term.includes(term))
        s.meetings.forEach((m, i) => {
          // A class can meet at other times in each half.
          if (!termOf(m, s).includes(term)) return;
          const at = (used[days[m.day]] ??= new Set());
          const places = campusOfMeeting(s, i);
          (places.length ? places : ["unknown"]).forEach((x) => at.add(x));
        });
    const working = days.slice(0, 5);
    return {
      term,
      free_days: working.filter((d) => !used[d]),
      campus_by_day: Object.fromEntries(
        days.filter((d) => used[d]).map((d) => [d, [...used[d]].join(" + ")]),
      ),
      campus_changes: changes(parts, term),
    };
  });
}
// Going to another campus between two classes on one day. Buses take about 40
// minutes and do not leave at once, so under an hour is called too short.
function changes(parts, term) {
  const visits = parts
    .filter(({ s }) => s.term.includes(term))
    .flatMap(({ s }) =>
      s.meetings.map((m, i) => {
        const [from, to] = span(m).map(minutes);
        const places = campusOfMeeting(s, i);
        const here = places.length === 1 && termOf(m, s).includes(term);
        return { m, from, to, place: here ? places[0] : "" };
      }),
    )
    .filter((x) => x.place)
    .sort((a, b) => a.m.day - b.m.day || a.from - b.from);
  return visits.slice(1).flatMap((next, i) => {
    const last = visits[i];
    const sameWeek =
      !last.m.weeks || !next.m.weeks || last.m.weeks === next.m.weeks;
    if (last.m.day !== next.m.day || last.place === next.place || !sameWeek)
      return [];
    const gap = next.from - last.to;
    return [
      {
        day: days[next.m.day],
        from: last.place,
        to: next.place,
        minutes: gap,
        too_short: gap < 60,
      },
    ];
  });
}
// Higher is better. Soft wishes only change the order, never what is allowed.
export function score(p, parts, wish) {
  const weeks = week(p, parts);
  let n = -examClashes(parts).length * 4;
  for (const { free_days, campus_by_day, campus_changes } of weeks) {
    n -= campus_changes.filter((x) => x.too_short).length * 8;
    const places = Object.values(campus_by_day);
    n -=
      places.filter((x) => x.includes("+")).length *
      (wish.prefer_one_campus_a_day ? 15 : 2);
    if (wish.prefer_campus && places.length)
      n +=
        (places.filter((x) => x === wish.prefer_campus).length /
          places.length) *
        6;
    for (const d of list(wish.prefer_free_days))
      if (free_days.includes(d)) n += 5;
    if (wish.prefer_fewer_days) n += free_days.length * 2;
  }
  const from = minutes(wish.prefer_start_after);
  n -= parts.filter(({ s }) => placesLeft(s) === 0).length * 5;
  // It is unclear whether an exchange student may join these.
  n -=
    parts.filter(({ s }) => audience(s.audience)?.level === "ask").length * 4;
  if (from != null)
    for (const { s } of parts)
      n -= s.meetings.filter((m) => minutes(span(m)[0]) < from).length;
  return n;
}
export const creditsOf = (parts) => parts.reduce((n, x) => n + x.c.credit, 0);
export const idOf = (x) => x.c.code + "#" + (x.i + 1);
// Conditions on the whole week rather than on one class. Once a week breaks one
// that only `grows`, adding more classes never mends it.
export const WEEKLY = {
  one_campus: {
    grows: true,
    ok: (p, parts) => {
      const all = parts.map(({ s }) => campuses(s).join());
      return all.every((x) => x && !x.includes(",") && x === all[0]);
    },
    say: () => "all on one campus",
  },
  lunch_minutes: {
    grows: true,
    ok: (p, parts, a) =>
      dayPlans(parts).every((day) => lunch(day) >= a.lunch_minutes),
    say: (a) => `a ${a.lunch_minutes} minute lunch every day`,
  },
  max_classes_a_day: {
    grows: true,
    ok: (p, parts, a) =>
      dayPlans(parts).every((day) => day.length <= a.max_classes_a_day),
    say: (a) => `at most ${a.max_classes_a_day} classes a day`,
  },
  max_gap_minutes: {
    ok: (p, parts, a) =>
      dayPlans(parts).every((day) => widest(day) <= a.max_gap_minutes),
    say: (a) => `gaps of at most ${a.max_gap_minutes} minutes`,
  },
  max_days: {
    ok: (p, parts, a) =>
      week(p, parts).every(
        (x) => Object.keys(x.campus_by_day).length <= a.max_days,
      ),
    say: (a) =>
      `at most ${a.max_days} ${a.max_days === 1 ? "day" : "days"} a week`,
  },
  min_total_credits: {
    ok: (p, parts, a) => creditsOf(parts) >= a.min_total_credits,
    say: (a) => `at least ${a.min_total_credits} credits in all`,
  },
  max_total_credits: {
    ok: (p, parts, a) => creditsOf(parts) <= a.max_total_credits,
    say: (a) => `at most ${a.max_total_credits} credits in all`,
  },
};
export const weekly = (a) =>
  Object.keys(WEEKLY).filter((k) => a[k] != null && a[k] !== false);
// Every day with classes, for each half and for 单周 and 双周 apart, since two
// classes that never meet in the same week leave no gap between them.
function dayPlans(parts) {
  const out = new Map();
  for (const { s } of parts)
    for (const m of s.meetings) {
      const [from, to] = span(m).map(minutes);
      for (const half of termOf(m, s))
        for (const weeks of ["odd", "even"]) {
          if (m.weeks && m.weeks !== weeks) continue;
          const key = half + weeks + m.day;
          if (!out.has(key)) out.set(key, []);
          out.get(key).push({ from, to });
        }
    }
  return [...out.values()].map((x) => x.sort((a, b) => a.from - b.from));
}
// The longest stretch without class around midday, 11:00 to 15:00.
function lunch(day) {
  let free = 11 * 60,
    longest = 0;
  for (const { from, to } of [...day, { from: 15 * 60, to: 15 * 60 }]) {
    longest = Math.max(longest, Math.min(from, 15 * 60) - free);
    free = Math.max(free, to);
  }
  return longest;
}
const widest = (day) =>
  Math.max(0, ...day.slice(1).map((x, i) => x.from - day[i].to));

// "植物生理学（甲）" and "植物生理学（乙）" teach the same thing at two levels.
const plainName = (c) => c.zh.replace(/及实验|[\s（(]*[甲乙丙][）)]*$/g, "");
export const twin = (a, b) => a === b || plainName(a) === plainName(b);
// The most days with class in either half.
export const dayCount = (parts) =>
  Math.max(
    ...["春", "夏", "秋", "冬"].map(
      (half) =>
        new Set(
          parts.flatMap(({ s }) =>
            s.meetings
              .filter((m) => termOf(m, s).includes(half))
              .map((m) => m.day),
          ),
        ).size,
    ),
  );
