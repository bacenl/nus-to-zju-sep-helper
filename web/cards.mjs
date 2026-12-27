// Cards for the AI chat. Each takes a view from advisor.mjs and returns an element.
// All text goes in as text, never as HTML, because some of it is the AI's.
import { drawIcons, icon } from "./icons.mjs";
import {
  campusNames,
  campusOf,
  campusZh,
  shadeCampus,
  clock,
  days,
  termOf,
  terms,
  withCampusZh,
} from "./core.mjs";
import { dayZh, week } from "./week.mjs";

function el(tag, options = {}, ...children) {
  const e = document.createElement(tag);
  const { data, ...rest } = options;
  if (typeof rest.textContent === "string")
    rest.textContent = withCampusZh(rest.textContent);
  Object.assign(e, rest);
  Object.assign(e.dataset, data);
  e.append(...children.filter(Boolean));
  return e;
}
const chip = (text, tone = "") =>
  drawIcons(el("span", { className: "aiChip " + tone, textContent: text }));
const button = (text, onclick, className = "") =>
  drawIcons(
    el("button", { type: "button", textContent: text, onclick, className }),
  );
// Changes a button's words. They go in as text, then the marks become icons.
const reword = (b, text) => {
  b.textContent = text;
  drawIcons(b);
};
const title = (c) =>
  el(
    "button",
    { type: "button", className: "aiTitle", data: { open: c.i } },
    c.title,
    c.zh !== c.title && el("span", { lang: "zh", textContent: c.zh }),
  );
// "Zijingang + Yuquan" from advisor.mjs, as ZJU writes it.
const inChinese = Object.fromEntries(
  Object.entries(campusNames).map(([key, name]) => [name, campusZh(key)]),
);
const place = (names) =>
  names
    .split(" + ")
    .map((x) => inChinese[x] || x)
    .join(" + ");
const dayOf = (name) => dayZh(days.indexOf(name));
// One line for each meeting: 周二 08:00–09:35.
const meetingLines = (s) =>
  s.meetings.map((m) =>
    [
      termOf(m, s) !== s.term && m.term,
      dayZh(m.day),
      clock(m),
      { odd: "单周", even: "双周" }[m.weeks],
    ]
      .filter(Boolean)
      .join(" "),
  );

// Things the student may want to say next. Only the newest answer has them.
export const followUps = (texts, { ask }) =>
  el(
    "div",
    { className: "aiNext" },
    ...texts.slice(0, 2).map((x) => button(x, () => ask(x))),
  );

// The finder's own card, from app.mjs. The AI is told what the student pressed.
function courseOf(x, { courseCard, planClass, planName, pressed }) {
  const { c } = x,
    card = courseCard(c, x.index, {
      note: [x.before && "✓ Mapped before.", x.reason]
        .filter(Boolean)
        .join(" "),
      left: x.left,
      mapping: x.mapping,
    });
  card.className = "aiCourse";
  card.addEventListener("click", () => {
    const was = planClass(c);
    // The page itself handles the press. Look again once it has.
    setTimeout(() => {
      const now = planClass(c);
      if (now === was) return;
      pressed(
        now == null
          ? `removed ${c.code}#${was + 1} from ${planName()}`
          : `added ${c.code}#${now + 1} to ${planName()}`,
      );
    });
  });
  return card;
}
function courses(view, tools) {
  const box = el("div", { className: "aiCard" });
  if (view.title) box.append(el("strong", { textContent: view.title }));
  if (view.note) box.append(el("p", { textContent: view.note }));
  const cards = view.items.map((x) => courseOf(x, tools));
  // The rest are on the page too, only hidden, because app.mjs keeps a card up to date
  // with the schedule for as long as it is on the page.
  box.append(...cards);
  if (cards.length > 3) {
    const rest = cards.slice(3);
    for (const card of rest) card.hidden = true;
    const more = button(
      "Show " + rest.length + " more courses",
      () => {
        for (const card of rest) card.hidden = false;
        more.remove();
      },
      "showMore",
    );
    box.append(more);
  }
  return box;
}

