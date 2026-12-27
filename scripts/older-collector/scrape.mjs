import { merge, loadIndex, derive, direct } from "./ingest.mjs";
import { existsSync, readFileSync } from "node:fs";
import { capture } from "./outline.mjs";
import { chromium } from "playwright-core";
import { createInterface } from "node:readline/promises";
import { mkdirSync, writeFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { parseListing } from "../../web/core.mjs";
const args = process.argv.slice(2);
const indexPath = args.find((x) => x.startsWith("--index="))?.slice(8);
const cachedOnly = args.includes("--index-only");
const force = args.includes("--refresh");
const wanted = args
  .find((x) => x.startsWith("--codes="))
  ?.slice(8)
  .split(",");
const searches = indexPath
  ? [
      ...new Set(
        readFileSync(indexPath, "utf8")
          .split(/\r?\n/)
          .map((x) => x.trim())
          .filter((x) => x && !x.startsWith("#")),
      ),
    ]
  : [];
if (indexPath && (!searches.length || searches.length > 25))
  throw Error("Supply 1–25 literal Chinese title searches");
const limit = Number(
  process.argv.slice(2).find((x) => !x.startsWith("--")) || 5,
);
if (!Number.isInteger(limit) || limit < 1 || limit > 50)
  throw Error("Choose 1–50 courses");
mkdirSync("scratch", { recursive: true });
process.env.TMP = process.env.TEMP = resolve("scratch");
const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  downloadsPath: resolve("scratch"),
});
const rl = createInterface({ input: process.stdin, output: process.stdout });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const ctx = await browser.newContext({ acceptDownloads: false });
  const home = await ctx.newPage();
  await home.goto("https://zdbk.zju.edu.cn/", {
    waitUntil: "domcontentloaded",
  });
  await rl.question(
    "Sign in, open 自主选课 → 搜索引擎, run a search, then press Enter here. ",
  );
  const page = ctx
    .pages()
    .find((p) =>
      p.url().startsWith("https://zdbk.zju.edu.cn/jwglxt/xsxk/zzxkghb_"),
    );
  if (!page) throw Error("Open 自主选课 in its own tab.");
  const text = () => page.locator("body").innerText();
  const first = await text();
  const stamp = first.match(/(\d{4}-\d{4})\s*学年\s*([春夏秋冬、]+)\s*学期/);
  if (!stamp) throw Error("Could not identify semester");
  const [, year, season] = stamp,
    semester = season.replaceAll("、", "");
  const path = "web/local.json";
  const previous = existsSync(path) ? JSON.parse(readFileSync(path)) : null;
  let cached =
    previous?.year === year && previous.semester === semester
      ? previous.courses
      : [];
  if (previous && cached !== previous.courses && !args.includes("--new-term"))
    throw Error(
      "Archive web/local.json and use --new-term for a different semester.",
    );
  const store = (items) => {
    cached = merge(cached, items);
    if (!cached.length) return;
    writeFileSync(
      "scratch/catalogue.json",
      JSON.stringify(
        {
          year,
          semester,
          date: new Date().toISOString().slice(0, 10),
          courses: cached,
        },
        null,
        2,
      ),
    );
    renameSync("scratch/catalogue.json", path);
  };
  let template,
    remaining = limit;
  for (const query of searches.length ? searches : [null]) {
    const results = query ? await loadIndex(page, query) : parseListing(first);
    if (!results.length) {
      console.warn(query, "No matches");
      continue;
    }
    if (results.length >= 50)
      console.warn(query, "At search cap. Use narrower subject terms.");
    console.log(query || "Current page", results.length, "rows");
    store(results);
    if (cachedOnly) continue;
    const courses = results;
    const links = page.getByRole("link", { name: "展开关闭", exact: true });
    if (!courses.length || (await links.count()) !== results.length)
      throw Error(
        "Unexpected search layout. Check headings before continuing.",
      );
    for (const [i, c] of courses.entries()) {
      if (wanted && !wanted.includes(c.code)) continue;
      const saved = cached.find((x) => x.code === c.code);
      const needOutline =
        !args.includes("--sections-only") && (force || !saved?.outline);
      const needSections =
        !args.includes("--outlines-only") &&
        !c.sections.length &&
        (force || !saved?.sections.length);
      if (!needOutline && !needSections) continue;
      if (remaining <= 0) break;
      remaining--;
      console.log(c.code, c.zh);
      if (needSections) {
        await links
          .nth(i)
          .click({ timeout: 8000 })
          .catch(() => console.warn("Section expansion failed"));
        for (let n = 0; n < 10; n++) {
          await pause(650);
          const match = parseListing(await text()).find(
            (x) => x.code === c.code,
          );
          if (match?.sections.length) {
            c.sections = match.sections;
            break;
          }
        }
      }
      if (!c.sections.length) console.warn("No readable sections", c.code);
      store([c]);
      if (!needOutline) continue;
      await pause(1000);
      try {
        if (template) {
          c.outline = await direct(page, template(c.code), c);
          if (!c.outline) template = null;
        }
        if (!c.outline) {
          const urls = new Set();
          const track = (req) => {
            if (req.method() === "GET" && req.isNavigationRequest())
              urls.add(req.url());
          };
          page.on("request", track);
          try {
            c.outline = await capture(page, c, {
              onFrame: (url) => {
                if (args.includes("--direct") && urls.has(url))
                  template = derive(url, c);
              },
            });
          } finally {
            page.off("request", track);
          }
        }
        store([c]);
        console.log("Captured", c.outline.length, "characters");
      } catch (err) {
        console.warn(err.message);
        if (/login expired|Stop on portal/.test(err.message)) throw err;
      }
      if (
        ctx.pages().some((p) => p !== page && p !== home) ||
        (await page
          .locator(
            ".modal:visible,[role=dialog]:visible,.layui-layer:visible,.ui-dialog:visible",
          )
          .count()) ||
        !(await links.nth(i).isVisible())
      )
        await rl.question(
          "Close the detail panel or return to the results, then press Enter. ",
        );
    }
  }
  console.log(
    "Catalogue:",
    cached.length,
    "unique courses,",
    cached.filter((c) => c.outline).length,
    "outlines. Reload planner.",
  );
} finally {
  rl.close();
  await browser.close();
}
