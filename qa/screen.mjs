// The student's eyes and hands. An MCP server over stdio that exposes only a screen.
// Every action costs simulated seconds, glances are blurry, and typing has typos.
import { chromium } from "playwright-core";
import { createInterface } from "node:readline";
import {
  appendFileSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
} from "node:fs";

const { url, out, persona: file } = JSON.parse(process.env.SCREEN);
const persona = JSON.parse(readFileSync(file));
const { hands, eyes, patienceMinutes, transcript, viewport } = persona;
mkdirSync(out, { recursive: true });
const origin = new URL(url).origin;
let clock = 0,
  step = 0,
  page,
  helper,
  notices = [],
  hasTranscript = false,
  wrongFile = !!persona.wrongFile,
  clipboard = "haha ok see you at 7 outside the canteen, bring my charger pls",
  selectOpen = null,
  left = false,
  printing;
const milestones = {};
let seed = persona.seed || 7;
const random = () => (seed = (seed * 16807) % (2 ** 31 - 1)) / (2 ** 31 - 1);
const log = (x) =>
  appendFileSync(out + "/trace.jsonl", JSON.stringify(x) + "\n");
const mmss = () =>
  Math.floor(clock / 60) +
  "m" +
  String(Math.round(clock % 60)).padStart(2, "0") +
  "s";

async function start() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport,
    serviceWorkers: "block",
  });
  helper = await context.newPage();
  // Local app only. Nothing the student clicks can reach a live site.
  await context.route("**/*", (r) => {
    const u = r.request().url();
    return u.startsWith(origin) || /^(data|blob|about):/.test(u)
      ? r.continue()
      : r.abort();
  });
  await context.exposeBinding("__print", async () => {
    // Deferred so the page's click handler finishes before the print view is captured.
    printing = new Promise((r) => setTimeout(r, 50)).then(async () => {
      const n = (milestones.pdfs = (milestones.pdfs || 0) + 1);
      await page.emulateMedia({ media: "print" });
      await page.pdf({
        path: `${out}/export-${n}.pdf`,
        preferCSSPageSize: true,
      });
      await page.emulateMedia({ media: "screen" });
      await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    });
    notices.push(
      "The browser's print window popped up with a page preview. You picked Save as PDF, and the file is in Downloads.",
    );
  });
  await context.addInitScript(() => (window.print = () => window.__print()));
  // What the page copies is what the student pastes next.
  await context.exposeBinding("__copy", (_, text) => (clipboard = text));
  await context.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: (text) => window.__copy(text) },
    }),
  );
  // What an earlier visit left in the browser.
  if (persona.saved)
    await context.addInitScript((saved) => {
      if (!localStorage.length)
        for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, v);
    }, persona.saved);
  page = await context.newPage();
  page.on("dialog", (d) => {
    notices.push(`A small browser box said "${d.message()}". You pressed OK.`);
    d.accept();
  });
  page.on("pageerror", (e) =>
    log({ kind: "pageerror", step, error: String(e) }),
  );
  page.on("filechooser", async (f) => {
    const types = await f.element().getAttribute("accept");
    if (hasTranscript && (!types || types.includes(".pdf"))) {
      if (wrongFile) {
        wrongFile = false;
        await f.setFiles({
          name: "lecture-notes-week3.pdf",
          mimeType: "application/pdf",
          buffer: await makePdf("<h2>Week 3</h2><p>Read chapter 4.</p>"),
        });
        return notices.push(
          "A file picker opened and you chose the top PDF without looking at its name.",
        );
      }
      await f.setFiles(out + "/transcript.pdf");
      return notices.push(
        "A file picker opened and you chose your transcript PDF.",
      );
    }
    notices.push(
      `A file picker opened. It only lets you choose ${types || "any file"}. ` +
        (hasTranscript
          ? "Your transcript is a PDF, so it is greyed out."
          : "You have no such file here. You would have to go and get your transcript first.") +
        " You cancelled it.",
    );
  });
  context.on("page", async (p) => {
    if (p === page || p === helper) return;
    await p.waitForURL(/./, { timeout: 2000 }).catch(() => {});
    notices.push(
      "A new tab opened but the site would not load on this wifi. You closed it.",
    );
    log({ kind: "external", step });
    await p.close().catch(() => {});
  });
  await page.goto(url);
  await page.waitForTimeout(600);
}
const wordsIn = (box) =>
  page.evaluate((b) => {
    const root =
      [...document.querySelectorAll("dialog[open]")].at(-1) || document.body;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let words = 0;
    while (walk.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      const r = range.getBoundingClientRect();
      if (
        r.width &&
        r.bottom > b.y &&
        r.top < b.y + b.height &&
        r.right > b.x &&
        r.left < b.x + b.width
      )
        words +=
          walk.currentNode.textContent.trim().split(/\s+/).filter(Boolean)
            .length +
          (walk.currentNode.textContent.match(/[\u4e00-\u9fff]/g) || []).length;
    }
    return words;
  }, box);
