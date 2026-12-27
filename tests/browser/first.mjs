// The screen everyone reads first: shown once on each visit, before anything else, and
// never skipped. A reload is the same visit, and a new tab is another one.
//   node tests/browser/first.mjs
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { makeBackup } from "../../web/keep.mjs";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const home = "https://someone.github.io/crossing/",
  key = "crossing-2026-2027春夏-local";
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const { courses } = JSON.parse(
  readFileSync("web/semesters/2026-2027-2/courses.json", "utf8"),
);
const course = courses.find((c) => c.sections[0]?.meetings.length);
const work = {
  [key]: JSON.stringify({ picked: { [course.code]: 0 }, notes: {}, maps: {}, times: {} }),
  setup: "finished",
  tour: "seen",
};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
async function visit(viewport, { store, blocked, link = home } = {}) {
  const context = await browser.newContext({
    viewport,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  await context.route("**/*", (route) => {
    const name = new URL(route.request().url()).pathname.slice("/crossing/".length);
    const file = "web/" + (name || "index.html");
    if (name.endsWith("local.json") || !existsSync(file))
      return route.fulfill({ status: 404 });
    return route.fulfill({
      body: readFileSync(file),
      contentType: types[file.split(".").pop()] || "application/json",
    });
  });
  if (store)
    await page.addInitScript((store) => {
      if (!localStorage.setup) Object.assign(localStorage, store);
    }, store);
  if (blocked)
    await page.addInitScript(() =>
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      }),
    );
  await page.goto(link);
  await page.locator("#readFirst[open]").waitFor();
  return page;
}
const agree = (page) => page.getByRole("button", { name: "I understand" }).click();
const others = (page) =>
  page.locator("dialog[open]:not(#readFirst)").count();
const once = async (page) => {
  await page.reload();
  await page.locator(".finderRow").first().waitFor({ state: "attached" });
  await page.waitForTimeout(400);
  assert.equal(await page.locator("#readFirst[open]").count(), 0);
};
try {
  let link;
  for (const [name, size] of Object.entries({
    computer: { width: 1440, height: 900 },
    phone: { width: 390, height: 844 },
    small: { width: 320, height: 568 },
    sideways: { width: 740, height: 360 },
  })) {
    // A first visit. Nothing else opens until it is read, and Escape doesn't skip it.
    const page = await visit(size);
    await page.locator(".finderRow").first().waitFor({ state: "attached" });
    for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    assert(await page.locator("#readFirst").isVisible());
    assert.equal(await others(page), 0);
    const spill = await page.evaluate(() => {
      const box = document.querySelector("#readFirst"),
        { left, right } = box.getBoundingClientRect();
      return [...box.querySelectorAll("*")].filter((x) => {
        const r = x.getBoundingClientRect();
        return r.left < left || r.right > right || x.scrollWidth > x.clientWidth + 1;
      }).map((x) => x.tagName + " " + getComputedStyle(x).display)
        .filter((x) => !x.endsWith("inline"));
    });
    assert.deepEqual(spill, [], name);
    await page.screenshot({ path: `scratch/first-${name}.png` });
    await agree(page);
    await page.getByRole("button", { name: "Get started" }).waitFor();
    // A backup opened from the first questions works, and nothing asks again.
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.getByRole("button", { name: "Open a backup" }).click(),
    ]);
    await chooser.setFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(makeBackup(Object.keys(work), (x) => work[x], "2026-12-27")),
    });
    await page.getByRole("button", { name: "Open backup", exact: true }).click();
    await page.locator("#toast", { hasText: "Opened your backup" }).waitFor();
    assert.equal(await page.locator("#readFirst[open]").count(), 0);
    await once(page);
    await page.context().close();

    // Someone with saved work sees it once, over a page that stays as it was.
    const old = await visit(size, { store: work });
    await old.locator(".finderRow").first().waitFor({ state: "attached" });
    const top = () => old.locator("main").evaluate((x) => x.getBoundingClientRect().toJSON());
    const before = await top();
    await agree(old);
    assert.deepEqual(await top(), before);
    await old.waitForTimeout(300);
    assert.equal(await others(old), 0);
    assert.equal(
      await old.evaluate((key) => Object.keys(JSON.parse(localStorage[key]).picked ?? {}).length, key),
      1,
    );
    if (!link) {
      await old.locator("#shareBtn").click();
      await old.locator("#shareLink:enabled").click();
      await old.getByText("Copied the link").waitFor();
      link = await old.evaluate(() => navigator.clipboard.readText());
      assert(link.startsWith(home + "#s="), link);
      await old.locator("#close").click();
    }
    await once(old);
    // Coming back later shows it again, with nothing lost.
    const later = await old.context().newPage();
    await later.goto(home);
    await later.locator("#readFirst[open]").waitFor();
    assert.equal(await others(later), 0);
    await agree(later);
    await later.waitForTimeout(300);
    assert.equal(await others(later), 0);
    await once(later);
    await old.context().close();

    // A friend's link opens after it.
    const friend = await visit(size, { link });
    await friend.locator(".finderRow").first().waitFor({ state: "attached" });
    assert.equal(await others(friend), 0);
    await agree(friend);
    await friend.getByRole("heading", { name: "A friend's schedule" }).waitFor();
    await friend.locator("#shareAdd").click();
    await friend.waitForFunction(
      (key) => JSON.stringify(JSON.parse(localStorage[key] || "{}").plans || "").includes(":"),
      key,
    );
    await friend.context().close();

    // The tour waits for it too.
    const due = await visit(size, { store: { ...work, tour: "due" } });
    await due.waitForTimeout(800);
    assert.equal(await others(due), 0);
    await agree(due);
    await due.locator("#tour").waitFor();
    await due.context().close();
    console.log("ok", name);
  }
  // A browser that stores nothing can still get in.
  const strict = await visit({ width: 1440, height: 900 }, { blocked: true });
  await agree(strict);
  await strict.getByRole("button", { name: "Get started" }).waitFor();
  assert.deepEqual(errors, []);
  console.log("The first screen passed");
} finally {
  await browser.close();
}
