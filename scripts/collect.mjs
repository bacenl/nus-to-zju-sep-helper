// Collects ZJU courses, classes and course descriptions with direct read-only requests.
// It always works on the term the portal currently has open. See docs/update-courses.md.
//
//   node scripts/collect.mjs --limit 20   try a spread of 20 courses
//   node scripts/collect.mjs              collect everything, or resume an unfinished run
//   node scripts/collect.mjs --fresh      collect the same term again from the start
//   node scripts/collect.mjs --bridge     use an already signed-in Playwright window (see bridge())
//
// Output goes to course-data/, which ignores itself in Git. No cookies, passwords or
// personal selection status are written there.
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { pathToFileURL } from "node:url";

const ORIGIN = "https://zdbk.zju.edu.cn";
const DIR = "course-data";
const GAP = 1000; // ms between requests
const MAX_ROWS = 50; // the portal's search cap

// The only portal pages this script may touch. Enrol, drop and reorder are not here.
const PAGES = {
  index: ["GET", "/jwglxt/xsxk/zzxkghb_cxZzxkGhbIndex.html"],
  tab: ["POST", "/jwglxt/xsxk/zzxkghb_cxZzxkGhbKcList.html"],
  search: ["POST", "/jwglxt/xsxk/zzxkghb_cxZzxkGhbDdkcList.html"],
  classes: ["POST", "/jwglxt/xsxk/zzxkghb_cxZzxkGhbJxbList.html"],
  details: ["GET", "/jwglxt/xkjjsc/kcjjck_cxXkjjPage.html"],
};

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export class SignedOut extends Error {}

// Named entities the course editor writes. Anything else is left as it was.
const NAMED = Object.fromEntries(
  (
    `lt:< gt:> amp:& quot:" apos:' mdash:— ndash:– hellip:… middot:· bull:• ` +
    `ldquo:“ rdquo:” lsquo:‘ rsquo:’ laquo:« raquo:» sect:§ para:¶ deg:° ` +
    `times:× divide:÷ plusmn:± minus:− le:≤ ge:≥ ne:≠ asymp:≈ equiv:≡ infin:∞ ` +
    `sum:∑ prod:∏ int:∫ radic:√ part:∂ nabla:∇ isin:∈ cap:∩ cup:∪ sub:⊂ sup:⊃ ` +
    `forall:∀ exist:∃ empty:∅ and:∧ or:∨ not:¬ ang:∠ perp:⊥ sim:∼ prop:∝ ` +
    `larr:← uarr:↑ rarr:→ darr:↓ harr:↔ rArr:⇒ lArr:⇐ hArr:⇔ permil:‰ prime:′ ` +
    `Prime:″ copy:© reg:® trade:™ euro:€ pound:£ yen:¥ cent:¢ micro:µ ordm:º ` +
    `sup1:¹ sup2:² sup3:³ frac12:½ frac14:¼ frac34:¾ loz:◊ dagger:† lowast:∗ ` +
    `alpha:α beta:β gamma:γ delta:δ epsilon:ε zeta:ζ eta:η theta:θ iota:ι ` +
    `kappa:κ lambda:λ mu:μ nu:ν xi:ξ omicron:ο pi:π rho:ρ sigma:σ sigmaf:ς ` +
    `tau:τ upsilon:υ phi:φ chi:χ psi:ψ omega:ω Gamma:Γ Delta:Δ Theta:Θ ` +
    `Lambda:Λ Xi:Ξ Pi:Π Sigma:Σ Phi:Φ Psi:Ψ Omega:Ω agrave:à aacute:á ` +
    `acirc:â atilde:ã auml:ä aring:å aelig:æ ccedil:ç egrave:è eacute:é ` +
    `ecirc:ê euml:ë igrave:ì iacute:í icirc:î iuml:ï ntilde:ñ ograve:ò ` +
    `oacute:ó ocirc:ô otilde:õ ouml:ö oslash:ø ugrave:ù uacute:ú ucirc:û ` +
    `Oslash:Ø Iota:Ι cong:≅ uml:¨ uuml:ü yacute:ý szlig:ß Eacute:É Ouml:Ö Uuml:Ü Auml:Ä Ccedil:Ç`
  )
    .split(" ")
    .map((x) => [x.slice(0, x.indexOf(":")), x.slice(x.indexOf(":") + 1)]),
);
Object.assign(NAMED, { nbsp: " ", ensp: " ", emsp: " ", thinsp: " " });
Object.assign(NAMED, { zwnj: "", zwj: "", shy: "", lrm: "", rlm: "" });
export function decode(s) {
  return s.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+\d*));/gi, (all, d, h, n) =>
    d || h
      ? String.fromCodePoint(d ? Number(d) : parseInt(h, 16))
      : (NAMED[n] ?? all),
  );
}
export function plain(html) {
  return decode(
    html
      .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d|table)>/gi, "\n")
      .replace(/<\/t[dh]>/gi, "\t")
      .replace(/<!--[\s\S]*?-->|<[^>]+>/g, ""),
  )
    .split(/\r?\n/)
    .map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

