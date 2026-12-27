// What a student can ask of a class, and the search that applies it. The chat
// uses the same checks to look things up and to test an answer before showing it.
import { audience, departments, englishPart, types } from "./zju.mjs";
import { clash, clock, days, timeText, usefulness } from "./core.mjs";
import { related } from "./requirements.mjs";

export const CAMPUSES = {
  紫金港: "Zijingang",
  玉泉: "Yuquan",
  西溪: "Xixi",
  华家池: "Huajiachi",
  之江: "Zhijiang",
  海宁: "Haining",
  舟山: "Zhoushan",
};
export const campuses = (s) =>
  Object.keys(CAMPUSES)
    .filter((zh) => s.room?.includes(zh))
    .map((zh) => CAMPUSES[zh]);
// The portal marks classes 全外文 (all in a foreign language) or 双语 (bilingual).
// A blank mark is not proof of Chinese, so it is reported as "not stated".
export function language(s) {
  if (s.teachingMode?.includes("全外文")) return "foreign";
  if (s.teachingMode?.includes("双语")) return "bilingual";
  return "not stated";
}
// ZJU lists "60/80". The first number goes below zero for popular classes and
// never above the second, so it is places left. Null when it is not listed.
export function placesLeft(s) {
  const m = /^(-?\d+)\/(\d+)$/.exec(s.places || "");
  return m ? Math.max(0, +m[1]) : null;
}
export const span = (m) => clock(m).split("–");
export const minutes = (t) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? "");
  return m ? m[1] * 60 + +m[2] : null;
};
// Classes ZJU keeps for a group an exchange student is not in: the medical
// degree, a minor, or anyone but international students. A class for one school
// or major stays in, because an exchange student may be placed there.
export const forOthers = (s) =>
  audience(s.audience)?.level === "closed" ||
  (/非国际学生|MBBS|辅修|微专业/.test(s.audience || "") &&
    !/全校|全体/.test(s.audience));
export const times = (s) =>
  s.meetings
    .map(
      (m) =>
        `${m.term && m.term !== s.term ? m.term + " " : ""}${days[m.day]} ${timeText(m)}`,
    )
    .join("; ") ||
  s.raw ||
  "unknown";
export const list = (v) => (Array.isArray(v) ? v : []);
export const upper = (v) =>
  String(v ?? "")
    .trim()
    .toUpperCase();
// With the time a student typed in, which counts as one more class.
export const classesOf = (p, c) => {
  const all = p.sectionsOf?.(c) ?? c.sections;
  return all.length ? all : [p.sectionOf(c, 0)];
};
// "CODE#2" names the second class of a course.
export function choice(p, text) {
  const [code, n] = upper(text).split("#");
  const c = p.courses.find((x) => x.code === code);
  if (!c) return null;
  const index = n ? n - 1 : null;
  if (index != null && !classesOf(p, c)[index]) return null;
  return { c, index };
}
// How a course is marked, which is what "easy" or "no exam" questions need.
export function assessment(text) {
  const [, found = ""] =
    /考试评分与建议[^\n]*\n([\s\S]*?)(?=\n\s*(?:四、|五、|（三）|\(三\)|英文课程简介)|$)/.exec(
      text,
    ) || [];
  return found.trim().slice(0, 600);
}
// What the outline itself says about the teaching language. ZJU's "foreign"
// label doesn't say which language. "英文教学大纲" is only a heading.
export function outlineLanguage(text) {
  const found =
    /[^。；;\n]{0,40}(?:(?:全?英文|全?英语|双语)(?:授课|教学(?!大纲))|taught in English|English[- ]taught)[^。；;\n]{0,40}/i.exec(
      text,
    );
  return found ? found[0].trim() : "";
}
const examListed = (p, c, s) =>
  /\d+年\d+月/.test(s.exam || "") ||
  /期末.{0,6}(考试|闭卷|开卷|笔试)|(考试|闭卷|笔试).{0,4}期末|final exam/i.test(
    assessment(p.outline(c)),
  );

// ---- The NUS module a course is closest to

// module picks one NUS module to compare with, when the student asked for it.
export const mappingOf = (p, c, share = true, module) =>
  p.match?.(c, { plain: !share, module }) ||
  (share && suggested(p, c, module)) ||
  null;
