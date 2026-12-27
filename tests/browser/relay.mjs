// The page's chat, on the public page and in the app on a student's own computer. The
// real relay code runs here with a pretend DeepSeek, so no key or account is needed.
import { chromium } from "./agreed.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { handle } from "../../relay/chat.mjs";
import { finish, start } from "../../relay/limits.mjs";

mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const temp = mkdtempSync(resolve("scratch", "relay-"));
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const home = "https://bacenl.github.io/helper/",
  chat = "https://nus-zju-ask.pages.dev",
  own = "http://127.0.0.1:4197/";

// ---- The relay, with its counter in memory
const map = new Map();
const storage = {
  get: async (k) => structuredClone(map.get(k)),
  put: async (all) => Object.entries(all).forEach(([k, v]) => map.set(k, v)),
  delete: async (k) => map.delete(k),
  deleteAll: async () => map.clear(),
};
const env = {
  CHAT: "on",
  PAGES: "https://bacenl.github.io",
  DEEPSEEK_KEY: "pretend",
  LIMITS: {
    idFromName: (x) => x,
    get: () => ({
      start: (r, caps) => start(storage, r, caps, Date.now()),
      finish: (id, cost) => finish(storage, id, cost),
    }),
  },
};
const asked = [];
const real = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith("https://api.deepseek.com"))
    return real(url, options);
  const body = JSON.parse(options.body);
  asked.push(body);
  const say = (delta, finish_reason = null) =>
    "data: " + JSON.stringify({ choices: [{ delta, finish_reason }] }) + "\n\n";
  const call = (name, args) => [
    say({
      tool_calls: [
        {
          index: 0,
          id: "c" + asked.length,
          type: "function",
          function: { name, arguments: "" },
        },
      ],
    }),
    ...JSON.stringify(args)
      .match(/.{1,20}/gs)
      .map((x) =>
        say({ tool_calls: [{ index: 0, function: { arguments: x } }] }),
      ),
    say({}, "tool_calls"),
  ];
  const last = body.messages.at(-1);
  const parts = last.content?.startsWith("Lock everything")
    ? call("change_schedule", { lock: ["all"] })
    : last.content?.startsWith("Find matches for my NUS mods")
      ? // An AI that forgets all but one module, as the real one did.
        [
          say({ content: "Here is a match." }),
          ...call("show_courses", {
            title: "Match",
            note: null,
            courses: [{ class: "PSY1002F", reason: "Psychology" }],
            follow_ups: [],
          }),
        ]
      : last.content?.startsWith("Schedule my mods")
        ? call("make_schedule", { for_nus_modules: ["all"], name: "Mine" })
        : last.role === "user"
          ? [
              say({ reasoning_content: "Look it up." }),
              ...call("find_zju_courses", { keywords: ["deep learning"] }),
            ]
          : [
              say({ content: "This one fits." }),
              ...call("show_courses", {
                title: "Found",
                note: null,
                courses: [
                  {
                    class: JSON.parse(last.content).courses[0].class,
                    reason: "On topic",
                  },
                ],
                follow_ups: [],
              }),
            ];
  return new Response(
    parts.join("") +
      'data: {"choices":[],"usage":{"prompt_tokens":9000,"prompt_cache_hit_tokens":6000,"completion_tokens":200}}\n\ndata: [DONE]\n\n',
  );
};
const answer = async (route) => {
  const r = route.request();
  const jobs = [];
  const res = await handle(
    new Request(r.url(), {
      method: r.method(),
      headers: { ...(await r.allHeaders()), "CF-Connecting-IP": "1.2.3.4" },
      body: r.postData(),
    }),
    env,
    { waitUntil: (job) => jobs.push(job) },
  );
  const body = Buffer.from(await res.arrayBuffer());
  await Promise.all(jobs);
  return route.fulfill({
    status: res.status,
    headers: Object.fromEntries(res.headers),
    body,
  });
};
const config = { ...JSON.parse(readFileSync("web/config.json")), chat };

