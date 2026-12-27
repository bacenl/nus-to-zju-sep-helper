// The EduRec helper: every box of EduRec's Course Mapping form, filled in and ready to
// copy. app.mjs passes in its state and helpers to openHelper. The hours and weightages
// come from components.json, which scripts/components.mjs works out from the outlines.
import { icon } from "./icons.mjs";

// EduRec asks for the letters and the number of a code apart. A few older ZJU codes
// are numbers only.
export function splitCode(code) {
  const [, subject, number] = /^([A-Z]+)(\d.*)$/.exec(code) || [];
  return subject ? [subject, number] : ["", code];
}
// 春, 夏, 秋 and 冬 have 8 teaching weeks each.
export const weeksOf = (term) =>
  new Set([...(term || "")].filter((t) => "秋冬春夏".includes(t))).size * 8;
// ZJU writes weekly hours as if every course ran for 16 weeks. A course that runs for 8
// meets twice as often.
export function weekly(hours, weeks) {
  if (!hours || !weeks) return {};
  return Object.fromEntries(
    Object.entries(hours).map(([k, n]) => [k, (n * 16) / weeks]),
  );
}
// ZJU's English summary, or its Chinese one when there is no English.
export function synopsis(outline) {
  const part = (from, to) => {
    const lines = outline.split("\n").map((x) => x.trim());
    const at = lines.indexOf(from);
    if (at < 0) return "";
    const end = lines.findIndex((x, i) => i > at && to.includes(x));
    return lines
      .slice(at + 1, end < 0 ? undefined : end)
      .filter(Boolean)
      .join("\n");
  };
  const en = part("英文课程简介", ["英文教学大纲"]);
  if (/[a-z]{3}/i.test(en)) return { text: en, english: true };
  const zh = part("课程简介", ["教学大纲", "英文课程简介", "英文教学大纲"]);
  return { text: zh, english: false };
}
// The modules a student will have done that this rule asks about.
export function passedFor(rule, done) {
  if (!rule) return [];
  const found = rule.children
    ? rule.children.flatMap((x) => passedFor(x, done))
    : done.filter((code) =>
        rule.prefix ? code.startsWith(rule.prefix) : code === rule.code,
      );
  return [...new Set(found)];
}
// It may include mods still being taken, so it never says they are already completed.
export const passedText = (passed, target) =>
  passed.length
    ? `Completed before my exchange starts: ${passed.map((m) => `${m.code}${m.title ? " " + m.title : ""}`).join(", ")}. Please consider ${passed.length > 1 ? "these" : "this"} as equivalent preparation for ${target}.`
    : "";
export const typeOf = ({ zju, nus }) =>
  nus.length > 1
    ? "One to Many"
    : zju.length > 1
      ? "Many to One"
      : "One to One";
// Weeks when every class runs for as long. Otherwise it depends on the class.
export function weeksFor(classes) {
  const all = new Set(classes.map((s) => weeksOf(s.term)));
  return all.size === 1 ? [...all][0] : 0;
}
const keyOf = ({ zju, nus }) => zju.join("+") + ">" + nus.join("+");
// What the plan already matches, then the attempts a student added.
export function allMappings(matched, added) {
  const seen = new Set();
  return [...matched, ...added.map((x) => ({ ...x, own: true }))].filter(
    (x) => {
      const key = keyOf(x);
      return !seen.has(key) && seen.add(key);
    },
  );
}
// Faculties whose own pages ask for one ZJU course for each NUS course.
const oneToOne = {
  "mapping-computing": "Computing takes one-to-one mappings only.",
  "mapping-cde": "CDE asks for one ZJU course for each NUS course.",
};
// Computing's page also asks for prerequisite grades, which the app does not keep.
const grades = {
  "mapping-computing":
    "Computing also asks for your grade in each, or that you're taking it now.",
};

// How far a mapping has got. Only the student knows, so they set it.
const stages = {
  "": { label: "Not submitted" },
  submitted: { label: "Submitted", kind: "warn" },
  approved: { label: "Approved", kind: "good", mark: "✓ " },
  rejected: { label: "Rejected", kind: "bad", mark: "✕ " },
};
const two = (n) => (Number.isFinite(n) ? n.toFixed(2) : "");
let part = 0,
  // What is chosen on each side.
  draft,
  // The side whose search is open again to add one more.
  more = "";
const start = () => {
  draft = { zju: [], nus: [] };
  more = "";
};

