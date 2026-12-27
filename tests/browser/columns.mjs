// The handle between the two columns: dragging, keys, a double-click, a reload, and what
// happens to the things beside it.
//   node tests/browser/columns.mjs [--shots]
import { chromium } from "./agreed.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
mkdirSync("scratch", { recursive: true });
const home = "https://someone.github.io/crossing/";
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const { courses } = JSON.parse(
  readFileSync("web/semesters/2026-2027-2/courses.json", "utf8"),
);
// Long names, several classes and split weeks, which need the most room.
const picked = Object.fromEntries(
  ["BIO1109GH", "SIS1002G", "BIO2005F"]
    .concat(
      courses
        .filter((c) => c.sections[1]?.meetings.length > 1)
        .sort((a, b) => b.title.length - a.title.length)
        .slice(0, 3)
        .map((c) => c.code),
    )
    .map((code) => [code, 0]),
);
const browser = await chromium.launch({
  channel: "chrome",
  ignoreDefaultArgs: ["--hide-scrollbars"],
});
const errors = [];
async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const name = route.request().url().slice(home.length).split("?")[0];
    const file = "web/" + (name || "index.html");
    if (name.endsWith("local.json") || !existsSync(file))
      return route.fulfill({ status: 404 });
    return route.fulfill({
      body: readFileSync(file),
      contentType: types[file.split(".").pop()] || "application/json",
    });
  });
  await page.addInitScript((picked) => {
    if (localStorage.setup) return;
    localStorage.setup = "finished";
    localStorage.tour = "seen";
    localStorage.toldPlanOnly = "1";
    localStorage["crossing-2026-2027春夏-local"] = JSON.stringify({
      plans: [picked, {}, {}],
      names: ["Schedule 1", "The one I really want to take", "Schedule 3"],
      active: 0,
    });
  }, picked);
  await page.goto(home);
  await page.locator(".finderRow").first().waitFor();
  return page;
}
const box = (page, where) => page.locator(where).first().boundingBox();
const near = (a, b, most = 2) =>
  assert(Math.abs(a - b) <= most, `${a} is not ${b}`);
