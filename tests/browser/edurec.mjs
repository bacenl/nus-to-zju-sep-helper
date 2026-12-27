// The EduRec helper in a real browser, with the shared course list and a few made-up
// NUS modules. Saves scratch/edurec-top.png and scratch/edurec-phone.png to look at.
import { chromium } from "./agreed.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1320, height: 900 },
  });
  let page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const rule =
    "If undertaking an Undergraduate Degree THEN ( must have completed 1 of CS2040/CS2040S at a grade of at least D)";
  const courses = [
    { code: "CS2040S", title: "Data Structures and Algorithms", units: "4" },
    {
      code: "CS2105",
      title: "Introduction to Computer Networks",
      units: "4",
      prerequisite: rule,
    },
    {
      code: "CS4248",
      title: "Natural Language Processing",
      units: "4",
      prerequisite: rule.replace("CS2040/CS2040S", "CS3243"),
    },
  ];
  const serve = (route) => {
    const name =
      new URL(route.request().url()).pathname.slice(1) || "index.html";
    if (name === "nus.json")
      return route.fulfill({ json: { year: "2026-2027", courses } });
    if (name.endsWith("local.json") || !existsSync("web/" + name))
      return route.fulfill({ status: 404 });
    return route.fulfill({
      body: readFileSync("web/" + name),
      contentType: types[name.split(".").pop()] || "application/json",
    });
  };
  await context.route("http://planner.test/**", serve);
  // One course for the whole semester with weightages, and one for 夏 only.
  await context.addInitScript(() => {
    // Clipboard access differs between computers, so record what is copied.
    window.copied = [];
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (x) => void window.copied.push(x) },
    });
    if (localStorage.setup) return;
    localStorage.setup = "finished";
    localStorage.completed = "CS2040S";
    localStorage.nusProfile = JSON.stringify({
      about: {
        year: "Year 3",
        faculty: "Computing",
        degrees: ["Computer Science"],
      },
    });
    localStorage["crossing-2026-2027春夏-local"] = JSON.stringify({
      picked: { CS3100M: 0 },
      // The second course is only in the other plan.
      plans: [{ CS3100M: 0 }, { "04190080": 0 }],
      names: ["Plan 1", "Plan 2"],
      notes: {},
      maps: { CS3100M: ["CS2105"] },
      times: {},
    });
  });
  await page.goto("http://planner.test/");
  await page.locator("#edurecBtn").click();
  let helper = page.locator("#edurec");
  await helper.waitFor();
  // Nothing is chosen yet, so both sides wait. A mapping in the plan is one press.
  assert(await page.locator("#mapSave").isDisabled());
  assert((await helper.innerText()).includes("Schedule 2"));
  await page.screenshot({ path: "scratch/edurec-start.png" });
  // Its form opens over the list, which stays as it was.
  const list = await helper.innerHTML();
  await page.locator('[data-map="0"]').click();
  let form = page.locator("#edurecForm");
  await form.waitFor();
  assert.equal(await helper.innerHTML(), list);
  const shut = async () => {
    await page.locator("#close").click();
    await form.waitFor({ state: "detached" });
    assert(await helper.isVisible());
  };
  const copy = async (label) => {
    await form
      .getByRole("button", { name: "Copy " + label, exact: true })
      .click();
    return page.evaluate(() => window.copied.at(-1));
  };
  await page.screenshot({ path: "scratch/edurec-top.png" });
  assert.equal(await copy("Subject"), "CS");
  assert.equal(await copy("Course Nbr"), "3100M");
  assert.equal(await copy("Units/Credits"), "4.00");
  assert.equal(await copy("Course Catalog Nbr"), "2105");
  assert.equal(await copy("Lecture"), "3.00");
  assert.equal(await copy("Practicals/Lab"), "2.00");
  assert.equal(await copy("Exam"), "55.00");
  assert.equal(await copy("Weeks of Instruction"), "16");
  assert.match(await copy("Course Synopsis"), /compiler/i);
  assert.match(
    await copy("prerequisite courses passed"),
    /^Completed before my exchange starts: CS2040S Data Structures and Algorithms\./,
  );
  assert((await form.innerText()).includes("only a guess"));
  assert((await form.innerText()).includes("One to One"));
  await page.locator("dialog[open]").last().evaluate((x) => x.scrollTo(0, 9999));
  await page.screenshot({ path: "scratch/edurec-end.png" });

  // A second attempt: another course, an unmet prerequisite and no weightages.
  await shut();
  await page.locator('[data-in="04190080"]').click();
  await page.locator("#mapNus").fill("cs4248");
  await page.screenshot({ path: "scratch/edurec-add.png" });
  await page.locator('[data-in="CS4248"]').click();
  await page.locator("#mapSave").click();
  assert.equal(await copy("Weeks of Instruction"), "8");
  assert.equal(await copy("Lecture"), "4.00");
  const text = await form.innerText();
  assert(text.includes("You're missing some of CS4248's prerequisites"));
  assert(
    text.includes("not found") && text.includes("no letters in this code"),
  );
  // What the student writes about prerequisites stays.
  await page.locator("#mapPassed").fill("Taking CS3243 now");
  await page.locator("#mapPassed").blur();
  await page.reload();
  assert.match(await page.locator("#edurecBtn").innerText(), /\(2\)/);
  await page.locator("#edurecBtn").click();
  await page.locator('[data-map="1"]').click();
  assert.equal(
    await page.locator("#mapPassed").inputValue(),
    "Taking CS3243 now",
  );

  // The student records what NUS decided. It shows in the list and stays after a reload
  // and after the page is closed, without a date, even one saved by an older version.
  await shut();
  await page.locator('[data-map="0"]').click();
  await page.locator("#mapStage").selectOption("approved");
  assert.equal(await form.locator('input[type="date"]').count(), 0);
  await shut();
  assert.match(await page.locator('[data-map="0"]').innerText(), /Approved/);
  const approved = async () => {
    await page.locator("#edurecBtn").click();
    assert.match(await page.locator('[data-map="0"]').innerText(), /Approved/);
  };
  await page.reload();
  await approved();
  await page.close();
  page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://planner.test/");
  helper = page.locator("#edurec");
  form = page.locator("#edurecForm");
  await approved();
  // Nothing the app saved itself may look damaged to it.
  assert.deepEqual(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((x) => x.startsWith("damaged-")),
    ),
    [],
  );
  await page.evaluate(() => {
    const key = "crossing-2026-2027春夏-local",
      state = JSON.parse(localStorage[key]);
    for (const x of Object.values(state.progress)) x.date = "2027-01-09";
    localStorage[key] = JSON.stringify(state);
  });
  await page.reload();
  await page.locator("#edurecBtn").click();
  assert.match(await page.locator('[data-map="0"]').innerText(), /Approved/);
  assert(!(await helper.innerText()).includes("2027"));
  await page.locator('[data-map="1"]').click();
  assert.equal(await page.locator("#mapStage").inputValue(), "");

  // Two ZJU courses for one module is allowed, with a word for Computing students.
  await shut();
  await page.locator('[data-in="04190080"]').click();
  await page.locator('[data-more="zju"]').click();
  await page.locator('[data-in="CS3100M"]').click();
  await page.locator("#mapNus").fill("CS2105");
  await page.locator('[data-in="CS2105"]').click();
  assert.equal(await page.locator('[data-more="nus"]').count(), 0);
  await page.getByText("one-to-one mappings only").waitFor();
  await page.locator("#mapSave").click();
  await page.getByText("Many to One").waitFor();
  await page.locator('[data-part="1"]').click();
  assert.equal(await copy("Subject"), "CS");
  await shut();
  await page.locator("[data-unmap]").last().click();
  assert.equal(await page.locator("[data-map]").count(), 2);

  // The outline prints on its own, and the helper comes back afterwards.
  await page.locator('[data-map="0"]').click();
  await page.evaluate(() => {
    window.print = () => {
      window.printed =
        document.querySelector("#printout").innerText ||
        document.querySelector("#printout").textContent;
      dispatchEvent(new Event("afterprint"));
    };
  });
  await page.locator("#mapPdf").click();
  assert((await page.evaluate(() => window.printed)).includes("CS3100M"));
  // The same details as a Word file in ZJU's layout, and an email for the official one.
  const [word] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#mapWord").click(),
  ]);
  assert.match(word.suggestedFilename(), /^CS3100M.*\.docx$/);
  await word.saveAs("scratch/syllabus.docx");
  assert(readFileSync("scratch/syllabus.docx").includes("课程教学大纲"));
  assert.match(
    await form.locator('a[href^="mailto:"]').getAttribute("href"),
    /CS3100M/,
  );
  assert(await form.isVisible());

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("dialog[open]").last().evaluate((x) => x.scrollTo(0, 0));
  assert(
    await page.evaluate(() => {
      const d = [...document.querySelectorAll("dialog[open]")].at(-1);
      return d.scrollWidth <= d.clientWidth;
    }),
    "The helper scrolls sideways on a phone",
  );
  await page.screenshot({ path: "scratch/edurec-phone.png" });
  await form.locator(".guess").evaluate((x) => x.scrollIntoView());
  await page.screenshot({ path: "scratch/edurec-phone2.png" });

  await shut();
  await page.screenshot({ path: "scratch/edurec-phone3.png" });

  // With an empty profile and no plans, both sides can still be searched.
  const empty = await (
    await browser.newContext({ viewport: { width: 1320, height: 900 } })
  ).newPage();
  empty.setDefaultTimeout(8000);
  empty.on("pageerror", (e) => errors.push(e.message));
  await empty.route("http://planner.test/**", serve);
  await empty.addInitScript(() => (localStorage.setup = "finished"));
  await empty.goto("http://planner.test/");
  await empty.locator("#edurecBtn").click();
  await empty.getByText("Nothing in your schedules yet").waitFor();
  await empty.screenshot({ path: "scratch/edurec-empty.png" });
  await empty.locator("#mapZju").fill("zzzzqqq");
  await empty.getByText("No ZJU course matches").waitFor();
  await empty.locator("#mapZju").fill("CS3100M");
  await empty.locator("#mapZju").press("Enter");
  await empty.locator("#mapNus").fill("networks");
  await empty.screenshot({ path: "scratch/edurec-search.png" });
  await empty.locator('[data-in="CS2105"]').click();
  await empty.screenshot({ path: "scratch/edurec-both.png" });
  await empty.locator("#mapSave").click();
  await empty.getByText("Partner University Course").waitFor();
  // The student's plans and Want to map stay as they were.
  const saved = await empty.evaluate(() => ({
    plan: JSON.parse(localStorage["crossing-2026-2027春夏-local"]),
  }));
  assert.deepEqual(saved.plan.plans, [{}]);
  assert.deepEqual(saved.plan.maps, {});
  assert.deepEqual(saved.plan.short, []);
  assert.equal(await empty.locator("#priorities").count(), 0);
  assert.deepEqual(errors, []);
  console.log("EduRec helper passed");
} finally {
  await browser.close();
}
