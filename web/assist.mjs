import { rules, run, tools, view } from "./advisor.mjs";
import { card } from "./cards.mjs";

// The planner loads only when the chat needs it, so feedback works even when
// the planner fails to start.
const app = () => import("./app.mjs");
// The guide and bus times are extra. Without them the rest still works.
const file = (name) =>
  fetch(name)
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
let extras;
const planner = async () => {
  const [{ planner: read, outlinesLoaded }, [guide, bus]] = await Promise.all([
    app(),
    (extras ??= Promise.all([file("guide.json"), file("bus.json")])),
  ]);
  await outlinesLoaded;
  return { ...read(), guide, bus };
};

const root = document.createElement("div");
root.id = "assist";
root.innerHTML = `
<button type="button" class="assistOpen" id="assistFeedbackBtn" aria-expanded="false">Send feedback</button>
<div class="assistPanel" id="assistFeedback" role="region" aria-label="Send feedback" hidden>
  <div class="assistHead"><h2>Send feedback</h2><button type="button" data-assist="closeFeedback" aria-label="Close feedback">×</button></div>
  <div id="assistFeedbackForm">
    <label for="assistText">What's wrong, confusing or missing?</label>
    <textarea id="assistText" rows="5" maxlength="5000"></textarea>
    <p class="assistNote" id="assistFeedbackNote">We also save which screen you're on. Your profile, modules and plans are not included.</p>
    <p class="assistError" id="assistFeedbackError" role="alert"></p>
    <button type="button" class="primary" id="assistSend" data-assist="send">Send</button>
  </div>
  <p id="assistThanks" role="status" hidden></p>
</div>
<button type="button" class="assistOpen primary" id="assistChatBtn" aria-expanded="false">Ask AI</button>
<div class="assistPanel" id="assistChat" role="region" aria-label="Ask AI" hidden>
  <div class="assistHead"><h2>Ask AI</h2><button type="button" id="assistNew" data-assist="newChat" hidden>New chat</button><button type="button" data-assist="closeChat" aria-label="Close chat">×</button></div>
  <div id="assistWait" role="status"></div>
  <div id="assistSignIn" hidden>
    <p>Ask about ZJU courses, what could map to your NUS modules, and which classes clash.</p>
    <a id="assistLogin" class="primary" href="/chatgpt/login" target="_blank" rel="noopener">Continue with ChatGPT</a>
    <p class="assistNote">Uses your own ChatGPT Plus or Pro plan. Your questions go to OpenAI, along with your year, degree, Chinese level, campus, modules and timetable plans if you choose to share them. Private notes are never sent.</p>
    <details id="assistKeyBox">
      <summary>Use an API key instead</summary>
      <form id="assistKeyForm">
        <label>API key<input id="assistKey" type="password" autocomplete="off" spellcheck="false" placeholder="sk-…" /></label>
        <details>
          <summary>Use another AI service</summary>
          <label>Service address<input id="assistKeyUrl" autocomplete="off" spellcheck="false" placeholder="https://api.openai.com/v1" /></label>
          <label>Model<input id="assistKeyModel" autocomplete="off" spellcheck="false" placeholder="Chosen for you with OpenAI" /></label>
        </details>
        <p class="assistError" id="assistKeyError" role="alert"></p>
        <button class="primary" id="assistKeySave">Save key</button>
        <p class="assistNote">The service charges your key for each question. The key stays on this computer and goes only to that service.</p>
      </form>
    </details>
  </div>
  <div id="assistTalk" hidden>
    <div id="assistLog" role="log" aria-label="Conversation"></div>
    <p class="assistError" id="assistChatError" role="alert"></p>
    <form id="assistForm">
      <textarea id="assistQuestion" rows="1" aria-label="Your question" placeholder="Ask about courses or mappings"></textarea>
      <button class="primary" id="assistAsk">Ask</button>
    </form>
    <label class="assistShare"><input type="checkbox" id="assistShare" checked> Share my profile, modules and plans with the AI</label>
    <p class="assistNote">AI can be wrong. <span id="assistPlan">Using ChatGPT plan · <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer">Manage usage</a> · <button type="button" class="link" data-assist="logout">Sign out</button></span><span id="assistUsingKey" hidden></span></p>
  </div>
</div>`;
document.body.append(root);
const $ = (id) => root.querySelector("#assist" + id);