// One of the student's modules that the AI thinks this course could match.
function suggested(p, c, module) {
  const [code] =
    Object.entries(p.opinions || {}).find(
      ([code, picks]) =>
        (module ? code === module : p.goals.includes(code)) &&
        picks.some(([zju]) => zju === c.code),
    ) || [];
  return code && p.byCode.has(code)
    ? closeMapping(p, p.byCode.get(code))
    : null;
}
// Can this student use it at NUS?
const usable = (m) =>
  Boolean(m) && !["missing", "completed"].includes(m.prerequisites);
const PREREQUISITES = {
  met: "prerequisites met",
  none: "no prerequisites",
  missing: "prerequisites missing",
  completed: "already completed at NUS",
  check: "prerequisites to check",
};
export const mappingText = (m) =>
  m
    ? [
        `${m.code} ${m.title || ""}`.trim(),
        m.how === "chosen"
          ? "chosen by the student"
          : m.how === "strong"
            ? "strong match"
            : m.how === "close"
              ? "suggestion, teaches similar things"
              : "possible match, similar title only",
        m.wanted && "on Want to map",
        PREREQUISITES[m.prerequisites],
      ]
        .filter(Boolean)
        .join(", ")
    : "no mapping found";

// ZJU sometimes writes a note such as "课程以英语授课" where prerequisites go.
export const needsMore = (c) =>
  c.requires &&
  !/^[^，,；;]*(英语|英文|双语)授课[。.]?$/.test(c.prerequisites || "");

// ---- Conditions. Each says when it applies, what passes and how to name it.

const matchesDepartment = (c, name) =>
  [c.department, departments[c.department]].some((d) =>
    d?.toLowerCase().includes(String(name).toLowerCase()),
  );
const everyMeeting = (test) => (p, c, s, f) =>
  s.meetings.every((m) => test(m, f, s));
export const CONDITIONS = {
  purpose: {
    on: (f) => f.purpose === "map",
    ok: (p, c, s, f, share) => usable(mappingOf(p, c, share)),
    say: () => "a mapping the student can use",
  },
  for_nus_module: {
    on: (f) => f.for_nus_module,
    ok: (p, c, s, f) => {
      const m = p.byCode.get(upper(f.for_nus_module));
      return Boolean(m) && (related(c, m) || leads(p, m).includes(c));
    },
    say: (f) => "like " + upper(f.for_nus_module),
  },
  min_credits: {
    on: (f) => f.min_credits != null,
    ok: (p, c, s, f) => c.credit >= f.min_credits,
    say: (f) => `at least ${f.min_credits} credits`,
  },
  max_credits: {
    on: (f) => f.max_credits != null,
    ok: (p, c, s, f) => c.credit <= f.max_credits,
    say: (f) => `at most ${f.max_credits} credits`,
  },
  no_zju_prerequisite: {
    on: (f) => f.no_zju_prerequisite,
    ok: (p, c) => !needsMore(c),
    say: () => "no ZJU prerequisite",
  },
  not_courses: {
    on: (f) => list(f.not_courses).length,
    ok: (p, c, s, f) =>
      !f.not_courses.some((x) => upper(x).split("#")[0] === c.code),
    say: (f) => "without " + f.not_courses.join(", "),
  },
  not_departments: {
    on: (f) => list(f.not_departments).length,
    ok: (p, c, s, f) =>
      !f.not_departments.some((name) => matchesDepartment(c, name)),
    say: (f) => "not from " + f.not_departments.join(", "),
  },
  general_education: {
    on: (f) => f.general_education,
    ok: (p, c) => c.type === "通识",
    say: () => "a general education course",
  },
  outside_my_subject: {
    on: (f) => f.outside_my_subject,
    ok: (p, c) => !p.near?.(c),
    say: () => "outside the student's subject",
  },
  half: {
    on: (f) => f.half,
    ok: (p, c, s, f) =>
      f.half.length === 1 ? s.term === f.half : s.term.includes(f.half),
    say: (f) => "only in " + f.half,
  },
  campus: {
    on: (f) => f.campus,
    // Every room, so a class split between two campuses does not count.
    ok: (p, c, s, f) => campuses(s).join() === f.campus,
    say: (f) => "at " + f.campus,
  },
  language: {
    on: (f) => f.language,
    ok: (p, c, s, f) =>
      language(s) === "foreign" ||
      (f.language === "foreign_or_bilingual" && language(s) === "bilingual") ||
      /全英|英文授课|英语授课|taught in English/i.test(
        outlineLanguage(p.outline(c)),
      ),
    say: (f) =>
      f.language === "foreign"
        ? "taught in a foreign language"
        : "taught in a foreign language or bilingual",
  },
  min_places_left: {
    on: (f) => f.min_places_left,
    ok: (p, c, s, f) => (placesLeft(s) ?? 0) >= f.min_places_left,
    say: (f) => `at least ${f.min_places_left} places left`,
  },
  no_final_exam: {
    on: (f) => f.no_final_exam,
    ok: (p, c, s) => !examListed(p, c, s),
    say: () => "no final exam listed",
  },
  weeks: {
    timed: true,
    on: (f) => f.weeks,
    ok: everyMeeting((m, f) => m.weeks === f.weeks),
    say: (f) =>
      `only in ${f.weeks} weeks (${f.weeks === "odd" ? "单" : "双"}周)`,
  },
  starts_at: {
    timed: true,
    on: (f) => list(f.starts_at).length,
    ok: (p, c, s, f) =>
      f.starts_at.every((text) => {
        const [day, time] = String(text).trim().split(/\s+/);
        return s.meetings.some(
          (m) => days[m.day] === day && minutes(span(m)[0]) === minutes(time),
        );
      }),
    say: (f) => "starting " + f.starts_at.join(" and "),
  },
  only_days: {
    timed: true,
    on: (f) => list(f.only_days).length,
    ok: everyMeeting((m, f) => f.only_days.includes(days[m.day])),
    say: (f) => "only on " + f.only_days.join(", "),
  },
  avoid_days: {
    timed: true,
    on: (f) => list(f.avoid_days).length,
    ok: everyMeeting((m, f) => !f.avoid_days.includes(days[m.day])),
    say: (f) => f.avoid_days.join(", ") + " free",
  },
  earliest_start: {
    timed: true,
    on: (f) => minutes(f.earliest_start) != null,
    ok: everyMeeting(
      (m, f) => minutes(span(m)[0]) >= minutes(f.earliest_start),
    ),
    say: (f) => "starting at " + f.earliest_start + " or later",
  },
  latest_end: {
    timed: true,
    on: (f) => minutes(f.latest_end) != null,
    ok: everyMeeting((m, f) => minutes(span(m)[1]) <= minutes(f.latest_end)),
    say: (f) => "finishing by " + f.latest_end,
  },
  no_clash_with: {
    timed: true,
    on: (f) => list(f.no_clash_with).length,
    // Without a class number a course is only a problem if every class clashes.
    ok: (p, c, s, f) =>
      f.no_clash_with.every((text) => {
        const x = choice(p, text);
        if (!x || x.c === c) return true;
        const all = classesOf(p, x.c);
        return (x.index == null ? all : [all[x.index]]).some(
          (o) => !clash(o, s),
        );
      }),
    say: () => "fitting around the chosen classes",
  },
};
const UNKNOWN = "time_unknown";
export const saying = (name, f) =>
  name === UNKNOWN ? "a time ZJU has listed" : CONDITIONS[name].say(f);
