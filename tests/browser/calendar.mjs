// Changing a class on the calendar and hiding a course, with a mouse, a finger and the
// keyboard. Uses the published course list and saves nothing real.
//   node tests/browser/calendar.mjs
import { chromium } from "./agreed.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { clash } from "../../web/core.mjs";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const home = "https://someone.github.io/crossing/";
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const { courses } = JSON.parse(
  readFileSync("web/semesters/2026-2027-2/courses.json", "utf8"),
);
const get = (code) => courses.find((c) => c.code === code);
// Meets twice a week, with more than one other time that differs on both days.
const twice = get("BIO2005F"),
  // Some weeks odd, some even.
  weeks = get("BIO1109GH"),
  // The most classes at one time in the list.
  crowded = get("SIS1002G");
// A course that clashes with some of the other times of the first, and not with it now.
const other = courses.find(
  (c) =>
    ![twice, weeks, crowded].includes(c) &&
    c.sections.length === 1 &&
    c.sections[0].term === "春夏" &&
    c.sections[0].meetings.length === 1 &&
    !clash(c.sections[0], twice.sections[0]) &&
    twice.sections.filter((s) => clash(c.sections[0], s)).length === 1,
);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
async function open(picked, viewport, extra = {}) {
  const context = await browser.newContext({ viewport, ...extra });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const name = route.request().url().slice(home.length).split("?")[0];
    const file = "web/" + (name || "index.html");
    if (name === "nus.json") return route.fulfill({ json: { courses: [] } });
    if (name.endsWith("local.json") || !existsSync(file))
      return route.fulfill({ status: 404 });
    return route.fulfill({
      body: readFileSync(file),
      contentType: types[file.split(".").pop()] || "application/json",
    });
  });
  await page.addInitScript((plan) => {
    if (localStorage.setup) return;
    localStorage.setup = "finished";
    localStorage.tour = "seen";
    localStorage.toldPlanOnly = "1";
    localStorage["crossing-2026-2027春夏-local"] = JSON.stringify({
      picked: plan,
      notes: {},
      maps: {},
      times: {},
    });
  }, picked);
  await page.goto(home);
  await page.locator(".finderRow").first().waitFor();
  if (viewport.width < 768) await page.locator('#views [data-view="week"]').click();
  await page.locator("#grid .block").first().waitFor();
  await page.locator("#grid").scrollIntoViewIfNeeded();
  return page;
}
const now = (page, c) =>
  page.locator(`#grid [data-code="${c.code}"]:not([data-option])`);
const options = (page) => page.locator("#grid [data-option]");
const lit = (page) =>
  page.locator("#grid .lit").evaluateAll((x) => x.map((b) => b.dataset.option));
const kept = (page) =>
  page.evaluate(() =>
    JSON.parse(localStorage["crossing-2026-2027春夏-local"]),
  );
const place = (page) =>
  page.evaluate(() => [
    scrollY,
    document.querySelector("#grid").getBoundingClientRect().top,
    document.querySelector("#grid").offsetHeight,
  ]);
const settle = (page) => page.waitForTimeout(350);
// Every option can be hit, and none lies on another.
const apart = (page) =>
  page.evaluate(() => {
    const boxes = [...document.querySelectorAll("#grid .block")].map((x) => ({
      l: x.offsetLeft,
      t: x.offsetTop,
      r: x.offsetLeft + x.offsetWidth,
      b: x.offsetTop + x.offsetHeight,
    }));
    return {
      narrow: Math.min(...boxes.map((x) => x.r - x.l)),
      over: boxes.flatMap((x, i) =>
        boxes
          .slice(i + 1)
          .filter((y) => x.l < y.r - 1 && y.l < x.r - 1 && x.t < y.b - 1 && y.t < x.b - 1),
      ).length,
    };
  });
