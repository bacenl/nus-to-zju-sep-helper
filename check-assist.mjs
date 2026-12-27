// Feedback and AI chat in a real browser against a fake OpenAI on this computer.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { resolve, join } from "node:path";
mkdirSync("scratch", { recursive: true });
process.env.TEMP = process.env.TMP = resolve("scratch");
const home = mkdtempSync(resolve("scratch", "assist-"));
// Take any free port, so two runs can overlap.
const probe = createServer();
await new Promise((done) => probe.listen(0, "127.0.0.1", done));
const PORT = probe.address().port,
  site = "http://127.0.0.1:" + PORT;
await new Promise((done) => probe.close(done));
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const b64 = (x) => Buffer.from(x).toString("base64url");
const seen = { authorize: [], token: [], chat: [], other: [], revoke: 0 };
let badNonce = false,
  mode = "ok";
const fake = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  let body = "";
  for await (const part of req) body += part;
  const send = (status, value) =>
    res
      .writeHead(status, { "Content-Type": "application/json" })
      .end(JSON.stringify(value));
  if (url.pathname === "/api/accounts/authorize") {
    const q = Object.fromEntries(url.searchParams);
    seen.authorize.push(q);
    const back = new URL(q.redirect_uri);
    back.search = new URLSearchParams({
      code: "code",
      state: q.state,
      client_id: "oaiapp_test",
      iss: "https://auth.openai.com",
    });
    return res.writeHead(302, { Location: back.href }).end();
  }
  if (mode === "blocked")
    return res.writeHead(403, { "Content-Type": "text/html" }).end("<html>");
  if (mode === "region" && url.pathname.endsWith("/token"))
    return send(403, {
      error: { code: "unsupported_country_region_territory" },
    });
  if (url.pathname === "/.well-known/jwks.json")
    return send(200, {
      keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k" }],
    });
  if (url.pathname === "/api/accounts/oauth/token") {
    const form = Object.fromEntries(new URLSearchParams(body));
    seen.token.push(form);
    const last = seen.authorize.at(-1);
    if (form.code_verifier)
      assert.equal(
        createHash("sha256").update(form.code_verifier).digest("base64url"),
        last.code_challenge,
      );
    const head = b64(JSON.stringify({ alg: "RS256", kid: "k" }));
    const claims = b64(
      JSON.stringify({
        iss: "https://auth.openai.com",
        aud: "oaiapp_test",
        exp: Date.now() / 1000 + 600,
        nonce: badNonce ? "other" : last.nonce,
      }),
    );
    const signature = sign(
      "RSA-SHA256",
      Buffer.from(head + "." + claims),
      privateKey,
    );
    return send(200, {
      access_token: "access" + seen.token.length,
      refresh_token: "refresh" + seen.token.length,
      id_token: head + "." + claims + "." + b64(signature),
      expires_in: 3600,
      scope: last.scope,
    });
  }
  if (url.pathname === "/api/accounts/oauth/revoke") {
    seen.revoke++;
    return res.end();
  }
  if (req.headers.authorization === "Bearer wrong-key")
    return send(401, { error: { code: "invalid_api_key" } });
  // A service that only speaks the older format, and has no list of models.
  if (url.pathname === "/other/models") return send(404, {});
  if (url.pathname === "/other/chat/completions") {
    const input = JSON.parse(body);
    seen.other.push({ auth: req.headers.authorization, ...input });
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    const chunk = (delta, finish_reason = null) =>
      res.write(
        "data: " +
          JSON.stringify({ choices: [{ delta, finish_reason }] }) +
          "\n\n",
      );
    if (input.messages.at(-1).role === "user") {
      const call = (more) => chunk({ tool_calls: [{ index: 0, ...more }] });
      chunk({ reasoning_content: "Look it up" });
      call({
        id: "one",
        function: { name: "get_zju_course", arguments: '{"code":' },
      });
      call({ function: { arguments: '"OPT2020M"}' } });
      chunk({}, "tool_calls");
    } else {
      chunk({ content: "Take " });
      chunk({ content: "OPT2020M" }, "stop");
    }
    return res.end("data: [DONE]\n\n");
  }
  if (url.pathname === "/v1/models")
    return send(200, {
      models: [
        { slug: "hidden", visibility: "hide" },
        { slug: "test-model", visibility: "list" },
      ],
    });
  const input = JSON.parse(body);
  seen.chat.push({ auth: req.headers.authorization, ...input });
  if (mode === "limit")
    return send(429, {
      error: { code: "subscription_sharing_usage_limit_exceeded" },
    });
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const event = (value) => res.write("data: " + JSON.stringify(value) + "\n\n");
  if (mode === "cut") {
    event({ type: "response.output_text.delta", delta: "Half an" });
    return res.end();
  }
  const last = input.input.at(-1);
  if (mode === "cards" && last.type === "message") {
    const call = (name, args) =>
      event({
        type: "response.output_item.done",
        item: {
          type: "function_call",
          call_id: name + seen.chat.length + args.kind,
          name,
          arguments: JSON.stringify(args),
        },
      });
    if (last.content.startsWith("Not sure"))
      call("ask_student", {
        question: "Which campus?",
        options: ["Zijingang", "Yuquan <b>"],
      });
    else {
      event({ type: "response.output_text.delta", delta: "Here you go." });
      call("show_courses", {
        title: "Networks",
        follow_ups: ["Show others"],
        courses: [{ class: "OPT2020M#1", reason: "Close <img src=x> match" }],
      });
      call("show_timetables", {
        options: ["Early", "Late"].map((name) => ({
          name,
          reason: "One class",
          classes: ["OPT2020M#1"],
        })),
      });
      call("suggest_change", {
        kind: "completed",
        codes: ["MA2001", "CS1010S"],
      });
      call("suggest_change", {
        kind: "mapping",
        codes: ["OPT2020M", "CS2105"],
      });
    }
  } else if (last.type === "message") {
    const call = (name, args) =>
      event({
        type: "response.output_item.done",
        item: {
          type: "function_call",
          call_id: name,
          name,
          arguments: JSON.stringify(args),
        },
      });
    call("find_zju_courses", {
      keywords: ["computer networks", "计算机网络"],
    });
    call("find_timetables", { must_have: ["OPT2020M"] });
    if (input.tools.some((t) => t.name === "get_my_profile"))
      call("get_my_profile", {});
  } else {
    const value = "**Take** OPT2020M <img src=x onerror=alert(1)>";
    event({ type: "response.output_text.delta", delta: value.slice(0, 12) });
    event({ type: "response.output_text.delta", delta: value.slice(12) });
    event({
      type: "response.output_item.done",
      item: {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: value }],
      },
    });
  }
  event({ type: "response.completed", response: {} });
  res.end();
});
await new Promise((done) => fake.listen(0, "127.0.0.1", done));
const upstream = "http://127.0.0.1:" + fake.address().port;
const server = spawn(process.execPath, ["server.mjs"], {
  env: {
    ...process.env,
    PORT,
    CROSSING_HOME: home,
    CROSSING_DATA: home,
    CROSSING_AUTH_URL: upstream,
    CROSSING_API_URL: upstream,
    CROSSING_CHAT_MODEL: "",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await new Promise((done, fail) => {
    server.stdout.once("data", done);
    server.once("exit", () => fail(Error("Server did not start")));
  });
  // Other websites cannot write feedback, start a login or use the chat.
  const post = (path, headers) =>
    fetch(site + path, { method: "POST", headers, body: '{"text":"x"}' });
  assert.equal((await post("/feedback", {})).status, 403);
  assert.equal((await post("/chatgpt/chat", {})).status, 403);
  assert.equal(
    (
      await fetch(site + "/chatgpt/login", {
        redirect: "manual",
        headers: { "Sec-Fetch-Site": "cross-site" },
      })
    ).status,
    403,
  );
  // A link the student opens directly has no originating site.
  assert.equal(
    (
      await fetch(site + "/chatgpt/login", {
        redirect: "manual",
        headers: { "Sec-Fetch-Site": "none" },
      })
    ).status,
    302,
  );
  assert.equal(
    (await fetch(site + "/auth/callback?state=x&code=y")).status,
    400,
  );
  assert.equal((await post("/feedback", { "X-Crossing": "app" })).status, 200);

  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1320, height: 870 },
  });
  await context.addInitScript(() => localStorage.setItem("setup", "finished"));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto(site);
  await page.locator(".finderRow").first().waitFor();
  await page.evaluate(() => {
    localStorage.completed = "CS2040S";
    for (const key of Object.keys(localStorage))
      if (key.startsWith("crossing-")) localStorage.removeItem(key);
  });
  await page.reload();
  await page.locator(".finderRow").first().waitFor();

  const button = page.getByRole("button", {
    name: "Send feedback",
    exact: true,
  });
  const box = await button.boundingBox();
  assert(box.x < 40 && box.y + box.height > 830);
  await button.click();
  await page.locator('[data-assist="send"]').click();
  assert.equal(
    await page.locator("#assistFeedbackError").innerText(),
    "Write something first.",
  );
  // A failed save keeps the text.
  await page.route("**/feedback", (route) => route.abort());
  await page.locator("#assistText").fill("I can't find 数据 & <b>times</b>");
  await page.screenshot({ path: "scratch/feedback.png" });
  await page.locator('[data-assist="send"]').click();
  await page.getByText("That didn't save").waitFor();
  assert((await page.locator("#assistText").inputValue()).includes("数据"));
  await page.unroute("**/feedback");
  // The button still works inside an open course.
  await page.locator('[data-assist="closeFeedback"]').click();
  await page.locator("#results [lang=zh]").first().click();
  await button.click();
  await page.locator('[data-assist="send"]').click();
  await page.locator("#assistThanks").waitFor();
  await page.locator('[data-assist="closeFeedback"]').click();
  await page.locator("#close").click();
  const saved = readFileSync(join(home, "feedback.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(saved.length, 2);
  assert.equal(saved[1].text, "I can't find 数据 & <b>times</b>");
  assert.equal(saved[1].status, "new");
  assert(saved[1].page.dialog);
  console.log("Feedback passed");

  // With a repository set, feedback opens a prefilled public issue instead.
  const hosted = await context.newPage();
  hosted.setDefaultTimeout(8000);
  hosted.on("pageerror", (e) => errors.push(e));
  let posted = 0,
    issue;
  await context.route("https://github.com/**", (route) => {
    issue = new URL(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "issue" });
  });
  await hosted.route("**/config.json", (route) =>
    route.fulfill({ json: { repo: "someone/crossing" } }),
  );
  await hosted.route("**/feedback", (route) => (posted++, route.abort()));
  await hosted.goto(site);
  await hosted.locator("#results [lang=zh]").first().click();
  await hosted.locator("#assistFeedbackBtn").click();
  await hosted.getByText("Issues are public").waitFor();
  await hosted.locator("#assistText").fill("数".repeat(2000));
  await hosted.locator("#assistSend").click();
  await hosted.getByText("too long for GitHub").waitFor();
  await hosted.locator("#assistText").fill("Title & more\n#2 数据");
  await hosted.screenshot({ path: "scratch/feedback-github.png" });
  const opened = context.waitForEvent("page");
  await hosted.locator("#assistSend").click();
  const tab = await opened;
  await tab.getByText("issue", { exact: true }).waitFor();
  assert.equal(issue.pathname, "/someone/crossing/issues/new");
  assert.equal(issue.searchParams.get("title"), "Feedback: Title & more");
  assert(issue.searchParams.get("body").startsWith("Title & more\n#2 数据"));
  assert(!decodeURIComponent(issue.href).includes("CS2040S"));
  assert.equal(posted, 0);
  await hosted.getByText("Open GitHub again").waitFor();
  await tab.close();
  await hosted.close();
  console.log("GitHub feedback passed");

  const signIn = async (heading) => {
    const popup = context.waitForEvent("page");
    await page.locator("#assistLogin").click();
    const tab = await popup;
    await tab.getByText(heading, { exact: true }).waitFor();
    assert(!tab.url().includes("access"));
    await tab.close();
  };
  await page.locator("#assistChatBtn").click();
  await page.locator("#assistLogin").waitFor();
  await page.screenshot({ path: "scratch/chat-signin.png" });
  // OpenAI blocks some countries, either at once or only at the last step.
  mode = "blocked";
  await signIn("OpenAI refused the connection");
  await page.locator("#assistWait").filter({ hasText: "refused" }).waitFor();
  assert.equal(seen.authorize.length, 0);
  mode = "region";
  await signIn("ChatGPT isn't available here");
  await page
    .locator("#assistWait")
    .filter({ hasText: "doesn't offer ChatGPT" })
    .waitFor();
  mode = "ok";
  badNonce = true;
  await signIn("Sign-in didn't work");
  badNonce = false;
  await signIn("You're signed in");
  const first = seen.authorize[0];
  assert.equal(first.client_id, "dynamic_agent_client");
  assert.equal(first.redirect_uri, site + "/auth/callback");
  assert(first.scope.includes("chatgpt.tokens.use.direct"));
  await page.locator("#assistQuestion").waitFor();
  await page.getByText("You're using your ChatGPT plan").waitFor();
  await page.getByText("Got it").click();
  await page.screenshot({ path: "scratch/chat-start.png" });
  const idle = () =>
    page.waitForFunction(() => !document.querySelector("#assistAsk").disabled);
  await page.locator("#assistQuestion").fill("Which networks class?");
  await page.keyboard.press("Enter");
  await page.locator(".assistMsg.ai [data-open]").waitFor();
  await idle();
  assert.equal(await page.locator(".assistMsg img").count(), 0);
  const answer = await page.locator(".assistMsg.ai").last().innerText();
  assert(answer.startsWith("Take OPT2020M <img"));
  await page.screenshot({ path: "scratch/chat.png" });
  const [ask, followUp] = seen.chat;
  assert.equal(ask.model, "test-model");
  assert.equal(ask.store, false);
  assert.equal(ask.stream, true);
  const outputs = Object.fromEntries(
    followUp.input
      .filter((x) => x.type === "function_call_output")
      .map((x) => [x.call_id, JSON.parse(x.output)]),
  );
  assert(outputs.find_zju_courses.courses.some((c) => c.code === "OPT2020M"));
  assert.equal(outputs.find_timetables.timetables.length, 1);
  assert.deepEqual(outputs.get_my_profile.completed, ["CS2040S"]);
  // Unticked means neither the profile nor anything derived from it is sent.
  await page.locator("#assistShare").uncheck();
  await page.locator("#assistQuestion").fill("Again");
  await page.locator("#assistAsk").click();
  await page.locator(".assistMsg.ai [data-open]").waitFor();
  await idle();
  assert(!/CS2040S|possible_nus/.test(JSON.stringify(seen.chat.at(-1).input)));
  // Suggestions change nothing until the student presses the button.
  mode = "cards";
  await page.locator("#assistQuestion").fill("Set it up for me");
  await page.locator("#assistAsk").click();
  await page.locator(".aiCard").nth(3).waitFor();
  await idle();
  // Cards with a sentence end the turn, so nothing more is sent.
  assert.equal(seen.chat.at(-1).input.at(-1).content, "Set it up for me");
  assert.equal(await page.locator(".aiCard img").count(), 0);
  const stored = () =>
    page.evaluate(() => ({
      done: localStorage.completed,
      state: JSON.parse(
        localStorage[
          Object.keys(localStorage).find((k) => k.startsWith("crossing-"))
        ] || "{}",
      ),
    }));
  assert.equal((await stored()).done, "CS2040S");
  await page.screenshot({ path: "scratch/chat-cards.png" });
  const press = (name) =>
    page.locator(".aiCard").getByRole("button", { name, exact: true }).click();
  await press("+ Add");
  assert.deepEqual((await stored()).state.plans, [{ OPT2020M: 0 }]);
  await page.locator(".aiCourse .added").click();
  assert.deepEqual((await stored()).state.plans, [{}]);
  await press("☆ Save");
  await press("Late");
  await page.locator(".aiWeek").first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: "scratch/chat-timetable.png" });
  await press("Save as a new plan");
  await page.locator(".aiRow input[value=CS1010S]").uncheck();
  await press("Yes, add them");
  await press("Use this mapping");
  await page.getByText("Mapping saved").waitFor();
  const { done, state } = await stored();
  assert.equal(done, "CS2040S MA2001");
  assert.deepEqual(state.plans, [{}, { OPT2020M: 0 }]);
  assert.equal(state.names[1], "Late");
  assert(state.short.includes("OPT2020M"));
  assert.deepEqual(state.maps.OPT2020M, ["CS2105"]);
  await page.getByRole("button", { name: "Show others" }).waitFor();
  // A question from the AI is answered with one press.
  await page.locator("#assistShare").check();
  await page.locator("#assistQuestion").fill("Not sure");
  await page.locator("#assistAsk").click();
  await page.getByRole("button", { name: "Yuquan <b>", exact: true }).waitFor();
  await idle();
  assert.match(
    seen.chat.at(-1).input.at(-1).content,
    /^Not sure\n\n\(added OPT2020M#1 to Plan 1; removed/,
  );
  mode = "ok";
  await press("Yuquan <b>");
  await page.locator(".assistMsg.user", { hasText: "Yuquan <b>" }).waitFor();
  await idle();
  await page.locator("#assistQuestion").fill("And now?");
  await page.locator("#assistAsk").click();
  await page.locator(".assistMsg.ai [data-open]").nth(1).waitFor();
  await idle();
  // Failures keep the question.
  for (const [next, message] of [
    ["limit", "usage limit"],
    ["cut", "didn't answer"],
  ]) {
    mode = next;
    await page.locator("#assistQuestion").fill("Will this fail?");
    await page.locator("#assistAsk").click();
    await page
      .locator("#assistChatError")
      .filter({ hasText: message })
      .waitFor();
    await idle();
    assert.equal(
      await page.locator("#assistQuestion").inputValue(),
      "Will this fail?",
    );
  }
  mode = "ok";
  // A course code in an answer opens that course, with the chat still usable.
  await page.locator(".assistMsg.ai [data-open]").first().click();
  await page.locator("dialog[open] #assistQuestion").waitFor();
  await page.screenshot({ path: "scratch/chat-course.png" });
  await page.locator("#close").click();

  await page.setViewportSize({ width: 390, height: 844 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({ path: "scratch/chat-mobile.png" });
  await page.locator('[data-assist="closeChat"]').click();
  await button.click();
  await page.screenshot({ path: "scratch/feedback-mobile.png" });
  await page.locator('[data-assist="closeFeedback"]').click();
  await page.locator("#assistChatBtn").click();
  await page.locator('[data-assist="logout"]').click();
  await page.locator("#assistLogin").waitFor();
  assert.equal(seen.revoke, 1);
  const kept = JSON.parse(readFileSync(join(home, "chatgpt.json")));
  assert.deepEqual(Object.keys(kept).sort(), ["clientId", "hostId"]);
  await signIn("You're signed in");
  assert.equal(seen.authorize.at(-1).client_id, "oaiapp_test");
  // An API key works in place of the sign-in.
  await page.locator('#assistTalk [data-assist="logout"]').click();
  await page.locator("#assistLogin").waitFor();
  await page.getByText("Use an API key instead").click();
  const addKey = async (key) => {
    await page.locator("#assistKey").fill(key);
    await page.locator("#assistKeySave").click();
  };
  await addKey("wrong-key");
  await page.getByText("wasn't accepted").waitFor();
  await page.screenshot({ path: "scratch/chat-key.png" });
  await addKey("sk-test-private");
  await page.getByText("Using your key with OpenAI (gpt-6.2-sol)").waitFor();
  assert.equal(await page.locator("#assistKey").inputValue(), "");
  await page.locator("#assistQuestion").fill("With a key");
  await page.locator("#assistAsk").click();
  await page.locator(".assistMsg.ai [data-open]").first().waitFor();
  await idle();
  assert.equal(seen.chat.at(-1).auth, "Bearer sk-test-private");
  assert.equal(seen.chat.at(-1).model, "gpt-6.2-sol");
  const status = await page.evaluate(async () =>
    (
      await fetch("/chatgpt/status", { headers: { "X-Crossing": "app" } })
    ).text(),
  );
  assert(!status.includes("private"));
  await page.locator('[data-assist="removeKey"]').click();
  await page.locator("#assistLogin").waitFor();
  assert(!existsSync(join(home, "api-key.json")));
  // Another service, by address and model only.
  const asked = seen.chat.length;
  await page.getByText("Use another AI service").click();
  await page.locator("#assistKeyUrl").fill("http://example.com/v1");
  await page.locator("#assistKeyModel").fill("other-model");
  await addKey("other-private");
  await page.getByText("must start with https").waitFor();
  await page.locator("#assistKeyUrl").fill(upstream + "/other/");
  await addKey("other-private");
  await page.getByText("(other-model)").waitFor();
  await page.locator("#assistQuestion").fill("Elsewhere");
  await page.locator("#assistAsk").click();
  await page.locator(".assistMsg.ai [data-open]").first().waitFor();
  await idle();
  assert.equal(seen.chat.length, asked);
  const [, second] = seen.other;
  assert.equal(second.auth, "Bearer other-private");
  assert.deepEqual(
    second.messages.map((m) => m.role),
    ["system", "user", "assistant", "tool"],
  );
  assert.equal(second.messages[2].reasoning_content, "Look it up");
  assert.equal(JSON.parse(second.messages[3].content).code, "OPT2020M");
  // The log explains failures without holding anything private.
  const log = await (await fetch(site + "/log")).text();
  assert(/openai_refused step=token status=403 code=unsupported_co/.test(log));
  assert(/signin_failed code=region/.test(log));
  assert(
    !/access\d|refresh\d|oaiapp|networks class|数据|private|wrong-key/.test(
      log,
    ),
  );
  assert(!log.includes(first.state) && !log.includes(first.nonce));
  assert.deepEqual(errors, []);
  console.log("Sign-in, chat and sign-out passed");
} finally {
  await browser?.close();
  server.kill();
  fake.close();
  rmSync(home, { recursive: true, force: true });
}