// The names of the conditions a class breaks. None means it suits.
export function breaks(p, c, s, f, share = true) {
  const out = [];
  for (const [name, x] of Object.entries(CONDITIONS)) {
    if (!x.on(f)) continue;
    if (x.timed && !s.meetings.length) {
      if (!out.includes(UNKNOWN)) out.push(UNKNOWN);
    } else if (!x.ok(p, c, s, f, share)) out.push(name);
  }
  return out;
}
// The courses nearest to a module: by what they teach, or by title without outlines.
const leads = (p, m) =>
  p.close ? p.close(m).map((x) => x.c) : p.leads?.(m) || [];
// For a course that isn't a match by title but teaches something close.
export const closeMapping = (p, m) => ({
  code: m.code,
  title: m.title,
  units: m.units,
  how: "close",
  wanted: p.goals.includes(m.code),
});

// ---- The search

// Reading 2,000 outlines takes a while, so each is prepared once.
const texts = new WeakMap();
function textOf(p, c) {
  const outline = p.outline(c);
  let x = texts.get(c);
  if (x?.outline !== outline) {
    const join = (parts) => parts.join(" ").toLowerCase();
    x = {
      outline,
      title: join([c.code, c.old, c.zh, c.title, c.en]),
      rest: join([
        c.department,
        departments[c.department],
        c.type,
        types[c.type],
        c.group,
        types[c.group],
        ...c.sections.map((s) => s.teacher + " " + (s.audience || "")),
        outline,
      ]),
    };
    texts.set(c, x);
  }
  return x;
}
// "art" should find "Arts" but not "smart". Chinese has no word breaks.
const wordTests = (keywords) =>
  list(keywords)
    .map((w) => String(w).trim().toLowerCase())
    .filter(Boolean)
    .map((word) => {
      if (!/^[a-z0-9]/.test(word))
        return { word, test: (t) => t.includes(word) };
      const safe = word.replace(/[^a-z0-9 ]/g, "\\$&");
      const re = new RegExp(
        "(^|[^a-z0-9])" + safe + (word.length < 4 ? "s?(?![a-z0-9])" : ""),
      );
      return { word, test: (t) => re.test(t) };
    });

