// What a mapping request needs from a ZJU course: teaching hours, assessment
// weights and the outline. app.mjs passes in its state and helpers to openPack.
// ZJU writes weekly hours as class-lab over 16 weeks, even for half semesters.
// In the 2026-27 data, class + lab / 2 gives the credits for every such course
// except a handful, which is how we know.
export function hours(c) {
  const [, taught, lab] = /^([\d.]+)-([\d.]+)$/.exec(c.weeklyHours || "") || [];
  if (taught === undefined || Math.abs(+taught + lab / 2 - c.credit) > 0.01)
    return null;
  return { taught: taught * 16, lab: lab * 16 };
}
export function hoursText(c) {
  const h = hours(c);
  if (h)
    return [
      h.taught && `${h.taught} hours of classes`,
      h.lab && `${h.lab} hours of lab or practice`,
    ]
      .filter(Boolean)
      .join(" + ");
  return c.weeklyHours ? `ZJU lists “${c.weeklyHours}” a week` : "";
}
// The lines about grading that carry a percentage. Text stays as ZJU wrote it.
export function weights(outline) {
  const from = outline.search(/考试?评分与建议|考核方式|成绩评定|评分标准/);
  if (from < 0) return [];
  const rest = outline.slice(from);
  const end = rest
    .slice(4)
    .search(
      /\n\s*(?:四、|五、|六、|教学安排|参考教材|英文课程简介|英文教学大纲)/,
    );
  return (end < 0 ? rest : rest.slice(0, end + 4))
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /\d\s*[%％]/.test(line) && line.length < 300)
    .slice(0, 12);
}
// Everything known about one course, as label and value pairs.
export function facts(c, s, module, app) {
  return [
    ["ZJU course", `${c.code} ${c.zh} (${c.title})`],
    [
      "NUS module",
      module?.elective
        ? "None chosen. Asking to count it as an elective"
        : module
          ? `${module.code} ${module.title || ""}`
          : "",
    ],
    ["Department", app.department(c)],
    ["Semester", app.semester(s)],
    ["Credits", `${c.credit} ZJU credits`],
    ["Teaching hours", hoursText(c)],
    ["Class times", s.meetings.length ? app.when(s) : ""],
    ["Teacher", s.teacher],
    ["Teaching language", app.language(s)],
    ["ZJU prerequisites", c.prerequisites || ""],
    ["Assessment", weights(app.outline(c)).join("\n")],
  ].filter(([, value]) => value);
}
export function openPack(app) {
  const { show, esc, items } = app;
  const chosen = items.filter((x) => x.module);
  const check = (ok, label) =>
    `<span class="${ok ? "good" : "warn"}">${ok ? "✓" : "!"} ${label}</span>`;
  const rows = items.map(({ c, module, backup, possible }) => {
    const text = app.outline(c);
    return `<li><i class="c${app.hue(c)}"></i><div><b>${esc(c.title)}</b>${backup ? `<small>Backup for ${esc(backup.title)}</small>` : ""}${
      module
        ? `<span>${module.elective ? `as an elective · <button class="text" data-elective="${c.i}">Undo</button>` : `for ${esc(module.code)} ${esc(module.title || "")} · <button class="text" data-assoc="${c.i}">Change</button>`}</span>
    <div class="tags">${check(!!text, text ? "Outline" : "No outline")}${check(weights(text).length > 0, weights(text).length ? "Assessment weights" : "No assessment weights")}${check(!!hours(c), hours(c) ? "Teaching hours" : "Hours unclear")}${module.elective ? "" : module.ready ? check(true, "Prerequisites") : `<button class="warn" data-assoc="${c.i}">! Check prerequisites ›</button>`}</div>`
        : `<button class="text" data-assoc="${c.i}">${possible ? `Possible match ${esc(possible.code)} · ${esc(possible.title)} ›` : "Choose the NUS module it could replace"}</button>${possible ? `<button class="use" data-use="${c.i}" data-code="${esc(possible.code)}">Use ${esc(possible.code)}</button>` : ""}<button data-elective="${c.i}">Ask as an elective</button>`
    }</div></li>`;
  });
  show(`<div id="pack"><h2>Mapping pack</h2>
  <p>One PDF with the details and full outline of every course you want NUS to map, backups too.</p>
  ${items.length ? `<ul>${rows.join("")}</ul>` : "<p>Add ZJU courses to this plan first.</p>"}
  ${chosen.length < items.length ? '<p>No NUS module fits a course? Ask for it as an elective. <button class="text" data-guide-ask="mapping-elective">How that works</button></p>' : ""}
  <div class="decision"><button class="primary" id="packPdf">Save as PDF${chosen.length ? ` (${chosen.length})` : ""}</button><button id="packCopy">Copy the details as text</button></div>
  <p id="packNote" class="problem" role="alert" hidden></p>
  <h3>You still need</h3>
  <ul class="todo"><li>Your grades for the NUS prerequisites.</li><li>Anything extra your faculty asks for. <button class="text" data-guide-ask="${esc(app.rules)}">See the rules for you</button></li><li>To send it yourself in <a target="_blank" rel="noreferrer" href="https://myedurec.nus.edu.sg/">EduRec ↗</a>. Nothing is submitted from here.</li></ul><p>The pack holds what <a target="_blank" rel="noreferrer" href="https://www.comp.nus.edu.sg/programmes/ug/beyond/global/course-mappings/">Computing's public list ↗</a> asks for, the longest we found. Yours may differ.</p></div>`);
  const all = chosen.map(({ c, s, module, backup }) => ({
    c,
    pairs: [
      ...facts(c, s, module, app),
      ...(backup
        ? [["Why", `Backup in case ${backup.code} ${backup.title} is full`]]
        : []),
    ],
  }));
  // A greyed-out button would not say what is missing.
  const nothing = () => {
    if (chosen.length) return false;
    const note = document.querySelector("#packNote");
    note.hidden = false;
    note.textContent = items.length
      ? "Nothing saved yet. Choose an NUS module or ask for an elective for at least one course above."
      : "Nothing saved yet. Add a ZJU course to this plan first.";
    return true;
  };
  document.querySelectorAll("#pack :is([data-use], [data-elective])").forEach((b) => {
    b.onclick = () => {
      // Stay at the course just matched instead of jumping to the top.
      const box = b.closest("dialog"),
        at = box.scrollTop;
      const { c } = items.find(
        ({ c }) => c.i === +(b.dataset.use ?? b.dataset.elective),
      );
      if (b.dataset.use) app.use(c, b.dataset.code);
      else app.elective(c);
      box.scrollTop = at;
      const next = document.querySelector("#pack [data-use], #packPdf");
      next.focus({ preventScroll: true });
    };
  });
  document.querySelector("#packCopy").onclick = async (e) => {
    if (nothing()) return;
    const text = all
      .map(({ pairs }) => pairs.map(([k, v]) => `${k}: ${v}`).join("\n"))
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      e.target.textContent = "Copied ✓";
    } catch {
      e.target.textContent = "Your browser blocked copying";
    }
  };
  document.querySelector("#packPdf").onclick = () =>
    nothing() ||
    app.print(
      "Mapping pack",
      all
        .map(({ c, pairs }) => {
          const text = app.outline(c);
          return `<section><b>ZHEJIANG UNIVERSITY</b><h1>${esc(c.title)}</h1><table>${pairs.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v).replaceAll("\n", "<br>")}</td></tr>`).join("")}</table><h2>Course outline from ZJU</h2>${text ? `<div class="outline">${app.outlineHtml(text)}</div>` : "<p>ZJU has no outline for this course. Ask the department for one.</p>"}</section>`;
        })
        .join(""),
    );
}
