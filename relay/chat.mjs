// Answers Ask AI on the public page. It adds this app's own instructions and tools, and
// passes the answer on. Nothing about a question is stored or logged. See docs/relay.md.
import { INSTRUCTIONS, aboutStudent, tools } from "../web/advisor.mjs";
import { toCompletions } from "../web/compatible.mjs";

const most = {
  body: 200_000,
  profile: 30_000,
  items: 300,
  question: 8_000,
};
// For a million tokens at DeepSeek's busy hours, checked 27 December 2026. Other hours
// count half. A model that isn't here is refused.
export const PRICES = {
  "deepseek-flash": { hit: 0.006, miss: 0.3, out: 1.2 },
  "deepseek-v4-pro": { hit: 0.044, miss: 1.32, out: 3.96 },
};
// 01:00–04:00 and 06:00–10:00 UTC on weekdays. Chinese holidays are
// counted as busy too, which only makes the count a little too high.
export function busy(now) {
  const d = new Date(now),
    h = d.getUTCHours();
  return d.getUTCDay() % 6 > 0 && ((h >= 1 && h < 4) || (h >= 6 && h < 10));
}
export function costOf(model, usage, now) {
  const p = PRICES[model],
    hit = usage.prompt_cache_hit_tokens || 0,
    miss = usage.prompt_tokens - hit;
  const full =
    (hit * p.hit + miss * p.miss + usage.completion_tokens * p.out) / 1e6;
  return busy(now) ? full : full / 2;
}

class Refused extends Error {
  constructor(code, status) {
    super(code);
    this.status = status;
  }
}
const TOOL_NAMES = new Set(tools().map((x) => x.name));
const text = (v, limit) => typeof v === "string" && v.length <= limit;
// Only what this app's own chat sends. Everything else is refused, and each part is
// rebuilt field by field.
export function checkInput(input) {
  const bad = () => {
    throw new Refused("bad_request", 400);
  };
  if (!Array.isArray(input) || !input.length) bad();
  if (input.length > most.items) throw new Refused("too_long", 413);
  return input.map((x) => {
    const long = most.body;
    if (x?.type === "message" && x.role === "user") {
      if (typeof x.content !== "string") bad();
      if (x.content.length > most.question) throw new Refused("too_long", 413);
      return { type: "message", role: "user", content: x.content };
    }
    if (x?.type === "message" && x.role === "assistant") {
      const said = x.content?.[0]?.text;
      if (!text(said, long)) bad();
      return { type: "message", role: "assistant", content: [{ text: said }] };
    }
    if (x?.type === "reasoning" && text(x.text, long))
      return { type: "reasoning", text: x.text };
    if (
      x?.type === "function_call" &&
      TOOL_NAMES.has(x.name) &&
      text(x.call_id, 200) &&
      text(x.arguments, long)
    )
      return {
        type: "function_call",
        call_id: x.call_id,
        name: x.name,
        arguments: x.arguments,
      };
    if (
      x?.type === "function_call_output" &&
      text(x.call_id, 200) &&
      text(x.output, long)
    )
      return {
        type: "function_call_output",
        call_id: x.call_id,
        output: x.output,
      };
    return bad();
  });
}

const number = (value, or) => (Number(value) > 0 ? Number(value) : or);
const settings = (env) => ({
  model: env.MODEL || "deepseek-flash",
  effort: env.EFFORT || "low",
  output: number(env.MAX_OUTPUT_TOKENS, 6000),
  caps: {
    day: number(env.DAY_LIMIT, 0.5),
    month: number(env.MONTH_LIMIT, 5),
    perDevice: number(env.REQUESTS_PER_STUDENT, 150),
    perMinute: number(env.REQUESTS_PER_MINUTE, 20),
  },
});

// The page's address, and the app running on a student's own computer.
export const allowed = (origin, env) =>
  (env.PAGES || "").split(" ").includes(origin) ||
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin);

