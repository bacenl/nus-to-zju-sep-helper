// Feedback storage and the optional AI connection, by ChatGPT sign-in or API key.
// Protocol notes and sources are in docs/assistant.md.
import {
  appendFile,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import {
  createHash,
  createPublicKey,
  randomBytes,
  randomUUID,
  verify,
} from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { fromCompletions, toCompletions } from "../web/compatible.mjs";

// Tests may point these at a fake on this computer. Tokens never go elsewhere.
const local = (value) =>
  value && new URL(value).hostname === "127.0.0.1" ? value : null;
const AUTH = local(process.env.CROSSING_AUTH_URL) || "https://auth.openai.com";
const API = local(process.env.CROSSING_API_URL) || "https://api.openai.com";
const TOKENS = process.env.CROSSING_HOME || join(homedir(), ".crossing");
const DATA =
  process.env.CROSSING_DATA || join(import.meta.dirname, "..", "data");
const RESOURCE = "https://api.openai.com/v1";
const PLAN_SCOPE = "chatgpt.tokens.use.direct";
const SCOPE =
  "openid profile email offline_access resource.invoke " + PLAN_SCOPE;

class Problem extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}
const b64 = (bytes) => Buffer.from(bytes).toString("base64url");
const reply = (res, status, body) =>
  res
    .writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    })
    .end(JSON.stringify(body));

// ---- Log. For the person running the app, in the terminal and at /log. It is only
// in memory, so it is gone when the app stops and nothing is written to disk.
// Only steps, statuses and error codes. Never tokens, sign-in codes, account
// details, questions or answers.

const lines = [];
const safeCode = (v) => (/^[\w.-]{1,80}$/.test(v) ? v : "unrecognised");
export function log(event, detail = {}) {
  const line = [
    new Date().toISOString(),
    event,
    ...Object.entries(detail).map(([k, v]) => k + "=" + safeCode(String(v))),
  ].join(" ");
  console.log(line);
  lines.push(line);
  if (lines.length > 200) lines.shift();
}
// Every request to OpenAI or a chosen service goes through here, so that failures have a reason.
async function openai(step, url, options = {}, again = step === "answer") {
  const started = Date.now();
  let res;
  try {
    res = await fetch(url, { redirect: "error", ...options });
  } catch (error) {
    if (options.signal?.aborted && step === "answer") throw error;
    log("openai_failed", {
      step,
      reason: error.cause?.code || error.name,
      ms: Date.now() - started,
    });
    // A dropped connection is common on some networks. Nothing was answered yet,
    // so asking once more is safe.
    if (again && error.cause?.code === "ECONNRESET")
      return openai(step, url, options, false);
    throw new Problem("unreachable", 502);
  }
  log("openai", { step, status: res.status, ms: Date.now() - started });
  if (res.ok) return res;
  const body = await res.json().catch(() => ({}));
  const code = body.error?.code || body.error;
  const known = typeof code === "string" ? safeCode(code) : null;
  log("openai_refused", { step, status: res.status, code: known || "none" });
  if (known === "unsupported_country_region_territory")
    throw new Problem("region", 403);
  // The sign-in pages answer some places with a plain refusal and no code.
  if (!known && res.status === 403) throw new Problem("refused", 403);
  if (!known && res.status === 401) throw new Problem("signed_out", 401);
  throw new Problem(known || "openai_error", res.status);
}

async function readBody(req, limit) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > limit) throw new Problem("too_long", 413);
    parts.push(part);
  }
  try {
    return JSON.parse(Buffer.concat(parts));
  } catch {
    throw new Problem("bad_request");
  }
}

// ---- Feedback

