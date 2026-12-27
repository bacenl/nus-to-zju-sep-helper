// The two windows for sharing: choosing what goes into a link, and looking at what a
// friend sent before adding it. web/share.mjs does the work without the page. app.mjs
// passes in its state and helpers.
import { week } from "./week.mjs";
import { icon } from "./icons.mjs";
import { semester } from "./semesters.mjs";
import {
  addShare,
  BadShare,
  findShare,
  firstTerm,
  longLink,
  makeShare,
  pack,
  resolveShare,
  shareSite,
  unpack,
} from "./share.mjs";

const count = (n, one) => `${n} ${n === 1 ? one : one + "s"}`;

export function sharing(app) {
  const { $, show, esc, windows, toast } = app;
  const term = (t) => `<span lang="zh">${t}</span>`;
  const row = (id, on, title, size, inside) =>
    `<li><label><input type="checkbox" data-part="${id}" ${on ? "checked" : ""}><b>${title}</b><small>${size}</small></label>${inside}</li>`;
  const codeList = (codes) =>
    `<p class="codes">${codes.map((code) => `<span title="${esc(app.modTitle(code))}">${esc(code)}</span>`).join("")}</p>`;
  const ticked = () =>
    new Set(
      [...windows.top().querySelectorAll("[data-part]:checked")].map(
        (x) => x.dataset.part,
      ),
    );

  // Sending
  let link = "";
  function send() {
    const { state, done, goals } = app.now();
    const plans = state.plans.map((picks, i) => ({
      i,
      name: app.planName(i),
      picks,
      size: Object.keys(picks).length,
    }));
    // The open schedule first. One with nothing in it has nothing to share.
    const full = plans
      .filter((p) => p.size)
      .sort((a, b) => (b.i === state.active) - (a.i === state.active));
    const lines = (p) =>
      `<ul class="inside">${app
        .picksOf(p.picks)
        .map(
          ({ c, s }) =>
            `<li>${state.locked.includes(c.code) ? `<span class="starred" title="Must have">${icon("starred")}</span>` : ""}<span>${esc(c.title)}<small>${esc(app.when(s))}${state.maps[c.code]?.[0] ? " · Mapping: " + esc(state.maps[c.code][0]) : ""}</small></span></li>`,
        )
        .join("")}</ul>`;
    const parts = [
      ...full.map((p) =>
        row(
          p.i,
          p.i === state.active,
          esc(p.name),
          count(p.size, "course"),
          lines(p),
        ),
      ),
      goals.length &&
        row(
          "want",
          false,
          "Want to map",
          count(goals.length, "mod"),
          codeList(goals),
        ),
      done.length &&
        row(
          "passed",
          false,
          "Mods done before exchange",
          count(done.length, "mod"),
          codeList(done),
        ),
    ].filter(Boolean);
    show(`<div class="share"><h2>Share</h2>
${parts.length ? `<ul class="parts">${parts.join("")}</ul><p class="private">${icon("lock")}Your notes, degree and sign-ins are never included.</p>` : "<p>Add a course first, then share your schedule here.</p>"}
<p id="shareNote" role="status"></p>
<div class="decision"><button id="shareLink" class="primary" disabled>${icon("copy")}Copy link</button><button id="shareFile" disabled>${icon("file")}Save as file</button>${Object.keys(state.picked).length ? `<button id="shareText">Copy as text</button>` : ""}</div>
<form id="shareOpen"><h3>Open a friend's schedule</h3><input id="sharePaste" aria-label="Paste a link" placeholder="Paste a link" autocomplete="off"><button>Open</button><button type="button" id="sharePick">${icon("file")}Choose file</button><input id="shareChosen" type="file" accept=".txt,text/plain" hidden><p id="shareProblem" role="alert"></p></form></div>`);
    const phone = navigator.share && matchMedia("(pointer: coarse)").matches;
    if (phone) $("#shareLink").innerHTML = icon("share") + "Send link";
    let turn = 0;
    // Made as soon as the choice changes. Some browsers only allow copying right
    // after a press, so the link has to be ready by then.
    async function prepare() {
      const mine = ++turn,
        on = ticked(),
        buttons = [$("#shareLink"), $("#shareFile")];
      buttons.forEach((b) => (b.disabled = true));
      $("#shareNote").textContent = "";
      if (!on.size) return;
      const packed = await pack(
        makeShare({
          semester: app.semester,
          plans: full.filter((p) => on.has(String(p.i))),
          state,
          byCode: app.byCode,
          want: on.has("want") ? goals : [],
          passed: on.has("passed") ? done : [],
        }),
      );
      // Another tick came in, or the window shows something else by now.
      if (mine !== turn || !buttons[0].isConnected) return;
      link = `${shareSite(location, app.repo)}#s=${packed}`;
      const long = link.length > longLink;
      buttons[0].classList.toggle("primary", !long);
      buttons[1].classList.toggle("primary", long);
      if (long)
        $("#shareNote").textContent =
          "This link is long, and some chats may cut it. A file is safer.";
      buttons.forEach((b) => (b.disabled = false));
    }
    windows.top()
      .querySelectorAll("[data-part]")
      .forEach((x) => (x.onchange = prepare));
    prepare();
    $("#shareLink").onclick = async () => {
      if (phone) return navigator.share({ url: link }).catch(() => {});
      try {
        await navigator.clipboard.writeText(link);
        toast("Copied the link. Paste it into a chat.");
      } catch {
        $("#shareNote").innerHTML =
          '<input id="shareRaw" readonly aria-label="Link to copy">';
        $("#shareRaw").value = link;
        $("#shareRaw").select();
      }
    };
    $("#shareFile").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([link + "\n"], { type: "text/plain" }),
      );
      a.download = "zju-schedule.txt";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    };
    if ($("#shareText")) $("#shareText").onclick = app.copyText;
    const read = async (text) => {
      const problem = await receive(findShare(text) ?? "");
      if (problem && $("#shareProblem"))
        $("#shareProblem").textContent = problem;
    };
    $("#shareOpen").onsubmit = (e) => {
      e.preventDefault();
      read($("#sharePaste").value);
    };
    $("#sharePick").onclick = () => $("#shareChosen").click();
    $("#shareChosen").onchange = async (e) => {
      const [file] = e.target.files;
      // The same file can be chosen again after a problem.
      if (file) await read(file.size < 100_000 ? await file.text() : "");
      e.target.value = "";
    };
  }

  // Receiving
  const label = (p) =>
    [
      p.mine === "same" &&
        `<span class="badge good">${icon("check")} You have this class too</span>`,
      p.mine === "other" &&
        '<span class="badge warn">You have another class of this</span>',
      p.mapping && `<span class="badge">Mapping: ${esc(p.mapping)}</span>`,
      p.kept && `<span class="badge">Yours stays ${esc(p.kept)}</span>`,
    ]
      .filter(Boolean)
      .join("");
  // What a link holds, for the chat. Changes nothing.
  async function look(text) {
    let content;
    try {
      content = await unpack(text);
    } catch (e) {
      if (!(e instanceof BadShare)) throw e;
      return { problem: e.message };
    }
    if (content.s !== app.semester)
      return {
        problem: `This link is for ${semester(content.s).name}. Change Exchange semester in My profile first, then paste it again.`,
      };
    const { plans } = resolveShare(content, {
      state: app.now().state,
      byCode: app.byCode,
      nusCodes: app.nusCodes,
    });
    return {
      plans: plans.map(({ picks, out }) => {
        const own = picks.filter((x) => x.time);
        return {
          picks: Object.fromEntries(
            picks.filter((x) => !x.time).map((x) => [x.course.code, x.index]),
          ),
          out: [
            ...out.map(({ title, why }) => ({ title, why })),
            ...own.map(({ title }) => ({
              title,
              why: "your friend typed its time in, so open the link to add it",
            })),
          ],
        };
      }),
    };
  }
  // Shows what a link holds. Returns the problem in words when it cannot.
  async function receive(text) {
    let content;
    try {
      content = await unpack(text);
    } catch (e) {
      if (!(e instanceof BadShare)) throw e;
      return e.message;
    }
    const to = semester(content.s);
    if (content.s !== app.semester) {
      if (!app.semesters.includes(content.s))
        return `This is for ${to.name}, which is not in the app.`;
      show(
        `<div class="share friend"><h2>A friend's schedule for ${term(to.name)}</h2><p>You have another semester open. Yours stays saved.</p><div class="decision"><button id="shareSwitch" class="primary">Open ${term(to.name)}</button><button id="shareNo">Not now</button></div></div>`,
      );
      wipeOnClose();
      $("#shareNo").onclick = () => $("#close").click();
      $("#shareSwitch").onclick = () => {
        localStorage.setItem("semester", content.s);
        history.replaceState(history.state, "", "#s=" + text);
        location.reload();
      };
      return "";
    }
    const { state, done, goals } = app.now();
    const found = resolveShare(content, {
      state,
      byCode: app.byCode,
      nusCodes: app.nusCodes,
      want: goals,
      passed: done,
    });
    const plans = found.plans.filter((p) => p.picks.length || p.out.length);
    if (!plans.length && !found.want.length && !found.passed.length)
      return content.p.length || content.w.length || content.d.length
        ? "You already have everything in this link."
        : "There is nothing in this link.";
    const views = plans.map((p, i) => {
      const picks = p.picks.map(
        (x) =>
          `<li>${x.star ? `<span class="starred" title="Must have">${icon("starred")}</span>` : ""}<span>${esc(x.title)}${x.zh && x.zh !== x.title ? ` <span lang="zh">${esc(x.zh)}</span>` : ""}<small>${esc(app.when(x.section))} · ${term(esc(x.section.term))}</small>${label(x)}</span></li>`,
      );
      const out = p.out.map(
        (x) =>
          `<li class="out"><span>${esc(x.title)}<span class="badge bad">${icon("bad")} Left out</span><small>${esc(x.why)}</small></span></li>`,
      );
      return `<li><label><input type="checkbox" data-part="${i}" ${p.picks.length ? "checked" : "disabled"}><b>${esc(p.name)}</b><small>${count(p.picks.length, "course")}</small></label>${p.picks.length ? `<div class="tabs" role="group" aria-label="Half of the semester">${[...app.letters].map((t) => `<button data-half="${i} ${t}">${term(t)}</button>`).join("")}</div><div class="week small" data-week="${i}" inert></div>` : ""}<ul class="inside">${[...picks, ...out].join("")}</ul></li>`;
    });
    if (found.want.length)
      views.push(
        row(
          "want",
          false,
          "Want to map",
          count(found.want.length, "mod"),
          codeList(found.want),
        ),
      );
    if (found.passed.length)
      views.push(
        row(
          "passed",
          false,
          "Mods done before exchange",
          "Tick only if these are yours",
          codeList(found.passed),
        ),
      );
    show(
      `<div class="share friend"><h2>A friend's schedule</h2><p>Nothing you have will change.</p><ul class="parts">${views.join("")}</ul><div class="decision"><button id="shareAdd" class="primary"></button><button id="shareNo">Not now</button></div></div>`,
    );
    wipeOnClose();
    const colours = new Map();
    const hue = (c, campus) => {
      const key = c.code + campus;
      if (!colours.has(key)) colours.set(key, app.hue(c, campus));
      return colours.get(key);
    };
    const draw = (i, t) => {
      const drawn = week(
        plans[i].picks.map((p) => ({ c: p.course, s: p.section })),
        t,
        { hue, small: true },
      );
      const grid = $(`[data-week="${i}"]`);
      grid.innerHTML =
        drawn.html +
        (drawn.empty
          ? `<div class="blank">No classes in ${term(t)}</div>`
          : "");
      grid.classList.toggle("halves", drawn.halves);
      grid.classList.toggle("early", drawn.early);
      grid.style.setProperty("--days", drawn.columns);
      windows.top().querySelectorAll(`[data-half^="${i} "]`).forEach((b) => {
        b.setAttribute("aria-pressed", b.dataset.half === `${i} ${t}`);
      });
    };
    windows.top().querySelectorAll("[data-half]").forEach((b) => {
      const [i, t] = b.dataset.half.split(" ");
      b.onclick = () => draw(+i, t);
    });
    plans.forEach((p, i) => {
      if (p.picks.length) draw(i, firstTerm(p.picks, app.letters));
    });
    const update = () => {
      const on = ticked(),
        n = plans.filter((_, i) => on.has(String(i))).length;
      $("#shareAdd").disabled = !on.size;
      $("#shareAdd").textContent =
        n > 1
          ? `Add ${n} new schedules`
          : n || !on.size
            ? "Add as a new schedule"
            : "Add these mods";
    };
    windows.top().querySelectorAll("[data-part]").forEach((x) => (x.onchange = update));
    update();
    $("#shareNo").onclick = () => $("#close").click();
    $("#shareAdd").onclick = () => {
      const on = ticked(),
        chosen = plans.filter((_, i) => on.has(String(i)));
      windows.closeAll();
      app.add({
        chosen: chosen.length,
        put: (state) => addShare(state, chosen),
        want: on.has("want") ? found.want : [],
        passed: on.has("passed") ? found.passed : [],
      });
    };
    return "";
  }

  // The address keeps the link until the window closes, so a chat's "Open in browser"
  // still passes it on. After that a reload should not ask again. web/layers.mjs keeps
  // one more history entry while a window is open, so both are cleaned.
  let goingBack = false;
  const wipe = () => {
    if (findShare(location.hash) !== null)
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
  };
  function wipeOnClose() {
    windows.top().addEventListener(
      "close",
      () => {
        wipe();
        // With Share still open underneath, no step back follows.
        goingBack = !!history.state?.window && !windows.base.open;
      },
      { once: true },
    );
  }
  // A new link in the address also fires this, and must stay.
  addEventListener("popstate", () => {
    if (goingBack) wipe();
    goingBack = false;
  });
  // Opens the link in the address. Says whether there was one.
  async function fromAddress() {
    const text = findShare(location.hash);
    if (text === null) return false;
    const problem = await receive(text);
    if (problem) {
      show(
        `<div class="share"><h2>Can't open this link</h2><p>${esc(problem)}</p><div class="decision"><button id="shareNo" class="primary">Close</button></div></div>`,
      );
      wipeOnClose();
      $("#shareNo").onclick = () => $("#close").click();
    }
    return true;
  }
  // web/layers.mjs closes a tour that is open, which takes a moment.
  addEventListener("hashchange", () =>
    setTimeout(() => app.busy() || fromAddress(), app.busy() ? 300 : 0),
  );
  return { send, look, fromAddress };
}
