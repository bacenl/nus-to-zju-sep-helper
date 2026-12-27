// The "Cook schedules" window. app.mjs passes in its state and helpers. Nothing
// here changes the student's real schedule until they press Save schedule.
import { scale } from "./scale.mjs";
import { makeDivider } from "./columns.mjs";
import { allowed, cook, lastPeriod } from "./schedule.mjs";
import {
  campusOf,
  campusZh,
  clock,
  days,
  roomsAt,
  shadeCampus,
  termOf,
} from "./core.mjs";
import { icon, icons } from "./icons.mjs";
import { week } from "./week.mjs";

// These stay while the page is open, so looking at a course and coming back, or
// closing the window by accident, loses nothing. A copy is saved for the next visit.
const limits = { free: [], from: 1, to: lastPeriod };
let max = null,
  mix = null;

// Lunch is row 6 and dinner is row 12.
const rowOf = (period) => period + (period > 5) + (period > 10);
// The shape of a week and its courses, so many can be compared at a glance.
function shape(picks, hue, esc) {
  const blocks = picks.flatMap(({ course, section }) =>
    section.meetings.map((m) => ({
      ...m,
      term: termOf(m, section),
      course,
      look: hue(
        course,
        shadeCampus(roomsAt(section, m).join(";") || section.room),
      ),
    })),
  );
  const n = blocks.some((m) => m.day > 4) ? 7 : 5;
  // Two classes share a slot in different halves or weeks. Each gets one side.
  const side = (m) => {
    const other = blocks.find(
      (x) => x !== m && x.day === m.day && x.start <= m.end && m.start <= x.end,
    );
    if (!other) return "";
    return (m.weeks && other.weeks ? m.weeks === "odd" : /[春秋]/.test(m.term) && !/[春秋]/.test(other.term))
      ? "left"
      : "right";
  };
  return `<span class="shape" style="--n:${n}">${days
    .slice(0, n)
    .map((d) => `<b>${d}</b>`)
    .join(
      "",
    )}<span class="slots"><u style="grid-row:6"></u><u style="grid-row:12"></u>${blocks
    .map(
      (m) =>
        `<i class="${m.look} ${side(m)}" style="grid-column:${m.day + 1};grid-row:${rowOf(m.start)}/${rowOf(m.end) + 1}"></i>`,
    )
    .join("")}</span></span><span class="inWeek">${picks
    .map(({ course: c, section }) => {
      const looks = new Set(
        blocks.filter((m) => m.course === c).map((m) => m.look),
      );
      if (!looks.size) looks.add(hue(c, shadeCampus(section.room)));
      return `<span title="${esc(c.title)}">${[...looks].map((x) => `<i class="${x}"></i>`).join("")}<span>${esc(c.title)}</span></span>`;
    })
    .join("")}</span>`;
}

// Saved as course codes, because the courses themselves come from ZJU's list.
const lists = ["courses", "dropped", "ideas"];
function remember(app) {
  const codes = mix && {
    ...mix,
    ...Object.fromEntries(lists.map((x) => [x, mix[x].map((c) => c.code)])),
  };
  app.remember({ limits, max, mix: codes });
}
function recall(app) {
  try {
    const saved = app.remembered(),
      { free, from, to } = saved.limits;
    const isPeriod = (n) => Number.isInteger(n) && n >= 1 && n <= lastPeriod;
    if (Array.isArray(free) && isPeriod(from) && isPeriod(to) && from <= to)
      Object.assign(limits, { free: free.filter((d) => d in days), from, to });
    // The schedule or the course list has changed since, so start from those.
    if (saved.mix?.key !== app.key()) return;
    const back = { ...saved.mix };
    for (const x of lists) back[x] = back[x].map(app.course);
    if (!lists.every((x) => back[x].every(Boolean))) return;
    if (![back.starred, back.missing].every(Array.isArray) || !back.pins) return;
    max = Number.isInteger(saved.max) ? saved.max : null;
    mix = back;
  } catch {
    // Nothing saved, or nothing readable. The window starts afresh.
  }
}

