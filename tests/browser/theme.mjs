// Light and dark mode. Opens the main screens in both and measures how well every word,
// icon and edge can be read, as WCAG counts it. Also checks the moon button.
//   node tests/browser/theme.mjs [dark|light] [1440|390]
// Set PICTURES=1 for sharp ones to show someone, with the campus colours only.
// Pictures go to scratch/theme-<mode>-<width>-<screen>.png. A new screen goes in `walk`.
import { chromium } from "./agreed.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const pictures = !!process.env.PICTURES;
const only = process.argv.slice(2);
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const key = "crossing-2026-2027春夏-local";
const read = (name) => JSON.parse(readFileSync(name, "utf8"));
const { courses } = read("web/semesters/2026-2027-2/courses.json");
// A made-up week: classes on both main campuses, a backup, a clash and an unknown time.
const chosen = [];
const spot = (campus, days, clash) =>
  courses.find((c) => {
    const s = c.sections[0];
    if (!s?.meetings.length || !s.room?.startsWith(campus) || chosen.includes(c))
      return false;
    if (s.meetings.length > 2 || /体育|体能/.test(c.zh + c.department)) return false;
    if (c.sections.length < 2 || !s.meetings.every((m) => days.includes(m.day)))
      return false;
    const meets = (m, n) => m.day === n.day && m.start <= n.end && n.start <= m.end;
    const hits = chosen.some((x) =>
      x.sections[0].meetings.some((n) => s.meetings.some((m) => meets(m, n))),
    );
    return hits === !!clash;
  });
for (const [campus, days, clash] of [
  ["紫金港", [0, 2]],
  ["玉泉", [1, 3]],
  ["紫金港", [2, 3, 4]],
  ["玉泉", [0, 4]],
  ["玉泉", [1, 2, 3], true],
  ["紫金港", [0, 1, 2, 3, 4]],
])
  chosen.push(spot(campus, days, clash));
const picks = chosen.filter(Boolean).map((c) => c.code);
assert(picks.length > 4);
const untimed = courses.find((c) => c.sections[0] && !c.sections[0].meetings.length);
const rule = (codes) =>
  `If undertaking an Undergraduate Degree THEN ( must have completed 1 of ${codes} at a grade of at least D)`;
const nus = {
  year: "2026-2027",
  courses: [
    { code: "CS2040S", title: "Data Structures and Algorithms", units: "4" },
    { code: "CS2105", title: "Introduction to Computer Networks", units: "4", prerequisite: rule("CS2040/CS2040S") },
    { code: "CS4248", title: "Natural Language Processing", units: "4", prerequisite: rule("CS3243") },
    { code: "MA1521", title: "Calculus for Computing", units: "4" },
    { code: "GEA1000", title: "Quantitative Reasoning with Data", units: "4" },
  ],
};
const seed = {
  setup: "finished",
  tour: "seen",
  completed: "CS2040S MA1521",
  targets: "CS2105 CS4248 GEA1000",
  nusProfile: JSON.stringify({
    must: ["CS2105"],
    about: { year: "Year 3", faculty: "Computing", degrees: ["Computer Science"], campus: "yuquan" },
  }),
  [key]: JSON.stringify({
    picked: {},
    plans: [
      { ...Object.fromEntries(picks.map((x) => [x, 0])), [untimed.code]: 0 },
      { [picks[0]]: 0 },
    ],
    names: ["Schedule 1", "Schedule 2"],
    notes: {},
    maps: { [picks[0]]: ["CS2105"], [picks[1]]: ["CS4248"] },
    times: {},
    // One the student painted dark, and one they painted light.
    colours: pictures ? {} : { [picks[2]]: "#5b1a1a", [picks[3]]: "#ffe27a" },
  }),
};
const said = (value) => "data: " + JSON.stringify(value) + "\n\n";
const call = (name, args) =>
  said({
    type: "response.output_item.done",
    item: { type: "function_call", call_id: name + args.kind, name, arguments: JSON.stringify(args) },
  });
