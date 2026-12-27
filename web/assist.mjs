import { icon, icons } from "./icons.mjs";
import { withCampusZh } from "./core.mjs";
import { findShare } from "./share.mjs";
import { fromCompletions } from "./compatible.mjs";
import {
  nameHalves,
  newQuestion,
  newWork,
  friendAsk,
  funAsk,
  funCards,
  funQuestion,
  pressedChoice,
  readFun,
  pastedText,
  profile,
  rules,
  run,
  moduleOf,
  modsAsked,
  modsIn,
  plainAsk,
  opinionQuestions,
  readOpinions,
  sharedWishes,
  show,
  tools,
  unanswered,
  view,
} from "./advisor.mjs";
import { card, followUps } from "./cards.mjs";
import { deleteChat, loadChat, saveChat } from "./chatlog.mjs";

// The planner loads only when the chat needs it, so feedback works even when
// the planner fails to start.
const app = () => import("./app.mjs");
// The guide and bus times are extra. Without them the rest still works.
const file = (name) =>
  fetch(name)
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
let extras;
// What was looked up for the question being answered. See newQuestion.
let asked;
// Schedules from links pasted into this chat.
let shared = [];
// Which ZJU courses the AI thinks could match each NUS module, and why.
let opinions = {};
// The schedule being refined, with its locks and wishes, and the ones before it.
let work = newWork();
const planner = async () => {
  const [{ planner: read, outlinesLoaded }, [guide, bus]] = await Promise.all([
    app(),
    (extras ??= Promise.all([file("guide.json"), file("bus.json")])),
  ]);
  await outlinesLoaded;
  return { ...read(), guide, bus, asked, shared, opinions, work };
};

// Feedback, and the chat. They are apart because only feedback opens inside a window.
const say = document.createElement("div");
say.id = "assistSay";
say.innerHTML = `
<button type="button" id="feedbackHere" aria-expanded="false">Feedback</button>
<div class="assistPanel" id="assistFeedback" role="region" aria-label="Send feedback" data-layer hidden>
  <div class="assistHead"><h2>Send feedback</h2><button type="button" data-assist="closeFeedback" data-shut aria-label="Close feedback">${icons("×")}</button></div>
  <div id="assistFeedbackForm">
    <label for="assistText">What's wrong, confusing or missing?</label>
    <textarea id="assistText" rows="5" maxlength="5000"></textarea>
    <p class="assistNote" id="assistFeedbackNote">We also save which screen you're on. Your profile, modules and schedules are not included.</p>
    <p class="assistError" id="assistFeedbackError" role="alert"></p>
    <button type="button" class="primary" id="assistSend" data-assist="send">Send</button>
  </div>
  <p id="assistThanks" role="status" hidden></p>
</div>`;
const root = document.createElement("div");
root.id = "assist";
root.innerHTML = `
<button type="button" class="assistOpen primary" id="assistChatBtn" aria-expanded="false">Ask AI</button>
<div class="assistPanel" id="assistChat" role="region" aria-label="Ask AI" data-layer hidden>
  <div class="assistHead"><h2>Ask AI</h2><button type="button" id="assistNew" data-assist="newChat" hidden>New chat</button><button type="button" class="tool" id="assistWide" data-assist="wide"></button><button type="button" class="tool" data-assist="closeChat" data-shut aria-label="Close chat">${icons("×")}</button></div>
  <div id="assistWait" role="status"></div>
  <div id="assistSignIn" hidden>
    <button type="button" class="link" id="assistReturn" data-assist="pageChat" hidden>Back to the normal chat</button>
    <p>Ask about ZJU courses, what could map to your NUS modules, and which classes clash.</p>
    <a id="assistLogin" class="primary" href="/chatgpt/login" target="_blank" rel="noopener">Continue with ChatGPT</a>
    <p class="assistNote">Uses your own ChatGPT Plus or Pro plan. Your questions go to OpenAI, along with your year, degree, campus, modules and schedules if you choose to share them. Private notes are never sent.</p>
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
    <div id="assistLog" role="log" aria-label="Conversation" tabindex="-1"></div>
    <p class="assistError" id="assistChatError" role="alert"></p>
    <form id="assistForm">
      <textarea id="assistQuestion" rows="1" aria-label="Your question" placeholder="Ask for anything"></textarea>
      <button class="primary" id="assistAsk" aria-label="Ask" title="Ask">${icon("send")}</button>
      <button type="button" id="assistDown" aria-label="Go to the newest message" title="Newest message" hidden>${icon("down")}</button>
    </form>
    <div class="assistFoot">
      <details id="assistMore" data-menu>
        <summary id="assistShared"></summary>
        <div>
          <label class="assistShare"><input type="checkbox" id="assistShare" checked> Share my profile, modules and schedules with the AI</label>
          <p class="assistNote">Turning this off starts a new chat. Private notes are never sent.</p>
          <p class="assistNote">This chat is saved only on this device. <button type="button" class="link" data-assist="newChat">Delete this chat</button></p>
          <p class="assistNote"><span id="assistPlan">Using your ChatGPT plan · <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer">Manage usage</a> · <button type="button" class="link" data-assist="logout">Sign out</button></span><span id="assistUsingKey" hidden></span></p>
        </div>
      </details>
      <span>AI-written, so it can be wrong</span>
    </div>
  </div>
</div>`;
document.body.append(say, root);
const $ = (id) => document.querySelector("#assist" + id);

