// The schedule a student is refining in the chat. Its classes, locks and wishes live
// here and not in the AI's memory, so an earlier "keep this one" always holds. The AI
// only says what to change. It is saved with the conversation and never touches the
// student's own schedules. No page code.
import { clash, days } from "./core.mjs";
import {
  CONDITIONS,
  breaks,
  campuses,
  choice,
  classesOf,
  forOthers,
  list,
  mappingOf,
  minutes,
  saying,
  span,
  times,
  upper,
} from "./conditions.mjs";
import {
  fitWeek,
  matchesFor,
  moduleOf,
  optionsFor,
  standsFor,
  whyNot,
} from "./mods.mjs";
import { WEEKLY, dayCount, score, twin, weekly } from "./weekrules.mjs";

// now is the schedule last shown or opened. past holds the ones before it.
export const newWork = () => ({ now: null, past: [] });
const kept = 20;
export function show(work, draft) {
  if (work.now && JSON.stringify(work.now) !== JSON.stringify(draft))
    work.past = [...work.past, work.now].slice(-kept);
  work.now = draft;
}
// mods: NUS codes to cover. extras: ZJU courses wanted for themselves. only: the one
// ZJU course to use for a module. skip: courses swapped away. picks and locks hold a
// class number for each course, and cover says which module a course is for.
export const emptyDraft = (more) => ({
  mods: [],
  extras: [],
  only: {},
  skip: [],
  picks: {},
  cover: {},
  locks: {},
  wishes: {},
  ...more,
});

// ---- Wishes

const PREFER = {
  prefer_campus: (v) => "mostly at " + v,
  prefer_one_campus_a_day: () => "few moves between campuses",
  prefer_english: () => "English first",
  prefer_free_days: (v) => "ideally " + v.join(", ") + " free",
  prefer_fewer_days: () => "fewer days",
  prefer_start_after: (v) => "ideally after " + v,
};
const FOR_CLASSES =
  "avoid_days earliest_start latest_end half campus language weeks only_days not_courses min_places_left no_zju_prerequisite no_final_exam".split(
    " ",
  );
export const WISHES = [
  ...FOR_CLASSES,
  ...Object.keys(WEEKLY),
  ...Object.keys(PREFER),
];
const set = (v) => v != null && v !== false && v !== "" && v.length !== 0;
export const wishesIn = (args) =>
  Object.fromEntries(
    WISHES.filter((k) => set(args[k])).map((k) => [k, args[k]]),
  );
// "No Fridays" and later "no Mondays" both hold.
function addWishes(old, more) {
  const out = { ...old };
  for (const [k, v] of Object.entries(more))
    out[k] =
      ["avoid_days", "not_courses", "prefer_free_days"].includes(k) && out[k]
        ? [...new Set([...out[k], ...v])]
        : v;
  return out;
}
export const wishWords = (wishes) =>
  Object.keys(wishes).map((k) =>
    PREFER[k]
      ? PREFER[k](wishes[k])
      : WEEKLY[k]
        ? WEEKLY[k].say(wishes)
        : CONDITIONS[k].say(wishes),
  );

// ---- From codes to classes and back

export const partsOf = (p, d, picks = d.picks) =>
  Object.entries(picks).flatMap(([code, i]) => {
    const c = p.courses.find((x) => x.code === code),
      s = c && classesOf(p, c)[i];
    if (!s) return [];
    const mod = d.cover[code];
    return [
      {
        c,
        s,
        i,
        code: mod || code,
        mapping: mappingOf(p, c, true, mod && moduleOf(p, mod)?.code),
        ...(d.locks[code] === i && { locked: true }),
      },
    ];
  });
// A week made elsewhere, such as the student's own schedule, as a draft.
export function adopt(p, parts, { wishes = {}, locks = {} } = {}) {
  const d = emptyDraft({ wishes: wishesIn(wishes) });
  for (const { c, i } of parts) {
    const code = c.code,
      codes = [p.maps[code]?.[0], mappingOf(p, c)?.code].filter(Boolean),
      open = p.goals.filter((m) => !d.mods.includes(m)),
      mod =
        open.find((m) => codes.includes(moduleOf(p, m)?.code || m)) ||
        open.find((m) => standsFor(p, c, m));
    d.picks[code] = i;
    if (mod && !d.mods.includes(mod)) {
      d.mods.push(mod);
      d.cover[code] = mod;
    } else d.extras.push(code);
    if (locks[code] === i) d.locks[code] = i;
  }
  return d;
}

