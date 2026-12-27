import { scale } from "./scale.mjs";
import { readSaved, savedNames, saving } from "./storage.mjs";
import { agreed } from "./first.mjs";
import {
  doneBefore,
  lastWorkedOn,
  tidyProfile,
  tidyShades,
  tidyState,
} from "./keep.mjs";
import { askToKeep, keeping } from "./keeppanel.mjs";
import { allUnits, projection, toUnits } from "./credits.mjs";
import { openCook } from "./builder.mjs";
import { cook, lastPeriod } from "./schedule.mjs";
import { backupsFor, openBackups } from "./backup.mjs";
import { describe, relink } from "./refresh.mjs";
import { leadsFor } from "./leads.mjs";
import { closestFinder } from "./closest.mjs";
import { matcher } from "./match.mjs";
import { busFor, tripText, trips } from "./travel.mjs";
import {
  syllabusDocx,
  syllabusEmail,
  syllabusHtml,
  syllabusLines,
} from "./syllabus.mjs";
import { allMappings, openHelper, passedFor, passedText } from "./edurec.mjs";
import { wantedStrip } from "./wanted.mjs";
import { sharing } from "./sharepanel.mjs";
import { privacy } from "./privacy.mjs";
import { drawIcons, icon, icons } from "./icons.mjs";
import { lookOf, makePaint, recolour } from "./paint.mjs";
import {
  degreeOptions,
  onboarding,
  places as homes,
  years,
} from "./onboard.mjs";
import {
  degreeCodes,
  faculties,
  mappingAnswer,
  nearDepartments,
} from "./degrees.mjs";
import { quickTour } from "./tour.mjs";
import { pdfText, Unreadable } from "./pdf.mjs";
import {
  partOf,
  normalize,
  readRule,
  assess,
  linkVersions,
  ready,
  related,
  topic,
  plainLanguage,
  closest,
} from "./requirements.mjs";
import { modWindow } from "./modinfo.mjs";
import {
  days,
  terms,
  starts,
  clock,
  timeText,
  usefulness,
  campusLabels,
  campusNames,
  campusZh,
  shadeCampus,
  roomsAt,
  campusOf,
  cityOf,
  classMatches,
  clash,
  completed,
  matches,
  fitting,
  readCodes,
  readTranscript,
  findModules,
  correct,
  vocabulary,
  understand,
  parseTime,
  termOf,
  holds,
  withCampusZh,
} from "./core.mjs";
import { week, zjuPeriods } from "./week.mjs";
import { makeSwitcher, optionsFor } from "./switcher.mjs";
import { openSemester, semester } from "./semesters.mjs";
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
// The open windows, the last on top. What is looked up is looked for there first.
const stack = [];
const $ = (s) =>
  stack.at(-1)?.el.querySelector(s) || document.querySelector(s);