const server = spawn(process.execPath, ["server.mjs"], {
  env: { ...process.env, PORT: 4197, CROSSING_HOME: temp, CROSSING_DATA: temp },
  stdio: ["ignore", "pipe", "inherit"],
});
const browser = await chromium.launch({ channel: "chrome", headless: true });
async function open(address, hosted, choose) {
  const context = await browser.newContext({
    viewport: { width: 1320, height: 870 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [],
    outside = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith(chat)) {
      if (env.down) return route.abort();
      return answer(route);
    }
    if (url.endsWith("/config.json")) return route.fulfill({ json: config });
    if (!hosted) {
      if (!url.startsWith(own)) return (outside.push(url), route.abort());
      if (url !== own) return route.continue();
      // The server reads the real config.json, which may have no chat yet.
      const res = await route.fetch();
      const { "content-security-policy": _, ...headers } = res.headers();
      return route.fulfill({ response: res, headers });
    }
    if (!url.startsWith(home)) return (outside.push(url), route.abort());
    const file =
      "web/" + (new URL(url).pathname.slice("/helper/".length) || "index.html");
    if (file.endsWith("local.json") || !existsSync(file))
      return route.fulfill({ status: 404 });
    return route.fulfill({
      body: readFileSync(file),
      contentType: types[file.split(".").pop()] || "application/json",
    });
  });
  await page.addInitScript(() => {
    localStorage.setItem("setup", "finished");
    localStorage.setItem("completed", "CS2040S");
    localStorage.setItem("targets", "CS2102 CS2105 PL1101E GEA1000 FIN2704");
  });
  await page.goto(address);
  await page.locator(".finderRow").first().waitFor();
  await page.locator("#assistChatBtn").click();
  // Nothing is sent, or can be typed, before the student chooses.
  await page.getByText("Your questions go to DeepSeek").waitFor();
  assert(await page.locator("#assistForm").isHidden());
  if (hosted) await page.screenshot({ path: "scratch/chat-first.png" });
  await page.getByRole("button", { name: choose }).click();
  await page.locator("#assistQuestion").waitFor();
  return { page, errors, outside };
}
const ask = async (page, text) => {
  await page.locator("#assistQuestion").fill(text);
  await page.locator("#assistAsk").click();
  await page.waitForFunction(
    () => !document.querySelector("#assistAsk").disabled,
  );
};