export function parseDetails(page) {
  const wrapped = page.match(/name="xkjjHtml"[^>]*?value="([^"]*)"/);
  if (!wrapped) throw Error("Unexpected details page");
  const html = decode(wrapped[1]);
  const span = (id) =>
    plain(
      html.match(
        new RegExp(`<span[^>]*id="${id}"[^>]*>([\\s\\S]*?)</span>`),
      )?.[1] ?? "",
    );
  // A textarea holds plain text, so keep its line breaks and do not strip tags.
  const area = (name) =>
    decode(
      html.match(
        new RegExp(`<textarea[^>]*name="${name}"[^>]*>([\\s\\S]*?)</textarea>`),
      )?.[1] ?? "",
    ).trim();
  const after = (label, next) => {
    const start = html.search(new RegExp(`<td[^>]*>\\s*${label}\\s*</td>`));
    if (start < 0) return "";
    const rest = html.slice(html.indexOf("</td>", start) + 5);
    const end = next
      ? rest.search(new RegExp(`<td[^>]*>\\s*${next}\\s*</td>`))
      : -1;
    return plain(end < 0 ? rest : rest.slice(0, end));
  };
  return {
    code: span("kcdm"),
    zh: span("kczwmc"),
    en: span("kcywmc"),
    department: span("kkxy"),
    credits: span("xf"),
    weeklyHours: span("zxs"),
    category: span("kcgs"),
    prerequisites: span("yxyq"),
    summaryZh: area("kcjj"),
    summaryEn: area("ywkcjj"),
    syllabusZh: after("教学大纲", "英文课程简介"),
    syllabusEn: after("英文教学大纲"),
  };
}

const text = (s) => (s == null || s === "--" ? "" : plain(String(s)));
export function pickClass(r) {
  return {
    // r.xkkh is left out because it contains the teacher's staff number.
    teacher: text(r.jsxm),
    term: text(r.xxq),
    time: text(r.sksj),
    room: text(r.skdd),
    exam: text(r.kssj),
    places: text(r.rs),
    textbook: text(r.jcmc),
    teachingMode: text(r.jxfs),
    format: text(r.skxs),
    audience: text(r.mxdx),
    international: text(r.gjhkc),
  };
}
export function pickCourse(r) {
  const [requires, credits, weeklyHours] = (r.kcxx || "").split("~");
  return {
    code: r.kcdm,
    old: r.xskcdm?.match(/[（(]([^）)]+)[）)]/)?.[1] ?? "",
    zh: r.kcmc,
    credits,
    weeklyHours,
    requires: requires === "1",
    type: text(r.kclb).replace(/^-$/, ""),
    group: text(r.kcgs).replace(/^-$/, ""),
    tag: text(r.kcbs).replace(/^-$/, ""),
    department: text(r.kkxy),
    term: text(r.xxq),
    key: r.xkkh,
  };
}

// Search by code prefix, splitting any group that reaches the cap. After the known
// children of a group, one "none of those" query finds children not seen before.
export async function sweep(query, known) {
  const incomplete = [];
  const children = (pre) => {
    const s = new Set();
    for (const code of known.keys())
      if (code.startsWith(pre) && code.length > pre.length)
        s.add(code.slice(0, pre.length + 1));
    return s;
  };
  const ask = async (conditions) => {
    const rows = await query(conditions);
    for (const r of rows) known.set(r.kcdm, r);
    return rows;
  };
  async function visit(pre) {
    const self = pre ? [["leftlike", pre]] : [];
    if (pre && (await ask(self)).length < MAX_ROWS) return;
    const done = new Set();
    for (;;) {
      for (const c of children(pre))
        if (!done.has(c)) {
          done.add(c);
          await visit(c);
        }
      const rest = await ask([
        ...self,
        ...[...done].map((c) => ["notleftlike", c]),
      ]);
      if ([...children(pre)].some((c) => !done.has(c))) continue;
      if (rest.length >= MAX_ROWS) incomplete.push(pre);
      return;
    }
  }
  await visit("");
  return incomplete;
}