const answer =
  said({ type: "response.output_text.delta", delta: "These two fit your week." }) +
  call("show_courses", {
    title: "Fits your week",
    follow_ups: ["Show others"],
    courses: picks.slice(0, 2).map((x) => ({ class: x + "#1", reason: "Close match" })),
  }) +
  call("show_timetables", {
    options: ["Early", "Late"].map((name) => ({ name, reason: "Two free days", classes: picks.slice(0, 2).map((x) => x + "#1") })),
  }) +
  call("suggest_change", { kind: "mapping", codes: [picks[2], "GEA1000"] }) +
  said({ type: "response.completed", response: {} });

// ---- Runs in the page. Every word, icon and edge on screen that is too faint.
function faint(dark) {
  const parse = (text) => {
    const n = text.match(/[\d.]+/g).map(Number);
    // A mixed colour comes as color(srgb 0.9 0.8 1), from 0 to 1.
    const full = text.startsWith("color(") ? 255 : 1;
    return [n[0] * full, n[1] * full, n[2] * full, n[3] ?? 1];
  };
  const over = (top, under) => {
    const a = top[3] + under[3] * (1 - top[3]);
    return a
      ? [0, 1, 2]
          .map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a)
          .concat(a)
      : [0, 0, 0, 0];
  };
  const light = (c) =>
    c
      .slice(0, 3)
      .map((x) => x / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
      .reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => {
    const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  };
  // What is painted behind the words of an element, down to the first solid colour.
  const behind = (el) => {
    let seen = [0, 0, 0, 0];
    for (let at = el; at && seen[3] < 0.999; at = at.parentElement) {
      const s = getComputedStyle(at);
      // The tint on a selected course is one flat colour, written as a gradient.
      const tint = s.backgroundImage.match(/^linear-gradient\((rgba?\([^)]*\))/);
      if (tint && s.backgroundSize.startsWith("auto")) seen = over(seen, parse(tint[1]));
      seen = over(seen, parse(s.backgroundColor));
      if (at.matches("dialog")) break;
    }
    return over(seen, parse(getComputedStyle(document.documentElement).backgroundColor));
  };
  const opacity = (el) => {
    let all = 1;
    for (let at = el; at; at = at.parentElement) all *= getComputedStyle(at).opacity;
    return all;
  };
  const top = [...document.querySelectorAll("dialog[open]")].pop() || document.body;
  const shown = (el) => {
    if (!el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) return;
    if (el.closest(":disabled, option, #tourLight, .unseen")) return;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  };
  const found = {};
  const name = (el) => {
    const parts = [];
    for (let at = el; at && at !== top && parts.length < 3; at = at.parentElement)
      parts.unshift(
        at.tagName.toLowerCase() + (at.id ? "#" + at.id : "") +
          [...at.classList].slice(0, 3).map((x) => "." + x).join(""),
      );
    return parts.join(" ");
  };
  const say = (el, what, ratio, least) => {
    if (ratio >= least - 0.005) return;
    const at = what + " " + name(el);
    if (!(found[at] <= ratio)) found[at] = Math.round(ratio * 100) / 100;
  };
  let count = 0;
  const words = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    const el = words.currentNode.parentElement;
    if (!words.currentNode.data.trim() || el.closest("svg, style, script") || !shown(el)) continue;
    const s = getComputedStyle(el),
      size = parseFloat(s.fontSize),
      large = size >= 24 || (size >= 18.66 && s.fontWeight >= 700);
    const bg = behind(el),
      ink = parse(s.color);
    ink[3] *= el.closest(".option") ? 1 : opacity(el);
    count++;
    say(el, "words", contrast(over(ink, bg), bg), large ? 3 : 4.5);
  }
  // A class that could be picked instead waits at half strength until it is pointed at.
  for (const el of top.querySelectorAll("svg")) {
    if (!shown(el) || el.closest(".option")) continue;
    const bg = behind(el),
      s = getComputedStyle(el),
      ink = parse(s.color);
    ink[3] *= opacity(el);
    count++;
    say(el, "icon", contrast(over(ink, bg), bg), 3);
  }
  // Light mode's edges are as they were before dark mode, and fainter than 3 to 1.
  if (dark)
    for (const el of top.querySelectorAll(
      "input:not([type=checkbox], [type=radio], [type=file], [type=range]), select, textarea, button",
    )) {
      if (!shown(el)) continue;
      const s = getComputedStyle(el),
        field = !el.matches("button"),
        bg = behind(el.parentElement);
      if (!field && (parseFloat(s.borderTopWidth) === 0 || s.backgroundColor === "rgba(0, 0, 0, 0)")) continue;
      // The whole class or card is one button there, and its own edge is a card's.
      if (el.matches(".classRow, .association, #moreBtn, .cookMod, .pick *, .shade, .shapes *, #lists *")) continue;
      // On a phone the semester has no edge, only its arrow.
      if (parse(s.borderTopColor)[3] === 0) continue;
      count++;
      say(el, "edge", Math.max(
        contrast(over(parse(s.borderTopColor), bg), bg),
        contrast(over(parse(s.backgroundColor), bg), bg),
      ), 3);
    }
  for (const el of top.querySelectorAll("input, textarea"))
    if (el.placeholder && !el.value && shown(el)) {
      const bg = behind(el);
      count++;
      say(el, "placeholder", contrast(over(parse(getComputedStyle(el, "::placeholder").color), bg), bg), 4.5);
    }
  return { found, count };
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
async function open(width, { scheme = "light", store = seed, slow } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: width < 700 ? 844 : 900 },
    colorScheme: scheme,
    reducedMotion: "reduce",
    deviceScaleFactor: pictures ? 2 : 1,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.host !== "planner.test") return route.abort();
    const name = url.pathname.slice(1) || "index.html";
    if (name === "chatgpt/status")
      return route.fulfill({ json: { signedIn: true, plan: true } });
    if (name === "chatgpt/chat")
      return route.fulfill({ body: answer, contentType: "text/event-stream" });
    // Without the chat's address, the made-up answer above is used.
    if (name === "config.json") return route.fulfill({ json: { repo: "someone/planner" } });
    if (name === "nus.json") return route.fulfill({ json: nus });
    if (name.endsWith("local.json") || !existsSync("web/" + name))
      return route.fulfill({ status: 404 });
    if (slow && name === "app.mjs") await slow;
    return route.fulfill({
      body: readFileSync("web/" + name),
      contentType: types[name.split(".").pop()] || "application/json",
    });
  });
  await page.addInitScript((data) => {
    if (sessionStorage.seeded) return;
    sessionStorage.seeded = "1";
    for (const [k, v] of Object.entries(data)) localStorage[k] = v;
  }, store);
  await page.goto("http://planner.test/", { waitUntil: slow ? "commit" : "load" });
  return page;
}
const look = (page) =>
  page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    page: getComputedStyle(document.documentElement).backgroundColor,
    said: document.querySelector("#themeBtn")?.title,
  }));
