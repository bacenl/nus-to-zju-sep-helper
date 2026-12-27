// Everything that opens over the page: windows, the chat, feedback and the phone's
// filters. The order from bottom to top is in style.css under "Layers".
//
// A new one needs no code here. Use a <dialog> with showModal(), or give the element
// data-layer, the hidden attribute, and a button inside it with data-shut. One without
// such a button gets a "shut" event instead. It then closes with Escape and the browser's Back button, and the page behind stays still.
// The screen read first is left out, because Back must not skip it.
const isOpen = (el) => (el.tagName === "DIALOG" ? el.open : !el.hidden);
function shut(el) {
  if (el.tagName === "DIALOG") return el.close();
  const button = el.querySelector("[data-shut]");
  button ? button.click() : el.dispatchEvent(new Event("shut"));
}
// What is open, the latest last. A window is always above a panel.
let up = [];
function top() {
  const open = up.findLast((el) => el.tagName === "DIALOG");
  return open ? up.findLast((el) => open.contains(el)) : up.at(-1);
}

// One extra history entry exists while anything is open, so Back closes it instead
// of leaving the page.
let leaving = false;
function sync(changes = []) {
  // One that closed and opened again is now on top.
  for (const { target } of changes)
    if (up.includes(target) && isOpen(target))
      up.push(...up.splice(up.indexOf(target), 1));
  const all = [...document.querySelectorAll("dialog:not(#readFirst), [data-layer]")];
  up = up.filter((el) => el.isConnected && isOpen(el));
  up.push(...all.filter((el) => isOpen(el) && !up.includes(el)));
  const marked = !!history.state?.window;
  if (leaving || !!up.length === marked) return;
  if (up.length) {
    // Going back would also bring back an old place on the page.
    history.scrollRestoration = "manual";
    return history.pushState({ window: true }, "");
  }
  leaving = true;
  history.back();
}
if (history.state?.window) history.replaceState(null, "");
addEventListener("popstate", () => {
  // Our own step back, after a window was closed on the page.
  if (leaving) leaving = false;
  else if (up.length) shut(top());
  sync();
  setTimeout(() => up.length || (history.scrollRestoration = "auto"), 500);
});
// The browser closes windows on Escape. This closes the rest, before anything under
// them, unless a list of suggestions is open and takes the key.
addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Escape" || e.isComposing) return;
    const el = top();
    if (!el || el.tagName === "DIALOG") return;
    if (e.target.closest?.('[role="combobox"][aria-expanded="true"]')) return;
    // Or the window around it would close too.
    e.preventDefault();
    e.stopPropagation();
    // A small menu in a panel closes before the panel.
    const menu = e.target.closest?.("details[data-menu][open]");
    if (!menu) return shut(el);
    menu.open = false;
    menu.querySelector("summary").focus();
  },
  true,
);
new MutationObserver(sync).observe(document.body, {
  subtree: true,
  attributes: true,
  attributeFilter: ["open", "hidden"],
});
sync();
