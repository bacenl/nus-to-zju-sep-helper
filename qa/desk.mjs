// Lets a tester without MCP access use the same screen through a command.
// node qa/desk.mjs serve <url> <persona> <out> <port>     then     node desk.mjs <tool> '<json>' (from the desk folder)
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const [, , url, persona, out, port] = process.argv.slice(1);
const p = spawn(
  process.execPath,
  [fileURLToPath(new URL("./screen.mjs", import.meta.url))],
  {
    env: {
      ...process.env,
      SCREEN: JSON.stringify({
        url,
        out: resolve(out),
        persona: resolve(persona),
      }),
    },
    stdio: ["pipe", "pipe", "inherit"],
    windowsHide: true,
  },
);
p.on("exit", () => process.exit(1));
const waiting = new Map();
let id = 0;
createInterface({ input: p.stdout }).on("line", (l) => {
  const m = JSON.parse(l);
  waiting.get(m.id)?.(m.result);
  waiting.delete(m.id);
});
createServer(async (req, res) => {
  let body = "";
  for await (const c of req) body += c;
  const { name, arguments: args } = JSON.parse(body);
  const n = ++id;
  const result = await new Promise((r) => {
    waiting.set(n, r);
    p.stdin.write(
      JSON.stringify({
        id: n,
        method: "tools/call",
        params: { name, arguments: args },
      }) + "\n",
    );
  });
  res.end(JSON.stringify(result));
}).listen(+port, "127.0.0.1", () => console.log("desk ready"));
