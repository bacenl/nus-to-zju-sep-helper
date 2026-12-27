// A small menu for the maintainer to replay the first visit. Nothing it plays is saved.
export function debugMenu(plays) {
  const menu = document.createElement("div");
  menu.id = "debug";
  menu.setAttribute("role", "group");
  menu.setAttribute("aria-label", "Debug");
  menu.style.cssText =
    "display:flex;align-items:center;gap:6px;padding:3px 6px 3px 10px;border:1px dashed var(--muted);border-radius:9px";
  menu.append("Debug");
  for (const [name, play] of Object.entries(plays)) {
    const button = document.createElement("button");
    button.textContent = name[0].toUpperCase() + name.slice(1);
    button.dataset.replay = name;
    button.onclick = play;
    menu.append(button);
  }
  document.querySelector("header").append(menu);
}
