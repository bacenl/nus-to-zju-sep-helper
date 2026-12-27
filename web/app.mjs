import { saving } from "./storage.mjs";
import { limit, projection, range, roughly, roughTotal } from "./credits.mjs";
import { openBuilder } from "./builder.mjs";
import { backupsFor, openBackups } from "./backup.mjs";
import { describe, relink } from "./refresh.mjs";
import { leadsFor } from "./leads.mjs";
import { busFor, tripText, trips } from "./travel.mjs";
import { openPack } from "./mapping.mjs";
import { onboarding, summary } from "./onboard.mjs";
import { degreeCodes, mappingAnswer, nearDepartments } from "./degrees.mjs";
import { pdfText, Unreadable } from "./pdf.mjs";
import {
  partOf,
  normalize,
  readRule,
  begins,
  assess,
  linkVersions,
  ready,
  related,
  topic,
  plainLanguage,
  closest,
} from "./requirements.mjs";
import {
  days,
  terms,
  starts,
  clock,
  dayRows,
  usefulness,
  campusNames,
  campusOf,
  cityOf,
  softHyphens,
  classMatches,
  clash,
  completed,
  matches,
  fitting,
  readCodes,
  findModules,
  correct,
  vocabulary,
  understand,
  parseTime,
  termOf,
  holds,
} from "./core.mjs";
import { calendarHtml, openSemester, semester } from "./semesters.mjs";
import {
  subjectWords,
  audience,
  likelyAudience,
  departments,
  types,
  headings,
  englishPart,
  forYear,
} from "./zju.mjs";
const $ = (s) => document.querySelector(s);
// The button in a list that does what this one did before a redraw.
function twin(was, list) {
  const same = Object.entries(was.dataset).map(([k, v]) => {
    const name = k.replace(/[A-Z]/g, (x) => "-" + x.toLowerCase());
    return `[data-${name}="${CSS.escape(v)}"]`;
  });
  return (
    (was.id && list.find((x) => x.id === was.id)) ||
    (same.length && list.find((x) => x.matches(same.join("")))) ||
    null
  );
}
const controls = (box) => [
  ...box.querySelectorAll("button,input,select,summary,a[href]"),
];
// Redraw part of the page. Whoever works by keyboard stays on the button they
// pressed, or on the one that took its place.
function html(where, content) {
  const box = $(where),
    was = document.activeElement,
    at = was === box ? -1 : controls(box).indexOf(was);
  box.innerHTML = content;
  if (at < 0) return;
  const now = controls(box);
  const next =
    twin(was, now) ||
    now[where === "#matches" ? 0 : Math.min(at, now.length - 1)] ||
    $("#moreBtn");
  next.focus({ preventScroll: true });
}
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const json = async (name) => (await fetch(name + ".json")).json();
const saved = new Map();
const read = (name) => {
  if (!saved.has(name))
    saved.set(
      name,
      json(name).catch(() => null),
    );
  return saved.get(name);
};
// Start every download at once. Each is awaited where it is needed.
for (const name of ["pilot", "semesters/index", "config", "nus", "trees"])
  read(name);
const pilot = await read("pilot");
const semesters = (await read("semesters/index")) || [];
const opened = await openSemester(
  semesters,
  localStorage.getItem("semester"),
  read,
);
const { repo } = (await read("config")) || {};
// A semester nobody has collected yet opens with no courses.
const data = opened.data || { ...semester(opened.id), courses: [] };
const nus = (await read("nus")) || { courses: [] };
const trees = (await read("trees")) || {};
const bus = await json("bus").catch(() => null);
const byCode = new Map(
  nus.courses.map((m) => {
    m.rule =
      normalize(trees.year === nus.year ? trees.trees?.[m.code] : null) ||
      readRule(m.prerequisite, parseInt(nus.year));
    return [m.code, m];
  }),
);
linkVersions(nus.courses);
// Older modules are missing from this year's list but still count as prerequisites.
const older = new Set(
  nus.courses.flatMap((m) =>
    completed((m.prerequisite || "") + " " + (m.preclusion || "")).filter(
      (code) => !byCode.has(code),
    ),
  ),
);
const known = new Set([...byCode.keys(), ...older]);
const courses = data.courses.map((c, i) => ({
  ...c,
  // Older downloads may hold times that an earlier version could not read.
  sections: c.sections.map((s) => ({
    ...s,
    meetings: s.meetings.length || !s.raw ? s.meetings : parseTime(s.raw),
    audience: s.audience || likelyAudience(c.code),
  })),
  i,
  title:
    c.title ||
    pilot.courses.find((p) => p.code === c.code && p.zh === c.zh)?.title ||
    c.zh,
}));
// A shared course list keeps its long outlines in a second file, which loads
// while the student is already looking at courses.
let waiting = Boolean(opened.from?.endsWith("/courses"));
export const outlinesLoaded = (async () => {
  if (!waiting) return;
  const texts = await read(opened.from.replace(/courses$/, "outlines"));
  for (const c of courses) c.outline ??= texts?.[c.code];
  waiting = false;
  if (filters.outline) list();
})();
const key =
  "crossing-" +
  data.year +
  data.semester +
  (data === pilot ? "-pilot" : "-local");
let state = JSON.parse(
  localStorage.getItem(key) || '{"picked":{},"notes":{},"maps":{},"times":{}}',
);
state.outlines ??= {};
state.short ??= [];
// Courses to ask NUS to count as an elective. A chosen module takes their place.
state.electives ??= [];
state.locked ??= [];
state.backups ??= {};
state.plans ??= [state.picked];
state.active ??= 0;
state.names ??= [];
state.plans.forEach((_, i) => (state.names[i] ||= "Plan " + (i + 1)));
state.picked = state.plans[state.active];
state.legacy ??= {};
for (const [key, arr] of Object.entries(state.maps)) {
  if (arr.length > 1) {
    state.legacy[key] = arr;
    state.maps[key] = [];
  }
}
let goals = completed(localStorage.getItem("targets") || ""),
  scope = "all";
function storedProfile() {
  const saved = JSON.parse(localStorage.getItem("nusProfile") || "{}");
  saved.current ??= [];
  // Older versions also kept modules for after the exchange.
  delete saved.planned;
  saved.must ??= [];
  saved.about ??= {};
  return saved;
}
let profile = storedProfile();
state.units ??= {};
// Courses on screen together never share a colour while there are colours left.
const hues = new Map(
  Object.entries(JSON.parse(localStorage.getItem("colours") || "{}"))
    .map(([code, n]) => [courses.find((c) => c.code === code), n])
    .filter(([c]) => c),
);
const priority = (code) =>
  profile.must.includes(code) ? "Must have" : "Nice to have";
function orderedTargets() {
  return [...goals].sort(
    (a, b) => +profile.must.includes(b) - +profile.must.includes(a),
  );
}
const suggestions = new Map();
const postings = new Map();
for (const m of nus.courses) {
  for (const w of topic(m.title)) {
    if (!postings.has(w)) postings.set(w, []);
    postings.get(w).push(m);
  }
}
// Undergraduate courses a lecture course could stand in for. Codes such as TME
// belong to part-time degrees.
// TME3122 and its like belong to NUS's part-time engineering degrees.
const partTime = (m) => /^T(CE|CN|CX|EE|IC|IE|MA|ME|SC|TG)\d/.test(m.code);
const mappable = (m) =>
  /^[A-Z]{2,6}[1-4]/.test(m.code) &&
  // CS3241R is a one-unit add-on to CS3241, not a module to replace.
  !(/\dR$/.test(m.code) && Number(m.units) < 2) &&
  !partTime(m) &&
  !/\b(internship|thesis|dissertation|independent study|honours project|urops?|exchange)\b/i.test(
    m.title,
  );
// NUS law modules are for law students, though many titles look close.
const forLaw = (c) =>
  profile.about.faculty === "Law" || /法/.test(c.department || "");
const suits = (c, m) => !/^L[CL]\d/.test(m.code) || forLaw(c);
// Modules from subjects the student already takes come first.
const mine = () =>
  new Set(
    [...done, ...profile.current, ...goals, ...degreeCodes(profile.about)].map(
      (x) => x.match(/^[A-Z]+/)[0],
    ),
  );
// Close to the student's degree: taught by a close department, or named like one
// of the degree's own NUS modules, such as Social Psychology in Management.
function closeTo(about) {
  const near = nearDepartments(about),
    own = degreeCodes(about);
  return (c) =>
    near.has(c.department) ||
    (own.length > 0 &&
      candidates(c).some((m) => own.includes(m.code.match(/^[A-Z]+/)[0])));
}
function closerFirst(list, most = Infinity) {
  const own = mine();
  const at = (m) =>
    own.has(m.code.match(/^[A-Z]+/)[0]) && topic(m.title).size <= most ? 0 : 1;
  return list.toSorted((a, b) => at(a) - at(b));
}
// Modules whose title a course mostly covers, not just one word of a longer one.
const closeModules = (c) =>
  candidates(c)
    .filter((m) => {
      const about = [...topic(m.title)],
        its = topic(c.title);
      return (
        state.maps[c.code]?.includes(m.code) ||
        about.filter((w) => its.has(w)).length >= 0.6 * about.length
      );
    })
    .map((m) => m.code);
// NUS lists some modules once for each class group, such as LC1001A to LC1001H.
// Keep the first of each, or the one the student already named.
function oneEach(list) {
  const kept = new Map();
  for (const m of list) {
    const key =
      m.code.slice(0, m.code.search(/\d/) + 4) +
      m.title.replace(/\s*\([A-Z]\)$/, "").toLowerCase();
    const named = [
      ...done,
      ...goals,
      ...profile.current,
      ...Object.values(state.maps).flat(),
    ].includes(m.code);
    if (!kept.has(key) || named) kept.set(key, m);
  }
  return [...kept.values()];
}
// Search for a match: the student's own subject first. With few full matches,
// add modules of that subject that share any of the words.
function searchFor(q) {
  const full = findModules(nus.courses, q).filter(
    (m) => !/^[A-Z]+[5-9]/.test(m.code),
  );
  const words = /\p{Script=Han}/u.test(q)
    ? subjectWords(q)
    : q
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 2);
  const own = mine();
  const more =
    full.length < 8
      ? nus.courses.filter(
          (m) =>
            mappable(m) &&
            own.has(m.code.match(/^[A-Z]+/)[0]) &&
            words.some((w) => holds(m.title.toLowerCase(), w)),
        )
      : [];
  const undergraduate = oneEach([...new Set([...closerFirst(full), ...more])]);
  return undergraduate.length
    ? undergraduate.slice(0, 30)
    : oneEach(findModules(nus.courses, q));
}
let closestTo;
// Weaker leads for the mapping window, when a title has no full match.
function leads(c) {
  closestTo ||= closest(nus.courses.filter(mappable));
  return closerFirst(
    oneEach(closestTo(c.title, 20).filter((m) => suits(c, m))),
  ).slice(0, 5);
}
// related() needs every keyword, so the rarest one already narrows the search.
function titlePool(c) {
  const words = [...topic(c.title)];
  if (/计算机网络/.test(c.zh))
    words.splice(0, words.length, ...topic("networks"));
  if (/计算机视觉/.test(c.zh))
    words.splice(0, words.length, ...topic("vision"));
  return (
    words
      .map((w) => postings.get(w) || [])
      .sort((a, b) => a.length - b.length)[0] || []
  );
}
function candidates(c) {
  // The student's own subject comes first, unless its title says much more than
  // the course does. A language class allows no extra word: Chinese Ⅱ is Chinese 2,
  // not Chinese Politics.
  const own = (list) =>
    closerFirst(
      list,
      list.length ? topic(list[0].title).size + !plainLanguage(c.title) : 0,
    );
  const part = partOf(c.title);
  const otherPart = (m) => +(part > 0 && partOf(m.title) !== part);
  if (!suggestions.has(c.code))
    suggestions.set(
      c.code,
      // The titles with the fewest other words come first, and part Ⅱ before part I.
      titlePool(c)
        .filter((m) => related(c, m) && mappable(m))
        .sort(
          (a, b) =>
            topic(a.title).size - topic(b.title).size ||
            otherPart(a) - otherPart(b) ||
            a.code.localeCompare(b.code),
        )
        .slice(0, 20),
    );
  return [
    ...new Set([
      ...(state.maps[c.code] || []),
      ...orderedTargets().filter(
        (code) => byCode.has(code) && related(c, byCode.get(code)),
      ),
      ...own(suggestions.get(c.code).filter((m) => suits(c, m))).map(
        (m) => m.code,
      ),
    ]),
  ]
    .map((code) => byCode.get(code))
    .filter(Boolean);
}
function possible(c) {
  return candidates(c).filter((m) => ready(assess(m, done)));
}
// Before any modules are saved we cannot check prerequisites, so show every title match.
const suggested = (c) => (done.length ? possible(c) : candidates(c));
function fitNote(m) {
  if (!done.length && (m.rule || m.prerequisite))
    return "Prerequisites not checked";
  return statusText(assess(m, done));
}
const statusText = (status) =>
  status === "Codes met" ? "Prerequisites met" : status;
// One match to show: a wanted module, then one the student can take, then any.
function bestMatch(c) {
  const all = candidates(c);
  const wanted = all.find((m) => goals.includes(m.code));
  return { wanted, m: wanted || suggested(c)[0] || all[0] };
}
// A short coloured label. Colour never carries the meaning alone.
const badge = (kind, text, title = "") =>
  `<span class="badge ${kind}"${title ? ` title="${esc(title)}"` : ""}>${esc(text)}</span>`;
function fitBadge(m) {
  const status = fitNote(m);
  const kind = ready(assess(m, done))
    ? "good"
    : status === "Missing prerequisites"
      ? "bad"
      : status === "Prerequisites not checked" || status === "Already completed"
        ? ""
        : "warn";
  return badge(
    kind,
    ({ good: "✓ ", bad: "✕ " }[kind] || "") +
      (status === "Already completed" ? "You passed this" : status),
  );
}
function mappingRow(c) {
  const code = state.maps[c.code]?.[0];
  const row = (label, m, badges, kind = "") =>
    `<button class="association ${kind}" data-assoc="${c.i}"><span>${label}</span><strong>${esc(m.code)}${m.title ? " · " + esc(m.title) : ""}</strong>${badges}</button>`;
  if (code) {
    const m = byCode.get(code);
    return row(
      "Your match",
      m || { code },
      badge("warn", "Not approved yet") + (m && done.length ? fitBadge(m) : ""),
      "mapped",
    );
  }
  const { wanted, m } = bestMatch(c);
  return m
    ? row(
        "Possible match, not approved",
        m,
        (wanted ? badge("want", "★ You want this") : "") + fitBadge(m),
      )
    : `<button class="association none" data-assoc="${c.i}">+ Find an NUS match</button>`;
}
// Who ZJU says a class is for, when that may leave the student out.
const otherYear = (s) => !forYear(s.audience, profile.about.year);
function audienceTag(s) {
  const note = !demo && audience(s.audience);
  if (note && otherYear(s))
    return badge(
      "warn",
      `${note.text}, you're in ${profile.about.year}`,
      `ZJU says: ${note.zh}. Ask the department whether you may join.`,
    );
  return note
    ? badge(
        { closed: "bad", ask: "warn" }[note.level] || "",
        note.text,
        `${note.guess ? "ZJU does not say, but its other courses in this series are for them" : `ZJU says: ${note.zh}`}. ${note.level === "know" ? "" : "Ask the exchange office or the department before you count on this class."}`,
      )
    : "";
}
// Courses in the plan that share a time with the class Add would pick.
function clashNote(c, free) {
  if (demo || selected(c)) return "";
  const s = section(c, free);
  const hit = courses.filter((x) => selected(x) && clash(section(x), s));
  if (hit.length)
    return badge(
      "bad",
      "✕ Clashes with " + hit.map((x) => x.title).join(", "),
    );
  const trip = stranded(
    c,
    s,
    courses.filter(selected).map((x) => ({ course: x, section: section(x) })),
  );
  return trip
    ? badge(
        "bad",
        `✕ No bus in time on ${days[trip.day]} for ${(trip.after === c ? trip.before : trip.after).title}`,
      )
    : "";
}
function card(c) {
  const saved = state.short.includes(c.code);
  // Show the class that Add would pick.
  const s = section(c, selected(c) ? undefined : classFor(c));
  const more = c.sections.length - 1;
  const place = departments[c.department] || c.department;
  return `<div class="course finderRow ${selected(c) ? "chosen" : ""}"><button class="link" data-open="${c.i}"><span>${esc(c.title)}</span>${c.zh !== c.title ? `<span lang="zh">${esc(c.zh)}</span>` : ""}</button>
 <div class="actions"><button class="star" data-star="${c.i}" aria-pressed="${saved}" title="${saved ? "Remove from saved" : "Save for later"}" aria-label="${saved ? "Unsave" : "Save"} ${esc(c.title)}">${saved ? "★" : "☆"}</button>${toggle(c)}</div>
 <p class="times" title="${esc(when(s))}">${esc(shortWhen(s))}${more > 0 ? ` · <button class="text" data-times="${c.i}">${more} more ${more > 1 ? "classes" : "class"}</button>` : ""}</p>
 <small class="meta"><b>${esc(c.code)}</b> · ${c.credit} ZJU credits, <span title="A rough guess. NUS decides.">about ${range(roughly(c.credit))} NUS units</span>${place ? " · " + esc(place) : ""}</small>
 <div class="badges">${clashNote(c, selected(c) ? undefined : classFor(c))}${audienceTag(s)}${s.meetings.length ? "" : badge("warn", "No time listed", "We can't check this course for clashes.")}${languageTag(c)}${s.term?.length === 1 ? badge("", termName(s.term) + " half only") : ""}${c.requires ? badge("warn", "Has ZJU prerequisites") : ""}</div>
 ${mappingRow(c)}</div>`;
}
const outline = (c) => state.outlines[c.code] || c.outline || "";
let done = completed(localStorage.getItem("completed") || ""),
  term = data.semester[0],
  demo = false;