export function openHelper(app) {
  start();
  draw(app);
}
// The list of mappings and the two sides to choose from. With a key, the form for that
// mapping, which is a window of its own over the list.
function draw(app, key) {
  const { $, esc, show, course, module } = app;
  // Leave out any whose course is gone from a newer course list.
  const list = allMappings(app.matched(), app.added()).filter((x) =>
    x.zju.every(course),
  );
  const now = key && list.find((x) => keyOf(x) === key);
  const id = now ? "edurecForm" : "edurec";
  const again = (focus, top) => {
    const at = top ?? document.querySelector("#" + id)?.closest("dialog").scrollTop;
    draw(app, key);
    document.querySelector("#" + id).closest("dialog").scrollTop = at || 0;
    $(focus)?.focus({ preventScroll: true });
  };
  const name = (code) => course(code)?.title || code;

  // Text goes in after the page is drawn, exactly as it will be copied.
  const values = [];
  const box = (label, value, { size, hint, none = "not found" } = {}) => {
    const id = values.push(value || "") - 1;
    return `<div class="copyBox${size ? " " + size : ""}"><span>${label}</span>${
      value
        ? `<div><code data-value="${id}"></code><button data-copy="${id}" title="Copy" aria-label="Copy ${esc(label.replace(/<.*/, "").trim())}">${icon("copy")}</button></div>`
        : `<div class="empty">${none}</div>`
    }${hint ? `<small>${hint}</small>` : ""}</div>`;
  };
  const row = (label, value, remark) =>
    `<tr><th scope="row">${label}</th><td>${box(label, value)}</td>${remark === undefined ? "<td></td>" : `<td>${box(`${label} remark`, remark, { none: "no remark" })}</td>`}</tr>`;

  const progress = (x) => app.status(keyOf(x)) || {};
  const stageBadge = (x) => {
    const { label, kind, mark = "" } = stages[progress(x).stage] || {};
    return kind ? `<span class="badge ${kind}">${mark}${label}</span>` : "";
  };
  const saved = list.length
    ? `<h3 class="mapHead">Your mappings</h3><div class="mapTabs" role="group" aria-label="Your mappings">${list
        .map(
          (x, i) =>
            `<span class="${esc(progress(x).stage || "")}"><button data-map="${i}" aria-haspopup="dialog"><b>${esc(x.nus.join(" + "))}</b><small>${esc(x.zju.map(name).join(" + "))}</small>${stageBadge(x)}</button>${x.own ? `<button class="remove" data-unmap="${i}" aria-label="Remove ${esc(x.nus.join(" + "))} for ${esc(x.zju.map(name).join(" + "))}" title="Remove">×</button>` : ""}</span>`,
        )
        .join("")}</div>`
    : "";

  function form() {
    const pairs = Math.max(now.zju.length, now.nus.length);
    part = Math.min(part, pairs - 1);
    const c = course(now.zju[part] ?? now.zju[0]),
      m = module(now.nus[part] ?? now.nus[0]),
      classes = app.classes(c);
    const [subject, number] = splitCode(c.code),
      [area, catalogue] = splitCode(m.code);
    const about = synopsis(app.outline(c)),
      weeks = weeksFor(classes),
      found = app.components[c.code] || {},
      h = weekly(found.hours, weeks),
      w = found.weights;
    const others = w?.others ? w.remark || "" : "";
    const type = typeOf(now),
      rule = type !== "One to One" && oneToOne[app.rules];
    const needs = app.prerequisites(m);
    const { stage = "" } = progress(now);
    return `<p>Open <b>Course Mapping</b> on <a target="_blank" rel="noreferrer" href="https://myedurec.nus.edu.sg/">EduRec ↗</a> and copy each box across.</p>
    <div class="mapStage"><span>Mapping type <b>${type}</b></span>${rule ? `<span class="badge warn">${esc(rule)}</span>` : ""}<label>Status <select id="mapStage">${Object.entries(
      stages,
    )
      .map(
        ([k, x]) =>
          `<option value="${k}" ${k === stage ? "selected" : ""}>${x.label}</option>`,
      )
      .join("")}</select></label></div>
    ${pairs > 1 ? `<div class="tabs" role="group" aria-label="Mapping sequence">${Array.from({ length: pairs }, (_, i) => `<button data-part="${i}" aria-pressed="${i === part}">Sequence ${i + 1} · ${esc(now.nus.length > 1 ? now.nus[i] : name(now.zju[i]))}</button>`).join("")}</div>` : ""}
    <div class="sides">
      <section><h3>Partner University Course</h3>
        <div class="pair">${box("Subject", subject, { none: "no letters in this code" })}${box("Course Nbr", number)}</div>
        ${box("Course Title", c.title)}
        ${box("Units/Credits", two(c.credit))}
        ${box("Course Synopsis", about.text, { size: "long", hint: about.text && !about.english ? "ZJU gives this in Chinese only." : "" })}
      </section>
      <section class="nus"><h3>NUS Course</h3>
        <div class="pair">${box("Course Subject Area", area)}${box("Course Catalog Nbr", catalogue)}</div>
        <p>EduRec should then show</p>
        <dl><dt>Course Title</dt><dd>${m.title ? `<button class="text" data-nus="${esc(m.code)}">${esc(m.title)}</button>` : "not found"}</dd><dt>Units/Credits</dt><dd>${m.units ? two(+m.units) : "not found"}</dd></dl>
      </section>
    </div>
    <section><h3>Additional Information</h3>
      <p class="guess" role="note">${icon("warn")}<span><b>These numbers are only a guess.</b> Check every one against the course document you export below. Look there for anything not found.</span></p>
      <div class="sides">
        <table><thead><tr><th scope="col">Course Components</th><th scope="col">Contact hours per week</th><th scope="col">Remark</th></tr></thead><tbody>${row("Lecture", two(h.lecture))}${row("Tutorials", two(h.tutorial))}${row("Practicals/Lab", two(h.lab))}${row("Others", "", "")}</tbody></table>
        <table><thead><tr><th scope="col">Assignment Method</th><th scope="col">Weightage (in %)</th><th scope="col">Remark</th></tr></thead><tbody>${row("Exam", two(w?.exam))}${row("Assignments", two(w?.assignments))}${row("Quiz", two(w?.quiz))}${row("Others", two(w?.others), others)}<tr class="sum"><th scope="row">Total</th><td>${w ? two(w.exam + w.assignments + w.quiz + w.others) : "–"}</td><td></td></tr></tbody></table>
      </div>
    </section>
    <section>
      ${box("Weeks of Instruction", weeks ? String(weeks) : "", { size: "short" })}
      <div class="copyBox"><span>URL for Course Details</span><div><ol>
        <li><button id="mapWord" ${app.outline(c) ? "" : "disabled"}>${icon("file")}Export as Word</button> <button id="mapPdf" ${app.outline(c) ? "" : "disabled"}>Export as PDF</button> <small>${app.outline(c) ? "In ZJU's syllabus layout." : "ZJU has no outline for this course."}</small></li>
        <li>Upload it to your own Google Drive or OneDrive.</li>
        <li>Let anyone with the link view it, then paste the link into EduRec.</li></ol>${
          app.syllabusFrom
            ? `<p class="official">Need the official copy? Email <code data-value="${values.push(app.syllabusFrom) - 1}"></code><button data-copy="${values.length - 1}" title="Copy" aria-label="Copy ZJU's email address">${icon("copy")}</button> or <a href="${esc(app.email(c))}">start the email</a>. Ours should have about the same content.</p>`
            : ""
        }</div></div>
      ${box("Other Information", app.other(c, classes))}
      <div class="copyBox"><label for="mapPassed">Pre-requisite courses passed</label><div><textarea id="mapPassed" rows="3" placeholder="NUS courses that prepare you for ${esc(m.code)}"></textarea><button data-copy="passed" title="Copy" aria-label="Copy prerequisite courses passed">${icon("copy")}</button></div>${needs.note ? `<small class="needs">${icon("warn")}${esc(needs.note)}</small>` : ""}${m.prerequisite && grades[app.rules] ? `<small>${grades[app.rules]}</small>` : ""}</div>
    </section>`;
  }
  const sides = {
    zju: {
      title: "ZJU course",
      search: `Search all ${app.counts.zju.toLocaleString("en")} ZJU courses`,
      none: "Nothing in your schedules yet. Search for any course above.",
      mine: () => app.ownCourses(),
      find: (q) => app.findCourses(q),
      // Courses like the mod on the other side.
      like: () =>
        draft.nus.length === 1
          ? [`Similar to ${draft.nus[0]}`, app.coursesLike(draft.nus[0])]
          : null,
      row: (c) =>
        `<b>${esc(c.title)}</b><small>${c.zh !== c.title ? `<span lang="zh">${esc(c.zh)}</span> · ` : ""}${esc(c.code)} · ${c.credit} credits</small>`,
      get: course,
    },
    nus: {
      title: "NUS mod",
      search: `Search all ${app.counts.nus.toLocaleString("en")} NUS mods`,
      none: "Nothing in Want to map yet. Search for any mod above.",
      mine: () => [["Want to map", app.wantedMods()]],
      find: (q) => app.findMods(q),
      like: () =>
        draft.zju.length === 1
          ? [`Similar to ${name(draft.zju[0])}`, app.modsLike(draft.zju[0])]
          : null,
      row: (m) =>
        `<b>${esc(m.code)}</b><small>${esc(m.title || "Not in this year's list")}${m.units ? ` · ${esc(m.units)} units` : ""}</small>`,
      get: module,
    },
  };
  const other = { zju: "nus", nus: "zju" };
  const inputs = { zju: "#mapZju", nus: "#mapNus" };
  // The items under a side's search box, as titled groups.
  function groupsFor(kind, q) {
    const side = sides[kind],
      seen = new Set(draft[kind]);
    const fresh = (rows) =>
      rows.filter((x) => x && !seen.has(x.code) && seen.add(x.code));
    if (!q)
      return [...side.mine(), side.like()]
        .filter(Boolean)
        .map(([label, rows]) => [label, fresh(rows)])
        .filter(([, rows]) => rows.length);
    const rows = fresh(side.find(q)).slice(0, 30);
    // Placeholder codes for electives are not in the module list.
    const typed = q.toUpperCase().replace(/\s/g, "");
    if (
      kind === "nus" &&
      /^[A-Z]{2,6}\d{4}[A-Z]{0,3}$/.test(typed) &&
      !seen.has(typed)
    )
      rows.push({ code: typed });
    return rows.length ? [["", rows]] : [];
  }
  function chooser() {
    const type = typeOf(draft),
      rule = type !== "One to One" && oneToOne[app.rules];
    const sideHtml = (kind) => {
      const side = sides[kind],
        codes = draft[kind];
      const searching = !codes.length || more === kind;
      return `<section class="mapSide"><h3>${side.title}</h3>${codes
        .map((code) => {
          const x = side.get(code);
          return `<div class="mapPicked">${icon("check")}<span>${kind === "nus" ? `<button class="link" data-nus="${esc(code)}">${side.row(x)}</button>` : side.row(x)}</span><button class="remove" data-out="${kind}" data-code="${esc(code)}" aria-label="Remove ${esc(x.title || code)}" title="Remove">×</button></div>`;
        })
        .join("")}${
        searching
          ? `<input id="${inputs[kind].slice(1)}" type="search" autocomplete="off" placeholder="${side.search}" aria-label="${side.search}"><div class="mapFound" data-side="${kind}" role="group" aria-label="${side.title} choices"></div>`
          : draft[other[kind]].length < 2
            ? `<button class="text" data-more="${kind}">${icon("plus")}Add another ${side.title}</button>`
            : ""
      }</section>`;
    };
    return `<h3 class="mapHead">${list.length ? "New mapping" : "Choose a mapping"}</h3>
    <div class="sides">${sideHtml("zju")}${sideHtml("nus")}</div>
    ${type === "One to One" ? "" : `<p>Mapping type <b>${type}</b>${rule ? ` <span class="badge warn">${esc(rule)}</span>` : ""}</p>`}
    <div class="decision"><button class="primary" id="mapSave" ${draft.zju.length && draft.nus.length ? "" : "disabled"}>Fill in the form</button></div>`;
  }

  const waiting = now && app.loading();
  const said = '<p id="mapSaid" class="unseen" role="status"></p>';
  if (now)
    show(
      `<div id="${id}" class="mapBox" data-mods><h2>${esc(now.nus.join(" + "))} for ${esc(now.zju.map(name).join(" + "))}</h2>${waiting ? '<p role="status">Loading the course outline…</p>' : form()}${said}</div>`,
      "mapping:" + key,
      // The list says how each mapping is going.
      () => document.querySelector("#edurec")?.closest("dialog").open && draw(app),
    );
  else
    show(`<div id="${id}" class="mapBox" data-mods><h2>EduRec helper</h2>
  <p>Pick one on each side to get everything EduRec asks for. NUS decides if it counts.</p>
  ${saved}${chooser()}${said}</div>`);

  const root = document.querySelector("#" + id);
  root.addEventListener("mods", () => again(`#${id} [data-nus]`));
  root.querySelectorAll("[data-value]").forEach((el) => {
    el.textContent = values[el.dataset.value];
  });
  if (waiting)
    app.loaded.then(() => {
      // Leave the window alone if it now shows something else.
      if (root.isConnected) draw(app, key);
    });
  const passed = $("#mapPassed");
  if (passed) {
    const m = module(now.nus[part] ?? now.nus[0]);
    passed.value = app.note(m.code) ?? app.prerequisites(m).text;
    passed.onchange = () => app.setNote(m.code, passed.value);
  }
  if ($("#mapStage"))
    $("#mapStage").onchange = (e) => {
      app.setStatus(keyOf(now), e.target.value && { stage: e.target.value });
      again("#mapStage");
    };
  root.querySelectorAll("[data-copy]").forEach((b) => {
    b.onclick = async () => {
      const own = b.dataset.copy === "passed";
      try {
        await navigator.clipboard.writeText(
          own ? passed.value : values[b.dataset.copy],
        );
        b.innerHTML = icon("check");
        b.classList.add("done");
        $("#mapSaid").textContent = "Copied";
        setTimeout(() => {
          b.innerHTML = icon("copy");
          b.classList.remove("done");
        }, 1500);
      } catch {
        // Selected text can still be copied by hand.
        if (own) passed.select();
        else getSelection().selectAllChildren(b.previousElementSibling);
        $("#mapSaid").textContent = "Press Ctrl+C to copy the selected text";
      }
    };
  });
  const press = (selector, act) =>
    root.querySelectorAll(selector).forEach((b) => {
      b.onclick = () => act(b);
    });
  press("[data-map]", (b) => {
    part = 0;
    draw(app, keyOf(list[b.dataset.map]));
  });
  press("[data-unmap]", (b) => {
    const key = keyOf(list[b.dataset.unmap]);
    app.setAdded(app.added().filter((x) => keyOf(x) !== key));
    again("[data-unmap], #mapZju");
  });
  press("[data-part]", (b) => {
    part = +b.dataset.part;
    again(`[data-part="${part}"]`);
  });
  press("#mapWord", () => app.word(course(now.zju[part] ?? now.zju[0])));
  press("#mapPdf", () => app.pdf(course(now.zju[part] ?? now.zju[0])));
  press("#mapSave", () => {
    const made = keyOf(draft);
    part = 0;
    if (!list.some((x) => keyOf(x) === made))
      app.setAdded([...app.added(), draft]);
    // The list is ready for another one under the form.
    start();
    draw(app);
    draw(app, made);
  });
  press("[data-more]", (b) => {
    more = b.dataset.more;
    again(inputs[more]);
  });
  press("[data-out]", (b) => {
    const kind = b.dataset.out;
    draft[kind] = draft[kind].filter((x) => x !== b.dataset.code);
    more = "";
    again(draft[kind].length ? `[data-more="${kind}"]` : inputs[kind]);
  });
  root.querySelectorAll(".mapFound").forEach((found) => {
    const kind = found.dataset.side,
      side = sides[kind],
      input = $(inputs[kind]);
    const rows = () => [...found.querySelectorAll("[data-in]")];
    const fill = () => {
      const q = input.value.trim();
      found.innerHTML =
        groupsFor(kind, q)
          .map(
            ([label, list]) =>
              `${label ? `<h4>${esc(label)}</h4>` : ""}${list.map((x) => `<button data-in="${esc(x.code)}">${side.row(x)}</button>`).join("")}`,
          )
          .join("") ||
        `<p>${q ? `No ${side.title} matches “${esc(q)}”. Try a shorter word or a code.` : side.none}</p>`;
      found.scrollTop = 0;
    };
    found.onclick = (e) => {
      const b = e.target.closest("[data-in]");
      if (!b) return;
      draft[kind].push(b.dataset.in);
      more = "";
      again(draft[other[kind]].length ? "#mapSave" : inputs[other[kind]]);
    };
    input.oninput = fill;
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter" && input.value.trim()) rows()[0]?.click();
      else if (e.key === "ArrowDown") rows()[0]?.focus();
      else return;
      e.preventDefault();
    };
    found.onkeydown = (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const all = rows(),
        at = all.indexOf(document.activeElement) + step;
      (at < 0 ? input : all[at])?.focus();
    };
    fill();
  });
}