let recalled = false;
export function openCook(app) {
  if (!recalled) recall(app);
  recalled = true;
  const { esc, sectionsOf, hue } = app;
  if (mix?.key !== app.key()) {
    const { courses, starred, missing, pins = {} } = app.start();
    mix = { key: app.key(), courses, starred, missing, pins, dropped: [] };
    mix.ideas = app.ideas(courses);
    max = null;
    app.freeShades([]);
  }
  // What the student's own schedule says, to see what a course's page changed.
  const own = () => new Map(app.all.map((c) => [c, [app.must(c), app.chosen(c)].join()]));
  let before = own(),
    result,
    opened = null, // the schedule shown big
    half = app.halves[0],
    shown = 12,
    offered = 5;
  const wide = matchMedia("(min-width: 1000px)");
  const starred = (c) => mix.starred.includes(c.code);
  const most = () =>
    Math.max(
      1,
      mix.starred.length,
      Math.min(mix.courses.length, max ?? 6),
    );

  // A suggestion takes the plain campus colour, and its own shade once added.
  const placesOf = (c, plain) => {
    const { [c.code]: pin } = mix.pins;
    const all = sectionsOf(c);
    const some = all[pin] ? [all[pin]] : all;
    return [...new Set(some.flatMap((s) => (s.room || "").split(/[;；]/)).map(shadeCampus))]
      .filter((x) => x !== "noplace")
      .map((x) => `<span class="spot ${plain ? `shade ${x}0` : hue(c, x)}" lang="zh">${icon("place")}${campusZh(x)}</span>`)
      .join("");
  };
  const timeOf = (s) =>
    s.meetings
      .map(
        (m) =>
          `${days[m.day]} ${clock(m)}${{ odd: " 单周", even: " 双周" }[m.weeks] || ""}`,
      )
      .join(", ") || "No time listed";
  const classOf = (s) =>
    [timeOf(s), s.term, campusZh(campusOf(s)), s.teacher?.split(/[;；]/)[0]]
      .filter(Boolean)
      .join(" · ");
  function times(c) {
    const all = sectionsOf(c);
    if (all.length < 2)
      return `<small class="only">${timesText(c)}</small>`;
    const pin = mix.pins[c.code];
    return `<select data-pin="${esc(c.code)}" aria-label="Class time for ${esc(c.title)}"><option value="">Any class time</option>${all.map((s, i) => `<option value="${i}" ${i === pin ? "selected" : ""}>${esc(classOf(s))}</option>`).join("")}</select>`;
  }
  const timesText = (c) => {
    const all = sectionsOf(c);
    return all.length > 1
      ? `${all.length} class times`
      : esc(all[0] ? timeOf(all[0]) : "No time listed");
  };
  const mine = (c) => {
    const never = !allowed(sectionsOf(c), limits, mix.pins[c.code]).length;
    return `<li class="cookRow"><button class="must" data-cook="star" data-code="${esc(c.code)}" aria-pressed="${starred(c)}" aria-label="${esc(c.title)} is a must-have" title="Must have. Every schedule keeps it">${starred(c) ? "★" : "☆"}</button>
      <div class="cookName">${app.name(c)}</div>
      <div class="spots">${placesOf(c)}${times(c)}${never ? '<small class="never">Outside your days or hours</small>' : ""}</div>
      <div class="cookMap">${app.mapping(c)}</div>
      <button class="tool" data-cook="drop" data-code="${esc(c.code)}" aria-label="Remove ${esc(c.title)}" title="Remove">×</button></li>`;
  };
  const idea = (c) =>
    `<li class="cookRow idea"><div class="cookName">${app.name(c)}</div><div class="spots">${placesOf(c, true)}<small class="only">${timesText(c)}</small></div>
      <div class="cookMap">${app.mapping(c)}</div>
      <button data-cook="add" data-code="${esc(c.code)}" aria-label="Add ${esc(c.title)}">+ Add</button></li>`;

  const root = () => document.querySelector("#cook");
  const put = (id, content) => {
    root().querySelector(id).innerHTML = icons(content);
  };
  // Must-haves first. Every schedule lists its courses in this order too.
  const inOrder = () =>
    mix.courses.toSorted((a, b) => starred(b) - starred(a));
  function drawCourses() {
    const list = inOrder();
    put(
      "#cookMine",
      (list.length
        ? `<ul>${list.map(mine).join("")}</ul>`
        : "<p>Add a course below to start.</p>") +
        (mix.missing.length
          ? `<p class="none">No matching ZJU course for ${esc(mix.missing.join(", "))}.</p>`
          : ""),
    );
    const left = [...new Set([...mix.dropped, ...mix.ideas])].filter(
      (c) => !mix.courses.includes(c),
    );
    put(
      "#cookIdeas",
      `<ul>${left.slice(0, offered).map(idea).join("")}</ul>${left.length > offered ? `<button class="showMore" data-cook="ideas">Show more courses${icon("down")}</button>` : ""}`,
    );
  }
  function drawChoices() {
    // The same breaks as in the week. They only mark the place in the list.
    const meals = { 5: "午餐 12:25–13:25", 10: "晚餐 17:50–18:50" };
    const at = (value, which) =>
      Array.from({ length: lastPeriod }, (_, i) => i + 1)
        .filter((n) => (which === "from" ? n <= limits.to : n >= limits.from))
        .map(
          (n) =>
            `<option value="${n}" ${n === value ? "selected" : ""}>${clock({ start: n, end: n }).split("–")[which === "from" ? 0 : 1]} 第${n}节</option>${meals[n] && (which === "from" ? n < limits.to : n < lastPeriod) ? `<option disabled>── ${meals[n]} ──</option>` : ""}`,
        )
        .join("");
    put(
      "#cookChoices",
      `<div role="group" aria-label="Days off"><h3>Days off</h3><div class="chips">${[0, 1, 2, 3, 4].map((d) => `<button data-cook="day" data-value="${d}" aria-pressed="${limits.free.includes(d)}">${days[d]}</button>`).join("")}</div></div>
      <div role="group" aria-label="Class hours"><h3>Class hours</h3><div class="hours"><select data-hours="from" aria-label="Earliest class">${at(limits.from, "from")}</select><span>to</span><select data-hours="to" aria-label="Latest class">${at(limits.to, "to")}</select></div></div>
      <div role="group" aria-label="Max courses"><h3>Max courses</h3><div class="stepper"><button data-cook="max" data-value="-1" aria-label="Fewer" ${most() > Math.max(1, mix.starred.length) ? "" : "disabled"}>−</button><output>${most()}</output><button data-cook="max" data-value="1" aria-label="More" ${most() < mix.courses.length ? "" : "disabled"}>+</button></div></div>`,
    );
  }
  function find() {
    result = cook(
      {
        courses: mix.courses,
        starred: mix.starred,
        pins: mix.pins,
        max: most(),
        sectionsOf,
      },
      limits,
      {
        module: app.module,
        avoid: app.avoid,
        travel: (picks) =>
          app.trips(picks).reduce((n, t) => n + (t.ok ? 2 : 12), 0) +
          3 * app.off(picks.map((p) => p.section)),
      },
    );
    remember(app);
  }
  const title = (code) =>
    mix.courses.find((c) => c.code === code)?.title || code;
  // What stops every week, and one press to change it.
  function trouble({ ways, clashing }) {
    const why = clashing
      ? `<b>${esc(clashing[0].title)}</b> and <b>${esc(clashing[1].title)}</b> always clash.`
      : ways[0]?.pin
        ? `The class you chose for <b>${esc(title(ways[0].pin))}</b> doesn't fit.`
        : ways[0]?.day != null
          ? `Nothing fits with ${days[ways[0].day]} off.`
          : ways[0]?.hours
            ? "Nothing fits in these class hours."
            : ways[0]?.limits
              ? "Nothing fits with these days, hours and class times."
              : "These must-haves can't all fit in one week.";
    const label = (w) =>
      w.pin
        ? `Any class time for ${esc(title(w.pin))}`
        : w.day != null
          ? `Allow ${days[w.day]}`
          : w.hours
            ? "Allow all hours"
            : w.limits
              ? "Allow any day and time"
              : w.stars
                ? "Clear all stars"
                : `Unstar ${esc(title(w.star))}`;
    return `<div class="problem"><p>${why}</p><div class="chips">${ways
      .slice(0, 4)
      .map(
        (w, i) => `<button data-cook="loosen" data-value="${i}">${label(w)}</button>`,
      )
      .join("")}</div></div>`;
  }
  function drawWeeks() {
    const { plans, total, complete } = result;
    const count = `${total}${complete ? "" : "+"}`;
    const jump = root().querySelector("#cookJump");
    jump.innerHTML = icons(
      plans.length
        ? `See ${count} schedule${total === 1 && complete ? "" : "s"}`
        : mix.courses.length
          ? "⚠ Nothing fits"
          : "No courses yet",
    );
    jump.disabled = !mix.courses.length;
    if (!plans.length)
      return put(
        "#cookWeeks",
        mix.courses.length
          ? trouble(result)
          : '<p class="blankCook">Your schedules show here once you add a course.</p>',
      );
    const order = inOrder();
    put(
        "#cookWeeks",
        `<h3 role="status">${count} schedule${total === 1 && complete ? " fits" : "s fit"}${plans[0].picks.length < most() ? `, with ${plans[0].picks.length} of your ${mix.courses.length} courses` : ""}</h3><div class="shapes">${plans
          .slice(0, shown)
          .map(
            (p, i) =>
              `<button data-cook="open" data-value="${i}" aria-label="Schedule ${i + 1}: ${esc(p.picks.map((x) => x.course.title).join(", "))}">${shape(p.picks.toSorted((a, b) => order.indexOf(a.course) - order.indexOf(b.course)), hue, esc)}</button>`,
          )
          .join(
            "",
          )}</div>${plans.length > shown ? `<button class="showMore" data-cook="more">Show more schedules${icon("down")}</button>` : ""}`,
      );
  }
  // One schedule in a window of its own, over the list it came from.
  const big = () => document.querySelector("#cookBig");
  function drawBig(focus) {
    const { plans } = result;
    const { picks, unknown } = plans[opened];
    const drawn = week(
      picks.map((p) => ({ c: p.course, s: p.section })),
      half,
      { hue },
    );
    const tight = [
      ...new Set(
        app
          .trips(picks)
          .filter((t) => !t.ok)
          .map((t) => t.day),
      ),
    ].sort();
    const names = (list) => list.map((c) => esc(c.title)).join(", ");
    app.show(
      `<div id="cookBig"><h2>Schedule ${opened + 1}</h2><div class="cookBar"><span class="cookTurn"><button class="tool" data-cook="turn" data-value="-1" aria-label="Previous schedule" ${opened ? "" : "disabled"}>←</button><span>${opened + 1} of ${plans.length}</span><button class="tool" data-cook="turn" data-value="1" aria-label="Next schedule" ${opened < plans.length - 1 ? "" : "disabled"}>→</button></span>
      <span class="halfPick" role="group" aria-label="Half of the semester">${app.halves.map((t) => `<button data-cook="half" data-value="${t}" lang="zh" aria-pressed="${t === half}">${t}</button>`).join("")}</span>
      <button class="primary" data-cook="save">Save schedule</button></div>
      ${tight.length ? `<p class="cookWarn">🚌 Tight trip between campuses on ${tight.map((d) => days[d]).join(", ")}</p>` : ""}${unknown.length ? `<p class="cookWarn">⚠ ZJU lists no time for ${names(unknown)}</p>` : ""}
      <div class="week ${drawn.halves ? "halves" : ""}" style="--days:${drawn.columns}">${drawn.html}${drawn.empty ? '<div class="blank"><strong>Nothing in this half</strong></div>' : ""}</div></div>`,
      "cookBig",
    );
    big().onclick = press;
    if (focus) big().querySelector(focus)?.focus({ preventScroll: true });
  }
  function draw(focus) {
    drawCourses();
    drawChoices();
    find();
    drawWeeks();
    if (focus) root().querySelector(focus)?.focus({ preventScroll: true });
  }
  const changed = (focus) => {
    shown = 12;
    app.freeShades(mix.courses.map((c) => c.code));
    draw(focus);
  };

  app.show(`<div id="cook"><h2>Cook schedules</h2>${app.warning ? `<p class="problem">${app.warning}</p>` : ""}
    <div class="cookSides"><div class="cookLeft"><h3>Your courses</h3><div id="cookMine"></div>
    <details ${wide.matches || !mix.courses.length ? "open" : ""}><summary><h3>Suggested courses</h3></summary><div id="cookIdeas"></div></details></div>
    <div class="divider" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Width of the columns" title="Drag to change the widths. Double-click for the normal widths."></div>
    <div class="cookRight"><div id="cookChoices"></div><div id="cookWeeks"></div></div></div>
    <button id="cookJump" class="primary" data-cook="jump"></button></div>`);
  draw();
  makeDivider(root().querySelector(".divider"), "cook", {
    scrollers: (box) =>
      [".cookLeft", ".cookRight"].map((x) => {
        const side = box.querySelector(x);
        return [side, side];
      }),
    items: ".cookRow, .cookWarn, .week",
  });
  // The button that goes to the schedules is no use once they are on screen.
  new IntersectionObserver(([x]) =>
    root()?.querySelector("#cookJump").classList.toggle("arrived", x.isIntersecting),
    { rootMargin: "0px 0px -180px" },
  ).observe(root().querySelector("#cookWeeks"));

  const star = (code, on) => {
    mix.starred = mix.starred.filter((x) => x !== code);
    if (on) mix.starred.push(code);
  };
  root().onchange = (e) => {
    const { pin, hours } = e.target.dataset;
    if (pin) {
      if (e.target.value === "") delete mix.pins[pin];
      else {
        mix.pins[pin] = +e.target.value;
        star(pin, true);
      }
      changed(`[data-pin="${CSS.escape(pin)}"]`);
    } else if (hours) {
      limits[hours] = +e.target.value;
      changed(`[data-hours="${hours}"]`);
    }
  };
  // A press here means nothing to the rest of the page, unless it opens a course.
  root().onclick = press;
  function press(e) {
    const b = e.target.closest("[data-cook]")?.dataset;
    if (!b) return;
    const { cook: what, code, value } = b;
    const same = `[data-cook="${what}"]${code ? `[data-code="${CSS.escape(code)}"]` : ""}${value ? `[data-value="${value}"]` : ""}`;
    if (what === "star") {
      star(code, !mix.starred.includes(code));
      return changed(same);
    }
    if (what === "add") {
      const c = [...mix.dropped, ...mix.ideas].find((x) => x.code === code);
      // The most courses grows with the list until the student sets it.
      mix.courses = [...mix.courses, c];
      // The suggestions stay under the cursor while the list above them grows.
      const ideas = root().querySelector("#cookIdeas"),
        was = ideas.getBoundingClientRect().top;
      changed("#cookIdeas [data-cook=add]");
      const box = wide.matches
        ? root().querySelector(".cookLeft")
        : root().closest("dialog");
      box.scrollTop += (ideas.getBoundingClientRect().top - was) / scale();
      return;
    }
    if (what === "drop") {
      const c = mix.courses.find((x) => x.code === code);
      mix.courses = mix.courses.filter((x) => x !== c);
      mix.dropped = [c, ...mix.dropped.filter((x) => x !== c)];
      star(code, false);
      delete mix.pins[code];
      return changed("#cookMine [data-cook=drop]");
    }
    if (what === "ideas") {
      offered += 5;
      drawCourses();
      return root().querySelectorAll("#cookIdeas .link.name")[offered - 5]?.focus();
    }
    if (what === "day") {
      limits.free = limits.free.includes(+value)
        ? limits.free.filter((d) => d !== +value)
        : [...limits.free, +value].sort();
      return changed(same);
    }
    if (what === "max") {
      max = most() + +value;
      return changed(same);
    }
    if (what === "loosen") {
      const way = result.ways[value];
      if (way.pin) delete mix.pins[way.pin];
      else if (way.day != null)
        limits.free = limits.free.filter((d) => d !== way.day);
      else if (way.star) star(way.star, false);
      else if (way.stars) mix.starred = [];
      else {
        limits.from = 1;
        limits.to = lastPeriod;
        if (way.limits) {
          limits.free = [];
          mix.pins = {};
        }
      }
      return changed("[data-cook=open], [data-cook=loosen]");
    }
    if (what === "more") {
      shown += 12;
      drawWeeks();
      return root().querySelector(`[data-cook=open][data-value="${shown - 12}"]`)?.focus();
    }
    if (what === "open") {
      opened = +value;
      const { picks } = result.plans[opened];
      // Start with a half that has classes.
      half =
        app.halves.find((t) => picks.some((p) => p.section.term.includes(t))) ||
        app.halves[0];
      return drawBig("[data-cook=save]");
    }
    if (what === "turn") {
      opened += +value;
      return drawBig(`${same}:enabled, [data-cook=turn]:enabled`);
    }
    if (what === "half") {
      half = value;
      return drawBig(same);
    }
    if (what === "jump")
      return root().querySelector("#cookWeeks").scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    if (what === "save") {
      const { sections } = result.plans[opened];
      const saved = mix;
      mix = null;
      remember(app);
      app.keep(sections, saved.courses.map((c) => c.code), saved.starred, Object.keys(saved.pins));
    }
  }
  return {
    // Back from a course's page. Everything chosen here stays. Only what changed on
    // that page comes along: a star, or a course it added to the schedule.
    refresh() {
      const now = own();
      let more = false;
      for (const [c, said] of now) {
        if (said === before.get(c)) continue;
        const [must, chosen] = said.split(",").map((x) => x === "true"),
          [wasMust, wasChosen] = before.get(c).split(",").map((x) => x === "true");
        if (chosen && !wasChosen && !mix.courses.includes(c)) {
          mix.courses = [...mix.courses, c];
          more = true;
        }
        if (must !== wasMust && mix.courses.includes(c)) {
          star(c.code, must);
          more = true;
        }
      }
      before = now;
      mix.key = app.key();
      if (more) return changed();
      drawCourses();
      drawWeeks();
      remember(app);
    },
  };
}
