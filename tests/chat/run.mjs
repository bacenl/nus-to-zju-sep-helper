// Asks the chat every question in cases.mjs, in the real page, and saves what
// the student would see. Someone or something has to play the AI:
//   node tests/chat/run.mjs --out scratch/chat/mine
//     Whoever runs it reads GET /next and answers with POST /answer. See README.md.
//   node tests/chat/run.mjs --out scratch/chat/gpt --relay http://127.0.0.1:4180
//     Uses the ChatGPT sign-in of an app that is already running there.
//   node tests/chat/run.mjs --out scratch/chat/page --live
//     Uses the real chat in web/config.json. Ask the maintainer first.
// --app folder of another copy, --part 0/4 one share, --only fun,ue-map
import { chromium } from "../browser/agreed.mjs";
import { spawn } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, request } from "node:http";
import { resolve } from "node:path";
import { makeShare, pack } from "../../web/share.mjs";
import { costOf } from "../../relay/chat.mjs";
import { cases } from "./cases.mjs";

const option = (name, or = "") => {
  const i = process.argv.indexOf("--" + name);
  return i < 0 ? or : process.argv[i + 1];
};
const out = resolve(option("out", "scratch/chat/run")),
  folder = resolve(option("app", ".")),
  relay = option("relay"),
  live = process.argv.includes("--live"),
  port = +option("port", 4400),
  [part, parts] = option("part", "0/1").split("/").map(Number),
  only = option("only").split(",").filter(Boolean);
mkdirSync(out, { recursive: true });
mkdirSync("scratch", { recursive: true });
const home = mkdtempSync(resolve("scratch", "chat-"));
const mine = cases.filter((c, i) =>
  only.length ? only.includes(c.id) : i % parts === part,
);

const read = async (req) => {
  let body = "";
  for await (const x of req) body += x;
  return body;
};
// ---- The desk, where the AI's answers are written
let question = null,
  readers = [],
  told = 0,
  current = "",
  introduced = false,
  finished = false;
