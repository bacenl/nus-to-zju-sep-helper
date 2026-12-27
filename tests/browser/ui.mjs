import { loadIndex, direct } from "../../scripts/older-collector/ingest.mjs";
import { chromium } from "./agreed.mjs";
import { capture, verified } from "../../scripts/older-collector/outline.mjs";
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
  page.setDefaultTimeout(20000);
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
  other.setDefaultTimeout(20000);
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
    // A wrong faculty takes its degrees with it. Others come from a list.
    await page.locator('[data-go="-1"]').click();
    await page.getByRole("button", { name: "Computing", exact: true }).click();
    assert.deepEqual((await about()).degrees, []);
    await page.locator('[data-degree="Computer Science"]').click();
    await page.locator("#otherDegree").selectOption("Economics");
    await page.locator('[data-degree="Economics"]').waitFor();
    await page.reload();
    await stage("What's your degree or major?");
    assert.deepEqual((await about()).degrees, [
      "Computer Science",
      "Economics",
    ]);
    await page.locator('[data-go="1"]').click();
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
    await stage("Which mods will you have done before exchange?");
    // Closing halfway keeps the place without asking again on every visit.
    await page.locator("#close").click();
    await page.waitForFunction(() => !history.state?.window);
    await page.reload();
    await page.locator("[data-setup]").click();
    // Three ways to add them, one open at a time. The list below never moves.
    const list = () =>
      page.locator("#yourMods").evaluate((x) => x.getBoundingClientRect().top);
    const top = await list();
    for (const [way, part] of [
      ["paste", "#bulkText"],
      ["upload", "#drop"],
      ["search", "#moduleSearch"],
    ]) {
      await page.locator(`[data-way="${way}"]`).click();
      assert.equal(await page.locator('[data-way][aria-pressed="true"]').count(), 1);
      assert(await page.locator(part).isVisible());
      assert.equal(
        await page.locator("#bulkText, #drop, #moduleSearch").filter({ visible: true }).count(),
        1,
      );
      assert.equal(await list(), top);
    }
    await page.locator("#moduleSearch").fill("CS2040S");
    await page.locator("#moduleSearch").press("Enter");
    await page.getByRole("button", { name: "Next" }).click();
    await stage("Which NUS mods do you want to map?");
    await page.getByRole("button", { name: "Skip for now" }).click();
    await stage("Your answers");
    await page.locator('[data-edit="year"]').click();
    await page.getByRole("button", { name: "Year 3" }).click();
    await stage("Your answers");
    assert.equal((await about()).year, "Year 3");
    // tour.mjs checks the quick tour that would follow.
    await page.evaluate(() => localStorage.setItem("tour", "seen"));
    await page.locator('[data-leave="near"]').click();
    await page.waitForFunction(() => !history.state?.window);
    await page
      .locator('[data-quick="department"][aria-pressed="true"]')
      .waitFor();
    // By keyboard, the highlight stays on the button that was pressed.
    const save = page.locator("#results [data-save]").first();
    await save.focus();
    await page.keyboard.press("Enter");
    assert.equal(
      await page.evaluate(() => document.activeElement.dataset.save),
      await save.getAttribute("data-save"),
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
    // Cook schedules suggests courses when nothing is picked yet.
    await page.locator("#build").click();
    await page.locator("[data-cook=add]").first().click();
    await page.locator("#cookMine .cookRow").first().waitFor();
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
  firstVisit.setDefaultTimeout(20000);
  firstVisit.on("pageerror", (e) => err.push(e));
  // Another time is chosen in a window, and the page behind it stays still.
  const changing = async (page) => {
    page.setDefaultTimeout(20000);
    page.on("pageerror", (e) => err.push(e));
    await page.addInitScript(() => (localStorage.setup = "finished"));
    await page.route("http://planner.test/**", serve);
    await page.route("**/pilot.json*", (route) => {
      const data = JSON.parse(readFileSync("web/pilot.json", "utf8"));
      for (const c of data.courses)
        if (c.sections.length)
          c.sections.push({
            ...c.sections[0],
            id: c.sections[0].id + "-2",
            teacher: "Another teacher",
          });
      return route.fulfill({ json: data });
    });
    await page.goto("http://planner.test/");
    await page.locator("#results [data-take]").first().click();
    const card = page.locator(".pick").first(),
      place = async () => [
        await page.evaluate(() => scrollY),
        (await card.boundingBox()).y,
        await page.evaluate(() => Object.values(JSON.parse(localStorage[
          Object.keys(localStorage).find((k) => k.startsWith("crossing-"))
        ]).plans[0])[0]),
      ];
    await card.scrollIntoViewIfNeeded();
    const [top, y, first] = await place();
    await page.locator("[data-change]").first().click();
    await page.locator("#times .classRow.on").waitFor();
    assert.deepEqual(await place(), [top, y, first]);
    await page.locator("#times .timeList .classRow").first().click();
    assert(!(await page.locator("#times").isVisible()));
    const [, , second] = await place();
    assert.deepEqual(await place(), [top, y, second]);
    assert.notEqual(second, first);
    await page.locator("#toast button").click();
    assert.equal((await place())[2], first);
  };
  await changing(await (await browser.newContext()).newPage());
  // A browser that refuses to store anything still works, and says so.
  const strict = async (page) => {
    page.setDefaultTimeout(20000);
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
    await page.locator("#results [data-take]").first().click();
    assert.equal(await page.locator("#draft .pick").count(), 1);
    await page.getByText("This browser isn't saving your work").waitFor();
    // The EduRec helper asks for a mapping when the plan has none.
    await page.locator("#edurecBtn").click();
    await page.locator("#mapZju").waitFor();
  };
  const refusing = strict(await (await browser.newContext()).newPage());
  refusing.catch(() => {});
  const asking = questions(firstVisit);
  asking.catch(() => {});
  await page.addInitScript(() => (localStorage.setup = "finished"));
  await page.goto("http://planner.test/");
  await page.locator(".finderRow").first().waitFor();
  // The instructions stay closed over a reload, and can be opened again.
  await page.locator('[data-help="hide"]').click();
  assert.equal(await page.locator(".steps").count(), 0);
  await page.reload();
  await page.locator('[data-help="show"]').click();
  assert.equal(await page.locator(".steps").count(), 1);
  await page.locator("#historyBtn").click();
  const menu = async (id) => {
    await page.locator('.tab:has([aria-pressed="true"]) .gear').click();
    await page.locator("#" + id).click();
  };
  const find = page.locator("#moduleSearch");
  const stored = (code) => page.evaluate(code);
  // It opens on the modules to map. The degree is a dropdown, and saves at once.
  assert.equal(
    await page.locator('[data-list="goals"]').getAttribute("aria-pressed"),
    "true",
  );
  await page.locator('[data-about="degree"][data-n="0"]').selectOption("Law");
  assert(
    (await stored("localStorage.nusProfile")).includes(
      '"degrees":["Law"],"faculty":"Law"',
    ),
  );
  await page.locator('[data-about="degree"][data-n="0"]').selectOption("");
  await page.locator('[data-list="done"]').click();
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
  await page.locator('[data-drop="CS1231S"]').click();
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
  await page.getByText("Added 2 mods to Mods done before exchange").waitFor();
  assert.equal(await stored("localStorage.completed"), "MA1521 EC1301");
  for (const code of ["MA1521", "EC1301"])
    await page.locator(`[data-drop="${code}"]`).click();
  await page.locator("#importBtn").click();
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
  assert.equal(await page.locator("#moduleList li").count(), 1);
  await page.getByRole("button", { name: "Use CS1101S" }).click();
  assert.equal(await page.locator("#moduleList li").count(), 2);
  assert.equal(await page.locator("#bulkText").inputValue(), "");
  assert(!(await stored("JSON.stringify(localStorage)")).includes("A+"));
  while (await page.locator("#moduleList [data-drop]").count())
    await page.locator("#moduleList [data-drop]").first().click();
  // The old list of mods being taken joins the ones done, once each.
  await page.evaluate(() => {
    const old = JSON.parse(localStorage.nusProfile);
    localStorage.nusProfile = JSON.stringify({ ...old, current: ["CS2030S", "MA1521"] });
    localStorage.completed = "MA1521";
  });
  await page.reload();
  await page.locator("#historyBtn").click();
  await page.locator('[data-list="done"]').click();
  assert.deepEqual(await page.locator("#moduleList strong").allInnerTexts(), [
    "MA1521",
    "CS2030S",
  ]);
  // One taken off stays off.
  await page.locator('[data-drop="CS2030S"]').click();
  await page.reload();
  await page.locator("#historyBtn").click();
  await page.locator('[data-list="done"]').click();
  assert.equal(await page.locator("#moduleList strong").count(), 1);
  await page.locator('[data-drop="MA1521"]').click();
  await page.locator('[data-list="goals"]').click();
  await find.fill("CS4243 CS2105");
  await find.press("Enter");
  await page.locator('dialog [data-must="CS2105"]').click();
  await page.screenshot({ path: "scratch/profile.png" });
  await page.locator("#store").click();
  assert(!(await page.locator("#results").innerText()).includes("Review EC"));
  assert((await page.locator("#priorities").innerText()).includes("0/2"));
  assert.equal(await page.evaluate(() => localStorage.completed), "");
  await page.locator(".finderRow .link", { hasText: c.zh }).first().click();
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
  await page.locator('[data-tab="mapping"]').click();
  await page.locator("#query").fill("EC3343");
  await page.locator('[data-review="EC3343"]').first().click();
  // The module opens over the course, which stays as it was.
  const windows = () => page.locator("dialog[open]").count();
  assert.equal(await windows(), 2);
  assert(await page.locator("#matches [data-review]").count());
  await page.locator("#modClose").click();
  assert.equal(await windows(), 1);
  await page.locator('[data-review="EC3343"]').first().click();
  const press = (code) =>
    page.locator(`.pqMod:has([data-node="${code}"]) label`).first().click();
  const tick = async (code) => {
    await press(code);
    assert(await page.locator(`[data-node="${code}"]`).first().isChecked());
  };
  await tick("EC2101");
  assert.equal(await page.locator("#confirm").innerText(), "Choose EC3343");
  // Ticks save at once, and taking one back removes it.
  assert.equal(await page.evaluate(() => localStorage.completed), "EC2101");
  await tick("EC2102");
  await press("EC2102");
  await page.locator("#confirm").click();
  assert.equal(await windows(), 1);
  assert.equal(await page.evaluate(() => localStorage.completed), "EC2101");
  assert((await page.locator("#slot").innerText()).includes("EC3343"));
  // The chosen one says so instead of offering itself again.
  await page.locator('#slot [data-review="EC3343"]').click();
  await page.locator("#mod .modChosen").waitFor();
  assert.equal(await page.locator("#confirm").count(), 0);
  await page.locator("#modClose").click();
  await page.locator("#query").fill("CS2105");
  await page.locator('[data-review="CS2105"]').first().click();
  await tick("CS2040S");
  await page.locator("#confirm").click();
  assert(!(await page.locator("#slot").innerText()).includes("EC3343"));
  await page.locator("#slot [data-unmap]").click();
  await page.locator('[data-pick="CS2105"]').click();
  await page.locator("#query").fill("CS4243");
  await page.locator('[data-review="CS4243"]').first().click();
  for (const code of ["ST2334", "MA2001", "CS2030S", "MA1511", "MA1512"])
    await tick(code);
  await page.screenshot({ path: "scratch/graph.png" });
  assert(await page.locator("#confirm").isEnabled());
  await page.locator("#modClose").click();
  await page.getByText("Add to Schedule 1", { exact: true }).click();
  await page.reload();
  await page.locator(".block").first().waitFor();
  // Every class starts level with its own period.
  const level = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".block")].every((block) => {
        const period = String(parseInt(block.style.gridRow) / 2);
        const row = [...document.querySelectorAll(".base .at")].find(
          (x) =>
            x.querySelector(".period")?.title === "Period " + period,
        );
        const gap =
          block.getBoundingClientRect().top - row.getBoundingClientRect().top;
        return Math.abs(gap) < 5;
      }),
    );
  assert(await level());
  // The class says its clock time, then its periods, and one press on it in the
  // list takes it out of the week or puts it in.
  const row = page.locator("#results .classRow.on").first();
  assert.match(
    await row.innerText(),
    /\d\d:\d\d–\d\d:\d\d\s+第\d+(–\d+)?节/,
  );
  const id = await row.getAttribute("data-take");
  const its = page.locator(
    `#grid .block[data-code="${JSON.parse(readFileSync("web/pilot.json")).courses[id].code}"]`,
  );
  const shown = await its.count();
  assert(shown > 0);
  await row.locator(".meet").first().click();
  assert.equal(await its.count(), 0);
  await page.locator(`#results [data-take="${id}"]`).first().click();
  assert.equal(await its.count(), shown);
  assert((await page.locator("#priorities").innerText()).includes("1/2"));
  await page.locator("#edurecBtn").click();
  assert((await page.locator("#edurec").innerText()).includes("CS2105"));
  await page.locator("#close").click();
  await page.locator("#credits").click();
  assert((await page.locator("#forecast").innerText()).includes("5 NUS units"));
  await page.locator('[data-credit="ECON3028M"]').fill("4");
  assert((await page.locator("#forecast").innerText()).includes("4 NUS units"));
  await page.locator("#calc button").click();
  await page.reload();
  await page.locator("#credits").waitFor();
  assert((await page.locator("#credits").innerText()).includes("4 NUS units"));
  await page.screenshot({ path: "scratch/planner.png" });
  // Cook schedules. A must-have is starred there too.
  // A student's own colour shows on the course and its blocks at once, and stays.
  {
    const colours = () =>
      page.evaluate(() => {
        const of = (el) => getComputedStyle(el).backgroundColor;
        const card = document.querySelector(".pick");
        const look = [...card.classList].find((x) => x.startsWith("of-"));
        return [card, ...document.querySelectorAll("#grid ." + look)].map(of);
      });
    const before = await colours();
    await page.locator("[data-paint]").first().click();
    await page.locator('#paint [data-colour="#ffb3d1"]').click();
    assert.deepEqual([...new Set(await colours())], ["rgb(255, 179, 209)"]);
    await page.locator("[data-uncolour]").click();
    assert.deepEqual(await colours(), before);
    await page.locator('#paint input[type="color"]').fill("#22304f");
    await page.keyboard.press("Escape");
    assert(!(await page.locator("#paint").isVisible()));
    await page.reload();
    await page.locator(".pick").first().waitFor();
    assert.deepEqual([...new Set(await colours())], ["rgb(34, 48, 79)"]);
  }
  // Saving a course for later and starring it as a must-have never set each other.
  const kept = () =>
    page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("crossing-"));
      const { short, locked } = JSON.parse(localStorage.getItem(key));
      return { short, locked };
    });
  const start = await kept();
  await page.locator("#draft .pick [data-open]").first().click();
  const both = page.locator("dialog .keeps");
  await both.locator("[data-save]").click();
  const saved = await kept();
  assert.notDeepEqual(saved.short, start.short);
  assert.deepEqual(saved.locked, start.locked);
  await both.locator("[data-hold]").click();
  assert.deepEqual((await kept()).short, saved.short);
  assert.notDeepEqual((await kept()).locked, start.locked);
  await both.locator("[data-hold]").click();
  await both.locator("[data-save]").click();
  assert.deepEqual(await kept(), start);
  await page.locator("#close").click();
  await page.locator("[data-hold]").first().click();
  assert.equal(
    await page.locator("[data-hold]").first().getAttribute("aria-pressed"),
    "true",
  );
  await page.locator("#build").click();
  const weeks = page.locator("[data-cook=open]");
  await weeks.first().waitFor();
  const own = page.locator("#cookMine .cookRow");
  assert.equal(
    await own.first().locator(".must").getAttribute("aria-pressed"),
    "true",
  );
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  // One press undoes a choice that leaves nothing.
  for (const d of [0, 1, 2, 3, 4])
    await page.locator(`[data-cook=day][data-value="${d}"]`).click();
  await page.locator("[data-cook=loosen]").first().click();
  await weeks.first().waitFor();
  assert.equal(
    await page.locator("[data-cook=day][aria-pressed=true]").count(),
    4,
  );
  while (await page.locator("[data-cook=day][aria-pressed=true]").count())
    await page.locator("[data-cook=day][aria-pressed=true]").first().click();
  // A course's own page leads back here, with nothing lost.
  const rows = await own.count();
  await own.locator(".name").first().click();
  assert(await own.first().isVisible());
  await page.locator("#close").click();
  assert.equal(await own.count(), rows);
  await weeks.first().click();
  await page.locator("#cookBig .week .block").first().waitFor();
  await page.screenshot({ path: "scratch/cook.png" });
  await page.locator("#close").click();
  assert.equal(
    await page.evaluate(() => JSON.stringify(localStorage)),
    before,
    "nothing is saved until Save schedule",
  );
  await page.locator("#close").click();
  // It opens again after being closed, and a double-click presses nothing in it.
  await page.locator("#build").dblclick();
  await weeks.first().waitFor();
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
  await page.locator(".finderRow", { hasText: "10:00–12:25" }).waitFor();
  await page.locator("#clearFilters").click();
  await page.locator("#moreBtn").click();
  await page.locator("#deptSearch").fill("electrical");
  await page.locator('[data-dept="电气工程学院"]').click();
  await page.goBack();
  assert.equal(await count(), 1);
  await page.locator('[data-clear="department"]').click();
  await page.locator("#search").fill("CS2105");
  // The list waits a moment for the typing to stop.
  await page.waitForFunction(
    () => document.querySelectorAll(".finderRow").length === 4,
  );
  await page.locator("#search").fill("");
  await page.locator(".finderRow .link", { hasText: c.zh }).first().click();
  await page.screenshot({ path: "scratch/course.png" });
  await page.evaluate(() => (window.print = () => {}));
  await page.locator("#pdf").click();
  await page.emulateMedia({ media: "print" });
  const text = await page.locator("body").innerText();
  assert(
    !/PRIVATE|My schedule|Weekly timetable|EC3343/.test(text) &&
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
  await page.locator('#views [data-view="week"]').click();
  await page.locator('#views [data-view="courses"]').click();
  assert((await page.evaluate(() => scrollY)) > 1000);
  await page.locator('#views [data-view="courses"]').click();
  assert.equal(await page.evaluate(() => scrollY), 0);
  await page.locator('[data-save="0"]').click();
  await page.locator('[data-scope="short"]').click();
  assert.equal(await page.locator(".finderRow").count(), 1);
  await page.locator('#views [data-view="week"]').click();
  // The units show near the top, not only after every course.
  assert((await page.locator("#credits").boundingBox()).y < 500);
  await menu("copy");
  // A double-click counts once, and a removed course can be put back.
  await page.locator("#draft .pick > .tools [data-toggle]").first().dblclick();
  await page.locator("#toast button").click();
  assert.equal(await page.locator(".block").count(), 1);
  assert(await level());
  await menu("editPlan");
  await page.goBack();
  assert(!(await page.locator("dialog").first().isVisible()));
  assert.equal(await page.locator(".block").count(), 1);
  await page.locator("#draft .pick > .tools [data-toggle]").first().click();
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
    await page.evaluate(() =>
      [...document.querySelectorAll("dialog[open]")].every(
        (x) => x.scrollWidth <= x.clientWidth,
      ),
    ),
  );
  await page.locator("#modClose").click();
  await page.locator("#close").click();
  await page.locator('#results [data-open="0"]').first().click();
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