const modName = ({ code, title }) =>
  el(
    "p",
    { className: "aiMod" },
    el(
      "button",
      { type: "button", className: "link", data: { nus: code } },
      el("b", { textContent: code }),
      title && " " + title,
    ),
  );
// Every NUS module that was asked about, each with its ZJU courses as full cards.
function mods(view, tools) {
  const box = el("div", { className: "aiCard" });
  box.append(el("strong", { textContent: view.title }));
  if (view.note) box.append(el("p", { textContent: view.note }));
  const found = view.groups.filter((g) => g.items.length),
    none = view.groups.filter((g) => !g.items.length);
  box.append(
    ...found.map((g) =>
      el(
        "div",
        { className: "aiGroup" },
        modName(g),
        ...g.items.map((x) => courseOf(x, tools)),
      ),
    ),
    ...leftOut(none, tools),
  );
  return box;
}
// Modules without a place, what stood in the way and the closest class.
const leftOut = (list, tools) =>
  list.map((g) => {
    const near = g.near || g.closest;
    return el(
      "div",
      { className: "aiGroup" },
      modName(g),
      el("p", { className: "aiWhy", textContent: g.why }),
      near?.c && courseOf(near, tools),
    );
  });

// The classes under a week, each with its full name. One that meets only in the
// other half stays in the list, so it never seems to be missing.
function classList(parts, term, colours, mappingText) {
  return el(
    "ul",
    { className: "aiClasses" },
    ...parts.map(({ c, s, mapping, locked }) => {
      const campus = campusZh(campusOf(s));
      const row = el(
        "li",
        {},
        el("i", { className: colours(c, shadeCampus(s.room)) }),
        el(
          "span",
          {},
          title(c),
          locked
            ? el("span", {
                className: "aiLocked",
                title: "Locked. This class stays",
                innerHTML: icon("lock") + '<span class="unseen">Locked</span>',
              })
            : "",
        ),
        el("small", {
          textContent: [
            s.term,
            ...(s.meetings.length ? meetingLines(s) : ["Time not listed"]),
          ].join(" · "),
        }),
      );
      const facts = row.querySelector("small");
      facts.append(
        [campus, mappingText(c, mapping)]
          .filter(Boolean)
          .map((x) => " · " + x)
          .join(""),
      );
      const now = s.term.includes(term);
      row.classList.toggle("other", !now);
      if (!now) row.append(el("em", { textContent: `Only in ${s.term}` }));
      return row;
    }),
  );
}
function timetable(o, { change, hue, mappingText }) {
  const box = el("div", { className: "aiOption" });
  const slot = el("div");
  // Kept for this card, so a course has the same colour in both halves.
  const kept = new Map();
  const colours = (c, campus) => {
    const key = c.code + campus;
    if (!kept.has(key)) kept.set(key, hue(c, campus));
    return kept.get(key);
  };
  const show = (now) => {
    const drawn = week(o.parts, now.term, {
      hue: colours,
      small: true,
    });
    const grid = el("div", { className: "week small", innerHTML: drawn.html });
    grid.classList.toggle("halves", drawn.halves);
    grid.classList.toggle("early", drawn.early);
    grid.style.setProperty("--days", drawn.columns);
    if (drawn.empty)
      grid.append(
        el("div", {
          className: "blank",
          textContent: "No classes in " + now.term,
        }),
      );
    const places = [...new Set(Object.values(now.campus_by_day))]
      .flatMap((x) => x.split(" + "))
      .filter((x) => x !== "unknown");
    const warnings = [
      ...now.campus_changes
        .filter((x) => x.too_short)
        .map((x) =>
          chip(
            `⚠ ${dayOf(x.day)}: ${x.minutes} min to reach ${place(x.to)}`,
            "bad",
          ),
        ),
      ...(o.untimed || []).map((x) =>
        chip("No time listed, so check for clashes: " + x, "bad"),
      ),
      ...(o.unready || []).map((x) =>
        chip("Prerequisites not met: " + x, "bad"),
      ),
      ...o.full.map((x) => chip("Full when last checked: " + x, "bad")),
      ...o.exams.map((x) => chip("Exams clash: " + x, "bad")),
    ];
    slot.replaceChildren(
      grid,
      el("p", {
        className: "aiFacts",
        textContent: [
          now.free_days.length > 0 &&
            now.free_days.map(dayOf).join(" ") + " free",
          [...new Set(places)].map(place).join(" + "),
          o.credits + " ZJU credits",
        ]
          .filter(Boolean)
          .join(" · "),
      }),
      warnings.length ? el("div", { className: "aiChips" }, ...warnings) : "",
      classList(o.parts, now.term, colours, mappingText),
    );
  };
  const tabs = el("div", { className: "aiSeasons" });
  o.weeks.forEach((half, i) => {
    const n = o.parts.filter(({ s }) => s.term.includes(half.term)).length;
    const tab = button(half.term, () => {
      for (const t of tabs.children) t.setAttribute("aria-pressed", t === tab);
      show(half);
    });
    tab.append(" ", el("small", { textContent: n }));
    tab.title = `${terms[half.term] || ""}, ${n} ${n === 1 ? "class" : "classes"}`;
    tab.setAttribute("aria-pressed", i === 0);
    tabs.append(tab);
  });
  show(o.weeks[0]);
  const use = button(
    "Save schedule",
    () => {
      change(o.change, `saved the timetable "${o.name}" as a new schedule`);
      reword(use, "✓ Saved as a new schedule");
      use.disabled = true;
    },
    "primary",
  );
  box.append(
    el(
      "div",
      { className: "aiHead" },
      el("strong", { textContent: o.name }),
      o.weeks.length > 1 ? tabs : "",
    ),
    o.reason ? el("p", { textContent: o.reason }) : "",
    slot,
    use,
  );
  return box;
}
function timetables(view, tools) {
  const box = el("div", { className: "aiCard" });
  if (view.note)
    box.append(el("p", { className: "aiSaid", textContent: view.note }));
  if (view.changes)
    box.append(
      el(
        "ul",
        { className: "aiChanges" },
        ...view.changes.map((x) => el("li", { textContent: x })),
      ),
    );
  if (view.wishes?.length)
    box.append(
      el("p", {
        className: "aiFacts",
        textContent: "Keeping to: " + view.wishes.join(" · "),
      }),
    );
  const missed = (view.mods || []).filter((x) => !x.fits);
  const rest = missed.length
    ? [
        el("strong", { textContent: "Not in this schedule" }),
        ...leftOut(missed, tools),
      ]
    : [];
  if (view.options.length === 1) {
    box.append(timetable(view.options[0], tools), ...rest);
    return box;
  }
  const slot = el("div");
  const tabs = el("div", { className: "aiTabs" });
  view.options.forEach((o, i) => {
    const element = timetable(o, tools);
    const tab = button(o.name, () => {
      for (const t of tabs.children) t.setAttribute("aria-pressed", t === tab);
      slot.replaceChildren(element);
      // "This schedule" is the one last opened.
      tools.opened?.(o.draft);
    });
    tab.setAttribute("aria-pressed", i === 0);
    tabs.append(tab);
    if (!i) slot.append(element);
  });
  box.append(tabs, slot);
  return box;
}