// ---- Solving

const sure = (p, code) =>
  p.profile?.must?.includes(code) || p.locked?.includes(code) ? 50 : 0;
function courseGroup(p, c, wishes, share) {
  const all = classesOf(p, c)
    .map((s, index) => ({ c, s, index, mapping: mappingOf(p, c) }))
    .filter((x) => !forOthers(x.s));
  const least = all
    .map((x) => ({ x, broken: breaks(p, c, x.s, wishes, share) }))
    .sort((a, b) => a.broken.length - b.broken.length)[0];
  const group = { code: c.code, title: c.title, course: true, items: [] };
  if (!least)
    return { ...group, why: "Its classes are kept for other students" };
  if (least.broken.length && least.x.s.meetings.length)
    return {
      ...group,
      why:
        "No class is " +
        least.broken.map((k) => saying(k, wishes)).join(" and "),
      near: least.x,
    };
  return { ...group, items: [least.x] };
}
// how: "keep" moves only what has to move, "rearrange" may move everything that isn't
// locked, and "different" must not give a week that was already shown.
export function solve(
  p,
  d,
  { share = true, how = "keep", was, seen = [] } = {},
) {
  const fixed = partsOf(p, d, d.locks),
    held = new Set(fixed.map((x) => x.code)),
    { wishes } = d,
    before = was?.picks || {};
  // Moving things around means other times, not other courses.
  const stays = (x) =>
    !Object.hasOwn(before, x.c.code)
      ? 0
      : how === "keep" && before[x.c.code] === x.i
        ? 100
        : 40;
  const mods = d.mods
    .filter((code) => !held.has(code))
    .map((code) =>
      matchesFor(p, code, wishes, share, {
        most: 8,
        checked: true,
        now: Object.keys(before),
        skip: d.skip,
        only: d.only[code],
      }),
    );
  const extras = d.extras
    .filter((code) => !held.has(code))
    .flatMap((code) => {
      const c = p.courses.find((x) => x.code === code);
      return c ? [courseGroup(p, c, wishes, share)] : [];
    });
  const groups = [...mods, ...extras].map((g) => ({
    ...g,
    weight:
      sure(p, g.code) ||
      (g.items[0]?.mapping?.prerequisites === "missing" ? 0.5 : 1),
    options: optionsFor(
      p,
      g.items,
      wishes,
      share,
      (x) => score(p, [x], wishes) + stays(x),
    ),
  }));
  // A wish the locked classes already break can't be kept, so the card says so.
  const ok = (k, parts) => WEEKLY[k].ok(p, parts, wishes);
  const never = weekly(wishes).filter(
    (k) => WEEKLY[k].grows && fixed.length && !ok(k, fixed),
  );
  const names = weekly(wishes).filter((k) => !never.includes(k));
  const growing = names.filter((k) => WEEKLY[k].grows);
  const sign = (parts) =>
    parts
      .map((x) => x.c.code + "#" + x.i)
      .sort()
      .join();
  // How far down its module's list a course is. The best match comes first.
  const order = new Map(
    mods.flatMap((g) => g.items.map((x, n) => [g.code + x.c.code, n])),
  );
  const place = (x) => order.get(x.code + x.c.code) || 0;
  const shown = new Set(seen.map((x) => sign(partsOf(p, x))));
  const rules = {
    same: twin,
    grows: (parts) =>
      growing.every((k) => ok(k, parts)) &&
      (wishes.max_days == null ||
        dayCount(parts) <= Math.max(wishes.max_days, dayCount(fixed))),
    holds: (parts) =>
      parts.length > 0 &&
      names.every((k) => ok(k, parts)) &&
      !(how === "different" && shown.has(sign(parts))),
    score: (parts) =>
      score(p, parts, wishes) +
      parts.reduce((n, x) => n + stays(x) - 3 * place(x), 0) -
      parts.filter((x) => /possible|close/.test(x.mapping?.how)).length * 3,
    broken: (parts) =>
      names.filter((k) => !ok(k, parts)).map((k) => WEEKLY[k].say(wishes)),
  };
  let { parts, complete } = fitWeek(groups, fixed, rules);
  const same = !parts && how === "different" && Boolean(was);
  if (same) return { same };
  // A wish such as a credit total may be out of reach. Show the nearest.
  if (!parts)
    ({ parts, complete } = fitWeek(groups, fixed, {
      ...rules,
      holds: (x) => x.length > 0,
    }));
  if (!parts) return { groups };
  const lost = [
    ...never.map((k) => WEEKLY[k].say(wishes)),
    ...rules.broken(parts),
  ];
  return { ...describe(p, d, parts, groups, rules), lost, complete };
}
function describe(p, d, parts, groups, rules) {
  const draft = {
    ...d,
    picks: Object.fromEntries(parts.map((x) => [x.c.code, x.i])),
    cover: Object.fromEntries(
      parts.filter((x) => x.code !== x.c.code).map((x) => [x.c.code, x.code]),
    ),
  };
  const report = [
    ...d.mods.map((code) => ({
      code,
      title: moduleOf(p, code)?.title || "",
    })),
    ...d.extras.map((code) => ({
      code,
      course: true,
      title: p.courses.find((c) => c.code === code)?.title || "",
    })),
  ].map((x) => {
    const part = parts.find((y) => y.code === x.code);
    if (part) return { ...x, fits: part.c.title };
    const group = groups.find((g) => g.code === x.code);
    return {
      ...x,
      ...(group ? whyNot(group, parts, rules) : { why: "Doesn't fit" }),
    };
  });
  return { draft, parts: partsOf(p, draft), report };
}