export function portal(send, wait = pause) {
  let last = 0;
  return async (page, params = {}) => {
    const [method, path] = PAGES[page];
    for (let attempt = 1; ; attempt++) {
      await wait(Math.max(0, last + GAP - Date.now()));
      last = Date.now();
      let r;
      try {
        r = await send({ method, path, params });
      } catch (err) {
        r = { status: 0, body: String(err.message) };
      }
      if (
        (r.status >= 300 && r.status < 400) ||
        /login_slogin|cas\/login/.test(r.body.slice(0, 3000))
      )
        throw new SignedOut("ZJU signed this session out");
      if (r.status === 200) return r.body;
      if ([401, 403, 429].includes(r.status))
        throw Error("The portal refused a request with status " + r.status);
      // No answer at all means the connection dropped. Closing the window would
      // lose the login, so wait up to an hour for the connection to come back.
      if (attempt === (r.status ? 4 : 60))
        throw Error(`Request to ${page} failed with status ${r.status}`);
      if (!r.status && attempt === 4)
        console.warn("No connection to ZJU. Still trying.");
      await wait(Math.min(5000 * attempt, 60000));
    }
  };
}
const rows = (body) => {
  const data = JSON.parse(body.trim() || "[]");
  if (data !== null && !Array.isArray(data)) throw Error("Unexpected JSON");
  return data || [];
};