async function saveFeedback(req) {
  const { text, page } = await readBody(req, 20000);
  if (typeof text !== "string" || !text.trim()) throw new Problem("empty");
  const short = (v) => String(v ?? "").slice(0, 200);
  const item = {
    id: randomUUID(),
    at: new Date().toISOString(),
    text: text.trim().slice(0, 5000),
    page: {
      view: short(page?.view),
      dialog: short(page?.dialog),
      size: short(page?.size),
    },
    status: "new",
  };
  await mkdir(DATA, { recursive: true });
  await appendFile(join(DATA, "feedback.jsonl"), JSON.stringify(item) + "\n");
  return { id: item.id };
}

// ---- ChatGPT sign-in

// Secrets live outside the project, readable only by this user.
async function saveSecret(file, value) {
  await mkdir(TOKENS, { recursive: true, mode: 0o700 });
  const temp = file + "." + process.pid + ".tmp";
  await writeFile(temp, JSON.stringify(value), { mode: 0o600 });
  await rename(temp, file);
}
const file = join(TOKENS, "chatgpt.json");
let account;
async function load() {
  if (account) return account;
  try {
    account = JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
    account = {};
  }
  return account;
}
async function store(next) {
  await saveSecret(file, next);
  account = next;
}
// Keep the registration so the next sign-in reuses it.
const forget = (saved) =>
  store({ hostId: saved.hostId, clientId: saved.clientId });

const pending = new Map();
async function startLogin(port) {
  await signingKeys();
  const saved = await load();
  const hostId = saved.hostId || "urn:uuid:" + randomUUID();
  if (!saved.hostId) await store({ ...saved, hostId });
  const attempt = {
    verifier: b64(randomBytes(48)),
    nonce: b64(randomBytes(24)),
    redirect: "http://127.0.0.1:" + port + "/auth/callback",
    clientId: saved.clientId,
    expires: Date.now() + 10 * 60000,
  };
  for (const [key, value] of pending)
    if (value.expires < Date.now()) pending.delete(key);
  const state = b64(randomBytes(24));
  pending.set(state, attempt);
  const url = new URL(AUTH + "/api/accounts/authorize");
  url.search = new URLSearchParams({
    client_id: saved.clientId || "dynamic_agent_client",
    ...(saved.clientId ? {} : { agent_name_hint: "NUS to ZJU SEP Helper" }),
    ext_agent_host_id: hostId,
    response_type: "code",
    redirect_uri: attempt.redirect,
    scope: SCOPE,
    resource: RESOURCE,
    state,
    nonce: attempt.nonce,
    code_challenge_method: "S256",
    code_challenge: b64(createHash("sha256").update(attempt.verifier).digest()),
  });
  return url.href;
}

async function tokenRequest(fields) {
  const res = await openai(
    fields.grant_type === "refresh_token" ? "refresh" : "token",
    AUTH + "/api/accounts/oauth/token",
    {
      method: "POST",
      body: new URLSearchParams({ ...fields, resource: RESOURCE }),
      signal: AbortSignal.timeout(20000),
    },
  );
  return res.json();
}
// Asked for before the student leaves for OpenAI, so that a blocked connection
// shows up before they type a password.
const signingKeys = async () =>
  (
    await (
      await openai("keys", AUTH + "/.well-known/jwks.json", {
        signal: AbortSignal.timeout(20000),
      })
    ).json()
  ).keys;

async function checkIdToken(token, clientId, nonce) {
  const [head, body, signature] = String(token).split(".");
  const read = (part) => JSON.parse(Buffer.from(part, "base64url"));
  const { alg, kid } = read(head);
  const claims = read(body);
  const jwk = (await signingKeys()).find((k) => k.kid === kid);
  const good =
    alg === "RS256" &&
    jwk &&
    verify(
      "RSA-SHA256",
      Buffer.from(head + "." + body),
      createPublicKey({ key: jwk, format: "jwk" }),
      Buffer.from(signature, "base64url"),
    ) &&
    claims.iss === "https://auth.openai.com" &&
    [claims.aud].flat().includes(clientId) &&
    claims.exp * 1000 > Date.now() &&
    claims.nonce === nonce;
  if (!good) throw new Problem("signin_failed", 502);
}

