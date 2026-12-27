// A student's own colour for a course. Every block, card and square of a course has
// the class from lookOf(), so one rule here colours them all at once.
import { scale } from "./scale.mjs";
export const swatches = {
  "#cfb4ff": "Light purple",
  "#a9caff": "Light blue",
  "#8fdcf5": "Sky blue",
  "#9fe0b0": "Light green",
  "#ffe27a": "Yellow",
  "#ffb3d1": "Pink",
  "#9868ee": "Purple",
  "#5f93ee": "Blue",
  "#2fb5ad": "Teal",
  "#3fae68": "Green",
  "#ef8b3f": "Orange",
  "#e8604f": "Red",
};
const valid = /^#[0-9a-f]{6}$/i;
export const lookOf = (code) =>
  "of-" + code.replace(/[^a-z0-9]/gi, (x) => "-" + x.codePointAt(0));

// How much two colours stand out from each other, as WCAG counts it.
const light = (hex) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
    .reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
export function contrast(a, b) {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}
// The words on a colour. Black or white is always readable, at 4.5:1 or more.
export const inkOn = (hex) =>
  contrast("#192844", hex) >= 4.7
    ? "#192844"
    : contrast("#000000", hex) >= contrast("#ffffff", hex)
      ? "#000000"
      : "#ffffff";
export const rules = (colours = {}) =>
  Object.entries(colours)
    .filter(([, hex]) => valid.test(hex))
    .map(([code, hex]) => {
      const ink = inkOn(hex);
      // Under white words, the patches inside a card are darker instead of white.
      const patches =
        ink === "#ffffff"
          ? "--veil:#00000038;--chip:#ffffff26"
          : "--veil:initial;--chip:initial";
      return `.${lookOf(code)}{--shade:${hex};--ink-on:${ink};${patches}}`;
    })
    .join("\n");

let sheet;
export function recolour(colours) {
  if (!sheet) {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  sheet.replaceSync(rules(colours));
}

// The small box with the colours. It sits on the page, so the schedule stays in view
// and changes as the student chooses.
export function makePaint({ colours, set }) {
  const box = document.querySelector("#paint");
  let code = "";
  const button = () =>
    document.querySelector(`[data-paint="${CSS.escape(code)}"]`);
  const mark = () => {
    const own = colours()[code];
    for (const b of box.querySelectorAll("[data-colour]"))
      b.setAttribute("aria-pressed", b.dataset.colour === own);
    box.querySelector("[data-uncolour]").disabled = !own;
    if (!button()) return;
    const now = getComputedStyle(button()).getPropertyValue("--shade").trim();
    if (valid.test(now)) box.querySelector("input").value = now;
  };
  const choose = (hex) => {
    set(code, hex);
    mark();
  };
  function close(focus) {
    if (box.hidden) return;
    box.hidden = true;
    recolour(colours());
    button()?.setAttribute("aria-expanded", false);
    if (focus) button()?.focus({ preventScroll: true });
  }
  function open(name, title) {
    if (!box.hidden && code === name) return close(true);
    close();
    code = name;
    box.innerHTML = `<b></b><div class="swatches">${Object.entries(swatches)
      .map(
        ([hex, word]) =>
          `<button data-colour="${hex}" style="--shade:${hex};--ink-on:${inkOn(hex)}" class="shade" aria-label="${word}" title="${word}"></button>`,
      )
      .join(
        "",
      )}</div><label>Any colour <input type="color"></label><button data-uncolour>Use campus colour</button>`;
    box.querySelector("b").textContent = title;
    box.setAttribute("aria-label", `Colour for ${title}`);
    box.hidden = false;
    mark();
    button().setAttribute("aria-expanded", true);
    const at = button().getBoundingClientRect(),
      wide = document.documentElement.clientWidth,
      size = scale(),
      w = box.offsetWidth * size,
      h = box.offsetHeight * size;
    // Clear of the buttons along the bottom.
    const under = at.bottom + 90 + h < innerHeight || at.top < h + 6;
    box.style.left = `${(Math.max(8, Math.min(at.left, wide - w - 8)) + scrollX) / size}px`;
    box.style.top = `${((under ? at.bottom + 6 : at.top - h - 6) + scrollY) / size}px`;
    box.querySelector('[aria-pressed="true"], button').focus({
      preventScroll: true,
    });
  }
  box.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) choose(b.dataset.colour);
  });
  // Shows while choosing, and is saved when the choice is made.
  box.addEventListener("input", (e) =>
    recolour({ ...colours(), [code]: e.target.value }),
  );
  box.addEventListener("change", (e) => choose(e.target.value));
  addEventListener("pointerdown", (e) => {
    if (!e.target.closest?.("#paint, [data-paint]")) close();
  });
  // Escape and the Back button. See layers.mjs.
  box.addEventListener("shut", () => close(true));
  return { open, close };
}
