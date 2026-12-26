// Cards for the AI chat. Each takes a view from advisor.mjs and returns an element.
// All text goes in as text, never as HTML, because some of it is the AI's.
import { clock, days, terms } from "./core.mjs";

function el(tag, options = {}, ...children) {
  const e = document.createElement(tag);
  const { data, ...rest } = options;
  Object.assign(e, rest);
  Object.assign(e.dataset, data);
  e.append(...children.filter(Boolean));
  return e;
}
const chip = (text, tone = "") =>
  el("span", { className: "aiChip " + tone, textContent: text });
const button = (text, onclick, className = "") =>
  el("button", { type: "button", textContent: text, onclick, className });
const season = (term) => [...term].map((t) => terms[t] || t).join(" + ");
const colour = (c) => " c" + (c.i % 6);
const title = (c) =>
  el(
    "button",
    { type: "button", className: "aiTitle", data: { open: c.i } },
    c.title,
    c.zh !== c.title && el("span", { lang: "zh", textContent: c.zh }),
  );

const languages = {
  foreign: "Foreign language",
  bilingual: "Bilingual",
  "not stated": "Language not stated",
};
const facts = (x) =>
  [
    x.times !== "unknown" &&
      x.times.replace(/ \(period[^)]*?(, \w+ weeks only)?\)/g, "$1"),
    season(x.term),
    ...x.campus,
    x.c.credit + (x.c.credit === 1 ? " credit" : " credits"),
    languages[x.language],
  ]
    .filter(Boolean)
    .join(" · ");
// Three at most, the most serious first.
const badges = (x) =>
  el(
    "div",
    { className: "aiChips" },
    ...[
      x.left === 0 && chip("Full when last checked", "bad"),
      x.compare &&
        x.clashes.length > 0 &&
        chip("⚠ Clashes with " + x.clashes.join(", "), "bad"),
      !x.timed &&
        chip(
          x.times === "unknown" ? "Time not listed" : "Can't check for clashes",
          "warn",
        ),
      x.c.requires && chip("Check ZJU prerequisites", "warn"),
      x.audience && chip("For " + x.audience, "warn"),
      x.left > 0 && x.left < 6 && chip(x.left + " places left", "warn"),
      x.nus && chip("Maps to " + x.nus, "good"),
      x.compare &&
        x.timed &&
        !x.planned &&
        !x.clashes.length &&
        chip("✓ Fits your plan", "good"),
    ]
      .filter(Boolean)
      .slice(0, 3),
  );
// Things the student may want to say next.
const followUps = (view, { ask }) =>
  view.next.length > 0 &&
  el(
    "div",
    { className: "aiActions aiNext" },
    ...view.next.map((x) => button(x, () => ask(x))),
  );

function courseCard(x, { change, planName }) {
  const { c } = x;
  const card = el("div", { className: "aiCourse" + colour(c) });
  const add = button("", () => {
    x.planned = !x.planned;
    const id = c.code + "#" + (x.index + 1);
    if (x.planned)
      change({ add: { [c.code]: x.index } }, `added ${id} to ${planName()}`);
    else change({ remove: [c.code] }, `removed ${id} from ${planName()}`);
    draw();
  });
  const draw = () => {
    add.textContent = x.planned ? "✓ In " + planName() : "+ Add";
    add.className = x.planned ? "added" : "primary";
    add.title = x.planned ? "Press to remove" : "Add to " + planName();
  };
  draw();
  const save = button("☆ Save", () => {
    change({ shortlist: [c.code] }, "saved " + c.code);
    save.textContent = "★ Saved";
    save.disabled = true;
  });
  card.append(
    title(c),
    el("p", { className: "aiFacts", textContent: facts(x) }),
    badges(x),
    x.reason ? el("p", { textContent: x.reason }) : "",
    el(
      "div",
      { className: "aiActions" },
      add,
      save,
      x.more > 0 &&
        el("button", {
          type: "button",
          className: "text",
          data: { times: c.i },
          textContent:
            x.more + (x.more === 1 ? " other class" : " other classes"),
        }),
    ),
  );
  return card;
}
function courses(view, tools) {
  const box = el("div", { className: "aiCard" });
  if (view.title) box.append(el("strong", { textContent: view.title }));
  const cards = view.items.map((x) => courseCard(x, tools));
  box.append(...cards.slice(0, 5));
  if (cards.length > 5) {
    const more = button("Show " + (cards.length - 5) + " more", () =>
      more.replaceWith(...cards.slice(5)),
    );
    box.append(more);
  }
  box.append(followUps(view, tools) || "");
  return box;
}

