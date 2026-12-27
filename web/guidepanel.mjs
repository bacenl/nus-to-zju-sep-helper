// The ZJU guide window: a bus finder and common questions. It adds its own
// button and window, so removing its two lines in index.html removes it.
import { icons } from "./icons.mjs";
import { mappingAnswer } from "./degrees.mjs";
import { calendarHtml, semester } from "./semesters.mjs";
import { withCampusZh } from "./core.mjs";
import { busesBetween, findAnswers, points } from "./guide.mjs";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const plain = (text) =>
  String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
// Campuses in the guide get their Chinese name beside the English one.
const esc = (text) => plain(withCampusZh(text));
const readable = (date) =>
  new Date(date + "T00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
const load = async (name) => {
  const response = await fetch(name);
  if (!response.ok) throw new Error(name);
  return response.json();
};

const open = document.createElement("button");
open.id = "guideBtn";
open.type = "button";
open.textContent = "ZJU guide";
document.querySelector("#historyBtn").after(open);

const panel = document.createElement("dialog");
panel.id = "guide";
panel.setAttribute("aria-labelledby", "guideTitle");
panel.innerHTML = `
<div class="line"><h2 id="guideTitle">ZJU guide</h2><button type="button" id="guideClose" aria-label="Close">${icons("×")}</button></div>
<div class="tabs" role="group" aria-label="Guide sections">
  <button type="button" data-guide="questions">Questions</button><button type="button" data-guide="buses">Buses</button><button type="button" data-guide="calendar">School calendar</button>
</div>
<div id="guideBody"></div>`;
document.body.append(panel);
const body = panel.querySelector("#guideBody");

let data;
let view = "questions";
let topic = "";
const now = new Date();
const trip = {
  from: "yuquan",
  to: "zijingang",
  day: (now.getDay() + 6) % 7,
  after: "",
};

const links = (sources) =>
  sources
    .map(
      ({ title, url }) =>
        `<a href="${plain(url)}" target="_blank" rel="noopener">${esc(title)}</a>`,
    )
    .join("");
const pressed = (on) => `aria-pressed="${on}"`;

function questionsView() {
  body.innerHTML = `
<input type="search" id="guideSearch" placeholder="Search, for example visa or bank" aria-label="Search questions" />
<div class="guideChips" id="guideTopics" role="group" aria-label="Topics">${[
    { id: "", title: "All" },
    ...data.guide.topics,
  ]
    .map(
      (t) =>
        `<button type="button" data-topic="${t.id}" ${pressed(t.id === topic)}>${esc(t.title)}</button>`,
    )
    .join("")}</div>
<div id="guideList"></div>
<small>Checked ${readable(data.guide.checked)}. Rules change, so open the source before you rely on one.</small>`;
  listQuestions();
}

function listQuestions() {
  const query = body.querySelector("#guideSearch").value;
  let found = findAnswers(data.guide, query);
  // The mapping rules of the student's own faculty lead their topic.
  const { about } = JSON.parse(localStorage.getItem("nusProfile") || "{}");
  const own = about?.faculty && mappingAnswer(about);
  if (!query.trim())
    found = [...found].sort((a, b) => (b.id === own) - (a.id === own));
  const answer = ({ lead, rest }) =>
    `<p class="lead">${esc(lead)}</p>${rest.length ? `<ul>${rest.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`;
  const row = (item) => `<details name="guideQuestion" data-item="${item.id}">
<summary>${esc(item.q)}${item.id === own ? " <b>For your faculty</b>" : ""}</summary>
${answer(points(item.a))}
${item.id === "bus" ? '<button type="button" data-guide="buses">See bus times</button>' : ""}
<div class="guideSources"><small>Source</small>${links(item.sources)}</div></details>`;
  // A search looks everywhere. Otherwise questions are grouped by topic.
  // The topics keep their space, so the answers don't jump.
  body.querySelector("#guideTopics").style.visibility = query.trim()
    ? "hidden"
    : "";
  body.querySelector("#guideList").innerHTML = query.trim()
    ? found.map(row).join("") ||
      `<p role="status">Nothing found. Try a shorter word, or ask ZJU's International College.</p>`
    : data.guide.topics
        .filter((t) => !topic || t.id === topic)
        .map(
          (t) =>
            `<h3>${esc(t.title)}</h3>${found
              .filter((item) => item.topic === t.id)
              .map(row)
              .join("")}`,
        )
        .join("");
}

async function calendarView() {
  const id = document.querySelector("#semester").value;
  body.innerHTML = "<p role='status'>Loading…</p>";
  const calendar = await load(`semesters/${id}/calendar.json`).catch(() => null);
  // Another tab may have been pressed while this loaded.
  if (view !== "calendar") return;
  body.innerHTML = calendar
    ? calendarHtml(id, calendar)
    : `<p>Nobody has added the dates for ${esc(semester(id).name)} yet.</p>`;
}

function busesView() {
  const campuses = (chosen) =>
    Object.entries(data.bus.campuses)
      .map(
        ([id, c]) =>
          `<option value="${id}" ${id === chosen ? "selected" : ""}>${plain(c.en)} ${plain(c.zh)}</option>`,
      )
      .join("");
  body.innerHTML = `
<div class="guideRoute">
  <label>From <select id="busFrom">${campuses(trip.from)}</select></label>
  <button type="button" id="busSwap" aria-label="Swap from and to" title="Swap">${icons("⇄")}</button>
  <label>To <select id="busTo">${campuses(trip.to)}</select></label>
</div>
<div class="guideChips" id="busDays" role="group" aria-label="Day">${days
    .map(
      (name, i) =>
        `<button type="button" data-day="${i}" ${pressed(i === trip.day)}>${name}</button>`,
    )
    .join("")}</div>
<div class="guideOptions">
  <label>Leaving after <input type="time" id="busAfter" value="${trip.after}" /></label>
</div>
<details><summary>Can I get on?</summary><ul>${data.bus.notes.map((note) => `<li>${esc(note)}</li>`).join("")}</ul></details>
<div id="busList" role="status"></div>
<p>These buses stay in Hangzhou. Going to <button type="button" class="text" data-guide-ask="haining">Haining 海宁</button> or <button type="button" class="text" data-guide-ask="zhoushan">Zhoushan 舟山</button>?</p>
<details id="busLoops"></details>
<div class="guideSources"><small>Timetable of ${readable(data.bus.updated)}, checked ${readable(data.bus.checked)}</small>${links(data.bus.sources)}</div>`;
  listBuses();
}

function listBuses() {
  const { from, to, day, after } = trip;
  const found = busesBetween(data.bus, from, to, { day, after });
  const name = (id) => plain(data.bus.campuses[id].en + " " + data.bus.campuses[id].zh);
  body.querySelector("#busList").innerHTML =
    from === to
      ? "<p>Choose two different places.</p>"
      : found.length
        ? `<ul class="busRows">${found
            .map(
              (
                b,
              ) => `<li><b>${b.depart ?? "Not listed"}</b><span aria-label="arrives">${icons("→")} ${b.arrive ?? "no time given"}</span>
<span lang="zh">${esc(b.bus)}</span>${b.classOnly ? "<mark>Class days</mark>" : ""}${b.note ? `<small>${esc(b.note)}</small>` : ""}</li>`,
            )
            .join("")}</ul>`
        : `<p>No direct bus from ${name(from)} to ${name(to)} ${after ? `after ${after} ` : ""}on ${days[day]}. Use the metro or a taxi.</p>`;
  const kind = day < 5 ? "weekday" : "weekend";
  body.querySelector("#busLoops").innerHTML =
    `<summary>Shuttle inside Zijingang 紫金港</summary>${data.bus.loops
      .filter((loop) => loop.days === kind)
      .map(
        (loop) =>
          `<p><b>${esc(loop.from)} ${icons("→")} ${esc(loop.to)}</b><br>${loop.times.join(" · ")}</p>`,
      )
      .join("")}`;
}

function show(next = view) {
  view = next;
  for (const tab of panel.querySelectorAll(".tabs [data-guide]"))
    tab.setAttribute("aria-pressed", tab.dataset.guide === view);
  if (view === "buses") busesView();
  else if (view === "calendar") calendarView();
  else questionsView();
  panel.scrollTop = 0;
}

// A travel warning in the plan opens the buses for that trip.
document.addEventListener("click", (event) => {
  const link = event.target.closest("[data-guide-trip]");
  if (!link) return;
  Object.assign(trip, JSON.parse(link.dataset.guideTrip));
  view = "buses";
  open.click();
});
// Other parts of the page can open one answer by its id.
document.addEventListener("click", async (event) => {
  const link = event.target.closest("[data-guide-ask]");
  if (!link) return;
  view = "questions";
  topic = "";
  await open.onclick();
  const answer = body.querySelector(`[data-item="${link.dataset.guideAsk}"]`);
  if (!answer) return;
  answer.open = true;
  answer.scrollIntoView({ block: "center" });
});
let openedAt = 0;
open.onclick = async () => {
  openedAt = Date.now();
  panel.showModal();
  if (data) return show();
  body.innerHTML = "<p role='status'>Loading…</p>";
  try {
    const [guide, bus] = await Promise.all([
      load("guide.json"),
      load("bus.json"),
    ]);
    data = { guide, bus };
    show();
  } catch {
    body.innerHTML =
      "<p role='alert'>The guide didn't load. Close this window and open it again.</p>";
  }
};
panel.querySelector("#guideClose").onclick = () => panel.close();
panel.addEventListener("click", (event) => {
  // The second half of a double-click lands beside the window it just opened.
  if (event.target === panel)
    return Date.now() - openedAt > 500 && panel.close();
  const button = event.target.closest("button");
  if (!button || !data) return;
  const press = (key) => {
    for (const other of button.parentElement.children)
      other.setAttribute("aria-pressed", other === button);
    return button.dataset[key];
  };
  if (button.dataset.guide) show(button.dataset.guide);
  else if (button.dataset.topic !== undefined) {
    topic = press("topic");
    listQuestions();
  } else if (button.dataset.day) {
    trip.day = Number(press("day"));
    listBuses();
  } else if (button.id === "busSwap") {
    [trip.from, trip.to] = [trip.to, trip.from];
    body.querySelector("#busFrom").value = trip.from;
    body.querySelector("#busTo").value = trip.to;
    listBuses();
  }
});
panel.addEventListener("input", ({ target }) => {
  if (target.id === "guideSearch") return listQuestions();
  if (target.id === "busFrom") trip.from = target.value;
  else if (target.id === "busTo") trip.to = target.value;
  else if (target.id === "busAfter") trip.after = target.value;
  else return;
  listBuses();
});