async function drag(page, handle, to) {
  const at = await box(page, handle),
    y = page.viewportSize().height / 2;
  await page.mouse.move(at.x + at.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(to, y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}
// Nothing in a column reaches out of it, and no word of a button is cut off.
const crammed = (page, sides) =>
  page.evaluate((sides) => {
    const wrong = [];
    const html = document.documentElement;
    if (html.scrollWidth > html.clientWidth) wrong.push("the page is too wide");
    for (const side of document.querySelectorAll(sides)) {
      const edge = side.getBoundingClientRect();
      for (const el of side.querySelectorAll("*")) {
        // Drawing cards out of sight only to measure them would take minutes.
        if (
          !el.checkVisibility({
            contentVisibilityAuto: true,
            opacityProperty: true,
          })
        )
          continue;
        const r = el.getBoundingClientRect();
        if (!r.width || el.closest("svg, .unseen, .week, #planOnly")) continue;
        if (r.left < edge.left - 1 || r.right > edge.right + 1)
          wrong.push(
            `${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 30)}" leaves its column`,
          );
      }
      for (const el of side.querySelectorAll(".scroll"))
        if (el.scrollWidth > el.clientWidth + 1)
          wrong.push("the week scrolls sideways");
    }
    return wrong.slice(0, 5);
  }, sides);
try {
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
  ]) {
    const page = await open(width, height);
    const normal = await box(page, "aside");
    // How much smaller everything is drawn on a computer.
    const size = await page.evaluate(
      () => +getComputedStyle(document.documentElement).getPropertyValue("--scale"),
    );
    const handle = "main > .divider";
    for (const [to, name] of [
      [0, "left"],
      [width, "right"],
      [width / 2, "middle"],
    ]) {
      await drag(page, handle, to);
      assert.deepEqual(
        await crammed(page, "aside, main > section"),
        [],
        `${width} ${name}`,
      );
      if (process.argv.includes("--shots"))
        await page.screenshot({ path: `scratch/columns-${width}-${name}.png` });
      const [a, b] = [
        await box(page, "aside"),
        await box(page, "main > section"),
      ];
      assert(
        a.width >= 400 * size - 1 && b.width >= 582 * size - 1,
        `${width} ${name}: ${a.width} ${b.width}`,
      );
    }
    // Remembered after a reload, and back to normal with a double-click.
    await drag(page, handle, width * 0.45);
    const chosen = await box(page, "aside");
    await page.reload();
    await page.locator(".finderRow").first().waitFor();
    near((await box(page, "aside")).width, chosen.width);
    // The card and the course in view stay where they are.
    await page.locator("#results").evaluate((x) => x.scrollTo(0, 1500));
    await page
      .locator("#draft .pick")
      .nth(2)
      .evaluate((x) => x.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(400);
    const places = () =>
      page.evaluate(() => {
        const top = document
          .querySelector("#results")
          .getBoundingClientRect().top;
        const seen = (all, from) =>
          [...document.querySelectorAll(all)]
            .map((el) => [el, el.getBoundingClientRect().top - from])
            .filter(([, y]) => y >= 0 && y < innerHeight);
        window.held ||= [
          seen("#results [data-row]", top)[0][0],
          seen(".pick", 0)[0][0],
        ];
        return [
          held[0].getBoundingClientRect().top - top,
          held[1].getBoundingClientRect().top,
        ];
      });
    const before = await places();
    const at = await box(page, handle);
    await page.mouse.move(at.x + 9, height / 2);
    await page.mouse.down();
    for (const to of [width * 0.4, width * 0.35, width * 0.5]) {
      await page.mouse.move(to, height / 2, { steps: 4 });
      await page.waitForTimeout(80);
      const now = await places();
      near(now[0], before[0]);
      near(now[1], before[1]);
    }
    await page.mouse.up();
    // Keys, and what a screen reader hears.
    const was = await box(page, "aside");
    assert.equal(
      await page.evaluate(() => document.activeElement.className),
      "divider",
    );
    await page.keyboard.press("ArrowLeft");
    near((await box(page, "aside")).width, was.width - 24 * size);
    const said = +(await page.locator(handle).getAttribute("aria-valuenow"));
    await page.keyboard.press("ArrowRight");
    assert(+(await page.locator(handle).getAttribute("aria-valuenow")) >= said);
    await page.keyboard.press("Home");
    near((await box(page, "aside")).width, 400 * size);
    const middle = await box(page, handle);
    await page.mouse.dblclick(middle.x + 9, height / 2);
    near((await box(page, "aside")).width, normal.width);
    assert.equal(await page.evaluate(() => localStorage.columns), undefined);

    // Cook schedules has one of its own.
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator("#build").click();
    await page.locator(".cookSides").waitFor();
    for (const [to, name] of [
      [0, "left"],
      [width, "right"],
    ]) {
      await drag(page, ".cookSides > .divider", to);
      assert.deepEqual(
        await crammed(page, ".cookLeft, .cookRight"),
        [],
        `${width} cook ${name}`,
      );
      if (process.argv.includes("--shots"))
        await page.screenshot({
          path: `scratch/columns-${width}-cook-${name}.png`,
        });
    }
    const cook = await box(page, ".cookLeft");
    await page.keyboard.press("Escape");
    await page.locator("#build").click();
    near((await box(page, ".cookLeft")).width, cook.width);
    near((await box(page, "aside")).width, normal.width);
    await page.close();
  }
  // Stacked columns have no handle, also after one was moved on a wide screen.
  const page = await open(1366, 768);
  await drag(page, "main > .divider", 900);
  for (const width of [1000, 768, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(100);
    assert(!(await page.locator("main > .divider").isVisible()), width + "px");
    assert.deepEqual(
      await crammed(page, "aside, main > section"),
      [],
      width + "px",
    );
  }
  // Nor is there one without room to move it.
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(100);
  assert(!(await page.locator("main > .divider").isVisible()));
  assert.deepEqual(errors, []);
  console.log("columns passed");
} finally {
  await browser.close();
}