try {
  {
    const page = await open(
      { [twice.code]: 0, [other.code]: 0 },
      { width: 1320, height: 870 },
    );
    const mine = now(page, twice);
    assert.equal(await mine.count(), 2);
    const before = await place(page);
    await mine.nth(1).click();
    await settle(page);
    // No course window, nothing jumps, and both meetings pulse.
    assert(!(await page.locator("dialog[open]").count()));
    assert.deepEqual(await place(page), before);
    assert.equal(await page.locator("#grid .switching").count(), 2);
    assert.equal(
      await mine.first().evaluate((x) => getComputedStyle(x).animationName),
      "pulse",
    );
    assert.equal(
      new Set(await options(page).evaluateAll((x) => x.map((b) => b.dataset.option))).size,
      twice.sections.length - 1,
    );
    assert.equal((await apart(page)).over, 0);
    // One option clashes with the other course, and says so.
    const bad = page.locator("#grid .option.clashing");
    assert(await bad.count());
    assert.match(await bad.first().getAttribute("title"), /Clashes with /);
    await page.mouse.move(5, 5);
    await page.screenshot({ path: "scratch/calendar-options.png" });
    // Pointing at one meeting lights both.
    const one = options(page).first(),
      n = await one.getAttribute("data-option");
    await one.hover();
    await settle(page);
    assert.deepEqual(await lit(page), [n, n]);
    const tint = (x) => getComputedStyle(x).backgroundColor;
    assert.equal(await one.evaluate(tint), await mine.first().evaluate(tint));
    assert.notEqual(
      await page.locator("#grid .option:not(.lit)").first().evaluate(tint),
      await one.evaluate(tint),
    );
    assert.deepEqual(await place(page), before);
    await page.screenshot({ path: "scratch/calendar-hover.png" });
    // Esc, the class itself, another course and an empty place all leave it.
    const leave = [
      () => page.keyboard.press("Escape"),
      () => mine.first().click({ force: true }),
      () => now(page, other).first().click(),
      () => page.locator(".weekHead h2").click(),
      () => page.locator("[data-leave]").click(),
      () => page.goBack(),
    ];
    for (const [i, act] of leave.entries()) {
      if (i) await mine.first().click();
      await options(page).first().waitFor();
      await act();
      await settle(page);
      assert.equal(await options(page).count(), 0, "leave " + i);
      assert(await page.locator("#switching").isHidden());
      assert.deepEqual(await place(page), before, "place " + i);
    }
    assert.equal((await kept(page)).picked[twice.code], 0);
    // Choosing one moves both meetings, also into a clash, and Undo puts them back.
    await mine.first().click();
    const to = +(await bad.first().getAttribute("data-option"));
    // Measured as the press lands, since the test may scroll to reach it.
    await page.evaluate(() =>
      addEventListener(
        "pointerdown",
        () =>
          (window.at = document
            .querySelector("#grid")
            .getBoundingClientRect().top),
        true,
      ),
    );
    await bad.first().click();
    await settle(page);
    assert.equal((await kept(page)).picked[twice.code], to);
    assert.equal(await mine.count(), 2);
    assert.equal(await options(page).count(), 0);
    const after = (await place(page))[1],
      at = await page.evaluate(() => window.at);
    assert(Math.abs(after - at) < 2, `the calendar moved from ${at} to ${after}`);
    await page.locator("#alerts .bad", { hasText: "clash" }).waitFor();
    await page.locator("#toast button").click();
    assert.equal((await kept(page)).picked[twice.code], 0);
    // By keyboard.
    await mine.first().focus();
    await page.keyboard.press("Enter");
    await options(page).first().waitFor();
    assert(await mine.first().evaluate((x) => x === document.activeElement));
    await options(page).first().focus();
    assert.equal((await lit(page)).length, 2);
    const key = +(await options(page).first().getAttribute("data-option"));
    await page.keyboard.press("Enter");
    assert.equal((await kept(page)).picked[twice.code], key);
    assert(await mine.first().evaluate((x) => x === document.activeElement));
    // The window with the list is still there, and so is the course's own page.
    await mine.first().click();
    await page.locator("#switching [data-change]").click();
    await page.locator("#times").waitFor();
    assert.equal(await options(page).count(), 0);
    await page.locator("#close").click();
    await page.locator("#draft .name").first().click();
    await page.locator("dialog[open] h2").first().waitFor();
    await page.locator("#close").click();
    // The eye hides a course, which stays in the schedule, also after a reload.
    const eye = page.locator(`[data-hide="${twice.code}"]`),
      bin = page.locator(`.pick:has([data-hide="${twice.code}"]) [data-toggle]`);
    assert((await eye.boundingBox()).x < (await bin.boundingBox()).x);
    const stats = await page.locator("#stats").innerText();
    await eye.click();
    assert.equal(await mine.count(), 0);
    assert.equal(await page.locator("#stats").innerText(), stats);
    assert.deepEqual((await kept(page)).hidden, [twice.code]);
    await page.screenshot({ path: "scratch/calendar-hidden.png", fullPage: true });
    await page.reload();
    await now(page, other).first().waitFor();
    assert.equal(await mine.count(), 0);
    await page.locator(`[data-hide="${other.code}"]`).click();
    await page.getByText("Press the eye on a course").waitFor();
    await page.locator(`[data-hide="${other.code}"]`).click();
    await eye.click();
    assert.equal(await mine.count(), 2);
    // Taken out while hidden and put back, it shows again.
    await eye.click();
    await bin.click();
    assert.equal(await eye.count(), 0);
    await page.locator("#search").fill(twice.code);
    await page
      .locator(".finderRow", { hasText: twice.code })
      .locator("[data-take]")
      .first()
      .click();
    assert(await mine.count());
    await page.context().close();
  }
  // Odd and even weeks, and the busiest course, on both sizes.
  for (const [size, viewport, extra] of [
    ["computer", { width: 1320, height: 870 }, {}],
    ["phone", { width: 390, height: 844 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
  ]) {
    const page = await open(
      { [weeks.code]: 0, [twice.code]: 0, [crowded.code]: 0 },
      viewport,
      extra,
    );
    for (const c of [weeks, crowded, twice]) {
      const block = now(page, c).first();
      const press = (x) => (extra.hasTouch ? x.tap() : x.click());
      await block.scrollIntoViewIfNeeded();
      const top = await place(page);
      const x = (await block.boundingBox()).x;
      await press(block);
      await settle(page);
      assert.deepEqual(await place(page), top, `${size} ${c.code} jumped`);
      const { narrow, over } = await apart(page);
      console.log(size, c.code, { narrow, over, x: x - (await block.boundingBox()).x });
      assert.equal(over, 0, `${size} ${c.code} overlaps`);
      assert(narrow >= 24, `${size} ${c.code} is ${narrow} wide`);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.screenshot({ path: `scratch/calendar-${size}-${c.code}.png` });
      if (c !== twice) await page.locator("[data-leave]").click();
      else {
        const to = +(await options(page).first().getAttribute("data-option"));
        await press(options(page).first());
        await settle(page);
        assert.equal((await kept(page)).picked[c.code], to);
      }
    }
    if (extra.hasTouch) {
      const box = await page.locator("[data-hide]").first().boundingBox();
      assert(box.width >= 44 && box.height >= 44);
      await page.locator("#draft").scrollIntoViewIfNeeded();
      await page.locator("[data-hide]").first().tap();
      await page.screenshot({ path: "scratch/calendar-phone-eye.png" });
    }
    await page.context().close();
  }
  // Less motion: the options just appear, and the class being changed still pulses.
  {
    const page = await open(
      { [twice.code]: 0 },
      { width: 1320, height: 870 },
      { reducedMotion: "reduce" },
    );
    await now(page, twice).first().click();
    assert.equal(
      await now(page, twice).first().evaluate((x) => getComputedStyle(x).animationName),
      "pulse",
    );
    assert.equal(
      await options(page).first().evaluate((x) => getComputedStyle(x).animationName),
      "none",
    );
    await page.context().close();
  }
  // Many schedules with long names stay inside the card, each with its menu below it.
  for (const width of [1440, 1100, 700, 390, 320]) {
    const page = await open({ [twice.code]: 0 }, { width, height: 850 });
    await page.evaluate(() => {
      const key = "crossing-2026-2027春夏-local",
        state = JSON.parse(localStorage[key]);
      state.names = [
        "Schedule 1",
        "Schedule 2",
        "Friday off with everything on one campus and no early mornings",
        "ALongNameWithoutAnySpacesThatStillHasToStayInsideTheCard",
        "Copy of Schedule 1",
        "Take the same classes as my friend",
        "In case the first one is full",
        "S8",
      ];
      state.plans = state.names.map(() => ({ ...state.picked }));
      state.active = 0;
      localStorage[key] = JSON.stringify(state);
    });
    await page.reload();
    await page.locator("#plan .tab").nth(7).waitFor({ state: "attached" });
    if (width < 768) await page.locator('#views [data-view="week"]').click();
    const wrong = await page.evaluate(() => {
      const card = document.querySelector("#plan").parentElement.getBoundingClientRect();
      const page = document.documentElement;
      return [
        ...[...document.querySelectorAll("#plan .tab, #plan .tab button")].filter((x) => {
          const r = x.getBoundingClientRect();
          return r.left < card.left - 1 || r.right > card.right + 1;
        }).map((x) => x.textContent + " leaves the card"),
        ...(page.scrollWidth > page.clientWidth ? ["the page scrolls sideways"] : []),
        ...[...document.querySelectorAll("#plan .tab span")].slice(0, 2)
          .filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent + " is cut"),
      ];
    });
    assert.deepEqual(wrong, [], width + "px");
    for (const n of [2, 7]) {
      const gear = page.locator(`[data-gear="${n}"]`);
      await gear.click();
      const menu = await page.locator("#planMenu").boundingBox(),
        at = await gear.boundingBox();
      assert(menu.y >= at.y + at.height && menu.y < at.y + at.height + 12);
      assert(menu.x >= 0 && menu.x + menu.width <= width);
      await page.keyboard.press("Escape");
    }
    await page.context().close();
  }
  assert.deepEqual(errors, []);
  console.log("calendar passed");
} finally {
  await browser.close();
}
