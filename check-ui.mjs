import { loadIndex, direct } from "./ingest.mjs";
import { chromium } from "playwright-core";
import { capture, verified } from "./outline.mjs";
import assert from "node:assert/strict";
import { existsSync, readFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1320, height: 870 },
  });
  page.setDefaultTimeout(5000);
  const c = { code: "ECON3028M", old: "01102081", zh: "经济法" };
  // The collector waits for ZJU's pages to settle, so check it alongside the planner.
  const collector = async (page) => {
    const details =
      "<h2>经济法</h2><p>课程简介</p><textarea>Test course description</textarea><p>考核方式 50%</p>";
    assert(!verified("国际金融学 课程简介", c));
    assert(!verified("经济法 课程简介 已获得学分", c));
    for (const type of ["dialog", "frame", "popup"]) {
      const html =
        '<div id="kcmc_ECON3028M"><a href="#">经济法</a></div><script>document.querySelector("a").onclick=e=>{e.preventDefault();' +
        (type === "popup"
          ? "window.open().document.write(" + JSON.stringify(details) + ")"
          : type === "frame"
            ? 'const f=document.createElement("iframe"); f.srcdoc=' +
              JSON.stringify(details) +
              ";document.body.append(f)"
            : 'document.body.insertAdjacentHTML("beforeend",' +
              JSON.stringify(
                '<div role="dialog">' +
                  details +
                  '<button onclick="this.parentNode.remove()">关闭</button></div>',
              ) +
              ")") +
        "}</script>";
      await page.setContent(html);
      const result = await capture(page, c, { timeout: 5000 });
      assert(
        result.includes("Test course description") && result.includes("50%"),
      );
      console.log(type, "passed");
    }
    await page.setContent(
      "<input id=\"cxnr_1_cx\"><button onclick=\"document.querySelector('output').innerText='EE2661M 计算机网络原理 2.5 学分'\">查询教学班</button><output></output>",
    );
    assert.equal((await loadIndex(page, "计算机网络"))[0].code, "EE2661M");
    const network = JSON.parse(readFileSync("web/pilot.json")).courses.find(
      (c) => c.code === "OPT2020M",
    );
    const fake = {
      evaluate: page.evaluate.bind(page),
      request: {
        get: async () => ({
          status: () => 200,
          ok: () => true,
          headers: () => ({ "content-type": "text/html" }),
          text: async () =>
            "<body><textarea>" + network.outline + "</textarea></body>",
          dispose: async () => {},
        }),
      },
    };
    assert((await direct(fake, "fixture", network)).includes("英文课程简介"));
  };
  const other = await browser.newPage();
  other.setDefaultTimeout(5000);
  const collecting = collector(other);
  collecting.catch(() => {}); // reported where it is awaited below
  const err = [];
  page.on("pageerror", (e) => err.push(e));
  const serve = (route) => {
    const path =
      new URL(route.request().url()).pathname.slice(1) || "index.html";
    // The small sample keeps this check the same when the courses change.
    if (/(local|courses)\.json$/.test(path) || !existsSync("web/" + path))
      return route.fulfill({ status: 404, body: "missing" });
    return route.fulfill({
      body: readFileSync("web/" + path),
      contentType: path.endsWith("mjs")
        ? "text/javascript"
        : path.endsWith("css")
          ? "text/css"
          : path.endsWith("html")
            ? "text/html"
            : "application/json",
    });
  };
  await page.route("http://planner.test/**", serve);
  const questions = async (page) => {
    await page.route("http://planner.test/**", serve);
    await page.goto("http://planner.test/");
    // First-time questions: one at a time, kept over a reload, skippable, changeable.
    const stage = (text) => page.getByRole("heading", { name: text }).waitFor();
    const about = () =>
      page.evaluate(() => JSON.parse(localStorage.nusProfile).about);
    await page.getByRole("button", { name: "Get started" }).click();
    await page.getByRole("button", { name: "Year 2" }).click();
    await page.getByRole("button", { name: "Law", exact: true }).click();
    await page.locator('[data-degree="Law"]').click();
    // A wrong faculty takes its degrees with it. Other degrees can be typed.
    await page.locator('[data-go="-1"]').click();
    await page.getByRole("button", { name: "Computing", exact: true }).click();
    assert.deepEqual((await about()).degrees, []);
    await page.locator('[data-degree="Computer Science"]').click();
    await page.locator("#degreeText").fill("econ");
    await page.locator('[data-degree="Economics"]').waitFor();
    await page.locator("#degreeText").fill("economics");
    await page.locator("#degreeText").press("Enter");
    await page.reload();
    await stage("What are you studying?");
    assert.deepEqual((await about()).degrees, [
      "Computer Science",
      "Economics",
    ]);
    await page.locator('[data-go="1"]').click();
    await page.getByRole("button", { name: "Basic" }).click();
    await stage("When is your exchange?");
    // Another semester opens its own courses and keeps the place.
    await page.locator('[data-answer="2027-2028-1"]').click();
    await stage("Which ZJU campus will you live on?");
    assert.equal(await page.locator("#semester").inputValue(), "2027-2028-1");
    await page.locator('[data-go="-1"]').click();
    await page.getByText("No courses yet").waitFor();
    await page.locator('[data-answer="2026-2027-2"]').click();
    await stage("Which ZJU campus will you live on?");
    await page.getByRole("button", { name: "Yuquan" }).click();
    await stage("Which NUS modules have you passed?");
    // Closing halfway keeps the place without asking again on every visit.
    await page.locator("#close").click();
    await page.waitForFunction(() => !history.state?.window);
    await page.reload();
    await page.locator("[data-setup]").click();
    await page.locator("#moduleSearch").fill("CS2040S");
    await page.locator("#moduleSearch").press("Enter");
    await page.getByRole("button", { name: "Next" }).click();
    await stage("Which NUS modules do you want to replace?");
    await page.getByRole("button", { name: "Skip for now" }).click();
    await stage("What are you taking at NUS this semester?");
    await page.getByRole("button", { name: "Skip for now" }).click();
    await stage("Your answers");
    await page.locator('[data-edit="year"]').click();
    await page.getByRole("button", { name: "Year 3" }).click();
    await stage("Your answers");
    assert.equal((await about()).year, "Year 3");
    await page.locator('[data-leave="near"]').click();
    await page.waitForFunction(() => !history.state?.window);
    const near = page.locator('[data-quick="department"]');
    assert.equal(await near.getAttribute("aria-pressed"), "true");
    // By keyboard, the highlight stays on the button that was pressed.
    const star = page.locator("#results [data-star]").first();
    await star.focus();
    await page.keyboard.press("Enter");
    assert.equal(
      await page.evaluate(() => document.activeElement.dataset.star),
      await star.getAttribute("data-star"),
    );
    await page.keyboard.press("Enter");
    // Back closes the guide and stays on the page.
    await page.locator("#guideBtn").click();
    await page.locator("#guide[open]").waitFor();
    await page.goBack();
    await page.locator("#guide").waitFor({ state: "hidden" });
    assert(await page.locator("#search").isVisible());
    await page.reload();
    assert(!(await page.locator("#setup").isVisible()));
    // Build plans offers courses when nothing is picked yet.
    await page.locator("#build").click();
    await page.locator("[data-idea]").first().click();
    await page.locator("[data-lock]").first().waitFor();
    await page.locator("#close").click();
    // Nothing sits on top of anything at the bottom of a phone.
    await page.setViewportSize({ width: 390, height: 800 });
    const boxes = await page
      .locator("#views button, .assistOpen")
      .evaluateAll((all) =>
        all
          .map((b) => b.getBoundingClientRect())
          .map((b) => [Math.round(b.left), Math.round(b.right), b.top > 730])
          .sort((a, b) => a[0] - b[0]),
      );
    assert.equal(boxes.length, 4);
    assert(boxes.every(([l, , low], i) => low && (!i || l >= boxes[i - 1][1])));
  };
  const firstVisit = await (await browser.newContext()).newPage();
  firstVisit.setDefaultTimeout(5000);
  firstVisit.on("pageerror", (e) => err.push(e));
  // A browser that refuses to store anything still works, and says so.
  const strict = async (page) => {
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => err.push(e));
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("Full", "QuotaExceededError");
      };
    });
    await page.route("http://planner.test/**", serve);
    await page.goto("http://planner.test/");
    await page.getByRole("button", { name: "Get started" }).click();
    await page.getByRole("button", { name: "Year 2" }).click();
    await page.locator("#close").click();
    await page.locator("#results [data-toggle]").first().click();
    assert.equal(await page.locator("#draft .pick").count(), 1);
    await page.getByText("This browser isn't saving your work").waitFor();
    // A course with no module can go in the pack as an elective, and come out.
    await page.locator("#packBtn").click();
    await page.locator("#pack [data-elective]").click();
    assert.equal(await page.locator("#packPdf").innerText(), "Save as PDF (1)");
    await page.locator("#pack [data-elective]", { hasText: "Undo" }).click();
    assert.equal(await page.locator("#packPdf").innerText(), "Save as PDF");
  };
  const refusing = strict(await (await browser.newContext()).newPage());
  refusing.catch(() => {});
  const asking = questions(firstVisit);
  asking.catch(() => {});
  await page.addInitScript(() => (localStorage.setup = "finished"));
  await page.goto("http://planner.test/");
  await page.locator(".finderRow").first().waitFor();
  await page.locator('[data-steps="hide"]').click();
  assert.equal(await page.locator("#steps ol").count(), 0);
  await page.reload();
  await page.locator('[data-steps="show"]').click();
  assert.equal(await page.locator("#steps ol").count(), 1);
  await page.locator("#historyBtn").click();
  const menu = async (id) => {
    await page.locator("#planMenu summary").click();
    await page.locator("#" + id).click();
  };
  const find = page.locator("#moduleSearch");
  const stored = (code) => page.evaluate(code);
  // Pick from the list, add by keyboard, and paste a messy list with a typo.
  await find.fill("discrete structures");
  await page.locator('[data-pickmod="CS1231S"]').click();
  assert.equal(await stored("localStorage.completed"), "CS1231S");
  // The next search replaces the old word, typed at once or after a press.
  await page.keyboard.type("calculus");
  assert.equal(await find.inputValue(), "calculus");
  await page.locator("[data-pickmod]").first().click();
  await find.click();
  await page.waitForFunction(() => getSelection().toString() === "calculus");
  await page.locator("[data-pickmod]").first().click();
  // Another status takes the module off the first list.
  await page.locator('[data-list="current"]').click();
  await find.fill("CS1231S");
  await find.press("Enter");
  assert.equal(await stored("localStorage.completed"), "");
  // A PDF is read in the page and always fills the completed list.
  const sheet = await browser.newPage();
  await sheet.setContent(
    "<table><tr><td>MA1521<td>Calculus<td>A-<tr><td>EC1301<td>Economics<td>B+</table>",
  );
  const transcript = await sheet.pdf();
  await sheet.close();
  await page.locator("#importCodes").setInputFiles({
    name: "transcript.pdf",
    mimeType: "application/pdf",
    buffer: transcript,
  });
  await page.getByText("Added 2 modules to Passed").waitFor();
  assert.equal(await stored("localStorage.completed"), "MA1521 EC1301");
  for (const code of ["MA1521", "EC1301"])
    await page.locator(`[data-drop="${code}"]`).click();
  await page.locator('[data-list="current"]').click();
  await page.getByText("Add them all from my transcript").click();
  await page.getByText("Paste text instead").click();
  // The window's own buttons do not cover the box.
  await page.waitForFunction(() => {
    const box = document.querySelector("#bulkText").getBoundingClientRect();
    return (
      document.elementFromPoint(box.left + 20, box.bottom - 8)?.id ===
      "bulkText"
    );
  });
  await page.locator("#bulkText").fill("AY2025 CS2030S A+\nS1101S B");
  await page.locator("#bulkAdd").click();
  assert.equal(await page.locator("#moduleList li").count(), 2);
  await page.getByRole("button", { name: "Use CS1101S" }).click();
  assert.equal(await page.locator("#moduleList li").count(), 3);
  assert.equal(await page.locator("#bulkText").inputValue(), "");
  assert(!(await stored("JSON.stringify(localStorage)")).includes("A+"));
  await page.locator('[data-list="goals"]').click();
  await find.fill("CS4243 CS2105");
  await find.press("Enter");
  await page.locator('[data-must="CS2105"]').click();
  await page.screenshot({ path: "scratch/profile.png" });
  await page.locator("#store").click();
  assert(!(await page.locator("#results").innerText()).includes("Review EC"));
  assert((await page.locator("#priorities").innerText()).includes("0/2"));
  assert.equal(await page.evaluate(() => localStorage.completed), "");
  await page.getByText(c.zh, { exact: true }).click();
  assert(await page.locator("#pdf").isDisabled());
  await page
    .locator("#paste")
    .fill(
      "经济法\n课程简介\n" +
        "English summary • Test course\n教学大纲 · 课程学习目标\n".repeat(44) +
        "考核方式 Final assessment 50%",
    );
  await page.locator("#apply").click();
  await page.getByText("Private notes", { exact: true }).click();
  await page.locator("#notes").fill("PRIVATE");
  await page.getByText("NUS mapping", { exact: true }).click();
  await page.locator("#query").fill("EC3343");
  await page.locator('[data-review="EC3343"]').first().click();
  const tick = (code) =>
    page
      .locator('[data-node="' + code + '"]:visible')
      .first()
      .check();
  await tick("EC2101");
  assert((await page.locator("#confirm").innerText()).includes("check later"));
  // Ticks save at once, and taking one back removes it.
  assert.equal(await page.evaluate(() => localStorage.completed), "EC2101");
  await tick("EC2102");
  await page.locator('[data-node="EC2102"]:visible').first().uncheck();
  await page.locator("#confirm").click();
  assert.equal(await page.evaluate(() => localStorage.completed), "EC2101");
  assert((await page.locator("#saved").innerText()).includes("EC3343"));
  await page.locator("#query").fill("CS2105");
  await page.locator('[data-review="CS2105"]').first().click();
  await tick("CS2040S");
  await page.locator("#confirm").click();
  assert(!(await page.locator("#saved").innerText()).includes("EC3343"));
  await page.locator("#clearMap").click();
  await page.locator('[data-pick="CS2105"]').click();
  await page.locator("#query").fill("CS4243");
  await page.locator('[data-review="CS4243"]').first().click();
  for (const code of ["ST2334", "MA2001", "CS2030S", "MA1511", "MA1512"])
    await tick(code);
  assert(await page.locator("#confirm").isEnabled());
  await page.screenshot({ path: "scratch/graph.png" });
  await page.getByText("Add to Plan 1", { exact: true }).click();
  await page.reload();
  await page.locator(".block").first().waitFor();
  // Every class starts level with its own period.
  const level = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".block")].every((block) => {
        const period = String(parseInt(block.style.gridRow) / 2);
        const row = [...document.querySelectorAll(".base .at")].find(
          (x) => x.querySelector("b")?.textContent === period,
        );
        const gap =
          block.getBoundingClientRect().top - row.getBoundingClientRect().top;
        return Math.abs(gap) < 5;
      }),
    );
  assert(await level());
  assert((await page.locator("#priorities").innerText()).includes("1/2"));
  // The pack needs a mapping, and says what is missing for each course.
  await page.locator("#packBtn").click();
  assert((await page.locator("#pack").innerText()).includes("for CS2105"));
  await page.locator("#close").click();
  await page.locator("#credits").click();
  await page.locator("#scenario").check();
  assert((await page.locator("#forecast").innerText()).includes("5 / 24"));
  await page.locator('[data-credit="ECON3028M"]').fill("4");
  assert((await page.locator("#forecast").innerText()).includes("4 / 24"));
  await page.locator("#calc button").click();
  await page.reload();
  await page.locator("#credits").waitFor();
  assert((await page.locator("#credits").innerText()).includes("4 / 24"));
  await page.screenshot({ path: "scratch/planner.png" });
  // Build plans for me. A locked course is in every plan offered.
  await page.locator("[data-hold]").first().click();
  assert(
    (await page.locator("[data-hold]").first().innerText()).includes("🔒"),
  );
  await page.locator("#build").click();
  await page.locator(".planCard").first().waitFor();
  const cards = await page.locator(".planCard").allInnerTexts();
  assert(cards.length && cards.every((text) => text.includes("🔒")));
  await page.locator('[data-free="4"]').click();
  assert.equal(
    await page.locator('[data-free="4"]').getAttribute("aria-pressed"),
    "true",
  );
  await page.screenshot({ path: "scratch/builder.png" });
  await page.locator("#close").click();
  // It opens again after being closed, and a double-click presses nothing in it.
  await page.locator("#build").dblclick();
  await page.locator(".planCard").first().waitFor();
  await page.locator("#close").click();
  // Back closes the feedback panel instead of leaving the page.
  await page.locator("#assistFeedbackBtn").click();
  await page.waitForFunction(() => history.state?.window);
  await page.goBack();
  await page.locator("#assistFeedback").waitFor({ state: "hidden" });
  assert(await page.locator("#build").isVisible());
  // A backup keeps the rest of the week free of clashes and can be swapped in.
  await page.locator("[data-backups]").first().click();
  assert(await page.locator("#backups").isVisible());
  await page.locator("#close").click();
  // Filters. 经济法 meets on Monday afternoon, so only the morning class fits.
  const count = () => page.locator(".finderRow").count();
  await page.locator('[data-quick="fits"]').click();
  assert.equal(await count(), 2);
  assert((await page.locator("#hint").innerText()).includes("no listed time"));
  await page.locator("#moreBtn").click();
  await page.locator('[data-filter="time"]').selectOption("morning");
  assert.equal(await page.locator("#showResults").innerText(), "Show 1 course");
  await page.locator("#showResults").click();
  assert.equal(await count(), 1);
  assert(
    (await page.locator(".finderRow").innerText()).includes("10:00–12:25"),
  );
  await page.locator("#clearFilters").click();
  await page.locator("#moreBtn").click();
  await page.locator("#deptSearch").fill("electrical");
  await page.locator('[data-dept="电气工程学院"]').click();
  await page.goBack();
  assert.equal(await count(), 1);
  await page.locator('[data-clear="department"]').click();
  await page.locator("#search").fill("CS2105");
  assert.equal(await count(), 4);
  await page.locator("#search").fill("");
  await page.getByText(c.zh, { exact: true }).click();
  await page.screenshot({ path: "scratch/course.png" });
  await page.evaluate(() => (window.print = () => {}));
  await page.locator("#pdf").click();
  await page.emulateMedia({ media: "print" });
  const text = await page.locator("body").innerText();
  assert(
    !/PRIVATE|My semester plan|Weekly timetable|EC3343/.test(text) &&
      text.includes("Final assessment"),
  );
  await page.pdf({ path: "scratch/test.pdf", preferCSSPageSize: true });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.emulateMedia({ media: "screen" });
  await page.locator("#close").click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  // The search box stays in reach far down the list, and each view keeps its place.
  await page.evaluate(() => scrollTo(0, 1500));
  const top = await page.evaluate(
    () => document.querySelector("#search").getBoundingClientRect().top,
  );
  assert(top >= 0 && top < 60);
  // The tabs stay too, right under it.
  const gap = await page.evaluate(
    () =>
      document.querySelector("#quick").getBoundingClientRect().top -
      document.querySelector("#finderBar").getBoundingClientRect().bottom,
  );
  assert(Math.abs(gap) <= 2);
  await page.locator('#views [data-view="week"]').click();
  await page.locator('#views [data-view="courses"]').click();
  assert((await page.evaluate(() => scrollY)) > 1000);
  await page.locator('#views [data-view="courses"]').click();
  assert.equal(await page.evaluate(() => scrollY), 0);
  await page.locator('[data-star="0"]').click();
  await page.locator('[data-scope="short"]').click();
  assert.equal(await page.locator(".finderRow").count(), 1);
  await page.locator('#views [data-view="week"]').click();
  // The units show near the top, not only after every course.
  assert((await page.locator("#unitsLine").boundingBox()).y < 500);
  await menu("copy");
  // A double-click counts once, and a removed course can be put back.
  await page.locator("#draft .remove").first().dblclick();
  await page.locator("#toast button").click();
  assert.equal(await page.locator(".block").count(), 1);
  assert(await level());
  await menu("editPlan");
  await page.goBack();
  assert(!(await page.locator("dialog").first().isVisible()));
  assert.equal(await page.locator(".block").count(), 1);
  await page.locator("#draft .remove").first().click();
  assert.equal(await page.locator(".block").count(), 0);
  await page.locator('[data-plan="0"]').click();
  assert.equal(await page.locator(".block").count(), 1);
  await page.locator('[data-plan="1"]').click();
  await menu("editPlan");
  await page.locator("#planName").fill("Backup");
  await page.locator("#planForm button").click();
  assert((await page.locator("#plan").innerText()).includes("Backup"));
  await menu("dropPlan");
  await page.locator("#keepPlan").click();
  assert.equal(await page.locator("[data-plan]").count(), 2);
  await menu("dropPlan");
  await page.locator("#deletePlan").click();
  await page.locator("#toast button").click();
  assert.equal(await page.locator("[data-plan]").count(), 2);
  assert((await page.locator("#plan").innerText()).includes("Backup"));
  // Another tab adds a plan in front. This one takes it in and stays on its own.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) =>
      k.startsWith("crossing-"),
    );
    const other = JSON.parse(localStorage.getItem(key));
    other.plans.unshift({});
    other.names.unshift("From another tab");
    localStorage.setItem(key, JSON.stringify(other));
    window.dispatchEvent(new StorageEvent("storage", { key }));
  });
  assert.equal(await page.locator("[data-plan]").count(), 3);
  assert(
    (await page.locator('#plan [aria-pressed="true"]').innerText()).includes(
      "Backup",
    ),
  );
  await page.locator('[data-plan="0"]').click();
  await menu("dropPlan");
  await page.locator("#deletePlan").click();
  await page.locator("#plan button", { hasText: "Backup" }).click();
  await menu("dropPlan");
  await page.locator("#deletePlan").click();
  assert(await page.locator("#dropPlan").isDisabled());
  assert.equal(await page.locator("[data-plan]").count(), 1);
  assert.equal(await page.locator(".block").count(), 1);
  await page.locator('#views [data-view="courses"]').click();
  await page.locator('[data-scope="all"]').click();
  await page.locator('#results [data-assoc="0"]').click();
  await page.locator('[data-review="CS2105"]').first().click();
  assert(
    await page.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
  );
  await page.locator("#close").click();
  await page.locator('#results [data-open="0"]').click();
  assert(
    (await page.locator(".pane .outline").innerText()).includes("英文课程简介"),
  );
  await page.locator("#pdf").click();
  await page.emulateMedia({ media: "print" });
  await page.pdf({ path: "scratch/network.pdf", preferCSSPageSize: true });
  await Promise.all([collecting, asking, refusing]);
  assert.deepEqual(err, []);
  console.log("UI, storage, mobile and print passed");
} finally {
  await browser.close();
}
