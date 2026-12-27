// Two students share schedules: one runs the app on their own computer, the other
// opens the link on the GitHub page. Nothing here reaches the internet.
import { chromium } from "./agreed.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pack } from "../../web/share.mjs";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const hosted = "https://someone.github.io/crossing/",
  own = "http://127.0.0.1:4999/";
const key = "crossing-2026-2027春夏-local";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const asked = [],
  errors = [];
async function student(viewport, options = {}) {
  const context = await browser.newContext({
    viewport,
    permissions: ["clipboard-read", "clipboard-write"],
    ...options,
  });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    asked.push(url);
    const home = [hosted, own].find((x) => url.startsWith(x));
    const name =
      home &&
      (new URL(url).pathname.slice(new URL(home).pathname.length) ||
        "index.html");
    if (name === "config.json")
      return route.fulfill({ json: { repo: "Someone/crossing" } });
    if (name === "nus.json")
      return route.fulfill({
        json: {
          year: "2026-2027",
          courses: ["CS2105", "CS3244", "EC1101E"].map((code) => ({
            code,
            title: "Example " + code,
            units: 4,
          })),
        },
      });
    if (!name || /local\.json$/.test(name) || !existsSync("web/" + name))
      return route.fulfill({ status: 404 });
    return route.fulfill({
      body: readFileSync("web/" + name),
      contentType: types[name.split(".").pop()] || "application/json",
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  return page;
}
const saved = (page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
const fits = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
try {
  // Four real classes that do not clash, and one of the same course to differ in.
  const list = JSON.parse(
    readFileSync("web/semesters/2026-2027-2/courses.json"),
  );
  const chosen = [];
  for (const c of list.courses) {
    const i = c.sections.findIndex((s) => s.meetings.length > 0);
    const free = (m) =>
      !chosen.some((x) =>
        x.c.sections[x.i].meetings.some((n) => n.day === m.day),
      );
    if (i >= 0 && c.sections.length > 1 && c.sections[i].meetings.every(free))
      chosen.push({ c, i });
    if (chosen.length === 4) break;
  }
  const plan = Object.fromEntries(chosen.map(({ c, i }) => [c.code, i]));
  const [first, second] = chosen.map((x) => x.c.code);
  const sender = {
    picked: {},
    plans: [plan, { [first]: 1 }],
    names: ["Schedule 1", "Lighter week"],
    active: 0,
    notes: { [first]: "my secret note" },
    maps: { [first]: ["CS2105"] },
    locked: [second],
    times: {},
  };
  const a = await student({ width: 1440, height: 900 });
  await a.addInitScript(
    ([key, state]) => {
      if (localStorage.getItem("setup")) return;
      localStorage.setItem("setup", "finished");
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem("targets", "CS3244");
      localStorage.setItem("completed", "EC1101E");
    },
    [key, sender],
  );
  await a.goto(own);
  await a.locator("#shareBtn").click();
  await a.locator("#shareLink:enabled").waitFor();
  assert.deepEqual(
    await a.locator("[data-part]").evaluateAll((x) => x.map((b) => b.checked)),
    [true, false, false, false],
  );
  await a.screenshot({ path: "scratch/share-send.png" });
  await a.locator("#shareLink").click();
  await a.getByText("Copied the link").waitFor();
  const link = await a.evaluate(() => navigator.clipboard.readText());
  // A friend cannot open 127.0.0.1, so the link goes to the public page.
  assert(link.startsWith(hosted + "#s=1z."), link);
  console.log("Four classes make a link of", link.length, "characters");
  // The gear's Share opens the same window, which can still copy plain text.
  await a.locator("#close").click();
  await a.locator('.tab:has([aria-pressed="true"]) .gear').click();
  await a.locator("#share").click();
  await a.locator("#shareText").click();
  await a.getByText("as text. Paste it").waitFor();
  // Everything ticked.
  for (const part of ["1", "want", "passed"])
    await a.locator(`[data-part="${part}"]`).check();
  await a.locator("#shareLink:enabled").waitFor();
  await a.locator("#shareLink").click();
  await a.getByText("Copied the link").waitFor();
  const all = await a.evaluate(() => navigator.clipboard.readText());
  assert(all.length > link.length);
  const file = a.waitForEvent("download");
  await a.locator("#shareFile").click();
  const path = "scratch/zju-schedule.txt";
  await (await file).saveAs(path);
  assert.equal(readFileSync(path, "utf8").trim(), all);

  // A friend who has never used the app sees the schedule before any question.
  const b = await student({ width: 1440, height: 900 });
  asked.length = 0;
  await b.goto(link);
  await b.getByRole("heading", { name: "A friend's schedule" }).waitFor();
  assert.equal(await b.locator(".share .inside > li").count(), 4);
  assert(await b.locator(".share .week .block").count());
  await b.screenshot({ path: "scratch/share-open.png" });
  // The browser never sends what follows the #.
  assert(!asked.some((url) => url.includes("1z.")));
  // Nothing is saved until the button is pressed.
  assert.deepEqual((await saved(b))?.plans ?? [], []);
  await b.locator("#shareAdd").click();
  await b.getByText("Added the schedule").waitFor();
  let mine = await saved(b);
  assert.deepEqual(mine.plans.at(-1), plan);
  assert.equal(mine.names.at(-1), "Shared schedule");
  assert.deepEqual(mine.maps, { [first]: ["CS2105"] });
  assert.deepEqual(mine.locked, [second]);
  assert(!JSON.stringify(mine).includes("secret"));
  assert.equal(await b.evaluate(() => location.hash), "");
  await b.reload();
  await b.locator("#draft [data-toggle]").first().waitFor();
  assert.equal(await b.locator("dialog").first().isVisible(), false);
  await b.getByText("Finish setting up").waitFor();

  // Everything, into an app that already has one of the classes and its own mapping.
  await b.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key));
    for (const code in state.maps) state.maps[code] = ["CS3244"];
    localStorage.setItem(key, JSON.stringify(state));
  }, key);
  await b.reload();
  const before = await saved(b);
  await b.evaluate((all) => (location.href = all), all);
  await b.getByText("You have this class too").first().waitFor();
  assert.equal(await b.getByText("Yours stays CS3244").count(), 2);
  // Their own modules are only offered.
  assert.equal(await b.locator('[data-part="passed"]').isChecked(), false);
  await b.locator('[data-part="want"]').check();
  await b.locator("#shareAdd").click();
  await b.getByText("Added 2 schedules").waitFor();
  mine = await saved(b);
  assert.deepEqual(mine.plans.slice(0, before.plans.length), before.plans);
  assert.equal(mine.plans.length, before.plans.length + 2);
  assert.deepEqual(mine.maps, before.maps);
  const kept = (name) => b.evaluate((name) => localStorage.getItem(name), name);
  assert.equal(await kept("targets"), "CS3244");
  assert.equal(await kept("completed"), "");
  await b.locator("#toast button").click();
  assert.deepEqual((await saved(b)).plans, before.plans);
  assert.equal(await kept("targets"), "");

  // Pasting a link or choosing the file does the same as opening it.
  await b.locator("#shareBtn").click();
  await b.locator("#sharePaste").fill("hello");
  await b.locator("#sharePaste").press("Enter");
  await b.getByText("incomplete or damaged").waitFor();
  await b.locator("#shareChosen").setInputFiles(path);
  await b.getByRole("heading", { name: "A friend's schedule", exact: true }).waitFor();
  await b.goBack();
  await b.locator("#shareNo").waitFor({ state: "hidden" });

  // A name from a link is only ever text.
  const visit = (token) =>
    b.evaluate((t) => (location.hash = "#s=" + t), token);
  await visit(
    await pack({
      s: "2026-2027-2",
      p: [["<img src=x onerror=x>", [[second, 0, "x"]]]],
    }),
  );
  await b.getByText("<img src=x onerror=x>").waitFor();
  assert.equal(await b.locator(".share img").count(), 0);
  await b.getByText("ZJU has changed this class").waitFor();
  await b.locator("#shareNo").click();

  // A link that arrives during the tour is added to the real schedules.
  const count = (await saved(b)).plans.length;
  await b.evaluate(() => document.querySelector("#tourBtn").click());
  await b.locator("#tour[open]:not([aria-busy])").waitFor();
  await visit(link.split("#s=")[1]);
  await b.locator("#shareAdd").click();
  await b.getByText("Added the schedule").waitFor();
  assert.equal(await b.locator("#tour[open]").count(), 0);
  assert.equal((await saved(b)).plans.length, count + 1);

  // Links that cannot be opened say why. Another semester opens on request.
  await visit(link.split("#s=")[1].slice(0, -12));
  await b.getByText("incomplete or damaged").waitFor();
  await b.locator("#shareNo").click();
  await visit("9z.AAAA");
  await b.getByText("newer version").waitFor();
  await b.locator("#shareNo").click();
  await visit(await pack({ s: "2019-2020-1", p: [["Old", []]] }));
  await b.getByText("which is not in the app").waitFor();
  await b.locator("#shareNo").click();
  await visit(
    await pack({ s: "2027-2028-1", p: [["Next", [["AAA1001M", 0, "x"]]]] }),
  );
  await b.locator("#shareSwitch").click();
  await b.getByText("Not in this course list").waitFor();
  assert.equal(await b.evaluate(() => document.body.dataset.semester), "2027-2028-1");
  assert(await b.locator("#shareAdd").isDisabled());

  // On a phone the header keeps one row and no window scrolls sideways.
  const phone = await student(
    { width: 390, height: 844 },
    { isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  );
  await phone.goto(all);
  await phone.getByRole("heading", { name: "A friend's schedule" }).waitFor();
  assert(await fits(phone));
  assert(
    await phone
      .locator("#shareAdd")
      .evaluate((x) => x.getBoundingClientRect().bottom <= innerHeight),
  );
  await phone.screenshot({ path: "scratch/share-open-phone.png" });
  await phone.locator("#shareAdd").click();
  await phone.getByText("Added 2 schedules").waitFor();
  await phone.screenshot({ path: "scratch/share-added-phone.png" });
  for (const width of [390, 360, 320]) {
    await phone.setViewportSize({ width, height: 844 });
    assert(await fits(phone), "header at " + width);
    // The name and two buttons fill the first row. Share ends the second.
    const middle = (x) =>
      phone.locator(x).evaluate((e) => {
        const box = e.getBoundingClientRect();
        return [Math.round(box.top + box.height / 2), Math.round(box.right)];
      });
    const [share, tutorial, profile, guide] = await Promise.all(
      ["#shareBtn", "#tourBtn", "#historyBtn", "#guideBtn"].map(middle),
    );
    assert.equal(profile[0], guide[0]);
    assert(share[0] > guide[0] && Math.abs(share[0] - tutorial[0]) < 3);
    assert(share[1] >= guide[1] - 1);
  }
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.locator("#toast").evaluate((x) => x.remove());
  await phone.locator("#shareBtn").click();
  await phone.locator("#shareLink:enabled").waitFor();
  assert(await fits(phone));
  await phone.screenshot({ path: "scratch/share-send-phone.png" });
  assert.deepEqual(errors, []);
  console.log("Sharing passed");
} finally {
  await browser.close();
}