const tokenFields = (tokens, old = {}) => ({
  access: tokens.access_token,
  refresh: tokens.refresh_token || old.refresh,
  expires: Date.now() + (tokens.expires_in || 3600) * 1000,
  scope: tokens.scope ?? old.scope ?? "",
});

async function finishLogin(query) {
  const attempt = pending.get(query.get("state"));
  pending.delete(query.get("state"));
  if (!attempt || attempt.expires < Date.now())
    throw new Problem("signin_expired");
  if (query.has("iss") && query.get("iss") !== "https://auth.openai.com")
    throw new Problem("signin_failed");
  if (query.get("error"))
    throw new Problem(
      query.get("error") === "access_denied" ? "declined" : "signin_failed",
    );
  const clientId = attempt.clientId || query.get("client_id");
  if (!clientId || !query.get("code")) throw new Problem("signin_failed");
  const tokens = await tokenRequest({
    grant_type: "authorization_code",
    client_id: clientId,
    code: query.get("code"),
    code_verifier: attempt.verifier,
    redirect_uri: attempt.redirect,
  });
  await checkIdToken(tokens.id_token, clientId, attempt.nonce);
  const saved = await load();
  await store({
    hostId: saved.hostId,
    clientId,
    ...tokenFields(tokens, { scope: query.get("scope") || "" }),
  });
}

let refreshing;
async function accessToken() {
  const saved = await load();
  if (!saved.access) throw new Problem("signed_out", 401);
  if (saved.expires > Date.now() + 60000) return saved.access;
  // The refresh token rotates, so only one refresh may run at a time.
  refreshing ??= (async () => {
    try {
      const tokens = await tokenRequest({
        grant_type: "refresh_token",
        client_id: saved.clientId,
        refresh_token: saved.refresh,
      });
      if (account === saved)
        await store({ ...saved, ...tokenFields(tokens, saved) });
    } catch (error) {
      if (
        /^(invalid_grant|invalid_refresh_token|token_expired|refresh_token_\w+)$/.test(
          error.code,
        )
      ) {
        if (account === saved) await forget(saved);
        throw new Problem("signed_out", 401);
      }
      throw error;
    } finally {
      refreshing = null;
    }
  })();
  await refreshing;
  if (!account.access) throw new Problem("signed_out", 401);
  return account.access;
}

async function logout() {
  const saved = await load();
  await forget(saved);
  modelName = null;
  if (saved.refresh)
    await fetch(AUTH + "/api/accounts/oauth/revoke", {
      method: "POST",
      redirect: "error",
      body: new URLSearchParams({
        token: saved.refresh,
        token_type_hint: "refresh_token",
        client_id: saved.clientId,
      }),
      signal: AbortSignal.timeout(10000),
    }).catch(() => {});
}

// ---- API key. An alternative to signing in, for OpenAI or a compatible service.

