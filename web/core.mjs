import { audience, subjectWords } from "./zju.mjs";
export const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const terms = { 春: "Spring", 夏: "Summer", 秋: "Autumn", 冬: "Winter" };
export function parseTime(raw) {
  const clean = raw.replace(/[\s;；]/g, "");
  // {单周} and {双周} mean odd and even teaching weeks. A class can also meet at
  // other times in each half of the semester, as in 春周四第1,2节；夏周五第3节.
  const pattern =
    /([春夏秋冬]{0,2})(?:周|星期)([一二三四五六日天])第([\d,，、-]+)节(?:\{([单双])周\})?/g;
  if (clean.replace(pattern, "")) return [];
  const items = [];
  for (const [, term, day, nums, week] of clean.matchAll(pattern)) {
    let periods = [];
    const weeks = { 单: "odd", 双: "even" }[week];
    for (let part of nums.split(/[,，、]/)) {
      if (!/^\d+(-\d+)?$/.test(part)) return [];
      let [a, b = a] = part.split("-").map(Number);
      if (a < 1 || b > 13 || a > b) return [];
      for (let n = a; n <= b; n++) periods.push(n);
    }
    for (let p of periods) {
      let d = "一二三四五六日".indexOf(day.replace("天", "日")),
        last = items.at(-1);
      if (
        last?.day === d &&
        last.end + 1 === p &&
        last.weeks === weeks &&
        (last.term || "") === term
      )
        last.end = p;
      else
        items.push({
          day: d,
          start: p,
          end: p,
          ...(weeks ? { weeks } : {}),
          ...(term ? { term } : {}),
        });
    }
  }
  // The same time in both halves is one meeting.
  return items.filter((m, i) => {
    const same =
      m.term &&
      items
        .slice(0, i)
        .find(
          (x) =>
            x.term &&
            !x.term.includes(m.term) &&
            ["day", "start", "end", "weeks"].every((k) => x[k] === m[k]),
        );
    if (same) same.term += m.term;
    return !same;
  });
}
// The terms a meeting runs in. Most follow the class.
export const termOf = (m, section) => m.term || section.term;
export function clash(a, b) {
  return (
    [...a.term].some((t) => b.term.includes(t)) &&
    a.meetings.some((x) =>
      b.meetings.some(
        (y) =>
          x.day === y.day &&
          [...termOf(x, a)].some((t) => termOf(y, b).includes(t)) &&
          x.start <= y.end &&
          y.start <= x.end &&
          // Odd-week and even-week classes never meet.
          !(x.weeks && y.weeks && x.weeks !== y.weeks),
      ),
    )
  );
}
export function completed(s) {
  return [
    ...new Set(s.toUpperCase().match(/\b[A-Z]{2,6}\d{4}[A-Z]{0,3}\b/g) || []),
  ];
}
export function rank(courses, title, query) {
  const tokens = (s) => s.toLowerCase().match(/[a-z0-9]+/g) || [];
  const words = tokens(title).filter(
    (w) => w.length > 2 && !["and", "the", "for"].includes(w),
  );
  const q = query.trim().toLowerCase();
  return courses
    .filter((c) => (c.code + " " + c.title).toLowerCase().includes(q))
    .map((c) => {
      const hits = words.filter((w) => tokens(c.title).includes(w));
      return {
        ...c,
        hits,
        score:
          hits.length / (tokens(c.title).length + 1) +
          (c.code.toLowerCase() === q ? 2 : 0),
      };
    })
    .filter((c) => q || c.score)
    .sort((a, b) => b.score - a.score || a.code.localeCompare(b.code))
    .slice(0, 20);
}
export function parseListing(text) {
  const headers = [
    ...text.matchAll(
      /(?:【有预修要求】\s*)?([A-Z0-9_-]{5,})(?:\s*[（(](\d+)[）)])?\s+(.+?)\s*(\d+(?:\.\d+)?)\s*学分/g,
    ),
  ];
  return headers.map(([line, code, old, zh, credit], i) => {
    const part = text.slice(
      headers[i].index + line.length,
      headers[i + 1]?.index,
    );
    const sections = [];
    for (const row of part.split(/\r?\n/)) {
      const [teacher, term, raw, room, exam] = row.trim().split(/\t+/);
      if (
        !teacher ||
        !term ||
        !raw ||
        !room ||
        !exam ||
        !/^[春夏秋冬]+$/.test(term)
      )
        continue;
      sections.push({
        teacher,
        term,
        raw,
        room,
        exam,
        meetings: parseTime(raw),
      });
    }
    return {
      code,
      old: old || "",
      zh: zh.trim(),
      credit: +credit,
      requires: line.includes("预修"),
      sections,
    };
  });
}
// When each 45 minute ZJU period starts, from ZJU's 2026–27 school calendar.
// See docs/design.md.
export const starts =
  "08:00 08:50 10:00 10:50 11:40 13:25 14:15 15:05 16:15 17:05 18:50 19:40 20:30".split(
    " ",
  );
