// The planner as a GitHub page: a sub-folder, no local server, simulated NUSMods.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const home = "https://someone.github.io/crossing/";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const outside = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("https://api.nusmods.com/")) {
      outside.push(url);
      return route.fulfill({
        json: { prereqTree: "CS1010" },
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    }
    // The chat looks for a local server at the site root. GitHub has none.
    if (url === new URL("/chatgpt/status", home).href)
      return route.fulfill({ status: 404 });
    if (!url.startsWith(home)) {
      outside.push(url);
      return route.abort();
    }
    const name = new URL(url).pathname.slice("/crossing/".length);
    if (name === "config.json")
      return route.fulfill({ json: { repo: "someone/crossing" } });
    if (name === "nus.json")
      return route.fulfill({
        json: {
          year: "2026-2027",
          courses: [
            { code: "CS2105", title: "Networks", prerequisite: "x", units: 4 },
            { code: "CS9999", title: "Networks", prerequisite: "x", units: 4 },
          ],
        },
      });
    const file = "web/" + (name || "index.html");
    // local.json is private, so a hosted copy never has it.
    if (name.endsWith("local.json") || !existsSync(file))
      return route.fulfill({ status: 404 });
    return route.fulfill({
      body: readFileSync(file),
      contentType: types[file.split(".").pop()] || "application/json",
    });
  });
  await page.addInitScript(() => localStorage.setItem("setup", "finished"));
  await page.goto(home);
  await page.locator(".finderRow").first().waitFor();
  await page.getByRole("link", { name: "Read the code" }).waitFor();
  await page.locator("[data-toggle]").first().click();
  await page.reload();
  await page.locator("#draft .remove").first().waitFor();
  assert.deepEqual(outside, []);
  // The published list opens first and its long outlines follow in a second file.
  await page.getByText(/^2,363 courses$/).waitFor();
  await page.locator("#draft [data-open]").first().click();
  await page.locator("dialog .outline").getByText("课程代码").first().waitFor();
  await page.locator("#close").click();
  await page.locator("#assistChatBtn").click();
  await page.getByText("only when you run Crossing on your own").waitFor();
  await page.locator('[data-assist="closeChat"]').click();
  await page.locator("#guideBtn").click();
  await page.locator("#guideSearch").fill("visa");
  await page.getByText("Which visa do I need?").click();
  await page.getByText("X2 covers stays").waitFor();
  await page.locator('#guide .tabs [data-guide="buses"]').click();
  await page.locator('[data-day="0"]').click();
  await page.locator(".busRows .student, .busRows .spare").first().waitFor();
  await page.locator("#guideClose").click();
  // A prerequisite lookup goes straight to NUSMods with only the module code.
  await page.locator("#results [data-assoc]").first().click();
  await page.locator("#query").fill("CS9999");
  await page.locator('[data-review="CS9999"]').first().click();
  await page.locator('[data-node="CS1010"]').waitFor();
  assert.deepEqual(outside, [
    "https://api.nusmods.com/v2/2026-2027/modules/CS9999.json",
  ]);
  // Another semester keeps its own plans and says when it has no courses.
  const plan = page.locator("#draft .remove:not([data-steps])");
  await page.locator("#close").click();
  await page.locator("#semester").selectOption("2027-2028-1");
  await page
    .getByText("No ZJU courses for Autumn + Winter 2027–28 yet")
    .waitFor();
  assert.equal(await plan.count(), 0);
  assert.equal(await page.locator('[data-term="秋"]').count(), 1);
  await page.locator("#semester").selectOption("2026-2027-2");
  await plan.first().waitFor();
  await page.locator("#calendarBtn").click();
  await page.locator("dialog").getByText("Spring classes start").waitFor();
  assert.equal(await page.locator(".months table").count(), 5);
  await page.locator("#close").click();
  // The page's own policy stops anything else.
  assert.equal(
    await page.evaluate(() =>
      fetch("https://example.com/").then(
        () => "sent",
        () => "blocked",
      ),
    ),
    "blocked",
  );
  assert.equal(outside.length, 1);
  assert.deepEqual(errors, []);
  console.log("Hosted page passed");
} finally {
  await browser.close();
}
