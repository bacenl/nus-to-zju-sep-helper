// The NUS modules a student wants to map, on the main page with their matches. It is the
// same list as in My profile. app.mjs passes in its state and helpers.
import { icon } from "./icons.mjs";
export function wantedStrip(app) {
  const { $, html, esc } = app;
  const box = $("#wantSearch"),
    panel = $("#wantMatches");
  let rows = [],
    at = 0;
  function draw() {
    html(
      "#wantList",
      app
        .codes()
        .map((code) => {
          const must = app.isMust(code),
            { kind, text } = app.status(code);
          return `<li class="${kind}"><button class="must" data-must="${esc(code)}" aria-pressed="${must}" aria-label="${esc(code)} is a must-have" title="Must have">${must ? "★" : "☆"}</button><button class="mod" data-nus="${esc(code)}" title="About ${esc(code)}"><span class="what"><b>${esc(code)}</b> ${esc(app.title(code))}</span><small>${esc(text)}</small></button><button class="find" data-find="${esc(code)}" aria-label="Find ZJU courses for ${esc(code)}" title="Find ZJU courses">${icon("search")}</button><button class="remove" data-unwant="${esc(code)}" aria-label="Remove ${esc(code)}" title="Remove">×</button></li>`;
        })
        .join(""),
    );
  }
  function close() {
    panel.hidden = true;
    box.setAttribute("aria-expanded", false);
    box.removeAttribute("aria-activedescendant");
  }
  function results() {
    const q = box.value.trim();
    if (!q) return close();
    rows = app.find(q).filter((m) => !app.codes().includes(m.code));
    at = Math.min(at, Math.max(0, rows.length - 1));
    html(
      "#wantMatches",
      rows
        .map(
          (m, i) =>
            `<button role="option" id="want${i}" tabindex="-1" aria-selected="${i === at}" data-want-add="${esc(m.code)}"><strong>${esc(m.code)}</strong><span>${esc(m.title)}</span></button>`,
        )
        .join("") || '<p class="noModule">No other NUS module matches.</p>',
    );
    panel.hidden = false;
    box.setAttribute("aria-expanded", true);
    if (rows.length) box.setAttribute("aria-activedescendant", "want" + at);
    $("#want" + at)?.scrollIntoView({ block: "nearest" });
  }
  function add(code) {
    box.value = "";
    at = 0;
    close();
    app.add(code);
    box.focus();
  }
  box.oninput = () => {
    at = 0;
    results();
  };
  box.onfocus = results;
  box.onkeydown = (e) => {
    if (e.isComposing || panel.hidden) return;
    if (e.key === "Enter") rows[at] && add(rows[at].code);
    else if (e.key === "ArrowDown") at = Math.min(rows.length - 1, at + 1);
    else if (e.key === "ArrowUp") at = Math.max(0, at - 1);
    else if (e.key === "Escape") close();
    else return;
    e.preventDefault();
    if (e.key.startsWith("Arrow")) results();
  };
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#wanted .combo")) close();
    const b = e.target.closest("#wanted button")?.dataset;
    if (!b) return;
    if (b.wantAdd) add(b.wantAdd);
    if (b.must) app.must(b.must);
    if (b.find) app.show(b.find);
    if (b.unwant) app.remove(b.unwant);
  });
  return { draw };
}
