// Each semester is a folder in web/semesters, named like 2026-2027-2.
// 1 is autumn and winter, 2 is spring and summer. See docs/semesters.md.
import { days, terms } from "./core.mjs";
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const DAY = 864e5;
const at = (date) => Date.parse(date + "T00:00:00Z");
const iso = (time) => new Date(time).toISOString().slice(0, 10);
const months =
  "January February March April May June July August September October November December".split(
    " ",
  );

export function semester(id) {
  const [, from, to, n] = id.match(/^(\d{4})-(\d{4})-([12])$/) || [];
  if (!from || +to !== +from + 1) return null;
  const letters = n === "1" ? "秋冬" : "春夏";
  return {
    id,
    year: from + "-" + to,
    semester: letters,
    name: `${letters} ${from}–${to.slice(2)}`,
  };
}
// Course files say 春夏, or just one of the two.
export const idOf = ({ year, semester }) =>
  year + "-" + (/[秋冬]/.test(semester) ? 1 : 2);

// Finds a semester's courses. `read` returns a parsed file from web/, or null.
export async function findCourses(id, read) {
  const names = [`semesters/${id}/local`, `semesters/${id}/courses`];
  // Ask for both now. A student's own copy still wins.
  names.forEach(read);
  for (const name of names) {
    const data = await read(name);
    if (data) return { data, from: name };
  }
  // The older single file, and the small sample that comes with the app.
  for (const name of ["local", "pilot"]) {
    const data = await read(name);
    if (data && idOf(data) === id) return { data, from: name };
  }
  return null;
}
// The semester asked for, or the newest one that has courses.
export async function openSemester(ids, wanted, read) {
  if (ids.includes(wanted))
    return { id: wanted, ...(await findCourses(wanted, read)) };
  for (const id of [...ids].sort().reverse()) {
    const found = await findCourses(id, read);
    if (found) return { id, ...found };
  }
  const data = (await read("local")) || (await read("pilot"));
  return { id: idOf(data), data, from: "pilot" };
}

const kinds = {
  exam: "Exams",
  holiday: "Holiday",
  break: "No classes",
  swap: "Moved classes",
  date: "Other date",
};
// What is wrong with a calendar file, in words a first-time contributor can act on.
export function calendarProblems(id, calendar) {
  const found = [];
  const s = semester(id);
  if (!s) return ["The folder name must look like 2027-2028-1"];
  const first = s.year.slice(0, 4) + "-07-01",
    last = s.year.slice(5) + "-08-31";
  const date = (value, where) => {
    const ok =
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(at(value)) &&
      iso(at(value)) === value;
    if (!ok) found.push(`${where}: "${value}" is not a date like 2027-02-22`);
    return ok;
  };
  if (!Array.isArray(calendar.terms) || !Array.isArray(calendar.sources))
    return ["It needs a terms list and a sources list"];
  for (const t of calendar.terms) {
    if (!s.semester.includes(t.term) || t.term.length !== 1)
      found.push(`terms: "${t.term}" is not in this semester`);
    if (date(t.start, "terms") && new Date(at(t.start)).getUTCDay() !== 1)
      found.push(`terms: ${t.start} is not a Monday`);
    if (!(Number.isInteger(t.weeks) && t.weeks > 0 && t.weeks < 21))
      found.push("terms: weeks must be the number of teaching weeks");
  }
  for (const x of calendar.sources) {
    const where = x.from || "A source without a name";
    if (!x.from || !x.title) found.push(where + ": add from and title");
    if (!/^https:\/\/\S+$/.test(x.url))
      found.push(where + ": add the https link the dates came from");
    date(x.checked, where + " checked");
    if (x.published) date(x.published, where + " published");
    if (!Array.isArray(x.events)) {
      found.push(where + ": add an events list, which can be empty");
      continue;
    }
    if (!x.events.length && !x.note)
      found.push(where + ": say in note why there are no dates yet");
    for (const e of x.events) {
      const name = `${where}, ${e.en || "event without an English name"}`;
      if (!e.en) found.push(name);
      if (!Object.hasOwn(kinds, e.type))
        found.push(`${name}: type must be ${Object.keys(kinds).join(", ")}`);
      if (!date(e.start, name) || (e.end && !date(e.end, name))) continue;
      if (e.end && e.end < e.start)
        found.push(name + ": ends before it starts");
      if (e.start < first || (e.end || e.start) > last)
        found.push(name + ": is outside this academic year");
    }
  }
  return found;
}

