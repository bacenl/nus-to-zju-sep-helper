// Nothing on the page may jump. Presses every kind of button at three sizes, with
// scrollbars that take up room like on Windows, and measures what moved.
//   node tests/browser/steady.mjs [width]
// It finds the buttons, and whatever they open, by itself. A new window or menu is
// covered without being named here.
import { chromium } from "./agreed.mjs";
import { existsSync, readFileSync } from "node:fs";
const only = +process.argv[2];
const sizes = [
  [390, 844],
  [1366, 768],
  [1920, 1080],
].filter(([w]) => !only || w === only);
const types = { html: "text/html", css: "text/css", mjs: "text/javascript" };
const seed = {
  setup: "finished",
  completed: "CS2040S,CS1010S,MA1521",
  targets: "CS2105,CS3230,CS4248",
  nusProfile: {
    about: {
      year: "Year 3",
      faculty: "Computing",
      degrees: ["Computer Science"],
      campus: "yuquan",
    },
    must: ["CS3230"],
    current: ["CS2106"],
  },
};
// These leave the page or open the browser's own windows.
const skip =
  'a[href], [target=_blank], input[type=file], [data-assist="logout"], #assistLogin, option';

// ---- Runs in the page
function helpers() {
  const seen = (el) =>
    el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) &&
    el.getBoundingClientRect().width > 1 &&
    el.getBoundingClientRect().height > 1;
  const path = (el) => {
    const parts = [];
    for (; el && el !== document.documentElement; el = el.parentElement) {
      if (el.id) return ["#" + el.id, ...parts].join(">");
      parts.unshift(el.tagName + [...el.parentElement.children].indexOf(el));
    }
    return parts.join(">");
  };
  const floats = (el) => {
    const s = getComputedStyle(el);
    return (
      el.matches("dialog") ||
      s.position === "fixed" ||
      (s.position === "absolute" && s.zIndex > 1)
    );
  };
  // What lies over the page: open windows, and anything that floats above it.
  // Messages that come and go by themselves press nothing aside, so they don't count.
  const layers = () =>
    [...document.querySelectorAll("body *")].filter(
      (el) =>
        floats(el) &&
        seen(el) &&
        !el.closest('svg, #toast, [aria-hidden="true"]') &&
        // Inside a window only what opens over the window counts, not its layout.
        (!el.parentElement.closest("dialog") ||
          el.matches("dialog, [data-layer], [role=listbox], [role=menu]")) &&
        !(el.matches("button") || el.id === "views"),
    );
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height].map(Math.round);
  };
  // What stays put whatever a button does.
  const furniture =
    "header, header *, #wanted, #wanted > h2, #views, aside, aside > .line h2, #finderBar, #search, section > h1, .assistOpen";
  const measure = () => {
    const open = layers().filter((el) =>
      el.matches("dialog, .assistPanel, #filterBox"),
    );
    const boxes = {},
      within = {};
    for (const el of document.querySelectorAll("body *"))
      if (!el.closest("svg, option, #toast") && seen(el))
        boxes[path(el)] = box(el);
    // Which open layers each part is in, and how much of the screen they leave.
    for (const layer of layers())
      for (const el of [layer, ...layer.querySelectorAll("*")])
        (within[path(el)] ||= []).push(path(layer));
    return {
      boxes,
      height: innerHeight,
      kinds: Object.fromEntries(
        [...document.querySelectorAll("button, summary, a, input")].map(
          (el) => [path(el), kind(el)],
        ),
      ),
      within,
      // The same window can show another course, which is another window to a student.
      title: document.querySelector("dialog[open] h2")?.textContent,
      covered: open.some((el) => {
        const [, , w, h] = box(el);
        return w >= document.documentElement.clientWidth && h >= innerHeight;
      }),
      end:
        document.scrollingElement.scrollTop + innerHeight >=
        document.scrollingElement.scrollHeight - 2,
      layers: layers().map(path),
      windows: open.map(path),
      scroll: Object.fromEntries(
        [
          document.scrollingElement,
          ...document.querySelectorAll("#results, #assistLog"),
        ]
          .filter((el) => el === document.scrollingElement || seen(el))
          .map((el) => [el.id || "page", Math.round(el.scrollTop)]),
      ),
      wide:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
      focus: document.activeElement && path(document.activeElement),
      furniture: [...document.querySelectorAll(furniture)].map(path),
    };
  };
  const kind = (el) =>
    [
      el.tagName,
      el.id,
      ...[...el.attributes]
        .filter((a) => a.name.startsWith("data-"))
        .map((a) =>
          /^data-(scope|tab|view|guide|assist|term|go|leave|clear)$/.test(
            a.name,
          )
            ? a.name + "=" + a.value
            : a.name,
        ),
      el.id
        ? ""
        : el.className.replace(/\b(on|open|good|bad|link|text)\b/g, "").trim(),
    ].join(" ");
  const buttons = (skip) => {
    const top = [...document.querySelectorAll("dialog[open]")].pop();
    const found = {};
    for (const el of (top || document.body).querySelectorAll(
      "button, summary, a, [role=button], input[type=checkbox]",
    )) {
      if (el.matches(skip) || el.disabled || !seen(el) || el.closest("[inert]"))
        continue;
      found[kind(el)] ||= path(el);
    }
    return found;
  };
  // Like a student, who scrolls a button clear of what floats over it.
  const reach = (el) => {
    el.scrollIntoViewIfNeeded();
    const r = el.getBoundingClientRect();
    const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (el.contains(at)) return;
    // Near the end of the page the middle can still be under the chat.
    for (const block of ["center", "start", "end"]) {
      el.scrollIntoView({ block });
      const r = el.getBoundingClientRect();
      const at = document.elementFromPoint(
        r.x + r.width / 2,
        r.y + r.height / 2,
      );
      if (el.contains(at)) return;
    }
  };
  window.steady = { measure, buttons, path, reach };
}
const problems = new Set();
// Rounding, and a sticky panel near the end of the page, may differ by 2 px.
const moved = (was, now, keys, sides = 4) => {
  const out = [];
  for (const key of keys) {
    const a = was.boxes[key],
      b = now.boxes[key];
    // Nobody sees how far something reaches below the screen.
    const seen = a && a[1] + a[3] > now.height ? 3 : sides;
    if (a && b && a.some((x, i) => i < seen && Math.abs(x - b[i]) > 2))
      out.push(`${key} ${a} → ${b}`);
  }
  return out;
};

