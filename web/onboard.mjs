// First-time questions, one small step at a time. Every step can be skipped, answers
// are saved as they are given, and closing the window keeps the place.
import { icons } from "./icons.mjs";
import { campusLabels } from "./core.mjs";
import { faculties, degrees } from "./degrees.mjs";

const parts = {
  "About you": ["year", "faculty", "degree"],
  "Your exchange": ["semester", "campus"],
  "Your modules": ["done", "goals"],
};
// This many degrees show before the student asks for the rest.
const fewDegrees = 12;
export const years = [
  "Year 1",
  "Year 2",
  "Year 3",
  "Year 4",
  "Year 5 or above",
];
// Haining has its own classes, so the planner treats it as a place and not a campus filter.
export const places = campusLabels;
const notes = {
  zhoushan: "Ocean College, in another city",
  haining: "International Campus, in another city",
};
const campuses = [...Object.entries(places), ["unsure", "I don't know yet"]];
// Each has one short line under it, so the answers start at the same height.
const questions = {
  year: ["What year are you in?", "Some ZJU classes are only for certain years."],
  faculty: ["Which faculty are you in?", "We'll show courses close to it first."],
  degree: [
    "What's your degree or major?",
    "Pick all that apply, including minors.",
  ],
  semester: ["When is your exchange?", "Each semester has its own courses."],
  campus: [
    "Which ZJU campus will you live on?",
    "They can be 40 minutes apart by bus.",
  ],
  done: [
    "Which mods will you have done before exchange?",
    "Include the ones you're taking now, exempted or transferred.",
  ],
  goals: ["Which NUS mods do you want to map?", "Star ★ the must-haves."],
};
// Every degree in a dropdown, under its faculty.
export const degreeOptions = (esc, skip = []) =>
  Object.entries(faculties)
    .map(
      ([name, list]) =>
        `<optgroup label="${esc(name)}">${Object.keys(list)
          .filter((d) => !skip.includes(d))
          .map((d) => `<option>${esc(d)}</option>`)
          .join("")}</optgroup>`,
    )
    .join("");

