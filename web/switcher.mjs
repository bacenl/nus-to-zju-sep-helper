// Changing a class on the calendar itself, the way NUSMods does. Press a class and it
// pulses, and the course's other times show faintly in their places. Press one of
// those to switch. Press the class again, anything else, or Esc to leave it.
// web/week.mjs draws the blocks and web/app.mjs keeps the choice.
import { scale } from "./scale.mjs";
import { termOf } from "./core.mjs";

// The other classes that meet in this half, with what each would clash with.
export function optionsFor({ sections, now, term, others, clash }) {
  return sections.flatMap((s, i) => {
    if (i === now || !s.meetings.some((m) => termOf(m, s).includes(term)))
      return [];
    return [
      {
        s,
        option: i,
        clashes: others.filter((x) => clash(x.s, s)).map((x) => x.c.title),
      },
    ];
  });
}

// grid is the calendar and bar the line at the bottom that says what is going on.
// draw() draws the calendar again. say() gives the words for the bar.
export function makeSwitcher({ grid, bar, draw, say, take }) {
  const scroller = grid.parentElement;
  let code = "";
  const blocks = (name) => [
    ...grid.querySelectorAll(`[data-code="${CSS.escape(name)}"]`),
  ];
  const chosen = (name) => blocks(name).filter((x) => !x.dataset.option);
  // All the meetings of one class light up together.
  function light(block) {
    const { code: name, option } = block?.dataset || {};
    for (const x of grid.querySelectorAll(".block"))
      x.classList.toggle(
        "lit",
        !!block && x.dataset.code === name && x.dataset.option === option,
      );
  }
  // Draws again and keeps this class where it was, when the days change width.
  function redraw(name, nth = 0) {
    const was = chosen(name)[nth]?.getBoundingClientRect().left;
    draw();
    const now = chosen(name)[nth];
    if (was != null && now)
      scroller.scrollLeft +=
        (now.getBoundingClientRect().left - was) / scale();
    return now;
  }
  // layers.mjs steps through the browser's history, which must not scroll the page.
  let later;
  function hold(on) {
    clearTimeout(later);
    if (on) history.scrollRestoration = "manual";
    else later = setTimeout(() => (history.scrollRestoration = "auto"), 500);
  }
  function start(block) {
    hold(true);
    const name = block.dataset.code,
      nth = chosen(name).indexOf(block);
    code = name;
    redraw(name, nth)?.focus({ preventScroll: true });
  }
  function stop(focus) {
    if (!code) return;
    const name = code,
      nth = Math.max(0, chosen(name).indexOf(document.activeElement));
    code = "";
    const block = redraw(name, nth);
    if (focus) block?.focus({ preventScroll: true });
  }
  grid.addEventListener("click", (e) => {
    const block = e.target.closest(".block");
    if (!block) return;
    if (!code) return start(block);
    const { option, code: name } = block.dataset;
    if (option == null) return stop(name === code);
    code = "";
    // A clash that comes or goes changes the lines above. The calendar stays put.
    const top = grid.getBoundingClientRect().top;
    take(name, +option);
    scrollBy({
      top: grid.getBoundingClientRect().top - top,
      behavior: "instant",
    });
    chosen(name)[0]?.focus({ preventScroll: true });
  });
  // Anything else on the page leaves it, before that press does its own work.
  document.addEventListener(
    "click",
    (e) => {
      const stays =
        "#grid .block, #terms, #switching :not([data-change], [data-change] *)";
      if (code && !e.target.closest(stays)) stop();
    },
    true,
  );
  for (const [type, on] of Object.entries({
    pointerover: true,
    pointerdown: true,
    focusin: true,
    pointerleave: false,
    focusout: false,
  }))
    grid.addEventListener(type, (e) =>
      light(on ? e.target.closest(".block") : null),
    );
  // Escape and the Back button. See layers.mjs.
  bar.addEventListener("shut", () => stop(true));
  return {
    code: () => code,
    // After every drawing, so the bar follows when the student turns to the other half.
    refresh(open) {
      if (!open) code = "";
      if (!open && !bar.hidden) hold(false);
      const inside = bar.contains(document.activeElement);
      bar.hidden = !open;
      if (!open) return;
      bar.innerHTML = say(code);
      if (inside) bar.querySelector("button").focus({ preventScroll: true });
    },
  };
}