export function clock({ start, end }) {
  const [h, m] = starts[end - 1].split(":").map(Number);
  const last = h * 60 + m + 45;
  return `${starts[start - 1]}–${String(Math.floor(last / 60)).padStart(2, "0")}:${String(last % 60).padStart(2, "0")}`;
}
// Minutes between one period and the next. Neighbouring periods are not joined.
const minutes = (t) => t.split(":").reduce((h, m) => h * 60 + +m, 0);
const gapAfter = (i) => minutes(starts[i]) - minutes(starts[i - 1]) - 45;
// Every row of a timetable: periods, the breaks between them, lunch and dinner.
export const dayRows = starts.flatMap((_, n) => {
  const period = n + 1,
    row = { period, time: clock({ start: period, end: period }) };
  if (period === starts.length) return [row];
  const long = gapAfter(period);
  const [from, to] = [row.time.split("–")[1], starts[period]];
  const name = long < 45 ? "" : minutes(from) < 15 * 60 ? "Lunch" : "Dinner";
  return [row, { gap: long, name, time: `${from}–${to}` }];
});
export const periods = (m) =>
  m.start === m.end
    ? `Period ${m.start}`
    : `Periods ${m.start}–${m.end}`;
export const timeText = (m) =>
  `${clock(m)} (${periods(m).toLowerCase()}${m.weeks ? `, ${m.weeks} weeks only` : ""})`;
export const partOfDay = (m) =>
  m.start <= 5 ? "morning" : m.start <= 10 ? "afternoon" : "evening";
// Theses, graduation exams and team training are for ZJU's own final years.
const notForVisitors =
  /^本科毕业|毕业(论文|设计|实习|考试)|科研(训练|实践)|训练与比赛/;
// Higher comes first when the student has not asked for an order.
// A student who can follow Chinese doesn't need classes in English first.
export const usefulness = (c, sections, readsChinese = false) =>
  (notForVisitors.test(c.zh) ||
  (sections.length > 0 &&
    sections.every((s) => audience(s.audience)?.level === "closed"))
    ? -10
    : 0) +
  (sections.some((s) => s.meetings.length) ? 4 : 0) +
  (readsChinese
    ? 0
    : sections.some((s) => s.teachingMode?.includes("全外文"))
      ? 2
      : sections.some((s) => s.teachingMode?.includes("双语"))
        ? 1
        : 0);
const prefixes = {
  紫金港: "zijingang",
  玉泉: "yuquan",
  西溪: "xixi",
  华家池: "huajiachi",
  之江: "zhijiang",
  舟山: "zhoushan",
};
export const campusNames = {
  zijingang: "Zijingang",
  yuquan: "Yuquan",
  xixi: "Xixi",
  huajiachi: "Huajiachi",
  zhijiang: "Zhijiang",
  zhoushan: "Zhoushan",
};
// Marks likely syllable breaks, for names in a phone's narrow timetable columns.
// The browser shows a hyphen only where it breaks.
export const softHyphens = (title) =>
  title.replace(/[a-z]{7,}/gi, (word) =>
    word.replace(
      /(?<=..)(?<=[aeiouy][^aeiouy]{0,2})(?=[^aeiouyh][aeiouy].)/gi,
      "\u00ad",
    ),
  );