const problems = [],
  where = new Map();
// The same thing on several screens is said once.
const seen = (what, screen) => where.set(what, [...(where.get(what) ?? []), screen]);

async function walk(mode, width) {
  const phone = width < 700;
  let total = 0;
  const audit = async (page, name) => {
    await page.waitForTimeout(120);
    const { found, count } = await page.evaluate(faint, mode === "dark");
    total += count;
    for (const [what, ratio] of Object.entries(found))
      seen(`${mode} ${width}: ${ratio} ${what}`, name);
    await page.screenshot({ path: `scratch/theme-${mode}-${width}-${name}.png` });
  };
  const page = await open(width, { scheme: mode });
  // One part that can't be opened must not hide what the others look like.
  const step = async (name, act, at = page) => {
    try {
      await act();
      await audit(at, name);
    } catch (e) {
      problems.push(`${mode} ${width} ${name}: could not open. ${e.message.split("\n")[0]}`);
    }
  };
  const close = async () => {
    for (let i = 0; i < 4 && (await page.locator("dialog[open]").count()); i++) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(80);
    }
  };
  const view = (name) => phone && page.locator(`#views [data-view="${name}"]`).click();
  const press = (selector, at = page) => at.locator(selector).filter({ visible: true }).first().click();
  await page.locator(".finderRow").first().waitFor({ state: "attached" });

  await step("courses", () => view("courses"));
  await step("filters", () => press("#moreBtn"));
  await page.keyboard.press("Escape");
  await step("search", () => page.locator("#search").fill("network"));
  await page.locator("#search").fill("");
  await step("wanted", () => page.locator("#wantSearch").fill("data"));
  await page.locator("#wantSearch").fill("");
  await view("week");
  await step("schedule", () => page.locator(".block").first().waitFor());
  await step("selected", () => page.locator(".pick").first().scrollIntoViewIfNeeded());
  await step("colour", () => press("[data-paint]"));
  await page.keyboard.press("Escape");
  await step("gear", () => press(".gear"));
  await page.keyboard.press("Escape");
  await step("switching", () => press("#grid .block"));
  await page.keyboard.press("Escape");
  await step("change", () => press("[data-change]"));
  await close();
  await step("backup", () => press("[data-backups]"));
  await close();
  await step("details", () => press(".pick .name, .pick .link"));
  for (const tab of ["mapping", "outline", "syllabus", "notes"])
    if (await page.locator(`dialog[open] [data-tab="${tab}"]`).count())
      await step("details-" + tab, () => press(`dialog[open] [data-tab="${tab}"]`));
  await close();
  await step("mapping", () => press(".pick [data-assoc]"));
  await step("graph", async () => {
    await page.locator("#query").fill("CS2105");
    await press("[data-review], [data-pick]");
  });
  await close();
  await step("wanted-mod", async () => {
    await view("courses");
    await press("#wantList [data-nus]");
  });
  await close();
  await view("week");
  await step("cook", () => press("#build"));
  await step("cook-weeks", async () => {
    await press("#cookWeeks .shapes button");
  });
  await close();
  await step("edurec", () => press("#edurecBtn"));
  await step("edurec-map", () => press("[data-map]"));
  await close();
  await step("profile", () => press("#historyBtn"));
  await step("profile-taken", () => press('[data-list="done"]'));
  await step("profile-search", () => page.locator("#moduleSearch").fill("data"));
  await page.locator("#moduleSearch").fill("").catch(() => {});
  await step("import", () => press("#importBtn"));
  await close();
  for (const part of ["questions", "buses", "calendar"])
    await step("guide-" + part, async () => {
      if (!(await page.locator("#guide[open]").count())) await press("#guideBtn");
      await press(`#guide .tabs [data-guide="${part}"]`);
    });
  await step("guide-answer", async () => {
    await press('#guide .tabs [data-guide="questions"]');
    await press("#guide summary");
  });
  await close();
  await step("share", () => press("#shareBtn"));
  await close();
  await step("privacy", () => press("#privacyBtn"));
  await close();
  await step("backups", () => press("#remind button, [data-keep]"));
  await close();
  await step("feedback", () => press("#assistFeedbackBtn"));
  await press('[data-assist="closeFeedback"]').catch(() => {});
  await step("chat", () => press("#assistChatBtn"));
  await step("chat-cards", async () => {
    await press("#assist .assistFirst button").catch(() => {});
    await page.locator("#assistQuestion").fill("Find something that fits Tuesday");
    await page.keyboard.press("Enter");
    await page.locator(".aiCard").nth(2).waitFor();
  });
  await step("chat-week", () => page.locator(".aiCard .week").first().scrollIntoViewIfNeeded());
  await page.context().close();

  // A first visit: the disclaimer, the first questions and the quick tour.
  const fresh = await open(width, { scheme: mode, store: {} });
  await fresh.evaluate(() => document.querySelector("#readFirst").showModal());
  const next = (name, act) => step(name, act, fresh);
  await next("first", () => {});
  await fresh.evaluate(() => document.querySelector("#readFirst").close());
  await next("welcome", () => fresh.getByRole("button", { name: "Get started" }).waitFor());
  await next("year", () => fresh.getByRole("button", { name: "Get started" }).click());
  await next("faculty", () => fresh.getByRole("button", { name: "Year 2" }).click());
  await next("degree", () => fresh.getByRole("button", { name: "Computing", exact: true }).click());
  await fresh.context().close();
  const tour = await open(width, { scheme: mode, store: { ...seed, tour: "due" } });
  await step("tour-start", async () => {
    await tour.locator("#tourCard").waitFor({ timeout: 15000 });
    await tour.waitForFunction(() => !document.querySelector("#tour[aria-busy]"));
    await tour.waitForTimeout(500);
  }, tour);
  await step("tour-next", async () => {
    await tour.locator("#tourLight").click();
    await tour.waitForTimeout(1200);
  }, tour);
  await tour.context().close();
  assert(total > 1000, "Hardly anything was measured");
  console.log(mode, width, total, "words, icons and edges measured");
}

