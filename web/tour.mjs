// The quick tour after the first-time questions. It darkens the page and lights up
// one real part at a time. The page behind stays out of reach, so nothing is pressed
// by accident. app.mjs lends it an example course that is never saved.
//
// Three core things come first. The student presses each lit part to go on, and can't
// skip them the first time. The extras after that are optional.
import { scale } from "./scale.mjs";

const local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
// Whether config.json has a chat address, which also works on the public page.
let pageChat = false;
// Each step finds its part by id or data attribute, never by its words or place.
// "at" lists places to look, best first. "needs" is what the example shows by then.
// "core" is which of the three things a step belongs to. "such" is examples to quote.
// The order goes down the page, so the light rarely has to go back up.
const steps = ({ course, module }) => [
  {
    core: 1,
    at: ["#search"],
    view: "courses",
    say: "Let's find a course. Press the search box.",
  },
  {
    core: 1,
    at: [`#results [data-take="${course}"]`],
    view: "courses",
    needs: { searched: true },
    say: "Press this class time to add it to your schedule.",
  },
  {
    core: 2,
    at: ["#draft [data-assoc]"],
    view: "week",
    needs: { searched: true, taken: true },
    say: "It's in. Now press here to match it to an NUS mod.",
  },
  {
    core: 2,
    at: [`#matches [data-mod="${module}"]`, "#matches [data-mod]"],
    view: "week",
    needs: { searched: true, taken: true, choosing: true },
    say: "This mod looks close. Press it to choose it.",
  },
  {
    core: 3,
    at: ["#edurecBtn"],
    needs: { searched: true, taken: true, mapped: true },
    say: "Matched. Now press the EduRec helper.",
  },
  {
    core: 3,
    at: ["#edurec [data-map]"],
    needs: { searched: true, taken: true, mapped: true, helper: "list" },
    say: "Here's your match. Press it.",
  },
  {
    core: 3,
    // Something to read, so it has a button of its own.
    read: "Got it",
    at: ["#edurecForm :has(> [data-copy])"],
    needs: { searched: true, taken: true, mapped: true, helper: "form" },
    say: "These are your answers. Copy each box into EduRec, then submit there.",
  },
  {
    choice: true,
    at: [],
    needs: { searched: true, taken: true, mapped: true },
    say: "That's all you need. You're ready!",
  },
  {
    at: ["#quickFilters"],
    view: "courses",
    say: "Too many courses? Narrow them down here.",
  },
  {
    at: ["#build"],
    view: "week",
    needs: { searched: true, taken: true, mapped: true },
    say: "Pick courses and days off, and see every week that doesn't clash.",
  },
  {
    at: ["#draft [data-hold]"],
    example: true,
    view: "week",
    needs: { searched: true, taken: true, mapped: true },
    say: "Star a must-have to keep it in every schedule we suggest.",
  },
  {
    at: ["#assistChatBtn"],
    needs: { searched: true, taken: true, mapped: true, starred: true },
    say: "Ask for anything, even the crazy stuff.",
    // The same as the chat itself says on a hosted copy without a chat address.
    note:
      !local &&
      !pageChat &&
      "Works only when you run this app on your own computer.",
    such: [
      "My friend is taking a certain class, plan my schedule around that",
      "Fridays off, and try not to move between campuses in a day",
      "Add some insane fun classes to my schedule",
    ],
  },
  {
    // Everyone ends here, also after skipping the extras.
    end: true,
    at: ["#tourBtn"],
    needs: { searched: true, taken: true, mapped: true },
    say: "You can always revisit the tutorial here.",
  },
];

// Here at once, because layers.mjs looks for it before the courses have loaded.
const box = document.createElement("dialog");
box.id = "tour";
document.body.append(box);
history.scrollRestoration = "auto";
// Between steps the page shows as it is, so the student sees where they are. "out" and
// "dark" are as long as the fades in tour.css. "look" is the pause before the dark.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const pace = () =>
  calm.matches
    ? { out: 150, look: 500, dark: 200 }
    : { out: 300, look: 800, dark: 500 };