function confirm(view, { change }) {
  const box = el("div", { className: "aiCard" });
  box.append(el("strong", { textContent: view.title }));
  const boxes = view.rows.map(([code, name]) => {
    const tick =
      view.pick &&
      el("input", { type: "checkbox", checked: true, value: code });
    box.append(
      el(
        view.pick ? "label" : "div",
        { className: "aiRow" },
        tick || "",
        el("b", { textContent: code }),
        el("span", { textContent: name }),
      ),
    );
    return tick;
  });
  if (view.note) box.append(el("p", { textContent: view.note }));
  if (view.blocked) {
    box.append(
      el("button", {
        type: "button",
        data: { nus: view.module, for: view.course.i },
        textContent: "Check prerequisites",
      }),
    );
    return box;
  }
  const go = button(
    view.button,
    () => {
      const wanted =
        view.pick && boxes.filter((x) => x.checked).map((x) => x.value);
      if (view.pick && !wanted.length) return;
      change(
        view.pick ? { [view.change]: wanted } : view.change,
        view.pick
          ? `added ${wanted.join(", ")} to ${view.change}`
          : `chose the mapping ${view.rows.map((r) => r[1]).join(" to ")}`,
      );
      boxes.forEach((x) => x && (x.disabled = true));
      go.replaceWith(chip("✓ " + view.done, "good"));
    },
    "primary",
  );
  box.append(go);
  return box;
}

