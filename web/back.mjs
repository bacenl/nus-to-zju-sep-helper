// The browser's Back button closes whatever is open on top instead of leaving
// the page. One extra history entry exists while anything is open.
const guide = document.querySelector("#guide");
const course = document.querySelector("dialog:not(#guide)");
const panel = (name) => ({
  el: document.querySelector("#assist" + name),
  close: () => document.querySelector(`[data-assist="close${name}"]`).click(),
});
// Highest on the page first.
const layers = [
  { el: guide, close: () => guide.close() },
  panel("Chat"),
  panel("Feedback"),
  {
    el: document.querySelector("#filterBox"),
    close: () => document.querySelector("#showResults").click(),
  },
  { el: course, close: () => course.close() },
].filter((x) => x.el);
const isOpen = ({ el }) => (el.tagName === "DIALOG" ? el.open : !el.hidden);
let leaving = false;
function sync() {
  const open = layers.some(isOpen),
    marked = !!history.state?.window;
  if (leaving || open === marked) return;
  if (open) return history.pushState({ window: true }, "");
  leaving = true;
  history.back();
}
if (history.state?.window) history.replaceState(null, "");
addEventListener("popstate", () => {
  // Our own step back, after a window was closed on the page.
  if (leaving) leaving = false;
  else layers.find(isOpen)?.close();
  sync();
});
const observer = new MutationObserver(sync);
for (const { el } of layers)
  observer.observe(el, {
    attributes: true,
    attributeFilter: ["open", "hidden"],
  });
sync();