// ---- What the student asked to change

const STOP = /^(the|a|an|my|class|course|mod|module|one|of|in|to|and|for)$/;
// "intro to ai" names Introduction to Artificial Intelligence.
export function named(title, text) {
  const words = title.toLowerCase().match(/[a-z0-9]+/g) || [];
  const initials = words
    .filter((w) => !STOP.test(w))
    .map((w) => w[0])
    .join("");
  const asked = (text.toLowerCase().match(/[a-z0-9]+/g) || []).filter(
    (w) => !STOP.test(w),
  );
  return (
    asked.length > 0 &&
    asked.every(
      (w) =>
        words.some((x) => x.startsWith(w)) ||
        (w.length > 1 && w.length < 5 && initials.includes(w)),
    )
  );
}
// The courses a reference may mean: a ZJU or NUS code, or words from a title. What is
// in the schedule comes first.
function meant(p, d, text) {
  const direct = choice(p, text);
  if (direct) return [direct];
  const mod = upper(text);
  const inWeek = partsOf(p, d).map((x) => ({
    c: x.c,
    index: null,
    mod: x.code,
  }));
  if (moduleOf(p, mod)) {
    const here = inWeek.filter((x) => x.mod === mod);
    if (here.length) return here;
    return [{ c: null, index: null, mod }];
  }
  const words = String(text ?? "").trim();
  if (!words) return [];
  const fits = (c) => c.zh?.includes(words) || named(c.title, words);
  const here = inWeek.filter(
    (x) => fits(x.c) || named(moduleOf(p, x.mod)?.title || "", words),
  );
  if (here.length) return here;
  const mods = d.mods.filter((m) => named(moduleOf(p, m)?.title || "", words));
  if (mods.length) return mods.map((m) => ({ c: null, index: null, mod: m }));
  return p.courses.filter(fits).map((c) => ({ c, index: null }));
}
const label = (p, { c, mod }) => c?.title || moduleOf(p, mod)?.title || mod;
export const classWords = ({ c, s }) =>
  [c.title, s.term, times(s) || "time not listed", s.teacher]
    .filter(Boolean)
    .join(" · ");
const question = (title, choices) => ({
  ask: {
    title,
    options: choices.slice(0, 8).map((x) => x[0]),
    told: { means: Object.fromEntries(choices.slice(0, 8)) },
  },
});
const idOf = (x) => x.c.code + "#" + (x.i + 1);

// The classes that fit a student's words about when, where or with whom.
function classesLike(p, c, { day, time, teacher, campus }) {
  const at = minutes(time);
  return classesOf(p, c)
    .map((s, i) => ({ c, s, i }))
    .filter(
      ({ s }) =>
        !forOthers(s) &&
        (!teacher ||
          (s.teacher || "").toLowerCase().includes(teacher.toLowerCase())) &&
        (!campus || campuses(s).includes(campus)) &&
        ((!day && at == null) ||
          s.meetings.some((m) => {
            const [from, to] = span(m).map(minutes);
            return (
              (!day || days[m.day] === day) &&
              (at == null || (from <= at && at < to))
            );
          })),
    );
}
const asWords = ({ day, time, teacher, campus }) =>
  [
    day && "on " + day,
    time && "at " + time,
    teacher && "with " + teacher,
    campus && "at " + campus,
  ]
    .filter(Boolean)
    .join(" ");