async function makePdf(content) {
  const sheet = await page.context().browser().newPage();
  await sheet.setContent(content);
  const file = await sheet.pdf();
  await sheet.close();
  return file;
}
async function measure() {
  const s = await page.evaluate(() => ({ ...localStorage })).catch(() => ({}));
  const plan = JSON.parse(
    Object.entries(s).find(([k]) => k.startsWith("crossing-"))?.[1] || "{}",
  );
  const saved = (s.completed || "").split(" ").filter(Boolean);
  const now = {
    modulesSaved: saved.length,
    modulesCorrect: saved.filter((c) => transcript.includes(c)).length,
    modulesTaken: transcript.length,
    // The student may not notice that these never made it in.
    ...(saved.length && hasTranscript
      ? { missingFromProfile: transcript.filter((c) => !saved.includes(c)) }
      : {}),
    targets: (s.targets || "").split(" ").filter(Boolean).length,
    plans: plan.plans?.length || 0,
    bestPlanSize: Math.max(
      0,
      ...(plan.plans || []).map((p) => Object.keys(p).length),
    ),
    mappings: Object.values(plan.maps || {}).filter((x) => x.length).length,
    pdfs: milestones.pdfs || 0,
  };
  for (const [k, v] of Object.entries({
    firstModuleSaved: now.modulesSaved,
    firstCourseAdded: now.bestPlanSize,
    firstMapping: now.mappings,
    firstPdf: now.pdfs,
  }))
    if (v && milestones[k] == null) milestones[k] = Math.round(clock);
  const { pdfs, ...reachedAtSeconds } = milestones;
  writeFileSync(
    out + "/metrics.json",
    JSON.stringify(
      {
        persona: persona.id,
        simulatedSeconds: Math.round(clock),
        steps: step,
        usedTranscript: hasTranscript,
        left,
        ...now,
        reachedAtSeconds,
      },
      null,
      1,
    ),
  );
}
async function glance() {
  const sharp = await page.screenshot({ type: "png" });
  writeFileSync(`${out}/${String(step).padStart(3, "0")}.png`, sharp);
  // Blurry on purpose: layout and headings are clear, small print needs read_closely.
  return helper.evaluate(
    async ([src, f]) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const a = document.createElement("canvas");
      a.width = img.width * f;
      a.height = img.height * f;
      a.getContext("2d").drawImage(img, 0, 0, a.width, a.height);
      const b = document.createElement("canvas");
      b.width = img.width;
      b.height = img.height;
      b.getContext("2d").drawImage(a, 0, 0, b.width, b.height);
      return b.toDataURL("image/jpeg", 0.8).split(",")[1];
    },
    ["data:image/png;base64," + sharp.toString("base64"), eyes.glanceSharpness],
  );
}
const thought = {
  type: "string",
  description:
    "What is going through your head right now, in your own words. What do you think this is, and what do you expect to happen?",
};
const xy = { x: { type: "number" }, y: { type: "number" } };
const tool = (
  name,
  description,
  properties = {},
  required = Object.keys(properties),
) => ({
  name,
  description,
  inputSchema: {
    type: "object",
    properties: { thought, ...properties },
    required: ["thought", ...required],
  },
});
const tools = [
  tool(
    "look",
    "Glance at the screen. You get the general shape and the big text. Small text is blurry.",
  ),
  tool(
    "read_closely",
    "Lean in and actually read the part of the screen around a point. Takes time, more if there is a lot of text.",
    xy,
  ),
  tool("click", "Click a point on the screen.", xy),
  tool(
    "type",
    "Type on the keyboard into whatever you last clicked. You type slowly and sometimes slip.",
    { text: { type: "string" } },
  ),
  tool(
    "press",
    "Press one key.",
    {
      key: {
        type: "string",
        enum: [
          "Enter",
          "Tab",
          "Escape",
          "Backspace",
          "Delete",
          "ControlOrMeta+a",
        ],
      },
      times: { type: "number" },
    },
    ["key"],
  ),
  tool("scroll", "Scroll with the mouse over a point.", {
    ...xy,
    direction: { type: "string", enum: ["up", "down"] },
  }),
  tool(
    "choose",
    "Pick an option from a dropdown list you just opened, by its text.",
    { option: { type: "string" } },
  ),
  tool("paste", "Paste whatever you copied last into what you last clicked."),
  tool("reload", "Refresh the page."),
  tool("go_back", "Press the browser's Back button."),
  tool(
    "dig_out_transcript",
    "Stop, log in to the school portal, find and download your transcript. Annoying, takes a good while. Afterwards you know exactly which mods you took.",
  ),
  tool(
    "leave",
    "Close the laptop, because you are done or because you have had enough.",
    {
      gave_up: { type: "boolean" },
      what_i_think_this_site_does: { type: "string" },
      what_i_ended_up_with: { type: "string" },
      worst_moments: {
        type: "array",
        items: { type: "string" },
        description: "Most annoying first",
      },
      good_moments: { type: "array", items: { type: "string" } },
      would_use_again_1_to_5: { type: "number" },
    },
  ),
];
async function call(name, a) {
  step++;
  const before = clock;
  let note = "",
    planted = "",
    crop;
  if (left)
    return {
      content: [{ type: "text", text: "You already left. Stop here." }],
    };
  // Whatever you do, you then need a moment to take in the result.
  if (name !== "read_closely") clock += eyes.glanceSeconds;
  if (name === "read_closely") {
    const width = Math.min(560, viewport.width),
      height = 330;
    crop = {
      x: Math.max(0, Math.min(viewport.width - width, a.x - width / 2)),
      y: Math.max(0, Math.min(viewport.height - height, a.y - height / 2)),
      width,
      height,
    };
    clock += 2 + (await wordsIn(crop)) / eyes.wordsPerSecond;
  } else if (name === "click") {
    clock += hands.clickSeconds;
    selectOpen = await page.evaluateHandle(
      ([x, y]) => document.elementFromPoint(x, y)?.closest("select"),
      [a.x, a.y],
    );
    const options = await selectOpen.evaluate(
      (s) => s && !s.disabled && [...s.options].map((o) => o.text),
    );
    if (options) note = "A dropdown list opened: " + options.join(" | ");
    else {
      selectOpen = null;
      // Real hands double-click, or land a little off. The trace says so.
      const slip = random();
      if (slip < 0.05) planted = "double click";
      else if (slip < 0.08) planted = "missed by 18 pixels";
      const off = planted.startsWith("missed") ? 18 : 0;
      await page.mouse.click(a.x + off, a.y + off, {
        clickCount: planted === "double click" ? 2 : 1,
      });
    }
  } else if (name === "type") {
    let typed = "";
    for (const ch of String(a.text)) {
      clock += 1 / hands.charsPerSecond;
      typed += /[a-z0-9]/i.test(ch) && random() < hands.typoRate ? "" : ch;
    }
    await page.keyboard.type(typed);
  } else if (name === "paste") {
    clock += 2;
    await page.evaluate((text) => {
      const box = document.activeElement;
      const data = new DataTransfer();
      data.setData("text", text);
      const go = box.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
      if (go) document.execCommand("insertText", false, text);
    }, clipboard);
  } else if (name === "reload" || name === "go_back") {
    clock += 3;
    if (name === "reload") await page.reload();
    else {
      await page.goBack({ timeout: 3000 }).catch(() => {});
      if (!page.url().startsWith(origin)) {
        note = "You left the site. You opened the link again.";
        await page.goto(url);
      }
    }
  } else if (name === "press") {
    for (let i = 0; i < Math.min(60, a.times || 1); i++) {
      await page.keyboard.press(a.key);
      clock += 0.4;
    }
  } else if (name === "scroll") {
    clock += 2;
    await page.mouse.move(a.x, a.y);
    await page.mouse.wheel(0, a.direction === "up" ? -450 : 450);
  } else if (name === "choose") {
    clock += 3;
    if (!selectOpen) note = "No dropdown is open.";
    else
      await selectOpen
        .asElement()
        .selectOption({ label: a.option })
        .catch(() => (note = "That is not in the list."));
    selectOpen = null;
  } else if (name === "dig_out_transcript") {
    clock += hasTranscript ? 5 : persona.transcriptMinutes * 60;
    if (!hasTranscript) {
      writeFileSync(
        out + "/transcript.pdf",
        await makePdf(
          "<h2>National University of Singapore</h2><p>Unofficial transcript</p>" +
            persona.transcriptText
              .split(/, (?=[A-Z]{2,4}\d{4})/)
              .map((line) => `<p>${line.replace(/[&<]/g, " ")}</p>`)
              .join(""),
        ),
      );
    }
    hasTranscript = true;
    clipboard = persona.transcriptText;
    note =
      "It downloaded as transcript.pdf and you have it open. Mods you took: " +
      persona.transcriptText;
  } else if (name === "look") {
    // Only the glance itself.
  } else if (name === "leave") {
    left = true;
    writeFileSync(out + "/exit.json", JSON.stringify(a, null, 1));
  } else throw Error("unknown tool " + name);
  await page.waitForTimeout(500);
  await printing;
  const blurred = await glance();
  await measure();
  const said = notices.splice(0);
  log({
    kind: "step",
    step,
    at: mmss(),
    cost: Math.round(clock - before),
    tool: name,
    ...a,
    note,
    ...(planted && { planted }),
    notices: said,
  });
  if (left)
    return {
      content: [{ type: "text", text: "You closed the laptop. Stop here." }],
    };
  const image = crop
    ? (await page.screenshot({ clip: crop, type: "png" })).toString("base64")
    : blurred;
  const over = clock / 60 - patienceMinutes;
  const text = [
    note,
    ...said,
    `You have been at this for ${mmss()}.`,
    over > 0
      ? "You are out of patience. Leave now."
      : over > -5
        ? "You are getting tired of this."
        : "",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    content: [
      { type: "text", text },
      {
        type: "image",
        data: image,
        mimeType: crop ? "image/png" : "image/jpeg",
      },
    ],
  };
}
const ready = start();
const reply = (id, x) =>
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, ...x }) + "\n");
let queue = Promise.resolve();
createInterface({ input: process.stdin })
  .on("line", (line) => {
    const { id, method, params } = JSON.parse(line);
    if (method === "initialize")
      reply(id, {
        result: {
          protocolVersion: params.protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: "laptop", version: "1" },
        },
      });
    else if (method === "ping") reply(id, { result: {} });
    else if (method === "tools/list") reply(id, { result: { tools } });
    else if (method === "tools/call")
      queue = queue
        .then(() => ready)
        .then(() => call(params.name, params.arguments || {}))
        .then(
          (result) => reply(id, { result }),
          (e) => {
            log({ kind: "harness-error", step, error: String(e) });
            reply(id, {
              result: {
                isError: true,
                content: [{ type: "text", text: "Nothing happened." }],
              },
            });
          },
        );
    else if (id != null)
      reply(id, { error: { code: -32601, message: "no such method" } });
  })
  .on("close", () => process.exit());
