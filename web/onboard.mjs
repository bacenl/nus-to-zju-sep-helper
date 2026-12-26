// First-time questions, one small step at a time. Every step can be skipped, answers
// are saved as they are given, and closing the window keeps the place.
// An exchange semester step belongs before "year" once there is more than one.
import { campusNames } from "./core.mjs";
import { faculties, degrees } from "./degrees.mjs";

export const steps = [
  "year",
  "faculty",
  "degree",
  "chinese",
  "campus",
  "done",
  // Wanted modules come first. Asked the other way round, students typed what
  // they want to take at ZJU into the list of modules they take now.
  "goals",
  "current",
];
export const years = [
  "Year 1",
  "Year 2",
  "Year 3",
  "Year 4",
  "Year 5 or above",
];
export const chinese = {
  none: ["Little or none", "Show me classes in English first"],
  basic: ["Basic", "I can chat and order food"],
  class: ["Good enough for class", "I can follow lessons and slides"],
};
// Haining has its own classes, so the planner treats it as a place and not a campus filter.
const places = { ...campusNames, haining: "Haining" };
const notes = {
  zhoushan: "Ocean College, in another city",
  haining: "International Campus, in another city",
};
const campuses = [...Object.entries(places), ["unsure", "I don't know yet"]];
const questions = {
  year: ["What year are you in?", "So Ask AI and these questions suit you."],
  faculty: ["Which faculty are you in?", "Next we'll show its degrees."],
  degree: [
    "What are you studying?",
    "We show ZJU departments close to it first. Pick more than one for a double degree, second major or minor.",
  ],
  chinese: ["How is your Chinese?", "ZJU teaches many classes in Chinese."],
  campus: [
    "Which ZJU campus will you live on?",
    "Your offer letter may say. Campuses can be 40 minutes apart by bus.",
  ],
  done: [
    "Which NUS modules have you passed?",
    "We use these to check prerequisites. Include exempted and transferred modules. A few is fine, and you can add the rest later.",
  ],
  current: [
    "What are you taking at NUS this semester?",
    "Add any other modules you'll finish before you go, so we count them as passed.",
  ],
  goals: [
    "Which NUS modules do you want to replace?",
    "These are the ones you hope a ZJU course can count for. Not sure yet? Skip this.",
  ],
};
export const summary = (about = {}) =>
  [about.year, about.degrees?.join(" + ") || about.faculty]
    .filter(Boolean)
    .join(" · ");