async function answer(request, env, ctx, now) {
  const { model, effort, output, caps } = settings(env);
  if (env.CHAT !== "on" || !env.DEEPSEEK_KEY || !PRICES[model])
    throw new Refused("closed", 503);
  if (+request.headers.get("Content-Length") > most.body)
    throw new Refused("too_long", 413);
  const raw = await request.arrayBuffer();
  if (raw.byteLength > most.body) throw new Refused("too_long", 413);
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    throw new Refused("bad_request", 400);
  }
  const profile = body?.profile ?? null;
  if (!/^[\w-]{16,64}$/.test(body?.device))
    throw new Refused("bad_request", 400);
  if (profile && typeof profile !== "object")
    throw new Refused("bad_request", 400);
  if (profile && JSON.stringify(profile).length > most.profile)
    throw new Refused("too_long", 413);
  const question = {
    ...toCompletions({
      model,
      instructions: INSTRUCTIONS + "\n" + aboutStudent(profile),
      input: checkInput(body.input),
      tools: tools(),
    }),
    max_tokens: output,
    stream_options: { include_usage: true },
    ...(effort === "none"
      ? { thinking: { type: "disabled" } }
      : { reasoning_effort: effort }),
  };
  // More tokens than this text can have, counted as in busy hours.
  const price = PRICES[model];
  const hold =
    (JSON.stringify(question).length * price.miss + output * price.out) / 1e6;
  const limits = env.LIMITS.get(env.LIMITS.idFromName("all"));
  const turn = await limits.start({ device: body.device, hold }, caps);
  if (turn.error) throw new Refused(turn.error, 429);
  let upstream;
  try {
    upstream = await fetch(
      (env.DEEPSEEK_URL || "https://api.deepseek.com") + "/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.DEEPSEEK_KEY,
          "Content-Type": "application/json",
        },
        // A scrambled number that changes daily, so DeepSeek can tell students apart
        // to stop abuse without learning who they are.
        body: JSON.stringify({ ...question, user_id: turn.user }),
      },
    );
  } catch {
    ctx.waitUntil(limits.finish(turn.id, 0));
    throw new Refused("service_down", 502);
  }
  if (!upstream.ok) {
    // Refused before any work was done, so nothing counts.
    await upstream.body?.cancel();
    ctx.waitUntil(limits.finish(turn.id, 0));
    // Students can't fix these.
    if ([401, 402].includes(upstream.status)) throw new Refused("closed", 503);
    throw new Refused(
      upstream.status === 429 ? "slow_down" : "service_down",
      upstream.status === 429 ? 429 : 502,
    );
  }
  // The answer passes through untouched. Only the end is read, for its token count.
  let tail = new Uint8Array();
  const through = new TransformStream({
    transform(part, out) {
      out.enqueue(part);
      const joined = new Uint8Array(tail.length + part.length);
      joined.set(tail);
      joined.set(part, tail.length);
      tail = joined.slice(-3000);
    },
    flush() {
      const found = new TextDecoder()
        .decode(tail)
        .split("\n")
        .findLast((line) => line.includes('"prompt_tokens"'));
      let usage;
      try {
        usage = JSON.parse(found.slice(found.indexOf("{"))).usage;
      } catch {}
      if (usage)
        ctx.waitUntil(limits.finish(turn.id, costOf(model, usage, now)));
    },
  });
  return new Response(upstream.body.pipeThrough(through), {
    headers: { "Content-Type": "text/event-stream" },
  });
}

export async function handle(request, env, ctx, now = Date.now()) {
  const origin = request.headers.get("Origin") || "";
  const { pathname } = new URL(request.url);
  if (pathname !== "/chat") return new Response(null, { status: 404 });
  if (request.method !== "POST" || !allowed(origin, env))
    return new Response(null, { status: 403 });
  let res;
  try {
    res = await answer(request, env, ctx, now);
  } catch (error) {
    const known = error instanceof Refused;
    res = Response.json(
      { error: known ? error.message : "service_down" },
      { status: known ? error.status : 502 },
    );
  }
  res.headers.set("Access-Control-Allow-Origin", origin);
  res.headers.set("Vary", "Origin");
  res.headers.set("Cache-Control", "no-store");
  return res;
}