export function onboarding(app) {
  const { $, show, esc, about, save, close, modules, count, courses } = app;
  // With one semester there is nothing to ask.
  const steps = Object.values(parts)
    .flat()
    .filter((step) => step !== "semester" || app.semesters.length > 1);
  let everyDegree = false,
    asking = false;
  // Where the place in the questions is kept. Someone going through them again has one
  // for this tab only, so leaving halfway never brings them back later. A rehearsal
  // has its own, thrown away after.
  let store = localStorage;
  const place = () => {
    const at = store.getItem("setup");
    // This was the last question, and is now part of another.
    return at === "current" ? "finish" : at;
  };
  const go = (step) => {
    store.setItem("setup", step);
    store.removeItem("setupLater");
    draw(step);
    // Start each question at the top, so Tab reaches its first answer next.
    if (steps.includes(step)) $(".setupHead h2").focus();
  };
  const answered = (step) =>
    ["done", "goals"].includes(step)
      ? count(step) > 0
      : step === "degree"
        ? about().degrees?.length > 0
        : step === "semester" || !!about()[step];
  function move(by) {
    const step = place();
    if (reviewing) return go("finish");
    if (step === "welcome") return go(steps[0]);
    const at = steps.indexOf(step) + by;
    go(at < 0 ? "welcome" : steps[at] || "finish");
  }
  // Someone changing one answer goes back to the overview, not through every step.
  let reviewing = false;
  // Every screen has the same three parts, so only the middle one changes.
  const frame = (top, body, bottom) =>
    `<div class="setupFrame">${top}<div class="setupBody">${body}</div>${bottom}</div>`;
  const bar = (at) => {
    // Three named parts feel shorter than nine numbered steps.
    const named = Object.entries(parts)
      .map(([name, list]) => {
        const mine = list.filter((x) => steps.includes(x)),
          passed = mine.filter((x) => steps.indexOf(x) <= at).length;
        return `<span class="${mine.includes(steps[at]) ? "now" : ""}"><i><b style="width:${(100 * passed) / mine.length}%"></b></i>${name}</span>`;
      })
      .join("");
    return `<div class="setupBar" role="progressbar" aria-label="Setup" aria-valuemin="0" aria-valuemax="${steps.length}" aria-valuenow="${Math.min(at + 1, steps.length)}">${named}</div>`;
  };
  const title = (at, text, note) =>
    `<div class="setupHead">${bar(at)}<h2 tabindex="-1">${text}</h2><p>${note}</p></div>`;
  const head = (step) =>
    title(reviewing ? steps.length : steps.indexOf(step), ...questions[step]);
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
    asking = true;
    if (["done", "goals"].includes(step))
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
      if (b.backup != null) return app.openBackup(() => go(place()));
      if (b.answer && step === "semester") {
        if (![localStorage, sessionStorage].includes(store)) return move(1);
        localStorage.setItem("semester", b.answer);
        if (b.answer === app.semester) return move(1);
        // Another semester has its own courses, so the page opens again there.
        store.setItem(
          "setup",
          reviewing ? "finish" : steps[steps.indexOf(step) + 1],
        );
        store.removeItem("setupLater");
        return location.reload();
      }
      if ("every" in b) {
        everyDegree = true;
        $("#degreeChips").innerHTML = icons(degreeChips());
        return document
          .querySelectorAll("#degreeChips button")
          [fewDegrees].focus();
      }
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
      other.onchange = () => {
        set("degrees", [...(about().degrees || []), other.value]);
        draw(step);
        $("#otherDegree").focus();
      };
  }
  function leave(how) {
    store.setItem("setup", "finished");
    close();
    if (how === "near") app.showNear();
  }
  const option = (value, on, label, note = "") =>
    `<button data-answer="${esc(value)}" aria-pressed="${on}"><span><b>${esc(label)}</b>${note ? `<small>${esc(note)}</small>` : ""}</span><i>✓</i></button>`;
  // The faculty's own degrees, which stay in place when one is picked. A faculty we don't list has every degree to choose from.
  function degreeChips() {
    const mine = about().degrees || [];
    const names = [
      ...new Set([
        ...Object.keys(faculties[about().faculty] || degrees),
        ...mine,
      ]),
    ];
    const some = everyDegree
      ? names
      : names.filter((d, i) => i < fewDegrees || mine.includes(d));
    return (
      some
        .map(
          (d) =>
            `<button data-degree="${esc(d)}" aria-pressed="${mine.includes(d)}"><b>${esc(d)}</b><i>✓</i></button>`,
        )
        .join("") +
      (some.length < names.length
        ? `<button data-every class="text">Show all ${names.length}</button>`
        : "")
    );
  }
  function question(step) {
    const now = about()[step];
    let body;
    if (step === "degree") {
      body = `<div id="degreeChips" class="setupOptions">${degreeChips()}</div>
      <select id="otherDegree" aria-label="A degree from another faculty"><option value="">From another faculty</option>${degreeOptions(esc, about().degrees)}</select>`;
    } else {
      const list = {
        year: years.map((y) => option(y, y === now, y)),
        faculty: [...Object.keys(faculties), "Something else"].map((f) =>
          option(f, f === now, f),
        ),
        semester: app.semesters.map(({ id, dates, name }) =>
          option(
            id,
            id === app.semester,
            dates,
            name + (id === app.semester && app.empty ? ". No courses yet" : ""),
          ),
        ),
        campus: campuses.map(([id, name]) =>
          option(id, id === now, name, notes[id]),
        ),
      }[step];
      body = `<div class="setupOptions">${list.join("")}</div>`;
    }
    return frame(head(step), body, foot(step));
  }
  const screens = {
    welcome:
      () => frame(
        title(-1, "Going to Zhejiang University?", "A few quick questions first. Skip any you like."),
        `<p>Find ZJU courses, fit them in one week and match them to NUS modules.</p>${app.dates && app.semesters.length < 2 ? `<p class="dates">The courses here are for <b>${app.dates}</b>.</p>` : ""}
      <p class="safe">🔒 Your answers are saved on this device. Ask AI sees them only if you use it and leave sharing on.</p>
      <p>Used this on another device? <button class="text" data-backup>Open a backup</button></p>`,
        `<div class="setupNav setupStart"><button data-leave="look">Just look around</button><button class="primary" data-start="${steps[0]}">Get started</button></div>`,
      ),
    finish: () => {
      const a = about();
      const n = (list) =>
        count(list)
          ? count(list) + (count(list) > 1 ? " modules" : " module")
          : "";
      const rows = [
        ["year", "Year", a.year],
        ["faculty", "Faculty", a.faculty],
        ["degree", "Degree", a.degrees?.join(", ")],
        ...(app.semesters.length > 1
          ? [["semester", "Exchange", app.dates]]
          : []),
        ["campus", "Campus", places[a.campus]],
        ["done", "Mods done before exchange", n("done")],
        ["goals", "Want to map", n("goals")],
      ];
      const answers = `<h3>Your answers</h3><dl class="setupAnswers">${rows
        .map(
          ([step, label, value]) =>
            `<div><dt>${label}</dt><dd class="${value ? "" : "none"}">${esc(value || "Skipped")}</dd><button class="text" data-edit="${step}" aria-label="${value ? "Change" : "Add"} ${label}">${value ? "Change" : "Add"}</button></div>`,
        )
        .join("")}</dl>`;
      if (app.empty)
        return frame(
          title(steps.length, "All set, but no courses yet", `Nobody has added ZJU's courses for ${esc(app.dates)}. Your answers are saved for when they are.`),
          answers,
          `<div class="setupNav setupStart"><button data-leave="all">Look around</button>${app.semesters.length > 1 ? '<button class="primary" data-edit="semester">Choose another semester</button>' : ""}</div>`,
        );
      const { near, best, warning } = courses();
      return frame(
        title(steps.length, near ? "You're ready to pick courses" : "All set", near ? `${near.toLocaleString("en")} ZJU ${near > 1 ? "courses are" : "course is"} close to ${esc(a.degrees?.join(" or ") || a.faculty)}.` : a.degrees?.length || a.faculty ? "This course list has nothing close to your degree yet, so we'll show every course." : "We'll show every course. Add your degree for closer suggestions."),
        `${warning ? `<p class="problem">${warning}</p>` : ""}${best.length ? `<ul class="setupBest">${best.map((c) => `<li><b>${esc(c.title)}</b><small>${esc(c.note)}</small></li>`).join("")}</ul>` : ""}
        ${answers}`,
        `<div class="setupNav setupStart"><button class="${near ? "" : "primary"}" data-leave="all">See all courses</button>${near ? `<button class="primary" data-leave="near">See ${near > 1 ? `these ${near.toLocaleString("en")} courses` : "this course"}</button>` : ""}</div>`,
      );
    },
  };
  return {
    // Shown once to a student with nothing saved, and again after a reload halfway.
    begin(fresh) {
      if (sessionStorage.getItem("setup")) {
        store = sessionStorage;
        return go(place());
      }
      const at = place();
      if (at ? at === "finished" || store.getItem("setupLater") : !fresh)
        return;
      go(at || "welcome");
    },
    // Closing the window halfway keeps the place. Says whether the questions are over.
    closed() {
      if (store === sessionStorage) {
        store.removeItem("setup");
        store = localStorage;
        reviewing = asking = false;
        return false;
      }
      if (place() && place() !== "finished") {
        if (["welcome", "finish"].includes(place()) || reviewing)
          store.setItem("setup", "finished");
        else store.setItem("setupLater", "1");
      }
      reviewing = false;
      const over = asking && place() === "finished";
      asking = false;
      store = localStorage;
      return over;
    },
    waiting: () =>
      !!store.getItem("setupLater") && place() !== "finished",
    resume: () => go(place() || steps[0]),
    // From the top, with the answers there are. Only what the student changes changes.
    again() {
      if (place() && place() !== "finished") return go(place());
      store = sessionStorage;
      reviewing = false;
      go("welcome");
    },
    // From the top, for someone checking how it looks. Nothing is remembered.
    rehearse() {
      const held = new Map();
      store = {
        getItem: (key) => held.get(key) ?? null,
        setItem: (key, value) => void held.set(key, value),
        removeItem: (key) => void held.delete(key),
      };
      reviewing = false;
      go("welcome");
    },
  };
}
