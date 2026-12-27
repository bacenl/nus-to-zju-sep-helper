// The quick tour: once after the first-time questions, by mouse, touch and keyboard,
// on a hosted copy too, and never a change to what the student saved.
import { chromium } from "./agreed.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const hosted = "https://someone.github.io/crossing/",
  local = "http://127.0.0.1:4999/";
const nus = {
  year: "2026-2027",
  courses: [
    { code: "CS3244", title: "Machine Learning", units: 4 },
    { code: "CS2105", title: "Computer Networks", units: 4 },
    { code: "MA1521", title: "Calculus for Computing", units: 4 },
  ],
};
const browser = await chromium.launch({ channel: "chrome", headless: true });
// The first visit and the hosted copy run at the real pace. The rest ask for less
// motion, which is quicker and checks that setting too.
async function open(home, viewport, before, { debug, calm = true } = {}) {
  const context = await browser.newContext({
    viewport,
    reducedMotion: calm ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (!url.startsWith(home)) return route.fulfill({ status: 404 });
    const name = url.slice(home.length).split("?")[0] || "index.html";
    if (name === "nus.json") return route.fulfill({ json: nus });
    if (name.endsWith("local.json") || !existsSync("web/" + name))
      return route.fulfill({ status: 404 });
    // What the server does when started with CROSSING_DEBUG=1.
    if (debug && name === "index.html")
      return route.fulfill({
        body: readFileSync("web/index.html", "utf8").replace("<html", "<html data-debug"),
        contentType: "text/html",
      });
    return route.fulfill({
      body: readFileSync("web/" + name),
      contentType: types[name.split(".").pop()] || "application/json",
    });
  });
  if (before)
    await page.addInitScript((data) => {
      if (localStorage.setup) return;
      for (const [k, v] of Object.entries(data)) localStorage[k] = v;
    }, before);
  await page.goto(home);
  await page.locator(".finderRow, #setup, .steps").first().waitFor();
  return page;
}
const say = (page) => page.locator("#tourSay").innerText();
const count = (page) => page.locator("#tourCount").innerText();
const press = (page) => page.locator("#tourLight").click();
const next = (page) => page.locator("#tourNav .primary").click();
const close = (page) => page.locator("#tourNav .text").click();
// Until the next part is lit, and past the guard against a double-click.
const pause = async (page) => {
  await page.waitForFunction(() => !document.querySelector("#tour[aria-busy]"));
  await page.waitForTimeout(300);
};
// The three core things, by pressing what is lit.
async function core(page, name, act = press) {
  for (let i = 0; i < 7; i++) {
    await page.waitForFunction(
      (n) => document.querySelector("#tourCount").textContent === n + " of 7",
      i + 1,
    );
    assert((await say(page)).length < 90);
    await pause(page);
    if (name) await check(page, `${name}-core${i + 1}`);
    // Only the last one, which is for reading, has a button.
    assert.equal(await page.locator("#tourNav .primary").isVisible(), i === 6);
    await (i === 6 && act === press ? next : act)(page);
  }
  await page.locator("#tourChoice").waitFor();
}
async function extras(page, name) {
  await pause(page);
  await page.getByRole("button", { name: "Show me extras" }).click();
  for (let i = 1; i <= 4; i++) {
    await page.waitForFunction(
      (n) => document.querySelector("#tourCount").textContent === n + " of 4",
      i,
    );
    await pause(page);
    if (name) await check(page, `${name}-extra${i}`);
    assert(await page.locator("#tourNav .text").isVisible());
    await next(page);
  }
  await ending(page, name);
}
// The last step, which shows where to find the tutorial again.
async function ending(page, name) {
  await page.waitForFunction(() => /always revisit/.test(tourSay.textContent));
  await pause(page);
  if (name) await check(page, `${name}-end`);
  assert.equal(await count(page), "");
  assert(!(await page.locator("#tourNav .text").isVisible()));
  const [light, button] = await page.evaluate(() =>
    ["#tourLight", "#tourBtn"].map((s) => {
      const { left, right, top, bottom } = document.querySelector(s).getBoundingClientRect();
      return [(left + right) / 2, (top + bottom) / 2];
    }),
  );
  assert(Math.hypot(light[0] - button[0], light[1] - button[1]) < 8, `${light} ${button}`);
  await next(page);
  await page.locator("#tour").waitFor({ state: "hidden" });
}
const kept = (page) =>
  page.evaluate(() =>
    JSON.stringify([
      Object.entries(localStorage)
        .filter(([k]) => k !== "tour")
        .sort(),
      sessionStorage.looked,
    ]),
  );