function choices(view, { ask }) {
  const box = el("div", { className: "aiCard" });
  if (view.title) box.append(el("strong", { textContent: view.title }));
  box.append(
    el(
      "div",
      { className: "aiChoices" },
      ...view.options.map((x) => button(x, () => ask(x))),
    ),
  );
  return box;
}

function buses(view) {
  const box = el("div", { className: "aiCard" });
  const when = [
    view.day,
    view.leave_after && "after " + view.leave_after,
    view.arrive_by && "arriving by " + view.arrive_by,
  ].filter(Boolean);
  box.append(
    el("strong", {
      textContent:
        `${view.from} → ${view.to}` +
        (when.length ? " · " + when.join(", ") : ""),
    }),
  );
  const row = (x) =>
    el(
      "div",
      { className: "aiBus" },
      el("b", {
        textContent:
          (x.depart || "Time not listed") + (x.arrive ? " → " + x.arrive : ""),
      }),
      el("span", { textContent: "Bus " + x.bus }),
      !view.day &&
        chip(
          {
            weekday: "Mon–Fri",
            weekend: "Sat–Sun",
            daily: "Daily",
            "mon-thu": "Mon–Thu",
          }[x.days] || x.days,
        ),
      x.classOnly && chip("Class days only", "warn"),
      x.note && el("small", { textContent: x.note }),
    );
  // Two buses that differ only in where they go next read as one.
  const same = (a, b) =>
    ["bus", "depart", "arrive"].every((k) => a[k] === b[k]) &&
    (view.day || a.days === b.days);
  const rows = view.trips
    .filter((x, i, all) => !all.slice(0, i).some((y) => same(x, y)))
    .map((x) => {
      const both = view.trips.filter((y) => same(x, y));
      return row({
        ...x,
        classOnly: both.every((y) => y.classOnly),
        note: both
          .map((y) => y.note)
          .filter(Boolean)
          .join(" "),
      });
    });
  if (!rows.length)
    box.append(
      el("p", {
        textContent: "No bus that students can take. Try the metro or a taxi.",
      }),
    );
  box.append(...rows.slice(0, 5));
  if (rows.length > 5) {
    const more = button(
      "Show " + (rows.length - 5) + " more buses",
      () => more.replaceWith(...rows.slice(5)),
      "showMore",
    );
    box.append(more);
  }
  box.append(
    el("p", {
      textContent: `ZJU timetable of ${view.timetable_date}. Not for holidays.`,
    }),
  );
  return box;
}
function guide(view) {
  const box = el("div", { className: "aiCard" });
  for (const item of view.items)
    box.append(
      el(
        "div",
        { className: "aiAnswer" },
        el("strong", { textContent: item.q }),
        ...item.a.split("\n\n").map((text) => el("p", { textContent: text })),
        el(
          "div",
          { className: "aiChips" },
          ...item.sources.map(({ title, url }) =>
            el("a", {
              href: url,
              target: "_blank",
              rel: "noopener",
              textContent: title,
            }),
          ),
        ),
      ),
    );
  box.append(el("p", { textContent: "Checked " + view.checked + "." }));
  return box;
}

const kinds = { buses, courses, guide, timetables, confirm, choices, mods };
export const card = (view, tools) => kinds[view.kind](view, tools);
