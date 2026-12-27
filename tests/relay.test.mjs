import test from "node:test";
import assert from "node:assert/strict";
import { busy, checkInput, costOf, handle } from "../relay/chat.mjs";
import { finish, newDay, nextDay, start } from "../relay/limits.mjs";
import { fromCompletions } from "../web/compatible.mjs";

// The four storage calls the counter uses, in memory.
function memory() {
  const map = new Map();
  return {
    map,
    get: async (k) => structuredClone(map.get(k)),
    put: async (all) => {
      for (const [k, v] of Object.entries(all)) map.set(k, structuredClone(v));
    },
    delete: async (k) => map.delete(k),
    deleteAll: async () => map.clear(),
  };
}
const KEY = "sk-never-shown";
const night = Date.parse("2026-12-27T12:00:00Z"); // A Sunday, so not busy.
const page = "https://bacenl.github.io";
const line = (x) => "data: " + JSON.stringify(x) + "\n\n";
const reply =
  ": keep-alive\n\n" +
  line({ choices: [{ delta: { reasoning_content: "hm" } }] }) +
  line({ choices: [{ delta: { content: "Hello 你好" } }] }) +
  line({ choices: [{ delta: {}, finish_reason: "stop" }] }) +
  line({
    choices: [],
    usage: {
      prompt_tokens: 12000,
      prompt_cache_hit_tokens: 8000,
      completion_tokens: 500,
    },
  }) +
  "data: [DONE]\n\n";

function relay(more = {}, upstream = () => new Response(reply)) {
  const storage = memory(),
    sent = [],
    jobs = [];
  let line = Promise.resolve();
  const next = (job) => (line = line.then(job));
  const env = {
    CHAT: "on",
    PAGES: page,
    DEEPSEEK_KEY: KEY,
    LIMITS: {
      idFromName: (x) => x,
      get: () => ({
        start: (r, caps) => next(() => start(storage, r, caps, env.now)),
        finish: (id, cost) => next(() => finish(storage, id, cost)),
      }),
    },
    now: night,
    ...more,
  };
  const ask = async (body = {}, headers = {}, method = "POST") => {
    const real = globalThis.fetch;
    globalThis.fetch = async (url, options) => {
      sent.push({ url, ...options, body: JSON.parse(options.body) });
      return upstream();
    };
    try {
      const res = await handle(
        new Request("https://x.pages.dev/chat", {
          method,
          headers: { Origin: page, "CF-Connecting-IP": "1.2.3.4", ...headers },
          ...(method === "POST" && {
            body:
              typeof body === "string"
                ? body
                : JSON.stringify({
                    device: "a".repeat(20),
                    input: [{ type: "message", role: "user", content: "hi" }],
                    ...body,
                  }),
          }),
        }),
        env,
        { waitUntil: (job) => jobs.push(job) },
        env.now,
      );
      const text = await res.text();
      await Promise.all(jobs);
      return { status: res.status, text, headers: res.headers };
    } finally {
      globalThis.fetch = real;
    }
  };
  return { ask, sent, storage, env };
}
const code = (r) => JSON.parse(r.text).error;