// Two campuses are in cities of their own. The rest are in Hangzhou.
export const cityOf = (campus) =>
  ({ zhoushan: "Zhoushan", haining: "Haining" })[campus] || "Hangzhou";
// The campus as ZJU writes it on its signs and timetables.
export const campusZh = (campus) =>
  Object.keys(prefixes).find((zh) => prefixes[zh] === campus) || "";
// Both names, as in Yuquan 玉泉, wherever a campus is named in English.
export const campusLabels = {
  ...Object.fromEntries(
    Object.entries(campusNames).map(([key, name]) => [
      key,
      name + " " + campusZh(key),
    ]),
  ),
  haining: "Haining 海宁",
};
const labelOf = Object.fromEntries(
  Object.values(campusLabels).map((label) => [label.split(" ")[0], label]),
);
const anyCampus = new RegExp(
  `\\b(${Object.keys(labelOf).join("|")})\\b(?! *[(\\u4e00-\\u9fff])`,
  "g",
);
// The same for a sentence someone else wrote. The first mention is enough.
export function withCampusZh(text) {
  const said = new Set();
  return String(text).replace(anyCampus, (name) =>
    said.has(name) ? name : (said.add(name), labelOf[name]),
  );
}
// The campus of a class, or "" when a room names none or its rooms disagree.
export function campusOf(section) {
  const found = new Set(
    (section?.room || "")
      .split(/[;；]/)
      .filter((r) => r.trim())
      .map(
        (r) =>
          Object.entries(prefixes).find(([zh]) => r.trim().startsWith(zh))?.[1],
      ),
  );
  const [only] = found;
  return found.size === 1 && only ? only : "";
}
// The campus whose colour a class takes. With rooms on two, the first one counts.
export const shadeCampus = (room = "") =>
  room
    .split(/[;；]/)
    .map((x) => campusOf({ room: x }))
    .find(Boolean) || "noplace";