const HOW = { chosen: 9, strong: 7, possible: 2 };
// Which class of a course to name: one with places, in English, near home.
function classValue(p, s, f) {
  const left = placesLeft(s);
  // Zhoushan and Haining are hours away from the campuses in Hangzhou.
  const away = campuses(s).some(
    (x) =>
      /Zhoushan|Haining/.test(x) &&
      x !== f.campus &&
      x.toLowerCase() !== p.about?.campus?.toLowerCase(),
  );
  return (
    (left === 0 ? -6 : 0) +
    (s.meetings.length ? 3 : 0) +
    ({ foreign: 2, bilingual: 1 }[language(s)] || 0) *
      (f.prefer_english ? 4 : 1) +
    (away ? -5 : 0) +
    (audience(s.audience)?.level === "ask" ? -3 : 0) +
    (p.about?.campus &&
    campuses(s).join().toLowerCase() === p.about.campus.toLowerCase()
      ? 1
      : 0)
  );
}
// Every course that suits, best first, and what stood in the way of the rest.
export function select(p, f, share = true) {
  const words = wordTests(f.keywords);
  const module = p.byCode.get(upper(f.for_nus_module));
  const hits = [],
    near = [];
  let onTopic = 0,
    others = 0,
    unknown = 0;
  for (const c of p.courses) {
    if (f.department && !matchesDepartment(c, f.department)) continue;
    const text = textOf(p, c);
    const inTitle = words.filter((w) => w.test(text.title)),
      inText = f.title_only
        ? []
        : words.filter((w) => !inTitle.includes(w) && w.test(text.rest));
    if (words.length && !inTitle.length && !inText.length) continue;
    // Theses and team training are for ZJU's own final years.
    const use = usefulness(c, c.sections);
    if (use < 0 && !inTitle.length) continue;
    // Everything about a course that is the same for each class, checked once.
    onTopic++;
    const all = classesOf(p, c).map((s, i) => ({ c, s, i }));
    const open = all.filter(({ s }) => !forOthers(s));
    if (!open.length) {
      others++;
      continue;
    }
    const checked = open.map((x) => ({
      ...x,
      broken: breaks(p, c, x.s, f, share),
      value: classValue(p, x.s, f),
    }));
    const least = Math.min(...checked.map((x) => x.broken.length));
    const best = checked
      .filter((x) => x.broken.length === least)
      .sort((a, b) => b.value - a.value);
    if (least && best.every((x) => x.broken.includes(UNKNOWN))) unknown++;
    const match = module && related(c, module) ? p.strength?.(c, module) : null;
    const map =
      f.purpose === "map" || !f.for_nus_module ? mappingOf(p, c, share) : null;
    const score =
      Math.min(inTitle.length, 3) * 4 +
      Math.min(inText.length, 3) +
      use / 2 +
      (!f.outside_my_subject && f.purpose === "map" && p.near?.(c) ? 3 : 0) +
      best[0].value +
      (needsMore(c) ? -2 : 0) +
      (f.purpose === "map" && map
        ? HOW[map.how] +
          (map.wanted ? 8 : 0) +
          (map.prerequisites === "check" ? -1 : 0)
        : 0) +
      (f.purpose === "fun"
        ? (c.type === "通识" ? 4 : 0) +
          (words.length ? 0 : Math.random() * 4) -
          (/calculus|algebra|physics|微积分|代数/i.test(c.title) ||
          // Politics and military theory, which ZJU's own students must take.
          /^MARX(?!0600)|^EDU2001G/.test(c.code)
            ? 8
            : 0)
        : 0) +
      (module
        ? { strong: 20, possible: 14 }[match] ||
          (suggested(p, c, module.code)
            ? 13
            : 10 - Math.max(0, leads(p, module).indexOf(c)))
        : 0);
    const found = {
      c,
      classes: best,
      score,
      broken: best[0].broken,
      outlineOnly: words.length > 0 && !inTitle.length,
    };
    // Another subject is not a near miss for one NUS module.
    if (!least) hits.push(found);
    else if (!best[0].broken.includes("for_nus_module")) near.push(found);
  }
  const order = (found) => {
    found.sort((a, b) => b.score - a.score);
    if (f.department || module) return found;
    // One faculty should not fill the answer when others suit as well.
    const seen = {};
    for (const x of found) {
      const n = (seen[x.c.department] = (seen[x.c.department] || 0) + 1);
      x.score -= Math.min(n - 1, 4) * 1.5;
    }
    return found.sort((a, b) => b.score - a.score);
  };
  return { hits: order(hits), near: order(near), onTopic, others, unknown };
}