// The buttons in a list that do the same as this one.
function alike(was, list) {
  const same = Object.entries(was.dataset).map(([k, v]) => {
    const name = k.replace(/[A-Z]/g, (x) => "-" + x.toLowerCase());
    return `[data-${name}="${CSS.escape(v)}"]`;
  });
  const byId = was.id && list.find((x) => x.id === was.id);
  if (byId) return [byId];
  return same.length ? list.filter((x) => x.matches(same.join(""))) : [];
}
// Its place among them, noted before a redraw. A course has one block for each class
// in the week, and they are all alike.
const nth = (was, list) => alike(was, list).indexOf(was);
function twin(was, list, n) {
  const all = alike(was, list);
  return all[n] || all[0];
}
const controls = (box) => [
  ...box.querySelectorAll("button,input,select,summary,a[href]"),
];
// Redraw part of the page. Whoever works by keyboard stays on the button they
// pressed, or on the one that took its place.
function html(where, content) {
  const box = where.nodeType ? where : $(where),
    was = document.activeElement,
    old = was === box ? [] : controls(box),
    at = old.indexOf(was),
    n = at < 0 ? 0 : nth(was, old);
  box.innerHTML = icons(content);
  if (at < 0) return;
  const now = controls(box);
  const next =
    twin(was, now, n) ||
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
// Files that exist but could not be downloaded. A file that isn't there gives null.
const unreachable = new Set();
async function json(name) {
  for (const wait of [800, 0]) {
    try {
      const res = await fetch(name + ".json");
      if (res.ok) return await res.json();
      if (res.status < 500 && res.status !== 429) return null;
    } catch (e) {
      // The student's own list can be damaged. The shared one still works.
      if (e instanceof SyntaxError && name.endsWith("local")) return null;
    }
    if (wait) await new Promise((done) => setTimeout(done, wait));
  }
  unreachable.add(name);
  return null;
}
const saved = new Map();
const read = (name) => {
  if (!saved.has(name))
    saved.set(name, json(name));
  return saved.get(name);
};
// The modules to map keep their room while everything loads.
html(
  "#wantList",
  "<li></li>".repeat(completed(localStorage.getItem("targets") || "").length),
);
// Start every download at once. Each is awaited where it is needed.
for (const name of ["pilot", "semesters/index", "config", "nus", "trees"])
  read(name);
const pilot = await read("pilot");
const semesters = (await read("semesters/index")) || [];
// Someone who never chose a semester stays on the one they worked on when the list
// gets a newer one. Otherwise their schedules would seem to be gone.
if (!localStorage.getItem("semester")) {
  const id = lastWorkedOn(savedNames(), (name) => localStorage.getItem(name));
  if (id) localStorage.setItem("semester", id);
}
const opened = await openSemester(
  semesters,
  localStorage.getItem("semester"),
  read,
);
document.body.dataset.semester = opened.id;
// Without courses, the page says which semester has some.
const stocked = opened.data ? opened : await openSemester(semesters, "", read);
const { repo, chat: pageChat } = (await read("config")) || {};
// A semester nobody has collected yet opens with no courses.
const data = opened.data || { ...semester(opened.id), courses: [] };
const nus = (await read("nus")) || { courses: [] };
const trees = (await read("trees")) || {};
const bus = await json("bus");
// Without the course list the page would open another semester or none at all, and
// saved schedules would look as if their courses were gone. So stop before that.
if ([...unreachable].some((x) => !["config", "trees", "bus"].includes(x))) {
  html(
    "#results",
    '<div class="empty" role="alert"><h3>Couldn\'t load the courses</h3><p>Check your internet connection. Everything you saved is still here.</p><button id="again" class="primary">Try again</button></div>',
  );
  $("#again").onclick = () => location.reload();
  throw Error("Couldn't download " + [...unreachable].join(", "));
}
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
  // The app's old name. Changing it would lose every saved plan.
  "crossing-" +
  data.year +
  data.semester +
  (data === pilot ? "-pilot" : "-local");
let state = readSaved(key, tidyState);
// A semester that is over leaves the list. Mappings a student kept there move to
// the one that opens instead. NUS modules are shared by every semester already.
{
  const was = localStorage.getItem("semester"),
    past = was && was !== opened.id && semester(was);
  if (past) {
    const old = readSaved(
      `crossing-${past.year}${past.semester}-local`,
      tidyState,
    );
    for (const name of ["maps", "progress", "passed"])
      state[name] = { ...old[name], ...state[name] };
    const have = new Set(state.mappings.map((x) => JSON.stringify(x)));
    state.mappings.push(
      ...old.mappings.filter((x) => !have.has(JSON.stringify(x))),
    );
    localStorage.setItem(key, JSON.stringify(state));
    localStorage.setItem("semester", opened.id);
  }
}
let strip;
let goals = completed(localStorage.getItem("targets") || ""),
  scope = "all";
const storedProfile = () => readSaved("nusProfile", tidyProfile);
let profile = storedProfile();
// Mods being taken used to have a list of their own. They count as done before exchange.
function storedDone() {
  const all = doneBefore(localStorage.getItem("completed"), profile);
  delete profile.current;
  return all;
}
// Each campus has its own colour, and each course there its own shade. Courses on
// screen together never share a shade while there are shades left.
const shadeCount = (campus) =>
  campus === "zijingang" || campus === "yuquan" ? 8 : 6;
const shades = new Map(
  Object.entries(tidyShades(localStorage.getItem("shades"))),
);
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
    [...done, ...goals, ...degreeCodes(profile.about)].map(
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
let closestTo, likeness, closeCourses;
// The NUS descriptions come after the first courses are on screen. An older
// nus.json holds them itself.
(async () => {
  const { year, about } = (await read("nusabout")) || {};
  if (year !== nus.year) return;
  for (const m of nus.courses) m.description ??= about[m.code];
  closestTo = likeness = closeCourses = undefined;
})();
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
// How likely a match is: "strong" or "possible".
const strength = (c, m) =>
  (likeness ??= matcher(nus.courses.filter(mappable), outline)).strength(c, m);
const PREREQUISITES = {
  "Codes met": "met",
  "No prerequisites listed": "none",
  "Missing prerequisites": "missing",
  "Already completed": "completed",
};
// The mapping the course card shows, as data for the chat. Null means none was
// found. plain leaves out everything the student saved. module asks about one
// NUS module instead of the best one.
function match(c, { plain = false, module } = {}) {
  if (plain) {
    candidates(c);
    const m =
      byCode.get(module) || suggestions.get(c.code).find((x) => suits(c, x));
    if (!m) return null;
    const { code, title, units } = m;
    return { code, title, units, how: strength(c, m) };
  }
  const chosen = state.maps[c.code]?.[0],
    code = module || chosen,
    m = code ? byCode.get(code) || { code } : bestMatch(c).m;
  if (!m) return null;
  return {
    code: m.code,
    title: m.title || "",
    units: m.units,
    how:
      m.code === chosen
        ? "chosen"
        : byCode.has(m.code)
          ? strength(c, m)
          : "possible",
    wanted: goals.includes(m.code),
    prerequisites:
      !done.length && (m.rule || m.prerequisite)
        ? "check"
        : PREREQUISITES[assess(m, done)] || "check",
  };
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
      (status === "Already completed" ? "Already done" : status),
  );
}
// The NUS module a course is like. Nothing shows when there is none, and the
// EduRec helper says that NUS decides.
// The chat passes the match it answered with, so its card says the same.
function mappingRow(c, always, said) {
  const code = state.maps[c.code]?.[0];
  const { wanted, m: best } = bestMatch(c);
  const m = code
    ? byCode.get(code) || { code }
    : said === undefined
      ? best
      : said && (byCode.get(said.code) || said);
  if (!m)
    return always
      ? `<button class="association" data-assoc="${c.i}" title="No NUS module has a similar title. Press to look for one yourself"><span>Mapping:</span>No mapping found</button>`
      : "";
  const status = done.length && byCode.has(m.code) ? assess(m, done) : "";
  return `<button class="association ${code ? "mapped" : ""}" data-assoc="${c.i}" title="${code ? "The NUS module you chose" : "A similar title. You have not chosen it"}"><span>${code ? "✓ " : ""}Mapping:</span><strong>${esc(m.code)}${m.title ? " · " + esc(m.title) : ""}</strong>${!code && said?.how === "possible" ? badge("warn", "Possible", "Only the titles are alike") : !code && said?.how === "close" ? badge("want", "Suggestion", "It teaches something similar. Nobody has approved it") : ""}${!code && wanted === m ? `<span class="badge want">${icon("want")}Want to map</span>` : ""}${status === "Missing prerequisites" ? badge("bad", "✕ Prerequisites") : ""}</button>`;
}
// An NUS module as a card. It looks the same in the course window and in the plan.
function modCard(m, { open, act, note = "" }) {
  const must = profile.must.includes(m.code);
  const flag = (name, label) =>
    `<span class="flag" title="${label}">${icon(name)}<span class="unseen">${label}</span></span>`;
  return `<div class="modCard" data-mod="${esc(m.code)}"><button class="link" ${open}><b>${esc(m.code)}</b> ${esc(m.title || "")}</button><small>${goals.includes(m.code) ? flag("want", "You want to map this") : ""}${must ? flag("starred", "Must have") : ""}${byCode.has(m.code) ? fitBadge(m) : ""}${note}</small>${act}</div>`;
}
const unmapBtn = (c, code) =>
  `<button class="tool" data-unmap="${c.i}" aria-label="Take out ${esc(code)}" title="Take out">×</button>`;
// The mapping of a course in the plan. Pressing it opens the full choice.
function mappingSlot(c) {
  const code = state.maps[c.code]?.[0],
    { m } = bestMatch(c),
    open = `data-assoc="${c.i}"`;
  return code
    ? modCard(byCode.get(code) || { code }, { open, act: unmapBtn(c, code) })
    : `<button class="modCard empty" ${open}><b>Pick a mapping${icon("search")}</b>${m ? `<small>${esc(m.code)} may fit</small>` : ""}</button>`;
}
// Who ZJU says a class is for, when that may leave the student out.
const otherYear = (s) => !forYear(s.audience, profile.about.year);
function audienceTag(s) {
  const note = audience(s.audience);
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
// Courses in the plan that share a time with this class.
function clashNote(c, s, leaving = c) {
  const others = courses.filter((x) => x !== c && x !== leaving && selected(x));
  const hit = others.filter((x) => clash(section(x), s));
  if (hit.length)
    return badge("bad", "✕ Clashes with " + hit.map((x) => x.title).join(", "));
  const trip = stranded(
    c,
    s,
    others.map((x) => ({ course: x, section: section(x) })),
  );
  return trip
    ? badge(
        "bad",
        `✕ No bus in time on ${days[trip.day]} for ${(trip.after === c ? trip.before : trip.after).title}`,
      )
    : "";
}
// One class the student can press to put in the plan, with when and who.
// spareOf is the course this one would stand in for, when choosing for a backup.
function classRow(c, i, spareOf) {
  const s = section(c, i),
    on = !spareOf && selected(c) && picked()[c.code] === i,
    [icon, does] = spareOf
      ? ["+", "Use this class as the backup"]
      : on
        ? ["✓", "In your schedule. Press to remove"]
        : selected(c)
          ? ["⇄", "Switch to this class"]
          : ["+", "Add this class"];
  return `<button class="classRow ${on ? "on" : ""}" ${spareOf ? `data-sparetime="${spareOf.i}"` : `data-take="${c.i}"`} data-class="${i}" aria-pressed="${on}" title="${does}"><span class="does"><span aria-hidden="true">${icon}</span><span class="unseen">${does}</span></span>${aboutClass(c, s, spareOf)}</button>`;
}
function aboutClass(c, s, spareOf) {
  const about = [
    s.own && "Time you added",
    s.teacher && s.teacher.split(/[;；]/).join(", "),
  ].filter(Boolean);
  return `${whenLines(s)}<small>${factsOf(s)}<span class="who">${esc(about.join(" · "))}</span></small>${clashNote(c, s, spareOf)}${audienceTag(s)}`;
}
// The other classes of a course in the plan, or of its backup.
const otherTimes = (c, now, spareOf) =>
  classOrder(c).filter(
    (i) => i !== now && !(spareOf === c && i === picked()[c.code]),
  );
function changeTime(c, now, spareOf) {
  const { length } = otherTimes(c, now, spareOf);
  return length
    ? `<button class="change" data-change="${(spareOf || c).i}" ${spareOf ? "data-spare" : ""} aria-haspopup="dialog" title="${length} other class ${length === 1 ? "time" : "times"}">Change time (${length})</button>`
    : "";
}
// A window like the one for backups, so nothing on the page moves.
function openTimes(course, forSpare) {
  const spare = forSpare && state.backups[course.code],
    c = spare ? zjuCode.get(spare.code) : course,
    now = spare ? spare.section : picked()[c.code],
    spareOf = spare ? course : undefined,
    rest = otherTimes(c, now, spareOf);
  show(`<div id="times"><h2>Change time</h2><p><b>${esc(c.title)}</b>${c.zh === c.title ? "" : ` <span lang="zh">${esc(c.zh)}</span>`}</p>
  <h3>${spare ? "Backup now" : "Your class now"}</h3><div class="classRow on"><span class="does" aria-hidden="true">✓</span>${aboutClass(c, section(c, now), spareOf)}</div>
  <h3>${rest.length} other ${rest.length === 1 ? "time" : "times"}</h3><div class="timeList">${rest.map((i) => classRow(c, i, spareOf)).join("")}</div></div>`);
}
// Courses whose classes are all shown in the list.
const unfolded = new Set();
function classRows(c, first) {
  if (!sectionsOf(c).length) return classRow(c, picked()[c.code] ?? 0);
  // The chat puts the class it means first, and shows fewer.
  const chat = first != null,
    order = classOrder(c);
  if (chat) order.unshift(...order.splice(order.indexOf(first), 1));
  // Three fit without a button. Beyond that, two and a button take the same room.
  const all = unfolded.has(c.code) || order.length < (chat ? 2 : 4);
  const some = order.slice(0, chat ? 1 : 2);
  // Folding never hides the class in the plan.
  if (selected(c) && !some.includes(picked()[c.code]))
    some[some.length > 1 ? 1 : some.length] = picked()[c.code];
  return (
    (all ? order : some).map((i) => classRow(c, i)).join("") +
    (order.length < (chat ? 2 : 4) || (!all && some.length === order.length)
      ? ""
      : `<button class="showMore" data-unfold="${c.i}" aria-expanded="${all}">${all ? "Show fewer classes" : `Show ${order.length - some.length} more ${order.length - some.length === 1 ? "class" : "classes"}`}${icon("down")}</button>`)
  );
}
// A course's name, which opens more about it. The i says so and always follows the
// last word, also when the name takes two lines.
// The i comes after the whole name, the Chinese one included.
const nameOf = (c) => {
  const both = c.zh !== c.title;
  const words = (both ? c.zh : c.title).split(" "),
    last = words.pop();
  const end = `${esc(words.join(" "))} <span class="last">${esc(last)}${icon("info")}</span>`;
  return `<button class="link name" data-open="${c.i}" title="Outline, mapping and class times"><span>${both ? esc(c.title) : end}</span>${both ? ` <span lang="zh">${end}</span>` : ""}</button>`;
};
// Saving is for later. A must-have stays in every schedule we suggest. They are apart,
// and neither one ever sets the other.
function saveButton(c) {
  const saved = state.short.includes(c.code);
  return `<button class="save" data-save="${c.i}" aria-pressed="${saved}" title="${saved ? "Saved. Press to remove" : "Save for later"}" aria-label="Save ${esc(c.title)} for later">${icon(saved ? "saved" : "save")}</button>`;
}
function mustButton(c) {
  const held = state.locked.includes(c.code);
  return `<button class="must" data-hold="${esc(c.code)}" aria-pressed="${held}" aria-label="${esc(c.title)} is a must-have" title="Must have. Every schedule we suggest keeps it">${held ? "★" : "☆"}</button>`;
}
// The rest is only for the chat: the class it means, why it suits and places left.
function card(c, { first, note, left, mapping } = {}) {
  const place = departments[c.department] || c.department;
  return `<div class="course finderRow ${selected(c) ? "chosen" : ""}" data-row="${c.i}">${nameOf(c)}
 <div class="actions">${saveButton(c)}</div>
 <small class="meta"><b>${esc(c.code)}</b> · ${c.credit} credits${place ? " · " + esc(place) : ""}</small>
 ${note ? `<p class="note">${esc(note)}</p>` : ""}${c.requires || left < 6 ? `<div class="badges">${c.requires ? badge("warn", "Has ZJU prerequisites") : ""}${left === 0 ? badge("bad", "✕ Full when last checked") : left < 6 ? badge("warn", left + (left === 1 ? " place left" : " places left")) : ""}</div>` : ""}
 <div class="classes">${classRows(c, first)}</div>
 ${mappingRow(c, first != null, mapping)}</div>`;
}
// The same card for the chat. It follows the plan, so a class pressed anywhere
// shows as picked and new clashes are marked. It always says what it maps to.
const live = new Map();
export function courseCard(c, first = 0, { note = "", left, mapping } = {}) {
  const box = document.createElement("div");
  const draw = () =>
    html(box, card(c, { first, note, left: left ?? undefined, mapping }));
  live.set(box, draw);
  draw();
  return box;
}
function redrawLive() {
  for (const [box, draw] of live)
    if (box.isConnected) draw();
    else live.delete(box);
}
// What a course maps to, in words.
export function mappingText(c, said) {
  const chosen = state.maps[c.code]?.[0];
  if (chosen || !said)
    return chosen ? "Mapping: " + chosen : "No mapping found";
  return `Mapping: ${said.code}${{ possible: " (possible)", close: " (suggestion)" }[said.how] || ""}`;
}
const outline = (c) => state.outlines[c.code] || c.outline || "";
let done = storedDone(),
  term = data.semester[0];
const picked = () => state.picked;
const selected = (c) => Object.hasOwn(picked(), c.code);
function section(c, index = picked()[c.code] ?? 0) {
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
// Terms are always shown in Chinese. The English is for hover and screen readers.
const termName = (t) => [...t].map((k) => terms[k]).join(" + ");
// Most students live in Hangzhou, so that is the guess until they say.
const away = (s) =>
  !!campusOf(s) && cityOf(campusOf(s)) !== cityOf(profile.about.campus);
const campus = (s) =>
  campusOf(s)
    ? ` · ${campusLabels[campusOf(s)]} campus${away(s) ? ", in another city" : ""}`
    : "";
const when = (s) =>
  s.meetings
    .map(
      (m) =>
        `${termOf(m, s) === s.term ? "" : m.term + " "}${days[m.day]} ${timeText(m)}`,
    )
    .join("; ") ||
  (s.raw && s.raw + " · can't check clashes") ||
  "No time listed, can't check clashes";
// The same with one line for each meeting: day, clock, period and place. What all of
// them share, such as the half and the language, comes once below in factsOf().
const whenLines = (s) =>
  s.meetings
    .map((m, i) => {
      // One day is named once, however many times the class meets on it.
      const again = s.meetings[i - 1]?.day === m.day;
      const only = [
        m.weeks &&
          `<span title="${m.weeks} weeks"><span lang="zh" aria-hidden="true">${m.weeks === "odd" ? "单周" : "双周"}</span><span class="unseen">${m.weeks} weeks</span></span>`,
        termOf(m, s) === s.term ? "" : m.term,
      ].filter(Boolean);
      const rooms = roomsAt(s, m).join("; "),
        at = campusOf({ room: rooms || s.room }),
        zh = campusZh(at);
      const place = zh
        ? `<span class="pin" lang="zh" title="${esc([campusLabels[at] + " campus", rooms].filter(Boolean).join(" · "))}">${icon("place")}${zh}<span class="room"> ${esc(
            rooms
              .split("; ")
              .map((x) => x.replace(zh, ""))
              .join("; "),
          )}</span></span>`
        : rooms
          ? `<span class="pin" lang="zh">${icon("place")}${esc(rooms)}</span>`
          : "";
      return `<span class="meet"><b class="${again ? "again" : ""}">${days[m.day]}</b><strong>${clock(m)}</strong>${zjuPeriods(m)}${place}${only.map((x) => `<em>${x}</em>`).join("")}</span>`;
    })
    .join("") ||
  `<span class="meet none">${s.raw ? esc(s.raw) : "No time listed"}${badge("warn", "? Can't check clashes")}</span>`;
// ZJU repeats the room for every meeting, so each is said once.
const roomOf = (s) =>
  [...new Set((s.room || "").split(/[;；]\s*/).filter(Boolean))].join("; ");
// A class away from the student's city, or one with no listed time, still says where.
const whereText = (s) =>
  campusOf(s)
    ? `<span class="pin" title="${campusLabels[campusOf(s)]} campus">${icon("place")}<span lang="zh">${campusZh(campusOf(s))}</span>${away(s) ? " · another city" : ""}</span>`
    : "";
const factsOf = (s) =>
  `${away(s) || !s.meetings.length ? whereText(s) : ""}<span class="half" lang="zh" title="${termName(s.term)}">${icon("term")}${s.term}<span class="unseen" lang="en"> ${termName(s.term)}</span></span>${spoken(s)}`;
const planName = (i = state.active) => state.names[i] || "Schedule " + (i + 1);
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
function classScores(c) {
  const open = openClasses(c);
  const home = profile.about.campus;
  return sectionsOf(c).map(
    (s, i) =>
      // A class meant for other students comes last, even when it fits.
      (({ closed: -8, ask: -1.5 })[audience(s.audience)?.level] || 0) +
      (open.includes(i) ? 4 : 0) +
      // A class they can't follow is worse than a clash, which is easy to see.
      (classMatches(s, filters) ? 5 : 0) +
      (unmarked([s]) ? 0 : 1) +
      (home && campusOf(s) === home ? 1 : 0) -
      (away(s) ? 8 : 0),
  );
}
function classOrder(c) {
  const scores = classScores(c);
  return [...scores.keys()].sort((a, b) => scores[b] - scores[a] || a - b);
}
const classFor = (c) => classOrder(c)[0] ?? 0;
// Classes of this course that do not clash with the rest of the current plan.
const zjuCode = new Map(courses.map((c) => [c.code, c]));
// A newer course list may have moved the classes this student saved. An empty list
// says nothing about them.
if (courses.length) {
  const news = relink(state, zjuCode);
  state.news = [
    ...state.news.filter((x) => !news.some((n) => n.code === x.code)),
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
    : 'This list has no Haining 海宁 classes. Haining is another city, so ask your exchange coordinator for its course list. <button class="text" data-guide-ask="haining">Haining or Hangzhou?</button>';
// What a student living outside Hangzhou should know about this list.
function outside() {
  if (profile.about.campus === "haining") return noHaining();
  const n = courses.filter((c) =>
    c.sections.some((s) => campusOf(s) === "zhoushan"),
  ).length;
  return profile.about.campus === "zhoushan"
    ? `Only ${n} courses here have classes at Zhoushan 舟山. The rest are in other cities. <button class="text" data-campus="zhoushan">See the ${n} at Zhoushan</button>`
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
  if (real) return render();
  state.marks = describe(state, zjuCode);
  localStorage.setItem(key, JSON.stringify(state));
  localStorage.setItem("completed", done.join(" "));
  localStorage.setItem("targets", goals.join(" "));
  localStorage.setItem("nusProfile", JSON.stringify(profile));
  seen = stored();
  render();
  if (Object.keys(state.picked).length) askToKeep();
}
const shared = [key, "completed", "targets", "nusProfile"];
const stored = () => shared.map((name) => localStorage.getItem(name)).join("\n");
let seen = stored();
// Another tab saved. Take its changes in, or this tab's next save would undo them.
// This tab stays on the plan it shows, so two tabs can compare two plans.
window.addEventListener("storage", (e) => {
  if (shared.includes(e.key)) catchUp();
});
// A tab the browser had put to sleep hears nothing, so it looks when it is back.
for (const [where, name] of [
  [window, "pageshow"],
  [document, "visibilitychange"],
])
  where.addEventListener(name, () => {
    if (!document.hidden && stored() !== seen) catchUp();
  });
function catchUp() {
  if (real) real.changed = true;
  else takeStored();
}
function takeStored() {
  seen = stored();
  try {
    // Nothing yet when the other tab has another semester open.
    const text = localStorage.getItem(key);
    if (text) {
      const next = tidyState(JSON.parse(text)),
        here = next.names.indexOf(planName());
      state = next;
      if (here >= 0) state.active = here;
      state.picked = state.plans[state.active];
    }
  } catch {
    // What this tab holds is better than something damaged.
  }
  goals = completed(localStorage.getItem("targets") || "");
  profile = storedProfile();
  done = storedDone();
  // An undo from before that change would wipe it out.
  $("#toast")?.remove();
  render();
}
// Runs a change that takes something away, then offers to put it back.
function undoable(message, change) {
  paint.close();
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
// The student's own work while the quick tour or a rehearsal borrows the page,
// otherwise nothing.
let real = null;
let toastTimer;
// Say once that adding is not enrolling, wherever the first course is added.
function tellPlanOnly() {
  // The note at the bottom of a computer screen already says it.
  if (
    real ||
    localStorage.getItem("toldPlanOnly") ||
    $("#planOnly").checkVisibility()
  )
    return;
  localStorage.setItem("toldPlanOnly", "1");
  toast(
    `Added to ${planName()}. It's only a draft. You still enrol on ZJU's own site.`,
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
  toastTimer = setTimeout(() => box.remove(), undo ? 15000 : 7000);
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
const looked = (() => {
  try {
    return JSON.parse(sessionStorage.getItem("looked")) || {};
  } catch {
    return {};
  }
})();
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
      scope !== "ready" ||
      state.maps[c.code]?.length ||
      suggested(c).length ||
      wantedMatch(c)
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
        usefulness(c, sectionsOf(c), false) +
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
const languages = {
  全外文: "全外文 · Foreign language",
  双语: "双语 · Bilingual",
};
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
// ZJU's own mark for the teaching language. A class without one shows nothing.
function spoken(s) {
  const v = Object.keys(languages).find((k) => s.teachingMode?.includes(k));
  return v
    ? `<span class="badge ${v === "双语" ? "info" : "good"}" lang="zh" title="${esc(languageNote[v])}">${v}</span>`
    : "";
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
  term: ["Any term", (v) => (v.length > 1 ? "All of " : "Only ") + v],
  campus: ["Any campus", (v) => campusLabels[v] + " campus"],
  type: ["Any course type", kind],
  language: [
    "Any language",
    (v) => (v === "either" ? "全外文 or 双语" : languages[v]),
  ],
};
const switches = {
  fits: "Fits my schedule",
  free: "No ZJU prerequisites",
  timed: "Has class times",
  outline: "Has a course outline",
  wanted: "Matches a module I want",
};
// One press each, beside the search box. The rest are behind More filters.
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
    `<div class="quicks">${Object.entries(quick)
      .filter(([k, [v]]) => k === "fits" || options[k].includes(v))
      .map(
        ([k, [, label]]) =>
          `<button data-quick="${k}" aria-pressed="false">${esc(label())}</button>`,
      )
      .join(
        "",
      )}</div><button id="moreBtn" aria-expanded="${!$("#filterBox").hidden}" aria-controls="filterBox"></button>`,
  );
  html(
    "#filterBox",
    `<div class="line"><h3>Filters</h3><button class="text" data-clear="all">Clear filters</button></div>
    ${options.department.length > 1 ? '<label>Department<input id="deptSearch" type="search" placeholder="Type to find a department" autocomplete="off"></label><div id="deptList" role="group" aria-label="Departments"></div>' : ""}
    <div class="filterGrid">${["language", "campus", "day", "time", "credits", "term", "type"].map(select).join("")}</div>
    <div class="chips">${["free", "timed", "outline", "wanted"].map((k) => `<button data-switch="${k}" aria-pressed="false">${switches[k]}</button>`).join("")}</div>
    <div class="filterEnd"><button id="showResults" class="primary" data-shut></button></div>`,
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
      ? `<p>To keep ${days_} free, pick courses you like, then press <b>Cook schedules</b>.</p>`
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
    return `<div class="empty"><p>No “${esc(text.trim())}” course matches an NUS module you want or can take now.</p><button data-scope="all">See ${elsewhere.toLocaleString("en")} in All courses</button></div>`;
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
      ? `<p>A course with no mapping may still <button class="text" data-guide-ask="mapping-elective">count as an elective</button>. <button class="text" data-guide-ask="${mappingAnswer(profile.about)}">See the rules for you</button></p>`
      : ""
  }</div>`;
}
function list() {
  redrawLive();
  const text = $("#search").value;
  if (!real)
    sessionStorage.setItem("looked", JSON.stringify({ filters, text }));
  document
    .querySelectorAll("[data-scope]")
    .forEach((b) => b.setAttribute("aria-pressed", scope === b.dataset.scope));
  html(
    '[data-scope="short"]',
    icon("save") +
      (state.short.length ? `Saved (${state.short.length})` : "Saved"),
  );
  // The course window follows a press of its own bookmark or star.
  for (const keeps of document.querySelectorAll("dialog .keeps"))
    html(keeps.lastElementChild, keepsOf(courses[keeps.dataset.of]));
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
  html(
    "#moreBtn",
    `More filters${chips.length ? ` (${chips.length})` : ""} ${icon("filter")}`,
  );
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
  const hint = (
    (scope === "ready"
      ? done.length
        ? "ZJU courses with a title like an NUS module you want or can take."
        : 'These match by title only. <button class="text" data-profile="done">Add your NUS modules</button> to check prerequisites.'
      : scope === "short" && !state.short.length
        ? `Press ${icon("save")} on a course to save it for later. Saving does not add it to a schedule.`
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
      ? ` ${unchecked} in your schedule ${unchecked > 1 ? "have" : "has"} no time, so we can't check for clashes with ${unchecked > 1 ? "them" : "it"}.`
      : "") +
    (filters.language
      ? " ZJU often leaves the language blank. Ask the department to be sure."
      : "")
  ).trim();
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
  const partial =
    data !== pilot && !missing
      ? ""
      : missing ||
        `This is a small sample of ${courses.length} ZJU courses, so most departments are missing.`;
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
  // Only cards near the screen are drawn, and a new card has a guessed height until
  // then. Keeping the old heights keeps the student's place in the list. A card that
  // now says something else is drawn at once, so its new height is known.
  const size = scale();
  const old = new Map(
    [...document.querySelectorAll("#results [data-row]")].map((row) => [
      row.dataset.row,
      { height: row.getBoundingClientRect().height / size, text: row.textContent },
    ]),
  );
  html(
    "#results",
    // Notes scroll with the courses, so a search never moves the page.
    (partial ? `<p id="partial">${partial}</p>` : "") +
      (hint ? `<p id="hint">${hint}</p>` : "") +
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
        ? `<button id="more" class="showMore">Show more courses (${(items.length - shown).toLocaleString("en")} left)${icon("down")}</button>`
        : "") +
      // The line above already says how to save the first course.
      (scope === "short" && !state.short.length ? "" : empty),
  );
  for (const row of document.querySelectorAll("#results [data-row]"))
    if (old.has(row.dataset.row)) {
      const { height, text } = old.get(row.dataset.row);
      if (text !== row.textContent) row.style.contentVisibility = "visible";
      // Without the card's own padding and border, 14 px and 1 px on each side.
      else row.style.containIntrinsicHeight = `auto ${height - 30}px`;
    }
  if (!courses.length)
    html(
      "#results",
      `<div class="empty"><h3>No ZJU courses for <span lang="zh">${esc(semester(opened.id).name)}</span> yet</h3>${stocked.data ? `<p>To see <span lang="zh">${esc(semester(stocked.id).name)}</span> instead, open <b>My profile</b> and change <b>Exchange semester</b>.</p><button class="primary" data-semester>Change it in My profile</button>` : ""}<p>Nobody has added this semester yet. One student with a ZJU login can collect it for everyone. The steps are in ${repo ? `<a href="https://github.com/${esc(repo)}/blob/main/docs/semesters.md" target="_blank" rel="noopener">the semester guide</a>` : "<b>docs/semesters.md</b>, which comes with the app"}.</p></div>`,
    );
  if ($("#more"))
    $("#more").onclick = (e) => {
      // The browser keeps a focused button in place, which would skip the new cards.
      e.currentTarget.blur();
      const first = shown;
      shown += 40;
      list();
      document
        .querySelectorAll("#results [data-row]")
        [first]?.querySelector("button")
        .focus({ preventScroll: true });
    };
}
const troubles = {
  copy: "Some of your saved work was damaged, so this is the last good copy. Check that nothing is missing.",
  empty:
    "Some of your saved work was damaged and couldn't be opened. If you have a backup, open it in My profile.",
};
// What was just pressed in the course list. Adding a class can put a clash on cards
// above it, which must not push it away from the student's finger.
let pressed;
document.addEventListener(
  "click",
  (e) => {
    const list = $("#results"),
      row = e.target.closest("#results [data-row]");
    pressed = row && {
      row: row.dataset.row,
      class: e.target.closest(".classRow")?.dataset.class,
    };
    // Undo is pressed outside the list, so what the student sees first stays.
    if (!row && e.target.closest("#toast")) {
      const from = Math.max(0, list.getBoundingClientRect().top);
      const first = [...list.querySelectorAll("[data-row]")].find(
        (x) => x.getBoundingClientRect().bottom > from,
      );
      pressed = first && { row: first.dataset.row };
    }
    setTimeout(() => (pressed = null));
  },
  true,
);
function whereIs(it) {
  const card = it && $(`#results [data-row="${it.row}"]`);
  const at = card?.querySelector(`.classRow[data-class="${it.class}"]`) || card;
  return at?.checkVisibility() ? at.getBoundingClientRect().top : null;
}
const render = () => inPlace(draw);
function inPlace(change) {
  const it = pressed,
    before = whereIs(it);
  change();
  const moved = before === null ? 0 : (whereIs(it) ?? before) - before;
  if (!moved) return;
  if (small.matches) scrollBy(0, moved);
  else $("#results").scrollBy(0, moved / scale());
}
function draw() {
  list();
  html(
    "#plan",
    state.plans
      .map(
        (plan, i) =>
          `<span class="tab"><button data-plan="${i}" aria-pressed="${i === state.active}" title="${esc(planName(i))}"><span>${esc(planName(i))}</span> <small>(${Object.keys(plan).length})</small></button><button class="gear" data-gear="${i}" aria-haspopup="true" aria-controls="planMenu" aria-label="Settings for ${esc(planName(i))}" title="Rename, copy, share or delete">${icon("gear")}</button></span>`,
      )
      .join(""),
  );
  $("#build").disabled = !courses.length;
  $("#dropPlan").disabled = state.plans.length < 2;
  $("#dropPlan").title =
    state.plans.length < 2 ? "This is your only schedule" : "";
  $("#year").textContent = semesterDates || data.year;
  const all = courses.filter(selected),
    active = all.filter((c) => section(c).term.includes(term)),
    unknown = all.filter((c) => !section(c).meetings.length);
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
          `<button data-term="${t}" title="${terms[t]}" aria-pressed="${term === t}"><span lang="zh">${t}</span><span class="unseen"> ${terms[t]}</span>${count(t)}</button>`,
      )
      .join(""),
  );
  $('#views [data-view="week"]').textContent = "Schedule (" + all.length + ")";
  $("#stats").textContent =
    all.length +
    (all.length === 1 ? " course   ·   " : " courses   ·   ") +
    all.reduce((n, c) => n + c.credit, 0) +
    " ZJU credits" +
    (unknown.length ? "   ·   " + unknown.length + " without a time" : "");
  renderOverview();
  (strip ||= makeStrip()).draw();
  for (const key of shades.keys())
    if (!state.plans.some((p) => Object.hasOwn(p, key.split(" ")[0])))
      shades.delete(key);
  $("main section").classList.toggle("noPicks", !all.length);
  $("#showHelp").hidden = !hideHelp || all.length > 0;
  // Serious ones always show. The rest fold away once there are several.
  const minor = [];
  let warnings = saving.works
    ? []
    : [
        "This browser isn't saving your work. Keep this tab open, and press Save a backup in My profile to keep a copy.",
      ];
  if (saving.trouble) warnings.push(troubles[saving.trouble]);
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
          `${c.title}${isHidden(c) ? " (hidden)" : ""} and ${b.title}${isHidden(b) ? " (hidden)" : ""} clash in ${when.join(" and ")}.`,
        );
    }
  if (unknown.length)
    warnings.push(
      `ZJU lists no time for ${unknown.map((c) => c.title).join(", ")}. We can't check ${unknown.length > 1 ? "them" : "it"} for clashes.`,
    );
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
  if (far.length)
    warnings.push(
      `In another city: ${far.map((c) => `${c.title} (${withCampusZh(cityOf(campusOf(section(c))))})`).join(", ")}. ${campusNames[profile.about.campus] ? `You said you will live in ${withCampusZh(cityOf(profile.about.campus))}.` : "Most ZJU campuses are in Hangzhou."}`,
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
        ? `<details><summary>${minor.length} things to check</summary>${minor.map((w) => `<p>${esc(w)}</p>`).join("")}</details>`
        : minor.map((w) => `<p>${esc(w)}</p>`).join("")) +
      travel
        .map(
          (t) =>
            `<p class="${t.ok ? "trip" : ""}">🚌 ${esc(t.text)}${t.trip ? ` <button class="text" data-guide-trip="${esc(JSON.stringify(t.trip))}">See buses</button>` : ""}</p>`,
        )
        .join(""),
  );
  // A small key to the campus colours in this schedule.
  const areas = new Set(
    all.flatMap((c) =>
      (section(c).room || "").split(/[;；]/).map((x) => shadeCampus(x)),
    ),
  );
  areas.delete("noplace");
  html(
    "#campusKey",
    [...areas]
      .map(
        (x) =>
          `<span title="${campusLabels[x]}"><i class="shade ${x}0"></i>${campusZh(x)}</span>`,
      )
      .join(""),
  );
  recolour(state.colours);
  drawWeek();
  const changed = {
    gone: "is no longer in ZJU's list, so it left your schedule",
    time: "has a new time",
    class: "lost the class you picked, so we put in another",
  };
  html(
    "#news",
    state.news.length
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
          change = changeTime(c, picked()[c.code]),
          spareOn = backupLine(c, all);
        const off = isHidden(c);
        return `<div class="pick ${off ? "away" : ""} ${hue(c, shadeCampus(s.room))}"><div class="pickHead">${mustButton(c)}${nameOf(c)}</div>
        <div class="tools"><button class="tool" data-hide="${esc(c.code)}" aria-pressed="${off}" aria-label="Hide ${esc(c.title)} from the calendar" title="${off ? "Hidden. Press to show it on the calendar" : "Hide from the calendar. It stays in your schedule"}">${icon(off ? "unseen" : "eye")}</button><button class="tool" data-toggle="${c.i}" aria-label="Remove ${esc(c.title)} from ${esc(planName())}" title="Remove this course">${icon("trash")}</button></div>
        <div class="pickMain">${whenLines(s)}<small>${s.meetings.length ? "" : `<button class="text" data-times="${c.i}">Add a time</button>`}${factsOf(s)}<span>${esc(c.code)}</span>${audienceTag(s)}</small><div class="pickDo">${change}${spareOn ? "" : `<button data-backups="${c.i}" title="Another class to take if this one is full">+ Backup</button>`}<button data-paint="${esc(c.code)}" aria-expanded="false" aria-controls="paint" aria-label="Change the colour of ${esc(c.title)}">${icon("paint")} Colour</button></div></div>
        <div class="pickMap"><h3>Mapping selection</h3>${mappingSlot(c)}</div>
        ${spareOn}</div>`;
      })
      .join(""),
  );
  html(
    "#steps",
    (setup.waiting()
      ? '<p><button data-setup="1" class="primary">Finish setting up</button></p>'
      : "") + (hideHelp || all.length ? "" : instructions()),
  );
  // A refresh keeps each course's colour, so the week still looks familiar.
  if (!real) {
    localStorage.setItem("shades", JSON.stringify(Object.fromEntries(shades)));
    keep.remind();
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
const isHidden = (c) => state.hidden.includes(c.code);
// Only the calendar, so pressing a class on it is quick.
function drawWeek() {
  const all = courses.filter(selected),
    shown = all.filter((c) => !isHidden(c)),
    parts = shown.map((c) => ({ c, s: section(c) }));
  const changing = shown.find((c) => c.code === switcher.code());
  const drawn = week(
    changing ? [...parts, ...optionsOf(changing)] : parts,
    term,
    { hue, change: true, switching: changing?.code },
  );
  const split = parts.some(({ s }) =>
    s.meetings.some((m) => m.weeks && termOf(m, s).includes(term)),
  );
  // The row of day names keeps its height while a time is being changed.
  $("#grid").classList.toggle("halves", split);
  $("#grid").classList.toggle("tight", drawn.halves && !split);
  $("#grid").style.setProperty("--days", drawn.columns);
  $("#grid").style.minWidth = drawn.width && `max(100%, ${drawn.width})`;
  const active = all.filter((c) => section(c).meetings.length),
    unseen = active.filter(isHidden);
  const [head, text] = active.length < all.length
    ? ["No time listed", "Add a time to your course below."]
    : unseen.length
      ? ["Hidden", "Press the eye on a course below to show it."]
      : ["Nothing in this half", "Your classes are in the other half."];
  html(
    "#grid",
    drawn.html +
      (drawn.empty && all.length
        ? `<div class="blank"><strong>${head}</strong><p>${text}</p></div>`
        : ""),
  );
  switcher.refresh(!!changing);
}
const optionsOf = (c, half = term) =>
  optionsFor({
    sections: sectionsOf(c),
    now: picked()[c.code],
    term: half,
    others: courses
      .filter((x) => x !== c && selected(x))
      .map((x) => ({ c: x, s: section(x) })),
    clash,
  }).map((x) => ({ ...x, c }));
const switcher = makeSwitcher({
  grid: $("#grid"),
  bar: $("#switching"),
  draw: drawWeek,
  take: (code, i) => take(zjuCode.get(code), i),
  say(code) {
    const c = zjuCode.get(code),
      here = optionsOf(c).length,
      rest = otherTimes(c, picked()[code]).length;
    // Times only in the other half are one press away.
    const over = [...data.semester]
      .filter((t) => t !== term)
      .map((t) => [
        t,
        optionsOf(c, t).filter((x) => !optionsOf(c).some((y) => y.option === x.option)).length,
      ])
      .filter(([, n]) => n);
    return `<b role="status">${here ? "Pick a new time" : rest ? "No other time in this half" : "No other times"}</b>${over.map(([t, n]) => `<button data-term="${t}" title="${n} more in ${terms[t]}"><span lang="zh">${t}</span> +${n}</button>`).join("")}${rest ? `<button data-change="${c.i}" aria-haspopup="dialog">List</button>` : ""}<button data-leave aria-label="Keep the time you have">${icon("close")}</button>`;
  },
});
// How to use the page, until the student closes it or adds a course.
let hideHelp = !!localStorage.getItem("hideHelp");
// The ZJU guide says the same under "When do I choose my ZJU courses?".
$("#planOnly").hidden = !!localStorage.getItem("hidePlanOnly");
const instructions = () =>
  `<div class="steps"><button class="remove" data-help="hide" aria-label="Close the instructions">×</button><h3>Instructions</h3><ol>
<li class="${done.length ? "ticked" : ""}"><button data-profile="done">Add your mods done before exchange</button> Import your transcript or add them by hand</li>
<li class="${goals.length ? "ticked" : ""}"><button data-wants>Pick the mods you want to map</button> Star ★ the must-haves</li>
<li><button data-view="courses">Find courses</button> Press a class to put it in your week</li>
<li>Check for clashes here</li></ol></div>`;
const setup = onboarding({
  dates: semesterDates || data.semester,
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
  close: () => closeTop(),
  modules: editProfile,
  openBackup: (back) => keep.open(back),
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
  locked: state.locked,
  pins: pinsNow(),
  maps: state.maps,
  profile,
  // The answers to the first-time questions.
  about: profile.about,
  outline,
  possible,
  match,
  strength,
  leads: zjuFor,
  // The student's own record of what NUS has approved, from the EduRec helper.
  approved: (nusCode, code) =>
    Object.entries(state.progress).some(([key, { stage }]) => {
      const [from, to = ""] = key.split(">");
      return (
        stage === "approved" &&
        from.split("+").includes(code) &&
        to.split("+").includes(nusCode)
      );
    }),
  close: (m) => (closeCourses ??= closestFinder(courses, outline))(m),
  near: closeTo(profile.about),
  search,
  openClasses,
  sectionsOf,
  readShare: (text) => share.look(text),
  sectionOf: (c, i) =>
    sectionsOf(c)[i] || { term: data.semester, meetings: [] },
  when,
  hue,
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
  held = [],
}) {
  const join = (a, b) => [...new Set([...a, ...b])];
  done = join(done, taken);
  goals = join(goals, targets);
  state.short = join(state.short, shortlist);
  if (mapping) {
    state.maps[mapping.zju] = [mapping.nus];
    delete state.legacy[mapping.zju];
  }
  Object.assign(state.picked, add);
  unhide(Object.keys(add));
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
  if (plan) {
    state.held = [
      ...(state.held || []).filter((code) => !Object.hasOwn(plan, code)),
      ...held,
    ];
    unhide(Object.keys(plan));
    addPlan(plan, name);
  }
  else save();
}
// Windows. What opens from inside a window gets a <dialog> of its own on top, so nothing
// ever turns into something else in place. Closing shows the one below, as it was.
const base = $("dialog");
// The one on top, or the first while nothing is open.
let modal = base;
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
let opener, openerAt;
let printing = false;
// What Cook schedules offers the page while it is open.
let cooker;
function openWindow(name, content, shut) {
  openedAt = Date.now();
  const el = stack.length ? document.createElement("dialog") : base;
  if (stack.length) {
    el.className = "level";
    el.setAttribute("aria-label", "Details");
    el.style.setProperty("--level", stack.length);
    el.innerHTML = `<button class="shut" aria-label="Close">${icon("close")}${icon("back")}</button><article></article>`;
    modal.after(el);
    listen(el);
  } else {
    opener = document.activeElement;
    openerAt = nth(opener, controls(document.body));
    // The menu it was chosen from is closed by now, so the keyboard goes back to its button.
    if ($("#planMenu").contains(opener))
      opener = $(`[data-gear="${state.active}"]`);
  }
  stack.push({ el, name, shut });
  html(el.querySelector("article"), content);
  el.showModal();
  onTop();
}
// The feedback button, the last message and the id of the close button go with the top.
function onTop() {
  modal = stack.at(-1)?.el || base;
  for (const x of document.querySelectorAll("dialog > .shut")) x.removeAttribute("id");
  modal.querySelector(":scope > .shut").id = "close";
  if ($("#toast")) (stack.length ? modal : document.body).append(document.querySelector("#toast"));
  dispatchEvent(new Event("windows"));
}
// A window closed, by code, Escape or the browser. Any above it go too.
function dropped(el) {
  const at = stack.findIndex((x) => x.el === el);
  if (at < 0) return;
  const gone = stack.splice(at).reverse();
  for (const x of gone) if (x.el.open) x.el.close();
  onTop();
  for (const x of gone) {
    if (x.el !== base) x.el.remove();
    x.shut?.();
  }
  // A mapping or a star may have changed in the window above.
  if (stack.at(-1)?.name !== "cook") return;
  const was = document.activeElement,
    n = nth(was, controls(modal));
  cooker.refresh();
  if (!was.isConnected)
    (twin(was, controls(modal), n) || $("#close")).focus({ preventScroll: true });
}
const closeTop = () => {
  const el = modal;
  el.close();
  dropped(el);
};
const closeAll = () => {
  base.close();
  dropped(base);
};
function listen(el) {
  el.querySelector(":scope > .shut").onclick = closeTop;
  el.addEventListener("close", (e) => {
    if (e.target === el && !el.open && !printing) dropped(el);
  });
  // Beside the window. The second half of a double-click is stopped further down.
  el.addEventListener("click", (e) => {
    if (e.target !== el) return;
    const { left, right, top, bottom } = el.getBoundingClientRect();
    if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom)
      closeTop();
  });
}
listen(base);
base.addEventListener("close", () => {
  if (base.open || printing) return;
  const over = setup.closed();
  if (real?.rehearsal) return putBack();
  // After the first-time questions, once this window is out of the way.
  if (over) setTimeout(tour.first);
  render();
  // The button that opened the window may have been redrawn or switched off.
  const now = document.activeElement;
  if (now !== document.body && !base.contains(now) && !now.disabled) return;
  const usable = controls(document.body).filter(
    (x) => !base.contains(x) && !x.disabled && x.getClientRects().length,
  );
  const next =
    (opener && twin(opener, usable, openerAt)) ||
    $('[data-scope="all"]');
  next.focus({ preventScroll: true });
});
// The second half of a double-click must not undo the first.
document.addEventListener(
  "click",
  (e) => {
    const once =
      "[data-answer],[data-go],[data-degree],[data-toggle],[data-take],[data-sparetime],[data-change],[data-swap],[data-save],[data-hold],[data-cook=star],[data-cook=add],[data-cook=drop],[data-cook=save],[data-drop],[data-pickmod],[data-must],#newPlan,#copy,#deletePlan,#toast button";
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
// Opens a window. `name` says what it shows: the same name again draws that window anew,
// and another name opens on top. For one of many, name which: "course:CS2021F". `shut`
// runs when it closes.
function show(content, name, shut) {
  if (!name) {
    const first = document.createElement("template");
    first.innerHTML = content;
    const { id, className, tagName } = first.content.firstElementChild;
    name = id || className || tagName;
  }
  const at = stack.findIndex((x) => x.name === name);
  if (at < 0 || (at < stack.length - 1 && name.includes(":")))
    return openWindow(name, content, shut);
  // Back to one further down, such as the questions a backup was opened from.
  while (stack.length - 1 > at) closeTop();
  html(modal.querySelector("article"), content);
  modal.scrollTop = 0;
}
// Opens the browser's print window, where the student saves a PDF.
function print(title, content) {
  const name = document.title;
  document.title = title;
  html("#printout", content);
  // Every window steps aside for the page to print, and comes back as it was.
  const open = stack.map(({ el }) => [el, el.scrollTop]);
  printing = true;
  for (const [el] of open.toReversed()) el.close();
  window.addEventListener(
    "afterprint",
    () => {
      document.title = name;
      $("#printout").replaceChildren();
      for (const [el, top] of open) {
        el.showModal();
        el.scrollTop = top;
      }
      printing = false;
    },
    { once: true },
  );
  window.print();
}
// The course's own details in ZJU's syllabus layout, to print or as a Word file.
const syllabus = (c) =>
  syllabusLines(c, outline(c), data.date, {
    pasted: Boolean(state.outlines[c.code]),
  });
const outlinePdf = (c) => print(c.code + c.zh, syllabusHtml(syllabus(c)));
function outlineWord(c) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([syllabusDocx(syllabus(c))], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }),
  );
  // Characters a file name cannot have.
  link.download = (c.code + c.zh).replace(/[\\/:*?"<>|]/g, " ") + ".docx";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
// What the student will have done towards a module, as a sentence for EduRec.
function prerequisites(m) {
  const status = byCode.has(m.code) ? assess(m, done) : "Review required";
  const passed = passedFor(m.rule, done).map(
    (code) => byCode.get(code) || { code },
  );
  return {
    text: passedText(passed, m.code),
    note: !done.length
      ? "Add your mods done before exchange in My profile to fill this in."
      : {
          "Missing prerequisites": `You're missing some of ${m.code}'s prerequisites.`,
          "Review required": `Check ${m.code}'s prerequisites yourself.`,
          "Check preclusion": `A mod on your done list may rule out ${m.code}.`,
          "Already completed": `${m.code} is already on your done list.`,
        }[status],
  };
}
// Every course in a plan, kept as a backup or saved. The open plan comes first.
const ownCourses = () => {
  const listed = (codes) =>
    codes.map((code) => zjuCode.get(code)).filter(Boolean);
  const order = [...new Set([state.active, ...state.plans.keys()])];
  return [
    ...order.map((i) => [planName(i), listed(Object.keys(state.plans[i]))]),
    ["Backups", listed(Object.values(state.backups).map((b) => b.code))],
    ["Saved", listed(state.short)],
  ];
};
// Mappings already chosen for any of those.
const matchedPairs = () =>
  [...new Set(ownCourses().flatMap(([, list]) => list))]
    .filter((c) => state.maps[c.code]?.length)
    .map((c) => ({ zju: [c.code], nus: [state.maps[c.code][0]] }));
// The classes a course's details come from: the one in a plan or kept as a
// backup, or every class when the student has not chosen one.
function classesFor(c) {
  const plan = [picked(), ...state.plans].find((p) => Object.hasOwn(p, c.code));
  const spare = Object.values(state.backups).find((b) => b.code === c.code);
  const chosen = sectionsOf(c)[plan ? plan[c.code] : spare?.section];
  return chosen ? [chosen] : sectionsOf(c);
}
async function edurecHelper() {
  const components = (await read(`semesters/${opened.id}/components`)) || {};
  // Who sends out ZJU's own syllabuses. web/config.json is the one place to change it.
  const { syllabusFrom } = (await read("config")) || {};
  openHelper({
    $,
    esc,
    show,
    outline,
    components,
    prerequisites,
    pdf: outlinePdf,
    word: outlineWord,
    syllabusFrom,
    email: (c) => syllabusEmail(syllabusFrom, c),
    rules: mappingAnswer(profile.about),
    loading: () => waiting,
    loaded: outlinesLoaded,
    counts: { zju: courses.length, nus: nus.courses.length },
    course: (code) => zjuCode.get(code),
    module: (code) => byCode.get(code) || { code },
    classes: classesFor,
    ownCourses,
    findCourses(q) {
      const found = search({ text: q });
      if (found.length) return found;
      const fixed = correct(
        q.toLowerCase().split(/\s+/),
        vocabulary(courses.map((c) => c.title)),
      );
      return fixed ? search({ text: fixed.join(" ") }) : [];
    },
    coursesLike: (code) =>
      byCode.has(code) ? zjuFor(byCode.get(code)).slice(0, 5) : [],
    wantedMods: () =>
      orderedTargets().map((code) => byCode.get(code) || { code }),
    findMods: (q) => findModules(nus.courses, q),
    modsLike: (code) => candidates(zjuCode.get(code)).slice(0, 5),
    matched: matchedPairs,
    added: () => state.mappings,
    setAdded(list) {
      state.mappings = list;
      save();
    },
    status: (key) => state.progress[key],
    setStatus(key, value) {
      if (value) state.progress[key] = value;
      else delete state.progress[key];
      save();
    },
    note: (code) => state.passed[code],
    setNote(code, text) {
      state.passed[code] = text;
      save();
    },
    other: (c, classes) => {
      const taught = [...new Set(classes.map((s) => s.term).filter(Boolean))];
      const spoken = [
        ...new Set(
          classes.map((s) =>
            Object.keys(languages).find((k) => s.teachingMode?.includes(k)),
          ),
        ),
      ];
      return [
        c.zh !== c.title && `Chinese title: ${c.zh}.`,
        c.department &&
          `Offered by ${[departments[c.department], c.department].filter(Boolean).join(" ")}.`,
        taught.length &&
          `Taught in ${taught.map((t) => `${termName(t)} (${t})`).join(" or ")}, ${data.year}.`,
        // Classes of one course can differ, so say it only when they agree.
        spoken.length === 1 &&
          {
            全外文: "Taught in a foreign language (全外文).",
            双语: "Taught bilingually (双语).",
          }[spoken[0]],
        "One ZJU class hour is 45 minutes.",
      ]
        .filter(Boolean)
        .join(" ");
    },
  });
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
  const form = `<form id="manual"><h3>${title}</h3><select aria-label="Day">${days.map((d, i) => '<option value="' + i + '">' + d + "</option>").join("")}</select><select aria-label="Term">${[...new Set([data.semester, ...data.semester])].map((t) => '<option value="' + t + '">' + t + "</option>").join("")}</select> <select aria-label="Starts">${starts.map((t, i) => `<option value="${i + 1}">${t} (period ${i + 1})</option>`).join("")}</select> to <select aria-label="Ends">${starts.map((t, i) => `<option value="${i + 1}" ${i === 2 ? "selected" : ""}>${clock({ start: i + 1, end: i + 1 }).split("–")[1]} (period ${i + 1})</option>`).join("")}</select> <button>Add time</button></form>${added ? '<button id="reset">Clear times I added</button>' : ""}`;
  return listed
    ? `<details id="ownTime" ${added ? "open" : ""}><summary>Has the time changed?</summary>${form}</details>`
    : form;
}
const panes = {
  outline: "Course outline",
  mapping: "Mapping",
  times: "Class times",
};
// In the course window: save it, and mark it as a must-have once it is in a schedule.
const keepsOf = (c) =>
  saveButton(c) +
  (selected(c) || state.locked.includes(c.code) ? mustButton(c) : "");
function details(c, tab = "outline") {
  const s = section(c);
  const toggleBtn = `<button class="${selected(c) ? "" : "primary"}" data-toggle="${c.i}">${selected(c) ? "Remove from" : "Add to"} ${esc(planName())}</button>`;
  show(`<div class="intro"><b>${esc(c.code)} · ${c.credit} ZJU credits</b><h2>${esc(c.title)}</h2><p><span lang="zh">${esc(c.zh)}</span>${c.department ? " · " + esc(departments[c.department] || c.department) : ""}${c.old ? " · Old code " + esc(c.old) : ""}${c.requires ? " · Has ZJU prerequisites" : ""}</p><div class="keeps" data-of="${c.i}">${toggleBtn}<span>${keepsOf(c)}</span></div></div>
 <nav>${Object.entries(panes)
   .map(([k, x]) => `<button data-tab="${k}">${x}</button>`)
   .join("")}</nav>
 <div class="pane" data-pane="outline">
 <div class="line"><h3>Course outline</h3><span class="exports"><button id="word">${icon("file")}Export as Word</button><button id="pdf">Export as PDF</button></span></div>
 <div class="outline"></div>
 <details id="import"><summary>Import ZJU course text</summary><p>Click ${esc(c.zh)} on ZJU and paste the full course details here. Include the title, English summary and assessment breakdown.</p><textarea id="paste" aria-label="ZJU course text"></textarea><button id="apply">Save outline</button><button id="discard">Remove pasted copy</button><p role="status" id="feedback"></p></details>
 <details><summary>Private notes</summary><textarea id="notes" placeholder="Excluded from PDF" aria-label="Private notes">${esc(state.notes[c.code])}</textarea></details></div>
 <div class="mapping pane" data-pane="mapping">
 <div id="slot"></div><input id="query" type="search" placeholder="Search NUS modules" aria-label="Search NUS modules"><div id="matches" data-mods></div>
 <p class="line"><button class="text" data-guide-ask="${mappingAnswer(profile.about)}">How mapping works</button><button class="text" data-guide-ask="mapping-elective">Count it as an elective</button></p></div>
 <div class="pane" data-pane="times">
 <p>${selected(c) ? (roomOf(s) ? `<span class="pin">${icon("place")}${esc(roomOf(s))}</span>` : "") : "Press a class to put it in your schedule."}</p>
 ${s.exam ? "Exam · " + esc(s.exam.replace("待定", "not announced yet")) : ""}
 ${
   c.sections.length
     ? sectionsOf(c)
         .map((_, i) => classRow(c, i))
         .join("")
     : ""
 }${timeForm(c)}
 </div>`, "course:" + c.code);
  $("#notes").oninput = (e) => {
    state.notes[c.code] = e.target.value;
    save();
  };
  const tabs = [...document.querySelectorAll("[data-tab]")];
  function switchPane(name) {
    tabs.forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === name));
    document
      .querySelectorAll(".pane")
      .forEach((pane) => (pane.hidden = pane.dataset.pane !== name));
  }
  tabs.forEach((b) => (b.onclick = () => switchPane(b.dataset.tab)));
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
    $("#pdf").disabled = $("#word").disabled = !value;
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
    if (outline(c)) outlinePdf(c);
  };
  $("#word").onclick = () => outlineWord(c);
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
      details(c, "times");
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
      details(c, "times");
    };
  mappingPanel(c);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button")?.dataset;
  if (!b) return;
  if (b.assoc != null) {
    const c = courses[b.assoc];
    details(c, "mapping");
  }
  if (b.nus) {
    const c = courses[b.for];
    modInfo.open(
      b.nus,
      c && {
        saved: state.maps[c.code]?.[0],
        choose() {
          state.maps[c.code] = [b.nus];
          delete state.legacy[c.code];
          save();
        },
      },
    );
  }
  if (b.save != null) {
    const { code } = courses[b.save];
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
    filters[b.quick] = filters[b.quick] === on ? noFilters[b.quick] : on;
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
  if (b.hide) hide(b.hide);
  if ("leave" in b) $("#switching").dispatchEvent(new Event("shut"));
  if (b.paint) paint.open(b.paint, zjuCode.get(b.paint).title);
  if (b.backups) pickBackup(courses[b.backups]);
  if (b.swap) swap(courses[b.swap]);
  if (b.unback) {
    delete state.backups[courses[b.unback].code];
    save();
  }
  if (b.unmap && !e.target.closest(".mapping")) {
    state.maps[courses[b.unmap].code] = [];
    save();
  }
  if ("news" in b) {
    state.news = [];
    save();
  }
  if (b.profile) editProfile(b.profile);
  if ("semester" in b) {
    editProfile();
    $("#semester").focus();
  }
  if ("wants" in b) $("#wantSearch").focus();
  if (b.setup) setup.resume();
  if (b.help) {
    hideHelp = b.help === "hide";
    hideHelp
      ? localStorage.setItem("hideHelp", "1")
      : localStorage.removeItem("hideHelp");
    render();
  }
  if (b.seen) {
    localStorage.setItem("hidePlanOnly", "1");
    $("#planOnly").hidden = true;
  }
  if (b.times != null) details(courses[b.times], "times");
  if (b.view) showView(b.view);
  if (b.open != null) details(courses[b.open]);
  if (b.term) {
    term = b.term;
    render();
  }
  if (b.unfold != null) {
    const { code } = courses[b.unfold];
    if (!unfolded.delete(code)) unfolded.add(code);
    inPlace(list);
    $(`[data-unfold="${b.unfold}"]`)?.focus({ preventScroll: true });
  }
  // Choosing in the Change time window closes it.
  if (e.target.closest("#times .timeList .classRow")) {
    closeTop();
    const from = b.sparetime == null ? "" : "[data-spare]";
    setTimeout(() =>
      $(`[data-change="${b.sparetime ?? b.take}"]${from}`)?.focus({
        preventScroll: true,
      }),
    );
  }
  // Pressing a class puts it in the plan, swaps it in, or takes it out again.
  if (b.take != null) take(courses[b.take], +b.class);
  if (b.change != null) {
    openTimes(courses[b.change], "spare" in b);
  }
  if (b.sparetime != null) {
    const c = courses[b.sparetime];
    undoable("Changed the backup's time.", () => {
      state.backups[c.code] = { ...state.backups[c.code], section: +b.class };
      save();
    });
  }
  if (b.toggle != null) {
    const c = courses[b.toggle];
    // First, so that Cook schedules, if it is underneath, sees what changed.
    const i = selected(c) ? picked()[c.code] : classFor(c);
    if (stack.length > 1) take(c, i, true);
    closeTop();
    if (!stack.length) take(c, i);
  }
});
// A course that is added again shows, also when it was hidden before.
function unhide(codes) {
  state.hidden = state.hidden.filter((x) => !codes.includes(x));
}
function hide(code) {
  if (state.hidden.includes(code)) unhide([code]);
  else state.hidden = [...state.hidden, code];
  save();
}
function take(c, i, leaving) {
  const had = selected(c);
  const put = () => {
    if (!had) unhide([c.code]);
    // A backup that is this same class trades places with it.
    const spare = state.backups[c.code];
    if (had && spare?.code === c.code && spare.section === i)
      state.backups[c.code] = { ...spare, section: picked()[c.code] };
    picked()[c.code] = i;
    if (!section(c).term.includes(term)) term = section(c).term[0];
    save();
    // Show where it landed in the week.
    document
      .querySelectorAll(`#grid [data-code="${CSS.escape(c.code)}"]`)
      .forEach((block) => block.classList.add("landed"));
  };
  const remove = () => {
    delete picked()[c.code];
    // A lock on a course that is in no plan would still shape built plans.
    if (!state.plans.some((p) => Object.hasOwn(p, c.code)))
      state.locked = state.locked.filter((code) => code !== c.code);
    save();
  };
  if (had && picked()[c.code] === i)
    undoable(`Removed ${c.title} from ${planName()}.`, remove);
  else if (had) undoable(`Switched to another class of ${c.title}.`, put);
  else {
    put();
    tellPlanOnly();
  }
  // The chat can sit beside a window about another course.
  if (!leaving && modal.open && $("article").querySelector(`[data-take="${c.i}"]`))
    details(c, "times");
}
function usePlan(i) {
  state.active = i;
  state.picked = state.plans[i];
  save();
}
function addPlan(content, name) {
  let n = state.plans.length + 1;
  while (state.names.includes("Schedule " + n)) n++;
  state.plans.push(content);
  state.names.push(
    name && !state.names.includes(name) ? name : "Schedule " + n,
  );
  usePlan(state.plans.length - 1);
}
// The gear in a plan's tab opens that plan and its settings.
function planSettings(i) {
  if (i !== state.active) usePlan(i);
  const menu = $("#planMenu"),
    gear = $(`[data-gear="${i}"]`);
  menu.setAttribute("aria-label", "Settings for " + planName());
  menu.hidden = false;
  const bar = $(".planBar").getBoundingClientRect();
  const at = gear.getBoundingClientRect(),
    size = scale();
  menu.style.top = (at.bottom - bar.top) / size + 6 + "px";
  menu.style.left =
    Math.max(
      0,
      Math.min(
        (at.left - bar.left) / size,
        bar.width / size - menu.offsetWidth,
      ),
    ) + "px";
  gear.setAttribute("aria-expanded", true);
  menu.querySelector("button").focus();
}
// Choosing from the menu, or pressing anywhere else, closes it.
function closeSettings() {
  $("#planMenu").hidden = true;
  $("[data-gear][aria-expanded]")?.removeAttribute("aria-expanded");
}
document.addEventListener("click", (e) => {
  const gear = e.target.closest("[data-gear]"),
    again = gear?.hasAttribute("aria-expanded");
  closeSettings();
  if (gear && !again) planSettings(+gear.dataset.gear);
});
$("#planMenu").addEventListener("shut", () => {
  closeSettings();
  $(`[data-gear="${state.active}"]`).focus();
});
const others = (c) =>
  courses.filter((x) => x !== c && selected(x)).map((x) => section(x));