const wake = () => readers.splice(0).forEach((done) => done());
function text() {
  const { instructions, input, tools } = question.body;
  let said = "";
  if (!introduced) {
    said += `=== INSTRUCTIONS ===\n${instructions}\n\n=== TOOLS ===\n${JSON.stringify(tools.map(({ name, description, parameters }) => ({ name, description, parameters })))}\n`;
    introduced = true;
  }
  const users = input.filter((x) => x.role === "user").length;
  if (!told) {
    said += `\n=== NEW STUDENT, FORGET THE LAST ONE (${current}) ===\n`;
    const own = instructions.split("The student's profile: ")[1];
    if (own) said += "PROFILE " + own + "\n";
  }
  for (const x of input.slice(told)) {
    if (x.role === "user")
      said += `\nSTUDENT (message ${users}): ${x.content}\n`;
    if (x.type === "function_call_output")
      said += `\nRESULT ${x.call_id}: ${x.output}\n`;
  }
  told = input.length;
  return said;
}
let stats = [];
const desk = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  const body =
    pathname.startsWith("/chatgpt/") || pathname === "/answer"
      ? await read(req)
      : "";
  if (pathname === "/next") {
    if (!question && !finished)
      await Promise.race([
        new Promise((done) => readers.push(done)),
        new Promise((done) => setTimeout(done, 100000)),
      ]);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end(
      question
        ? text()
        : finished
          ? "ALL DONE. Stop here."
          : "Nothing yet. Ask again.",
    );
  }
  if (pathname === "/answer") {
    if (!question) return res.end("No question is waiting.");
    let answer;
    try {
      answer = JSON.parse(body);
      if (!answer.text && !answer.calls?.length)
        throw Error("give text, calls or both");
    } catch (error) {
      return res.end("Not sent: " + error.message);
    }
    const { res: to } = question;
    question = null;
    to.writeHead(200, { "Content-Type": "text/event-stream" });
    const event = (x) => to.write("data: " + JSON.stringify(x) + "\n\n");
    if (answer.text) {
      event({ type: "response.output_text.delta", delta: answer.text });
      event({
        type: "response.output_item.done",
        item: {
          type: "message",
          role: "assistant",
          content: [{ type: "output_text", text: answer.text }],
        },
      });
    }
    (answer.calls || []).forEach((x, i) =>
      event({
        type: "response.output_item.done",
        item: {
          type: "function_call",
          call_id: `${stats.length}.${i + 1} ${x.name}`,
          name: x.name,
          arguments: JSON.stringify(x.arguments || {}),
        },
      }),
    );
    event({ type: "response.completed", response: {} });
    to.end();
    return res.end("Sent. Get the next one.");
  }
  if (pathname === "/chatgpt/status" && !relay && !live)
    return res
      .writeHead(200, { "Content-Type": "application/json" })
      .end('{"signedIn":true,"plan":true,"problem":""}');
  if (pathname === "/chatgpt/chat") {
    const sent = JSON.parse(body);
    stats.push({ sent: body.length, at: Date.now() });
    if (!relay) {
      // Every call and its result, for grading.
      question = { body: sent, res };
      return wake();
    }
  }
  // Everything else is the app's own server, or the one that is signed in.
  const to = new URL(
    req.url,
    pathname.startsWith("/chatgpt/") && relay
      ? relay
      : "http://127.0.0.1:" + (port + 1),
  );
  const up = request(
    to,
    {
      method: req.method,
      headers: { ...req.headers, host: to.host, "accept-encoding": "identity" },
    },
    async (from) => {
      if (pathname !== "/assist.mjs") {
        res.writeHead(from.statusCode, from.headers);
        return from.pipe(res);
      }
      // Lets the grader see the exact cards the page drew.
      const code = (await read(from)).replaceAll(
        "cards.push(shown);",
        "cards.push(shown); (window.shownCards ??= []).push(shown);",
      );
      if (!code.includes("window.shownCards"))
        throw Error("assist.mjs changed, update run.mjs");
      res.writeHead(200, { "Content-Type": "text/javascript" }).end(code);
    },
  );
  up.on("error", () => res.writeHead(502).end());
  if (body) up.write(body);
  up.end();
});
desk.requestTimeout = 0;
await new Promise((done) => desk.listen(port, "127.0.0.1", done));
const app = spawn(process.execPath, ["server.mjs"], {
  cwd: folder,
  env: {
    ...process.env,
    PORT: port + 1,
    CROSSING_HOME: home,
    CROSSING_DATA: home,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
await new Promise((done) => app.stdout.once("data", done));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const site = "http://127.0.0.1:" + port;
console.log("Ready on " + site);

const { courses } = JSON.parse(
  readFileSync(resolve(folder, "web/semesters/2026-2027-2/courses.json")),
);
const byCode = new Map(courses.map((c) => [c.code, c]));
const linkTo = async (picks) =>
  site +
  "/#s=" +
  (await pack(
    makeShare({
      semester: "2026-2027-2",
      plans: [{ name: "Schedule 1", picks }],
      state: { times: {}, maps: {}, locked: [] },
      byCode,
    }),
  ));

async function play(test) {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 950 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // The page's chat's own count of what an answer used.
  const counting = [];
  page.on("response", (res) => {
    if (!live || !res.url().endsWith(".dev/chat")) return;
    const row = { sent: res.request().postData().length, at: Date.now() };
    stats.push(row);
    counting.push(
      res.text().then(
        (said) => {
          const last = said
            .split("\n")
            .findLast((x) => x.includes('"usage":{'));
          if (!last) return;
          const { usage, model } = JSON.parse(last.slice(last.indexOf("{")));
          row.usage = usage;
          row.cost = costOf(model, usage, row.at);
        },
        () => {},
      ),
    );
  });
  const {
    completed = "",
    targets = "",
    about = {},
    friend,
    link,
    plan = friend && {},
  } = test.me;
  await page.addInitScript((saved) => Object.assign(localStorage, saved), {
    setup: "finished",
    semester: "2026-2027-2",
    "chatgpt-plan-notice": "seen",
    chatShare: "yes",
    completed,
    targets,
    nusProfile: JSON.stringify({ about, current: [], must: [] }),
    ...(plan && {
      "crossing-2026-2027春夏-local": JSON.stringify({
        picked: plan,
        plans: friend ? [plan, friend] : [plan],
        names: ["Schedule 1", "Wei Ling"].slice(0, friend ? 2 : 1),
        active: 0,
        short: [],
        maps: {},
        notes: {},
        times: {},
      }),
    }),
  });
  await page.goto(site);
  await page.locator(".finderRow").first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.locator("#assistChatBtn").click();
  await page.locator("#assistQuestion").waitFor();
  const turns = [];
  told = 0;
  current = test.id;
  for (const line of test.say) {
    const say = link ? line.replace("{link}", await linkTo(link)) : line;
    stats = [];
    await page.evaluate(() => {
      window.shownCards = [];
      window.firstWords = 0;
      const log = document.querySelector("#assistLog");
      new MutationObserver((_, me) => {
        const last = [...log.querySelectorAll(".assistMsg.ai")].at(-1);
        if (!last || last.classList.contains("busy") || !last.textContent)
          return;
        window.firstWords = Date.now();
        me.disconnect();
      }).observe(log, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      });
    });
    const started = Date.now();
    await page.locator("#assistQuestion").fill(say);
    await page.locator("#assistAsk").click();
    await page.waitForFunction(
      () => !document.querySelector("#assistAsk").disabled,
      null,
      { timeout: 1200000 },
    );
    const ended = Date.now();
    await Promise.all(counting);
    turns.push({
      say,
      first: (await page.evaluate(() => window.firstWords)) - started,
      total: ended - started,
      rounds: stats.length,
      sent: stats.reduce((n, x) => n + x.sent, 0),
      ...(live && { used: stats }),
      ...(await page.evaluate(() => {
        const log = document.querySelector("#assistLog");
        const asked = [...log.querySelectorAll(".assistMsg.user")].at(-1);
        const after = [];
        for (let e = asked?.nextElementSibling; e; e = e.nextElementSibling)
          after.push(e);
        const course = (x) => ({
          code: x.c.code,
          index: x.index ?? x.i,
          reason: x.reason || "",
          ...("mapping" in x && { mapping: x.mapping }),
        });
        return {
          text: after
            .filter((e) => e.matches(".assistMsg"))
            .map((e) => e.innerText)
            .join("\n"),
          screen: after.map((e) => e.innerText).join("\n"),
          error: document.querySelector("#assistChatError").textContent,
          cards: window.shownCards.map((x) => ({
            kind: x.kind,
            title: x.title,
            note: x.note,
            next: x.next,
            items: x.kind === "courses" ? x.items.map(course) : undefined,
            options:
              x.kind === "timetables"
                ? x.options.map((o) => ({
                    name: o.name,
                    reason: o.reason,
                    parts: o.parts.map(course),
                  }))
                : x.kind === "choices"
                  ? x.options
                  : undefined,
            rows: x.rows?.map((r) => r[0]),
            mods: (x.groups || x.mods)?.map((g) => ({
              code: g.code,
              why: g.why,
              fits: g.fits,
              courses: g.items?.map((i) => i.c.code),
            })),
          })),
        };
      })),
    });
  }
  await page.screenshot({ path: resolve(out, test.id + ".png") });
  writeFileSync(
    resolve(out, test.id + ".json"),
    JSON.stringify({ id: test.id, turns, errors }, null, 1),
  );
  await context.close();
  console.log(test.id, turns.at(-1).rounds, "rounds", turns.at(-1).total, "ms");
}
try {
  for (const test of mine) await play(test);
} finally {
  finished = true;
  wake();
  await browser.close();
  app.kill();
  rmSync(home, { recursive: true, force: true });
  setTimeout(() => process.exit(), 105000).unref();
  if (relay || live) process.exit();
}