try {
  // It follows the computer, then the student, also after a reload and in another tab.
  const dark = "rgb(16, 19, 23)",
    white = "rgb(243, 246, 250)";
  const page = await open(1200, { scheme: "dark" });
  assert.deepEqual(await look(page), { theme: "dark", page: dark, said: "Light mode" });
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForFunction(() => document.documentElement.dataset.theme === "light");
  assert.deepEqual(await look(page), { theme: "light", page: white, said: "Dark mode" });
  const at = await page.locator("header").boundingBox();
  await page.getByRole("button", { name: "Dark mode" }).click();
  assert.equal((await look(page)).theme, "dark");
  assert.deepEqual(await page.locator("header").boundingBox(), at);
  // Dark mode changes colours only. A colour once took the name of a row's height.
  const rows = () =>
    page.evaluate(() => getComputedStyle(document.querySelector("#grid")).gridTemplateRows);
  const now = await rows();
  await page.locator("#themeBtn").click();
  assert.equal(await rows(), now);
  await page.locator("#themeBtn").click();
  await page.reload();
  assert.equal((await look(page)).theme, "dark");
  // Between Share and the ZJU guide.
  const x = async (id) => (await page.locator(id).boundingBox()).x;
  assert((await x("#guideBtn")) < (await x("#themeBtn")));
  assert((await x("#themeBtn")) < (await x("#shareBtn")));
  // Paper stays white, with dark words.
  await page.emulateMedia({ media: "print" });
  assert.deepEqual(
    await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      return [s.colorScheme, s.getPropertyValue("--ink"), s.getPropertyValue("--card")];
    }),
    ["normal", "#192844", "white"],
  );
  await page.context().close();
  // Dark before the rest of the page has loaded, so nothing flashes white.
  let go;
  const early = await open(1200, { scheme: "dark", slow: new Promise((done) => (go = done)) });
  await early.locator("header").waitFor();
  assert.equal((await look(early)).page, dark);
  go();
  await early.context().close();

  // Both sizes at once, in the one Chrome.
  for (const mode of ["light", "dark"].filter((x) => only.includes(x) || !only.some(isNaN)))
    await Promise.all(
      [1440, 390]
        .filter((x) => only.includes(String(x)) || only.every(isNaN))
        .map((width) => walk(mode, width)),
    );
  assert.deepEqual(errors, []);
  for (const [what, screens] of where) problems.push(`${what}  (${screens.slice(0, 3).join(", ")})`);
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exitCode = 1;
  } else console.log("Both modes can be read");
} finally {
  await browser.close();
}