export function quickTour({ ready, begin, show, end }) {
  box.setAttribute("aria-label", "Tutorial");
  box.innerHTML = `<button id="tourLight" data-tour="press"></button>
  <div id="tourCard" tabindex="-1"><i id="tourPoint"></i><div role="status"><p id="tourSay"></p><ul id="tourSuch"></ul><p id="tourNote"><span></span> <a target="_blank" rel="noopener" hidden>How to run it</a></p></div>
  <div id="tourChoice"><button data-tour="next">Show me extras</button><button data-tour="done">Start using it</button></div>
  <div id="tourNav"><small id="tourCount"></small><button class="text" data-tour="done"></button><button class="primary" data-tour="next"></button></div></div>`;
  const $ = (s) => box.querySelector(s),
    light = $("#tourLight"),
    card = $("#tourCard"),
    next = $("#tourNav .primary"),
    quit = $("#tourNav .text");
  if (!local)
    fetch("config.json")
      .then((res) => res.json())
      .then(({ repo, chat }) => {
        pageChat = !!chat;
        if (!repo) return;
        const how = $("#tourNote a");
        how.href = `https://github.com/${repo}#start-on-windows`;
        how.hidden = false;
      })
      .catch(() => {});
  let list = [],
    now = -1,
    // The first time, the three core things can't be skipped.
    first = false,
    busy = false,
    ending = false,
    // Goes up when a tour ends, so a step still getting ready gives up.
    run = 0,
    shownAt = 0,
    opener,
    frame,
    drawn;

  const target = () => {
    for (const where of list[now]?.at || [])
      for (const el of document.querySelectorAll(where))
        if (el.checkVisibility({ visibilityProperty: true }) && !el.disabled)
          return el;
  };
  const held = () => first && !!list[now]?.core;
  // Follows the lit part, because the page can redraw or change size under it.
  function place() {
    // All in the page's own pixels, as the styles below are.
    const size = scale(),
      seenAt = target()?.getBoundingClientRect(),
      r = seenAt && {
        left: seenAt.left / size,
        top: seenAt.top / size,
        right: seenAt.right / size,
        bottom: seenAt.bottom / size,
      },
      // Without the strip kept for a scrollbar, which would cover the box.
      w = box.getBoundingClientRect().width / size,
      h = innerHeight / size,
      pad = 6,
      edge = 12;
    const a = r && {
      left: Math.max(2, r.left - pad),
      top: Math.max(2, r.top - pad),
      right: Math.min(w - 2, r.right + pad),
      bottom: Math.min(h - 2, r.bottom + pad),
    };
    const seen = a && a.right > a.left && a.bottom > a.top;
    const key = JSON.stringify([a, w, h, now]);
    if (key === drawn) return;
    drawn = key;
    const wide = card.offsetWidth,
      high = card.offsetHeight;
    const within = (x, most) => Math.max(edge, Math.min(x, most - edge));
    // Nothing to light: the page is all dark and the card sits in the middle.
    const lit = seen ? a : { left: w / 2, right: w / 2, top: h / 2, bottom: h / 2 };
    light.style.cssText = `left:${lit.left}px;top:${lit.top}px;width:${lit.right - lit.left}px;height:${lit.bottom - lit.top}px`;
    light.classList.toggle("none", !seen);
    light.disabled = !seen;
    // Pressing the lit part is how the core goes on. If it is ever gone, a button
    // takes over, so nobody gets stuck.
    const { core, read } = list[now];
    next.hidden = !!core && !read && seen;
    const x = within(lit.left, w - wide),
      y = within(lit.top, h - high);
    const [left, top] = !seen
      ? [(w - wide) / 2, (h - high) / 2]
      : lit.bottom + edge + high <= h - edge
        ? [x, lit.bottom + edge]
        : lit.top - edge - high >= edge
          ? [x, lit.top - edge - high]
          : lit.right + edge + wide <= w - edge
            ? [lit.right + edge, y]
            : lit.left - edge - wide >= edge
              ? [lit.left - edge - wide, y]
              : [x, h - high - edge];
    card.style.left = left + "px";
    card.style.top = top + "px";
    // A small pointer on the side that faces the lit part, aimed at its middle.
    const side = !seen
      ? ""
      : top >= lit.bottom
        ? "top"
        : top + high <= lit.top
          ? "bottom"
          : left >= lit.right
            ? "left"
            : left + wide <= lit.left
              ? "right"
              : "";
    const upright = side === "top" || side === "bottom";
    const aim = upright
      ? (lit.left + lit.right) / 2 - left
      : (lit.top + lit.bottom) / 2 - top;
    const along = Math.max(20, Math.min(aim, (upright ? wide : high) - 20));
    const point = $("#tourPoint");
    point.hidden = !side;
    point.style.cssText = side
      ? `${side}:-6px;${upright ? "left" : "top"}:${along - 7}px`
      : "";
  }
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  // The dark and the box fade away, and presses do nothing until they are back.
  function clear() {
    busy = true;
    box.setAttribute("aria-busy", true);
    box.classList.add("out");
    return wait(pace().out);
  }
  // A moment to take in the page. A press cuts it short, so it never feels stuck.
  function look() {
    return new Promise((done) => {
      box.addEventListener("pointerdown", done, { once: true });
      wait(pace().look).then(done);
    });
  }
  // Until the part has stopped moving, after a scroll or a window opening.
  function settled() {
    const until = Date.now() + 1200;
    let was,
      still = 0;
    return new Promise((done) => {
      const check = () => {
        const is = JSON.stringify(target()?.getBoundingClientRect());
        still = is === was ? still + 1 : 0;
        was = is;
        if (still > 4 || Date.now() > until) done();
        else requestAnimationFrame(check);
      };
      check();
    });
  }
  // Whether the part is in plain sight, with room for the box above or below it.
  function inSight(el) {
    const { top, bottom } = el.getBoundingClientRect(),
      room = (card.offsetHeight + 30) * scale(),
      bar = document.querySelector("#finderBar");
    if (el.closest("dialog")) return false;
    if (top < 8 || bottom > innerHeight - 70) return false;
    if (top < room && innerHeight - bottom < room) return false;
    if (bar && !bar.contains(el) && el.closest("aside"))
      if (top < bar.getBoundingClientRect().bottom) return false;
    for (let up = el.parentElement; up !== document.body; up = up.parentElement) {
      if (getComputedStyle(up).overflowY === "visible") continue;
      const edges = up.getBoundingClientRect();
      if (top < edges.top || bottom > edges.bottom) return false;
    }
    return true;
  }
  // A window that opens would cover the tour, so the tour opens again on top before
  // the screen is drawn.
  new MutationObserver((all) => {
    if (box.open && all.some(({ target: x }) => x !== box && x.open)) {
      box.close();
      box.showModal();
    }
  }).observe(document.body, { subtree: true, attributeFilter: ["open"] });
  function follow() {
    place();
    frame = requestAnimationFrame(follow);
  }
  async function go(by) {
    if (busy) return;
    const mine = run;
    await clear();
    // A part that isn't on this screen is passed over.
    do {
      if (run !== mine) return;
      now += by;
      if (!list[now]) break;
      await show(list[now].needs || {}, list[now].view);
      by ||= 1;
    } while (run === mine && !list[now].choice && !target());
    // Closed while the page was getting ready.
    if (run !== mine) return;
    if (!list[now]) return finish();
    const { say, such = [], note, core, choice, read, end: over } = list[now],
      // Counted by what the student sees, so no number shows twice.
      part = list.filter((x) => !x.choice && !x.end && !x.core === !core),
      last = now === list.length - 1;
    if (!core) localStorage.setItem("tour", "seen");
    if (!box.open) box.showModal();
    $("#tourSay").textContent = say;
    $("#tourSuch").replaceChildren(
      ...such.map((x) => {
        const li = document.createElement("li");
        li.textContent = `“${x}”`;
        return li;
      }),
    );
    $("#tourNote").hidden = !note;
    $("#tourNote span").textContent = note || "";
    light.setAttribute("aria-label", say);
    light.classList.toggle("press", !!core && !read);
    $("#tourChoice").hidden = !choice;
    $("#tourNav").hidden = !!choice;
    $("#tourCount").textContent = over
      ? ""
      : `${part.indexOf(list[now]) + 1} of ${part.length}`;
    quit.hidden = held() || last;
    quit.textContent = core ? "Close" : "Skip";
    next.textContent = read || (core ? "Continue" : last ? "Done" : "Next");
    // The page scrolls only when it has to, and while it is in plain view.
    await settled();
    const el = target();
    if (el && !inSight(el)) {
      // On a short screen the part goes to the top, so the card fits under it.
      el.scrollIntoView({
        block:
          (innerHeight / scale() - el.offsetHeight) / 2 <
          card.offsetHeight + 30
            ? "start"
            : "center",
        inline: "nearest",
        behavior: calm.matches ? "instant" : "smooth",
      });
      await settled();
    }
    if (run === mine) await look();
    if (run !== mine) return;
    drawn = "";
    place();
    box.classList.remove("out");
    await wait(pace().dark);
    if (run !== mine) return;
    busy = false;
    box.removeAttribute("aria-busy");
    (choice ? card : core && !read ? light : next).focus({
      preventScroll: true,
    });
    shownAt = Date.now();
  }
  async function finish() {
    // It can be closed before its first step is there, except the first time.
    if (ending || (now < 0 && (first || !box.open))) return;
    now = -1;
    run++;
    ending = true;
    cancelAnimationFrame(frame);
    if (box.open) await clear();
    if (box.open) box.close();
    end();
    busy = ending = false;
    // Closing steps back in the browser's history, which must not move the page.
    setTimeout(() => (history.scrollRestoration = "auto"), 500);
    const back = opener?.isConnected && opener !== document.body ? opener : null;
    (back || document.querySelector("#search"))?.focus({ preventScroll: true });
  }
  box.onclick = (e) => {
    const does = e.target.closest("[data-tour]")?.dataset.tour;
    // A second press of a double-click must not do the next step unread.
    if (!does || busy || Date.now() - shownAt < 250) return;
    // Closing the core of a replay ends it. Skipping the rest goes to the last step.
    if (does === "done" && !list[now].core) go(list.length - 1 - now);
    else if (does === "done") finish();
    else go(1);
  };
  box.onkeydown = (e) => {
    const { core, choice } = list[now] || {};
    if (e.key === "ArrowRight" && !core && !choice && now < list.length - 1)
      go(1);
    else if (e.key === "Escape" && held()) e.preventDefault();
  };
  box.addEventListener("cancel", (e) => {
    e.preventDefault();
    if (!held()) finish();
  });
  // The browser's Back button, or Esc pressed again. In the core it goes one step
  // back instead.
  box.addEventListener("close", () => {
    if (box.open || ending) return;
    if (held() || now < 0) {
      if (busy) box.showModal();
      else if (now >= 0) go(now ? -1 : 0);
    } else finish();
  });
  function start(once) {
    if (now >= 0 || busy || document.querySelector("dialog[open]")) return;
    first = once === true;
    const was = localStorage.getItem("tour");
    localStorage.setItem("tour", first && was === "due" ? "started" : "seen");
    history.scrollRestoration = "manual";
    opener = document.activeElement;
    const example = begin();
    list = steps(example || {}).filter(
      (x) => example || !(x.core || x.choice || x.example),
    );
    box.classList.add("out");
    quit.hidden = true;
    box.showModal();
    go(1).then(() => now >= 0 && follow());
  }
  // A reload in the core starts it again once, and after that leaves it alone. A
  // semester with no courses yet keeps it for later.
  function resume() {
    if (["due", "started"].includes(localStorage.getItem("tour")) && ready())
      start(true);
  }
  return {
    start,
    resume,
    // Once, straight after the first-time questions.
    first() {
      if (!localStorage.getItem("tour")) localStorage.setItem("tour", "due");
      resume();
    },
  };
}