// Finds the class a student named and locks it, or returns what to ask them.
function setClass(p, d, wanted, share, said) {
  const found = meant(p, d, wanted.course);
  if (!found.length)
    return {
      error: `No course is called ${wanted.course}. Search for it first.`,
    };
  const [first] = found;
  const mod =
    first.mod && moduleOf(p, first.mod) ? first.mod : d.cover[first.c?.code];
  const detail = asWords(wanted);
  let fits;
  if (first.index != null)
    fits = [
      { c: first.c, s: classesOf(p, first.c)[first.index], i: first.index },
    ];
  else {
    const chosen = found.flatMap((x) => (x.c ? [x.c] : []));
    const alikes = [
      ...chosen,
      ...(mod ? matchesFor(p, mod, {}, share).items.map((x) => x.c) : []),
      ...p.courses.filter((c) => chosen.some((x) => twin(x, c))),
    ];
    // ZJU often lists one title under several codes, and all of them count as the one
    // named. A module's code alone means any course for it.
    const says = (c) =>
      chosen.includes(c) ||
      chosen.some((x) => twin(x, c)) ||
      named(c.title, String(wanted.course));
    const own = alikes.some(says) ? alikes.filter(says) : alikes;
    const others = alikes.filter((c) => !own.includes(c));
    const look = (cs) =>
      [...new Set(cs)].flatMap((c) => classesLike(p, c, wanted));
    const now = (x) => !detail && d.picks[x.c.code] === x.i;
    fits = look(own).filter((x) => !now(x));
    if (!fits.length) {
      // Another course is only offered, never put in their place quietly.
      const alike = look(others).filter((x) => !now(x));
      const all = alike.length
        ? alike
        : [...new Set([...own, ...others])].flatMap((c) =>
            classesLike(p, c, {}),
          );
      if (!all.length)
        return {
          error: `${label(p, first)} has no class an exchange student can take`,
        };
      const day = days.indexOf(wanted.day);
      all.sort(
        (a, b) =>
          b.s.meetings.some((m) => m.day === day) -
          a.s.meetings.some((m) => m.day === day),
      );
      return question(
        detail
          ? `${label(p, first)} has no class ${detail}. ${alike.length ? "These are similar. Want one?" : "Which of these?"}`
          : `${label(p, first)} has no other class. Keep it?`,
        all.map((x) => [classWords(x), idOf(x)]),
      );
    }
  }
  if (fits.length > 1)
    return question(
      `Which class of ${label(p, { c: fits[0].c })}?`,
      fits.map((x) => [classWords(x), idOf(x)]),
    );
  const [x] = fits;
  if (forOthers(x.s))
    return { error: `${classWords(x)} is kept for other students` };
  if (!x.s.meetings.length)
    return {
      error: `ZJU hasn't listed a time for ${x.c.title}, so it can't be checked for clashes`,
    };
  // The module it stands for: the one it replaces, or one on the list it matches.
  const covers =
    [mod, d.cover[x.c.code], ...d.mods].find(
      (m) => m && d.mods.includes(m) && standsFor(p, x.c, m),
    ) || (d.mods.includes(mod) ? mod : null);
  const locked = partsOf(p, d, d.locks).filter((y) => y.c !== x.c);
  const against = locked.filter(
    (y) => clash(x.s, y.s) || twin(x.c, y.c) || (covers && y.code === covers),
  );
  if (against.length)
    return question(
      `${x.c.title} can't go there, because ${against.map((y) => `${y.c.title} is locked`).join(" and ")}. What should give?`,
      [
        [
          `Unlock ${against.map((y) => y.c.title).join(" and ")}`,
          `set_classes ${idOf(x)} and unlock ${against.map((y) => y.c.code).join(", ")}`,
        ],
        ["Keep it as it was", "change nothing"],
      ],
    );
  // The course it stands in for makes room.
  for (const [code, m] of Object.entries(d.cover))
    if (m === covers && code !== x.c.code) {
      delete d.picks[code];
      delete d.cover[code];
    }
  d.locks[x.c.code] = d.picks[x.c.code] = x.i;
  if (covers) {
    d.cover[x.c.code] = covers;
    delete d.only[covers];
    d.extras = d.extras.filter((code) => code !== x.c.code);
  } else if (!d.extras.includes(x.c.code)) d.extras.push(x.c.code);
  d.skip = d.skip.filter((code) => code !== x.c.code);
  const broken = breaks(p, x.c, x.s, d.wishes, share);
  if (broken.length)
    said.push(
      `You picked ${x.c.title} yourself, so it stays against your wish for ${broken.map((k) => saying(k, d.wishes)).join(" and ")}`,
    );
  return null;
}
function forget(d, code) {
  for (const part of [d.picks, d.locks, d.cover]) delete part[code];
}
// What moved between two drafts, in words.
export function differences(p, old, now) {
  const a = partsOf(p, old),
    b = partsOf(p, now);
  const at = (parts, c) => parts.find((x) => x.c === c);
  const instead = new Set();
  return [
    ...b.flatMap((x) => {
      const was = at(a, x.c);
      if (was)
        return was.i === x.i
          ? []
          : [`Moved ${x.c.title} from ${times(was.s)} to ${times(x.s)}`];
      const gone = a.find((y) => y.code === x.code && !at(b, y.c));
      if (gone) instead.add(gone.c);
      return [
        gone
          ? `Took ${x.c.title} instead of ${gone.c.title}${gone.locked ? ", which was locked" : ""}`
          : `Added ${x.c.title}`,
      ];
    }),
    ...a
      .filter((x) => !at(b, x.c) && !instead.has(x.c))
      .map(
        (x) => `Took out ${x.c.title}${x.locked ? ", which was locked" : ""}`,
      ),
    ...b
      .filter((x) => x.locked && !at(a, x.c)?.locked)
      .map((x) => `Locked ${x.c.title}`),
    ...b
      .filter((x) => !x.locked && at(a, x.c)?.locked)
      .map((x) => `Unlocked ${x.c.title}`),
  ];
}
// The AI may think a wish needs a lock gone. Only the student's own words open one.
const UNLOCKS =
  /unlock|unpin|release|let (it|that|them|those) go|(don'?t|do not|not|no longer|stop|needn'?t)\b[^.?!]{0,20}\b(lock|keep|fix)|remove[^.?!]{0,20}lock|解锁|解除|取消锁|不(用|要)?锁/i;