function grid(parts, term) {
  const box = el("div", { className: "aiWeek", role: "img" });
  const now = parts.filter(({ s }) => s.term.includes(term));
  const blocks = now.flatMap(({ c, s }) => s.meetings.map((m) => ({ c, m })));
  const width = blocks.some(({ m }) => m.day > 4) ? 7 : 5;
  box.style.setProperty("--n", width);
  box.ariaLabel =
    blocks
      .map(({ c, m }) => `${c.title}, ${days[m.day]} ${clock(m)}`)
      .join("; ") || "No classes";
  days.slice(0, width).forEach((d, i) => {
    const free = !blocks.some(({ m }) => m.day === i);
    const head = el("b", { textContent: d, className: free ? "free" : "" });
    head.style.gridColumn = i + 1;
    box.append(head);
    if (free) {
      const off = el("i", { textContent: "Free" });
      off.style.gridArea = `2 / ${i + 1} / span 13`;
      box.append(off);
    }
  });
  for (const { c, m } of blocks) {
    // Odd and even week classes can share a slot, so give each half the width.
    const b = el(
      "button",
      {
        type: "button",
        className: "aiBlock" + colour(c) + (m.weeks ? " " + m.weeks : ""),
        title: `${c.title} · ${days[m.day]} ${clock(m)}${m.weeks ? " · " + m.weeks + " weeks" : ""}`,
        data: { open: c.i },
        lang: "en",
      },
      el("span", { textContent: c.title }),
      el("small", { textContent: clock(m).split("–")[0] }),
    );
    b.style.gridArea = `${m.start + 1} / ${m.day + 1} / span ${m.end - m.start + 1}`;
    box.append(b);
  }
  return box;
}
function timetable(o, { change }) {
  const box = el("div", { className: "aiOption" });
  const place = el("div");
  const show = (week) => {
    const placeCount = {};
    for (const x of Object.values(week.campus_by_day))
      placeCount[x] = (placeCount[x] || 0) + 1;
    place.replaceChildren(
      grid(o.parts, week.term),
      el(
        "div",
        { className: "aiChips" },
        week.free_days.length > 0 &&
          chip(week.free_days.join(", ") + " free", "good"),
        ...Object.entries(placeCount).map(([name, n]) =>
          chip(
            (name === "unknown" ? "Campus not listed" : name) +
              " · " +
              n +
              (n === 1 ? " day" : " days"),
            name.includes("+") ? "warn" : "place",
          ),
        ),
        ...week.campus_changes
          .filter((x) => x.too_short)
          .map((x) =>
            chip(`${x.day}: ${x.minutes} min to reach ${x.to}`, "bad"),
          ),
        chip(o.credits + " ZJU credits"),
        ...o.full.map((x) => chip("Full when last checked: " + x, "bad")),
        ...o.exams.map((x) => chip("Exams clash: " + x, "bad")),
      ),
    );
  };
  const tabs = el("div", { className: "aiSeasons" });
  o.weeks.forEach((week, i) => {
    const tab = button(terms[week.term] || week.term, () => {
      for (const t of tabs.children) t.setAttribute("aria-pressed", t === tab);
      show(week);
    });
    tab.setAttribute("aria-pressed", i === 0);
    tabs.append(tab);
  });
  show(o.weeks[0]);
  const noTime = o.parts.filter(({ s }) => !s.meetings.length);
  const use = button(
    "Save as a new plan",
    () => {
      change(o.change, `saved the timetable "${o.name}" as a new plan`);
      use.textContent = "✓ Saved as a new plan";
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
    place,
    noTime.length
      ? el("p", {
          className: "aiWarn",
          textContent:
            "Time not listed: " + noTime.map(({ c }) => c.title).join(", "),
        })
      : "",
    use,
  );
  return box;
}
function timetables(view, tools) {
  const box = el("div", { className: "aiCard" });
  if (view.options.length === 1) {
    box.append(timetable(view.options[0], tools), followUps(view, tools) || "");
    return box;
  }
  const slot = el("div");
  const tabs = el("div", { className: "aiTabs" });
  view.options.forEach((o, i) => {
    const element = timetable(o, tools);
    const tab = button(o.name, () => {
      for (const t of tabs.children) t.setAttribute("aria-pressed", t === tab);
      slot.replaceChildren(element);
    });
    tab.setAttribute("aria-pressed", i === 0);
    tabs.append(tab);
    if (!i) slot.append(element);
  });
  box.append(tabs, slot, followUps(view, tools) || "");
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
        data: { assoc: view.course.i },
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
      x.rider === "spare" && chip("Only if seats are left", "warn"),
      x.rider === "student" && chip("Student bus", "good"),
      x.rider === "grad" && chip("Graduate students"),
      x.classOnly && chip("Class days only", "warn"),
      x.note && el("small", { textContent: x.note }),
    );
  // Two buses that differ only in where they go next read as one.
  const same = (a, b) =>
    ["bus", "depart", "arrive", "rider"].every((k) => a[k] === b[k]) &&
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
    const more = button("Show " + (rows.length - 5) + " more", () =>
      more.replaceWith(...rows.slice(5)),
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

const kinds = { buses, courses, guide, timetables, confirm, choices };
export const card = (view, tools) => kinds[view.kind](view, tools);