const KEY_FILE = join(TOKENS, "api-key.json");
const OPENAI = API + "/v1";
// OpenAI's own middle choice between ability and cost, checked 27 December 2026.
const KEY_MODEL = "gpt-6.2-sol";
let apiKey;
async function loadKey() {
  if (apiKey !== undefined) return apiKey;
  try {
    apiKey = JSON.parse(await readFile(KEY_FILE, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
    apiKey = null;
  }
  return apiKey;
}
// The key goes to this address and nowhere else, so it must be a safe one.
function serviceAddress(value) {
  if (!value) return OPENAI;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Problem("bad_address");
  }
  const here = ["127.0.0.1", "localhost"].includes(url.hostname);
  if (
    !(url.protocol === "https:" || (here && url.protocol === "http:")) ||
    url.username ||
    url.search ||
    url.hash
  )
    throw new Problem("bad_address");
  return url.href.replace(/\/+$/, "");
}
async function withKey(request) {
  try {
    return await request();
  } catch (error) {
    if (error.status === 401) throw new Problem("bad_key", 401);
    throw error;
  }
}
async function saveKey(req) {
  const body = await readBody(req, 5000);
  const text = (v) => (typeof v === "string" ? v.trim() : "");
  const key = text(body.key),
    url = serviceAddress(text(body.url)),
    model = text(body.model) || (url === OPENAI ? KEY_MODEL : "");
  if (!/^[\x21-\x7e]{8,500}$/.test(key)) throw new Problem("bad_key");
  if (!model || model.length > 200) throw new Problem("model_missing");
  // Try the key once, so a wrong one is noticed now. This costs nothing.
  try {
    await withKey(() =>
      openai("key", url + "/models", {
        headers: { Authorization: "Bearer " + key },
        signal: AbortSignal.timeout(20000),
      }),
    );
  } catch (error) {
    // Some services have no list of models.
    if (error.status !== 404) throw error;
  }
  const next = { key, url, model };
  await saveSecret(KEY_FILE, next);
  apiKey = next;
  log("key_saved", { service: new URL(url).hostname });
}
async function removeKey() {
  await rm(KEY_FILE, { force: true });
  apiKey = null;
  log("key_removed");
}

// ---- Chat

let modelName;
async function model(token) {
  if (process.env.CROSSING_CHAT_MODEL) return process.env.CROSSING_CHAT_MODEL;
  if (modelName) return modelName;
  const res = await openai("models", API + "/v1/models", {
    headers: { Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(20000),
  });
  const found = (await res.json()).models?.find((m) => m.visibility === "list");
  if (!found) throw new Problem("no_model", 502);
  return (modelName = found.slug);
}

async function chat(req, res) {
  const { instructions, input, tools } = await readBody(req, 2000000);
  if (typeof instructions !== "string" || !Array.isArray(input))
    throw new Problem("bad_request");
  const key = await loadKey();
  const token = key ? key.key : await accessToken();
  const question = {
    model: key ? key.model : await model(token),
    instructions,
    input,
    tools,
  };
  const translate = key && key.url !== OPENAI;
  const stop = new AbortController();
  res.on("close", () => stop.abort());
  const send = () =>
    openai(
      "answer",
      translate ? key.url + "/chat/completions" : OPENAI + "/responses",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          translate
            ? toCompletions(question)
            : {
                ...question,
                store: false,
                stream: true,
                // Lookups do the hard thinking, so the model need not.
                reasoning: { effort: "low" },
                include: ["reasoning.encrypted_content"],
              },
        ),
        signal: stop.signal,
      },
    );
  const upstream = await (key ? withKey(send) : send());
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-store",
  });
  if (translate)
    for await (const event of fromCompletions(upstream.body))
      res.write("data: " + JSON.stringify(event) + "\n\n");
  else for await (const part of upstream.body) res.write(part);
  res.end();
}

// ---- Routes. Returns false when the request belongs to the static server.

function page(res, status, title, text) {
  res
    .writeHead(status, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    })
    .end(
      `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><body style="font:18px/1.5 'Segoe UI',sans-serif;max-width:480px;margin:18vh auto;padding:0 20px;color:#192843"><h1>${title}</h1><p>${text}</p></body></html>`,
    );
}

const HELP = {
  region: [
    "ChatGPT isn't available here",
    "OpenAI doesn't offer this service in the country or region this computer is connecting from. Everything else still works.",
  ],
  refused: [
    "OpenAI refused the connection",
    "This usually means OpenAI doesn't offer its service where this computer is connecting from. Everything else still works.",
  ],
  unreachable: [
    "Can't reach OpenAI",
    "This computer couldn't connect to OpenAI. Check your internet connection, then try again.",
  ],
  declined: [
    "Sign-in cancelled",
    "You chose not to allow it. Go back to the app if you change your mind.",
  ],
  signin_expired: [
    "That sign-in link expired",
    "Go back to the app and press Continue with ChatGPT to start again.",
  ],
};
// The chat panel shows this while the student is still looking at it.
let lastProblem = "";
function failurePage(res, error) {
  const code = error instanceof Problem ? error.code : "internal";
  lastProblem = safeCode(code);
  const [title, text] = HELP[code] || [
    "Sign-in didn't work",
    "Go back to the app and press Continue with ChatGPT to try again.",
  ];
  page(
    res,
    error.status || 500,
    title,
    `${text}</p><p style="font-size:14px;color:#56657d">Reason: ${safeCode(code)} · <a href="/log">See the log</a>`,
  );
}