// Teaching week of a date, e.g. { term: "春", week: 3 }, or null outside classes.
export function teachingWeek(calendar, date) {
  for (const t of calendar.terms) {
    const week = Math.floor((at(date) - at(t.start)) / (7 * DAY)) + 1;
    if (week >= 1 && week <= t.weeks) return { term: t.term, week };
  }
  return null;
}
const short = (date) =>
  `${+date.slice(8)} ${months[+date.slice(5, 7) - 1].slice(0, 3)}`;
const long = (date) => `${short(date)} ${date.slice(0, 4)}`;
const span = (e) =>
  `${days[(new Date(at(e.start)).getUTCDay() + 6) % 7]} ${short(e.start)}` +
  (e.end ? ` to ${short(e.end)}` : "");

function monthTable(calendar, month, events, today) {
  const start = at(month + "-01");
  const lead = (new Date(start).getUTCDay() + 6) % 7;
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  let rows = "";
  for (let monday = start - lead * DAY; monday < +end; monday += 7 * DAY) {
    const w = teachingWeek(calendar, iso(monday));
    let cells = "";
    for (let i = 0; i < 7; i++) {
      const date = iso(monday + i * DAY);
      if (!date.startsWith(month)) {
        cells += "<td></td>";
        continue;
      }
      const on = events.filter(
        (e) => e.start <= date && date <= (e.end || e.start),
      );
      // One colour per day: the event that matters most to a timetable.
      const type = ["swap", "exam", "holiday", "break", "date"].find((k) =>
        on.some((e) => e.type === k),
      );
      const text = [...new Set(on.map((e) => e.en))].join(". ");
      cells += `<td${type ? ` class="${type}" title="${esc(text)}"` : ""}${date === today ? ' aria-current="date"' : ""}>${+date.slice(8)}</td>`;
    }
    rows += `<tr><th scope="row">${w ? `<abbr title="${terms[w.term]} teaching week ${w.week}">${w.term} ${w.week}</abbr>` : ""}</th>${cells}</tr>`;
  }
  return `<table><caption>${months[+month.slice(5) - 1]} ${month.slice(0, 4)}</caption><tr><th scope="col">Week</th>${days.map((d) => `<th scope="col"><abbr title="${d}">${d[0]}</abbr></th>`).join("")}</tr>${rows}</table>`;
}
export function calendarHtml(id, calendar, today = iso(Date.now())) {
  // NUS dates are listed below but would hide ZJU's in the month view.
  const local = calendar.sources
    .filter((x) => x.from !== "NUS")
    .flatMap((x) => x.events);
  const list = [];
  if (calendar.terms.length) {
    const dates = local.flatMap((e) => [e.start, e.end || e.start]).sort();
    const from = calendar.terms[0].start.slice(0, 7);
    for (
      let d = new Date(at(from + "-01"));
      iso(+d) <= dates.at(-1);
      d.setUTCMonth(d.getUTCMonth() + 1)
    )
      list.push(monthTable(calendar, iso(+d).slice(0, 7), local, today));
  }
  const used = new Set(local.map((e) => e.type));
  return `<h2>${esc(semester(id).name)}</h2>${
    list.length
      ? `<div class="key">${Object.keys(kinds)
          .filter((k) => used.has(k))
          .map((k) => `<span class="${k}">${kinds[k]}</span>`)
          .join(
            "",
          )}</div><div class="months">${list.join("")}</div><p>The week column counts teaching weeks as printed in ZJU's calendar.</p>`
      : ""
  }${calendar.sources
    .map(
      (x) =>
        `<h3>${esc(x.from)}</h3>${x.note ? `<p>${esc(x.note)}</p>` : ""}${
          x.events.length
            ? `<ul class="dates">${[...x.events]
                .sort((a, b) => a.start.localeCompare(b.start))
                .map(
                  (e) =>
                    `<li class="${esc(e.type)}"><b>${span(e)}</b><span>${esc(e.en)}${e.zh ? ` <small lang="zh">${esc(e.zh)}</small>` : ""}</span></li>`,
                )
                .join("")}</ul>`
            : ""
        }<p class="from">Source: <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>${x.published ? `, published ${long(x.published)}` : ""}. Checked ${long(x.checked)}.</p>`,
    )
    .join("")}`;
}