// The light sits on a part the student can see, and the card covers none of it.
async function check(page, name) {
  // White on blue, and never the colour of the part it points at.
  assert.deepEqual(
    await page.evaluate(() =>
      ["#tourSay", "#tourCount"].map((s) => getComputedStyle(document.querySelector(s)).color),
    ),
    ["rgb(255, 255, 255)", "rgb(255, 255, 255)"],
  );
  const at = await page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect().toJSON();
    return { light: box("#tourLight"), card: box("#tourCard"), w: box("#tour").right, h: innerHeight };
  });
  const { light, card, w, h } = at,
    where = `${name}: ${JSON.stringify(at)}`;
  assert(light.width > 20 && light.height > 20, where);
  for (const b of [light, card])
    assert(b.left >= 0 && b.top >= 0 && b.right <= w && b.bottom <= h, where);
  assert(
    card.left >= light.right || card.right <= light.left ||
      card.top >= light.bottom || card.bottom <= light.top,
    where,
  );
  // The pointer touches the box and faces the light, without reaching it.
  const tip = await page.locator("#tourPoint").boundingBox();
  assert(tip, where);
  const gap = Math.max(
    light.left - tip.x - tip.width,
    tip.x - light.right,
    light.top - tip.y - tip.height,
    tip.y - light.bottom,
  );
  assert(gap >= 0 && gap < 12, `${gap} ${where}`);
  if (process.argv.includes("--shots"))
    await page.screenshot({ path: `scratch/tour-${name}.png` });
}
const desktop = { width: 1320, height: 870 },
  phone = { width: 390, height: 844 };
const mine = (code) => ({
  setup: "finished",
  completed: "MA1521",
  targets: "CS2105",
  "crossing-2026-2027春夏-local": JSON.stringify({
    picked: {}, notes: {}, times: {}, maps: { [code]: ["CS2105"] },
    plans: [{ [code]: 0 }, {}], names: ["Mine", "Other"], active: 0,
    locked: [code], short: [code], mappings: [], passed: {}, progress: {},
    backups: {}, outlines: {}, legacy: {}, news: [],
  }),
});
const code = JSON.parse(
  readFileSync("web/semesters/2026-2027-2/courses.json"),
).courses.find((c) => c.sections[0]?.meetings.length).code;