// ZJU lists one room for each time, in the same order. This finds the ones that
// belong to a single meeting. A time the student added has no room of its own.
export function roomsAt(section, m) {
  const times = (section.raw || "").split(/[;；]/).filter((x) => x.trim()),
    rooms = (section.room || "").split(/[;；]/).map((x) => x.trim());
  if (section.own || times.length !== rooms.length) return [];
  const mine = rooms.filter((_, i) =>
    parseTime(times[i]).some(
      (x) =>
        x.day === m.day &&
        x.start <= m.end &&
        m.start <= x.end &&
        (x.weeks || "") === (m.weeks || ""),
    ),
  );
  return [...new Set(mine.filter(Boolean))];
}
// Does a course pass the finder's filters? Sections are its classes with known details.
export function matches(c, sections, f) {
  const range = f.credits ? f.credits.split("-").map(Number) : null;
  if (f.department && c.department !== f.department) return false;
  if (f.type && c.type !== f.type && c.type + "/" + c.group !== f.type)
    return false;
  if (range && !(c.credit >= range[0] && c.credit < range[1])) return false;
  if (f.free && c.requires) return false;
  const byClass = ["term", "day", "time", "timed", "language", "campus"];
  return !byClass.some((k) => f[k]) || sections.some((x) => classMatches(x, f));
}
// The same filters for one class of a course.
export function classMatches(s, f) {
  return (
    (!f.term || s.term === f.term) &&
    (!f.language ||
      (f.language === "either" ? ["全外文", "双语"] : [f.language]).some((x) =>
        s.teachingMode?.includes(x),
      )) &&
    (!f.campus || campusOf(s) === f.campus) &&
    // Every meeting of the week has to suit, not just one. A class with an
    // afternoon and a Friday morning is no afternoon class.
    (!f.time ||
      (s.meetings.length > 0 &&
        s.meetings.every((m) =>
          f.time === "late" ? m.start >= 3 : partOfDay(m) === f.time,
        ))) &&
    (!(f.day || f.timed) || s.meetings.some((m) => !f.day || m.day === +f.day))
  );
}
function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}
// Pick NUS codes out of any pasted text. Anything that looks like a code but is not
// a known module is reported, never dropped quietly.
export function readCodes(text, known) {
  if (!known.size) return { found: completed(text), unknown: [] };
  const clean = text
    .toUpperCase()
    .replace(/\b([A-Z]{2,4})[ \t](\d{4}[A-Z]{0,3})\b/g, (all, a, b) =>
      known.has(a + b) ? a + b : all,
    );
  const found = [],
    unknown = [];
  for (const code of new Set(
    clean.match(/\b[A-Z]{1,6}\d{3,5}[A-Z]{0,3}\b/g) || [],
  ))
    if (known.has(code)) found.push(code);
    else if (!/^(AY|SEM)\d/.test(code))
      unknown.push({
        code,
        near: [...known].filter((k) => oneEdit(code, k)).slice(0, 3),
      });
  return { found, unknown };
}
// Sort the modules on an NUS transcript by their grades. Gives null for other text.
// Grades: https://www.nus.edu.sg/registrar/docs/info/administrative-policies-procedures/transcript-information-grade-legend.pdf
export function readTranscript(text, known) {
  if (
    !/national university of singapore/i.test(text) ||
    !/transcript/i.test(text)
  )
    return null;
  const subjects = new Set(
    [...known].map((code) => code.match(/^[A-Z]+/)?.[0]),
  );
  const rows = [];
  let given = false, // under a heading for credits given without a grade
    unnamed = false; // such credits with no module named
  for (const line of text
    .toUpperCase()
    .split(/\r?\n/)
    .map((x) => x.trim())) {
    if (/^(AWARDED|EXEMPTED FROM|GRANTED)\b/.test(line)) given = unnamed = true;
    if (/^(ENROLLED|ACADEMIC YEAR)\b/.test(line)) given = false;
    const [, subject, number] =
      line.match(/^([A-Z]{2,6})\s?(\d{4}[A-Z]{0,3})(?=\s|$)/) || [];
    // A long title can wrap onto a line such as "SINCE 1945".
    if (subject && (!known.size || subjects.has(subject))) {
      rows.push({ code: subject + number, given });
      if (given) unnamed = false;
    }
    // After a long title, the grade is on a line of its own.
    const grade = line.match(
      /(?:^|\s)([ABC][+-]?|D\+?|[FSUW]|C[SUO]|I[CP]|EXE|AUD|WU)\s+(?:\d+(?:\.\d+)?|-)$/,
    )?.[1];
    if (grade && rows.length) rows.at(-1).grade ??= grade;
  }
  const done = new Set(),
    current = new Set(),
    left = new Map();
  for (const { code, grade, given } of rows)
    if (grade ? /^([A-D][+-]?|S|CS|CO|EXE)$/.test(grade) : given)
      done.add(code);
    else if (!grade || grade === "IP") current.add(code);
    else left.set(code, grade);
  // A module taken again counts by its best result.
  for (const code of done) current.delete(code);
  for (const code of [...done, ...current]) left.delete(code);
  return {
    done: [...done],
    current: [...current],
    left: [...left].map(([code, grade]) => ({ code, grade })),
    unnamed,
  };
}
// The words of a search, with each word nobody uses swapped for one that is a
// letter away, or null if nothing changed.
export function correct(words, vocabulary) {
  const known = [...vocabulary];
  const fixed = words.map((w) =>
    w.length < 4 || known.some((k) => k.includes(w))
      ? w
      : known.find((k) => oneEdit(w, k)) || w,
  );
  return fixed.some((w, i) => w !== words[i]) ? fixed : null;
}
export const vocabulary = (titles) =>
  new Set(titles.flatMap((t) => t.toLowerCase().match(/[a-z]{4,}/g) || []));