const sampleTimes = [
  [0, 6],
  [1, 2],
  [3, 6],
  [2, 9],
  [1, 3],
  [4, 2],
  [0, 1],
  [3, 10],
];
let example = Object.fromEntries(courses.slice(0, 4).map((c) => [c.code, 0]));
const picked = () => (demo ? example : state.picked);
const selected = (c) => Object.hasOwn(picked(), c.code);
function section(c, index = picked()[c.code] ?? 0) {
  if (demo) {
    const [day, start] = sampleTimes[c.i % sampleTimes.length];
    return {
      term: data.semester,
      meetings: [{ day, start, end: start + 2 }],
      room: "Example only",
    };
  }
  return sectionsOf(c)[index] || { term: data.semester, meetings: [] };
}
// Students know when they fly, not ZJU's names for its terms.
const monthsOf = (x) => {
  const [from, to] = x.year.split("-");
  return x.semester === "春夏"
    ? `February to June ${to}`
    : x.semester === "秋冬"
      ? `September ${from} to January ${to}`
      : "";
};
const semesterDates = monthsOf(data);
const termName = (t) => [...t].map((k) => terms[k]).join(" + ");
// Most students live in Hangzhou, so that is the guess until they say.
const away = (s) =>
  !!campusOf(s) && cityOf(campusOf(s)) !== cityOf(profile.about.campus);
const campus = (s) =>
  campusOf(s)
    ? ` · ${campusNames[campusOf(s)]} campus${away(s) ? ", in another city" : ""}`
    : "";
const when = (s) =>
  s.meetings
    .map(
      (m) =>
        `${termOf(m, s) === s.term ? "" : termName(m.term) + " "}${days[m.day]} ${clock(m)} (period ${span(m)}${m.weeks ? ", " + m.weeks + " weeks only" : ""})`,
    )
    .join(", ") ||
  (s.raw && s.raw + " · can't check clashes") ||
  "No time listed, can't check clashes";
// The same without period numbers and repeated words, for cards.
const shortWhen = (s) =>
  s.meetings
    .map(
      (m) =>
        `${termOf(m, s) === s.term ? "" : termName(m.term) + " "}${days[m.day]} ${clock(m)}${m.weeks ? ` ${m.weeks} weeks` : ""}`,
    )
    .concat(campusOf(s) ? campusNames[campusOf(s)] : [])
    .concat(campusOf(s) && away(s) ? "in another city" : [])
    .join(" · ") ||
  s.raw ||
  "No time listed";
const span = (m) => (m.start === m.end ? m.start : m.start + "–" + m.end);
const toggle = (c) => {
  const on = selected(c),
    name = esc(demo ? "example" : planName());
  return `<button class="toggle ${on ? "added" : ""}" data-toggle="${c.i}" aria-label="${on ? "Remove" : "Add"} ${esc(c.title)} ${on ? "from" : "to"} ${name}">${on ? "✓ Added" : "+ Add"}</button>`;
};
const planName = (i = state.active) => state.names[i] || "Plan " + (i + 1);
// A time the student typed in fills any class that ZJU lists without one. When
// ZJU lists times, it becomes one more class to choose, so ZJU's own stay as they are.
const listsTimes = (c) => c.sections.some((s) => s.meetings.length);
const sectionsOf = (c) => {
  const added = state.times[c.code];
  if (!added) return c.sections;
  if (!c.sections.length) return [added];
  if (listsTimes(c)) {
    const from = c.sections[added.from] || c.sections[0];
    return [
      ...c.sections,
      {
        ...from,
        term: added.term,
        meetings: added.meetings,
        // The room may have changed too, so keep only its campus.
        room: from.room?.match(/^(紫金港|玉泉|西溪|华家池|之江)/)?.[0] || "",
        own: true,
      },
    ];
  }
  return c.sections.map((s) =>
    s.meetings.length
      ? s
      : { ...s, term: added.term, meetings: added.meetings },
  );
};
// The class to offer first: one that fits the plan, then the filters in use, then
// the campus the student lives on.
function classFor(c) {
  const open = openClasses(c);
  const home = profile.about.campus;
  const scores = sectionsOf(c).map(
    (s, i) =>
      // A class meant for other students comes last, even when it fits.
      (({ closed: -8, ask: -1.5 })[audience(s.audience)?.level] || 0) +
      (open.includes(i) ? 4 : 0) +
      // A class they can't follow is worse than a clash, which is easy to see.
      (classMatches(s, filters) ? 5 : 0) +
      (littleChinese() && !unmarked([s]) ? 5 : 0) +
      (home && campusOf(s) === home ? 1 : 0) -
      (away(s) ? 8 : 0),
  );
  return Math.max(0, scores.indexOf(Math.max(...scores)));
}
// Classes of this course that do not clash with the rest of the current plan.
const zjuCode = new Map(courses.map((c) => [c.code, c]));
// A newer course list may have moved the classes this student saved.
{
  const news = relink(state, zjuCode);
  state.news = [
    ...(state.news || []).filter((x) => !news.some((n) => n.code === x.code)),
    ...news,
  ];
  if (news.length) {
    state.marks = describe(state, zjuCode);
    localStorage.setItem(key, JSON.stringify(state));
  }
}
// Empty once a course list has classes there.
const noHaining = () =>
  courses.some((c) => c.sections.some((s) => /海宁/.test(s.room || "")))
    ? ""
    : 'This list has no Haining classes. Haining is another city, so ask your exchange coordinator for its course list. <button class="text" data-guide-ask="haining">Haining or Hangzhou?</button>';
// What a student living outside Hangzhou should know about this list.
function outside() {
  if (profile.about.campus === "haining") return noHaining();
  const n = courses.filter((c) =>
    c.sections.some((s) => campusOf(s) === "zhoushan"),
  ).length;
  return profile.about.campus === "zhoushan"
    ? `Only ${n} courses here have classes at Zhoushan. The rest are in other cities. <button class="text" data-campus="zhoushan">See the ${n} at Zhoushan</button>`
    : "";
}
// Does a course have a class on the campus the student lives on?
const atHome = (c) =>
  !!campusNames[profile.about.campus] &&
  sectionsOf(c).some((s) => campusOf(s) === profile.about.campus);
// A class on another campus that no bus we know of reaches in time.
const journeys = new Map();
function stranded(c, s, picks) {
  const from = campusOf(s);
  const near = picks.filter((p) => {
    const campus = campusOf(p.section);
    return (
      campus &&
      campus !== from &&
      p.section.meetings.some((a) => s.meetings.some((b) => a.day === b.day))
    );
  });
  if (!bus || !from || !near.length) return null;
  const others = picks.filter((p) => p.course !== c);
  return trips([...others, { course: c, section: s }]).find((t) => {
    if (t.after !== c && t.before !== c) return false;
    const key = [t.day, t.from, t.to, t.leave, t.start].join();
    if (!journeys.has(key)) journeys.set(key, !busFor(bus, t));
    return journeys.get(key);
  });
}
function openClasses(c, plan = state.picked) {
  const picks = Object.keys(plan)
    .map((code) => zjuCode.get(code))
    .filter((x) => x && x !== c)
    .map((x) => ({ course: x, section: sectionsOf(x)[plan[x.code]] }))
    .filter((x) => x.section);
  const all = sectionsOf(c);
  return fitting(
    all,
    picks.map((x) => x.section),
  ).filter((i) => !stranded(c, all[i], picks));
}
function save() {
  state.marks = describe(state, zjuCode);
  try {
    localStorage.setItem(key, JSON.stringify(state));
    localStorage.setItem("completed", done.join(" "));
    localStorage.setItem("targets", goals.join(" "));
    localStorage.setItem("nusProfile", JSON.stringify(profile));
  } catch {
    saving.works = false;
  }
  render();
}
// Another tab saved. Take its changes in, or this tab's next save would undo them.
// This tab stays on the plan it shows, so two tabs can compare two plans.
window.addEventListener("storage", (e) => {
  if (![key, "completed", "targets", "nusProfile"].includes(e.key)) return;
  const stored = JSON.parse(localStorage.getItem(key) || "null");
  if (!stored) return;
  const here = stored.names.indexOf(planName());
  state = stored;
  if (here >= 0) state.active = here;
  state.picked = state.plans[state.active];
  done = completed(localStorage.getItem("completed") || "");
  goals = completed(localStorage.getItem("targets") || "");
  profile = storedProfile();
  // An undo from before that change would wipe it out.
  $("#toast")?.remove();
  render();
});
// Runs a change that takes something away, then offers to put it back.
function undoable(message, change) {
  const before = JSON.stringify([state, done, goals, profile]);
  change();
  toast(message, () => {
    let was;
    [was, done, goals, profile] = JSON.parse(before);
    was.picked = was.plans[was.active];
    state = was;
    save();
    if ($("#moduleList")) editProfile(openList, openFrame);
  });
}
let toastTimer;
// Say once that adding is not enrolling, wherever the first course is added.
function tellPlanOnly() {
  if (demo || localStorage.getItem("toldPlanOnly")) return;
  localStorage.setItem("toldPlanOnly", "1");
  toast(
    `Added to ${planName()}. This is only a plan. You still enrol on ZJU's own site.`,
  );
}
function toast(message, undo) {
  $("#toast")?.remove();
  const box = document.createElement("div");
  box.id = "toast";
  box.setAttribute("role", "status");
  box.append(message);
  if (undo) {
    const button = document.createElement("button");
    button.textContent = "Undo";
    button.onclick = () => {
      box.remove();
      undo();
    };
    box.append(button);
  }
  // Behind an open window nothing can be pressed, so show it inside.
  (modal.open ? modal : document.body).append(box);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.remove(), undo ? 15000 : 12000);
}
// Every finder filter. The AI chat can call search() with the same names.
const noFilters = {
  department: "",
  type: "",
  day: "",
  time: "",
  term: "",
  credits: "",
  language: "",
  campus: "",
  free: false,
  timed: false,
  fits: false,
  outline: false,
  wanted: false,
};
// A reload in the same tab keeps the search and filters.
const looked = JSON.parse(sessionStorage.getItem("looked") || "{}");
let filters = { ...noFilters, ...looked.filters },
  shown = 40;
// ZJU courses to compare with an NUS module, in the student's own field first.
const leadLists = new Map();
function zjuFor(m) {
  const key = m.code + JSON.stringify(profile.about);
  if (!leadLists.has(key))
    leadLists.set(key, leadsFor(m, courses, closeTo(profile.about)));
  return leadLists.get(key);
}
function search({ text = "", scope = "all", ...f } = {}) {
  const near = f.department === "near" && closeTo(profile.about);
  // Not a department: general education, which has no degree behind it.
  const general = f.department === "general";
  if (near || general) f.department = "";
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const module = byCode.get(text.trim().toUpperCase());
  // Part of a code, such as LSM3, finds every course that may match one of those.
  const part =
    /^[a-z]{2,4}\d{1,3}$/i.test(text.trim()) && text.trim().toUpperCase();
  const found = courses.filter((c) => {
    if (scope === "short" && !state.short.includes(c.code)) return false;
    if (near && !near(c)) return false;
    if (general && c.type !== "通识") return false;
    if (!matches(c, sectionsOf(c), f)) return false;
    if (f.outline && !outline(c)) return false;
    if (words.length) {
      const hay = [
        c.code,
        c.old,
        c.zh,
        c.title,
        c.department,
        departments[c.department],
        ...(state.maps[c.code] || []),
        ...c.sections.flatMap((s) => [
          s.teacher,
          s.room,
          campusNames[campusOf(s)],
        ]),
      ]
        .join(" ")
        .toLowerCase();
      if (
        !words.every((w) => holds(hay, w)) &&
        !(module && (related(c, module) || zjuFor(module).includes(c))) &&
        !(part && candidates(c).some((m) => m.code.startsWith(part)))
      )
        return false;
    }
    if (f.fits && !openClasses(c).length) return false;
    if (f.wanted && !wantedMatch(c)) return false;
    return (
      scope !== "ready" || state.maps[c.code]?.length || suggested(c).length
    );
  });
  // Modules the student asked for come first among possible matches, then titles
  // that contain the search, then courses an exchange student can likely use.
  const inTitle = (c) =>
    words.length > 0 &&
    words.every((w) => holds((c.zh + " " + c.title).toLowerCase(), w));
  // "media" should find Media Studies before Intermediate Accounting.
  const wholeWord = (c) =>
    words.every(
      (w) =>
        c.zh.includes(w) ||
        (" " + c.title.toLowerCase())
          .match(/[^a-z0-9][a-z0-9]+/g)
          ?.some((x) => x.slice(1).startsWith(w)),
    );
  // "tea" should find Tea Culture before Teaching Theories.
  const exactWord = (c) => {
    const said = new Set(c.title.toLowerCase().match(/[a-z0-9]+/g) || []);
    return words.every(
      (w) => c.zh.includes(w) || said.has(w) || said.has(w + "s"),
    );
  };
  const home = profile.about.campus,
    close = near || closeTo(profile.about);
  // Among possible matches, modules from the student's own subjects matter most.
  const own = scope === "ready" ? mine() : new Set();
  const forMe = (c) =>
    candidates(c).some((m) => own.has(m.code.match(/^[A-Z]+/)[0]));
  const rankOf = new Map(
    found.map((c) => [
      c,
      (scope === "ready" && wantedMatch(c) ? 200 : 0) +
        (own.size && forMe(c) ? 4 : 0) +
        (inTitle(c) ? (exactWord(c) ? 130 : wholeWord(c) ? 100 : 50) : 0) +
        // Typing a module's code lists the closest courses in order.
        (module && zjuFor(module).includes(c)
          ? 40 - 4 * zjuFor(module).indexOf(c)
          : 0) +
        usefulness(c, sectionsOf(c), profile.about.chinese === "class") +
        (home && sectionsOf(c).some((s) => campusOf(s) === home) ? 1.5 : 0) +
        // The student's own subject, then general courses anyone can follow.
        (close(c) ? 3 : c.type === "通识" ? 1 : 0) -
        (c.requires ? 2 : 0) -
        (sectionsOf(c).length && sectionsOf(c).every(otherYear) ? 2 : 0),
    ]),
  );
  // Equal courses take turns by department, so one faculty can't fill the page.
  const turns = {};
  const turn = new Map(
    found.map((c) => {
      const key = rankOf.get(c) + (c.department || "");
      return [c, (turns[key] = (turns[key] || 0) + 1)];
    }),
  );
  return found.sort(
    (a, b) => rankOf.get(b) - rankOf.get(a) || turn.get(a) - turn.get(b),
  );
}
const wantedMatch = (c) =>
  goals.length > 0 && candidates(c).some((m) => goals.includes(m.code));