const checks = {
  async "first visit, by pressing the lit part"() {
    const page = await open(local, desktop, null, { calm: false });
    await page.locator('[data-leave="look"]').click();
    await page.locator("#tour[open]").waitFor();
    // Nothing closes the core the first time: no button, Esc or press outside.
    assert(!(await page.locator("#tourNav .text").isVisible()));
    for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
    await page.mouse.click(5, 5);
    await pause(page);
    assert.equal(await count(page), "1 of 7");
    await press(page);
    await pause(page);
    await press(page);
    await page.locator("#draft .pick").waitFor();
    // The browser's Back button goes one step back and stays on the page.
    await pause(page);
    await page.goBack();
    await page.waitForFunction(() => /class time/.test(tourSay.textContent));
    assert.equal(await page.locator("#draft .pick").count(), 0);
    await pause(page);
    // The tour has no Back of its own.
    assert.equal(await page.locator('[data-tour="back"]').count(), 0);
    await page.goBack();
    await core(page, "desktop");
    if (process.argv.includes("--shots"))
      await page.screenshot({ path: "scratch/tour-desktop-choice.png" });
    const [a, b] = await page
      .locator("#tourChoice button")
      .evaluateAll((all) =>
        all.map((x) => {
          const { color, backgroundColor } = getComputedStyle(x);
          return [x.offsetWidth, x.offsetHeight, color, backgroundColor] + "";
        }),
      );
    assert.equal(a, b);
    await extras(page, "desktop");
    assert.equal(await page.locator("#draft .pick").count(), 0);
    assert.equal(await page.locator("#search").inputValue(), "");
    await page.reload();
    await page.locator(".finderRow").first().waitFor();
    assert(!(await page.locator("#tour").isVisible()));
    assert.deepEqual(page.errors, []);
  },
  async "keyboard, reload, Back and another tab leave saved work alone"() {
    const page = await open(local, desktop, mine(code));
    await page.locator("#draft .pick").waitFor();
    await page.locator("#search").fill("history");
    await page.waitForTimeout(300);
    const before = await kept(page);
    const start = async () => {
      await page.locator("#tourBtn").focus();
      await page.keyboard.press("Enter");
      await page.locator("#tour[open]").waitFor();
    };
    const same = async () => {
      await page.locator("#tour").waitFor({ state: "hidden" });
      await page.locator("#draft .pick").waitFor();
      assert.equal(await kept(page), before);
      assert.equal(await page.locator("#search").inputValue(), "history");
      assert.match(await page.locator("#plan").innerText(), /Mine/);
    };
    // The core by Enter alone, with Tab kept inside.
    await start();
    await core(page, "", async (page) => {
      assert.equal(await kept(page), before);
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      assert(
        await page.evaluate(
          () =>
            document.activeElement === document.body ||
            !!document.activeElement.closest("#tour"),
        ),
      );
      await page
        .locator((await page.locator("#tourNav .primary").isVisible()) ? "#tourNav .primary" : "#tourLight")
        .focus();
      await page.keyboard.press("Enter");
    });
    await pause(page);
    await page.getByRole("button", { name: "Start using it" }).click();
    await ending(page);
    await same();
    assert.equal(await page.evaluate(() => document.activeElement.id), "tourBtn");
    // The page is where the student left it.
    await page.waitForTimeout(100);
    assert(
      await page.locator("#tourBtn").evaluate((b) => {
        const { top, bottom } = b.getBoundingClientRect();
        return top >= 0 && bottom <= innerHeight;
      }),
    );
    // Seen again by choice, it closes at any time: button, Esc or Back.
    await start();
    await pause(page);
    await press(page);
    await pause(page);
    await close(page);
    await same();
    await start();
    await pause(page);
    await page.keyboard.press("Escape");
    await same();
    // Even while a step is still fading in.
    await start();
    await pause(page);
    await press(page);
    await page.keyboard.press("Escape");
    await same();
    await start();
    await pause(page);
    await page.goBack();
    await same();
    // Reload halfway.
    await start();
    for (let i = 0; i < 3; i++) {
      await pause(page);
      await press(page);
    }
    await page.reload();
    await same();
    // Another tab saves while the tour runs.
    await start();
    const other = await page.context().newPage();
    await other.route("**/*", (r) => r.fulfill({ contentType: "text/html", body: "<p>" }));
    await other.goto(local);
    await other.evaluate(() => (localStorage.targets = "CS2105 CS3244"));
    await pause(page);
    await close(page);
    await page.locator("#tour").waitFor({ state: "hidden" });
    assert.equal(await page.locator("#wantList li").count(), 2);
    assert.deepEqual(page.errors, []);
  },
  async "Onboarding and Tutorial again, which change nothing by themselves"() {
    for (const size of [desktop, phone, { width: 320, height: 568 }]) {
      const page = await open(local, size, mine(code));
      const top = page.locator("header button");
      for (const b of await top.all()) assert(await b.isVisible());
      assert(await page.evaluate(() =>
        [...document.querySelectorAll("header > *, header button")].every((x) => {
          const r = x.getBoundingClientRect();
          return r.left >= 0 && r.right <= document.documentElement.clientWidth;
        }),
      ));
      const before = await kept(page);
      const same = async () => {
        await page.locator("#tour").waitFor({ state: "hidden" });
        await page.waitForTimeout(200);
        assert.equal(await kept(page), before);
        assert(!(await page.locator("#setup, .setupFrame").first().isVisible()));
        assert(!(await page.locator("#tour").isVisible()));
        assert.equal(await page.locator("[data-setup]").count(), 0);
        assert.equal(await page.evaluate(() => sessionStorage.getItem("setup")), null);
      };
      const again = async () => {
        await page.locator("#setupBtn").click();
        await page.locator("[data-start]").click();
      };
      // To the end without changing an answer, then left halfway.
      await again();
      while (!(await page.locator('[data-leave="all"]').isVisible()))
        await page.locator('.setupNav [data-go="1"]').click();
      await page.locator('[data-leave="all"]').click();
      await same();
      await again();
      await page.locator('.setupNav [data-go="1"]').click();
      await page.locator("#close").click();
      await same();
      await page.reload();
      await page.locator(".finderRow").first().waitFor();
      await same();
      // The tutorial, left halfway.
      await page.locator("#tourBtn").click();
      await page.locator("#tour[open]:not([aria-busy])").waitFor();
      await close(page);
      await same();
      // An answer that is changed is kept and shows again, and the rest stays.
      // "picked" repeats the open schedule, and is filled in by any save.
      const work = () =>
        page.evaluate(() => {
          const { picked, ...rest } = JSON.parse(localStorage["crossing-2026-2027春夏-local"]);
          return JSON.stringify([localStorage.completed, localStorage.targets, rest]);
        });
      const pick = async (year) => {
        await again();
        await page.locator(`[data-answer="${year}"]`).click();
        await page.locator("#close").click();
      };
      // The first save fills in what this older work lacks.
      await pick("Year 3");
      const had = await work();
      assert.match(had, /"plans":\[\{"[^"]+":0\},\{\}\].*"names":\["Mine","Other"\]/);
      await pick("Year 4");
      await again();
      assert.equal(await page.locator('[data-answer="Year 4"]').getAttribute("aria-pressed"), "true");
      await page.locator("#close").click();
      assert.equal(await work(), had);
      assert.deepEqual(page.errors, []);
      await page.context().close();
    }
  },
  async "debug replays, which leave saved work alone"() {
    const page = await open(local, phone, mine(code), { debug: true });
    await page.locator("#debug").waitFor();
    if (process.argv.includes("--shots"))
      await page.screenshot({ path: "scratch/tour-debug.png" });
    const before = await kept(page);
    const same = async () => {
      await page.waitForTimeout(150);
      assert.equal(await kept(page), before);
      assert.equal(await page.locator("#wantList li").count(), 1);
      assert.match(await page.locator("#plan").innerText(), /Mine/);
      assert(!(await page.locator("#tour").isVisible()));
    };
    // Through every question, answering as a new student would.
    for (let round = 0; round < 2; round++) {
      await page.locator('[data-replay="onboarding"]').click();
      await page.locator("[data-start]").click();
      await page.locator('[data-answer="Year 2"]').click();
      await page.locator('[data-answer="Law"]').click();
      await page.locator('[data-degree="Law"]').click();
      await page.locator('.setupNav [data-go="1"]').click();
      await page.locator("[data-answer]").last().click();
      await page.locator('[data-answer="yuquan"]').click();
      await page.locator('[data-way="search"]').click();
      await page.locator("#moduleSearch").fill("CS3244");
      await page.locator("#moduleSearch").press("Enter");
      while (!(await page.locator('[data-leave="all"]').isVisible()))
        await page.locator('.setupNav [data-go="1"]').click();
      await page.locator('[data-leave="all"]').click();
      await same();
    }
    // Closed or reloaded halfway.
    await page.locator('[data-replay="onboarding"]').click();
    await page.locator("[data-start]").click();
    await page.locator("#close").click();
    await same();
    assert.equal(await page.locator("[data-setup]").count(), 0);
    await page.locator('[data-replay="onboarding"]').click();
    await page.locator("[data-start]").click();
    await page.locator('[data-answer="Year 2"]').click();
    await page.reload();
    await page.locator(".finderRow").first().waitFor();
    assert(!(await page.locator("#setup").isVisible()));
    await same();
    for (let round = 0; round < 2; round++) {
      await page.locator('[data-replay="tutorial"]').click();
      assert(!(await page.locator("#tourNav .text").isVisible()));
      await core(page);
      await pause(page);
      await page.getByRole("button", { name: "Start using it" }).click();
      await ending(page);
      await same();
    }
    assert.deepEqual(page.errors, []);
  },
  async "hosted, on a phone"() {
    const page = await open(hosted, phone, null, { calm: false });
    await page.locator('[data-leave="look"]').click();
    await page.locator("#tour[open]").waitFor();
    await core(page, "phone");
    if (process.argv.includes("--shots"))
      await page.screenshot({ path: "scratch/tour-phone-choice.png" });
    // The chat works here too, so its step has no warning.
    await extras(page, "phone");
    assert(await page.locator("#tourNote").isHidden());
    assert.notEqual(await page.locator("body").getAttribute("data-view"), "week");
    assert.deepEqual(page.errors, []);
  },
  async "small screens"() {
    for (const [name, size] of Object.entries({
      small: { width: 320, height: 568 },
      sideways: { width: 740, height: 360 },
    })) {
      const page = await open(local, size, { setup: "finished" });
      await page.locator('[data-view="week"]').first().click();
      await page.locator("#tourBtn").click();
      await core(page, name);
      await extras(page, name);
      assert.deepEqual(page.errors, []);
    }
  },
  async "never stuck: a lost part, a reload, setup left halfway, no courses"() {
    const page = await open(local, desktop);
    await page.locator("[data-start]").click();
    await page.locator("#close").click();
    await page.waitForTimeout(200);
    assert(!(await page.locator("#tour").isVisible()));
    await page.locator("[data-setup]").click();
    while (!(await page.locator('[data-leave="all"]').isVisible()))
      await page.locator('.setupNav [data-go="1"]').click();
    await page.locator('[data-leave="all"]').click();
    await page.locator("#tour[open]").waitFor();
    await pause(page);
    // The lit part disappears, and a button takes over.
    await page.evaluate(() => (document.querySelector("#search").style.display = "none"));
    await page.getByRole("button", { name: "Continue" }).waitFor();
    await pause(page);
    await next(page);
    await page.waitForFunction(() => /class time/.test(tourSay.textContent));
    // A reload starts it once more, and a second one lets the student go.
    await page.reload();
    await page.locator("#tour[open]").waitFor();
    await pause(page);
    assert.equal(await count(page), "1 of 7");
    await page.reload();
    await page.locator(".finderRow").first().waitFor();
    assert(!(await page.locator("#tour").isVisible()));
    // With no courses there are only extras, and the first run waits.
    const bare = await open(local, desktop, {
      setup: "finished",
      tour: "due",
      semester: "2027-2028-1",
    });
    await bare.waitForTimeout(300);
    assert(!(await bare.locator("#tour").isVisible()));
    await bare.locator("#tourBtn").click();
    for (let at = 0, all = 1; at < all; ) {
      await pause(bare);
      const was = at;
      [at, all] = (await count(bare)).match(/\d+/g).map(Number);
      assert(at > was && all < 4);
      await check(bare, "bare");
      await bare.keyboard.press("Enter");
      await bare.waitForTimeout(50);
    }
    await ending(bare, "bare");
    assert.deepEqual([...page.errors, ...bare.errors], []);
  },
};
try {
  // One at a time, to go easy on the computer. A word picks some of them.
  const word = process.argv.slice(2).find((x) => !x.startsWith("--")) || "";
  for (const [name, run] of Object.entries(checks)) {
    if (!name.includes(word)) continue;
    await run();
    console.log("passed:", name);
  }
} finally {
  await browser.close();
}