// Does text hold a word in British or American spelling?
export function holds(text, w) {
  if (text.includes(w)) return true;
  const loose = w
    .replace(/ou?r/g, "ou?r")
    .replace(/[sz](?=e|at|ing|$)/g, "[sz]");
  return loose !== w && /^[a-z]{5,}$/.test(w) && new RegExp(loose).test(text);
}
export function findModules(list, query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tight = q.replace(/\s/g, "");
  // Undergraduate modules come before postgraduate ones, which start at 5000.
  const senior = (m) => /^[a-z]+[5-9]/i.test(m.code);
  const look = (words) => {
    const score = (m) => {
      const code = m.code.toLowerCase(),
        title = m.title.toLowerCase();
      if (code === tight) return 9;
      if (code.startsWith(tight)) return 8;
      if (!words.every((w) => holds(title, w) || code.includes(w))) return 0;
      return (title.startsWith(words.join(" ")) ? 2 : 1) + (senior(m) ? 0 : 3);
    };
    return list
      .map((m) => [score(m), m])
      .filter(([s]) => s)
      .sort((a, b) => b[0] - a[0] || a[1].code.localeCompare(b[1].code))
      .slice(0, 40)
      .map(([, m]) => m);
  };
  if (/\p{Script=Han}/u.test(q)) {
    // Titles that share the most subject words, undergraduate ones first.
    const parts = subjectWords(q);
    const hits = (m) =>
      parts.filter((w) => m.title.toLowerCase().includes(w)).length -
      (senior(m) ? 1.5 : 0);
    const scored = list.map((m) => [hits(m), m]);
    const most = Math.max(...scored.map(([n]) => n));
    return most < 0.5
      ? []
      : scored
          .filter(([n]) => n >= Math.max(0.5, most - 0.5))
          .sort(
            ([n, a], [k, b]) =>
              k - n ||
              a.title.length - b.title.length ||
              a.code.localeCompare(b.code),
          )
          .slice(0, 40)
          .map(([, m]) => m);
  }
  const words = q.split(/\s+/);
  const found = look(words);
  if (found.length) return found;
  const better = correct(words, vocabulary(list.map((m) => m.title)));
  return better ? look(better) : [];
}
// Which of a course's classes can join a timetable without a clash? Takes the
// sections already chosen. A class with no known time is left out, not assumed free.
export function fitting(sections, taken) {
  return sections.flatMap((s, i) =>
    s.meetings.length && !taken.some((t) => clash(s, t)) ? [i] : [],
  );
}
const filler = new Set(
  "a an and any are at can chill class classes course courses do easy exam exams final find for from fun get give good interesting have i in is it learn less light like me mod mods module modules more my need no not of on or please really show some something study take thing taught that the there to want which with without zju".split(
    " ",
  ),
);
// Students type sentences, such as "life science on monday afternoon". Turn one
// into filters and the words that do appear in course titles. Days they want to
// avoid come back separately, because no filter does that.
export function understand(text, vocabulary) {
  const tokens = text.toLowerCase().match(/[a-z]+/g) || [];
  if (tokens.length < 3) return null;
  const filters = {},
    avoid = [],
    words = [];
  const known = [...vocabulary];
  tokens.forEach((w, i) => {
    const day =
      /^(mon|tue|wed|thu|fri|sat|sun)(s|rs?|day|sday|nesday|rsday|urday)?s?$/.exec(
        w,
      );
    const time = /^(morning|afternoon|evening)s?$/.exec(w);
    const short =
      w.length > 3 &&
      [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
      ].find((x) => x.startsWith(w));
    if (day || short) {
      const d =
        "montuewedthufrisatsun".indexOf((day?.[1] || short).slice(0, 3)) / 3;
      if (
        tokens
          .slice(Math.max(0, i - 2), i)
          .some((x) => /^(no|not|except|without|avoid)$/.test(x))
      )
        avoid.push(d);
      else filters.day = String(d);
    } else if (time) filters.time = time[1];
    else if (w === "english") filters.language = "either";
    else if (w === "bilingual") filters.language = "双语";
    else if (Object.hasOwn(campusNames, w)) filters.campus = w;
    else if (w === "campus" || filler.has(w)) return;
    // A stray letter is a slip, and would match nearly every title.
    else if ((w.length > 2 || w === "ai") && known.some((k) => k.startsWith(w)))
      words.push(w);
  });
  return words.length || Object.keys(filters).length || avoid.length
    ? { filters, avoid, words }
    : null;
}
