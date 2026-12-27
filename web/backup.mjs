// A backup for a course that may be full: another class of the same course, or a
// similar course, that still fits the rest of the week.
import { clash, usefulness } from "./core.mjs";
import { topic } from "./requirements.mjs";
import { audience } from "./zju.mjs";

// others holds the sections of the rest of the plan. modules(c) lists the NUS
// codes a course matches closely. Classes without a time can't be checked, so they
// are left out.
export function backupsFor(
  { course, section, others, courses, sectionsOf, modules, near = () => true },
  limit = 8,
) {
  // A rare word such as "communications" says more than "technology".
  const seen = new Map();
  for (const c of courses)
    for (const w of topic(c.title)) seen.set(w, (seen.get(w) || 0) + 1);
  const weight = (words) =>
    words.reduce(
      (n, w) => n + Math.log(2 + courses.length / (seen.get(w) || 1)),
      0,
    );
  const mine = [...topic(course.title)],
    wanted = new Set(modules(course));
  const fits = (s) =>
    s.meetings.length > 0 &&
    audience(s.audience)?.level !== "closed" &&
    !others.some((o) => clash(o, s));
  const same = sectionsOf(course)
    .map((s, i) => ({ course, section: i, why: "Same course, another class" }))
    .filter(
      (x) => x.section !== section && fits(sectionsOf(course)[x.section]),
    );
  const similar = courses
    .filter((c) => c !== course)
    .map((c) => {
      const shared = modules(c).filter((m) => wanted.has(m));
      const theirs = topic(c.title);
      const both = weight(mine.filter((w) => theirs.has(w)));
      return {
        course: c,
        shared,
        score:
          both / (weight([...new Set([...mine, ...theirs])]) || 1) +
          (shared.length ? 0.5 : 0) +
          (both && c.department === course.department ? 0.2 : 0) -
          // "Communication" means one thing in Engineering, another in Media.
          (c.department !== course.department && !shared.length && !near(c)
            ? 0.25
            : 0),
      };
    })
    .filter((x) => x.score >= 0.25)
    .sort(
      (a, b) =>
        b.score - a.score ||
        usefulness(b.course, sectionsOf(b.course)) -
          usefulness(a.course, sectionsOf(a.course)),
    );
  const found = same.slice(0, 3);
  for (const { course: c, shared } of similar) {
    if (found.length >= limit) break;
    const i = sectionsOf(c).findIndex(fits);
    if (i >= 0)
      found.push({
        course: c,
        section: i,
        why: shared.length
          ? `Also a possible match for ${shared[0]}`
          : "Similar title",
      });
  }
  return found;
}
export function openBackups(app) {
  const { show, esc, html, icon, course, chosen, start, find, choose } = app;
  show(`<div id="backups"><h2>Backup for ${esc(course.title)}</h2>
  <input type="search" aria-label="Search for a backup" placeholder="Search by title, code or NUS module" value="${esc(start)}"><div class="backupList"></div></div>`);
  const box = document.querySelector("#backups input");
  let found = [];
  // Only classes that fit the rest of the week are listed.
  const draw = () => {
    found = find(box.value.trim());
    html(
      ".backupList",
      found
        .map((x, i) => {
          const c = x.course,
            s = app.sectionsOf(c)[x.section],
            on = chosen?.code === c.code && chosen.section === x.section;
          return `<div class="course"><div><b>${esc(c.title)}</b> <span lang="zh">${esc(c.zh)}</span></div><button class="tool pickIt" data-backup="${i}" aria-pressed="${on}" aria-label="Use ${esc(c.title)} as backup" title="Use as backup">${icon("check")}</button><div class="backupTimes">${app.lines(s)}<small>${app.facts(s)}<span>${esc([s.teacher, x.why].filter(Boolean).join(" · "))}</span></small></div></div>`;
        })
        .join("") || "<p>Nothing here fits around the rest of this schedule.</p>",
    );
  };
  box.oninput = draw;
  draw();
  document.querySelector("#backups").onclick = (e) => {
    const b = e.target.closest("[data-backup]");
    if (b) choose(b.ariaPressed === "true" ? null : found[+b.dataset.backup]);
  };
}
