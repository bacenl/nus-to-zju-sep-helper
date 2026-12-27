// The window about one NUS module: its prerequisites as a graph to press, what it
// teaches, its units and preclusions. It opens over whatever is on screen and never
// changes that, wherever a module is pressed. app.mjs passes in its state and helpers.
import { drawTree, progress, simplify } from "./prereqs.mjs";
import { assess } from "./requirements.mjs";
import { icon } from "./icons.mjs";

export function modWindow(app) {
  const { $, html, esc, badge } = app;
  const box = $("#mod");
  const asked = new Set();
  // The module on show, what to do when it is chosen, and the student's mods before.
  let now, pick, before;
  const ruleOf = (code) =>
    simplify(app.module(code)?.rule, app.codes(), app.done());

  // How far along the student is, such as "2 of 3 done".
  function status() {
    const said = assess(now, app.done()),
      rule = ruleOf(now.code);
    if (!rule || !["Codes met", "Missing prerequisites"].includes(said))
      return said === "Review required" && !app.done().length
        ? badge("", "Not checked")
        : app.fitBadge(now);
    const [have, need] = progress(rule, app.done());
    return have === need
      ? badge("good", `✓ ${have} of ${need} done`)
      : badge(app.done().length ? "bad" : "", `${have} of ${need} done`);
  }
  function check() {
    html("#modStatus", app.module(now.code) ? status() : "");
    const button = $("#confirm");
    if (!button) return;
    // A student who misses a prerequisite can still choose it. It stays marked.
    button.disabled = assess(now, app.done()) === "Already completed";
    button.textContent = button.disabled ? "Already done" : "Choose " + now.code;
  }
  // The graph, or NUS's own words when there is none.
  function graph(note = "") {
    const m = now,
      words = esc(m.prerequisite || "");
    if (!m.rule)
      return html(
        "#modNeeds",
        `${note && `<p role="status">${note}</p>`}${words && `<p>${words}</p>`}`,
      );
    html(
      "#modNeeds",
      `<p>Press the mods you'll have done before exchange.</p><div class="pqTree"></div><small>Check grades and faculty rules yourself.</small>${words && `<details><summary>NUS's full wording</summary>${words}</details>`}`,
    );
    drawTree($("#modNeeds .pqTree"), {
      module: m,
      rule: ruleOf(m.code),
      title: (code) => app.module(code)?.title || "",
      ruleOf,
      done: app.done,
      press(code, on) {
        app.setDone(
          on
            ? [...new Set([...app.done(), code])]
            : app.done().filter((x) => x !== code),
        );
        check();
      },
      esc,
    });
  }
  async function getGraph() {
    const m = now;
    const here = () => now === m && box.open;
    asked.add(m.code);
    graph("Getting the graph from NUSMods…");
    try {
      m.rule = await app.lookUp(m.code);
      if (m.rule) app.redraw();
      if (!here()) return;
      check();
      graph(m.rule ? "" : "No graph for this one. NUS says:");
    } catch {
      asked.delete(m.code);
      if (!here()) return;
      graph(
        'Couldn\'t reach NUSMods. <button id="modRetry">Try again</button>',
      );
      $("#modRetry").onclick = () => {
        $("#modClose").focus();
        getGraph();
      };
    }
  }

  // `choose` and `saved` are for a mapping: what choosing does, and the choice so far.
  function open(code, { choose, saved } = {}) {
    const known = app.module(code),
      link = `<a href="https://nusmods.com/courses/${encodeURIComponent(code)}" target="_blank" rel="noreferrer">NUSMods ↗</a>`;
    now = known || { code };
    pick = choose && known ? { choose, chosen: saved === code } : null;
    before = app.done().join();
    html(
      box,
      `<div class="modHead"><h2 id="modTitle">${esc(code)} ${esc(now.title || "")}</h2>${!pick ? "" : pick.chosen ? '<span class="modChosen">✓ Chosen</span>' : '<button type="button" class="primary" id="confirm"></button>'}<button type="button" id="modClose" autofocus aria-label="Close">${icon("close")}${icon("back")}</button></div>
  ${known ? `<p>${esc(now.units)} units · ${link}</p>` : `<p>Not offered this year · ${link}</p>`}
  ${
    known
      ? `<div class="modLine"><h3>Prerequisites</h3><span id="modStatus" role="status"></span></div><div id="modNeeds"></div>
  <h3>About this module</h3><p>${esc(now.description || "NUSMods has the description.")}</p>
  <h3>Preclusions</h3><p>${esc(now.preclusion || "None listed")}</p>`
      : ""
  }`,
    );
    $("#modClose").onclick = () => box.close();
    if ($("#confirm"))
      $("#confirm").onclick = () => {
        const { choose } = pick;
        box.close();
        choose();
      };
    // Drawn once it is open, because the graph measures itself.
    app.opening();
    box.showModal();
    box.scrollTop = 0;
    if (!known) return;
    check();
    if (now.rule || !now.prerequisite) graph();
    // Asked once for each module. "Try again" asks again.
    else if (asked.has(code)) graph("No graph for this one. NUS says:");
    else getGraph();
  }
  // Pressing beside the window closes it. Its own edge counts as inside.
  box.addEventListener("click", (e) => {
    const at = box.getBoundingClientRect();
    if (
      e.target === box &&
      (e.clientX < at.left ||
        e.clientX > at.right ||
        e.clientY < at.top ||
        e.clientY > at.bottom)
    )
      box.close();
  });
  // Whatever lies below may show if a prerequisite is met, so it hears of a change.
  box.addEventListener("close", () => {
    if (box.open || before === app.done().join()) return;
    for (const el of document.querySelectorAll("[data-mods]"))
      el.dispatchEvent(new Event("mods"));
  });
  return { open };
}