const kind = (value) =>
  value
    .split("/")
    .map((x) => types[x] || x)
    .join(" · ");
// ZJU says 全外文, wholly in a foreign language. Outside language departments that
// is normally English, but ZJU does not say which, so we say so on hover.
const languages = { 全外文: "Mostly in English", 双语: "Bilingual" };
const languageNote = {
  全外文:
    "ZJU marks a class as taught in a foreign language. This is usually English. Check with the department.",
  双语: "ZJU marks a class as taught in Chinese and a foreign language, usually English.",
};
// None of these classes is marked as taught in English or bilingually.
const unmarked = (sections) =>
  !sections.some((s) =>
    Object.keys(languages).some((k) => s.teachingMode?.includes(k)),
  );
// The teaching language of one class in words, or nothing worth saying.
const spoken = (s) =>
  languages[Object.keys(languages).find((k) => s.teachingMode?.includes(k))] ||
  "Probably in Chinese";
const littleChinese = () => ["none", "basic"].includes(profile.about.chinese);
function languageTag(c) {
  const v = Object.keys(languages).find((k) =>
    c.sections.some((s) => s.teachingMode?.includes(k)),
  );
  // ZJU leaves most classes unmarked, which students read as an oversight here.
  if (!v)
    return !demo && c.sections.length
      ? badge(
          "",
          "Probably in Chinese",
          "ZJU marks classes taught in English or bilingually. This one has no mark, so expect Chinese and check with the department.",
        )
      : "";
  const all = c.sections.every((s) => s.teachingMode?.includes(v));
  return badge(
    v === "双语" ? "info" : "good",
    `${all ? "" : "Some classes "}${v === "全外文" && c.department?.includes("外国语") ? "in a foreign language" : all ? languages[v] : languages[v].toLowerCase().replace("english", "English")}`,
    languageNote[v],
  );
}
const choices = {
  department: [
    "Department",
    (v) =>
      v === "general"
        ? "General courses, for any degree"
        : v === "near"
          ? "Close to " +
            (profile.about.degrees?.join(" or ") || profile.about.faculty)
          : departments[v] || v,
  ],
  day: ["Any day", (v) => days[v]],
  time: [
    "Any time",
    (v) =>
      ({
        morning: "Morning (before 12:30)",
        afternoon: "Afternoon (13:25–17:50)",
        evening: "Evening (from 18:50)",
        late: "Nothing before 10:00",
      })[v],
  ],
  credits: [
    "Any credits",
    (v) =>
      ({ "0-2": "Under 2", "2-3": "2 to 2.5", "3-99": "3 or more" })[v] +
      " ZJU credits",
  ],
  term: ["Any term", (v) => (v.length > 1 ? "All of " : "Only ") + termName(v)],
  campus: ["Any campus", (v) => campusNames[v] + " campus"],
  type: ["Any course type", kind],
  language: [
    "Any language",
    (v) => (v === "either" ? "English or bilingual" : languages[v]),
  ],
};
const switches = {
  fits: "Fits my timetable",
  free: "No ZJU prerequisites",
  timed: "Has class times",
  outline: "Has a course outline",
  wanted: "Matches a module I want",
};
// One press each, beside the search box. The rest are behind the Filters button.
const quick = {
  fits: [true, () => switches.fits],
  language: ["either", () => choices.language[1]("either")],
  department: ["near", () => "Near my degree"],
};
function buildFilters() {
  const distinct = (values) => [...new Set(values.filter(Boolean))];
  const options = {
    department: distinct(courses.map((c) => c.department)).sort((a, b) =>
      choices.department[1](a).localeCompare(choices.department[1](b)),
    ),
    day: ["0", "1", "2", "3", "4", "5", "6"],
    time: ["morning", "afternoon", "evening", "late"],
    credits: ["0-2", "2-3", "3-99"],
    term: distinct(courses.flatMap((c) => c.sections.map((s) => s.term))),
    type: distinct(
      courses.flatMap((c) => [c.type, c.group && c.type + "/" + c.group]),
    ).sort(),
    campus: Object.keys(campusNames).filter((v) =>
      courses.some((c) => c.sections.some((s) => campusOf(s) === v)),
    ),
    language: Object.keys(languages).filter((v) =>
      courses.some((c) => c.sections.some((s) => s.teachingMode?.includes(v))),
    ),
  };
  const near = nearDepartments(profile.about);
  if (options.department.some((d) => near.has(d)))
    options.department.unshift("near");
  else if (filters.department === "near") filters.department = "";
  if (courses.some((c) => c.type === "通识"))
    options.department.splice(
      options.department[0] === "near" ? 1 : 0,
      0,
      "general",
    );
  if (options.language.length > 1) options.language.push("either");
  const labels = {
    language: "Teaching language",
    campus: "Campus",
    day: "Day",
    time: "Time",
    credits: "Credits",
    term: "Term",
    type: "Course type",
  };
  const select = (name) => {
    const [any, label] = choices[name];
    // One option filters nothing.
    if (options[name].length < (name === "language" ? 1 : 2)) return "";
    return `<label>${labels[name]}<select data-filter="${name}"><option value="">${any}</option>${options[
      name
    ]
      .map((v) => `<option value="${esc(v)}">${esc(label(v))}</option>`)
      .join("")}</select></label>`;
  };
  html(
    "#quickFilters",
    `<button id="moreBtn" aria-expanded="${!$("#filterBox").hidden}" aria-controls="filterBox"></button>${Object.entries(
      quick,
    )
      .filter(([k, [v]]) => k === "fits" || options[k].includes(v))
      .map(
        ([k, [, label]]) =>
          `<button data-quick="${k}" aria-pressed="false">${esc(label())}</button>`,
      )
      .join("")}`,
  );
  html(
    "#filterBox",
    `<div class="line"><h3>Filters</h3><button class="text" data-clear="all">Clear filters</button></div>
    ${options.department.length > 1 ? '<label>Department<input id="deptSearch" type="search" placeholder="Type to find a department" autocomplete="off"></label><div id="deptList" role="group" aria-label="Departments"></div>' : ""}
    <div class="filterGrid">${["language", "campus", "day", "time", "credits", "term", "type"].map(select).join("")}</div>
    <div class="chips">${["free", "timed", "outline", "wanted"].map((k) => `<button data-switch="${k}" aria-pressed="false">${switches[k]}</button>`).join("")}</div>
    <div class="filterEnd"><button id="showResults" class="primary"></button></div>`,
  );
  $("#moreBtn").onclick = () => openFilters($("#filterBox").hidden);
  $("#showResults").onclick = () => openFilters(false);
  drawDepartments = () => {
    if (!$("#deptList")) return;
    const typed = $("#deptSearch").value.trim().toLowerCase();
    const base = search({
      text: $("#search").value,
      scope,
      ...filters,
      department: "",
    });
    const near = closeTo(profile.about);
    const label = choices.department[1];
    html(
      "#deptList",
      ["", ...options.department]
        .filter(
          (v) =>
            !typed ||
            (v && holds((label(v) + " " + v).toLowerCase(), typed)) ||
            (v && label(v).toLowerCase().includes(typed)),
        )
        .map((v) => {
          const n = !v
            ? base.length
            : base.filter((c) =>
                v === "general"
                  ? c.type === "通识"
                  : v === "near"
                    ? near(c)
                    : c.department === v,
              ).length;
          // Dozens of empty departments only get in the way.
          if (!n && v && filters.department !== v) return "";
          return `<button data-dept="${esc(v)}" aria-pressed="${filters.department === v}"><span>${esc(v ? label(v) : "All departments")}</span><small>${n.toLocaleString("en")}</small></button>`;
        })
        .join("") || "<p>No department has that name.</p>",
    );
  };
  if ($("#deptSearch")) $("#deptSearch").oninput = drawDepartments;
  document.querySelectorAll("[data-filter]").forEach(
    (el) =>
      (el.onchange = () => {
        filters[el.dataset.filter] = el.value;
        restart();
      }),
  );
  // Say how many courses each choice leaves, worked out when a list is opened.
  document.querySelectorAll("[data-filter]").forEach((el) => {
    const name = el.dataset.filter,
      [any, label] = choices[name];
    const count = () => {
      const base = search({
        text: $("#search").value,
        scope,
        ...filters,
        [name]: "",
      });
      el.replaceChildren(
        new Option(any, ""),
        ...options[name].map((v) => {
          const n = base.filter((c) =>
            matches(c, sectionsOf(c), {
              ...filters,
              department: "",
              [name]: v,
            }),
          ).length;
          const option = new Option(`${label(v)} (${n})`, v);
          option.disabled = !n && filters[name] !== v;
          return option;
        }),
      );
      el.value = filters[name];
    };
    el.addEventListener("pointerdown", count);
    el.addEventListener("focus", count);
  });
}
// Phones show one view at a time and give the filters the whole screen.
const small = matchMedia("(max-width: 1000px)");
let drawDepartments = () => {};
function openFilters(open) {
  $("#filterBox").hidden = !open;
  $("#moreBtn").setAttribute("aria-expanded", open);
  document.body.classList.toggle("filtering", open);
  for (const el of document.querySelectorAll("header, #views, main section"))
    el.inert = open && small.matches;
  if (open) {
    if ($("#deptSearch")) $("#deptSearch").value = "";
    drawDepartments();
    $("#filterBox").scrollTop = 0;
    $("#filterBox h3").tabIndex = -1;
    $("#filterBox h3").focus({ preventScroll: true });
  } else $("#moreBtn").focus({ preventScroll: true });
}
// Each view keeps its own place. Pressing the open view again goes to its top.
const places = {};
function showView(name) {
  const was = document.body.dataset.view || "courses";
  places[was] = scrollY;
  document.body.dataset.view = name;
  if (small.matches) scrollTo(0, name === was ? 0 : places[name] || 0);
  document
    .querySelectorAll("#views button")
    .forEach((x) => x.setAttribute("aria-pressed", x.dataset.view === name));
}
function restart() {
  shown = 40;
  list();
  $("#results").scrollTop = 0;
  // On a phone the whole page scrolls, so a new search starts at its first result.
  const top = $("aside").offsetTop;
  if (small.matches && scrollY > top) scrollTo(0, top);
}
// Say why nothing was found and offer the one press that fixes it.
// The filters behind a sentence, kept for the button that applies them.
let meant;
function fromSentence(text) {
  meant = null;
  const said = understand(text, vocabulary(courses.map((c) => c.title)));
  if (!said) return "";
  const { filters: found, avoid, words } = said;
  // All the words together first, then the word that finds the most.
  const tries = [words, ...words.map((w) => [w])]
    .map((list) => list.join(" "))
    .map((t) => ({ text: t, n: search({ text: t, ...found }).length }));
  const best = tries[0].n
    ? tries[0]
    : tries.slice(1).sort((a, b) => b.n - a.n)[0];
  const useful = best?.n && (best.text || Object.keys(found).length);
  meant = useful && { text: best.text, filters: found };
  const label = useful && [
    ...(best.text ? [`“${best.text}”`] : []),
    ...Object.entries(found).map(([k, v]) => choices[k][1](v)),
  ];
  const days_ = avoid.map((d) => days[d]).join(" and ");
  return (
    (useful
      ? `<button data-meant>Show ${best.n.toLocaleString("en")} for ${esc(label.join(" · "))}</button>`
      : "") +
    (days_
      ? `<p>To keep ${days_} free, pick courses you like, then press <b>Build plans for me</b>.</p>`
      : "")
  );
}
// The spelling the last empty search most likely meant.
let guess = "";
// The filters without the departments that setup turned on.
const beyondNear = () => ({
  ...filters,
  department: filters.department === "near" ? "" : filters.department,
});
function nothing(text, filtered) {
  guess = "";
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  // The search may be fine and only the tab too narrow, or the other way round.
  const elsewhere = scope !== "all" && search({ text, ...filters }).length;
  if (scope === "short" && text && state.short.length)
    return `<div class="empty"><p>No saved course matches “${esc(text.trim())}”.</p><button data-wipe>Clear the search</button></div>`;
  if (scope === "ready" && text && elsewhere)
    return `<div class="empty"><p>No “${esc(text.trim())}” course matches an NUS module you can take now.</p><button data-scope="all">See ${elsewhere.toLocaleString("en")} in All courses</button></div>`;
  let sentence = fromSentence(text);
  // Nothing in it names a course, so offer some that suit anyone.
  if (words.length > 3 && !meant && search({ department: "general" }).length)
    sentence =
      "<button data-general>Show general courses, for any degree</button>" +
      sentence;
  if (sentence)
    return `<div class="empty"><p>Search looks for words in course names, not whole sentences.</p>${sentence}</div>`;
  const fixed = correct(words, vocabulary(courses.map((c) => c.title)));
  // Only offer a spelling that finds something.
  const better =
    fixed && search({ text: fixed.join(" "), scope, ...beyondNear() }).length
      ? fixed
      : null;
  guess = better ? better.join(" ") : "";
  const wider = text && filtered && search({ text }).length;
  // Often one filter is in the way, so offer to drop just that one.
  const single = Object.keys(noFilters)
    .filter((k) => filters[k])
    .map((k) => ({
      k,
      n: search({ text, scope, ...filters, [k]: noFilters[k] }).length,
    }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n)
    .slice(0, 3);
  return `<div class="empty"><p>No courses match${text ? ` “${esc(text.trim())}”` : ""}${filtered ? " with these filters" : ""}.</p>${
    better
      ? `<button data-try="${esc(better.join(" "))}">Search for “${esc(better.join(" "))}”</button>`
      : single.length
        ? single
            .map(
              ({ k, n }) =>
                `<button data-clear="${k}">Remove “${esc(switches[k] || choices[k][1](filters[k]))}” to see ${n.toLocaleString("en")}</button>`,
            )
            .join(" ")
        : wider || (filtered && !text)
          ? `<button data-clear="all">Clear filters${wider ? ` to see ${wider}` : ""}</button>`
          : "<p>Try a shorter word, or an NUS module code.</p>"
  }${
    scope === "ready" && !text
      ? `<p>A course with no NUS match may still <button class="text" data-guide-ask="mapping-elective">count as an elective</button>. <button class="text" data-guide-ask="${mappingAnswer(profile.about)}">See the rules for you</button></p>`
      : ""
  }</div>`;
}
function list() {
  const text = $("#search").value;
  sessionStorage.setItem("looked", JSON.stringify({ filters, text }));
  document
    .querySelectorAll("[data-scope]")
    .forEach((b) => b.setAttribute("aria-pressed", scope === b.dataset.scope));
  $('[data-scope="short"]').textContent = state.short.length
    ? "Saved (" + state.short.length + ")"
    : "Saved";
  document
    .querySelectorAll("[data-switch]")
    .forEach((b) => b.setAttribute("aria-pressed", filters[b.dataset.switch]));
  document.querySelectorAll("[data-quick]").forEach((b) => {
    const k = b.dataset.quick;
    b.setAttribute("aria-pressed", filters[k] === quick[k][0]);
  });
  document.querySelectorAll("[data-filter]").forEach((el) => {
    const { filter } = el.dataset;
    el.value = filters[filter];
    // A closed list shows its choice without a count that may be out of date.
    if (el.value && el.selectedOptions[0])
      el.selectedOptions[0].textContent = choices[filter][1](el.value);
    el.classList.toggle("on", !!el.value);
  });
  let items = search({ text, scope, ...filters });
  const active = Object.keys(noFilters).filter((k) => filters[k]);
  // Setup turns on the departments close to a degree. A search that finds nothing
  // there looks in all of them, since the student may not know it is on.
  const everywhere =
    text.trim() && !items.length && filters.department === "near"
      ? search({ text, scope, ...beyondNear() })
      : [];
  if (everywhere.length) items = everywhere;
  const empty = items.length ? "" : nothing(text, active.length);
  // A misspelled search shows what it most likely meant, and says so.
  const meantText = items.length ? "" : guess;
  if (meantText) {
    items = search({ text: meantText, scope, ...filters });
    if (!items.length)
      items = search({ text: meantText, scope, ...beyondNear() });
  }
  // The one-press filters show on their own buttons, so chips are for the rest.
  const chips = active.filter((k) => filters[k] !== quick[k]?.[0]);
  $("#moreBtn").textContent =
    "Filters" + (chips.length ? ` (${chips.length})` : "");
  $("#showResults").textContent = items.length
    ? `Show ${items.length.toLocaleString("en")} ${items.length === 1 ? "course" : "courses"}`
    : "No courses match";
  if (!$("#filterBox").hidden) drawDepartments();
  // Say what a time filter leaves out, since many classes have no listed time.
  const untimed = ["day", "time", "timed", "fits", "term"].some(
    (k) => filters[k],
  )
    ? search({
        text,
        scope,
        ...filters,
        day: "",
        time: "",
        term: "",
        timed: false,
        fits: false,
      }).filter((c) => !sectionsOf(c).some((s) => s.meetings.length)).length
    : 0;
  const unchecked = courses.filter(
    (c) =>
      Object.hasOwn(state.picked, c.code) &&
      !sectionsOf(c)[state.picked[c.code]]?.meetings.length,
  ).length;
  html(
    "#hint",
    (scope === "ready"
      ? done.length
        ? "ZJU courses with a title like an NUS module you can take. NUS makes the final decision."
        : 'These match by title only. <button class="text" data-profile="done">Add your NUS modules</button> to check prerequisites.'
      : scope === "short" && !state.short.length
        ? "Press ☆ on a course to save it for later. Saving does not add it to a plan."
        : "") +
      (filters.wanted && !goals.length
        ? ' <button class="text" data-profile="goals">Add the modules you want to map</button> first.'
        : "") +
      (byCode.has(text.trim().toUpperCase()) && items.length
        ? ` Courses closest to ${esc(byCode.get(text.trim().toUpperCase()).title)}. Compare the outlines before you choose one.`
        : "") +
      (untimed
        ? ` ${untimed.toLocaleString("en")} ${untimed > 1 ? "courses have" : "course has"} no listed time and ${untimed > 1 ? "are" : "is"} hidden.`
        : "") +
      (filters.fits && unchecked
        ? ` ${unchecked} in your plan ${unchecked > 1 ? "have" : "has"} no time, so we can't check for clashes with ${unchecked > 1 ? "them" : "it"}.`
        : "") +
      (filters.language
        ? " ZJU often leaves the language blank. Ask the department to be sure."
        : ""),
  );
  html(
    "#active",
    chips
      .map((k) => {
        const name = esc(switches[k] || choices[k][1](filters[k]));
        return `<button data-clear="${k}" aria-label="Remove filter ${name}">${name} ×</button>`;
      })
      .join(""),
  );
  $("#clearFilters").hidden = active.length < 2;
  // The built-in list is tiny. Say so before a student looks for a department.
  const missing =
    filters.campus === "zhoushan"
      ? ""
      : /hai\s?ning|海宁/i.test(text)
        ? noHaining()
        : outside();
  $("#partial").hidden = data !== pilot && !missing;
  html(
    "#partial",
    missing ||
      `This is a small sample of ${courses.length} ZJU courses, so most departments are missing.`,
  );
  $("#count").textContent =
    items.length.toLocaleString("en") +
    (items.length === 1 ? " course" : " courses");
  // Filters set long ago can hide the course a student is searching for.
  const filteredOut =
    text.trim() &&
    !meantText &&
    !everywhere.length &&
    active.length &&
    items.length &&
    items.length <= shown
      ? search({ text, scope }).length - items.length
      : 0;
  html(
    "#results",
    (meantText
      ? `<p class="hiddenMatches respelled">Nothing says “${esc(text.trim())}”. These match <b>${esc(meantText)}</b>.</p>`
      : everywhere.length
        ? `<p class="hiddenMatches respelled">Nothing ${esc(choices.department[1]("near").replace("Close", "close"))} matches “${esc(text.trim())}”. These are from all departments.</p>`
        : "") +
      items.slice(0, shown).map(card).join("") +
      (filteredOut > 0
        ? `<p class="hiddenMatches">Your filters hide ${filteredOut.toLocaleString("en")} more for “${esc(text.trim())}”. <button class="text" data-clear="all">Show them</button></p>`
        : "") +
      (items.length > shown
        ? `<button id="more">Show more (${(items.length - shown).toLocaleString("en")} left)</button>`
        : "") || empty,
  );
  if (!courses.length)
    html(
      "#results",
      `<div class="empty"><h3>No ZJU courses for ${esc(semester(opened.id).name)} yet</h3><p>Nobody has added them. One student with a ZJU login can collect them for everyone. The steps are in ${repo ? `<a href="https://github.com/${esc(repo)}/blob/main/docs/semesters.md" target="_blank" rel="noopener">the semester guide</a>` : "<b>docs/semesters.md</b>, which comes with the app"}.</p><p>Until then you can add your NUS modules, or choose another semester at the top.</p></div>`,
    );
  if ($("#more"))
    $("#more").onclick = () => {
      shown += 40;
      list();
    };
}
function render() {
  list();
  html(
    "#plan",
    state.plans
      .map(
        (plan, i) =>
          `<button data-plan="${i}" aria-pressed="${i === state.active}" ${demo ? "disabled" : ""}>${esc(planName(i))} <small>(${Object.keys(plan).length})</small></button>`,
      )
      .join(""),
  );
  // With many plans the row slides, so keep the open one in sight.
  const tab = $('#plan [aria-pressed="true"]');
  $("#plan").scrollLeft = tab.offsetLeft - $("#plan").offsetLeft - 12;
  $("#build").disabled = demo || !courses.length;
  for (const id of ["#copy", "#share", "#newPlan", "#editPlan"])
    $(id).disabled = demo;
  $("#dropPlan").disabled = demo || state.plans.length < 2;
  $("#dropPlan").title = state.plans.length < 2 ? "This is your only plan" : "";
  $("#dropPlan span").textContent = "Delete " + planName();
  $("#historyBtn").textContent =
    "My NUS modules" + (done.length ? " (" + done.length + ")" : "");
  const all = courses.filter(selected),
    active = all.filter((c) => section(c).term.includes(term)),
    unknown = all.filter((c) => !section(c).meetings.length);
  $("#year").textContent = semesterDates
    ? `${semesterDates} · ${termName(data.semester)}`
    : data.year + "   /   " + termName(data.semester);
  // Once a plan differs between the halves, say how many classes each one has.
  const inTerm = (t) => all.filter((c) => section(c).term.includes(t)).length;
  const halves = [...data.semester].map(inTerm);
  const count = (t) =>
    new Set(halves).size > 1 ? ` <small>${inTerm(t)}</small>` : "";
  html(
    "#terms",
    [...data.semester]
      .map(
        (t) =>
          `<button data-term="${t}" aria-pressed="${term === t}">${terms[t]}${count(t)}</button>`,
      )
      .join(""),
  );
  $('#views [data-view="week"]').textContent = "My plan (" + all.length + ")";
  // The example helps before the first course. After that it is only in the way.
  $("#sample").hidden = !courses.length || (!demo && all.length > 0);
  $("#sample").textContent = demo ? "Back to my plan" : "See an example";
  $("#stats").textContent =
    all.length +
    (all.length === 1 ? " course   ·   " : " courses   ·   ") +
    all.reduce((n, c) => n + c.credit, 0) +
    " ZJU credits" +
    (unknown.length ? "   ·   " + unknown.length + " without a time" : "");
  renderOverview(all);
  for (const c of hues.keys())
    if (!all.includes(c) && !state.plans.some((p) => Object.hasOwn(p, c.code)))
      hues.delete(c);
  $("main section").classList.toggle("noPicks", !all.length);
  // Serious ones always show. The rest fold away once there are several.
  const minor = [];
  let warnings = saving.works
    ? []
    : [
        "This browser isn't saving your work. Keep this tab open, and press Edit plan, then Share, to keep a copy of your plan.",
      ];
  if (demo)
    warnings.push(
      "This is an example with made-up times. Your own plan is unchanged.",
    );
  // Both halves are checked, so a clash in the hidden one is not missed.
  const during = (c, t) => ({
    term: section(c).term.includes(t) ? t : "",
    meetings: section(c).meetings.filter((m) =>
      termOf(m, section(c)).includes(t),
    ),
  });
  for (const [i, c] of all.entries())
    for (const b of all.slice(i + 1)) {
      const when = [...data.semester].filter((t) =>
        clash(during(c, t), during(b, t)),
      );
      if (when.length)
        warnings.push(
          `${c.title} and ${b.title} clash in ${when.map((t) => terms[t]).join(" and ")}.`,
        );
    }
  if (!demo && unknown.length)
    warnings.push(
      `ZJU lists no time for ${unknown.map((c) => c.title).join(", ")}. We can't check ${unknown.length > 1 ? "them" : "it"} for clashes.`,
    );
  if (!demo)
    for (const c of all) {
      const note = audience(section(c).audience);
      if (note?.level === "closed")
        warnings.push(
          `ZJU may not let you take ${c.title}. The class is marked “${note.text}”.`,
        );
      else if (note && otherYear(section(c)))
        minor.push(
          `${c.title} is marked “${note.text}”, and you're in ${profile.about.year}. Ask the department before you count on it.`,
        );
    }
  const far = all.filter((c) => away(section(c)));
  if (!demo && far.length)
    warnings.push(
      `In another city: ${far.map((c) => `${c.title} (${cityOf(campusOf(section(c)))})`).join(", ")}. ${campusNames[profile.about.campus] ? `You said you will live in ${cityOf(profile.about.campus)}.` : "Most ZJU campuses are in Hangzhou."}`,
    );
  const chinese = all.filter((c) => unmarked([section(c)]));
  if (!demo && littleChinese() && chinese.length)
    minor.push(
      // Every row below carries its own label, so a long list is only counted.
      `${chinese.length > 2 ? `${chinese.length === all.length ? "All" : ""} ${chinese.length} of your courses are probably taught in Chinese`.trim() : `Probably taught in Chinese: ${chinese.map((c) => c.title).join(", ")}`}. Ask the department before you count on ${chinese.length > 1 ? "them" : "it"}.`,
    );
  const picks = all.map((c) => ({ course: c, section: section(c) }));
  const seen = new Set();
  const travel = [...data.semester]
    .flatMap((t) => trips(picks, t).map((x) => tripText(bus, x)))
    .filter((t) => !seen.has(t.text) && seen.add(t.text));
  html(
    "#alerts",
    warnings
      .map(
        (w) =>
          `<p class="${/ clash in |may not let you/.test(w) ? "bad" : ""}">⚠ ${esc(w)}</p>`,
      )
      .join("") +
      (minor.length > 1
        ? `<details><summary>${minor.length} more things to check</summary>${minor.map((w) => `<p>${esc(w)}</p>`).join("")}</details>`
        : minor.map((w) => `<p>${esc(w)}</p>`).join("")) +
      travel
        .map(
          (t) =>
            `<p class="${t.ok ? "trip" : ""}">🚌 ${esc(t.text)}${t.trip ? ` <button class="text" data-guide-trip="${esc(JSON.stringify(t.trip))}">See buses</button>` : ""}</p>`,
        )
        .join(""),
  );
  // Odd and even weeks of one class share a block when they overlap.
  const blocks = [];
  for (const c of active)
    for (const m of section(c).meetings) {
      if (!termOf(m, section(c)).includes(term)) continue;
      const same = blocks.find(
        (x) =>
          x.c === c && x.day === m.day && x.start <= m.end && m.start <= x.end,
      );
      if (same) {
        same.times.push(m);
        same.start = Math.min(same.start, m.start);
        same.end = Math.max(same.end, m.end);
      } else
        blocks.push({ day: m.day, start: m.start, end: m.end, times: [m], c });
    }
  const width = blocks.some((m) => m.day > 4) ? 7 : 5;
  // Row 1 holds the day names. Period n is on row 2n, breaks are in between.
  let grid =
    '<small class="at">Period</small>' +
    days
      .slice(0, width)
      .map((d) => "<strong>" + d + "</strong>")
      .join("");
  for (const row of dayRows)
    grid += row.period
      ? `<small class="at"><b>${row.period}</b>${row.time}</small>` +
        "<i></i>".repeat(width)
      : `<div class="gap ${row.name.toLowerCase()}">${row.name && `<b>${row.name}</b> ${row.time}`}</div>`;
  let events = "";
  blocks.forEach((m) => {
    const group = blocks.filter((x) => x.day === m.day),
      lanes = [];
    for (let x of group.sort((a, b) => a.start - b.start)) {
      let lane = lanes.findIndex((end) => end < x.start);
      x.lane = lane < 0 ? lanes.length : lane;
      lanes[x.lane] = x.end;
    }
    const { c } = m;
    const long = m.end - m.start + 1;
    const room = [...new Set((section(c).room || "").split(/[;；]\s*/))].join(
      "; ",
    );
    const clashing = all.some(
      (x) => x !== c && clash({ term, meetings: m.times }, during(x, term)),
    );
    // One shape per class, with a line across it at every break.
    const cells =
      Array.from(
        { length: long - 1 },
        (_, n) => `<i style="grid-row:${2 * n + 2}"></i>`,
      ).join("") +
      `<span style="--lines:${long + (long > 2)}"><b>${clashing ? "⚠ " : ""}${esc(softHyphens(c.title))}</b>${m.times
        .map(
          (t) =>
            `<small class="wide">${clock(t)}${t.weeks ? ` ${t.weeks} weeks` : ""}</small>${t.weeks ? `<small class="narrow">${t.weeks} weeks</small>` : ""}`,
        )
        .join("")}${long < 2 || (long < 3 && m.times.some((t) => t.weeks)) ? "" : `<small class="wide room">${esc(room)}</small>`}</span>`;
    events += `<button data-open="${c.i}" title="${esc([c.code, c.title, clock(m), room].filter(Boolean).join(" · "))}" class="block c${hue(c)} ${clashing ? "clashing" : ""} ${lanes.length > 1 ? "slim" : ""}" style="grid-column:${m.day + 2};grid-row:${2 * m.start}/span ${2 * long - 1};width:calc(${100 / lanes.length}% - 6px);margin-left:calc(${(m.lane * 100) / lanes.length}% + 3px)">${cells}</button>`;
  });
  $("#grid").style.setProperty("--n", width);
  html(
    "#grid",
    "<div class=base>" +
      grid +
      "</div>" +
      events +
      (!blocks.length
        ? '<div class="blank"><strong>' +
          (all.length ? "Nothing to show this term" : "Your week goes here") +
          "</strong><p>" +
          (unknown.length
            ? "ZJU lists no time for your selected courses. Press Add a time above."
            : all.length
              ? "Your classes are in the other term."
              : "Courses you add appear at their class times.") +
          "</p></div>"
        : ""),
  );
  const changed = {
    gone: "is no longer in ZJU's list, so it left your plan",
    time: "has a new time",
    class: "lost the class you picked, so we put in another",
  };
  html(
    "#news",
    !demo && state.news.length
      ? `<b>ZJU changed some of your courses</b><ul>${state.news
          .map(
            (x) =>
              `<li>${zjuCode.has(x.code) ? `<button class="text" data-times="${zjuCode.get(x.code).i}">${esc(x.title)}</button>` : esc(x.title)} ${changed[x.kind]}.</li>`,
          )
          .join("")}</ul><button data-news>OK</button>`
      : "",
  );
  html(
    "#draft",
    all
      .map((c) => {
        const s = section(c),
          code = state.maps[c.code]?.[0],
          m = bestMatch(c).m,
          held = state.locked.includes(c.code);
        return `<div class="pick c${hue(c)}"><button class="remove" data-toggle="${c.i}" aria-label="Remove ${esc(c.title)} from ${esc(planName())}">Remove</button><button class="link" data-open="${c.i}">${esc(c.title)}</button>
        <small title="${esc(when(s))}">${s.meetings.length ? `${esc(shortWhen(s))} · ${esc(termName(s.term))}` : `No time listed, can't check clashes · <button class="text" data-times="${c.i}">Add a time</button>`} · ${esc(c.code)}</small>
        ${
          demo
            ? ""
            : `<div class="pickRow">${c.sections.length ? badge("", spoken(s)) : ""}${audienceTag(s)}<button class="lock" data-hold="${esc(c.code)}" aria-pressed="${held}" title="Keep this course in every plan we build">${held ? "🔒 Must have" : "Must have?"}</button><button data-assoc="${c.i}">${code ? `For ${esc(code)}, not approved yet` : m ? "Possible match " + esc(m.code) : "Find an NUS match"}</button>${backupLine(c, all)}</div>`
        }</div>`;
      })
      .join(""),
  );
  html(
    "#steps",
    all.length
      ? ""
      : localStorage.getItem("hideSteps")
        ? `<p class="steps short">No courses yet. Press <b>+ Add</b> on one you like. ${setup.waiting() ? '<button data-setup="1" class="text">Finish setting up</button> ' : ""}<button class="text" data-steps="show">How this works</button></p>`
        : `<div class="steps"><button class="remove" data-steps="hide" aria-label="Hide these steps">×</button>${setup.waiting() ? '<p><button data-setup="1" class="primary">Finish setting up</button></p>' : ""}<ol><li class="${done.length ? "ticked" : ""}"><button data-profile="done">Add your NUS modules</button></li><li><button data-view="courses">Find courses</button> and press <b>+ Add</b></li><li>Check clashes and NUS units here</li></ol></div>`,
  );
  // A refresh keeps each course's colour, so the week still looks familiar.
  if (!demo)
    try {
      localStorage.setItem(
        "colours",
        JSON.stringify(
          Object.fromEntries([...hues].map(([c, n]) => [c.code, n])),
        ),
      );
    } catch {
      // Colours can start over when storage is full.
    }
  $("#source").textContent = !courses.length
    ? ""
    : "ZJU • " +
      data.date +
      " • " +
      courses.length +
      " courses • " +
      courses.filter((c) => c.sections.length).length +
      " with section data. English titles are working translations. Clock times come from ZJU's 2026–27 school calendar. Check times, enrolment and exams in ZJU." +
      (nus.year && nus.year !== data.year
        ? " NUS modules are from " + nus.year + ", a different year."
        : "");
}
const setup = onboarding({
  dates: semesterDates || termName(data.semester),
  semester: opened.id,
  semesters: [...new Set([opened.id, ...semesters])].sort().map((id) => ({
    id,
    dates: monthsOf(semester(id)),
    name: semester(id).name,
  })),
  empty: !courses.length,
  $,
  show,
  esc,
  about: () => profile.about,
  save: () => {
    save();
    buildFilters();
    list();
  },
  close: () => modal.close(),
  modules: editProfile,
  count: (id) => lists[id].get().length,
  courses: () => {
    const found = nearDepartments(profile.about).size
      ? search({ department: "near" })
      : [];
    const timed = found.filter((c) =>
      sectionsOf(c).some((s) => s.meetings.length),
    );
    // Courses for a wanted module first. sort() keeps the rest in order.
    const best = timed.sort((a, b) => !!wantedMatch(b) - !!wantedMatch(a));
    return {
      near: found.length,
      // The guide opens after setup, so its button is left out here.
      warning: outside().replace(/ <button.*/, ""),
      english: littleChinese()
        ? found.filter((c) => !unmarked(sectionsOf(c))).length
        : null,
      best: best.slice(0, 3).map((c) => ({
        title: c.title,
        note: [
          when(sectionsOf(c).find((s) => s.meetings.length)),
          suggested(c).length ? "Possible match " + suggested(c)[0].code : "",
        ]
          .filter(Boolean)
          .join(" · "),
      })),
    };
  },
  showNear: () => {
    filters = { ...noFilters, department: "near" };
    scope = "all";
    restart();
  },
});
// Read-only view for the chat panel. Private notes stay out.
export const planner = () => ({
  data,
  courses,
  nus,
  byCode,
  done,
  goals,
  plans: state.plans,
  names: state.names,
  active: state.active,
  short: state.short,
  maps: state.maps,
  profile,
  // The answers to the first-time questions.
  about: profile.about,
  outline,
  possible,
  search,
  openClasses,
  sectionOf: (c, i) =>
    sectionsOf(c)[i] || { term: data.semester, meetings: [] },
  when,
});
// Changes suggested by the chat, applied only after the student presses a button.
export function applyChange({
  plan,
  name,
  add = {},
  remove = [],
  shortlist = [],
  completed: taken = [],
  targets = [],
  mapping,
}) {
  const join = (a, b) => [...new Set([...a, ...b])];
  demo = false;
  done = join(done, taken);
  profile.current = profile.current.filter((x) => !taken.includes(x));
  goals = join(goals, targets);
  state.short = join(state.short, shortlist);
  if (mapping) {
    state.maps[mapping.zju] = [mapping.nus];
    delete state.legacy[mapping.zju];
  }
  Object.assign(state.picked, add);
  for (const code of remove) delete state.picked[code];
  // Turn to the season that shows what was just added.
  const [first] = Object.keys(plan || add);
  if (first) {
    const { term: seasons } = section(
      courses.find((c) => c.code === first),
      (plan || add)[first],
    );
    if (!seasons.includes(term)) term = seasons[0];
  }
  if (plan) addPlan(plan, name);
  else save();
}
const modal = $("dialog");
// English first, then ZJU's full text unchanged with our English beside its headings.
function outlineHtml(text) {
  const english = englishPart(text);
  const lines = text.split("\n").map((line) => {
    const label = headings[line.trim()] || departments[line.trim()];
    return label
      ? `${esc(line)} <span class="gloss">${esc(label)}</span>`
      : esc(line);
  });
  return (
    (english
      ? `<div class="english"><b>English description from ZJU</b>\n${esc(english)}</div><b>Full course outline</b>\n`
      : "") + lines.join("\n")
  );
}
let openedAt = 0;
let opener;
function openWindow() {
  if (modal.open) return;
  openedAt = Date.now();
  opener = document.activeElement;
  modal.showModal();
  if ($("#toast")) modal.append($("#toast"));
}
modal.addEventListener("close", () => {
  if (modal.open) return;
  if ($("#toast")) document.body.append($("#toast"));
  setup.closed();
  render();
  // The button that opened the window may have been redrawn or switched off.
  const now = document.activeElement;
  if (now !== document.body && !modal.contains(now) && !now.disabled) return;
  const usable = controls(document.body).filter(
    (x) => !modal.contains(x) && !x.disabled,
  );
  const next = (opener && twin(opener, usable)) || $('[data-scope="all"]');
  next.focus({ preventScroll: true });
});
// The second half of a double-click must not undo the first.
document.addEventListener(
  "click",
  (e) => {
    const once =
      "[data-answer],[data-go],[data-degree],[data-toggle],[data-swap],[data-star],[data-hold],[data-lock],[data-idea],[data-instead],[data-drop],[data-pickmod],[data-must],#newPlan,#copy,#deletePlan,#toast button";
    // Nor press whatever the window it opened has put under the cursor.
    const justOpened =
      e.target.closest("dialog") && Date.now() - openedAt < 500;
    if (e.detail > 1 && (justOpened || e.target.closest(once))) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);
function show(content) {
  html("article", content);
  openWindow();
  modal.scrollTop = 0;
}
// Opens the browser's print window, where the student saves a PDF.
function print(title, content) {
  const name = document.title;
  document.title = title;
  html("#printout", content);
  modal.close();
  window.addEventListener(
    "afterprint",
    () => {
      document.title = name;
      $("#printout").replaceChildren();
      openWindow();
    },
    { once: true },
  );
  window.print();
}
const isElective = (c) =>
  !state.maps[c.code]?.length && state.electives.includes(c.code);
const mappingPack = (all) =>
  openPack({
    elective(c) {
      state.electives = isElective(c)
        ? state.electives.filter((code) => code !== c.code)
        : [...new Set([...state.electives, c.code])];
      save();
      mappingPack(all);
    },
    use(c, code) {
      state.maps[c.code] = [code];
      delete state.legacy[c.code];
      save();
      mappingPack(all);
    },
    rules: mappingAnswer(profile.about),
    show,
    hue,
    esc,
    outline,
    outlineHtml,
    print,
    when,
    department: (c) =>
      [departments[c.department], c.department].filter(Boolean).join(" "),
    semester: (s) => data.year + " " + termName(s.term),
    // The PDF is for NUS, so it quotes ZJU's own mark.
    language: (s) =>
      ({ 全外文: "Foreign language (全外文)", 双语: "Bilingual (双语)" })[
        Object.keys(languages).find((k) => s.teachingMode?.includes(k))
      ] || "",
    items: packItems(all).map(({ c, s, backup }) => ({
      c,
      s,
      backup,
      possible: bestMatch(c).m,
      module: isElective(c)
        ? { elective: true }
        : state.maps[c.code]?.[0] && {
            code: state.maps[c.code][0],
            ready: ready(assess(byCode.get(state.maps[c.code][0]), done)),
            title: byCode.get(state.maps[c.code][0])?.title,
          },
    })),
  });
// The plan's courses, then their backups, which NUS has to approve too.
function packItems(all) {
  const items = all.map((c) => ({ c, s: section(c) }));
  for (const c of all) {
    const spare = state.backups[c.code],
      x = spare && zjuCode.get(spare.code),
      s = x && sectionsOf(x)[spare.section];
    if (s && !items.some((i) => i.c === x)) items.push({ c: x, s, backup: c });
  }
  return items;
}
// For a class ZJU lists without a time, or one whose time has changed.
function timeForm(c) {
  const added = state.times[c.code],
    listed = listsTimes(c);
  const title = added
    ? "You added this time. Check it with the teacher or ZJU."
    : listed
      ? "Add the new time. It becomes another class to choose, and ZJU's times stay as they are."
      : "ZJU lists no time, so we can't check for clashes. Add one if you know it.";
  const form = `<form id="manual"><h3>${title}</h3><select aria-label="Day">${days.map((d, i) => '<option value="' + i + '">' + d + "</option>").join("")}</select><select aria-label="Term">${[...new Set([data.semester, ...data.semester])].map((t) => '<option value="' + t + '">' + termName(t) + "</option>").join("")}</select> <select aria-label="Starts">${starts.map((t, i) => `<option value="${i + 1}">${t} (period ${i + 1})</option>`).join("")}</select> to <select aria-label="Ends">${starts.map((t, i) => `<option value="${i + 1}" ${i === 2 ? "selected" : ""}>${clock({ start: i + 1, end: i + 1 }).split("–")[1]} (period ${i + 1})</option>`).join("")}</select> <button>Add time</button></form>${added ? '<button id="reset">Clear times I added</button>' : ""}`;
  return listed
    ? `<details id="ownTime" ${added ? "open" : ""}><summary>Has the time changed?</summary>${form}</details>`
    : form;
}
function details(c, tab = 0) {
  const s = section(c);
  const toggleBtn = `<button class="${selected(c) ? "" : "primary"}" data-toggle="${c.i}">${selected(c) ? "Remove from" : "Add to"} ${esc(demo ? "example" : planName())}</button>`;
  show(`<div class="intro"><b>${esc(c.code)} · ${c.credit} ZJU credits</b><h2>${esc(c.title)}</h2><p><span lang="zh">${esc(c.zh)}</span>${c.department ? " · " + esc(departments[c.department] || c.department) : ""}${c.old ? " · Old code " + esc(c.old) : ""}${c.requires ? " · Has ZJU prerequisites" : ""}</p>${toggleBtn}</div>
 <nav>${["Course outline", "Class times", "NUS mapping"].map((x, i) => '<button data-tab="' + i + '" aria-pressed="' + (i === 0) + '">' + x + "</button>").join("")}</nav>
 <div class="pane">
 <div class="line"><h3>Course outline</h3><button id="pdf">Export outline PDF</button></div>
 <div class="outline"></div>
 <details id="import"><summary>Import ZJU course text</summary><p>Click ${esc(c.zh)} on ZJU and paste the full course details here. Include the title, English summary and assessment breakdown.</p><textarea id="paste" aria-label="ZJU course text"></textarea><button id="apply">Save outline</button><button id="discard">Remove pasted copy</button><p role="status" id="feedback"></p></details>
 <details><summary>Private notes</summary><textarea id="notes" placeholder="Excluded from PDF" aria-label="Private notes">${esc(state.notes[c.code])}</textarea></details></div>
 <div class="pane" hidden>
 <p>${demo ? "Example only · " : ""}${esc(when(s))} · ${esc(termName(s.term))} · ${esc(s.teacher)} ${esc(s.room)} ${audienceTag(s)}</p>
 ${s.exam ? "Exam · " + esc(s.exam.replace("待定", "not announced yet")) : ""}
 ${
   demo
     ? ""
     : c.sections.length
       ? sectionsOf(c)
           .map(
             (x, i) =>
               `<button data-section="${i}" aria-pressed="${picked()[c.code] === i}">${picked()[c.code] === i ? "Selected" : "Choose"} · ${esc([x.own && "Time you added", x.teacher, when(x), termName(x.term), spoken(x)].filter(Boolean).join(" · "))}${audienceTag(x)}</button>`,
           )
           .join("")
       : ""
 }${demo ? "" : timeForm(c)}
 </div><div class="mapping pane" hidden>
 <h3>Which NUS module could this replace?</h3><p>Pick one for your own planning. NUS makes the final decision. <button class="text" data-guide-ask="${mappingAnswer(profile.about)}">How mapping works for you</button></p>
 <div id="saved"></div><input id="query" type="search" placeholder="Find NUS modules by title or code" aria-label="Search NUS"><div id="matches"></div><p>Nothing fits? <button class="text" data-guide-ask="mapping-elective">It may still count as an elective</button></p></div>`);
  $("#notes").oninput = (e) => {
    state.notes[c.code] = e.target.value;
    save();
  };
  const tabs = [...document.querySelectorAll("[data-tab]")];
  function switchPane(i) {
    tabs.forEach((button, k) => button.setAttribute("aria-pressed", k === i));
    document
      .querySelectorAll(".pane")
      .forEach((pane, k) => (pane.hidden = k !== i));
  }
  tabs.forEach((button, k) => (button.onclick = () => switchPane(k)));
  switchPane(tab);
  function refresh() {
    const value = outline(c);
    html(
      ".outline",
      value
        ? outlineHtml(value)
        : waiting
          ? "Loading the outline…"
          : "This course has no saved outline yet. Import the text from ZJU below.",
    );
    $("#pdf").disabled = !value;
    $("#paste").value = value;
    $("#discard").hidden = !state.outlines[c.code];
    $("#import").open = !value && !waiting;
  }
  refresh();
  const pane = $(".outline");
  if (waiting)
    outlinesLoaded.then(() => {
      // Leave the window alone if it now shows something else.
      if (pane.isConnected && !$("#paste").value) refresh();
    });
  $("#apply").onclick = () => {
    const value = $("#paste").value.trim();
    if (
      !value.includes(c.zh) &&
      !value.includes(c.code) &&
      !(c.old && value.includes(c.old))
    )
      return ($("#feedback").textContent =
        "Include the Chinese title or course code so the outline matches this course.");
    if (/已获得学分|选课搜索引擎|统一身份认证/.test(value) || value.length < 30)
      return ($("#feedback").textContent =
        "Paste only the complete course detail panel.");
    state.outlines[c.code] = value;
    save();
    refresh();
  };
  $("#discard").onclick = () => {
    delete state.outlines[c.code];
    save();
    refresh();
  };
  $("#pdf").onclick = () => {
    if (!outline(c)) return;
    print(
      c.code + " " + c.zh + " - Course outline",
      `<b>ZHEJIANG UNIVERSITY &nbsp; / &nbsp; ${esc(data.year)}</b><h1>${esc(c.zh)}</h1><h2>${esc(c.title)}</h2><p>${esc(c.code)} · ${esc(c.old)} · ${c.credit} ZJU credits · ${state.outlines[c.code] ? "Imported text" : "ZJU course details"}</p><div class="outline">${outlineHtml(outline(c))}</div>`,
    );
  };
  if ($("#manual"))
    $("#manual").onsubmit = (e) => {
      e.preventDefault();
      const [d, t, a, b] = Array.from(e.target.elements);
      if (+a.value > +b.value)
        return alert("The end must come after the start.");
      const prev = state.times[c.code];
      if (prev && prev.term !== t.value)
        return alert("Clear the times you added before changing the term.");
      state.times[c.code] = {
        term: t.value,
        room: "Manual",
        from: prev?.from ?? Math.min(picked()[c.code] ?? 0, c.sections.length),
        meetings: [
          ...(prev?.meetings || []),
          { day: +d.value, start: +a.value, end: +b.value },
        ],
      };
      if (listsTimes(c)) state.picked[c.code] = c.sections.length;
      else state.picked[c.code] ??= 0;
      term = t.value[0];
      save();
      details(c, 1);
    };
  if ($("#reset"))
    $("#reset").onclick = () => {
      const { from = 0 } = state.times[c.code];
      delete state.times[c.code];
      // Plans and backups that used it go back to the class it replaced.
      if (listsTimes(c)) {
        for (const plan of state.plans)
          if (plan[c.code] >= c.sections.length) plan[c.code] = from;
        for (const b of Object.values(state.backups))
          if (b.code === c.code && b.section >= c.sections.length)
            b.section = from;
      }
      save();
      details(c, 1);
    };
  document.querySelectorAll("[data-section]").forEach(
    (b) =>
      (b.onclick = () => {
        const added = !selected(c);
        state.picked[c.code] = +b.dataset.section;
        term = section(c).term[0];
        save();
        details(c, 1);
        if (added) tellPlanOnly();
      }),
  );
  mappingPanel(c);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button")?.dataset;
  if (!b) return;
  if (b.assoc != null) {
    const c = courses[b.assoc];
    const fromPack = e.target.closest("#pack");
    details(c, 2);
    if (fromPack)
      $("article .intro").insertAdjacentHTML(
        "beforebegin",
        '<button id="toPack" class="text">← Mapping pack</button>',
      );
  }
  if (e.target.closest("#toPack")) mappingPack(courses.filter(selected));
  if (b.star != null) {
    let code = courses[b.star].code;
    state.short = state.short.includes(code)
      ? state.short.filter((x) => x !== code)
      : [...state.short, code];
    save();
  }
  if ("wipe" in b) {
    $("#search").value = "";
    restart();
  }
  if (b.scope) {
    scope = b.scope;
    restart();
  }
  if (b.switch) {
    filters[b.switch] = !filters[b.switch];
    restart();
  }
  if (b.quick) {
    const [on] = quick[b.quick];
    filters[b.quick] =
      filters[b.quick] === on ? noFilters[b.quick] : on;
    restart();
  }
  if (b.dept != null) {
    filters.department = b.dept;
    restart();
  }
  if (b.clear) {
    if (b.clear === "all") filters = { ...noFilters };
    else filters[b.clear] = noFilters[b.clear];
    restart();
  }
  if (b.campus) {
    filters = { ...noFilters, campus: b.campus };
    $("#search").value = "";
    restart();
  }
  if (b.meant != null && meant) {
    filters = { ...noFilters, ...meant.filters };
    $("#search").value = meant.text;
    restart();
  }
  if ("general" in b) {
    $("#search").value = "";
    filters = { ...noFilters, department: "general" };
    restart();
  }
  if (b.try) {
    $("#search").value = b.try;
    restart();
  }
  if (b.plan) usePlan(+b.plan);
  if (b.hold) hold(b.hold);
  if (b.backups) pickBackup(courses[b.backups]);
  if (b.swap) swap(courses[b.swap]);
  if (b.steps) {
    if (b.steps === "hide") localStorage.setItem("hideSteps", "1");
    else localStorage.removeItem("hideSteps");
    render();
    $("[data-steps]").focus();
  }
  if ("news" in b) {
    state.news = [];
    save();
  }
  if (b.profile) editProfile(b.profile);
  if (b.setup) setup.resume();
  if (b.times != null) details(courses[b.times], 1);
  if (b.view) showView(b.view);
  if (b.open != null) details(courses[b.open]);
  if (b.term) {
    term = b.term;
    render();
  }
  if (b.toggle != null) {
    let c = courses[b.toggle];
    modal.close();
    const remove = () => {
      delete picked()[c.code];
      // A lock on a course that is in no plan would still shape built plans.
      if (!demo && !state.plans.some((p) => Object.hasOwn(p, c.code)))
        state.locked = state.locked.filter((code) => code !== c.code);
      save();
    };
    if (demo && selected(c)) remove();
    else if (selected(c))
      undoable(`Removed ${c.title} from ${planName()}.`, remove);
    else {
      picked()[c.code] = demo ? 0 : classFor(c);
      if (!section(c).term.includes(term)) term = section(c).term[0];
      save();
      tellPlanOnly();
    }
  }
});
function usePlan(i) {
  state.active = i;
  state.picked = state.plans[i];
  save();
}
function addPlan(content, name) {
  let n = state.plans.length + 1;
  while (state.names.includes("Plan " + n)) n++;
  state.plans.push(content);
  state.names.push(name && !state.names.includes(name) ? name : "Plan " + n);
  usePlan(state.plans.length - 1);
}
// Choosing from the menu, or pressing anywhere else, closes it.
document.addEventListener("click", (e) => {
  if (!e.target.closest("#planMenu summary")) $("#planMenu").open = false;
});
const others = (c) =>
  courses.filter((x) => x !== c && selected(x)).map((x) => section(x));
function backupLine(c, all) {
  const chosen = state.backups[c.code];
  const other = chosen && courses.find((x) => x.code === chosen.code);
  const s = other && sectionsOf(other)[chosen.section];
  if (!s)
    return `<button data-backups="${c.i}" title="Another class to take if this one is full">Pick a backup</button>`;
  const broken =
    all.some((x) => x !== c && clash(section(x), s)) ||
    (other !== c && selected(other));
  return `<button data-backups="${c.i}">Backup: ${esc(other === c ? "another class, " + shortWhen(s) : other.title)}</button>${broken ? badge("bad", "✕ Backup no longer fits") : `<button data-swap="${c.i}">Swap in</button>`}`;
}
function pickBackup(c) {
  openBackups({
    show,
    esc,
    when,
    sectionsOf,
    course: c,
    chosen: state.backups[c.code],
    found: backupsFor({
      course: c,
      section: picked()[c.code],
      others: others(c),
      courses: courses.filter((x) => x === c || !selected(x)),
      sectionsOf,
      modules: closeModules,
      // Any field will do for a course outside the student's own.
      near: closeTo(profile.about)(c) ? closeTo(profile.about) : undefined,
    }),
    spoken,
    choose: (x) => {
      if (x)
        state.backups[c.code] = { code: x.course.code, section: x.section };
      else delete state.backups[c.code];
      modal.close();
      save();
    },
  });
}
// The course that was replaced becomes the backup, so swapping again goes back.
function swap(c) {
  const { code, section: i } = state.backups[c.code];
  const other = courses.find((x) => x.code === code);
  undoable(`Swapped in ${other.title}.`, () => {
    const old = picked()[c.code];
    delete state.backups[c.code];
    delete picked()[c.code];
    picked()[code] = i;
    state.backups[code] = { code: c.code, section: old };
    save();
  });
}
function hold(code) {
  state.locked = state.locked.includes(code)
    ? state.locked.filter((x) => x !== code)
    : [...state.locked, code];
  save();
}
$("#build").onclick = () =>
  openBuilder({
    show,
    hue,
    esc,
    sectionsOf,
    when: (c) => when(section(c)),
    inPlan: (c) => Object.hasOwn(state.picked, c.code),
    trips: (picks) => trips(picks).map((t) => tripText(bus, t)),
    module: (c) =>
      state.maps[c.code]?.[0] ||
      candidates(c).find((m) => goals.includes(m.code))?.code,
    warning: outside().replace(/ <button.*/, ""),
    // The NUS module an idea may count as, since some faculties need one.
    match: (c) => state.maps[c.code]?.[0] || bestMatch(c).m?.code,
    // The campuses of a week, and how many classes are off the student's own.
    campuses(sections) {
      const home = campusNames[profile.about.campus],
        named = sections.filter(campusOf);
      return {
        names: [...new Set(named.map((s) => campusNames[campusOf(s)]))],
        home,
        off: home
          ? named.filter((s) => campusOf(s) !== profile.about.campus).length
          : 0,
      };
    },
    avoid: (s) => away(s) || (littleChinese() && unmarked([s])),
    // Worth saying again here for a student who can't follow a class in Chinese.
    inChinese: (c, s) =>
      profile.about.chinese !== "class" &&
      c.sections.length > 0 &&
      unmarked(s ? [s] : c.sections),
    pool: () =>
      courses.filter(
        (c) =>
          state.locked.includes(c.code) ||
          Object.hasOwn(state.picked, c.code) ||
          state.short.includes(c.code),
      ),
    isLocked: (c) => state.locked.includes(c.code),
    lock: hold,
    // Similar courses with a class that fits beside some class of other.
    instead: (c, other) => {
      const seen = new Set();
      return sectionsOf(other)
        .slice(0, 6)
        .flatMap((s) =>
          backupsFor({
            course: c,
            section: -1,
            others: [s],
            courses: courses.filter((x) => x !== other),
            sectionsOf,
            modules: closeModules,
          }),
        )
        .filter(
          (x) =>
            x.course !== c &&
            !state.locked.includes(x.course.code) &&
            !seen.has(x.course) &&
            seen.add(x.course),
        )
        .slice(0, 2)
        .map((x) => ({ ...x, from: c }));
    },
    // A few pages of courses to choose from, close to the degree first, with some
    // general ones mixed in for a student who wants something different.
    ideas: (pool) => {
      const fresh = (department) =>
        search({ department, timed: true }).filter(
          (c) =>
            !pool.includes(c) &&
            sectionsOf(c).some((s) => forYear(s.audience, profile.about.year)),
        );
      const near = nearDepartments(profile.about).size ? fresh("near") : [];
      // Wanted modules first, then courses like the degree's own modules, in a
      // language the student can follow.
      const own = degreeCodes(profile.about);
      const worth = new Map(
        near.map((c) => [
          c,
          (wantedMatch(c) ? 4 : 0) +
            (profile.about.chinese !== "class" && unmarked(sectionsOf(c))
              ? 0
              : 2) +
            (own.includes(bestMatch(c).m?.code.match(/^[A-Z]+/)[0]) ? 1 : 0) -
            // A match the student can't take yet is no use.
            (done.length &&
            bestMatch(c).m &&
            assess(bestMatch(c).m, done) === "Missing prerequisites"
              ? 1.5
              : 0) +
            (atHome(c) ? 2.5 : 0),
        ]),
      );
      near.sort((a, b) => worth.get(b) - worth.get(a));
      // Two for each module the student wants and has no course for yet.
      const asked = orderedTargets()
        .filter((code) => byCode.has(code))
        .flatMap((code) => {
          const list = zjuFor(byCode.get(code));
          if (list.some((c) => pool.includes(c))) return [];
          return list
            .filter((c) => sectionsOf(c).some((s) => s.meetings.length))
            .slice(0, 2);
        });
      // Two from each department first, so a double major sees both.
      const early = near.filter(
        (c, i) =>
          near.slice(0, i).filter((x) => x.department === c.department).length <
          2,
      );
      // Several courses share a title. One idea each is enough.
      const names = new Set();
      const close = [...new Set([...asked, ...early, ...near])].filter((c) => {
        const name = c.title.toLowerCase();
        return !names.has(name) && names.add(name);
      });
      // First-year science is general education at ZJU, but not a light elective.
      // Nor are the politics classes (思政类) ZJU requires of its own students.
      const required = new Set(
        courses.filter((c) => c.group === "思政类").map((c) => c.title),
      );
      const general = fresh("general").filter(
        (c) =>
          !required.has(c.title) &&
          !close.includes(c) &&
          !/^general (physics|chemistry)|calculus/i.test(c.title),
      );
      general.sort((a, b) => atHome(b) - atHome(a));
      const pages = [];
      for (let i = 0; i < 6; i++)
        pages.push(...close.splice(0, 4), ...general.splice(0, 2));
      return pages;
    },
    take: (code) => {
      const saved = !state.short.includes(code);
      if (saved) state.short.push(code);
      else {
        state.short = state.short.filter((x) => x !== code);
        state.locked = state.locked.filter((x) => x !== code);
      }
      save();
      return saved;
    },
    keep: (sections) => {
      modal.close();
      // Fill an empty plan instead of leaving it beside the new one.
      if (Object.keys(state.picked).length) addPlan(sections);
      else {
        state.plans[state.active] = sections;
        usePlan(state.active);
      }
      toast(
        `Saved as ${planName()}. This is only a plan. You still enrol on ZJU's own site.`,
      );
    },
  });
$("#newPlan").onclick = () => addPlan({});
$("#copy").onclick = () => addPlan({ ...state.picked });
// The week as plain text for a chat. Notes and grades stay out of it.
function planText() {
  const all = courses.filter(selected);
  return [
    `${planName()} · ZJU ${data.year}, ${termName(data.semester)}`,
    ...all.map((c) => {
      const s = section(c),
        code = state.maps[c.code]?.[0];
      return `• ${c.title} (${c.zh}, ${c.code})\n  ${when(s)} · ${termName(s.term)}${campus(s)}${code ? `\n  For ${code}, not approved yet` : ""}`;
    }),
  ].join("\n");
}
$("#share").onclick = async () => {
  const text = planText();
  // Phones have their own share sheet.
  if (navigator.share && matchMedia("(pointer: coarse)").matches)
    return navigator.share({ text }).catch(() => {});
  try {
    await navigator.clipboard.writeText(text);
    toast(`Copied ${planName()} as text. Paste it into a chat.`);
  } catch {
    show(
      `<h2>Share ${esc(planName())}</h2><p>Copy this and paste it into a chat.</p><textarea id="planText" readonly rows="12" aria-label="Your plan as text">${esc(text)}</textarea>`,
    );
    $("#planText").select();
  }
};
$("#editPlan").onclick = () => {
  show(
    `<h2>Rename ${esc(planName())}</h2><form id="planForm"><label>Name <input id="planName" maxlength="30" required value="${esc(planName())}"></label><button class="primary">Save name</button></form>`,
  );
  $("#planName").select();
  $("#planForm").onsubmit = (e) => {
    e.preventDefault();
    state.names[state.active] = $("#planName").value.trim() || planName();
    save();
    modal.close();
  };
};
$("#dropPlan").onclick = () => {
  const size = Object.keys(state.picked).length;
  show(
    `<h2>Delete ${esc(planName())}?</h2><p>${size ? `It has ${size === 1 ? "this course" : `these ${size} courses`}. Your other plans keep theirs.` : ""}</p>${
      size
        ? `<ul>${courses
            .filter((c) => Object.hasOwn(state.picked, c.code))
            .map((c) => {
              // What no other plan holds is what the student would lose.
              const only = !state.plans.some(
                (plan) => plan !== state.picked && Object.hasOwn(plan, c.code),
              );
              return `<li>${esc(c.title)}${only && state.plans.length > 1 ? " <b>· only in this plan</b>" : ""}</li>`;
            })
            .join("")}</ul>`
        : ""
    }<div class="decision"><button id="deletePlan" class="danger">Delete</button><button id="keepPlan">Keep it</button></div>`,
  );
  $("#keepPlan").onclick = () => modal.close();
  $("#deletePlan").onclick = () => {
    modal.close();
    undoable(`Deleted ${planName()}.`, () => {
      state.plans.splice(state.active, 1);
      state.names.splice(state.active, 1);
      usePlan(0);
    });
  };
};
$("#historyBtn").onclick = () => editProfile();
html(
  "#semester",
  [...new Set([opened.id, ...semesters])]
    .map((id) => `<option value="${id}">${semester(id).name}</option>`)
    .join(""),
);
$("#semester").value = opened.id;
$("#semester").onchange = (e) => {
  localStorage.setItem("semester", e.target.value);
  location.reload();
};
$("#calendarBtn").onclick = async () => {
  const calendar = await read(`semesters/${opened.id}/calendar`);
  show(
    calendar
      ? calendarHtml(opened.id, calendar)
      : `<h2>School calendar</h2><p>Nobody has added the dates for ${esc(semester(opened.id).name)} yet.</p>`,
  );
};
$("#close").onclick = () => modal.close();
modal.onclick = (e) => {
  if (
    e.target === modal &&
    (e.clientX < modal.getBoundingClientRect().left ||
      e.clientX > modal.getBoundingClientRect().right)
  )
    modal.close();
};
$("#sample").onclick = () => {
  demo = !demo;
  render();
};

$("#search").oninput = restart;
$("#search").value = looked.text || "";
buildFilters();
render();
function mappingPanel(c) {
  let staged = new Set(done);
  // Suggestions past the first few wait behind a button.
  let all = false;
  const saved = () => state.maps[c.code]?.[0];
  const asked = new Set();
  let focus;
  function graph(node, trail = []) {
    if (!node) return "";
    if (node.prefix) {
      const codes = [
        ...new Set(
          [...staged, ...byCode.keys()].filter((x) => begins(x, node.prefix)),
        ),
      ];
      // A few are easy to tick here. A long list goes in My NUS modules.
      const shown =
        codes.length > 8 ? codes.filter((x) => staged.has(x)) : codes;
      return (
        `<p class="anyOf">${node.min > 1 ? node.min + " modules" : "Any module"} starting with <b>${esc(node.prefix)}</b></p>` +
        shown
          .map((code) => graph({ ...node, prefix: "", code }, trail))
          .join("")
      );
    }
    if (node.code) {
      const child = byCode.get(node.code);
      const expand =
        child?.rule && !trail.includes(node.code) && trail.length < 3;
      return `<div class="leaf"><label><input type="checkbox" data-node="${esc(node.code)}" ${staged.has(node.code) ? "checked" : ""}> <b>${esc(node.code)}</b> ${child ? esc(child.title) : ""}${node.grade ? " <small>Grade " + esc(node.grade) + " or better</small>" : ""}</label>${expand ? "<details><summary>Earlier requirements</summary>" + graph(child.rule, [...trail, node.code]) + "</details>" : ""}</div>`;
    }
    return (
      "<fieldset><legend>" +
      (node.min === node.children.length
        ? "All required"
        : node.min === 1
          ? "Any one"
          : "Any " + node.min) +
      "</legend>" +
      node.children.map((x) => graph(x, trail)).join("") +
      "</fieldset>"
    );
  }
  function choose(code) {
    if (code) state.maps[c.code] = [code];
    else state.maps[c.code] = [];
    delete state.legacy[c.code];
    focus = null;
    save();
    match();
  }
  function check() {
    const status = assess(focus, [...staged]);
    html(
      "#progress",
      fitBadge(focus) + " Check grades and faculty restrictions separately.",
    );
    // Unsure students can still note the module. It stays marked to check.
    $("#confirm").disabled = status === "Already completed";
    $("#confirm").textContent = !ready(status)
      ? `Choose ${focus.code} and check later`
      : saved()
        ? "Replace " + saved()
        : "Choose " + focus.code;
    // Nothing left to choose once this module is the saved match.
    $("#confirm").hidden = saved() === focus.code;
  }
  function open(m) {
    focus = m;
    staged = new Set(done);
    const taking = [...profile.current];
    html(
      "#matches",
      `<button id="back">← All matches</button><h3>${esc(m.code + " · " + m.title)}</h3>
  <h3>Prerequisites</h3><p>Tick what you have passed. Ticks save to My NUS modules.</p>
  ${!m.rule && m.prerequisite ? '<button id="fetchTree">Get tick boxes from NUSMods</button>' : ""}
  <div class="tree">${graph(m.rule, [m.code]) || esc(m.prerequisite || "No prerequisites listed.")}</div>
  ${m.rule ? "<details><summary>Full requirement text</summary>" + esc(m.prerequisite) + "</details>" : ""}
  <p id="progress" role="status"></p>
  <h3>About this module</h3><p>${esc(m.description)}</p><p>${esc(m.units)} units · <a href="https://nusmods.com/courses/${encodeURIComponent(m.code)}" target="_blank" rel="noreferrer">NUSMods ↗</a></p>
  <p>Preclusions · ${esc(m.preclusion || "None listed")}</p>
  <div class="decision"><button class="primary" id="confirm"></button></div>`,
    );
    const fetchTree = $("#fetchTree");
    if (fetchTree) {
      fetchTree.onclick = async () => {
        fetchTree.disabled = true;
        fetchTree.textContent = "Getting tick boxes from NUSMods…";
        try {
          // The local server asks NUSMods for us. A hosted page has no server.
          const local = ["127.0.0.1", "localhost"].includes(location.hostname);
          const response = local
            ? await fetch("/requirements/" + m.code, {
                headers: { "X-Crossing": "lookup" },
              })
            : await fetch(
                `https://api.nusmods.com/v2/${nus.year}/modules/${m.code}.json`,
              );
          if (!response.ok) throw Error();
          const found = await response.json();
          m.rule = normalize(local ? found.tree : found.prereqTree);
          if (!m.rule) {
            fetchTree.textContent =
              "No tick boxes for this rule. Read it below.";
            return;
          }
          if (fetchTree.isConnected) {
            open(m);
            list();
          }
        } catch {
          fetchTree.textContent = "Couldn't reach NUSMods. Try again";
          fetchTree.disabled = false;
        }
      };
      // They already asked to check. A second press only retries.
      if (!asked.has(m.code)) {
        asked.add(m.code);
        fetchTree.click();
      }
    }
    $("#back").onclick = () => {
      focus = null;
      match();
    };
    document.querySelectorAll("[data-node]").forEach(
      (box) =>
        (box.onchange = () => {
          box.checked
            ? staged.add(box.dataset.node)
            : staged.delete(box.dataset.node);
          document
            .querySelectorAll("[data-node]")
            .forEach(
              (other) => (other.checked = staged.has(other.dataset.node)),
            );
          done = [...staged];
          // A tick taken back also puts the module back under Taking now.
          profile.current = taking;
          settle(done);
          save();
          check();
        }),
    );
    $("#confirm").onclick = () => choose(m.code);
    check();
  }
  function match() {
    const code = saved(),
      q = $("#query").value.trim();
    html(
      "#saved",
      code
        ? `<div class="line"><strong>✓ ${esc(code)} · ${esc(byCode.get(code)?.title)}</strong><button id="clearMap">Remove mapping</button></div>${ready(assess(byCode.get(code), done)) ? "" : `<p>Chosen for your plan. You still need to <button class="text" data-review="${esc(code)}">check its prerequisites</button>.</p>`}`
        : "No NUS module chosen yet. You can still add this course to your plan.",
    );
    $("#saved").classList.toggle("chosen", !!code);
    if (code) $("#clearMap").onclick = () => choose(null);
    const targetCodes = [...orderedTargets(), ...(state.legacy[c.code] || [])];
    const results = q
      ? /\d{4}/.test(q)
        ? findModules(nus.courses, q)
        : searchFor(q)
      : [
          ...new Map(
            [
              ...oneEach(candidates(c)),
              // Also when the only similar one is already passed.
              ...(suggestions
                .get(c.code)
                .some((m) => assess(m, done) !== "Already completed")
                ? []
                : leads(c)),
              ...targetCodes.map((code) => byCode.get(code)).filter(Boolean),
            ].map((m) => [m.code, m]),
          ).values(),
        ];
    html(
      "#matches",
      results
        .slice(0, q || all ? undefined : 3)
        .map((m, i) => {
          // Only a similar title the student has not passed may lead the list.
          const best =
            !q && !i && !code && related(c, m) && !(assess(m, done) === "Already completed");
          const status = assess(m, done);
          return `<div class="candidate ${best ? "best" : ""}"><button class="link" data-review="${esc(m.code)}">${esc(m.code + " · " + m.title)}</button><small>${code === m.code ? "Your choice" : goals.includes(m.code) ? "You want this · " + (related(c, m) ? priority(m.code) : "title doesn't look similar") : q ? (partTime(m) ? "For part-time degrees, ask if you can use it" : "Search result") : state.legacy[c.code]?.includes(m.code) ? "Previous candidate" : related(c, m) ? "Similar title" : "Loosely related, compare the outlines"} ${fitBadge(m)}</small><div><button data-review="${esc(m.code)}">Check prerequisites</button>${status === "Already completed" && code !== m.code ? `<button data-unpass="${esc(m.code)}">I haven't passed this</button>` : ""}${status !== "Already completed" && code !== m.code ? '<button class="' + (ready(status) && related(c, m) ? "primary" : "") + '" data-pick="' + esc(m.code) + '">' + (code ? "Replace " + esc(code) : "Choose " + esc(m.code)) + "</button>" : ""}</div></div>`;
        })
        .join("") +
        (!q && !all && results.length > 3
          ? `<button id="allMatches">Show ${results.length - 3} more</button>`
          : "") ||
        (nus.courses.length
          ? noModule(q)
          : "Run node nus.mjs to load NUS data."),
    );
    if ($("#allMatches"))
      $("#allMatches").onclick = () => {
        all = true;
        match();
        document.querySelectorAll(".candidate .link")[3].focus();
      };
    document
      .querySelectorAll("[data-review]")
      .forEach(
        (btn) => (btn.onclick = () => open(byCode.get(btn.dataset.review))),
      );
    document.querySelectorAll("[data-unpass]").forEach(
      (btn) =>
        (btn.onclick = () => {
          const wanted = btn.dataset.unpass;
          const versions = byCode.get(wanted).versions || [];
          done = done.filter((x) => x !== wanted && !versions.includes(x));
          goals = [...new Set([...goals, wanted])];
          save();
          match();
        }),
    );
    document
      .querySelectorAll("[data-pick]")
      .forEach((btn) => (btn.onclick = () => choose(btn.dataset.pick)));
  }
  $("#query").oninput = match;
  match();
}
// A module has one study status, so adding it to one list takes it off the others.
function settle(list) {
  if (list !== done) done = done.filter((x) => !list.includes(x));
  if (list !== profile.current)
    profile.current = profile.current.filter((x) => !list.includes(x));
}
const noModule = (q) =>
  `<p class="noModule">${
    /\p{Script=Han}/u.test(q)
      ? "We know no English for this. NUS lists its modules in English. Try a word such as “literature”, or a code such as CL2."
      : q
        ? `No NUS module matches “${esc(q)}”. Check the spelling, or try a word from its title.`
        : "Nothing similar found. Search for an NUS code or title."
  }</p>`;
const lists = {
  done: {
    label: "Passed",
    ask: "Add a module you passed, by name or code",
    add: "+ I passed this",
    help: "Modules you have passed. These decide which prerequisites you meet.",
    get: () => done,
    set: (codes) => settle((done = codes)),
  },
  current: {
    label: "Taking now",
    ask: "Add a module you are taking, by name or code",
    add: "+ I'm taking this",
    help: "Include any you will finish before your exchange. Move them to Passed once you pass.",
    get: () => profile.current,
    set: (codes) => settle((profile.current = codes)),
  },
  goals: {
    label: "Want to map",
    ask: "Add a module you want, by name or code",
    add: "+ I want this",
    help: "NUS modules you hope to replace with a ZJU course. Star the ones you must have.",
    get: () => goals,
    set: (codes) => {
      goals = codes;
      profile.must = profile.must.filter((x) => goals.includes(x));
    },
  },
};
const aiAsk =
  "List the module code of every NUS module I passed in this transcript, one per line. Leave out modules I failed, withdrew from or am still taking. Write nothing else.";
let openList = "done",
  openFrame;
// The first-time questions reuse this window for one list at a time, in a frame.
function editProfile(tab = "done", frame) {
  let rows = [],
    at = 0;
  openList = tab;
  openFrame = frame;
  show(`${frame ? frame.head : `<h2>My NUS modules</h2><p>Saved as you go, only in this browser.</p><p class="aboutMe"><b>${esc(summary(profile.about) || "Tell us your year and degree")}</b> <button class="text" id="editAbout">${summary(profile.about) ? "Change" : "Add"}</button></p>`}
  <div class="tabs" id="lists" ${frame ? "hidden" : ""}></div><p id="listHelp" ${frame ? "hidden" : ""}></p>
  <input id="moduleSearch" type="search" role="combobox" aria-expanded="false" aria-controls="moduleMatches" autocomplete="off" aria-label="Search NUS modules">
  <div id="moduleMatches" role="listbox" aria-label="NUS modules" hidden></div>
  <div id="pickNote" role="status"></div>
  <ul id="moduleList"></ul>
  <details id="bulk" ${done.length || (frame && tab !== "done") ? "" : "open"} ${frame && tab !== "done" ? "hidden" : ""}><summary>Add them all from my transcript</summary>
  <label id="drop"><b>Drop your transcript PDF here</b><span>or <u>choose a file</u></span><input id="importCodes" type="file" accept=".pdf,.csv,.txt"></label>
  <p class="safe">🔒 <b>Your transcript stays on this computer.</b> This page reads it right here and never uploads it. Only module codes are kept, not your name or grades.</p>
  <details id="pasteBox"><summary>Paste text instead</summary><p>Open your transcript or NUSMods timetable, select everything and paste it here.</p><textarea id="bulkText" aria-label="Pasted text"></textarea><button id="bulkAdd" class="primary">Add modules</button></details>
  <details><summary>Ask your own AI to list them</summary><p>Give your AI the transcript with this request, then paste its answer above. That AI will see your whole transcript.</p><blockquote id="aiAsk">${aiAsk}</blockquote><button id="copyAsk">Copy request</button></details>
  </details>
  ${frame ? frame.foot : '<div class="decision"><button id="store" class="primary">Done</button></div>'}`);
  const box = $("#moduleSearch"),
    panel = $("#moduleMatches");
  const name = (code) => byCode.get(code)?.title || "Not offered this year";
  const has = (code) => lists[tab].get().includes(code);
  function put(codes) {
    lists[tab].set([...new Set([...lists[tab].get(), ...codes])]);
    save();
    draw();
  }
  function drop(code) {
    lists[tab].set(lists[tab].get().filter((x) => x !== code));
    save();
    draw();
  }
  function draw() {
    html(
      "#lists",
      Object.entries(lists)
        .map(
          ([id, l]) =>
            `<button data-list="${id}" class="list-${id}" aria-pressed="${id === tab}"><b>${l.get().length}</b> ${l.label}</button>`,
        )
        .join(""),
    );
    $("#listHelp").textContent = lists[tab].help;
    box.placeholder = lists[tab].ask;
    // The colour of the open list follows through to its search and modules.
    for (const id of ["#moduleList", "#moduleMatches"])
      $(id).className = "list-" + tab;
    html(
      "#moduleList",
      lists[tab]
        .get()
        .map((code) => {
          const must = profile.must.includes(code);
          return `<li><span><strong>${esc(code)}</strong> ${esc(name(code))}</span>${tab === "goals" && !frame && byCode.has(code) ? `<button data-find="${esc(code)}">Find ZJU courses</button>` : ""}${tab === "goals" ? `<button data-must="${esc(code)}" aria-pressed="${must}">${must ? "★ Must have" : "☆ Must have"}</button>` : ""}<button class="remove" data-drop="${esc(code)}" aria-label="Remove ${esc(code)}">×</button></li>`;
        })
        .join("") || "<li class=empty>Nothing here yet.</li>",
    );
    frame?.changed();
    results();
  }
  function results() {
    const q = box.value.trim();
    rows = findModules(nus.courses, q);
    // By name, the student's own subjects come first. A code is already exact.
    if (!/\d/.test(q)) rows = closerFirst(rows);
    // An older module can be added by its full code.
    if (older.has(q.toUpperCase()))
      rows.unshift({ code: q.toUpperCase(), title: "Not offered this year" });
    at = Math.min(at, Math.max(0, rows.length - 1));
    panel.hidden = !q || (!rows.length && /^\w{1,2}$/.test(q));
    box.setAttribute("aria-expanded", !panel.hidden);
    html(
      "#moduleMatches",
      rows
        .map(
          (m, i) =>
            `<button role="option" id="opt${i}" aria-selected="${i === at}" data-pickmod="${esc(m.code)}" class="${has(m.code) ? "on" : ""}"><strong>${esc(m.code)}</strong><span>${esc(m.title)}</span><small>${has(m.code) ? "✓ Added" : lists[tab].add}</small></button>`,
        )
        .join("") || noModule(q),
    );
    if (!rows.length) box.removeAttribute("aria-activedescendant");
    else box.setAttribute("aria-activedescendant", "opt" + at);
  }
  // Report every code we could not place, with one-press corrections.
  function bulk(text, source = "that text") {
    const { found, unknown } = readCodes(text, known);
    const fresh = found.filter((code) => !has(code));
    if (found.length) put(found);
    note(
      found.length
        ? `Added ${fresh.length} ${fresh.length === 1 ? "module" : "modules"} to ${lists[tab].label}.${found.length > fresh.length ? " The rest were already there." : ""}`
        : unknown.length
          ? ""
          : "",
      unknown,
      found.length + unknown.length
        ? ""
        : `No NUS modules in ${source}. ${source === "that text" ? "Check what you pasted, or search for them above." : "Is it the right file? Choose another, or search for them above."}`,
    );
    return found.length + unknown.length > 0;
  }
  // Students put modules they want into the list that happens to be open.
  function offerMove(code) {
    html(
      "#pickNote",
      `<p>Added ${esc(code)} to ${lists[tab].label}. Want to take it at ZJU instead? <button data-want="${esc(code)}">Move to ${lists.goals.label}</button></p>`,
    );
  }
  function note(message, unknown = [], problem = "") {
    html(
      "#pickNote",
      (problem ? `<p class="unsure">${esc(problem)}</p>` : "") +
        (message ? "<p>" + esc(message) + "</p>" : "") +
        unknown
          .map(
            ({ code, near }) =>
              `<p class="unsure"><strong>${esc(code)}</strong> isn't an NUS module we know. ${near.map((x) => `<button data-fix="${esc(x)}">Use ${esc(x)}</button>`).join(" ")} <button data-fix="">Ignore</button></p>`,
          )
          .join(""),
    );
  }
  function enter() {
    const q = box.value.trim();
    if (!q) return;
    const listed = readCodes(q, known);
    const several = listed.found.length + listed.unknown.length > 1;
    if (several || !rows.length) {
      if (!bulk(q)) note(`No NUS module matches “${q}”.`);
    } else {
      if (!has(rows[at].code)) put([rows[at].code]);
      note(`Added ${rows[at].code} to ${lists[tab].label}.`);
    }
    box.value = "";
    at = 0;
    results();
  }
  // After a module is chosen the results stay open for another, but typing or
  // pressing the box starts a new search instead of adding to the old word.
  let used = false;
  box.onclick = () => {
    // Chrome drops the selection just after a click, so wait for that.
    if (used) setTimeout(() => box.select());
    used = false;
  };
  box.oninput = () => {
    used = false;
    at = 0;
    results();
    // On a short screen the results would start below the fold.
    if (innerHeight < 500) box.scrollIntoView({ block: "start" });
  };
  box.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") enter();
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      at += e.key === "ArrowDown" ? 1 : -1;
      at = Math.max(0, Math.min(rows.length - 1, at));
      results();
      $("#opt" + at)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Escape" && box.value) {
      box.value = "";
      results();
    } else return;
    e.preventDefault();
  };
  box.onpaste = (e) => {
    const text = e.clipboardData.getData("text");
    const { found, unknown } = readCodes(text, known);
    if (found.length + unknown.length < 2) return;
    e.preventDefault();
    bulk(text);
  };
  // It opens at the end of the window, where the buttons would cover it.
  $("#pasteBox").ontoggle = (e) => {
    if (e.target.open) $("#pasteBox").scrollIntoView({ block: "start" });
  };
  $("#bulkAdd").onclick = () => {
    if (bulk($("#bulkText").value)) $("#bulkText").value = "";
    $("#pickNote").scrollIntoView({ block: "center" });
  };
  $("#copyAsk").onclick = async (e) => {
    try {
      await navigator.clipboard.writeText(aiAsk);
      e.target.textContent = "Copied ✓";
    } catch {
      getSelection().selectAllChildren($("#aiAsk"));
      e.target.textContent = "Press Ctrl+C to copy";
    }
  };
  async function openFile(file) {
    if (!file) return;
    // A transcript lists finished modules, whichever tab is open.
    tab = openList = "done";
    note("Reading " + file.name + "…");
    try {
      const pdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
      const text = pdf
        ? await pdfText(new Uint8Array(await file.arrayBuffer()))
        : await file.text();
      if (bulk(text, file.name)) $("#bulk").open = false;
    } catch (error) {
      note(
        "",
        [],
        (error instanceof Unreadable
          ? error.message
          : "We couldn't read that file.") +
          " Paste the text or search for your modules instead.",
      );
    }
    draw();
    $("#pickNote").scrollIntoView({ block: "center" });
  }
  $("#importCodes").onchange = async (e) => {
    await openFile(e.target.files[0]);
    e.target.value = "";
  };
  const zone = $("#drop");
  zone.ondragover = (e) => {
    e.preventDefault();
    zone.classList.add("over");
  };
  zone.ondragleave = () => zone.classList.remove("over");
  zone.ondrop = (e) => {
    e.preventDefault();
    zone.classList.remove("over");
    openFile(e.dataTransfer.files[0]);
  };
  $("article").onclick = (e) => {
    const target = e.target.closest("button"),
      b = target?.dataset;
    if (!b || !$("#lists")) return;
    if (b.list) {
      tab = openList = b.list;
      note("");
      draw();
      $(`[data-list="${tab}"]`).focus();
    }
    if (b.pickmod) {
      const top = panel.scrollTop;
      at = rows.findIndex((m) => m.code === b.pickmod);
      const added = !has(b.pickmod);
      added ? put([b.pickmod]) : drop(b.pickmod);
      note("");
      if (added && !frame && tab !== "goals") offerMove(b.pickmod);
      panel.scrollTop = top;
      box.focus();
      box.select();
      used = true;
    }
    if (b.want) {
      lists[tab].set(lists[tab].get().filter((x) => x !== b.want));
      tab = openList = "goals";
      put([b.want]);
      note(`Moved ${b.want} to ${lists.goals.label}.`);
    }
    if (b.drop) {
      note("");
      undoable(`Removed ${b.drop}.`, () => drop(b.drop));
    }
    if (b.find) {
      modal.close();
      filters = { ...noFilters };
      scope = "all";
      $("#search").value = b.find;
      showView("courses");
      return restart();
    }
    if (b.must) {
      profile.must = profile.must.includes(b.must)
        ? profile.must.filter((x) => x !== b.must)
        : [...profile.must, b.must];
      save();
      draw();
    }
    if (b.fix != null) {
      target.closest("p").remove();
      if (b.fix) put([b.fix]);
    }
  };
  if (!frame) {
    $("#store").onclick = () => modal.close();
    $("#editAbout").onclick = () => setup.review();
  }
  if (!nus.courses.length)
    note("The NUS module list isn't loaded. Type full codes and press Enter.");
  draw();
  box.focus();
}
function hue(c) {
  if (!hues.has(c)) {
    const used = [...hues.values()];
    const times = (n) => used.filter((x) => x === n).length;
    hues.set(
      c,
      [0, 1, 2, 3, 4, 5, 6, 7].reduce((a, b) => (times(b) < times(a) ? b : a)),
    );
  }
  return hues.get(c);
}
function renderOverview(all) {
  const p = projection(all, state.maps, state.units, state.ratio);
  const missing = orderedTargets().filter(
    (code) => !all.some((c) => state.maps[c.code]?.includes(code)),
  );
  const mapped = all.filter((c) => state.maps[c.code]?.length).length;
  // The pack holds backups too, which add no units.
  const packed = packItems(all).filter(
    ({ c }) => state.maps[c.code]?.length || isElective(c),
  ).length;
  // A wanted module is not really covered until its prerequisites are met.
  const unchecked = goals.filter(
    (code) =>
      !missing.includes(code) &&
      byCode.has(code) &&
      !ready(assess(byCode.get(code), done)),
  );
  const lacking = unchecked.filter(
    (code) =>
      done.length && assess(byCode.get(code), done) === "Missing prerequisites",
  );
  // A course in the plan may cover one already, and only needs choosing.
  const offer = missing
    .map((code) => ({
      code,
      c: all.find((c) => candidates(c).some((m) => m.code === code)),
    }))
    .find((x) => x.c);
  const summary = goals.length
    ? `<button id="priorities"><b>${goals.length - missing.length}/${goals.length} modules you want have a match</b><small>${offer ? `${esc(offer.c.title)} may cover ${esc(offer.code)}. Choose it` : lacking.length ? "Missing prerequisites · " + esc(lacking.join(", ")) : unchecked.length ? "Check prerequisites · " + esc(unchecked.join(", ")) : missing.length ? "Still missing · " + esc(missing.map((x) => x + (profile.must.includes(x) ? " ★" : "")).join(", ")) : "In this plan · NUS still has to approve"} ›</small></button>`
    : `<button id="priorities"><b>Which NUS modules do you want to map?</b><small>Add them to track what's covered ›</small></button>`;
  // The headline counts every course, so choosing a match never lowers it.
  const units =
    mapped < all.length
      ? "About " +
        range(
          roughTotal({
            rows: p.rows.map((r) => ({
              ...r,
              target: "any",
              value: r.manual ? r.value : null,
            })),
          }),
        )
      : p.missing
        ? "About " + range(roughTotal(p))
        : (p.estimated ? "Estimated · " : p.total ? "Entered · " : "") +
          p.total;
  // The bar fills to the most units this plan could bring back.
  const most = Math.min(
    100,
    (100 * (+String(units).match(/\d+$/)?.[0] || 0)) / limit,
  );
  html(
    "#overview",
    summary +
      `<button id="credits"><b>${units} / ${limit} NUS units</b><span class="meter"><i style="width:${most}%"></i></span><small>${!mapped ? (all.length ? `If NUS counts ${all.length > 1 ? "them all" : "it"}. ${limit} is the most you can bring back` : "Courses count once you pick an NUS match") : p.missing || mapped < all.length ? (mapped < all.length ? `If all count. ${mapped} of ${all.length} matched so far, ${p.missing ? "about " + range(roughTotal(p)) : p.total} units` : "Rough guess, NUS decides") + (p.duplicates.length ? " · two courses map to the same module" : "") : p.over ? p.over + " over cap" : p.duplicates.length ? "Two courses map to the same module" : "Credit calculator"} ›</small></button>` +
      `<button id="packBtn"><b>Mapping pack</b><small>${packed ? packed + (packed > 1 ? " courses" : " course") + " ready to save as one PDF" : "Everything NUS asks for, in one PDF"} ›</small></button>`,
  );
  $("#packBtn").onclick = async (e) => {
    if (waiting) {
      e.currentTarget.querySelector("small").textContent = "Loading outlines…";
      await outlinesLoaded;
      if (!$("#packBtn")) return;
    }
    mappingPack(all);
  };
  $("#priorities").onclick = () =>
    offer ? details(offer.c, 2) : editProfile("goals");
  // On a phone the cards above come after every course, so the total repeats up here.
  html(
    "#unitsLine",
    `<b>${units} / ${limit} NUS units ›</b><span class="meter"><i style="width:${most}%"></i></span>`,
  );
  $("#credits").onclick = $("#unitsLine").onclick = () => creditDialog(all);
}
function creditDialog(all) {
  const units = { ...state.units },
    ratio = state.ratio || { zju: 1.6, nus: 2.5 };
  show(`<b>${esc(planName())}</b><h2>Credit calculator</h2>
 <p>Use the <a target="_blank" rel="noreferrer" href="https://myportal.nus.edu.sg/studentportal/academics/ug/">NUS SEP calculator ↗</a> for Zhejiang University. Enter the rounded NUS units for each ZJU course. Only courses with a chosen NUS match count.</p>
 <form id="calc">
 <label><input type="checkbox" id="scenario" ${state.ratio ? "checked" : ""}> Estimate missing values using my own ratio</label>
 <div id="ratioRow"><input id="zRate" aria-label="ZJU credits" type="number" min="0.01" max="100" step="0.01" value="${ratio.zju}" required> ZJU credits = <input id="nRate" aria-label="NUS units" type="number" min="0.01" max="100" step="0.01" value="${ratio.nus}" required> NUS units
 <p>Unofficial scenario. Each course rounds up separately. Entered values take precedence.</p><p id="math"></p></div>
 <div id="creditRows">${all.map((c) => `<label class="priorityRow"><span><strong>${esc(c.title)}</strong><small>${c.credit} ZJU · ${esc(state.maps[c.code]?.[0] || (bestMatch(c).m ? `Possible match ${bestMatch(c).m.code} · not counted until you choose it` : "No NUS match yet · counts only if NUS takes it as an elective"))}</small></span><span><input aria-label="Units for ${esc(c.code)}" data-credit="${esc(c.code)}" type="number" min="1" max="100" step="1" value="${units[c.code] ?? ""}" placeholder="—"> <small>NUS units</small></span></label>`).join("") || "<p>Add courses to this plan first.</p>"}</div>
 <div id="forecast" role="status"></div>
 <p>Approval, passing results and faculty adjustments still apply. You can bring back 24 units at most. <a href="https://www.science.nus.edu.sg/wp-content/uploads/2026/11/Credit-Transfer-Policy-for-students_20261111.pdf#page=8" target="_blank" rel="noreferrer">NUS policy, pp. 8–13 ↗</a></p>
 <button class="primary">Save calculator settings</button></form>`);
  const form = $("#calc");
  function update() {
    const use = $("#scenario").checked;
    $("#ratioRow").hidden = !use;
    $("#zRate").disabled = $("#nRate").disabled = !use;
    const r = use ? { zju: +$("#zRate").value, nus: +$("#nRate").value } : null;
    if (use && form.checkValidity())
      $("#math").textContent =
        "Example · 3 ZJU credits × " +
        (r.nus / r.zju).toFixed(4) +
        " ≈ " +
        ((3 * r.nus) / r.zju).toFixed(3) +
        " → " +
        Math.ceil((3 * r.nus) / r.zju - 1e-10) +
        " NUS units.";
    const fields = [...document.querySelectorAll("[data-credit]")];
    fields.forEach((el) => {
      if (el.value) units[el.dataset.credit] = +el.value;
      else delete units[el.dataset.credit];
    });
    const p = projection(all, state.maps, units, r);
    fields.forEach(
      (el, i) =>
        (el.placeholder =
          p.rows[i].value == null
            ? "~" + range(roughly(all[i].credit))
            : "~" + p.rows[i].value),
    );
    const unmatched = all.filter((c) => !state.maps[c.code]?.length).length;
    html(
      "#forecast",
      `<strong>${p.missing ? `About ${range(roughTotal(p))}` : `${p.estimated ? "Estimated" : "Entered"} · ${p.total}`} / ${limit} units</strong>${p.missing ? `${p.total ? `${p.total} entered, the rest is a rough guess. ` : "A rough guess. "}Enter NUS's own numbers above to replace it.` : p.over ? p.over + " units above the limit. Choose fewer transfers." : p.remaining ? (p.total ? p.remaining + " below the most NUS allows. You don't have to reach it." : "Nothing counts yet.") : "Exactly the limit."}${unmatched ? `<p>Leaves out ${unmatched} ${unmatched > 1 ? "courses" : "course"} with no NUS match chosen. About ${range(roughTotal({ rows: p.rows.map((r) => ({ ...r, target: "any" })) }))} if NUS took them all.</p>` : ""}${p.duplicates.length ? "<p>Matched twice, so not counted · " + esc(p.duplicates.join(", ")) + ". Choose one alternative in this plan.</p>" : ""}`,
    );
    return r;
  }
  form.oninput = update;
  update();
  form.onsubmit = (e) => {
    e.preventDefault();
    state.ratio = update();
    state.units = units;
    save();
    modal.close();
  };
}
setup.begin(
  !localStorage.getItem(key) &&
    !done.length &&
    !goals.length &&
    !profile.current.length,
);
