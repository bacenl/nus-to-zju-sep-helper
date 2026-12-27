// The "Build plans for me" window. app.mjs passes in its state and helpers.
import { against, build, repeats } from "./schedule.mjs";
import { days, starts } from "./core.mjs";

const wishes = { free: [], earliest: 1, noEvenings: false };
let extra = 1;
const lateStarts = [
  [1, "Any time"],
  [3, "After " + starts[2]],
  [6, "Afternoons only"],
];
// Lunch is row 6 and dinner is row 12.
const rowOf = (period) => period + (period > 5) + (period > 10);
function miniWeek(picks, esc, hue) {
  const blocks = picks.flatMap(({ course, section }) =>
    section.meetings.map((m) =>
      Array.from({ length: m.end - m.start + 1 }, (_, n) => {
        const period = m.start + n;
        return `<i class="c${hue(course)}" style="grid-column:${m.day + 1};grid-row:${rowOf(period)}" title="${esc(course.title)}"></i>`;
      }).join(""),
    ),
  );
  const wide = picks.some((p) => p.section.meetings.some((m) => m.day > 4));
  const n = wide ? 7 : 5;
  return `<div class="miniWeek" style="--n:${n}"><div>${days
    .slice(0, n)
    .map((d) => `<b>${d}</b>`)
    .join(
      "",
    )}</div><div><u title="Lunch" style="grid-row:6"></u><u title="Dinner" style="grid-row:12"></u>${blocks.join("")}</div></div>`;
}
export function openBuilder(app) {
  const { show, esc, pool, isLocked, lock, sectionsOf, keep } = app;
  const inChinese = (c, s) =>
    app.inChinese(c, s) ? " <small>Probably in Chinese</small>" : "";
  // A student who lives elsewhere should know before tapping an idea.
  const farOff = (c) => {
    const { home, names } = app.campuses(sectionsOf(c));
    return home && names.length && !names.includes(home)
      ? ` <small>${names.join(" or ")} campus</small>`
      : "";
  };
  const chip = (attr, on, label) =>
    `<button ${attr} aria-pressed="${on}">${label}</button>`;
  // Offer courses instead of an empty window. The list stays put while the window
  // is open, so nothing moves under the cursor. More of them appear on request.
  const ideas = app.ideas(pool());
  // Start from as many courses as the plan on screen has.
  extra = Math.max(
    extra,
    pool().filter((c) => app.inPlan(c) && !isLocked(c)).length,
  );
  // Courses that can never meet the wishes, once the student sets them aside.
  let aside = new Set();
  let offered = 6,
    folded = pool().length >= 4;
  function draw(focus) {
    const all = pool();
    const must = all.filter(isLocked),
      maybe = all.filter((c) => !isLocked(c) && !aside.has(c));
    extra = Math.max(0, Math.min(extra, maybe.length));
    const attempt = () =>
      build(
        { must, maybe, extra, sectionsOf },
        {
          ...wishes,
          module: app.module,
          avoid: app.avoid,
          travel: (picks) =>
            app.trips(picks).reduce((n, t) => n + (t.ok ? 2 : 12), 0) +
            3 * app.campuses(picks.map((p) => p.section)).off,
        },
      );
    const asked = must.length + extra;
    let result = attempt();
    // Too many to fit. Show the fullest weeks that do.
    while (!result.plans.length && !result.blocked.length && extra > 0) {
      extra--;
      result = attempt();
    }
    const { plans, blocked, complete } = result;
    const fewer = plans.length && must.length + extra < asked;
    // Two must-haves can clash in every class. Offer something similar for each.
    const swaps = blocked
      .slice(0, 1)
      .flatMap(([a, b]) => [...app.instead(a, b), ...app.instead(b, a)]);
    const problem = !all.length
      ? ideas.length
        ? ""
        : "Add or save a few courses first, then come back."
      : blocked.length
        ? blocked
            .map(
              ([a, b]) =>
                `<b>${esc(a.title)}</b> and <b>${esc(b.title)}</b> always clash. Unlock one${swaps.length ? ", or try a similar course" : ""}.`,
            )
            .join("<br>")
        : !must.length && !extra
          ? "Lock a course or add some of the others."
          : !plans.length
            ? "These can't all fit in one week. Unlock a course."
            : fewer
              ? `No week fits ${asked} of these courses. These have ${must.length + extra}.`
              : "";
    const never = against([...must, ...maybe], sectionsOf, wishes);
    const misfits = new Set(
      [...never.early, ...never.late, ...never.days.flatMap((x) => x.courses)]
        // A locked course stays, because the student asked for it.
        .filter((c) => !isLocked(c)),
    );
    const list = (courses) =>
      courses.map((c) => `<b>${esc(c.title)}</b>`).join(", ");
    const reasons = [
      never.early.length &&
        `Every class starts before ${starts[wishes.earliest - 1]}: ${list(never.early)}.`,
      never.late.length &&
        `Every class is in the evening: ${list(never.late)}.`,
      ...never.days.map(
        (x) => `Every class meets on ${days[x.day]}: ${list(x.courses)}.`,
      ),
    ].filter(Boolean);
    const content = `<div id="builder"><h2>Build plans for me</h2>${app.warning ? `<p class="problem">${app.warning}</p>` : ""}
    ${
      ideas.length
        ? `<details id="ideas" ${folded ? "" : "open"}><summary><h3>Ideas for you</h3></summary><p>${all.length ? "Tap any you like. They go to Saved and into the plans below. A code is the NUS module it may count as." : "Tap one you like and your first plan appears here."}</p><div class="chips">${ideas
            .slice(0, offered)
            .map((c) =>
              chip(
                `data-idea="${esc(c.code)}" title="${esc(app.when(c))}"`,
                all.includes(c),
                (all.includes(c) ? "✓ " : "+ ") +
                  esc(c.title) +
                  (app.match(c)
                    ? ` <small>like ${esc(app.match(c))}</small>`
                    : "") +
                  inChinese(c) +
                  farOff(c),
              ),
            )
            .join(
              "",
            )}${offered < ideas.length ? '<button class="text" data-more>More ideas</button>' : ""}</div></details>`
        : ""
    }
    ${
      all.length
        ? `<h3>Must have</h3><p>Tap a course to lock it into every plan.</p>
    <div class="chips">${all.map((c) => chip(`data-lock="${esc(c.code)}"`, isLocked(c), `<span class="lockMark">🔒</span> ${esc(c.title)}${inChinese(c)}`)).join("")}</div>
    <div class="wishes">
    ${maybe.length ? `<div role="group" aria-label="Other courses to add"><h3>Add from the rest</h3><div class="stepper"><button data-extra="-1" aria-label="Fewer" ${extra ? "" : "disabled"}>−</button><output>${extra} of ${maybe.length}</output><button data-extra="1" aria-label="More" ${extra < maybe.length ? "" : "disabled"}>+</button></div></div>` : ""}
    <div role="group" aria-label="Times to keep free"><h3>Keep free</h3><div class="chips">${[0, 1, 2, 3, 4].map((d) => chip(`data-free="${d}"`, wishes.free.includes(d), days[d])).join("")}${chip("data-evenings", wishes.noEvenings, "Evenings")}</div></div>
    <div role="group" aria-label="Earliest class"><h3>Classes start</h3><div class="chips">${lateStarts.map(([n, label]) => chip(`data-start="${n}"`, wishes.earliest === n, label)).join("")}</div></div>
    </div>`
        : ""
    }
    <div role="status">${problem ? `<p class="problem">${problem}</p>` : ""}${reasons.length ? `<p class="problem">${reasons.join("<br>")}${misfits.size ? ` <button class="text" data-aside>Leave ${misfits.size > 1 ? "them" : "it"} out</button>` : ""}</p>` : ""}${aside.size ? `<p>Left out: ${list([...aside])}. <button class="text" data-back>Put ${aside.size > 1 ? "them" : "it"} back</button></p>` : ""}</div>
    ${swaps.length ? `<div class="chips">${swaps.map(({ from, course: c, why }, i) => chip(`data-instead="${i}" title="${esc(why)}"`, false, `${esc(c.title)} <small>instead of ${esc(from.title)}</small>`)).join("")}</div>` : ""}
    <div class="planCards">${plans
      .map((p, i) => {
        const missed = wishes.free.filter((d) => !p.free.includes(d));
        const early = p.earliest != null && p.earliest < wishes.earliest;
        const all = app.trips(p.picks),
          moves = all.length,
          stuck = [...new Set(all.filter((t) => !t.ok).map((t) => t.day))];
        const same = repeats(p.picks, app.module);
        const campus = app.campuses(p.picks.map((x) => x.section));
        const names = (list) => list.map((d) => days[d]).join(", ");
        return `<div class="planCard">${miniWeek(p.picks, esc, app.hue)}
        <div class="tags">${campus.names.length ? `<span class="${campus.off ? "warn" : campus.home ? "good" : ""}">${campus.names.join(" and ")} campus${campus.off ? `, you live at ${campus.home}` : ""}</span>` : ""}${p.free.length ? `<span class="good">${names(p.free)} free</span>` : ""}${missed.length ? `<span class="warn">${names(missed)} not free</span>` : ""}${p.earliest ? `<span class="${early ? "warn" : "good"}">Starts ${starts[p.earliest - 1]}</span>` : ""}${p.evenings.length ? `<span class="${wishes.noEvenings ? "warn" : ""}">Evening class ${names(p.evenings)}</span>` : ""}${p.unknown.length ? `<span class="warn">${p.unknown.length} without a time</span>` : ""}${p.closed.length ? `<span class="warn">${p.closed.length} may not be open to you</span>` : ""}${same ? `<span class="warn">${same + 1} for one NUS module</span>` : ""}${stuck.length ? `<span class="warn">🚌 Tight between campuses on ${names(stuck)}</span>` : moves ? `<span>🚌 Changes campus ${moves > 1 ? moves + " times" : "once"}</span>` : ""}</div>
        <ul>${p.picks.map(({ course: c, section: s }) => `<li><i class="c${app.hue(c)}"></i>${isLocked(c) ? "🔒 " : ""}${esc(c.title)}${inChinese(c, s)}</li>`).join("")}</ul>
        <button class="primary" data-keep="${i}">Save as a new plan</button></div>`;
      })
      .join("")}</div>
    ${complete ? "" : "<p>There are too many combinations to check them all. Lock more courses for better results.</p>"}</div>`;
    // Redraw in place, so the window does not jump under the cursor.
    const open = document.querySelector("dialog[open] #builder");
    if (open) open.outerHTML = content;
    else show(content);
    if (focus) document.querySelector(`#builder ${focus}`)?.focus();
    const fold = document.querySelector("#ideas");
    if (fold) fold.ontoggle = () => (folded = !fold.open);
    document.querySelector("#builder").onclick = (e) => {
      const b = e.target.closest("button")?.dataset;
      if (!b) return;
      if ("more" in b) {
        const first = ideas[offered].code;
        offered += 6;
        return draw(`[data-idea="${first}"]`);
      }
      if ("aside" in b) {
        aside = new Set([...aside, ...misfits]);
        return draw("[data-back]");
      }
      if ("back" in b) {
        extra += aside.size;
        aside = new Set();
        return draw("[data-extra]");
      }
      if (b.keep) return keep(plans[b.keep].sections);
      if (b.idea) {
        const course = ideas.find((c) => c.code === b.idea);
        const module = app.module(course);
        // Another course for the same NUS module is a choice, not one more class.
        const more =
          !module || !all.some((c) => c !== course && app.module(c) === module);
        const step = more ? 1 : 0;
        extra += app.take(b.idea) ? step : -step;
      } else if (b.instead) {
        const { from, course } = swaps[b.instead];
        lock(from.code);
        lock(course.code);
      } else if (b.lock) {
        lock(b.lock);
        aside = new Set([...aside].filter((c) => c.code !== b.lock));
      } else if (b.extra) extra += +b.extra;
      else if (b.free)
        wishes.free = wishes.free.includes(+b.free)
          ? wishes.free.filter((d) => d !== +b.free)
          : [...wishes.free, +b.free];
      else if ("evenings" in b) wishes.noEvenings = !wishes.noEvenings;
      else if (b.start) wishes.earliest = +b.start;
      else return;
      // Other wishes may suit the courses set aside before.
      if (aside.size && (b.free || b.start || "evenings" in b)) {
        extra += aside.size;
        aside = new Set();
      }
      const [name, value] = Object.entries(b)[0];
      draw(`[data-${name}="${value}"]`);
    };
  }
  draw();
}