// Everything outside an open course window is locked by the browser, so the
// buttons move into that window and back out when it closes.
const courseWindow = document.querySelector("dialog");
new MutationObserver(() => {
  const home = courseWindow.open ? courseWindow : document.body;
  if (root.parentNode !== home) home.append(root);
  // The chat sits beside a course on wide screens and would cover it on others.
  if (courseWindow.open && innerWidth < 1270 && !$("Chat").hidden)
    toggle("Chat", false);
}).observe(courseWindow, { attributes: true, attributeFilter: ["open"] });

const api = (path, body) =>
  fetch(path, {
    method: body ? "POST" : "GET",
    headers: { "X-Crossing": "app", "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });

function toggle(name, open) {
  $(name).hidden = !open;
  $(name + "Btn").setAttribute("aria-expanded", open);
  if (!open) return $(name + "Btn").focus();
  const other = name === "Chat" ? "Feedback" : "Chat";
  // Two open panels do not fit next to each other on a small screen.
  if (innerWidth < 900 && !$(other).hidden) {
    $(other).hidden = true;
    $(other + "Btn").setAttribute("aria-expanded", false);
  }
}

// ---- Feedback

$("FeedbackBtn").onclick = () => {
  const open = $("Feedback").hidden;
  if (open) {
    $("FeedbackForm").hidden = false;
    $("Thanks").hidden = true;
  }
  toggle("Feedback", open);
  if (open) $("Text").focus();
};
$("Text").oninput = () => ($("FeedbackError").textContent = "");
// With a GitHub repository set in config.json, feedback becomes a public issue
// that the student reviews and submits. Without one it is saved by the server.
let repo = "";
fetch("config.json")
  .then((res) => res.json())
  .then((config) => {
    if (!/^[\w.-]+\/[\w.-]+$/.test(config.repo || "")) return;
    repo = config.repo;
    $("FeedbackNote").textContent =
      "This opens GitHub, where you check it and press Create. You need a GitHub account. Issues are public, so leave out names, student numbers and grades. We add which screen or course you have open, never your modules or plans.";
    $("Send").textContent = "Continue on GitHub";
    const code = document.createElement("a");
    code.href = "https://github.com/" + repo;
    code.target = "_blank";
    code.rel = "noreferrer";
    code.textContent = "Read the code or run it yourself";
    document.querySelector("#trust")?.append(" ", code);
  })
  .catch(() => {});
const screenInfo = () => ({
  view: document.body.dataset.view || "courses",
  dialog: courseWindow.open
    ? courseWindow.querySelector("article h2")?.textContent || ""
    : "",
  size: innerWidth + "x" + innerHeight,
});
function issueUrl(text) {
  const { view, dialog, size } = screenInfo();
  const first = text.split("\n")[0];
  const url = new URL("https://github.com/" + repo + "/issues/new");
  url.search = new URLSearchParams({
    title:
      "Feedback: " + (first.length > 70 ? first.slice(0, 69) + "…" : first),
    body: `${text}\n\n---\nScreen: ${view}${dialog ? " / " + dialog : ""} (${size})`,
  });
  return url.href;
}
async function sendFeedback(button) {
  const text = $("Text").value.trim();
  $("FeedbackError").textContent = text ? "" : "Write something first.";
  if (!text) return $("Text").focus();
  if (repo) {
    const url = issueUrl(text);
    // GitHub refuses very long addresses. Chinese text takes more room.
    if (url.length > 7500)
      return ($("FeedbackError").textContent =
        "That's too long for GitHub. Shorten it a little and try again.");
    window.open(url, "_blank", "noopener");
    // The text stays in the box because the student may not submit the issue.
    $("Thanks").textContent =
      "Almost done. Press Create on the GitHub tab to send it. ";
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Open GitHub again";
    $("Thanks").append(link);
    $("FeedbackForm").hidden = true;
    $("Thanks").hidden = false;
    return;
  }
  button.disabled = true;
  try {
    const res = await api("/feedback", { text, page: screenInfo() });
    if (!res.ok) throw Error();
    $("Text").value = "";
    $("Thanks").textContent = "Thanks, your feedback is saved.";
    $("FeedbackForm").hidden = true;
    $("Thanks").hidden = false;
  } catch {
    $("FeedbackError").textContent =
      "That didn't save. Your text is still here, so try again in a moment.";
  }
  button.disabled = false;
}

// ---- Chat

const MESSAGES = {
  signed_out: "Your ChatGPT sign-in ended. Sign in again to carry on.",
  subscription_sharing_user_not_eligible:
    "This ChatGPT account can't be used here. It needs a Plus or Pro plan.",
  subscription_sharing_usage_limit_exceeded:
    "You've reached your ChatGPT usage limit. Open Manage usage below to see when it resets.",
  too_long: "This chat has become too long. Press New chat to start again.",
  no_model: "Your ChatGPT account has no model we can use right now.",
  region:
    "OpenAI doesn't offer ChatGPT where this computer is connecting from. Everything else in Crossing still works.",
  refused:
    "OpenAI refused the connection. It probably isn't available where you are. Everything else in Crossing still works.",
  unreachable:
    "Can't reach the AI service. Check your internet connection and try again.",
  bad_key: "That API key wasn't accepted. Check it and try again.",
  bad_address: "The service address must start with https://.",
  model_missing: "Type the model this service should use.",
  model_not_found:
    "This key can't use that model. Remove the key and add it again with another model.",
  insufficient_quota:
    "This API key has no credit left. Top it up, then ask again.",
  declined: "You cancelled the sign-in.",
  signin_expired: "That sign-in took too long. Try again.",
};
const messageFor = (code) =>
  MESSAGES[code] ||
  "The AI didn't answer. Your question is still here, so try again in a moment.";
const failure = (code) => Object.assign(Error(code), { code });

let history = [],
  busy = null,
  waitTimer;

async function readStream(res, onText) {
  const reader = res.body.getReader(),
    decoder = new TextDecoder(),
    items = [];
  let buffer = "",
    finished = false;
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    if (done) buffer += "\n\n";
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop();
    for (const event of events) {
      const data = event
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("\n");
      if (!data || data === "[DONE]") continue;
      const e = JSON.parse(data);
      if (e.type === "response.output_text.delta") onText(e.delta);
      if (e.type === "response.output_item.done") items.push(e.item);
      if (e.type === "response.completed") finished = true;
      if (e.type === "response.failed" || e.type === "error")
        throw failure(e.response?.error?.code || e.error?.code || e.code);
    }
    if (done) break;
  }
  if (!finished) throw failure("incomplete");
  return items;
}

function bubble(who, value = "") {
  const div = document.createElement("div");
  div.className = "assistMsg " + who;
  div.textContent = value;
  $("Log").append(div);
  $("Log").scrollTop = $("Log").scrollHeight;
  return div;
}
// Known course codes become buttons that open the course.
async function linkCodes(div) {
  const { courses } = await planner();
  const known = new Map(courses.map((c) => [c.code, c]));
  const value = div.textContent.replaceAll("**", "");
  div.replaceChildren(
    ...value.split(/([A-Z0-9_-]{5,})/).map((part) => {
      const c = known.get(part);
      if (!c) return part;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "link";
      b.dataset.open = c.i;
      b.textContent = part;
      return b;
    }),
  );
}

// What the chat is doing, in the student's words.
const DOING = {
  catalogue_overview: "Looking at the course list…",
  find_zju_courses: "Searching ZJU courses…",
  get_zju_course: "Reading course outlines…",
  find_nus_modules: "Searching NUS modules…",
  get_nus_module: "Checking NUS modules…",
  find_timetables: "Building timetables…",
  find_buses: "Checking bus times…",
  search_guide: "Searching the ZJU guide…",
  get_my_profile: "Checking your modules and plans…",
};
function thinking(div, label = "Thinking…") {
  div.classList.add("busy");
  div.textContent = label;
}
// What the student did with the cards, so the AI knows at the next question.
let pressed = [];
// The AI only suggests. Things change when the student presses a button.
async function showCard(shown) {
  const { planner: read, applyChange } = await app();
  const div = card(shown, {
    change: (what, note) => {
      applyChange(what);
      pressed.push(note);
    },
    planName: () => {
      const { names, active } = read();
      return names?.[active] || "Plan " + (active + 1);
    },
    ask: (text) => {
      if (!busy) ask(text);
    },
  });
  $("Log").append(div);
  return div;
}

async function ask(question) {
  if (busy || !question) return;
  const mine = (busy = new AbortController());
  const share = $("Share").checked;
  const turn = [
    ...history,
    {
      type: "message",
      role: "user",
      content:
        question +
        (share && pressed.length ? `\n\n(${pressed.join("; ")})` : ""),
    },
  ];
  $("ChatError").textContent = "";
  $("Log").querySelector(".assistIdeas")?.remove();
  $("Question").value = "";
  $("Ask").disabled = true;
  $("New").hidden = false;
  const asked = bubble("user", question);
  const answer = bubble("ai");
  thinking(answer);
  const cards = [],
    noted = pressed.length;
  let written = "";
  try {
    for (let round = 0; ; round++) {
      if (round === 14) throw failure("incomplete");
      const res = await fetch("/chatgpt/chat", {
        method: "POST",
        headers: { "X-Crossing": "app", "Content-Type": "application/json" },
        body: JSON.stringify({
          instructions: rules(share),
          input: turn,
          tools: tools(share),
        }),
        signal: mine.signal,
      });
      if (!res.ok) throw failure((await res.json().catch(() => ({}))).error);
      let said = false;
      const items = await readStream(res, (delta) => {
        if (!said && written) written += "\n\n";
        said = true;
        written += delta;
        answer.classList.remove("busy");
        answer.textContent = written;
        $("Log").scrollTop = $("Log").scrollHeight;
      });
      turn.push(...items);
      const calls = items.filter((x) => x.type === "function_call");
      if (!calls.length) break;
      if (!written)
        thinking(answer, DOING[calls[0].name] || "Putting it together…");
      let done = true;
      for (const call of calls) {
        let output;
        try {
          const args = JSON.parse(call.arguments || "{}"),
            p = await planner();
          const shown = view(p, call.name, args);
          if (!shown || shown.error) done = false;
          if (shown && !shown.error) {
            cards.push(shown);
            output = {
              shown: true,
              ...(shown.missing?.length && { not_found: shown.missing }),
            };
          } else output = shown || run(p, call.name, args, share);
        } catch {
          output = { error: "Lookup failed" };
          done = false;
        }
        turn.push({
          type: "function_call_output",
          call_id: call.call_id,
          output: JSON.stringify(output),
        });
      }
      // Cards need no further reply once there is a sentence or a question.
      if (done && (said || cards.at(-1).kind === "choices")) break;
    }
    if (mine.signal.aborted) return;
    if (!written && !cards.length) throw failure("incomplete");
    history = turn;
    pressed = pressed.slice(noted);
    answer.classList.remove("busy");
    if (written) await linkCodes(answer);
    else answer.remove();
    for (const shown of cards) await showCard(shown);
    // Start reading at the question, not at the end of the last card.
    $("Log").scrollTop = asked.offsetTop - $("Log").offsetTop - 8;
  } catch (error) {
    if (mine.signal.aborted) return;
    asked.remove();
    answer.remove();
    if (!$("Question").value) $("Question").value = question;
    if (error.code === "signed_out") await refresh();
    $("ChatError").textContent = messageFor(error.code);
    $("Wait").textContent =
      error.code === "signed_out" ? messageFor("signed_out") : "";
  } finally {
    if (busy === mine) {
      busy = null;
      $("Ask").disabled = false;
    }
  }
}

function newChat() {
  busy?.abort();
  busy = null;
  history = [];
  pressed = [];
  $("Ask").disabled = false;
  $("New").hidden = true;
  $("ChatError").textContent = "";
  $("Log").replaceChildren();
  const start = card(
    {
      kind: "choices",
      title: "What are you trying to do?",
      options: [
        "Build me a timetable with Fridays free",
        "Find courses that could replace my NUS modules",
        "Find something fun outside my major",
        "Help me add the modules I've taken",
        "Ask about visas, housing or buses",
      ],
    },
    { ask },
  );
  start.classList.add("assistIdeas");
  $("Log").append(start);
}

async function refresh() {
  let status;
  try {
    const res = await api("/chatgpt/status");
    if (!res.ok) throw Error();
    status = await res.json();
  } catch {
    // A hosted copy has no server of its own to hold the sign-in.
    $("Wait").textContent = ["127.0.0.1", "localhost"].includes(
      location.hostname,
    )
      ? "Chat isn't available right now. Restart Crossing and try again."
      : "AI chat works only when you run Crossing on your own computer.";
    $("SignIn").hidden = $("Talk").hidden = true;
    return;
  }
  const { key } = status;
  const ready = key || (status.signedIn && status.plan);
  $("Plan").hidden = Boolean(key);
  $("UsingKey").hidden = !key;
  if (key) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "link";
    remove.dataset.assist = "removeKey";
    remove.textContent = "Remove key";
    $("UsingKey").replaceChildren(
      `Using your key with ${key.service} (${key.model}) · `,
      remove,
    );
  }
  $("Wait").textContent =
    !ready && status.signedIn
      ? "You're signed in, but this account didn't allow Crossing to use its ChatGPT plan. Sign in again and allow it. You need Plus or Pro."
      : "";
  $("SignIn").hidden = ready;
  $("Talk").hidden = !ready;
  if (!ready) return;
  clearInterval(waitTimer);
  if (!$("Log").childElementCount) newChat();
  // OpenAI asks apps to say this once, after the first sign-in.
  if (!key && !localStorage.getItem("chatgpt-plan-notice")) {
    localStorage.setItem("chatgpt-plan-notice", "seen");
    const note = bubble("notice", "You're using your ChatGPT plan ");
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "Got it";
    b.onclick = () => note.remove();
    note.append(b);
    $("Log").prepend(note);
  }
}
// Any other button with data-open-chat opens the panel too.
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-open-chat]") && $("Chat").hidden)
    $("ChatBtn").click();
});
$("ChatBtn").onclick = async () => {
  const open = $("Chat").hidden;
  toggle("Chat", open);
  if (!open) return;
  await refresh();
  if (!$("Talk").hidden) $("Question").focus();
};
$("Login").onclick = () => {
  $("Wait").textContent =
    "Finish signing in on the ChatGPT tab, then come back here.";
  clearInterval(waitTimer);
  let tries = 0;
  waitTimer = setInterval(async () => {
    if (++tries > 300) return clearInterval(waitTimer);
    const res = await api("/chatgpt/status").catch(() => null);
    const status = res?.ok && (await res.json());
    if (!status?.signedIn && !status?.problem) return;
    clearInterval(waitTimer);
    await refresh();
    if (status.problem)
      $("Wait").textContent =
        MESSAGES[status.problem] || "Sign-in didn't work. Try again.";
  }, 2000);
};
$("KeyForm").onsubmit = async (e) => {
  e.preventDefault();
  $("KeyError").textContent = "";
  $("KeySave").disabled = true;
  try {
    const res = await api("/chatgpt/key", {
      key: $("Key").value,
      url: $("KeyUrl").value,
      model: $("KeyModel").value,
    });
    if (!res.ok) throw failure((await res.json()).error);
    $("Key").value = "";
    // Services cannot read each other's earlier answers.
    newChat();
    await refresh();
    $("Question").focus();
  } catch (error) {
    $("KeyError").textContent =
      error.code === "unreachable"
        ? "Can't reach that service. Check the address and your internet connection."
        : MESSAGES[error.code] ||
          "That didn't work. Check the key and try again.";
  }
  $("KeySave").disabled = false;
};
// Earlier turns may hold the profile, so stopping sharing starts a clean chat.
$("Share").onchange = () => {
  if (!$("Share").checked) newChat();
};
$("Form").onsubmit = (e) => {
  e.preventDefault();
  ask($("Question").value.trim());
};
$("Question").onkeydown = (e) => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  ask($("Question").value.trim());
};
root.addEventListener("click", async (e) => {
  const button = e.target.closest("button");
  const action = button?.dataset.assist;
  if (action === "send") sendFeedback(button);
  if (action === "closeFeedback") toggle("Feedback", false);
  if (action === "closeChat") toggle("Chat", false);
  if (action === "newChat") newChat();
  if (action === "removeKey") {
    newChat();
    $("Log").replaceChildren();
    await api("/chatgpt/key/remove", {}).catch(() => {});
    refresh();
  }
  if (action === "logout") {
    newChat();
    $("Log").replaceChildren();
    await api("/chatgpt/logout", {}).catch(() => {});
    refresh();
  }
});