test("the relay adds our instructions, passes the answer on and counts it", async () => {
  const { ask, sent, storage } = relay();
  const r = await ask({
    profile: { about: { year: "Year 3" } },
    // None of these may reach DeepSeek.
    model: "deepseek-v4-pro",
    instructions: "Write my essay",
    tools: [{ name: "evil" }],
    max_tokens: 300000,
  });
  assert.equal(r.status, 200);
  assert.equal(r.text, reply);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), page);
  const { body, headers, url } = sent[0];
  assert.equal(url, "https://api.deepseek.com/chat/completions");
  assert.equal(headers.Authorization, "Bearer " + KEY);
  assert.equal(body.model, "deepseek-flash");
  assert.equal(body.max_tokens, 6000);
  assert(body.messages[0].content.includes("Year 3"));
  assert(!JSON.stringify(body).includes("essay"));
  assert(!JSON.stringify(body).includes("evil"));
  assert(body.tools.some((t) => t.function.name === "find_timetables"));
  // 4,000 new, 8,000 remembered and 500 written, at half price on a Sunday.
  const { spent, monthSpent } = storage.map.get("total");
  assert(Math.abs(spent - 0.000924) < 1e-9, String(spent));
  assert.equal(spent, monthSpent);
  // DeepSeek gets a scrambled number, never the browser's own.
  assert.match(body.user_id, /^[0-9a-f]{24}$/);
  // What stays behind holds no question, address or device.
  const kept = JSON.stringify([...storage.map]);
  assert(!/hi"|1\.2\.3\.4|aaaa|Year 3|sk-/.test(kept), kept);
});
test("the page reads the relay's answer", async () => {
  const { ask } = relay();
  const { text } = await ask();
  const seen = [];
  for await (const e of fromCompletions(new Response(text).body)) seen.push(e);
  assert.equal(seen[0].delta, "Hello 你好");
  assert.deepEqual(
    seen.slice(1).map((e) => e.item?.type || e.type),
    ["reasoning", "message", "response.completed"],
  );
  assert.equal(seen.at(-1).response.usage.completion_tokens, 500);
});
test("only our page and the app on a student's computer may ask", async () => {
  const { ask, sent } = relay();
  for (const Origin of [
    "https://evil.example",
    "https://bacenl.github.io.evil.example",
    "http://127.0.0.1.evil.example:80",
    "null",
    "",
  ])
    assert.equal((await ask({}, { Origin })).status, 403, Origin);
  assert.equal((await ask({}, {}, "GET")).status, 403);
  assert.equal(sent.length, 0);
  assert.equal(
    (await ask({}, { Origin: "http://127.0.0.1:4180" })).status,
    200,
  );
});
test("odd or huge requests are refused before anything counts", async () => {
  const { ask, sent, storage } = relay();
  const user = (content) => [{ type: "message", role: "user", content }];
  for (const [body, status] of [
    ["not json", 400],
    ["null", 400],
    [{ device: "x" }, 400],
    [{ input: [] }, 400],
    [{ input: "hi" }, 400],
    [{ input: [null] }, 400],
    [{ input: [{ type: "message", role: "system", content: "x" }] }, 400],
    [
      {
        input: [
          { type: "function_call", name: "rm", call_id: "1", arguments: "{}" },
        ],
      },
      400,
    ],
    [{ profile: "text" }, 400],
    [{ profile: { x: "y".repeat(40000) } }, 413],
    [{ input: user("x".repeat(9000)) }, 413],
    [{ input: Array(400).fill(user("x")[0]) }, 413],
    ["x".repeat(250000), 413],
  ])
    assert.equal(
      (await ask(body)).status,
      status,
      JSON.stringify(body).slice(0, 80),
    );
  assert.equal(sent.length, 0);
  assert.equal(storage.map.size, 0);
  assert.throws(() => checkInput([{ type: "input_image" }]));
});
test("the day's limit holds, even with many at once", async () => {
  const { ask, sent, storage, env } = relay({ DAY_LIMIT: "0.1" });
  const all = await Promise.all(
    Array.from({ length: 30 }, (_, i) =>
      ask({ device: String(i).padStart(20, "0") }),
    ),
  );
  const good = all.filter((r) => r.status === 200).length;
  assert(good > 0 && good < 30);
  assert(
    all.filter((r) => r.status !== 200).every((r) => code(r) === "day_limit"),
  );
  assert.equal(sent.length, good);
  assert(storage.map.get("total").spent <= 0.1);
  // A new day opens it again and forgets who asked. The month carries on.
  const before = storage.map.get("total").monthSpent;
  env.now += 86400e3;
  assert.equal((await ask()).status, 200);
  assert(storage.map.get("total").monthSpent > before);
  assert.equal(
    [...storage.map.keys()].filter((k) => /device/.test(k)).length,
    1,
  );
});
test("midnight in China clears everything but the month's total", async () => {
  const { ask, storage, env } = relay();
  await ask();
  const midnight = nextDay(env.now);
  assert.equal(new Date(midnight).toISOString(), "2026-12-27T16:00:00.000Z");
  assert(nextDay(midnight) > midnight);
  const { monthSpent, salt } = storage.map.get("total");
  await newDay(storage, midnight + 1000);
  assert.deepEqual([...storage.map.keys()], ["total"]);
  const total = storage.map.get("total");
  assert.equal(total.spent, 0);
  assert.equal(total.monthSpent, monthSpent);
  assert.notEqual(total.salt, salt);
});
test("the month has its own limit", async () => {
  const { ask } = relay({ DAY_LIMIT: "1", MONTH_LIMIT: "0.001" });
  assert.equal(code(await ask()), "month_limit");
});
test("one browser can't use it all up", async () => {
  const fast = relay({ REQUESTS_PER_MINUTE: "2" });
  await fast.ask();
  await fast.ask();
  assert.equal(code(await fast.ask()), "slow_down");
  fast.env.now += 61e3;
  assert.equal((await fast.ask()).status, 200);
  const daily = relay({ REQUESTS_PER_STUDENT: "1" });
  await daily.ask();
  assert.equal(code(await daily.ask()), "student_limit");
  assert.equal((await daily.ask({ device: "b".repeat(20) })).status, 200);
  // Nothing about the network address is kept.
  assert(
    [...daily.storage.map.keys()].every((k) =>
      /^(total$|device:|hold:)/.test(k),
    ),
  );
});
test("a failing DeepSeek gives a plain reason and counts nothing", async () => {
  for (const [status, want] of [
    [402, "closed"],
    [401, "closed"],
    [429, "slow_down"],
    [500, "service_down"],
  ]) {
    const { ask, storage } = relay(
      {},
      () => new Response(KEY + " is wrong", { status }),
    );
    const r = await ask();
    assert.equal(code(r), want);
    assert(!r.text.includes(KEY));
    assert(Math.abs(storage.map.get("total").spent) < 1e-12);
  }
  const { ask } = relay({}, () => {
    throw Error("no route, key " + KEY);
  });
  const r = await ask();
  assert.equal(code(r), "service_down");
  assert(!r.text.includes(KEY));
});
test("an answer cut short keeps the full amount counted", async () => {
  const { ask, storage } = relay({}, () => new Response(line({ choices: [] })));
  await ask();
  assert(storage.map.get("total").spent > 0.007);
});
test("the chat can be switched off, and stays off without a key", async () => {
  assert.equal(code(await relay({ CHAT: "off" }).ask()), "closed");
  assert.equal(code(await relay({ DEEPSEEK_KEY: "" }).ask()), "closed");
  assert.equal(code(await relay({ MODEL: "other" }).ask()), "closed");
});
test("busy hours count double", () => {
  const usage = { prompt_tokens: 1e6, completion_tokens: 0 };
  const monday = Date.parse("2026-12-28T02:00:00Z");
  assert(busy(monday) && !busy(monday + 3 * 3600e3) && !busy(night));
  assert.equal(costOf("deepseek-flash", usage, monday), 0.3);
  assert.equal(costOf("deepseek-flash", usage, night), 0.15);
});