function backupLine(c, all) {
  const chosen = state.backups[c.code];
  const other = chosen && courses.find((x) => x.code === chosen.code);
  const s = other && sectionsOf(other)[chosen.section];
  if (!s) return "";
  const broken =
    all.some((x) => x !== c && clash(section(x), s)) ||
    (other !== c && selected(other));
  const change = changeTime(other, chosen.section, c);
  return `<div class="spare"><div class="pickHead"><button class="text" data-backups="${c.i}" title="Choose another backup">Backup</button>${other === c ? "<span>Another class of this course</span>" : nameOf(other)}</div>
  <div class="tools">${broken ? "" : `<button class="tool" data-swap="${c.i}" aria-label="Use this backup instead" title="Use this instead">${icon("swap")}</button>`}<button class="tool" data-unback="${c.i}" aria-label="Remove this backup" title="Remove this backup">${icon("trash")}</button></div>
  <div class="pickMain">${whenLines(s)}${broken ? badge("bad", "✕ No longer fits") : ""}${change}</div>
  ${other === c ? "" : `<div class="pickMap">${mappingSlot(other)}</div>`}</div>`;
}
function pickBackup(c) {
  const similar = backupsFor({
    course: c,
    section: picked()[c.code],
    others: others(c),
    courses: courses.filter((x) => x === c || !selected(x)),
    sectionsOf,
    modules: closeModules,
    // Any field will do for a course outside the student's own.
    near: closeTo(profile.about)(c) ? closeTo(profile.about) : undefined,
  });
  const fits = (s) =>
    s.meetings.length > 0 &&
    audience(s.audience)?.level !== "closed" &&
    !others(c).some((o) => clash(o, s));
  openBackups({
    show,
    esc,
    icon,
    sectionsOf,
    course: c,
    chosen: state.backups[c.code],
    start: state.maps[c.code]?.[0] || "",
    // The same search as the finder, less what clashes with the plan.
    find: (text) =>
      text
        ? [
            ...(text === state.maps[c.code]?.[0]
              ? similar.filter((x) => x.course === c)
              : []),
            ...search({ text })
              .filter((x) => x !== c && !selected(x))
              .map((x) => ({
                course: x,
                section: sectionsOf(x).findIndex(fits),
                why: "",
              }))
              .filter((x) => x.section >= 0),
          ].slice(0, 12)
        : similar,
    lines: whenLines,
    facts: factsOf,
    html,
    choose: (x) => {
      if (x)
        state.backups[c.code] = { code: x.course.code, section: x.section };
      else delete state.backups[c.code];
      closeTop();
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
    unhide([code]);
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
// The NUS module a course would count as in a schedule we suggest.
const countsAs = (c) =>
  state.maps[c.code]?.[0] ||
  candidates(c).find((m) => goals.includes(m.code))?.code;
// The classes locked in this schedule. A lock follows the schedule, so it can't point
// at another class after the course list changes.
const pinsNow = () =>
  Object.fromEntries(
    (state.held || [])
      .filter((code) => Object.hasOwn(picked(), code))
      .map((code) => [code, picked()[code]]),
  );
// The courses Cook schedules starts from: this schedule, the must-haves, then one
// real match for each NUS module the student wants and has no course for.
function cookFrom() {
  const list = courses.filter(
    (c) => selected(c) || state.locked.includes(c.code),
  );
  const missing = [];
  // A match that clashes with the courses before it is only used when all do.
  const together = [...list];
  const fits = (c) =>
    cook(
      {
        courses: [...together, c],
        starred: [...together, c].map((x) => x.code),
        sectionsOf,
      },
      { free: [], from: 1, to: lastPeriod },
      { limit: 1, maxSteps: 3000 },
    ).plans.length > 0;
  const matches = (c, code) =>
    state.maps[c.code]
      ? state.maps[c.code].includes(code)
      : bestMatch(c).m?.code === code;
  for (const code of orderedTargets().filter((x) => byCode.has(x))) {
    if (list.some((c) => matches(c, code))) continue;
    const found = zjuFor(byCode.get(code)).filter(
      (c) =>
        !list.includes(c) &&
        matches(c, code) &&
        sectionsOf(c).some(
          (s) =>
            s.meetings.length &&
            !away(s) &&
            forYear(s.audience, profile.about.year),
        ),
    );
    const best = [...found.filter(atHome), ...found.filter((c) => !atHome(c))];
    const good = best.slice(0, 12).find(fits);
    if (good) together.push(good);
    if (best.length) list.push(good || best[0]);
    else missing.push(code);
  }
  const starred = list
    .filter(
      (c) =>
        state.locked.includes(c.code) ||
        profile.must.some((code) => matches(c, code)),
    )
    .map((c) => c.code);
  return { courses: list, starred, missing, pins: pinsNow() };
}
$("#build").onclick = () => openCooking();
function openCooking() {
  cooker = openCook({
    show,
    hue,
    // Frees the shades of courses in no schedule, so these ones all differ.
    freeShades: (codes) => {
      for (const k of shades.keys()) {
        const [code] = k.split(" ");
        if (
          !codes.includes(code) &&
          !state.plans.some((p) => Object.hasOwn(p, code))
        )
          shades.delete(k);
      }
    },
    esc,
    sectionsOf,
    halves: [...data.semester],
    key: () =>
      JSON.stringify([
        data.year + data.semester,
        state.active,
        state.picked,
        state.locked,
        pinsNow(),
        goals,
        profile.must,
        profile.about,
      ]),
    // The tour's example must not replace the student's own choices.
    remember: (choices) =>
      real || localStorage.setItem("cook", JSON.stringify(choices)),
    remembered: () => JSON.parse(localStorage.getItem("cook")),
    course: (code) => zjuCode.get(code),
    start: cookFrom,
    must: (c) => state.locked.includes(c.code),
    chosen: selected,
    all: courses,
    name: nameOf,
    mapping: (c) => {
      const chosen = state.maps[c.code]?.[0],
        code = chosen || bestMatch(c).m?.code,
        m = byCode.get(code);
      const says = m ? fitNote(m) : "";
      return `<button class="cookMod ${chosen ? "chosen" : ""}" data-assoc="${c.i}" title="${chosen ? `Mapped to ${esc(code)}. Press to change it` : code ? `${esc(code)} may fit. Press to pick a mapping` : "Press to pick a mapping"}${says ? ". " + says : ""}">${code ? esc(code) + (chosen ? "" : "?") : "Map"}${says === "Missing prerequisites" ? `<span class="never" role="img" aria-label="Missing prerequisites">${icon("warn")}</span>` : icon("search")}</button>`;
    },
    trips: (picks) => trips(picks).map((t) => tripText(bus, t)),
    module: countsAs,
    warning: outside().replace(/ <button.*/, ""),
    // How many classes are off the student's own campus.
    off: (sections) =>
      campusLabels[profile.about.campus]
        ? sections.filter(
            (s) => campusOf(s) && campusOf(s) !== profile.about.campus,
          ).length
        : 0,
    avoid: (s) => away(s),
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
            (unmarked(sectionsOf(c)) ? 0 : 2) +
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
      // The student's own saved courses come before any idea of ours.
      const pages = courses.filter(
        (c) => state.short.includes(c.code) && !pool.includes(c),
      );
      for (let i = 0; i < 6; i++)
        pages.push(...close.splice(0, 4), ...general.splice(0, 2));
      return pages;
    },
    keep: (sections, codes, starred, held) => {
      state.held = [
        ...(state.held || []).filter((x) => !codes.includes(x)),
        ...held.filter((x) => Object.hasOwn(sections, x)),
      ];
      state.locked = [
        ...state.locked.filter((x) => !codes.includes(x)),
        ...starred,
      ];
      closeAll();
      // Fill an empty plan instead of leaving it beside the new one.
      unhide(Object.keys(sections));
      if (Object.keys(state.picked).length) addPlan(sections);
      else {
        state.plans[state.active] = sections;
        usePlan(state.active);
      }
      toast(
        `Saved as ${planName()}. It's only a draft. You still enrol on ZJU's own site.`,
      );
    },
  });
}
$("#newPlan").onclick = () => addPlan({});
$("#copy").onclick = () => addPlan({ ...state.picked });
// The week as plain text for a chat. Notes and grades stay out of it.
function planText() {
  const all = courses.filter(selected);
  return [
    `${planName()} · ZJU ${data.year} ${data.semester}`,
    ...all.map((c) => {
      const s = section(c),
        code = state.maps[c.code]?.[0];
      return `• ${c.title} (${c.zh}, ${c.code})\n  ${when(s)} · ${s.term}${campus(s)}${code ? `\n  For ${code}` : ""}`;
    }),
  ].join("\n");
}
async function copyText() {
  const text = planText();
  // Phones have their own share sheet.
  if (navigator.share && matchMedia("(pointer: coarse)").matches)
    return navigator.share({ text }).catch(() => {});
  try {
    await navigator.clipboard.writeText(text);
    toast(`Copied ${planName()} as text. Paste it into a chat.`);
  } catch {
    show(
      `<h2>Share ${esc(planName())}</h2><p>Copy this and paste it into a chat.</p><textarea id="planText" readonly rows="12" aria-label="Your schedule as text">${esc(text)}</textarea>`,
    );
    $("#planText").select();
  }
}
// Backups as a file. See web/keeppanel.mjs.
const keep = keeping({
  $,
  show,
  esc,
  windows: { top: () => modal, base, close: closeTop, closeAll },
  toast,
  now: () => ({ state, done, goals }),
});
// Sharing as a link. See web/sharepanel.mjs.
const share = sharing({
  $,
  show,
  esc,
  windows: { top: () => modal, base, close: closeTop, closeAll },
  toast,
  hue,
  when,
  planName,
  copyText,
  repo,
  semester: opened.id,
  semesters,
  letters: data.semester,
  byCode: zjuCode,
  nusCodes: known,
  modTitle: (code) => byCode.get(code)?.title || "",
  now: () => ({ state, done, goals }),
  // The tour and the rehearsal show an example, which must not take the schedule.
  busy: () => !!real,
  picksOf: (plan) =>
    Object.entries(plan)
      .map(([code, i]) => ({ c: zjuCode.get(code), i }))
      .filter(({ c }) => c)
      .map(({ c, i }) => ({ c, s: section(c, i) })),
  add: ({ chosen, put, want, passed }) => {
    const mods = want.length + passed.length;
    undoable(
      chosen
        ? `Added ${chosen > 1 ? chosen + " schedules" : "the schedule"}. It's only a draft. You still enrol on ZJU's own site.`
        : `Added ${mods} ${mods > 1 ? "mods" : "mod"}.`,
      () => {
        goals.push(...want);
        done.push(...passed);
        const at = state.plans.length;
        put(state);
        unhide(state.plans.slice(at).flatMap(Object.keys));
        if (!chosen) return save();
        usePlan(at);
        showView("week");
      },
    );
  },
});
$("#shareBtn").onclick = $("#share").onclick = share.send;
$("#editPlan").onclick = () => {
  show(
    `<h2>Rename ${esc(planName())}</h2><form id="planForm"><label>Name <input id="planName" maxlength="30" required value="${esc(planName())}"></label><button class="primary">Save name</button></form>`,
  );
  $("#planName").select();
  $("#planForm").onsubmit = (e) => {
    e.preventDefault();
    state.names[state.active] = $("#planName").value.trim() || planName();
    save();
    closeTop();
  };
};
$("#dropPlan").onclick = () => {
  const size = Object.keys(state.picked).length;
  show(
    `<h2>Delete ${esc(planName())}?</h2><p>${size ? `It has ${size === 1 ? "this course" : `these ${size} courses`}. Your other schedules keep theirs.` : ""}</p>${
      size
        ? `<ul>${courses
            .filter((c) => Object.hasOwn(state.picked, c.code))
            .map((c) => {
              // What no other plan holds is what the student would lose.
              const only = !state.plans.some(
                (plan) => plan !== state.picked && Object.hasOwn(plan, c.code),
              );
              return `<li>${esc(c.title)}${only && state.plans.length > 1 ? " <b>· only in this schedule</b>" : ""}</li>`;
            })
            .join("")}</ul>`
        : ""
    }<div class="decision"><button id="deletePlan" class="danger">Delete</button><button id="keepPlan">Keep it</button></div>`,
  );
  $("#keepPlan").onclick = () => closeTop();
  $("#deletePlan").onclick = () => {
    closeTop();
    undoable(`Deleted ${planName()}.`, () => {
      state.plans.splice(state.active, 1);
      state.names.splice(state.active, 1);
      usePlan(0);
    });
  };
};
$("#historyBtn").onclick = () => editProfile();
// Waits for a pause in typing. The old results stay until the new ones are ready.
let typing;
$("#search").oninput = () => {
  clearTimeout(typing);
  typing = setTimeout(restart, 150);
};
$("#search").value = looked.text || "";
buildFilters();
render();
// Opens over everything, wherever an NUS module is pressed.
const modInfo = modWindow({
  $,
  html,
  esc,
  badge,
  fitBadge,
  module: (code) => byCode.get(code),
  codes: () => [...byCode.keys()],
  done: () => done,
  setDone(codes) {
    done = codes;
    save();
  },
  async lookUp(code) {
    // The local server asks NUSMods for us. A hosted page has no server.
    const local = ["127.0.0.1", "localhost"].includes(location.hostname);
    const response = local
      ? await fetch("/requirements/" + code, {
          headers: { "X-Crossing": "lookup" },
        })
      : await fetch(
          `https://api.nusmods.com/v2/${nus.year}/modules/${code}.json`,
        );
    if (!response.ok) throw Error();
    const found = await response.json();
    return normalize(local ? found.tree : found.prereqTree);
  },
  redraw: () => list(),
  // It lies over whatever is open, like any other window. See openWindow.
  opening() {
    openedAt = Date.now();
    const box = document.querySelector("#mod");
    box.classList.toggle("level", stack.length > 0);
    box.style.setProperty("--level", stack.length);
  },
});
function mappingPanel(c) {
  // Suggestions past the first few wait behind a button.
  let all = false;
  const saved = () => state.maps[c.code]?.[0];
  function choose(code) {
    const before = places();
    state.maps[c.code] = code ? [code] : [];
    delete state.legacy[c.code];
    const back = saved() ? null : last;
    last = code;
    save();
    match();
    glide(before);
    $(code ? "#slot [data-unmap]" : `[data-pick="${back}"]`)?.focus({
      preventScroll: true,
    });
  }
  let last = saved();
  const places = () =>
    new Map(
      [...document.querySelectorAll(".mapping [data-mod]")].map((el) => [
        el.dataset.mod,
        el.getBoundingClientRect(),
      ]),
    );
  // Each card slides from where it was to where it is now.
  function glide(before) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const el of document.querySelectorAll(".mapping [data-mod]")) {
      const from = before.get(el.dataset.mod),
        to = el.getBoundingClientRect();
      if (!from || (from.top === to.top && from.left === to.left)) continue;
      el.animate(
        [
          {
            transform: `translate(${(from.left - to.left) / scale()}px, ${(from.top - to.top) / scale()}px)`,
          },
          { transform: "none" },
        ],
        { duration: 260, easing: "ease-out" },
      );
    }
  }
  function match() {
    const code = saved(),
      q = $("#query").value.trim();
    html(
      "#slot",
      code
        ? modCard(byCode.get(code) || { code }, {
            open: `data-review="${esc(code)}"`,
            act: unmapBtn(c, code),
          })
        : '<div class="modCard empty"><b>Pick a mapping</b></div>',
    );
    if (code) $("#slot [data-unmap]").onclick = () => choose(null);
    const targetCodes = [...orderedTargets(), ...(state.legacy[c.code] || [])];
    const results = (
      q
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
          ]
    ).filter((m) => m.code !== code);
    html(
      "#matches",
      results
        .slice(0, q || all ? undefined : 3)
        .map((m) => {
          const passed = assess(m, done) === "Already completed";
          const note = q
            ? partTime(m)
              ? "Part-time degrees"
              : ""
            : state.legacy[c.code]?.includes(m.code)
              ? "Chosen before"
              : related(c, m)
                ? "Similar title"
                : goals.includes(m.code)
                  ? "Different title"
                  : "Loosely related";
          return modCard(m, {
            open: `data-review="${esc(m.code)}"`,
            note: note && `<span>${note}</span>`,
            act: passed
              ? `<button data-unpass="${esc(m.code)}">Not done</button>`
              : `<button class="tool pickIt" data-pick="${esc(m.code)}" aria-label="Choose ${esc(m.code)}" title="Choose">✓</button>`,
          });
        })
        .join("") +
        (!q && !all && results.length > 3
          ? `<button id="allMatches" class="showMore">Show ${results.length - 3} more${icon("down")}</button>`
          : "") ||
        (nus.courses.length
          ? !q && code
            ? ""
            : noModule(q)
          : "Run node scripts/nus.mjs to load NUS data."),
    );
    if ($("#allMatches"))
      $("#allMatches").onclick = () => {
        all = true;
        match();
        document.querySelectorAll("#matches .link")[3].focus();
      };
    document
      .querySelectorAll("[data-review]")
      .forEach(
        (btn) =>
          (btn.onclick = () => {
            const code = btn.dataset.review;
            modInfo.open(code, { choose: () => choose(code), saved: saved() });
          }),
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
  $("#matches").addEventListener("mods", match);
  match();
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
  goals: {
    label: "Want to map",
    ask: "Add a module you want, by name or code",
    add: "+ I want this",
    help: "",
    get: () => goals,
    set: (codes) => {
      goals = codes;
      profile.must = profile.must.filter((x) => goals.includes(x));
    },
  },
  done: {
    label: "Mods done before exchange",
    ask: "Add a mod, by name or code",
    add: "+ Add",
    help: "Include the ones you're taking now. Used to check prerequisites.",
    get: () => done,
    set: (codes) => {
      done = codes;
    },
  },
};
const aiAsk =
  "List the module code of every NUS module I passed or am taking now in this transcript, one per line. Leave out modules I failed or withdrew from. Write nothing else.";
// Shows the ZJU courses closest to an NUS module.
function findFor(code) {
  if (stack.length) closeAll();
  filters = { ...noFilters };
  scope = "all";
  $("#search").value = code;
  showView("courses");
  restart();
  // On a phone the list is below the fold, so go to it.
  if (small.matches) scrollTo(0, $("aside").offsetTop);
}
function toggleMust(code) {
  profile.must = profile.must.includes(code)
    ? profile.must.filter((x) => x !== code)
    : [...profile.must, code];
  save();
}
function makeStrip() {
  return wantedStrip({
    $,
    html,
    esc,
    codes: () => goals,
    title: (code) => byCode.get(code)?.title || "Not offered this year",
    isMust: (code) => profile.must.includes(code),
    // The ZJU course in this plan that a module is matched to, if any.
    status: (code) => {
      const mine = courses.filter(selected),
        match = mine.find((c) => state.maps[c.code]?.includes(code));
      if (match)
        return done.length &&
          byCode.has(code) &&
          assess(byCode.get(code), done) === "Missing prerequisites"
          ? { kind: "unsure", text: `⚠ ${match.title} · missing prerequisites` }
          : { kind: "matched", text: "✓ " + match.title };
      const offer = mine.find((c) =>
        candidates(c).some((m) => m.code === code),
      );
      return offer
        ? { kind: "", text: `In your schedule: ${offer.title} may fit` }
        : { kind: "", text: "No ZJU course yet" };
    },
    find: (q) => {
      const found = findModules(nus.courses, q);
      return /\d/.test(q) ? found : closerFirst(found);
    },
    add: (code) => {
      lists.goals.set([...goals, code]);
      save();
    },
    remove: (code) =>
      undoable(`Removed ${code} from ${lists.goals.label}.`, () => {
        lists.goals.set(goals.filter((x) => x !== code));
        save();
      }),
    must: toggleMust,
    show: findFor,
  });
}
let openList = "goals",
  openFrame;
// The first-time questions reuse this window for one list at a time, in a frame.
function editProfile(tab = "goals", frame) {
  let rows = [],
    at = 0,
    shut = false;
  openList = tab;
  openFrame = frame;
  // The first questions ask for the mods done in three ways, one bookmark for each. All
  // three take the same room, so choosing another moves nothing below.
  const asksDone = !!frame && tab === "done";
  const ways = {
    upload: "Upload transcript",
    search: "Search mods",
    paste: "Paste a list",
  };
  const waysToAdd = () => `<div class="folder"><div id="ways" role="group" aria-label="How to add your mods">${Object.entries(ways)
    .map(([id, label], i) => `<button data-way="${id}" aria-pressed="${!i}">${label}</button>`)
    .join("")}</div>
  <div id="sheet" data-mods>
  <div data-panel="upload"><label id="drop"><b>Drop your transcript PDF here</b><span>or <u>choose a file</u></span><input id="importCodes" type="file" accept=".pdf,.csv,.txt"></label><p>Stays on your computer. Only module codes are kept.</p></div>
  <div data-panel="search" class="away"><div class="combo"><input id="moduleSearch" type="search" role="combobox" aria-expanded="false" aria-controls="moduleMatches" autocomplete="off" aria-label="Search NUS modules">
  <div id="moduleMatches" class="float" role="listbox" aria-label="NUS modules" hidden></div></div></div>
  <div data-panel="paste" class="away"><textarea id="bulkText" aria-label="Pasted text" placeholder="Paste any text with your module codes in it"></textarea><button id="bulkAdd" class="primary"></button><p><button id="copyAsk" class="text">Copy a prompt to get this list from your own AI</button>. It will see your whole transcript.</p><blockquote id="aiAsk" hidden>${aiAsk}</blockquote></div>
  </div></div>
  <div id="pickNote" role="status"></div>
  <h3 id="yourMods"></h3>
  <ul id="moduleList"></ul>`;
  const { about } = profile,
    mine = about.degrees || [];
  const pick = (id, label, options) =>
    `<label>${label}<select data-about="${id}"><option value="">Choose</option>${options}</select></label>`;
  const from = (list, value) =>
    list
      .map(
        ([id, name]) =>
          `<option value="${esc(id)}" ${id === value ? "selected" : ""}>${esc(name)}</option>`,
      )
      .join("");
  show(`${
    frame
      ? `<div class="setupFrame">${frame.head}<div class="setupBody">`
      : `<div class="profileHead"><h2>My profile</h2><button id="importBtn" aria-haspopup="dialog">Import from transcript</button></div>
  <div class="aboutMe">${pick(
    "year",
    "Year",
    from(
      years.map((y) => [y, y]),
      about.year,
    ),
  )}<label>Exchange semester<select id="semester">${from(
    // Always by date. Choosing one never changes the order.
    [...new Set([opened.id, ...semesters])].sort().map((id) => [id, semester(id).name]),
    opened.id,
  )}</select></label>${[...mine, ""].map((d, i) => (i && !d ? `<label id="moreDegree">Second degree or minor<select data-about="degree" data-n="${i}"><option value="">None</option>${degreeOptions(esc, mine)}</select></label>` : `<label>${i ? "Second degree or minor" : "Degree"}<select data-about="degree" data-n="${i}"><option value="">${i ? "None" : "Choose"}</option>${d ? `<option selected>${esc(d)}</option>` : ""}${degreeOptions(esc, mine)}</select></label>`)).join("")}${pick("campus", "ZJU campus", from([...Object.entries(homes), ["unsure", "Not sure yet"]], about.campus))}</div>`
  }
  ${asksDone ? waysToAdd() : `<${frame ? "div" : "dialog"} id="bulk" aria-label="Import from transcript" ${frame ? "hidden" : ""}>
  ${frame ? "" : '<div class="line"><h2>Import from transcript</h2><button type="button" id="closeImport" aria-label="Close">×</button></div>'}
  <label id="drop"><b>Drop your transcript PDF here</b><span>or <u>choose a file</u></span><input id="importCodes" type="file" accept=".pdf,.csv,.txt"></label>
  <p class="safe">🔒 Read here on your computer and never uploaded. Only module codes are kept.</p>
  <details id="pasteBox"><summary>Paste text instead</summary><textarea id="bulkText" aria-label="Pasted text" placeholder="Your transcript or NUSMods timetable"></textarea><button id="bulkAdd" class="primary"></button></details>
  <details><summary>Ask your own AI to list them</summary><p>Give your AI the transcript with this request, then paste its answer above. That AI will see your whole transcript.</p><blockquote id="aiAsk">${aiAsk}</blockquote><button id="copyAsk">Copy request</button></details>
  <div id="importNote" role="status"></div>
  </${frame ? "div" : "dialog"}>
  <div class="${frame ? "" : "folder"}"><div id="lists" role="group" aria-label="My modules" ${frame ? "hidden" : ""}></div>
  <div id="sheet" data-mods><p id="listHelp" ${frame ? "hidden" : ""}></p>
  <div class="combo"><input id="moduleSearch" type="search" role="combobox" aria-expanded="false" aria-controls="moduleMatches" autocomplete="off" aria-label="Search NUS modules">
  <div id="moduleMatches" class="float" role="listbox" aria-label="NUS modules" hidden></div></div>
  <div id="pickNote" role="status"></div>
  <ul id="moduleList"></ul></div></div>`}
  ${frame ? `</div>${frame.foot}</div>` : `${keep.section()}<div class="decision"><button id="store" class="primary">Done</button></div>`}`, frame ? "setup" : "profile");
  if (!frame) keep.wire(() => editProfile(openList));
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
    if (!asksDone)
      html(
        "#lists",
        Object.entries(lists)
          .map(
            ([id, l]) =>
              `<button data-list="${id}" class="list-${id}" aria-pressed="${id === tab}">${l.label} <b>${l.get().length}</b></button>`,
          )
          .join(""),
      );
    if (asksDone) $("#yourMods").textContent = `Your mods (${done.length})`;
    else $("#listHelp").textContent = lists[tab].help;
    box.placeholder = lists[tab].ask;
    // The colour of the open list follows through to its search and modules.
    $("#sheet").className = "list-" + tab;
    $("#bulkAdd").textContent = asksDone
      ? "Add these mods"
      : "Add to " + lists[tab].label;
    html(
      "#moduleList",
      lists[tab]
        .get()
        .map((code) => {
          const must = profile.must.includes(code);
          return `<li><span><button class="link" data-nus="${esc(code)}"><strong>${esc(code)}</strong> ${esc(name(code))}</button></span>${tab === "goals" && !frame && byCode.has(code) ? `<button data-find="${esc(code)}">Find ZJU courses</button>` : ""}${tab === "goals" ? `<button data-must="${esc(code)}" aria-pressed="${must}">${must ? "★ Must have" : "☆ Must have"}</button>` : ""}<button class="remove" data-drop="${esc(code)}" aria-label="Remove ${esc(code)}">×</button></li>`;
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
    panel.hidden = shut || !q || (!rows.length && /^\w{1,2}$/.test(q));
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
  function addTranscript({ done: passed, current, left, unnamed }) {
    const added = [...new Set([...passed, ...current])].filter(
      (code) => !done.includes(code),
    ).length;
    lists.done.set([...new Set([...done, ...passed, ...current])]);
    save();
    if (!frame) tab = openList = "done";
    draw();
    note(
      `Added ${added} ${added === 1 ? "mod" : "mods"} to ${lists.done.label}.` +
        (left.length
          ? ` Left out ${left.map((x) => `${x.code} (${x.grade})`).join(", ")}.`
          : "") +
        (unnamed
          ? " Your transcript has credits with no module named, such as for a placement test. Search for those modules to add them."
          : ""),
    );
    return true;
  }
  function bulk(text, source = "that text") {
    const transcript = readTranscript(text, known);
    if (transcript?.done.length || transcript?.current.length)
      return addTranscript(transcript);
    const { found, unknown } = readCodes(text, known);
    const fresh = found.filter((code) => !has(code));
    if (found.length) put(found);
    note(
      found.length
        ? `Added ${fresh.length} ${fresh.length === 1 ? "mod" : "mods"} to ${lists[tab].label}.${found.length > fresh.length ? " The rest were already there." : ""}`
        : unknown.length
          ? ""
          : "",
      unknown,
      found.length + unknown.length
        ? ""
        : `No NUS modules in ${source}. ${source === "that text" ? asksDone ? "Check what you pasted, or use Search mods." : "Check what you pasted, or search for them above." : `Is it the right file? Choose another, or ${asksDone ? "use Search mods" : "search for them above"}.`}`,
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
    // A problem shows where the student is looking.
    if (!asksDone)
      html(
        "#importNote",
        problem && !frame ? `<p class="unsure">${esc(problem)}</p>` : "",
      );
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
  // After a module is chosen the results close. Typing or pressing the box starts a new search instead of adding to the old word.
  let used = false;
  box.onclick = () => {
    if (shut) {
      shut = false;
      results();
    }
    // Chrome drops the selection just after a click, so wait for that.
    if (used) setTimeout(() => box.select());
    used = false;
  };
  box.oninput = () => {
    used = shut = false;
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
    } else if (e.key === "Escape" && !panel.hidden) {
      shut = true;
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
  // A transcript lists passed modules, never the ones to map.
  const importsTo = () => (!frame && tab === "goals" ? "done" : tab);
  function showImport(open) {
    if (frame) return;
    open ? $("#bulk").showModal() : $("#bulk").close();
  }
  if (asksDone)
    $("#ways").onclick = (e) => {
      const way = e.target.closest("[data-way]")?.dataset.way;
      if (!way) return;
      for (const b of document.querySelectorAll("[data-way]"))
        b.setAttribute("aria-pressed", b.dataset.way === way);
      for (const x of document.querySelectorAll("[data-panel]"))
        x.classList.toggle("away", x.dataset.panel !== way);
      $(`[data-panel="${way}"] :is(#moduleSearch, textarea)`)?.focus();
    };
  // It opens at the end of the window, where the buttons would cover it.
  else $("#pasteBox").ontoggle = (e) => {
    if (e.target.open) $("#pasteBox").scrollIntoView({ block: "start" });
  };
  $("#bulkAdd").onclick = () => {
    const was = tab;
    tab = importsTo();
    if (bulk($("#bulkText").value)) {
      openList = tab;
      $("#bulkText").value = "";
      showImport(false);
    } else tab = was;
    $("#pickNote").scrollIntoView({ block: asksDone ? "nearest" : "center" });
  };
  $("#copyAsk").onclick = async (e) => {
    try {
      await navigator.clipboard.writeText(aiAsk);
      e.target.textContent = "Copied";
    } catch {
      $("#aiAsk").hidden = false;
      getSelection().selectAllChildren($("#aiAsk"));
      e.target.textContent = "Press Ctrl+C to copy";
    }
  };
  async function openFile(file) {
    if (!file) return;
    // A transcript lists mods done or being taken, whichever tab is open.
    tab = openList = "done";
    note("Reading " + file.name + "…");
    try {
      const pdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
      const text = pdf
        ? await pdfText(new Uint8Array(await file.arrayBuffer()))
        : await file.text();
      if (bulk(text, file.name)) showImport(false);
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
    $("#pickNote").scrollIntoView({ block: asksDone ? "nearest" : "center" });
  }
  $("#sheet").addEventListener("mods", draw);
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
    // A press anywhere else closes the results.
    if (!panel.hidden && !e.target.closest(".combo")) {
      shut = true;
      results();
    }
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
      at = rows.findIndex((m) => m.code === b.pickmod);
      const added = !has(b.pickmod);
      added ? put([b.pickmod]) : drop(b.pickmod);
      note("");
      if (added && !frame && tab !== "goals") offerMove(b.pickmod);
      shut = true;
      results();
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
    if (b.find) return findFor(b.find);
    if (b.must) {
      toggleMust(b.must);
      draw();
    }
    if (b.fix != null) {
      target.closest("p").remove();
      if (b.fix) put([b.fix]);
    }
  };
  if (!frame) {
    // Each semester has its own courses and schedules, so the page opens again.
    $("#semester").onchange = (e) => {
      localStorage.setItem("semester", e.target.value);
      location.reload();
    };
    $("#store").onclick = () => closeTop();
    $("#importBtn").onclick = () => {
      $("#bulkAdd").textContent = "Add to " + lists[importsTo()].label;
      showImport(true);
    };
    $("#closeImport").onclick = () => showImport(false);
    $("#bulk").onclick = (e) => {
      if (e.target === e.currentTarget) showImport(false);
    };
    document.querySelectorAll("[data-about]").forEach((el) => {
      el.onchange = () => {
        if (el.dataset.about === "degree") {
          const now = [...mine];
          now[el.dataset.n] = el.value;
          about.degrees = now.filter(Boolean);
          // The faculty follows the first degree, so the two never disagree.
          const home = Object.entries(faculties).find(
            ([, own]) => about.degrees[0] in own,
          );
          if (home) about.faculty = home[0];
        } else about[el.dataset.about] = el.value;
        save();
        buildFilters();
        list();
        editProfile(tab);
        const same = [`[data-about="${el.dataset.about}"]`];
        if (el.dataset.n) same.push(`[data-n="${el.dataset.n}"]`);
        ($(same.join("")) || $("[data-about]")).focus();
      };
    });
  }
  if (!nus.courses.length)
    note("The NUS module list isn't loaded. Type full codes and press Enter.");
  draw();
  if (frame) box.focus();
}
const paint = makePaint({
  colours: () => state.colours || {},
  set(code, hex) {
    const colours = { ...state.colours, [code]: hex };
    if (!hex) delete colours[code];
    state.colours = colours;
    save();
  },
});
function hue(c, campus) {
  const key = c.code + " " + campus;
  if (!shades.has(key)) {
    const used = [...shades].filter(([k]) => k.endsWith(" " + campus));
    const times = (n) => used.filter(([, x]) => x === n).length;
    shades.set(
      key,
      [...Array(shadeCount(campus)).keys()].reduce((a, b) =>
        times(b) < times(a) ? b : a,
      ),
    );
  }
  return `shade ${campus}${shades.get(key)} ${lookOf(c.code)}`;
}
function renderOverview() {
  const mappings = allMappings(matchedPairs(), state.mappings).length;
  html(
    "#overview",
    `<button id="edurecBtn" title="Every box of EduRec's mapping form, ready to copy">${icon("file")}<span>EduRec helper${mappings ? ` (${mappings})` : ""}</span></button>`,
  );
  $("#edurecBtn").onclick = edurecHelper;
}
// Nothing opens this now that the units are gone from the top of the page.
function creditDialog(all) {
  const units = { ...state.units };
  show(`<b>${esc(planName())}</b><h2>Credit calculator</h2>
 <p>13 ZJU credits are 20 NUS units, and each course rounds up. This is from <a target="_blank" rel="noreferrer" href="https://www.nus.edu.sg/registrar/academic-information-policies/undergraduate-students/special-programmes/student-exchange-programmes">NUS's own calculator ↗</a>. Change a number if NUS gives you another.</p>
 <form id="calc">
 <div id="creditRows">${all.map((c) => `<label class="priorityRow"><span><strong>${esc(c.title)}</strong><small>${c.credit} ZJU · ${esc(state.maps[c.code]?.[0] || (bestMatch(c).m ? `Possible match ${bestMatch(c).m.code} · not counted until you choose it` : "No mapping yet · counts only if NUS takes it as an elective"))}</small></span><span><input aria-label="Units for ${esc(c.code)}" data-credit="${esc(c.code)}" type="number" min="1" max="100" step="1" value="${units[c.code] ?? ""}" placeholder="${toUnits(c.credit)}"> <small>NUS units</small></span></label>`).join("") || "<p>Add courses to this plan first.</p>"}</div>
 <div id="forecast" role="status"></div>
 <p>Approval, passing results and faculty adjustments still apply. You can bring back 24 units at most. <a href="https://www.science.nus.edu.sg/wp-content/uploads/2026/11/Credit-Transfer-Policy-for-students_20261111.pdf#page=8" target="_blank" rel="noreferrer">NUS policy, pp. 8–13 ↗</a></p>
 <button class="primary">Save calculator settings</button></form>`);
  const form = $("#calc");
  function update() {
    const fields = [...document.querySelectorAll("[data-credit]")];
    fields.forEach((el) => {
      if (el.value) units[el.dataset.credit] = +el.value;
      else delete units[el.dataset.credit];
    });
    const p = projection(all, state.maps, units);
    const unmatched = all.filter((c) => !state.maps[c.code]?.length).length;
    html(
      "#forecast",
      `<strong>${p.total} NUS units</strong> ${p.over ? p.over + " units above the limit. Choose fewer transfers." : p.total ? "" : "Nothing counts yet."}${unmatched ? `<p>Leaves out ${unmatched} ${unmatched > 1 ? "courses" : "course"} with no mapping chosen. ${allUnits(p)} if NUS took them all.</p>` : ""}${p.duplicates.length ? "<p>Matched twice, so not counted · " + esc(p.duplicates.join(", ")) + ". Choose one alternative in this plan.</p>" : ""}`,
    );
  }
  form.oninput = update;
  update();
  form.onsubmit = (e) => {
    e.preventDefault();
    update();
    state.units = units;
    save();
    closeTop();
  };
}
// The quick tour plays with an example in memory. The student's own work waits in
// "real" and nothing is saved until it is back, so a reload halfway is safe too.
function setAside() {
  if (!$("#filterBox").hidden) openFilters(false);
  $('#assist [data-assist^="close"]:not([hidden] *)')?.click();
  real = {
    state,
    done,
    goals,
    profile,
    filters,
    scope,
    term,
    shown,
    shades: [...shades],
    text: $("#search").value,
    view: document.body.dataset.view || "courses",
    top: scrollY,
  };
  state = {
    ...structuredClone(state),
    plans: [{}],
    names: ["Example"],
    active: 0,
    short: [],
    locked: [],
    held: [],
    hidden: [],
    maps: {},
    backups: {},
    news: [],
    times: {},
    mappings: [],
  };
  state.picked = state.plans[0];
  filters = { ...noFilters };
  scope = "all";
  shown = 40;
}
function putBack() {
  const was = real;
  real = null;
  ({ state, done, goals, profile, filters, scope, term, shown } =
    was);
  shades.clear();
  for (const [k, n] of was.shades) shades.set(k, n);
  $("#search").value = was.text;
  // Its Undo would bring the example back.
  $("#toast")?.remove();
  // Another tab saved in the meantime.
  if (was.changed) takeStored();
  buildFilters();
  render();
  showView(was.view);
  scrollTo(0, was.top);
}
// The first-time questions from the top, on answers that are thrown away.
function rehearseSetup() {
  if (modal.open) return;
  setAside();
  real.rehearsal = true;
  done = [];
  goals = [];
  profile = { must: [], about: {} };
  $("#search").value = "";
  render();
  setup.rehearse();
}
function tourExample() {
  const fits = (strict) => (c) => {
    const { m } = bestMatch(c),
      s = section(c, classFor(c));
    return (
      m &&
      s.meetings.length &&
      !away(s) &&
      !audience(s.audience) &&
      (!strict || !/Already|Missing/.test(assess(m, done))) &&
      search({ text: c.title })[0] === c
    );
  };
  const near = nearDepartments(profile.about).size
    ? search({ department: "near" })
    : [];
  return [true, false]
    .flatMap((strict) => [near, courses].map((all) => all.find(fits(strict))))
    .find(Boolean);
}
const tour = quickTour({
  ready: () => courses.length > 0,
  begin() {
    setAside();
    const c = tourExample();
    if (c) {
      real.c = c;
      real.at = classFor(c);
      real.m = bestMatch(c).m.code;
    }
    return c && { course: c.i, module: real.m };
  },
  // Shows the example as it is at one step, going forwards or back.
  async show({ searched, taken, starred, mapped, choosing, helper }, view) {
    const { c } = real;
    $("#search").value = c && searched ? c.title : "";
    const use = (on, value, none) => (c && on ? value : none);
    state.picked = state.plans[0] = use(taken, { [c?.code]: real.at }, {});
    state.locked = use(starred, [c?.code], []);
    state.maps = use(mapped, { [c?.code]: [real.m] }, {});
    if (c && !section(c, real.at).term.includes(term))
      term = section(c, real.at).term[0];
    if (stack.length) closeAll();
    render();
    if (view && view !== (document.body.dataset.view || "courses"))
      showView(view);
    if (c && choosing) details(c, "mapping");
    // On a slow connection the tour goes on without the helper.
    if (helper) {
      const loaded = await Promise.race([
        Promise.all([
          read(`semesters/${opened.id}/components`),
          outlinesLoaded,
        ]).then(() => true),
        new Promise((done) => setTimeout(done, 4000)),
      ]);
      if (!loaded || !real) return;
      await edurecHelper();
      if (helper === "form") document.querySelector("#edurec [data-map]")?.click();
    }
  },
  end() {
    if (stack.length) closeAll();
    putBack();
  },
});
$("#tourBtn").onclick = () => tour.start();
$("#setupBtn").onclick = () => modal.open || setup.again();
$("#privacyBtn").onclick = () =>
  show(
    privacy({
      hosted: !["127.0.0.1", "localhost"].includes(location.hostname),
      chat: pageChat,
    }),
  );
const fresh =
  !localStorage.getItem(key) &&
  !done.length &&
  !goals.length;
await agreed;
// A friend's link comes before the first questions, which wait behind a button.
if (await share.fromAddress()) {
  if (fresh && !localStorage.getItem("setup"))
    localStorage.setItem("setupLater", "1");
} else {
  setup.begin(fresh);
  if (localStorage.getItem("setup") === "finished") tour.resume();
}
keep.opened();
if (saving.trouble) toast(troubles[saving.trouble]);
// The fixed parts of the page hold marks too.
drawIcons($("#close"));
// For trying looks. Students never see it.
if (
  ["127.0.0.1", "localhost"].includes(location.hostname) &&
  new URLSearchParams(location.search).has("design")
)
  import("./design.mjs");
// For trying the first visit again. Only a server started with CROSSING_DEBUG=1 asks
// for it, so a published copy never shows it.
if ("debug" in document.documentElement.dataset)
  import("./debug.mjs").then(({ debugMenu }) =>
    debugMenu({ onboarding: rehearseSetup, tutorial: () => tour.start(true) }),
  );
