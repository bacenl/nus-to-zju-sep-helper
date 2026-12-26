// Feedback storage and the optional ChatGPT connection.
// Protocol notes and sources are in docs/assistant.md.
import {
  appendFile,
  mkdir,
  readFile,
  rename,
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

// Tests may point these at a fake on this computer. Tokens never go elsewhere.
const local = (value) =>
  value && new URL(value).hostname === "127.0.0.1" ? value : null;
const AUTH = local(process.env.CROSSING_AUTH_URL) || "https://auth.openai.com";
const API = local(process.env.CROSSING_API_URL) || "https://api.openai.com";
const TOKENS = process.env.CROSSING_HOME || join(homedir(), ".crossing");
const DATA = process.env.CROSSING_DATA || join(import.meta.dirname, "data");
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
  await mkdir(TOKENS, { recursive: true, mode: 0o700 });
  const temp = file + "." + process.pid + ".tmp";
  await writeFile(temp, JSON.stringify(next), { mode: 0o600 });
  await rename(temp, file);
  account = next;
}
// Keep the registration so the next sign-in reuses it.
const forget = (saved) =>
  store({ hostId: saved.hostId, clientId: saved.clientId });

const pending = new Map();
async function startLogin(port) {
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
    ...(saved.clientId ? {} : { agent_name_hint: "Crossing" }),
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
  const res = await fetch(AUTH + "/api/accounts/oauth/token", {
    method: "POST",
    redirect: "error",
    body: new URLSearchParams({ ...fields, resource: RESOURCE }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = body.error?.code || body.error;
    throw new Problem(typeof code === "string" ? code : "signin_failed", 502);
  }
  return body;
}

async function checkIdToken(token, clientId, nonce) {
  const [head, body, signature] = String(token).split(".");
  const read = (part) => JSON.parse(Buffer.from(part, "base64url"));
  const { alg, kid } = read(head);
  const claims = read(body);
  const res = await fetch(AUTH + "/.well-known/jwks.json", {
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  const jwk = (await res.json()).keys.find((k) => k.kid === kid);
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

// ---- Chat

async function upstreamProblem(res) {
  const body = await res.json().catch(() => ({}));
  const code = body.error?.code;
  if (code) return new Problem(code, res.status);
  return new Problem(
    res.status === 401 ? "signed_out" : "chat_failed",
    res.status,
  );
}

let modelName;
async function model(token) {
  if (process.env.CROSSING_CHAT_MODEL) return process.env.CROSSING_CHAT_MODEL;
  if (modelName) return modelName;
  const res = await fetch(API + "/v1/models", {
    headers: { Authorization: "Bearer " + token },
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw await upstreamProblem(res);
  const found = (await res.json()).models?.find((m) => m.visibility === "list");
  if (!found) throw new Problem("no_model", 502);
  return (modelName = found.slug);
}

async function chat(req, res) {
  const { instructions, input, tools } = await readBody(req, 2000000);
  if (typeof instructions !== "string" || !Array.isArray(input))
    throw new Problem("bad_request");
  const token = await accessToken();
  const stop = new AbortController();
  res.on("close", () => stop.abort());
  const upstream = await fetch(API + "/v1/responses", {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: await model(token),
      instructions,
      input,
      tools,
      store: false,
      stream: true,
      include: ["reasoning.encrypted_content"],
    }),
    signal: stop.signal,
  });
  if (!upstream.ok) throw await upstreamProblem(upstream);
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-store",
  });
  for await (const part of upstream.body) res.write(part);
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

export async function handle(req, res) {
  const url = new URL(req.url, "http://127.0.0.1");
  const route = req.method + " " + url.pathname;
  const port = req.socket.localPort;
  const known = [
    "POST /feedback",
    "GET /chatgpt/login",
    "GET /auth/callback",
    "GET /chatgpt/status",
    "POST /chatgpt/logout",
    "POST /chatgpt/chat",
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
          "Close this tab and go back to Crossing. The chat is ready.",
        );
      } catch (error) {
        page(
          res,
          400,
          error.code === "declined"
            ? "Sign-in cancelled"
            : "Sign-in didn't work",
          "Close this tab, go back to Crossing and press Continue with ChatGPT to try again.",
        );
      }
      return true;
    }
    if (route === "GET /chatgpt/login") {
      // "none" is a link the person opened themselves. Other sites cannot send it.
      const site = req.headers["sec-fetch-site"];
      if (site && !["same-origin", "none"].includes(site))
        throw new Problem("forbidden", 403);
      res
        .writeHead(302, {
          Location: await startLogin(port),
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        })
        .end();
      return true;
    }
    if (req.headers["x-crossing"] !== "app")
      throw new Problem("forbidden", 403);
    if (route === "POST /feedback") reply(res, 200, await saveFeedback(req));
    if (route === "GET /chatgpt/status") {
      const saved = await load();
      reply(res, 200, {
        signedIn: Boolean(saved.access),
        plan: (saved.scope || "").split(" ").includes(PLAN_SCOPE),
      });
    }
    if (route === "POST /chatgpt/logout") {
      await logout();
      reply(res, 200, {});
    }
    if (route === "POST /chatgpt/chat") await chat(req, res);
  } catch (error) {
    if (res.headersSent) res.destroy();
    else
      reply(res, error.status || 502, {
        error: error instanceof Problem ? error.code : "unreachable",
      });
  }
  return true;
}