const browser = await chromium.launch({
  channel: "chrome",
  ignoreDefaultArgs: ["--hide-scrollbars"],
});
async function open(width, height, { slow = 0, setup = true } = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => problems.add("Error on the page: " + e.message));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  await page.route("http://planner.test/**", async (route) => {
    const name =
      new URL(route.request().url()).pathname.slice(1) || "index.html";
    if (name === "chatgpt/status")
      return route.fulfill({ json: { signedIn: true, plan: true } });
    // The sample courses, so the check is the same on every computer.
    if (name.endsWith("local.json") || !existsSync("web/" + name))
      return route.fulfill({ status: 404 });
    if (slow && name.endsWith(".json"))
      await new Promise((done) => setTimeout(done, slow));
    return route.fulfill({
      body: readFileSync("web/" + name),
      contentType: types[name.split(".").pop()] || "application/json",
    });
  });
  await page.addInitScript(helpers);
  await page.addInitScript(
    ([values]) => {
      window.print = () => {};
      window.open = () => {};
      if (localStorage.seeded) return;
      localStorage.seeded = "1";
      for (const [k, v] of Object.entries(values))
        localStorage[k] = typeof v === "string" ? v : JSON.stringify(v);
    },
    [setup ? seed : {}],
  );
  await page.goto("http://planner.test/");
  return page;
}
const measure = (page) => page.evaluate(() => steady.measure());
// What a student can see. Cards further down only have a guessed height.
const onScreen = (m, height) =>
  Object.keys(m.boxes).filter((x) => {
    const [, y, , h] = m.boxes[x];
    return y + h > 0 && y < height;
  });
const settle = (page) => page.waitForTimeout(150);
const find = (page, key) =>
  page.evaluateHandle(
    (key) =>
      key
        .split(">")
        .reduce(
          (at, part) =>
            part[0] === "#"
              ? document.getElementById(part.slice(1))
              : at?.children[+part.match(/\d+$/)[0]],
          document.body,
        ),
    key.replace(/^BODY\d+>/, ""),
  );