export async function handle(req, res) {
  const url = new URL(req.url, "http://127.0.0.1");
  const route = req.method + " " + url.pathname;
  const port = req.socket.localPort;
  const known = [
    "POST /feedback",
    "GET /log",
    "GET /chatgpt/login",
    "GET /auth/callback",
    "GET /chatgpt/status",
    "POST /chatgpt/logout",
    "POST /chatgpt/chat",
    "POST /chatgpt/key",
    "POST /chatgpt/key/remove",
  ];
  if (!known.includes(route)) return false;
  // Refuse other websites, including ones that point their own name at us.
  if (!["127.0.0.1:" + port, "localhost:" + port].includes(req.headers.host)) {
    reply(res, 403, { error: "forbidden" });
    return true;
  }
  try {
    if (route === "GET /auth/callback") {
      try {
        await finishLogin(url.searchParams);
        page(
          res,
          200,
          "You're signed in",
          "Close this tab and go back to the app. The chat is ready.",
        );
        log("signed_in");
        lastProblem = "";
      } catch (error) {
        log("signin_failed", { code: error.code || error.name });
        failurePage(res, error);
      }
      return true;
    }
    if (route === "GET /chatgpt/login" || route === "GET /log") {
      // "none" is a link the person opened themselves. Other sites cannot send it.
      const site = req.headers["sec-fetch-site"];
      if (site && !["same-origin", "none"].includes(site))
        throw new Problem("forbidden", 403);
    }
    if (route === "GET /log") {
      res
        .writeHead(200, {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        })
        .end(
          "NUS to ZJU SEP Helper log, newest last. It holds no sign-ins, questions or answers.\n\n" +
            lines.slice(-300).join("\n"),
        );
      return true;
    }
    if (route === "GET /chatgpt/login") {
      try {
        const Location = await startLogin(port);
        log("signin_started");
        lastProblem = "";
        res
          .writeHead(302, {
            Location,
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
          })
          .end();
      } catch (error) {
        log("signin_failed", { code: error.code || error.name });
        failurePage(res, error);
      }
      return true;
    }
    if (req.headers["x-crossing"] !== "app")
      throw new Problem("forbidden", 403);
    if (route === "POST /feedback") reply(res, 200, await saveFeedback(req));
    if (route === "GET /chatgpt/status") {
      const saved = await load(),
        key = await loadKey();
      reply(res, 200, {
        // Where questions go and which model answers. Never the key itself.
        ...(key && {
          key: {
            service: key.url === OPENAI ? "OpenAI" : new URL(key.url).host,
            model: key.model,
          },
        }),
        signedIn: Boolean(saved.access),
        problem: lastProblem,
        plan: (saved.scope || "").split(" ").includes(PLAN_SCOPE),
      });
    }
    if (route === "POST /chatgpt/logout") {
      await logout();
      reply(res, 200, {});
    }
    if (route === "POST /chatgpt/key") {
      await saveKey(req);
      reply(res, 200, {});
    }
    if (route === "POST /chatgpt/key/remove") {
      await removeKey();
      reply(res, 200, {});
    }
    if (route === "POST /chatgpt/chat") await chat(req, res);
  } catch (error) {
    if (!res.destroyed)
      log("request_failed", {
        route: url.pathname.slice(1).replace("/", "."),
        code: error.code || error.name,
      });
    if (res.headersSent) res.destroy();
    else
      reply(res, error.status || 502, {
        error: error instanceof Problem ? error.code : "unreachable",
      });
  }
  return true;
}
