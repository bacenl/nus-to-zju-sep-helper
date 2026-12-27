// Does a student's work survive? Reloads, a closed browser, full or blocked storage,
// damaged data, a failed download, two tabs, a newer semester and a backup file.
//   node tests/browser/keep.mjs               the app as it runs on a computer
//   node tests/browser/keep.mjs scratch/page  the built GitHub page
// Add "saved" or "backup" at the end for just that half.
import { chromium } from "./agreed.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const folder = process.argv[2] || "web",
  half = process.argv[3];
const home =
  folder === "web"
    ? "http://127.0.0.1:4998/"
    : "https://someone.github.io/crossing/";
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const key = "crossing-2026-2027春夏-local";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
// What the site answers differently from its files, by name.
let instead = {};
async function student(options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 860 },
    ...options,
  });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (!url.startsWith(home)) return route.fulfill({ status: 404 });
    const name = new URL(url).pathname.slice(new URL(home).pathname.length) || "index.html";
    if (instead[name]) return route.fulfill(instead[name]);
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
    const file = folder + "/" + name;
    if (/local\.json$/.test(name) || !existsSync(file))
      return route.fulfill({ status: 404 });
    return route.fulfill({
      body: readFileSync(file),
      contentType: types[name.split(".").pop()] || "application/json",
    });
  });
  return context;
}
async function visit(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(home);
  return page;
}
const saved = (page, name = key) =>
  page.evaluate((name) => localStorage.getItem(name), name);
