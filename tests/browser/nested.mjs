// A window opened from inside another. Closing goes back exactly one level, however it is
// closed, and what was underneath is as the student left it.
//   node tests/browser/nested.mjs [1440|390]
import { chromium } from "./agreed.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { makeBackup } from "../../web/keep.mjs";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const home = "https://someone.github.io/crossing/",
  key = "crossing-2026-2027春夏-local";
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const only = process.argv.slice(2).map(Number);
const codes = ["CS2021F", "CSE2025M", "PSY1004M", "ECON1002F"];
const nus = {
  year: "2026-2027",
  courses: [
    ["CS2102", "Database Systems"],
    ["CS2105", "Introduction to Computer Networks"],
    ["FIN2704", "Finance"],
  ].map(([code, title]) => ({ code, title, units: "4" })),
};
const work = {
  [key]: JSON.stringify({
    picked: {},
    plans: [Object.fromEntries(codes.map((c) => [c, 0]))],
    names: ["Mine"],
    active: 0,
  }),
  setup: "finished",
  tour: "seen",
  targets: "CS2102 CS2105 FIN2704",
};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
async function open(width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const name = new URL(route.request().url()).pathname.slice("/crossing/".length);
    if (name === "nus.json") return route.fulfill({ json: nus });
    const file = "web/" + (name || "index.html");
    if (name.endsWith("local.json") || !existsSync(file))
      return route.fulfill({ status: 404 });
    return route.fulfill({
      body: readFileSync(file),
      contentType: types[file.split(".").pop()] || "application/json",
    });
  });
  await page.addInitScript((work) => {
    if (!localStorage.setup) Object.assign(localStorage, work);
  }, work);
  await page.goto(home);
  await page.locator(".finderRow").first().waitFor({ state: "attached" });
  if (width < 768) await page.locator('#views [data-view="week"]').click();
  return page;
}
const ways = {
  x: (page) => page.locator("#close").click(),
  Escape: (page) => page.keyboard.press("Escape"),
  // Beside the window. On a phone it fills the screen, so there is no outside.
  outside: (page) => page.mouse.click(4, 400),
  Back: (page) => page.evaluate(() => history.back()),
};
const rest = (page) => page.waitForTimeout(250);
const windows = (page) => page.locator("dialog[open]").count();
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    if (only.length && !only.includes(width)) continue;
    const page = await open(width, height);
    const how = Object.entries(ways).filter(([name]) => name !== "outside" || width > 1000);
    const cook = async () => {
      await page.locator("#build").click();
      await page.locator("#cookMine .cookRow").first().waitFor();
    };
    const left = () =>
      page.evaluate(() => ({
        rows: [...document.querySelectorAll("#cookMine .cookRow")].map((x) => x.textContent),
        stars: [...document.querySelectorAll('#cookMine [data-cook="star"]')].map((x) => x.ariaPressed),
        days: [...document.querySelectorAll('[data-cook="day"]')].map((x) => x.ariaPressed),
        weeks: document.querySelector("#cookWeeks").textContent,
        // The window itself scrolls on a phone and its two sides on a computer.
        places: [document.querySelector("#cook").closest("dialog"), ...document.querySelectorAll(".cookLeft, .cookRight")].map((x) =>
          Math.round(x.scrollTop),
        ),
      }));
    await cook();
    await page.locator('[data-cook="day"][data-value="4"]').click();
    await page.locator('#cookIdeas [data-cook="add"], #cookIdeas').first().waitFor({ state: "attached" });
    await page.locator('#cookMine [data-cook="star"]').nth(1).click();
    const place = () =>
      page.evaluate(() => {
        for (const x of document.querySelectorAll("dialog[open], .cookLeft")) x.scrollTop = 60;
      });
    // A course's page and its mapping.
    for (const inside of ["[data-open]", "[data-assoc]"])
      for (const [name, close] of how) {
        await place();
        const was = await left();
        await page.locator("#cookMine " + inside).nth(1).evaluate((x) => (x.focus({ preventScroll: true }), x.click()));
        await page.locator("dialog .keeps").waitFor();
        // Cook schedules is still there, untouched, under the window on top.
        assert.equal(await windows(page), 2);
        assert.deepEqual(await left(), was, "under " + inside);
        await rest(page);
        await rest(page);
        await close(page);
        await page.locator("dialog .keeps").waitFor({ state: "detached" });
        await rest(page);
        assert.deepEqual(await left(), was, `${width} ${inside} ${name}`);
        assert(
          await page.evaluate((x) => document.activeElement.matches("#cookMine " + x), inside),
          "the keyboard's place after " + name,
        );
      }
    // The schedule shown big, then a course over it, closed twice without a press between.
    for (const [name, close] of how) {
      await page.locator('[data-cook="open"]').first().click();
      await page.locator("#cookBig").waitFor();
      const big = await left();
      const shown = () => page.locator("#cookBig").innerHTML();
      const was = await shown();
      // Three levels.
      await page.locator("#cookBig .block").first().click();
      await page.locator("dialog .keeps").waitFor();
      assert.equal(await windows(page), 3);
      assert.deepEqual([await left(), await shown()], [big, was], "three levels");
      await rest(page);
      await rest(page);
      await close(page);
      await page.locator("dialog .keeps").waitFor({ state: "detached" });
      await rest(page);
      assert.equal(await windows(page), 2);
      assert.deepEqual([await left(), await shown()], [big, was], "big " + name);
      await close(page);
      await page.locator('[data-cook="open"]').first().waitFor();
      await rest(page);
      assert.equal(await page.locator("#cookBig").count(), 0);
      await close(page);
      await page.locator("#cook").waitFor({ state: "detached" }).catch(() => {});
      await rest(page);
      assert.equal(await windows(page), 0, name);
      // Its choices are still there next time.
      await cook();
      assert.equal(
        await page.locator('[data-cook="day"][data-value="4"]').getAttribute("aria-pressed"),
        "true",
      );
    }
    // The guide opens over a course over Cook schedules.
    await page.locator("#cookMine [data-assoc]").first().click();
    await page.locator("dialog [data-guide-ask]").first().click();
    await page.locator("#guide[open]").waitFor();
    await rest(page);
    await page.evaluate(() => history.back());
    await page.locator("#guide").waitFor({ state: "hidden" });
    await page.locator("dialog .keeps").waitFor();
    await rest(page);
    await page.evaluate(() => history.back());
    await page.locator("#cookMine").waitFor();
    // What changes on a course's page shows in Cook schedules. Nothing chosen is lost.
    const code = await page
      .locator('#cookMine [data-cook="star"][aria-pressed="false"]')
      .first()
      .getAttribute("data-code");
    const starred = page.locator(`#cookMine [data-cook="star"][data-code="${code}"]`);
    assert.equal(await starred.getAttribute("aria-pressed"), "false");
    await page.locator(`.cookRow:has([data-cook="star"][data-code="${code}"]) [data-open]`).click();
    await page.locator("dialog .keeps [data-hold]").click();
    await page.locator("#close").click();
    await page.locator("#cookMine").waitFor();
    assert.equal(await starred.getAttribute("aria-pressed"), "true");
    const idea = page.locator("#cookIdeas");
    if (!(await idea.isVisible())) await page.locator("#cook summary").click();
    const rows = await page.locator("#cookMine .cookRow").count();
    await page.locator("#cookIdeas [data-open]").first().click();
    await page.locator("dialog .keeps [data-toggle]").click();
    await page.locator("#cookMine").waitFor();
    assert.equal(await page.locator("#cookMine .cookRow").count(), rows + 1);
    assert.equal(
      await page.locator('[data-cook="day"][data-value="4"]').getAttribute("aria-pressed"),
      "true",
    );
    await page.locator("#close").click();
    await rest(page);
    assert.equal(await windows(page), 0);
    console.log("ok", width, "Cook schedules");

    // A backup over My profile, and the import window.
    const file = {
      name: "backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(makeBackup(Object.keys(work), (x) => work[x], "2026-12-27")),
    };
    for (const [name, close] of how) {
      await page.locator("#historyBtn").click();
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        page.locator("#backupOpen").click(),
      ]);
      await chooser.setFiles(file);
      await page.getByText("Open this backup?").waitFor();
      await close(page);
      await page.locator("#store").waitFor();
      await rest(page);
      await page.locator("#importBtn").click();
      await page.locator("#bulk[open]").waitFor();
      await rest(page);
      if (name === "x") await page.locator("#closeImport").click();
      else await close(page);
      await page.locator("#bulk").waitFor({ state: "hidden" });
      assert(await page.locator("#store").isVisible(), "profile after " + name);
      await rest(page);
      await close(page);
      await rest(page);
      assert.equal(await windows(page), 0, "profile " + name);
    }
    console.log("ok", width, "My profile");

    // A friend's link over Share.
    await page.evaluate(() => {
      navigator.clipboard.writeText = async (x) => void (window.copied = x);
    });
    await page.locator("#shareBtn").click();
    await page.locator("#shareLink:enabled").click();
    await page.waitForFunction(() => window.copied);
    const link = await page.evaluate(() => window.copied);
    await page.locator("#close").click();
    // The link then holds a course this student no longer has.
    await page.locator("#draft .pick > .tools [data-toggle]").first().click();
    for (const [name, close] of how) {
      await page.locator("#shareBtn").click();
      await page.locator("#sharePaste").fill(link);
      await page.locator("#shareOpen button").first().click();
      await page.getByRole("heading", { name: "A friend's schedule", exact: true }).waitFor();
      await close(page);
      await page.locator("#sharePaste").waitFor();
      assert.equal(await page.locator("#sharePaste").inputValue(), link);
      await rest(page);
      await close(page);
      await rest(page);
      assert.equal(await windows(page), 0, "share " + name);
    }
    console.log("ok", width, "Share");

    // A course and the EduRec helper from the page close at once, and the chat stays.
    for (const [name, close] of how) {
      await page.locator("#assistChatBtn").click();
      await page.locator("#assistChat").waitFor();
      await page.evaluate(() => document.querySelector("#edurecBtn").click());
      await page.locator("#edurec").waitFor();
      await rest(page);
      await close(page);
      await page.locator("#edurec").waitFor({ state: "hidden" });
      await rest(page);
      assert(await page.locator("#assistChat").isVisible(), "chat after " + name);
      await page.locator('[data-assist="closeChat"]').click();
      await rest(page);
    }
    console.log("ok", width, "over the chat");

    // The EduRec helper, a mapping's form over it, and the NUS module over that.
    for (const [name, close] of how) {
      await page.locator("#edurecBtn").click();
      await page.locator("#edurec").waitFor();
      const under = () => page.locator("#edurec").innerHTML();
      await page.locator("#mapZju").waitFor();
      await page.locator("#mapZju").fill("database");
      await page.locator('[data-side="zju"] [data-in]').first().click();
      await page.locator('[data-side="nus"] [data-in="CS2102"]').first().click();
      const picked = await under();
      await page.locator('#edurec [data-nus="CS2102"]').first().click();
      await page.locator("#mod[open]").waitFor();
      assert.equal(await under(), picked);
      await rest(page);
      await rest(page);
      if (name === "x") await page.locator("#modClose").click();
      else await close(page);
      await page.locator("#mod").waitFor({ state: "hidden" });
      assert.equal(await under(), picked, "chosen after " + name);
      await rest(page);
      await page.locator("#mapSave").click();
      await page.locator("#edurecForm").waitFor();
      const list = await under();
      await page.locator("#edurecForm [data-nus]").click();
      await page.locator("#mod[open]").waitFor();
      assert.equal(await windows(page), 3);
      await rest(page);
      await rest(page);
      if (name === "x") await page.locator("#modClose").click();
      else await close(page);
      await page.locator("#mod").waitFor({ state: "hidden" });
      assert(await page.locator("#edurecForm").isVisible());
      assert.equal(await under(), list);
      await rest(page);
      await close(page);
      await page.locator("#edurecForm").waitFor({ state: "detached" });
      assert(await page.locator("#edurec").isVisible());
      await page.locator("#edurec [data-unmap]").last().click();
      await rest(page);
      await close(page);
      await rest(page);
      assert.equal(await windows(page), 0, "EduRec " + name);
    }
    console.log("ok", width, "EduRec helper");
    await page.context().close();
  }
  assert.deepEqual(errors, []);
  console.log("Nested windows passed");
} finally {
  await browser.close();
}