// Everything outside the top window is locked by the browser. Feedback moves into that
// window, with a small button in the room under it, because students report what they see
// there. On the page its button is in the top bar.
// The chat stays behind it, exactly as it was. Moving it would lose its place.
const topWindow = () => document.querySelector("#close").parentElement;
addEventListener("windows", () => {
  const home = topWindow().open ? topWindow() : document.body;
  if (say.parentNode !== home) home.append(say);
});

const api = (path, body) =>
  fetch(path, {
    method: body ? "POST" : "GET",
    headers: { "X-Crossing": "app", "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });

const feedbackHere = document.querySelector("#feedbackHere");
function toggle(name, open) {
  const button =
    name === "Feedback" && topWindow().open ? feedbackHere : $(name + "Btn");
  $(name).hidden = !open;
  $(name + "Btn").setAttribute("aria-expanded", open);
  if (name === "Feedback") feedbackHere.setAttribute("aria-expanded", open);
  if (!open) return button.focus();
  const other = name === "Chat" ? "Feedback" : "Chat";
  // Both open at the right end, so only one shows. The other keeps what is in it.
  if (!$(other).hidden && !topWindow().open) {
    $(other).hidden = true;
    $(other + "Btn").setAttribute("aria-expanded", false);
  }
}

// ---- Feedback

$("FeedbackBtn").onclick = feedbackHere.onclick = () => {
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
// The address of the page's chat. Empty when there is none.
let sharedChat = "";
const configured = fetch("config.json")
  .then((res) => res.json())
  .then((config) => {
    sharedChat = config.chat || "";
    if (!/^[\w.-]+\/[\w.-]+$/.test(config.repo || "")) return;
    repo = config.repo;
    $("FeedbackNote").textContent =
      "This is public. It opens a GitHub issue that anyone can read, and you check it there before you press Create. Leave out names, student numbers and grades. You need a GitHub account. We add which screen or course you have open, never your modules or schedules.";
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
  dialog: topWindow().open
    ? topWindow().querySelector("article h2")?.textContent || ""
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

// The chat can take most of the window. The choice is kept.
function widen(wide) {
  $("Chat").classList.toggle("wide", wide);
  const label = wide ? "Make the chat smaller" : "Make the chat bigger";
  Object.assign($("Wide"), {
    innerHTML: icon(wide ? "shrink" : "expand"),
    title: label,
    ariaLabel: label,
  });
}
widen(localStorage.getItem("chatWide") === "1");
// What goes to the AI is always in view, next to the question.
const saySharing = () =>
  ($("Shared").textContent = $("Share").checked
    ? "Sharing your profile and schedules"
    : "Not sharing your profile");
$("Share").checked = localStorage.getItem("ownChatShare") !== "off";
saySharing();
// A press outside the small settings menu closes it.
document.addEventListener("click", (e) => {
  if (!$("More").contains(e.target)) $("More").open = false;
});
$("Question").addEventListener("focus", () => ($("More").open = false));

const MESSAGES = {
  signed_out: "Your ChatGPT sign-in ended. Sign in again to carry on.",
  subscription_sharing_user_not_eligible:
    "This ChatGPT account can't be used here. It needs a Plus or Pro plan.",
  subscription_sharing_usage_limit_exceeded:
    "You've reached your ChatGPT usage limit.",
  too_long: "This chat has become too long. Press New chat to start again.",
  no_model: "Your ChatGPT account has no model we can use right now.",
  region:
    "OpenAI doesn't offer ChatGPT where this computer is connecting from. Everything else still works.",
  refused:
    "OpenAI refused the connection. It probably isn't available where you are. Everything else still works.",
  unreachable:
    "Can't reach the AI service. Check your internet connection and try again.",
  bad_key: "That API key wasn't accepted. Check it and try again.",
  bad_address: "The service address must start with https://.",
  model_missing: "Type the model this service should use.",
  model_not_found:
    "This key can't use that model. Remove the key and add it again with another model.",
  insufficient_quota:
    "This API key has no credit left. Top it up, then ask again.",
  day_limit:
    "Ask AI has answered all it can today. It opens again at midnight in China. Everything else still works.",
  month_limit:
    "Ask AI has answered all it can this month. It opens again next month. Everything else still works.",
  student_limit:
    "You've asked a lot today. You can ask again after midnight in China.",
  slow_down: "That's a lot at once. Wait a minute, then ask again.",
  closed: "Ask AI is closed right now. Everything else still works.",
  service_down:
    "The AI service isn't answering. Your question is still here, so try again in a moment.",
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

// The events in an answer from this computer's own server.
async function* readEvents(res) {
  const reader = res.body.getReader(),
    decoder = new TextDecoder();
  let buffer = "";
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
      yield JSON.parse(data);
    }
    if (done) return;
  }
}
async function collect(events, onText) {
  const items = [];
  let finished = false;
  for await (const e of events) {
    if (e.type === "response.output_text.delta") onText(e.delta);
    if (e.type === "response.output_item.done") items.push(e.item);
    if (e.type === "response.completed") finished = true;
    if (e.type === "response.failed" || e.type === "error")
      throw failure(e.response?.error?.code || e.error?.code || e.code);
  }
  if (!finished) throw failure("incomplete");
  return items;
}

// Where questions go: "own" is the student's ChatGPT or key, through the server on
// their computer. "shared" is the page's own, which needs no
// sign-in. See docs/relay.md.
let route = "own";
function send(p, share, input, signal) {
  if (route === "shared")
    return fetch(sharedChat + "/chat", {
      method: "POST",
      referrerPolicy: "no-referrer",
      // Plain text saves asking the relay for permission first, which is slow
      // from far away.
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        device: device(),
        profile: share ? profile(p) : null,
        input,
      }),
      signal,
    });
  return fetch("/chatgpt/chat", {
    method: "POST",
    headers: { "X-Crossing": "app", "Content-Type": "application/json" },
    body: JSON.stringify({
      instructions: rules(p, share),
      input,
      tools: tools(),
    }),
    signal,
  });
}
// A random number for this browser, which the relay counts by.
function device() {
  let id = localStorage.getItem("chatDevice");
  if (!id) localStorage.setItem("chatDevice", (id = crypto.randomUUID()));
  return id;
}

// New words scroll the chat only while the student is at the end of it. Someone
// reading further up stays there, and a button takes them down.
let following = true,
  wasAt = 0;
function atEnd() {
  const { scrollTop, scrollHeight, clientHeight } = $("Log");
  return scrollHeight - scrollTop - clientHeight < 40;
}
function toEnd() {
  following = true;
  $("Log").scrollTop = $("Log").scrollHeight;
}
const showDown = () => ($("Down").hidden = atEnd());
$("Log").addEventListener("scroll", () => {
  const at = $("Log").scrollTop;
  if (atEnd()) following = true;
  else if (at < wasAt) following = false;
  wasAt = at;
  showDown();
});
new MutationObserver(showDown).observe($("Log"), {
  subtree: true,
  childList: true,
  characterData: true,
});
new ResizeObserver(showDown).observe($("Log"));
$("Down").onclick = () => {
  following = true;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  $("Log").focus({ preventScroll: true });
  $("Log").scrollTo({
    top: $("Log").scrollHeight,
    behavior: calm ? "instant" : "smooth",
  });
};
function bubble(who, value = "") {
  const div = document.createElement("div");
  div.className = "assistMsg " + who;
  div.textContent = value;
  $("Log").append(div);
  toEnd();
  return div;
}
// Known course codes become buttons that open the course.
async function linkCodes(div) {
  const { courses } = await planner();
  const known = new Map(courses.map((c) => [c.code, c]));
  const value = withCampusZh(div.textContent.replaceAll("**", ""));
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
  find_timetables: "Building schedules…",
  find_buses: "Checking bus times…",
  show_courses: "Checking the courses…",
  show_timetables: "Checking the schedules…",
  show_matches: "Matching your mods…",
  make_schedule: "Fitting your mods together…",
  change_schedule: "Changing your schedule…",
  search_guide: "Searching the ZJU guide…",
};
function thinking(div, label = "Thinking…") {
  div.classList.add("busy");
  div.textContent = label;
}
// What the student did with the cards, so the AI knows at the next question.
let pressed = [];
// The AI only suggests. Things change when the student presses a button.
async function showCard(shown) {
  const { planner: read, applyChange, courseCard, mappingText } = await app();
  const div = card(shown, {
    courseCard,
    mappingText,
    hue: read().hue,
    planClass: (c) => {
      const { plans, active } = read();
      return plans[active]?.[c.code];
    },
    pressed: (note) => pressed.push(note),
    change: (what, note) => {
      applyChange(what);
      pressed.push(note);
    },
    planName: () => {
      const { names, active } = read();
      return names?.[active] || "Schedule " + (active + 1);
    },
    ask: askNext,
    opened: (draft) => {
      if (!draft || busy) return;
      show(work, draft);
      keepChat();
    },
  });
  $("Log").append(div);
  return div;
}

// A question from the app itself, which never shows and holds no profile. Null when
// the service refuses it.
async function quietly(p, input, signal) {
  const res = await send(p, false, input, signal);
  if (!res.ok) return null;
  let text = "";
  await collect(
    route === "shared" ? fromCompletions(res.body) : readEvents(res),
    (delta) => (text += delta),
  );
  return text;
}
// What the AI finds most fun in this semester's list. One answer serves every chat.
let fun = [];
async function funClasses(signal) {
  const p = await planner();
  if (!fun.length)
    fun = await quietly(
      p,
      funQuestion(p),
      AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    ).then(
      (text) => readFun(p, text || ""),
      () => [],
    );
  const shown = turns.flatMap((t) =>
    t.cards.flatMap((x) => (x.items || []).map((i) => i.c.code)),
  );
  return funCards(await planner(), fun, shown);
}
const WHICH =
  'Which class is it? Type its name and when it meets, such as "Yoga on Wednesday afternoon". You can also paste your friend\'s share link.';
// Lets the AI judge what the app found for these modules. Without an answer in time
// the app's own order stands. Modules the student doesn't share are never sent.
async function judge(codes, share, signal) {
  const p = await planner();
  // One module at a time, so the page never freezes.
  for (const code of codes) {
    const m = moduleOf(p, code);
    if (m && !opinions[m.code]) p.close(m);
    await new Promise((done) => setTimeout(done));
  }
  const limit = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
  const askOnce = async (input) => {
    const text = await quietly(p, input, limit);
    if (text == null) return true;
    const found = readOpinions(p, text);
    opinions = { ...opinions, ...found };
    return Object.keys(found).length > 0;
  };
  // The cards still come without an answer, only without reasons.
  await Promise.all(
    opinionQuestions(p, codes, share).map(async (input) => {
      const done = await askOnce(input).catch(() => false);
      if (!done && !limit.aborted) await askOnce(input).catch(() => {});
    }),
  );
}
const fromApp = (text) => ({
  type: "message",
  role: "assistant",
  content: [{ type: "output_text", text }],
});

// Answers these at once: { said }, { card }, or null to leave it to the AI.
async function quickly(p, question, share, answer, signal) {
  const chosen = pressedChoice(p, question);
  if (chosen) {
    thinking(answer, DOING.change_schedule);
    // Does nothing when the modules were judged before.
    const codes = [...(work.now?.mods || []), ...p.goals];
    await judge(share ? codes : [], share, signal);
    const card = view(await planner(), "change_schedule", chosen, share);
    if (card && !card.error) return { card };
  }
  delete work.choices;
  if (friendAsk(question)) {
    work.friend = true;
    return { said: WHICH };
  }
  if (!funAsk(question)) return null;
  thinking(answer, "Looking for the fun ones…");
  const card = await funClasses(signal);
  return card && { card };
}

function askNext(text) {
  if (!busy) ask(text);
}

// A friend's link becomes its classes here, so the AI never gets the link itself.
const LINK = /\S*#s=[\w.-]*/g;
async function openLinks(question) {
  const links = question.match(LINK) || [];
  if (!links.length) return { sent: question };
  const p = await planner(),
    added = [];
  for (const link of links.slice(0, 5)) {
    const { problem, plans } = await p.readShare(findShare(link));
    if (problem) return { problem };
    for (const plan of plans)
      if (Object.keys(plan.picks).length || plan.out.length)
        added.push({
          ...plan,
          name: "Friend's schedule " + (shared.length + added.length + 1),
        });
  }
  if (!added.length) return { problem: "There is no schedule in this link." };
  shared = [...shared, ...added];
  return {
    sent: [
      question.replace(LINK, "").trim() ||
        "I want the same classes as my friend",
      ...added.map((x) => pastedText(p, x)),
    ].join("\n"),
  };
}

async function ask(typed) {
  if (busy || !typed || mustAsk()) return;
  const mine = (busy = new AbortController());
  const share = $("Share").checked;
  const before = shared,
    workBefore = structuredClone(work);
  $("Ask").disabled = true;
  const { sent, problem } = await openLinks(typed).catch(() => ({
    problem: "Couldn't open this link. Try pasting it again.",
  }));
  if (mine.signal.aborted) return;
  if (problem) {
    busy = null;
    $("Ask").disabled = false;
    $("ChatError").textContent = problem;
    return;
  }
  const question = typed.replace(LINK, "(schedule link)");
  const turn = [
    ...history,
    {
      type: "message",
      role: "user",
      content:
        sent + (share && pressed.length ? `\n\n(${pressed.join("; ")})` : ""),
    },
  ];
  $("ChatError").textContent = "";
  for (const old of $("Log").querySelectorAll(".assistIdeas, .aiNext"))
    old.remove();
  $("Question").value = "";
  $("Ask").disabled = true;
  $("New").hidden = false;
  asked = { ...newQuestion(), words: question };
  const mineAsked = bubble("user", question);
  const answer = bubble("ai");
  thinking(answer);
  const cards = [],
    noted = pressed.length;
  let written = "";
  try {
    const p = await planner();
    const asking = turns.at(-1)?.question,
      // Requests the app can answer without the AI choosing what to do.
      quick = await quickly(p, question, share, answer, mine.signal),
      direct = !quick && plainAsk(p, question, asking);
    if (quick?.card) cards.push(quick.card);
    if (quick?.said) written = quick.said;
    if (quick && (quick.said || share))
      turn.push(
        fromApp(
          quick.said ||
            "The app showed: " +
              JSON.stringify(
                quick.card.told || quick.card.items.map((x) => x.c.code),
              ),
        ),
      );
    if (!quick && work.friend)
      turn[turn.length - 1] = {
        ...turn.at(-1),
        content:
          turn.at(-1).content +
          "\n\n(The app had asked which class the student's friend is taking. If this names one, call change_schedule now with only set_classes: the course, and the day, time or teacher they gave. The app finds the class and builds the rest around it.)",
      };
    const wanted = quick ? [] : direct?.codes || modsIn(p, question, asking);
    const mayJudge = (codes) =>
      codes.filter((x) => share || question.toUpperCase().includes(x));
    // Starts at once, beside the AI's own answer.
    const judging = judge(mayJudge(wanted), share, mine.signal);
    if (direct) thinking(answer, DOING[direct.tool]);
    for (let round = 0; !direct && !quick; round++) {
      if (round === 14) throw failure("incomplete");
      const res = await send(p, share, turn, mine.signal).catch((error) => {
        throw mine.signal.aborted ? error : failure("unreachable");
      });
      if (!res.ok) throw failure((await res.json().catch(() => ({}))).error);
      let said = false;
      const events =
        route === "shared" ? fromCompletions(res.body) : readEvents(res);
      const items = await collect(events, (delta) => {
        if (!said && written) written += "\n\n";
        said = true;
        written += delta;
        answer.classList.remove("busy");
        answer.textContent = written;
        if (following) toEnd();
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
            matching = /^(show_matches|make_schedule)$/.test(call.name);
          await judging;
          if (matching) {
            await judge(
              mayJudge(modsAsked(await planner(), args.for_nus_modules)),
              share,
              mine.signal,
            );
          } else if (call.name === "change_schedule")
            await judge(
              mayJudge([
                ...(work.now?.mods || []),
                ...(work.now && !work.friend ? [] : (await planner()).goals),
                ...(args.add || []),
              ]),
              share,
              mine.signal,
            );
          const p = await planner(),
            shown = view(p, call.name, args, share);
          if (!shown || shown.error) done = false;
          if (shown && !shown.error) {
            cards.push(shown);
            output = {
              shown: true,
              ...shown.told,
              ...(shown.missing?.length && { not_found: shown.missing }),
            };
          } else {
            output = shown || run(p, call.name, args, share);
            if (!written && output.matching)
              thinking(
                answer,
                `Found ${output.matching} courses. Choosing the best…`,
              );
          }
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
      // The cards are the answer, so the student need not wait for more words.
      // A question to the student ends the reply too.
      if (done || cards.some((x) => x.kind === "choices")) break;
    }
    if (mine.signal.aborted) return;
    if (!direct && !written && !cards.length) throw failure("incomplete");
    // Every module gets an answer. For matches the app's own card holds them all, and
    // for anything else it adds the ones the AI left out.
    await judging;
    const now = await planner();
    const instead =
      direct ||
      (wanted.length > 1 &&
        !/schedule|timetable/i.test(question) &&
        cards.every((x) => x.kind === "courses"));
    const rest =
      quick || instead
        ? wanted
        : unanswered(now, question, {
            cards,
            said: written,
            before: asking,
            looked: asked.finds.map((f) => f.for_nus_module).filter(Boolean),
          });
    if (rest.length) {
      if (!instead) await judge(mayJudge(rest), share, mine.signal);
      const shown = view(
        await planner(),
        direct?.tool || "show_matches",
        {
          ...sharedWishes(asked.finds),
          for_nus_modules: rest,
          title: instead || !cards.length ? "" : "Your other mods",
        },
        share,
      );
      if (!shown.error) {
        if (instead) {
          cards.length = 0;
          written = "";
        }
        cards.push(shown);
        if (share)
          turn.push(fromApp("The app showed: " + JSON.stringify(shown.told)));
      }
    }
    if (mine.signal.aborted) return;
    if (!written && !cards.length) throw failure("incomplete");
    // Asked again only while the class is still unclear.
    if (cards.some((x) => x.kind !== "choices")) delete work.friend;
    history = turn;
    pressed = pressed.slice(noted);
    const said =
      written &&
      nameHalves(
        written,
        cards.flatMap((x) => (x.options || []).flatMap((o) => o.parts || [])),
      );
    turns.push({ question, said, cards });
    keepChat();
    await showAnswer(answer, turns.at(-1));
    showNext(cards);
    // Start reading at the question, not at the end of the last card.
    if (following)
      $("Log").scrollTop = mineAsked.offsetTop - $("Log").offsetTop - 8;
  } catch (error) {
    if (mine.signal.aborted) return;
    mineAsked.remove();
    shared = before;
    work = workBefore;
    answer.remove();
    if (!$("Question").value) $("Question").value = typed;
    if (error.code === "signed_out") await refresh();
    $("ChatError").textContent = messageFor(error.code);
    if (error.code === "subscription_sharing_usage_limit_exceeded") {
      const usage = $("Plan").querySelector("a").cloneNode();
      usage.textContent = "See when it resets";
      $("ChatError").append(" ", usage);
    }
    $("Wait").textContent =
      error.code === "signed_out" ? messageFor("signed_out") : "";
  } finally {
    if (busy === mine) {
      busy = null;
      $("Ask").disabled = false;
    }
  }
}

async function showAnswer(answer, { said, cards }) {
  answer.classList.remove("busy");
  if (said) {
    answer.textContent = said;
    await linkCodes(answer);
  } else answer.remove();
  for (const shown of cards) await showCard(shown);
}
function showNext(cards) {
  const next = cards.flatMap((x) => x.next || []);
  if (next.length) $("Log").append(followUps(next, { ask: askNext }));
}

// ---- The saved chat, in web/chatlog.mjs

// What is on screen: each question, the answer's words and its cards.
let turns = [],
  // The plan or key in use. Services can't read each other's earlier answers.
  service = "";
const listOf = ({ year, semester, date }) => [year, semester, date].join();
const byCodeOf = ({ courses }) => new Map(courses.map((c) => [c.code, c]));
async function keepChat() {
  const chat = {
    service,
    history,
    shared,
    opinions,
    work,
    turns: [...turns],
  };
  const p = (await app()).planner();
  if (chat.history === history)
    saveChat({ ...chat, list: listOf(p.data) }, byCodeOf(p));
}
// Puts the last chat back after a reload. Says whether there was one.
async function restore() {
  try {
    // Not planner(), which waits for every course outline. The panel would stay blank.
    const p = (await app()).planner(),
      chat = await loadChat(byCodeOf(p));
    if (!chat?.turns.length || chat.service !== service) return false;
    // Cards point at classes by their place in ZJU's list.
    const old = chat.list !== listOf(p.data);
    ({ history, shared, turns, opinions = {}, work = newWork() } = chat);
    if (old) {
      opinions = {};
      work = newWork();
    }
    for (const turn of turns) {
      bubble("user", turn.question);
      if (old && turn.cards.length)
        turn.said = [
          turn.said,
          "The courses shown here were from an older list. Ask again to see them.",
        ]
          .filter(Boolean)
          .join("\n\n");
      if (old) turn.cards = [];
      await showAnswer(bubble("ai"), turn);
    }
    showNext(turns.at(-1).cards);
    $("New").hidden = false;
    return true;
  } catch {
    $("Log").replaceChildren();
    return false;
  }
}
let starting;
const start = () =>
  (starting ??= restore()
    .then((found) => found || newChat())
    .finally(() => (starting = null)));

function newChat() {
  deleteChat();
  turns = [];
  opinions = {};
  work = newWork();
  busy?.abort();
  busy = null;
  history = [];
  pressed = [];
  shared = [];
  $("Ask").disabled = false;
  $("New").hidden = true;
  $("ChatError").textContent = "";
  $("Log").replaceChildren();
  $("Form").hidden = $("Talk").querySelector(".assistFoot").hidden = mustAsk();
  if (mustAsk()) return askFirst();
  const ideas = card(
    {
      kind: "choices",
      title: "Ask for anything, even the craziest schedule",
      options: [
        "Fridays off, and try not to move between campuses in a day",
        "My friend is taking a certain class, plan my schedule around that",
        "Find matches for my NUS mods",
        "Add some insane fun classes to my schedule",
      ],
    },
    { ask },
  );
  ideas.classList.add("assistIdeas");
  $("Log").append(ideas);
  // In the download, the same choice is in the menu under the question box.
  if (route !== "shared" || onOwnComputer || !repo) return;
  const own = document.createElement("p"),
    how = document.createElement("a");
  own.className = "assistNote assistIdeas";
  how.href = "https://github.com/" + repo + "#use-your-own-chatgpt-plan";
  how.target = "_blank";
  how.rel = "noreferrer";
  how.textContent = "Download the app and use your own plan";
  own.append("Have ChatGPT Plus or Pro? ", how, ". GPT is just better.");
  $("Log").append(own);
}

// Nothing goes to the page's chat until the student has chosen what to send. The
// choice is kept in this browser, and the tick box under the question changes it.
const mustAsk = () => route === "shared" && !localStorage.getItem("chatShare");
function askFirst() {
  const box = document.createElement("div");
  box.className = "assistFirst";
  const say = document.createElement("p");
  say.textContent =
    "Your questions go to DeepSeek, which may keep them and use them to improve its AI. Don't include names, student numbers or grades.";
  const choice = (value, words) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = words;
    button.onclick = () => {
      localStorage.setItem("chatShare", value);
      applyShare();
      newChat();
      $("Question").focus();
    };
    return button;
  };
  box.append(
    say,
    choice("yes", "Share my profile and schedules too"),
    choice("no", "Only send my questions"),
  );
  $("Log").append(box);
}
function applyShare() {
  if (mustAsk()) return;
  $("Share").checked =
    route === "shared"
      ? localStorage.getItem("chatShare") === "yes"
      : localStorage.getItem("ownChatShare") !== "off";
  saySharing();
}

// The page's chat needs nothing set up. Someone running the app on their own computer
// can still choose ChatGPT.
async function useShared(canSignIn) {
  if (route !== "shared") {
    route = "shared";
    applyShare();
    // Services can't read each other's earlier answers. An empty screen has nothing
    // to clear, and the last chat may still come back to it.
    if ($("Log").childElementCount) newChat();
  }
  service = "shared";
  if (!$("Log").childElementCount || starting) await start();
  $("Wait").textContent = "";
  $("SignIn").hidden = true;
  $("Talk").hidden = false;
  $("Plan").hidden = true;
  $("UsingKey").hidden = !canSignIn;
  if (!canSignIn) return;
  const own = document.createElement("button");
  own.type = "button";
  own.className = "link";
  own.dataset.assist = "ownChat";
  own.textContent = "Use my ChatGPT plan instead";
  $("UsingKey").replaceChildren(own);
}
let wantsOwn = false;
const onOwnComputer = ["127.0.0.1", "localhost"].includes(location.hostname);

async function refresh() {
  await configured;
  if (sharedChat && !onOwnComputer) return useShared(false);
  let status;
  try {
    const res = await api("/chatgpt/status");
    if (!res.ok) throw Error();
    status = await res.json();
  } catch {
    if (sharedChat) return useShared(false);
    // A hosted copy has no server of its own to hold the sign-in.
    $("Wait").textContent = onOwnComputer
      ? "Chat isn't available right now. Restart the app and try again."
      : "AI chat works only when you run this app on your own computer.";
    if (repo) {
      const how = document.createElement("a");
      how.href = "https://github.com/" + repo + "#start-on-windows";
      how.target = "_blank";
      how.rel = "noopener";
      how.textContent = "How to run it";
      $("Wait").append(" ", how);
    }
    $("SignIn").hidden = $("Talk").hidden = true;
    return;
  }
  const { key } = status;
  const ready = key || (status.signedIn && status.plan);
  if (sharedChat && !ready && !wantsOwn) return useShared(true);
  $("Return").hidden = !sharedChat || ready;
  if (route !== "own") {
    route = "own";
    applyShare();
    newChat();
    $("Log").replaceChildren();
  }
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
      ? "You're signed in, but this account didn't allow this app to use its ChatGPT plan. Sign in again and allow it. You need Plus or Pro."
      : "";
  $("SignIn").hidden = ready;
  if (!ready) {
    $("Talk").hidden = true;
    return;
  }
  clearInterval(waitTimer);
  service = key ? key.service + " " + key.model : "plan";
  if (!$("Log").childElementCount || starting) await start();
  // Only now, or the first screen could draw over a question asked at once.
  $("Talk").hidden = false;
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
  const on = $("Share").checked;
  if (route === "shared") localStorage.setItem("chatShare", on ? "yes" : "no");
  else localStorage.setItem("ownChatShare", on ? "on" : "off");
  saySharing();
  $("More").open = false;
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
document.addEventListener("click", async (e) => {
  const button = e.target.closest("button");
  const action = button?.dataset.assist;
  if (action === "send") sendFeedback(button);
  if (action === "closeFeedback") toggle("Feedback", false);
  if (action === "closeChat") toggle("Chat", false);
  if (action === "newChat") {
    newChat();
    $("More").open = false;
  }
  if (action === "wide") {
    const wide = !$("Chat").classList.contains("wide");
    widen(wide);
    localStorage.setItem("chatWide", wide ? "1" : "");
  }
  if (action === "ownChat" || action === "pageChat") {
    wantsOwn = action === "ownChat";
    $("More").open = false;
    clearInterval(waitTimer);
    refresh();
  }
  if (action === "removeKey") {
    wantsOwn = false;
    newChat();
    $("Log").replaceChildren();
    await api("/chatgpt/key/remove", {}).catch(() => {});
    refresh();
  }
  if (action === "logout") {
    wantsOwn = false;
    newChat();
    $("Log").replaceChildren();
    await api("/chatgpt/logout", {}).catch(() => {});
    refresh();
  }
});