// The course selection page names the open term and holds the category tabs.
export function readTerm(page) {
  const tag = (id) =>
    page.match(new RegExp(`<input[^>]*\\bid=["']${id}["'][^>]*>`))?.[0] ?? "";
  const attr = (html, name) =>
    decode(
      html.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`))?.[1] ?? "",
    );
  const [xn, xq, nj, zydm] = ["xn", "xq", "nj", "zydm"].map((id) =>
    attr(tag(id), "value"),
  );
  if (!/^\d{4}-\d{4}$/.test(xn) || !xq)
    throw Error("Could not read the term. Is course selection open?");
  const tabs = new Map();

  // Each tab is an li around a categroyClick link (the portal's own spelling).
  for (const [, li, dl, lx] of page.matchAll(
    /<li([^>]*)>(?:(?!<li)[\s\S])*?categroyClick\(this,\s*'(\w+)',\s*'(\w+)'\)/g,
  )) {
    // Search, other majors' form, graduate link and resits are not plain lists.
    if (["xk_9", "xk_1_1", "iconyjsxk", "xk_7"].includes(dl)) continue;
    const xkmc =
      dl === "Z" ? "竺可桢学院课程" : attr(li, "kclbmc") || attr(li, "title");
    const kcbs = attr(li, "kcbs");
    tabs.set([dl, xkmc, kcbs].join(), { dl, lx, xkmc, kcbs });
  }
  return { xn, xq, nj, zydm, tabs: [...tabs.values()] };
}

async function listCourses(get, { xn, xq, nj, zydm, tabs }) {
  const xnxq = `(${xn}-${xq})-`;
  const known = new Map();
  // Category tabs have no result cap.
  for (const { dl, lx, xkmc, kcbs } of tabs)
    for (let from = 1; ; from += 1000) {
      const found = rows(
        await get("tab", {
          dl,
          lx,
          xkmc,
          kcbs,
          nj,
          xn,
          xq,
          zydm,
          jxjhh: dl === "xk_6" ? xn.slice(0, 4) + "cx01" : nj + zydm,
          xnxq,
          kspage: from,
          jspage: from + 999,
        }),
      );
      for (const r of found) known.set(r.kcdm, r);
      if (found.length < 1000) break;
    }
  const fromTabs = known.size;
  console.log(`${tabs.length} category tabs gave ${fromTabs} courses`);

  let searches = 0;
  const incomplete = await sweep(async (conditions) => {
    if (++searches > 1500) throw Error("Too many searches. Stopping.");
    if (searches % 50 === 0) console.log(`${searches} searches`);
    const form = { xnxq, cx_ylcx: "0", kspage: 1, jspage: MAX_ROWS };
    if (conditions.length > 1) form.cx_zbgx = "and";
    conditions.forEach(([relation, value], i) => {
      form[`cxtjList[${i}].cxlb`] = "kcdm";
      form[`cxtjList[${i}].cxgx`] = relation;
      form[`cxtjList[${i}].cxnr`] = value;
    });
    return rows(await get("search", form));
  }, known);
  known.delete("00000000"); // placeholder row for the English requirement
  return {
    year: xn,
    semester: xq,
    date: new Date().toISOString(),
    fromTabs,
    searches,
    incomplete,
    courses: [...known.values()]
      .map(pickCourse)
      .sort((a, b) => a.code.localeCompare(b.code)),
  };
}

async function collectCourse(get, { year: xn, semester: xq }, c) {
  const classes = rows(
    await get("classes", {
      dl: "xk_9",
      xn,
      xq,
      kcdm: c.code,
      xkkh: c.key,
      ylxs: "0",
      xnxq: `(${xn}-${xq})-`,
      cx_ylcx: "0",
      "cxtjList[0].cxlb": "kcdm",
      "cxtjList[0].cxgx": "equal",
      "cxtjList[0].cxnr": c.code,
    }),
  );
  if (classes.some((r) => !r.xkkh?.includes(c.code)))
    throw Error("Classes belong to another course");
  const details = parseDetails(
    await get("details", { xkjjid: c.code, htmlType: "kcjj" }),
  );
  // Some courses have no description page. Keep the classes and say so.
  const described = details.code === c.code;
  if (details.code && !described) throw Error("Details of another course");
  return {
    ...c,
    classes: classes.map(pickClass),
    details: described ? details : null,
    collected: new Date().toISOString(),
  };
}

// A temporary Chrome window. The login is gone once it closes.
async function ownWindow() {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel: "chrome", headless: false });
  const ctx = await browser.newContext({ acceptDownloads: false });
  const page = await ctx.newPage();
  await page.goto(ORIGIN + "/", { waitUntil: "domcontentloaded" });
  console.log("Sign in to ZJU in the Chrome window. Waiting up to 10 minutes.");
  const home = ORIGIN + "/jwglxt/xtgl/index_initMenu.html";
  for (let n = 0; !ctx.pages().some((p) => p.url().startsWith(home)); n++) {
    if (n === 600 || !browser.isConnected()) {
      await browser.close();
      throw Error("Nobody signed in");
    }
    await pause(1000);
  }
  console.log("Signed in. Keep the window open.");
  return {
    send: async ({ method, path, params }) => {
      const r = await ctx.request.fetch(ORIGIN + path, {
        method,
        ...(method === "GET" ? { params } : { form: params }),
        maxRedirects: 0,
        timeout: 30000,
      });
      const out = { status: r.status(), body: await r.text() };
      await r.dispose();
      return out;
    },
    close: () => browser.close(),
  };
}

// Relay through a Playwright window someone else controls and is signed in to.
// Run the generated course-data/bridge.js there. It only accepts the PAGES above,
// and the login stays inside that browser.
async function bridge() {
  const token = randomBytes(24).toString("hex");
  const queue = [];
  const pending = new Map();
  let idle,
    id = 0,
    closed = false;
  const hand = () => {
    if (idle && (queue.length || closed)) {
      idle.end(JSON.stringify(queue.shift() ?? { stop: true }));
      idle = null;
    }
  };
  const server = createServer(async (req, res) => {
    if (req.method !== "POST" || req.headers["x-token"] !== token)
      return res.writeHead(403).end();
    const parts = [];
    for await (const p of req) parts.push(p);
    const done = JSON.parse(Buffer.concat(parts).toString() || "{}");
    pending.get(done.id)?.(done);
    pending.delete(done.id);
    idle = res;
    hand();
  });
  server.requestTimeout = 0;
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  writeFileSync(
    DIR + "/bridge.js",
    `async (page) => {
  const allowed = ${JSON.stringify(Object.values(PAGES))};
  const request = page.context().request;
  (async () => {
    let done = {};
    for (;;) {
      const r = await request.post("http://127.0.0.1:${server.address().port}/", { headers: { "x-token": "${token}" }, data: done, timeout: 0 });
      const job = await r.json();
      await r.dispose();
      if (job.stop) return;
      done = { id: job.id, status: 0, body: "" };
      try {
        if (!allowed.some(([m, p]) => m === job.method && p === job.path)) throw Error("Not allowed");
        const x = await request.fetch("${ORIGIN}" + job.path, { method: job.method, ...(job.method === "GET" ? { params: job.params } : { form: job.params }), maxRedirects: 0, timeout: 30000 });
        done.status = x.status();
        done.body = await x.text();
        await x.dispose();
      } catch (err) { done.body = String(err.message).slice(0, 200); }
    }
  })().catch(() => {});
  return "bridge started";
}
`,
  );
  console.log("Waiting for course-data/bridge.js to run in the browser");
  return {
    send: (job) =>
      new Promise((resolve) => {
        pending.set(++id, resolve);
        queue.push({ ...job, id });
        hand();
      }),
    close: async () => {
      closed = true;
      hand();
      await pause(200);
      server.closeAllConnections();
      server.close();
    },
  };
}

async function main(args) {
  const at = args.indexOf("--limit");
  const limit = at < 0 ? Infinity : Number(args[at + 1]);
  if (!(limit >= 1)) throw Error("Use --limit with a number");
  mkdirSync(DIR, { recursive: true });
  writeFileSync(DIR + "/.gitignore", "*\n");
  const save = (name, data) => {
    writeFileSync(`${DIR}/${name}.tmp`, JSON.stringify(data, null, 1));
    renameSync(`${DIR}/${name}.tmp`, `${DIR}/${name}`);
  };
  const link = await (args.includes("--bridge") ? bridge() : ownWindow());
  const get = portal(link.send);
  try {
    const term = readTerm(
      await get("index", { gnmkdm: "N253530", layout: "default" }),
    );
    const name = `${term.xn}-${term.xq}`;
    const log = `${DIR}/${name}.jsonl`;
    const listFile = `${DIR}/${name}.list.json`;
    if (args.includes("--fresh"))
      for (const file of [log, listFile])
        if (existsSync(file)) renameSync(file, file + ".previous");
    let list;
    if (existsSync(listFile)) list = JSON.parse(readFileSync(listFile, "utf8"));
    else {
      list = await listCourses(get, term);
      if (!list.courses.length) throw Error("The portal listed no courses");
      save(`${name}.list.json`, list);
    }
    console.log(
      `${list.courses.length} courses in ${list.year} semester ${list.semester}`,
    );
    if (list.incomplete.length)
      console.warn("Prefixes that may be incomplete:", list.incomplete);

    // One line per finished course, so a stopped run loses at most one course.
    const finished = new Map();
    if (existsSync(log))
      for (const line of readFileSync(log, "utf8").split("\n")) {
        try {
          const c = JSON.parse(line);
          finished.set(c.code, c);
        } catch {} // blank or cut-off last line
      }
    if (finished.size) appendFileSync(log, "\n");
    let todo = list.courses.filter((c) => !finished.has(c.code));
    if (todo.length > limit) {
      const step = todo.length / limit;
      todo = Array.from(
        { length: limit },
        (_, i) => todo[Math.floor(i * step)],
      );
    }
    const failed = [];
    let streak = 0;
    for (const [i, c] of todo.entries()) {
      try {
        const course = await collectCourse(get, list, c);
        appendFileSync(log, JSON.stringify(course) + "\n");
        finished.set(c.code, course);
        streak = 0;
      } catch (err) {
        if (err instanceof SignedOut || ++streak === 5) throw err;
        failed.push({ code: c.code, zh: c.zh, error: err.message });
        console.warn("Skipped", c.code, err.message);
      }
      if ((i + 1) % 25 === 0 || i + 1 === todo.length)
        console.log(`${i + 1}/${todo.length} this run, ${finished.size} saved`);
    }
    save("failed.json", failed);
    save("catalogue.json", {
      year: list.year,
      semester: list.semester,
      date: new Date().toISOString(),
      total: list.courses.length,
      courses: [...finished.values()].sort((a, b) =>
        a.code.localeCompare(b.code),
      ),
    });
    console.log(
      `Done. ${finished.size} of ${list.courses.length} saved, ${failed.length} skipped`,
    );
  } catch (err) {
    console.error(err.message);
    console.error("Finished courses are saved. Run again to resume.");
    process.exitCode = 1;
  } finally {
    await link.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  await main(process.argv.slice(2));
