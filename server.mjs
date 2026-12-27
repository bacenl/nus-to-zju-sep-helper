import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { handle } from "./server/assistant.mjs";
const types = {
  html: "text/html",
  css: "text/css",
  mjs: "text/javascript",
  json: "application/json",
};
// Keep 4180 for normal use. Saved plans belong to one address.
const port = Number(process.env.PORT) || 4180;
// Shows buttons that replay the first visit. See web/debug.mjs.
const debug = process.env.CROSSING_DEBUG === "1";
// The page's chat is the only other address the page may talk to.
const { chat = "" } = JSON.parse(
  await readFile(new URL("./web/config.json", import.meta.url)),
);
const moduleCache = new Map();
async function prerequisite(code) {
  const data = JSON.parse(
    await readFile(new URL("./web/nus.json", import.meta.url)),
  );
  const key = data.year + code;
  if (
    !/^\d{4}-\d{4}$/.test(data.year) ||
    !data.courses.some((m) => m.code === code)
  )
    throw Error();
  if (!moduleCache.has(key)) {
    const upstream = await fetch(
      "https://api.nusmods.com/v2/" + data.year + "/modules/" + code + ".json",
      { redirect: "error", signal: AbortSignal.timeout(12000) },
    );
    if (!upstream.ok) throw Error();
    const m = await upstream.json();
    if (m.moduleCode !== code) throw Error();
    moduleCache.set(key, JSON.stringify({ tree: m.prereqTree ?? null }));
  }
  return moduleCache.get(key);
}
createServer(async (req, res) => {
  const path = req.url === "/" ? "/index.html" : req.url;
  try {
    if (await handle(req, res)) return;
    // Refuse other websites that point their own name at this computer.
    if (!["127.0.0.1:" + port, "localhost:" + port].includes(req.headers.host))
      throw Error();
    const match = path.match(/^\/requirements\/([A-Z]{2,6}\d{4}[A-Z]{0,3})$/);
    if (
      match &&
      req.method === "GET" &&
      req.headers["x-crossing"] === "lookup"
    ) {
      const body = await prerequisite(match[1]);
      res.writeHead(200, { "Content-Type": "application/json" }).end(body);
      return;
    }
    if (
      !/^\/[a-z]+\.(html|css|mjs|json)$/.test(path) &&
      !/^\/semesters\/(\d{4}-\d{4}-[12]\/)?[a-z]+\.json$/.test(path)
    )
      throw Error();
    let data = await readFile(new URL("./web" + path, import.meta.url));
    if (debug && path === "/index.html")
      data = data.toString().replace("<html", "<html data-debug");
    res
      .writeHead(200, {
        "Content-Type": types[path.split(".")[1]] + "; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": `default-src 'self'; connect-src 'self' ${chat}; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'`,
      })
      .end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