try {
  await new Promise((done) => server.stdout.once("data", done));
  {
    // On the public page the chat is simply there, with nothing to set up.
    const { page, errors, outside } = await open(
      home,
      true,
      "Share my profile and schedules too",
    );
    const panel = page.locator("#assistChat");
    assert(!/API key|relay|sign in/i.test(await panel.innerText()));
    await page.locator("#assistMore summary").click();
    assert(!/API key|relay/i.test(await panel.innerText()));
    await page.locator("#assistMore summary").click();
    // The one mention of ChatGPT is a quiet line under the ideas.
    const own = page.getByRole("link", { name: "use your own plan" });
    assert(
      (await own.getAttribute("href")).endsWith("#use-your-own-chatgpt-plan"),
    );
    await page.screenshot({ path: "scratch/chat-page.png" });
    await page.locator("#assistMore summary").click();
    await ask(page, "Deep learning please");
    await page.getByText("This one fits.").waitFor();
    await page
      .locator("#assistLog .classRow, #assistLog .aiCard")
      .first()
      .waitFor();
    assert.equal(asked.length, 2);
    assert(asked[0].messages[0].content.includes("CS2040S"));
    // DeepSeek insists on getting its own reasoning back with a tool's result.
    assert.equal(asked[1].messages.at(-2).reasoning_content, "Look it up.");
    // A reload brings the conversation back, and the AI still knows it.
    const cards = await page.locator("#assistLog .aiCard").count();
    await page.reload();
    await page.locator("#assistChatBtn").click();
    await page.getByText("This one fits.").waitFor();
    await page
      .locator("#assistLog .aiCard")
      .nth(cards - 1)
      .waitFor();
    assert(await page.locator("#assistShare").isChecked());
    await ask(page, "Tell me more");
    assert(JSON.stringify(asked.at(-1)).includes("Deep learning please"));
    assert(JSON.stringify(asked.at(-1)).includes("Look it up."));
    // Every module on Want to map gets an answer, even when the AI forgets some.
    await ask(page, "Find matches for my NUS mods");
    const mods = page.locator("#assistLog .aiCard").last();
    await mods.getByText("Matches for your NUS mods").waitFor();
    const words = await mods.innerText();
    for (const m of ["CS2102", "CS2105", "PL1101E", "FIN2704", "GEA1000"])
      assert(words.includes(m), m);
    // Each match is the full course card, and its + works right there.
    const add = mods.getByRole("button", { name: /^Add/ }).first();
    await add.click();
    await mods.locator('[aria-pressed="true"]').first().waitFor();
    await page.screenshot({ path: "scratch/chat-mods.png" });
    // Both a pressed class and the full cards are still there after a reload.
    await page.reload();
    await page.locator("#assistChatBtn").click();
    await mods.locator('[aria-pressed="true"]').first().waitFor();
    await ask(page, "Schedule my mods");
    const made = page.locator("#assistLog .aiCard").last();
    await made.getByText(/[45] of 5 mods fit/).waitFor();
    assert((await made.locator(".aiClasses li").count()) >= 4);
    assert((await made.innerText()).includes("GEA1000"));
    await page.screenshot({ path: "scratch/chat-made.png" });
    // Locks show on the card and are still there after a reload.
    await ask(page, "Lock everything");
    const locked = page.locator("#assistLog .aiCard").last();
    await locked.locator(".aiChanges").waitFor();
    assert((await locked.locator(".aiLocked").count()) >= 4);
    await page.screenshot({ path: "scratch/chat-locked.png" });
    await page.reload();
    await page.locator("#assistChatBtn").click();
    await page.locator("#assistLog .aiLocked").first().waitFor();
    await ask(page, "Deep learning please");
    assert(JSON.stringify(asked.at(-1)).includes("locked"));
    // Without sharing, the profile stays here.
    await page.locator("#assistMore summary").click();
    await page.locator("#assistShare").uncheck();
    await ask(page, "Again");
    assert(!JSON.stringify(asked.at(-1)).includes("CS2040S"));
    // Over the limit or out of reach, the question stays and the app works on.
    for (const [change, words] of [
      [{ DAY_LIMIT: "0.0001" }, "answered all it can today"],
      [{ DAY_LIMIT: "", CHAT: "off" }, "closed right now"],
      [{ CHAT: "on", down: true }, "Can't reach the AI service"],
    ]) {
      Object.assign(env, change);
      await ask(page, "Still there?");
      await page
        .locator("#assistChatError")
        .filter({ hasText: words })
        .waitFor();
      assert.equal(
        await page.locator("#assistQuestion").inputValue(),
        "Still there?",
      );
    }
    env.down = false;
    await page.locator('[data-assist="closeChat"]').click();
    await page.locator("#search").fill("robotics");
    await page.locator("#results .classRow").first().waitFor();
    assert.deepEqual([errors, outside], [[], []]);
    await page.context().close();
    console.log("Chat on the public page passed");
  }
  {
    // The downloaded app starts with it too, and ChatGPT is one press away.
    const { page, errors, outside } = await open(
      own,
      false,
      "Only send my questions",
    );
    await ask(page, "Deep learning please");
    await page.getByText("This one fits.").waitFor();
    await page.locator("#assistMore summary").click();
    await page
      .getByRole("button", { name: "Use my ChatGPT plan instead" })
      .click();
    await page.locator("#assistLogin").waitFor();
    assert(await page.locator("#assistTalk").isHidden());
    await page.getByRole("button", { name: "Back to the normal chat" }).click();
    // The choice is remembered, and "only my questions" sent no profile.
    await page.locator("#assistQuestion").waitFor();
    assert(!(await page.locator("#assistShare").isChecked()));
    assert(!JSON.stringify(asked.at(-1)).includes("CS2040S"));
    // Turning away from one service never sends its conversation to another.
    assert.equal(await page.locator(".assistMsg.user").count(), 0);
    assert.deepEqual([errors, outside], [[], []]);
    console.log("Chat in the downloaded app passed");
    // Signed in with ChatGPT, nothing goes near the relay.
    const toOwn = [];
    await page.route("**/chatgpt/status", (route) =>
      route.fulfill({ json: { signedIn: true, plan: true, problem: "" } }),
    );
    await page.route("**/chatgpt/chat", (route) => {
      toOwn.push(route.request().postDataJSON());
      const event = (x) => "data: " + JSON.stringify(x) + "\n\n";
      return route.fulfill({
        contentType: "text/event-stream",
        body:
          event({
            type: "response.output_text.delta",
            delta: "From your plan.",
          }) + event({ type: "response.completed", response: {} }),
      });
    });
    let toRelay = 0;
    page.on("request", (r) => (toRelay += r.url().startsWith(chat)));
    await page.reload();
    await page.locator("#assistChatBtn").click();
    await page.locator("#assistQuestion").waitFor();
    await ask(page, "Deep learning please");
    await page.getByText("From your plan.").waitFor();
    assert.equal(toOwn.length, 1);
    assert.equal(toRelay, 0);
    console.log("Own ChatGPT plan stays away from the relay");
  }
} finally {
  await browser.close();
  server.kill();
  await new Promise((done) => setTimeout(done, 300));
  rmSync(temp, { recursive: true, force: true });
}