const firstWords = (p, c) => {
  const text = p.outline(c);
  const english = englishPart(text).replace(/\s+/g, " ");
  if (english) return english.slice(0, 170);
  return (/课程简介\s*\n([^\n]+)/.exec(text)?.[1] || "").slice(0, 80);
};
// One course as the AI sees it: short, and with its mapping already worked out.
export function line(p, { c, classes, outlineOnly }, share, f = {}) {
  const { s, i } = classes[0];
  const said = outlineLanguage(p.outline(c));
  const module = f.for_nus_module && p.byCode.get(upper(f.for_nus_module));
  return {
    class: c.code + "#" + (i + 1),
    title: c.title,
    zh: c.zh,
    credits: c.credit,
    department: departments[c.department] || c.department,
    half: s.term,
    times: times(s),
    campus: campuses(s).join(", ") || "unknown",
    ...(language(s) !== "not stated" && { language: language(s) }),
    ...(said && { outline_on_language: said }),
    ...(s.audience && { meant_for: s.audience }),
    ...(placesLeft(s) != null && { places_left: placesLeft(s) }),
    ...(needsMore(c) && { zju_prerequisite: c.prerequisites || "not stated" }),
    ...(classes.length > 1 && { other_classes_that_suit: classes.length - 1 }),
    mapping:
      module && !related(c, module)
        ? `suggestion for ${module.code}, teaches similar things`
        : mappingText(mappingOf(p, c, share, module && module.code)),
    ...(f.no_final_exam && {
      assessment: assessment(p.outline(c)).slice(0, 160) || "not stated",
    }),
    ...(outlineOnly && { keywords_only_in_outline: true }),
    about: firstWords(p, c),
  };
}

export function findCourses(p, f, share) {
  const missing = [
    ...list(f.no_clash_with).filter((x) => !choice(p, x)),
    ...(f.for_nus_module && !p.byCode.get(upper(f.for_nus_module))
      ? [f.for_nus_module]
      : []),
  ];
  const { hits, near, onTopic, others, unknown } = select(p, f, share);
  const start = Math.max(0, f.skip || 0);
  const known = [...new Set(p.courses.map((c) => c.department))];
  const noDepartment =
    f.department && !p.courses.some((c) => matchesDepartment(c, f.department));
  // When little is left, say which single condition to give up, and for what.
  const instead = [];
  if (hits.length < 2) {
    const groups = new Map();
    for (const x of near) {
      const key = x.broken.join();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(x);
    }
    instead.push(
      ...[...groups.values()]
        .sort(
          (a, b) =>
            a[0].broken.length - b[0].broken.length || b.length - a.length,
        )
        .slice(0, 3)
        .map((group) => ({
          give_up: group[0].broken.map((name) => saying(name, f)),
          then_matching: group.length,
          courses: group.slice(0, 3).map((x) => line(p, x, share, f)),
        })),
    );
  }
  return {
    matching: hits.length,
    ...(f.for_nus_module &&
      !missing.length &&
      !hits.some((x) => related(x.c, p.byCode.get(upper(f.for_nus_module)))) &&
      (p.close && hits.length
        ? { suggestions_for: upper(f.for_nus_module) }
        : { no_match_for: upper(f.for_nus_module) })),
    ...(!onTopic &&
      !noDepartment && { nothing_about: list(f.keywords).join(", ") }),
    ...(unknown && { left_out_because_time_unknown: unknown }),
    ...(others && { left_out_because_kept_for_other_students: others }),
    ...(missing.length && { not_found: missing }),
    ...(noDepartment && {
      no_such_department: f.department,
      departments: known.map((d) => departments[d] || d).filter(Boolean),
    }),
    courses: hits.slice(start, start + 8).map((x) => line(p, x, share, f)),
    ...(instead.length && { nearest: instead }),
  };
}