// "My friend is taking a certain class, plan my schedule around that" doesn't say which
// class, so the app asks before anything else.
const FRIEND =
  /^(my|a|friends?|is|are|has|s|taking|takes|in|doing|certain|specific|particular|this|that|the|one|class|course|classes|and|so|plan|make|build|fit|arrange|schedule|timetable|week|around|round|it|them|please|pls|can|could|you|i|want|to|take|with|same|as|for|me|ok|okay|hi|hey)$/;
export const friendAsk = (question) => {
  const words = question.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  return (
    /\bfriend/i.test(question) &&
    /\b(class|course)\b/i.test(question) &&
    words.every((w) => FRIEND.test(w))
  );
};
const NOTHING = "There is no schedule yet. Make one first.";
// Returns { error }, { ask } or the new schedule. Nothing is kept unless it worked.
export function change(p, work, args, share = true) {
  const { now } = work;
  if (!now) return { error: NOTHING };
  if (args.go_back) {
    const before = work.past.at(-1);
    if (!before) return { error: "This is the first schedule of this chat" };
    return {
      ...again(p, before, share),
      changes: differences(p, now, before),
      back: true,
    };
  }
  const d = structuredClone(now),
    said = [];
  const one = (text) => {
    const found = meant(p, d, text);
    if (!found.length) return { error: `Nothing here is called ${text}` };
    if (found.length > 1)
      return question(
        `Which one is "${text}"?`,
        found.map((x) => [label(p, x), x.c?.code || x.mod]),
      );
    return { x: found[0] };
  };
  const all = (refs, every) =>
    list(refs).some((x) => /^all$/i.test(x)) ? every : list(refs);
  for (const k of list(args.stop_wishes))
    if (k === "all") d.wishes = {};
    else delete d.wishes[k];
  const more = wishesIn(args);
  d.wishes = addWishes(d.wishes, more);
  const opens = p.asked?.words == null || UNLOCKS.test(p.asked.words);
  for (const text of all(opens ? args.unlock : [], Object.keys(d.locks))) {
    const { x, ...stop } = one(text);
    if (!x) return stop;
    if (x.c) delete d.locks[x.c.code];
  }
  for (const text of list(args.drop)) {
    const { x, ...stop } = one(text);
    if (!x) return stop;
    const code = x.c?.code,
      mod = d.cover[code] || x.mod;
    d.mods = d.mods.filter((m) => m !== mod);
    d.extras = d.extras.filter((m) => m !== code);
    forget(d, code);
  }
  const swapped = [];
  for (const text of list(args.swap)) {
    const { x, ...stop } = one(text);
    if (!x) return stop;
    const mod = d.cover[x.c?.code];
    if (!mod)
      return {
        error: `${label(p, x)} isn't there for an NUS module. Search for another course, then use add and drop.`,
      };
    swapped.push({ text, mod, c: x.c });
    d.skip.push(x.c.code);
    delete d.only[mod];
    forget(d, x.c.code);
  }
  for (const text of list(args.add)) {
    const { x, ...stop } = one(text);
    if (!x) return stop;
    if (!x.c) {
      if (!d.mods.includes(x.mod)) d.mods.push(x.mod);
      continue;
    }
    d.skip = d.skip.filter((code) => code !== x.c.code);
    if (x.index != null) {
      const stop = setClass(p, d, { course: text }, share, said);
      if (stop) return stop;
      continue;
    }
    const mod = d.mods.find((m) => standsFor(p, x.c, m));
    const taken = Object.entries(d.cover).find(([, m]) => m === mod)?.[0];
    if (mod && d.locks[taken] == null) d.only[mod] = x.c.code;
    else if (!d.extras.includes(x.c.code)) d.extras.push(x.c.code);
  }
  for (const wanted of list(args.set_classes)) {
    const stop = setClass(p, d, wanted, share, said);
    if (stop) return stop;
  }
  for (const text of all(args.lock, Object.keys(d.picks))) {
    const { x, ...stop } = one(text);
    if (!x) return stop;
    const code = x.c?.code;
    if (d.picks[code] == null || (x.index != null && d.picks[code] !== x.index))
      return {
        error: `${label(p, x)} isn't in the schedule with that class. Use set_classes to put it there.`,
      };
    d.locks[code] = d.picks[code];
  }
  // A wish that only ranks has to be free to move things.
  const how =
    args.others ||
    (Object.keys(more).some((k) => PREFER[k]) ? "rearrange" : "keep");
  const r = solve(p, d, { share, how, was: now, seen: [now, ...work.past] });
  if (r.same)
    return {
      ...again(p, now, share),
      changes: [],
      said: ["No other week fits what you asked for, so this one stays"],
    };
  if (!r.parts)
    return { error: "Nothing fits any more. Give up a wish first." };
  // A swap that would lose the module is refused, not carried out quietly.
  const stuck = swapped.filter(
    (x) => !r.report.some((y) => y.code === x.mod && y.fits),
  );
  if (stuck.length) {
    const rest = change(
      p,
      work,
      {
        ...args,
        swap: list(args.swap).filter((t) => !stuck.some((x) => x.text === t)),
      },
      share,
    );
    return rest.parts
      ? {
          ...rest,
          said: [
            ...stuck.map(
              (x) => `Nothing else for ${x.mod} fits, so ${x.c.title} stays`,
            ),
            ...rest.said,
          ],
        }
      : rest;
  }
  for (const x of r.parts.filter(
    (y) => y.locked && now.locks[y.c.code] != null,
  )) {
    const broken = breaks(p, x.c, x.s, more, share).filter((k) => k in more);
    if (broken.length)
      said.push(
        `${x.c.title} is locked, so it stays against your wish for ${broken.map((k) => saying(k, more)).join(" and ")}`,
      );
  }
  const same =
    JSON.stringify(Object.entries(now.picks).sort()) ===
    JSON.stringify(Object.entries(r.draft.picks).sort());
  if (args.others === "rearrange" && same)
    said.push(
      "The others are already where they fit best. Ask for a different week to see another",
    );
  return { ...r, said, changes: differences(p, now, r.draft) };
}
// The same classes as then, whatever a new search would say. Only the reasons for
// what is missing are worked out again.
function again(p, d, share) {
  const { report = [], lost = [] } = solve(
      p,
      { ...d, locks: d.picks },
      { share },
    ),
    parts = partsOf(p, d);
  return {
    draft: d,
    parts,
    lost,
    said: [],
    report: report.map((x) =>
      x.fits && !parts.some((y) => y.code === x.code)
        ? { ...x, fits: undefined, why: "Not in this one" }
        : x,
    ),
  };
}
// What the AI is told about it with every question.
export const draftFacts = (p, d) => ({
  classes: partsOf(p, d).map((x) => ({
    choose: idOf(x),
    title: x.c.title,
    times: times(x.s),
    ...(x.code !== x.c.code && { for: x.code }),
    ...(x.locked && { locked: true }),
  })),
  modules_wanted: d.mods,
  wishes: d.wishes,
});