const picks = async (page) => Object.keys(JSON.parse(await saved(page)).plans[0]).length;
const ready = (page) => page.locator(".finderRow").first().waitFor();
const skip = async (page) => {
  await page.getByRole("button", { name: "Just look around" }).waitFor();
  await page.evaluate(() => {
    localStorage.setItem("setup", "finished");
    localStorage.setItem("tour", "seen");
  });
  await page.reload();
  await ready(page);
};
const add = async (page, n) => {
  for (let i = 0; i < n; i++) {
    const was = await page.locator("#draft .pick").count();
    await page
      .locator('.finderRow:not(:has([data-take][aria-pressed="true"])) [data-take]')
      .first()
      .click();
    await page.waitForFunction((n) => document.querySelectorAll("#draft .pick").length > n, was);
  }
};
const snap = (page, name) => page.screenshot({ path: `scratch/keep-${name}.png` });
const step = (text) => console.log("ok", text);
async function savedWork() {
  // The first questions keep their place.
  const context = await student();
  let page = await visit(context);
  await page.getByRole("button", { name: "Open a backup" }).waitFor();
  await snap(page, "welcome");
  await page.getByRole("button", { name: "Get started" }).click();
  await page.getByRole("button", { name: "Year 2" }).click();
  const heading = await page.locator(".setupHead h2").innerText();
  await page.reload();
  await page.locator(".setupHead h2", { hasText: heading }).waitFor();
  step("first questions");
  await page.evaluate(() => {
    localStorage.setItem("setup", "finished");
    localStorage.setItem("tour", "seen");
    localStorage.setItem("completed", "CS1010");
  });
  await page.reload();
  await ready(page);
  await page.getByText("Saved on this device.").waitFor();
  assert(await page.locator("#remind").isHidden());
  await add(page, 3);
  assert(await page.locator("#remind").isVisible());
  await page.locator("#draft .must").first().click();
  await page.locator("#draft [data-open]").first().click();
  await page.locator("summary", { hasText: "Private notes" }).click();
  await page.locator("#notes").fill("Ask about the exam");
  await page.locator("#close").click();
  const before = JSON.parse(await saved(page));
  assert.equal(Object.values(before.notes)[0], "Ask about the exam");
  await page.close();
  page = await visit(context);
  await ready(page);
  assert.equal(await page.locator("#draft .pick").count(), 3);
  assert.equal(await page.locator('#draft .must[aria-pressed="true"]').count(), 1);
  assert.deepEqual(JSON.parse(await saved(page)), before);
  await page.locator("#status").scrollIntoViewIfNeeded();
  await snap(page, "footer");
  step("a closed page");

  // Cook schedules keeps its choices.
  await page.locator("#build").click();
  await page.locator('[data-cook="day"][data-value="4"]').click();
  await page.locator('#cookIdeas [data-cook="add"]').first().click();
  const cooked = await page.locator("#cookMine .cookRow").count();
  await page.reload();
  await ready(page);
  await page.locator("#build").click();
  assert.equal(await page.locator("#cookMine .cookRow").count(), cooked);
  assert.equal(
    await page.locator('[data-cook="day"][data-value="4"]').getAttribute("aria-pressed"),
    "true",
  );
  await page.locator("#close").click();
  step("Cook schedules");

  // A course list that can't be downloaded changes nothing.
  const kept = await saved(page);
  for (const name of [
    "semesters/index.json",
    "semesters/2026-2027-2/courses.json",
  ]) {
    instead = { [name]: { status: 503 } };
    await page.reload();
    await page.getByText("Couldn't load the courses").waitFor();
    assert.equal(await saved(page), kept);
    instead = {};
    await page.getByRole("button", { name: "Try again" }).click();
    await ready(page);
    assert.equal(await page.locator("#draft .pick").count(), 3);
  }
  assert(errors.splice(0).every((x) => x.startsWith("Couldn't download")));
  // Neither does an empty one.
  const list = JSON.parse(readFileSync(folder + "/semesters/2026-2027-2/courses.json", "utf8"));
  instead = {
    "semesters/2026-2027-2/courses.json": { json: { ...list, courses: [] } },
  };
  await page.reload();
  await page.getByText("No ZJU courses for").waitFor();
  assert.equal(await picks(page), 3);
  // A newer semester does not take the page away from someone with work in this one.
  instead = {
    "semesters/index.json": { json: ["2026-2027-2", "2027-2028-1"] },
    "semesters/2027-2028-1/courses.json": {
      json: { ...list, year: "2027-2028", semester: "秋冬" },
    },
  };
  await page.evaluate(() => localStorage.removeItem("semester"));
  await page.reload();
  await ready(page);
  assert.equal(await page.locator("#draft .pick").count(), 3);
  assert.equal(await page.evaluate(() => document.body.dataset.semester), "2026-2027-2");
  instead = {};
  step("failed downloads and a newer semester");

  // Damaged data falls back to the last good copy, and the damaged text is kept.
  await page.reload();
  await ready(page);
  await page.evaluate((key) => localStorage.setItem(key, localStorage.getItem(key).slice(0, 90)), key);
  await page.evaluate(() => localStorage.setItem("shades", "{"));
  await page.reload();
  await ready(page);
  await page.locator("#toast", { hasText: "last good copy" }).waitFor();
  await snap(page, "damaged");
  assert.equal(await page.locator("#draft .pick").count(), 3);
  assert(await page.evaluate(() => Object.keys(localStorage).some((x) => x.startsWith("damaged-crossing-"))));
  await page.evaluate(() => localStorage.setItem("nusProfile", "[]"));
  await page.reload();
  await ready(page);
  await page.reload();
  await ready(page);
  assert.equal(await page.locator("#toast").count(), 0);
  step("damaged data");

  // Full storage: the page says so, keeps working, and saves once there is room.
  // The spare copies make room first, so it takes two fills.
  const fill = () => {
    const put = (n) => {
      try {
        for (;;) localStorage["junk" + Math.random()] = "x".repeat(n);
      } catch {}
    };
    [500000, 10000, 100, 1].forEach(put);
  };
  await page.evaluate(fill);
  await add(page, 1);
  assert.equal(await picks(page), 4);
  await page.locator("#draft [data-toggle]").last().click();
  await page.evaluate(fill);
  await add(page, 1);
  await page.getByText("This browser isn't saving your work").waitFor();
  assert.equal(await page.locator("#status").innerText(), "Not saved.");
  assert.equal(await page.locator("#draft .pick").count(), 4);
  await page.evaluate(() => {
    for (const x of Object.keys(localStorage)) if (x.startsWith("junk")) delete localStorage[x];
  });
  await page.locator("#draft .must").first().click();
  await page.getByText("This browser isn't saving your work").waitFor({ state: "detached" });
  await page.reload();
  await ready(page);
  assert.equal(await page.locator("#draft .pick").count(), 4);
  step("full storage");

  // Two tabs. The second hears of the first by itself, or when it wakes up.
  const other = await visit(context);
  await ready(other);
  await page.locator("#draft [data-toggle]").last().click();
  await other.waitForFunction(() => document.querySelectorAll("#draft .pick").length === 3);
  await other.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key));
    s.plans.push({});
    s.names.push("From a sleeping tab");
    localStorage.setItem(key, JSON.stringify(s));
    document.dispatchEvent(new Event("visibilitychange"));
  }, key);
  await other.locator("[data-plan]", { hasText: "From a sleeping tab" }).waitFor();
  await other.close();
  await context.close();
  step("two tabs");
}
async function backups() {
  const context = await student();
  const page = await visit(context);
  await skip(page);
  await add(page, 3);
  await page.evaluate(() => localStorage.setItem("completed", "CS1010"));
  await page.reload();
  await ready(page);
  // A backup goes to another device, and never replaces anything without asking.
  await page.evaluate(() => {
    localStorage.setItem("apiKey", "secret");
  });
  await page.locator("#historyBtn").click();
  await page.locator("#backups").scrollIntoViewIfNeeded();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#backupSave").click(),
  ]);
  assert.match(download.suggestedFilename(), /^zju-backup-\d{4}-\d\d-\d\d\.json$/);
  const file = resolve("scratch/keep-backup.json");
  await download.saveAs(file);
  assert(!readFileSync(file, "utf8").includes("secret"));
  await snap(page, "profile");
  await page.locator("#store").click();
  assert(await page.locator("#remind").isHidden());
  const phone = await student({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const small = await visit(phone);
  const choose = async (page, button, path) => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button.click()]);
    await chooser.setFiles(path);
  };
  const open = small.getByRole("button", { name: "Open a backup" });
  await snap(small, "phone-welcome");
  await choose(small, open, "package.json");
  await small.getByText("isn't a backup from this app").waitFor();
  await choose(small, open, file);
  await small.getByText("Open this backup?").waitFor();
  assert.equal(await small.getByText("This replaces what's on this device").count(), 0);
  await snap(small, "phone-open");
  await small.getByRole("button", { name: "Not now" }).click();
  await choose(small, open, file);
  await small.getByRole("button", { name: "Open backup", exact: true }).click();
  await small.locator("#toast", { hasText: "Opened your backup" }).waitFor();
  assert.deepEqual(JSON.parse(await saved(small)), JSON.parse(await saved(page)));
  assert.equal(await saved(small, "completed"), "CS1010");
  await small.locator("#historyBtn").click();
  await small.locator("#backups").scrollIntoViewIfNeeded();
  await snap(small, "phone-profile");
  assert(await small.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await phone.close();
  // Someone with work of their own is asked first, and can go back.
  const friend = await student();
  const own = await visit(friend);
  await skip(own);
  await add(own, 1);
  const theirs = await saved(own);
  await own.locator("#historyBtn").click();
  await choose(own, own.locator("#backupOpen"), file);
  await own.getByText("This replaces what's on this device").waitFor();
  await snap(own, "replace");
  assert.equal(await saved(own), theirs);
  await own.getByRole("button", { name: "Replace mine" }).click();
  await own.locator("#toast button", { hasText: "Undo" }).waitFor();
  assert.equal(await picks(own), 3);
  await own.locator("#toast button").click();
  await own.waitForFunction(([key, was]) => localStorage.getItem(key) === was, [key, theirs]);
  await ready(own);
  assert.equal(await own.locator("#draft .pick").count(), 1);
  await friend.close();
  step("backups");

  // A browser that blocks storage altogether still opens the planner.
  const strict = await student();
  await strict.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"])
      Object.defineProperty(window, name, {
        configurable: true,
        get() {
          throw new DOMException("Blocked", "SecurityError");
        },
      });
  });
  const blocked = await visit(strict);
  // Nothing remembers that it was read, so it shows here.
  await blocked.getByRole("button", { name: "I understand" }).click();
  const look = blocked.getByRole("button", { name: "Just look around" });
  await look.waitFor();
  await blocked.evaluate(() => localStorage.setItem("tour", "seen"));
  await look.click();
  await ready(blocked);
  await add(blocked, 1);
  await blocked.getByText("This browser isn't saving your work").waitFor();
  step("blocked storage");
}
try {
  if (half !== "backup") await savedWork();
  if (half !== "saved") await backups();
  assert.deepEqual(errors, []);
  console.log("Keeping work passed on " + folder);
} finally {
  await browser.close();
}