async function check([width, height]) {
  const started = Date.now();
  let presses = 0,
    found = new Set();
  const say = (where, list) =>
    list.length &&
    problems.add(
      `${width}px, ${where}:\n    ` +
        list.slice(0, 4).join("\n    ") +
        (list.length > 4 ? `\n    and ${list.length - 4} more` : ""),
    );
  const page = await open(width, height);
  await page.locator(".finderRow").first().waitFor();
  // Two courses in the schedule, so its buttons are there too. They have a choice of
  // classes, so one can be switched.
  const choice = page.locator(".finderRow:has(.classRow ~ .classRow)");
  await choice.nth(0).locator(".classRow").first().click();
  await choice.nth(1).locator(".classRow").first().click();
  const kept = await page.evaluate(() => ({ ...localStorage }));
  const narrow = width <= 1000;
  const reset = async (screen) => {
    await page.evaluate((kept) => {
      localStorage.clear();
      sessionStorage.clear();
      Object.assign(localStorage, kept);
      history.replaceState(null, "");
    }, kept);
    await page.goto("http://planner.test/");
    await page.locator(".finderRow").first().waitFor();
    if (screen.view)
      await page.locator(`#views [data-view="${screen.view}"]`).click();
    if (screen.chat) await page.locator("#assistChatBtn").click();
    // Part of the way down, where a lost place shows.
    await page.evaluate(() => {
      scrollTo(0, 90);
      if (document.querySelector("#results"))
        document.querySelector("#results").scrollTop = 60;
    });
    await settle(page);
  };
  // Presses one button and compares what is behind and around it.
  async function press(screen, name, key, base, depth, opener) {
    const where = [screen.name, opener, name.trim().replace(/\s+/g, " ")]
      .filter(Boolean)
      .join(" / ");
    const el = (await find(page, key)).asElement();
    if (!el) return;
    await el.evaluate((x) => steady.reach(x));
    await page.waitForTimeout(250);
    const before = await measure(page);
    // The card it is on, or for Show more the last card above it.
    const card = await el.evaluate((x) => {
      const row = x.closest("[data-row]") || x.previousElementSibling;
      return row?.matches?.("[data-row]") ? steady.path(row) : "";
    });
    try {
      await el.click({ timeout: 1500 });
    } catch {
      return; // Something else covers it, so nobody can press it here.
    }
    presses++;
    await settle(page);
    const after = await measure(page);
    if (after.wide > 0)
      say(where, [`the page is ${after.wide}px wider than the window`]);
    const inside = (key, tops) =>
      tops.some((top) =>
        (after.within[key] || before.within[key])?.includes(top),
      );
    const opened = after.layers.filter((x) => !before.layers.includes(x));
    const fresh = opened.filter(
      (x) =>
        !inside(
          x,
          opened.filter((y) => y !== x),
        ),
    );
    if (!fresh.length) {
      // The page did something. Its fixed parts and the pressed button stay put. A
      // view, or a window that closed, is another screen.
      const same =
        before.windows.join() === after.windows.join() &&
        before.title === after.title;
      if (/data-view|data-scope|data-clear|data-find|=wide/.test(name) || !same)
        return "changed";
      // A page that got shorter ends higher up. Nothing can stay in place there.
      if (after.end && after.scroll.page < before.scroll.page) return "changed";
      const visible = onScreen(before, height);
      const keep = before.windows.length
        ? [
            "#close",
            ...(before.covered
              ? []
              : before.furniture.filter((x) => visible.includes(x))),
          ]
        : [...before.furniture.filter((x) => visible.includes(x)), card];
      say(where, [
        // A window may grow downwards. New schedule follows the last schedule's tab.
        ...moved(before, after, before.windows, 3),
        ...moved(before, after, keep, 3),
        // The pressed button may change its words, or give its place to another one.
        ...(before.kinds[key] === after.kinds[key] &&
        !before.windows.length &&
        !/more|newPlan/.test(name)
          ? moved(before, after, [key], 2)
          : []),
      ]);
      return JSON.stringify(before.boxes) === JSON.stringify(after.boxes)
        ? "same"
        : "changed";
    }
    fresh.forEach((x) => found.add(x));
    // The tour moves the page to what it shows, and gives it back at the end.
    const opens = !fresh.includes("#tour");
    const behind = onScreen(before, height).filter((x) => !inside(x, fresh));
    if (!after.covered && opens)
      say(where + " opens", moved(before, after, behind));
    for (const [what, at] of Object.entries(before.scroll))
      if (
        opens &&
        after.scroll[what] !== undefined &&
        Math.abs(after.scroll[what] - at) > 2
      )
        say(where + " opens", [
          `${what} scrolled from ${at} to ${after.scroll[what]}`,
        ]);
    // A wheel over the dimmed page must not scroll it.
    if (after.windows.some((x) => /DIALOG|bulk|guide|share/.test(x))) {
      await page.mouse.move(4, height / 2);
      await page.mouse.wheel(0, 200);
      await page.waitForTimeout(120);
      const rolled = await measure(page);
      if (rolled.scroll.page !== after.scroll.page)
        say(where, ["the page scrolls behind the window"]);
    }
    await page.keyboard.press("Escape");
    // The tour fades out first.
    if (!opens)
      await page
        .waitForFunction(() => !document.querySelector("#tour").open)
        .catch(() => {});
    await settle(page);
    let closed = await measure(page);
    if (closed.layers.some((x) => fresh.includes(x))) {
      await page.evaluate((fresh) => {
        const top =
          fresh[0][0] === "#"
            ? document.querySelector(fresh[0].split(">")[0])
            : document.querySelector("dialog[open]");
        top
          ?.querySelector(
            '[aria-label^="Close"], [data-assist^="close"], #showResults',
          )
          ?.click();
      }, fresh);
      await settle(page);
      closed = await measure(page);
      say(
        where,
        closed.layers.some((x) => fresh.includes(x))
          ? ["does not close"]
          : ["Escape does not close it"],
      );
    }
    say(where + " closes", moved(before, closed, behind));
    for (const [what, at] of Object.entries(before.scroll))
      if (Math.abs(closed.scroll[what] - at) > 2)
        say(where + " closes", [
          `${what} was at ${at} and is at ${closed.scroll[what]}`,
        ]);
    // A button in a menu that closed hands the keyboard to the menu's own button.
    if (
      closed.boxes[key]
        ? closed.focus !== key && closed.focus !== before.focus
        : closed.focus === "BODY1"
    )
      say(where + " closes", [
        `the keyboard is at ${closed.focus}, not back at ${key}`,
      ]);
    // Then every button inside it.
    if (depth && opens) {
      const again = async () => {
        await reset(screen);
        const button = (await find(page, key)).asElement();
        if (!button) return false;
        await button.evaluate((x) => steady.reach(x));
        await button.click({ timeout: 1500 }).catch(() => {});
        await settle(page);
        return true;
      };
      await again();
      const within = await page.evaluate((s) => steady.buttons(s), skip);
      for (const [name2, key2] of Object.entries(within)) {
        const now = await measure(page);
        if (done.has("in " + name2)) continue;
        if (!now.within[key2]?.some((x) => fresh.includes(x))) continue;
        done.add("in " + name2);
        const did = await press(screen, name2, key2, base, 0, where);
        if (did === "same" || !did) continue;
        if (!(await again())) return "changed";
      }
      return "changed";
    }
    return JSON.stringify(before.boxes) === JSON.stringify(closed.boxes)
      ? "same"
      : "changed";
  }
  const done = new Set();
  const openers = new Set();
  const screens = [
    { name: "Courses" },
    ...(narrow
      ? [{ name: "Schedule", view: "week" }]
      : [{ name: "Beside the chat", chat: true }]),
  ];
  for (const screen of screens) {
    await reset(screen);
    const list = await page.evaluate((s) => steady.buttons(s), skip);
    for (const [name, key] of Object.entries(list)) {
      if (screen.chat ? !openers.has(name) : done.has(name)) continue;
      done.add(name);
      const size = found.size;
      const did = await press(
        screen,
        name,
        key,
        null,
        screen.chat || width > 1500 ? 0 : 1,
      );
      if (found.size > size) openers.add(name);
      if (did !== "same") await reset(screen);
    }
  }
  // A class pressed further down the list stays under the pointer. Another class of
  // that course, one that clashes and taking one out all change the cards around it.
  await reset(screens[0]);
  await page.locator("#search").fill("network");
  await settle(page);
  for (let i = 0; i < 8; i++) {
    await page.mouse.move(narrow ? 190 : 300, height * 0.6);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(300);
    const was = await page.evaluate(
      ([i, height]) => {
        const seen = [
          ...document.querySelectorAll("#results .classRow[data-take]"),
        ].filter((x) => {
          const r = x.getBoundingClientRect();
          const at = document.elementFromPoint(
            r.x + r.width / 2,
            r.y + r.height / 2,
          );
          return r.top > 0 && r.bottom < height && x.contains(at);
        });
        const el = seen[i % seen.length];
        if (!el) return;
        const { x, y, width, height: h } = el.getBoundingClientRect();
        const { take, class: at } = el.dataset;
        return {
          name: `#results [data-take="${take}"][data-class="${at}"]`,
          at: [x + width / 2, y + h / 2],
          y,
        };
      },
      [i, height],
    );
    if (!was) continue;
    await page.mouse.click(...was.at);
    await settle(page);
    const { y } = await page.locator(was.name).first().boundingBox();
    if (Math.abs(y - was.y) > 2)
      say("Pressing a class", [`${was.name} ${was.y} → ${y}`]);
  }
  // Typing, a phone's keyboard, and another semester.
  await reset(screens[0]);
  for (const id of ["#search", "#wantSearch"]) {
    await page.locator(id).focus();
    const before = await measure(page);
    for (const text of ["da", "data", "zzzz", ""]) {
      await page.locator(id).fill(text);
      await settle(page);
      const now = await measure(page);
      if (now.wide > 0)
        say("Typing in " + id, ["the page is wider than the window"]);
      // On a phone a new search may start at its first result.
      say(
        `Typing "${text}" in ${id}`,
        moved(
          before,
          now,
          narrow && id === "#search"
            ? ["#views", "#assistChatBtn", "#assistFeedbackBtn"]
            : before.furniture,
          3,
        ),
      );
    }
  }
  if (narrow) {
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator("#wantSearch").focus();
    const before = await measure(page);
    await page.setViewportSize({ width, height: 480 });
    await settle(page);
    say(
      "Phone keyboard",
      moved(before, await measure(page), ["#wanted", "#wantSearch"]),
    );
    await page.setViewportSize({ width, height });
  }
  const before = await measure(page);
  await page.locator("#historyBtn").click();
  await Promise.all([
    page.waitForEvent("load"),
    page.locator("#semester").selectOption({ index: 1 }),
  ]);
  await page.locator("#results > *").first().waitFor();
  await settle(page);
  say(
    "Another semester",
    moved(before, await measure(page), before.furniture, 3),
  );
  await page.close();

  // Pressing a class keeps it where it is, when a clash on a card above makes that card
  // taller too. The browser is slow to notice that by itself.
  const far = await open(width, height);
  await far.locator(".finderRow").first().waitFor();
  const rows = await far.locator("#results .classRow").count();
  for (let n = 4; n < Math.min(rows, 60); n += 11) {
    const row = far.locator("#results .classRow").nth(n);
    await row.evaluate((x) => x.scrollIntoView({ block: "center" }));
    await settle(far);
    for (const how of ["Adding", "Removing"]) {
      const { x, y, height: tall } = await row.boundingBox();
      const free = await row.evaluate(
        (r, [x, y]) => r.contains(document.elementFromPoint(x, y)),
        [x + 40, y + tall / 2],
      );
      if (!free) break;
      await far.mouse.click(x + 40, y + tall / 2);
      await settle(far);
      const by = Math.round((await row.boundingBox()).y - y);
      const ends = await far.evaluate(() => {
        const list = document.querySelector("#results");
        return list.scrollTop + scrollY < 2;
      });
      if (by && !ends) say(how + " class " + n, [`it moved ${by}px`]);
    }
  }
  await far.close();

  // Courses that load late push nothing around.
  const late = await open(width, height, { slow: 900 });
  await late.locator("#search").waitFor();
  await late.waitForTimeout(250);
  const early = await measure(late);
  await late.locator(".finderRow").first().waitFor({ timeout: 20000 });
  await late.waitForTimeout(1500);
  say("Loading", moved(early, await measure(late), early.furniture, 3));
  await late.close();
  console.log(
    `${width}px: ${presses} kinds of button pressed, ${found.size} things opened, ${Math.round((Date.now() - started) / 1000)} s\n  ${[...found].join("\n  ")}`,
  );
}
await Promise.all(sizes.map(check));
await browser.close();
if (problems.size) {
  console.error(
    `\n${problems.size} things moved:\n` +
      [...problems].map((x) => "- " + x).join("\n"),
  );
  process.exit(1);
}
console.log("Nothing moved.");