export function onboarding(app) {
  const { $, show, esc, about, save, close, modules, count, courses } = app;
  const place = () => localStorage.getItem("setup");
  const go = (step) => {
    localStorage.setItem("setup", step);
    localStorage.removeItem("setupLater");
    draw(step);
    // Start each question at the top, so Tab reaches its first answer next.
    if (steps.includes(step)) $(".setupHead h2").focus();
  };
  const answered = (step) =>
    ["done", "current", "goals"].includes(step)
      ? count(step) > 0
      : step === "degree"
        ? about().degrees?.length > 0
        : !!about()[step];
  function move(by) {
    const step = place();
    if (reviewing) return go("finish");
    if (step === "welcome") return go(steps[0]);
    const at = steps.indexOf(step) + by;
    go(at < 0 ? "welcome" : steps[at] || "finish");
  }
  // Someone changing one answer goes back to the overview, not through every step.
  let reviewing = false;
  const head = (step) => {
    const at = steps.indexOf(step);
    return `<div class="setupHead">${reviewing ? "" : `<div class="setupBar" role="progressbar" aria-label="Setup" aria-valuemin="1" aria-valuemax="${steps.length}" aria-valuenow="${at + 1}">${steps.map((_, i) => `<i class="${i <= at ? "on" : ""}"></i>`).join("")}</div><small>Step ${at + 1} of ${steps.length}</small>`}<h2 tabindex="-1">${questions[step][0]}</h2><p>${questions[step][1]}</p></div>`;
  };
  const foot = (step) =>
    `<div class="setupNav">${reviewing ? '<span></span><button data-go="1" class="primary">Done</button>' : `<button data-go="-1">← Back</button><button data-go="1" class="${answered(step) ? "primary" : ""}">${answered(step) ? "Next" : "Skip for now"}</button>`}</div>`;
  const refresh = (step) => {
    const b = $('.setupNav [data-go="1"]');
    if (!b || reviewing) return;
    b.className = answered(step) ? "primary" : "";
    b.textContent = answered(step) ? "Next" : "Skip for now";
  };
  function set(name, value) {
    about()[name] = value;
    save();
  }
  function draw(step) {
    if (["done", "current", "goals"].includes(step))
      modules(step, {
        head: head(step),
        foot: foot(step),
        changed: () => refresh(step),
      });
    else show(`<div id="setup">${(screens[step] || question)(step)}</div>`);
    $("#setup .setupStart .primary")?.focus();
    const nav = $(".setupNav");
    if (nav)
      nav.onclick = (e) => {
        const b = e.target.closest("[data-go]");
        if (b) move(+b.dataset.go);
      };
    const box = $("#setup");
    if (!box) return;
    box.onclick = (e) => {
      const b = e.target.closest("button")?.dataset;
      if (!b) return;
      if (b.answer) {
        // Degrees of a faculty chosen by mistake go with it.
        if (step === "faculty" && about().faculty !== b.answer)
          set(
            "degrees",
            (about().degrees || []).filter(
              (d) => !faculties[about().faculty]?.[d],
            ),
          );
        set(step, b.answer);
        if (reviewing && step === "faculty") go("degree");
        else move(1);
      }
      if (b.degree) {
        const mine = about().degrees || [];
        set(
          "degrees",
          mine.includes(b.degree)
            ? mine.filter((d) => d !== b.degree)
            : [...mine, b.degree],
        );
        draw(step);
        $(`[data-degree="${CSS.escape(b.degree)}"]`)?.focus();
      }
      if (b.start) {
        reviewing = false;
        go(b.start);
      }
      if (b.edit) {
        reviewing = true;
        go(b.edit);
      }
      if (b.leave) leave(b.leave);
    };
    const other = $("#otherDegree");
    if (other)
      other.onsubmit = (e) => {
        e.preventDefault();
        const typed = $("#degreeText").value.trim().replace(/\s+/g, " ");
        if (!typed) return;
        const name =
          Object.keys(degrees).find(
            (d) => d.toLowerCase() === typed.toLowerCase(),
          ) || typed.slice(0, 60);
        set("degrees", [...new Set([...(about().degrees || []), name])]);
        draw(step);
        $("#degreeText").focus();
      };
  }
  function leave(how) {
    localStorage.setItem("setup", "finished");
    close();
    if (how === "near") app.showNear();
  }
  const option = (value, on, label, note = "") =>
    `<button data-answer="${esc(value)}" aria-pressed="${on}"><b>${esc(label)}</b>${note ? `<small>${esc(note)}</small>` : ""}</button>`;
  function question(step) {
    const now = about()[step];
    let body;
    if (step === "degree") {
      const mine = about().degrees || [];
      const names = Object.keys(faculties[about().faculty] || {});
      body = `<div class="setupChips">${[
        ...new Set([...mine.filter((d) => !names.includes(d)), ...names]),
      ]
        .map(
          (d) =>
            `<button data-degree="${esc(d)}" aria-pressed="${mine.includes(d)}">${mine.includes(d) ? "✓ " : ""}${esc(d)}</button>`,
        )
        .join("")}</div>
      <form id="otherDegree"><label for="degreeText">${names.length ? "Not here, or from another faculty?" : "Type your degree or major"}</label><div><input id="degreeText" list="degreeNames" autocomplete="off" placeholder="Such as Economics"><datalist id="degreeNames">${Object.keys(
        degrees,
      )
        .map((d) => `<option value="${esc(d)}">`)
        .join("")}</datalist><button>Add</button></div></form>`;
    } else {
      const list = {
        year: years.map((y) => option(y, y === now, y)),
        faculty: [...Object.keys(faculties), "Something else"].map((f) =>
          option(f, f === now, f),
        ),
        campus: campuses.map(([id, name]) =>
          option(id, id === now, name, notes[id]),
        ),
        chinese: Object.entries(chinese).map(([id, [label, note]]) =>
          option(id, id === now, label, note),
        ),
      }[step];
      body = `<div class="setupOptions ${step}">${list.join("")}</div>`;
    }
    return head(step) + body + foot(step);
  }
  const screens = {
    welcome:
      () => `<div class="setupHead"><h2>Going to Zhejiang University?</h2>
      <p>Crossing helps you find ZJU courses, see if they fit in one week, and match them to NUS modules.</p>${app.dates ? `<p class="dates">The courses here are for <b>${app.dates}</b>.</p>` : ""}</div>
      <p>First, a few quick questions so we can show courses that suit you. You can skip any of them.</p>
      <div class="setupStart"><button class="primary" data-start="${steps[0]}">Get started</button><button data-leave="look">Just look around</button></div>
      <p class="safe">🔒 Your answers stay in this browser. Ask AI sees them only if you use it and leave sharing on.</p>`,
    finish: () => {
      const a = about();
      const n = (list) =>
        count(list)
          ? count(list) + (count(list) > 1 ? " modules" : " module")
          : "";
      const rows = [
        ["year", "Year", a.year],
        ["faculty", "Faculty", a.faculty],
        ["degree", "Studying", a.degrees?.join(", ")],
        ["chinese", "Chinese", chinese[a.chinese]?.[0]],
        ["campus", "Campus", places[a.campus]],
        ["done", "Passed", n("done")],
        ["goals", "Want to replace", n("goals")],
        ["current", "Taking now", n("current")],
      ];
      const { near, english, best, warning } = courses();
      return `<div class="setupHead"><h2>${near ? "You're ready to pick courses" : "All set"}</h2>${warning ? `<p class="problem">${warning}</p>` : ""}
        <p>${near ? `${near.toLocaleString("en")} ZJU ${near > 1 ? "courses are" : "course is"} close to ${esc(a.degrees?.join(" or ") || a.faculty)}.${best.length ? " For example:" : ""}` : a.degrees?.length || a.faculty ? "This course list has nothing close to your degree yet, so we'll show every course." : "We'll show every course. Add your degree for closer suggestions."}</p></div>
        ${best.length ? `<ul class="setupBest">${best.map((c) => `<li><b>${esc(c.title)}</b><small>${esc(c.note)}</small></li>`).join("")}</ul>` : ""}
        ${english == null || english === near ? "" : `<p>${english ? `Only ${english.toLocaleString("en")} ${english > 1 ? "are" : "is"}` : "None is"} marked as taught in English or bilingually, so look at general courses too.</p>`}
        <div class="setupStart">${near ? `<button class="primary" data-leave="near">See ${near > 1 ? `these ${near.toLocaleString("en")} courses` : "this course"}</button>` : ""}<button class="${near ? "" : "primary"}" data-leave="all">See all courses</button></div>
        <h3>Your answers</h3><dl class="setupAnswers">${rows
          .map(
            ([step, label, value]) =>
              `<div><dt>${label}</dt><dd class="${value ? "" : "none"}">${esc(value || "Skipped")}</dd><button class="text" data-edit="${step}" aria-label="${value ? "Change" : "Add"} ${label}">${value ? "Change" : "Add"}</button></div>`,
          )
          .join("")}</dl>`;
    },
  };
  return {
    // Shown once to a student with nothing saved, and again after a reload halfway.
    begin(fresh) {
      const at = place();
      if (at ? at === "finished" || localStorage.getItem("setupLater") : !fresh)
        return;
      go(at || "welcome");
    },
    // Closing the window halfway keeps the place.
    closed() {
      if (place() && place() !== "finished") {
        if (["welcome", "finish"].includes(place()) || reviewing)
          localStorage.setItem("setup", "finished");
        else localStorage.setItem("setupLater", "1");
      }
      reviewing = false;
    },
    waiting: () =>
      !!localStorage.getItem("setupLater") && place() !== "finished",
    resume: () => go(place() || steps[0]),
    review: () => go("finish"),
  };
}
