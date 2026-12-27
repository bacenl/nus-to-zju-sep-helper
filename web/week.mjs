// Draws a week of classes. My plan and the chat's timetables both use it, so they
// always look the same. The styles are under Timetable in style.css.
import {
  campusOf,
  campusZh,
  clash,
  clock,
  dayRows,
  days,
  periods,
  roomsAt,
  shadeCampus,
  softHyphens,
  termOf,
  timeText,
} from "./core.mjs";
import { icon } from "./icons.mjs";

const safe = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
export const dayZh = (i) => "周" + "一二三四五六日"[i];
// Written the way ZJU does, so it reads as part of the time and never as a place.
export const zjuPeriods = (m) =>
  `<span class="period" title="${periods(m)}"><span aria-hidden="true" lang="zh">第${m.start === m.end ? m.start : m.start + "–" + m.end}节</span><span class="unseen">${periods(m)}</span></span>`;
// Lunch is after period 5 and dinner after period 10.
const lastAfternoon = 10;

// Many names start the same way, and a narrow column shows only the start.
const shortName = (title) =>
  title.replace(/^(an )?introduction (to|of) (the )?(?=\S)/i, "");

// parts are the classes as { c: course, s: section }. small is for the chat. It
// leaves out the evening when nothing meets then. With change, pressing a class is for
// changing its time instead of reading about it. Then a part can also be an option, a
// class to change to, and the class it would replace is the one switching.
export function week(
  parts,
  term,
  { hue, small = false, change = false, switching = "" } = {},
) {
  const during = (s) => ({
    term: s.term.includes(term) ? term : "",
    meetings: s.meetings.filter((m) => termOf(m, s).includes(term)),
  });
  // Odd and even weeks of one class share a block when they overlap.
  const blocks = [];
  for (const part of parts) {
    const { c, s } = part;
    for (const m of during(s).meetings) {
      const same = blocks.find(
        (x) =>
          x.part === part &&
          x.day === m.day &&
          x.weeks === m.weeks &&
          x.start <= m.end &&
          m.start <= x.end,
      );
      if (same) {
        same.times.push(m);
        same.start = Math.min(same.start, m.start);
        same.end = Math.max(same.end, m.end);
      } else
        blocks.push({
          day: m.day,
          weeks: m.weeks,
          start: m.start,
          end: m.end,
          times: [m],
          c,
          s,
          part,
        });
    }
  }
  const width = blocks.some((m) => m.day > 4) ? 7 : 5;
  const shown = days.slice(0, width);
  const early = small && blocks.every((m) => m.end <= lastAfternoon);
  // A day with a class in only odd or only even weeks is split down the middle.
  const isSplit = (day) => blocks.some((m) => m.day === day && m.weeks);
  // Row 1 holds the day names. Period n is on row 2n, breaks are in between.
  // Every day is two columns wide, so half a day can hold one kind of week.
  let grid =
    `<small class="at" lang="zh" title="Period">${small ? "" : "节次"}</small>` +
    shown
      .map(
        (d, i) =>
          `<strong title="${d}"><span lang="zh" aria-hidden="true">${dayZh(i)}</span><span class="unseen">${d}</span>${isSplit(i) ? '<small lang="zh"><span title="Odd weeks">单周</span><span title="Even weeks">双周</span></small>' : ""}</strong>`,
      )
      .join("");
  const meals = { Lunch: "午餐", Dinner: "晚餐" };
  for (const row of early
    ? dayRows.slice(0, 2 * lastAfternoon - 1)
    : dayRows)
    grid += row.period
      ? `<small class="at"><b>${zjuPeriods({ start: row.period, end: row.period })}</b>${small ? row.time.split("–")[0] : row.time}</small>` +
        shown.map((_, i) => `<i class="${isSplit(i) ? "split" : ""}"></i>`).join("")
      : `<div class="gap ${row.name ? row.name.toLowerCase() : row.gap > 10 ? "pause" : ""}">${row.name && `<b lang="zh" title="${row.name}">${meals[row.name]}</b> ${row.time}`}</div>`;
  const overlaps = (x, y) =>
    x !== y && x.day === y.day && x.start <= y.end && y.start <= x.end;
  const together = (m, test) => {
    const group = new Set([m]);
    for (const x of group)
      for (const y of blocks) if (test(x, y)) group.add(y);
    return [...group];
  };
  // Beside a class of every week, one of odd or even weeks takes a full lane too.
  // On its own it takes its half of the day.
  for (const m of blocks) {
    const group = together(m, overlaps);
    m.whole = group.some((x) => !x.weeks);
  }
  // Classes at the same time share the width. Odd and even weeks never meet.
  const meets = (x, y) =>
    overlaps(x, y) && (x.whole || !(x.weeks && y.weeks && x.weeks !== y.weeks));
  // The student's own classes keep the left, and options go beside them.
  const isOption = (m) => m.part.option != null;
  blocks.sort(
    (x, y) =>
      isOption(x) - isOption(y) || x.day - y.day || x.start - y.start,
  );
  for (const m of blocks) {
    const taken = blocks.filter((x) => meets(m, x)).map((x) => x.lane);
    m.lane = 0;
    while (taken.includes(m.lane)) m.lane++;
  }
  const lanesFor = (m) =>
    1 + Math.max(...together(m, meets).map((x) => x.lane));
  // How many lanes each half of a day has to hold.
  const need = shown.map(() => 0.75);
  let events = "";
  for (const m of blocks) {
    const { c, s } = m,
      { option, clashes = [] } = m.part,
      isOne = isOption(m);
    const long = m.end - m.start + 1;
    const clashing = parts.some(
      (x) =>
        x.c !== c &&
        x.option == null &&
        clash({ term, meetings: m.times }, during(x.s)),
    );
    const lanes = lanesFor(m),
      half = m.whole ? 2 : 1,
      column = 2 + 2 * m.day + (!m.whole && m.weeks === "even" ? 1 : 0);
    need[m.day] = Math.max(need[m.day], lanes / half);
    const at = [...new Set(m.times.flatMap((t) => roomsAt(s, t)))].join("; ");
    const zh = campusZh(campusOf({ room: at || s.room }));
    // The options are all one course, so the teacher is what tells them apart.
    const name = isOne
      ? s.teacher?.split(/[;；]/)[0].trim() || c.title
      : small
        ? shortName(c.title)
        : c.title;
    const bad = clashing || clashes.length > 0;
    const only =
      m.weeks &&
      `${m.whole ? `<small class="only" lang="zh" aria-hidden="true">${m.weeks === "odd" ? "单周" : "双周"}</small>` : ""}<span class="unseen">${m.weeks} weeks</span>`;
    const cells = `<span style="--lines:${Math.max(1, long)}"><b${isOne ? ' lang="zh"' : ""}>${bad ? icon("warn") + " " : ""}${safe(isOne ? name : softHyphens(name))}</b>${m.times.map((t) => `<small class="time">${small ? clock(t).split("–")[0] : clock(t).replace("–", "–<wbr>")}</small>`).join("")}${zh && long > 1 ? `<small class="where" lang="zh">${icon("place")}${zh}</small>` : ""}${only || ""}</span>`;
    const about = [
      c.code,
      c.title,
      // All its times, since pressing one picks them all.
      ...(isOne ? s.meetings : m.times).map(
        (t) => `${days[t.day]} ${timeText(t)}`,
      ),
      s.room,
      isOne && s.teacher,
      clashes.length && "Clashes with " + clashes.join(", "),
    ]
      .filter(Boolean)
      .join(" · ");
    const does = !change
      ? ""
      : isOne
        ? "Change to: "
        : c.code === switching
          ? "Your class now. Press to keep it: "
          : "Change time: ";
    const data = change
      ? `data-code="${safe(c.code)}"${isOne ? ` data-option="${option}"` : ""}`
      : `data-open="${c.i}"`;
    const look = [
      "block",
      hue(c, shadeCampus(at || s.room)),
      bad && "clashing",
      (lanes > 1 || m.weeks) && "slim",
      switching && lanes > 2 && "thin",
      isOne && "option",
      !isOne && c.code === switching && "switching",
    ];
    events += `<button type="button" ${data} title="${safe(does + about)}" class="${look.filter(Boolean).join(" ")}" style="grid-column:${column}/span ${half};grid-row:${2 * m.start}/span ${2 * long - 1};width:calc(${100 / lanes}% - ${isOne && lanes > 3 ? 3 : 6}px);margin-left:calc(${(m.lane * 100) / lanes}% + ${isOne && lanes > 3 ? 1 : 3}px)">${cells}</button>`;
  }
  // While a time is being changed, a day grows until every option can be pressed.
  const least = (i) => {
    const usual = isSplit(i) ? "var(--half)" : "0px";
    return switching ? `max(${usual}, ${need[i]} * var(--lane))` : usual;
  };
  return {
    html: `<div class="base">${grid}</div>${events}`,
    empty: !blocks.length,
    halves: blocks.some((m) => m.weeks),
    early,
    // A split day gets more room, since each half still has to be read.
    columns: shown
      .map(
        (_, i) =>
          `repeat(2, minmax(${least(i)}, ${isSplit(i) ? 0.85 : 0.5}fr))`,
      )
      .join(" "),
    // The week is then wider than its place, and slides sideways.
    width: switching
      ? `calc(var(--at) + 2 * (${shown.map((_, i) => least(i)).join(" + ")}))`
      : "",
  };
}
