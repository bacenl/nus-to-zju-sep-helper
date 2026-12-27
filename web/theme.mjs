// Dark or light. It follows the computer until the student presses the moon or the sun.
// index.html runs this before anything is drawn, so a dark page never starts white. That
// is why it is a plain script that imports nothing. The colours are in theme.css.
(() => {
  const root = document.documentElement,
    system = matchMedia("(prefers-color-scheme: dark)");
  const read = () => {
    try {
      const saved = localStorage.getItem("theme");
      if (saved === "dark" || saved === "light") return saved;
    } catch {
      // Storage is blocked, so the choice lasts until the page closes.
    }
    return "";
  };
  let choice = read();
  const draw = () => {
    root.dataset.theme = choice || (system.matches ? "dark" : "light");
    const button = document.querySelector("#themeBtn");
    if (!button) return;
    button.title = root.dataset.theme === "dark" ? "Light mode" : "Dark mode";
    button.setAttribute("aria-label", button.title);
  };
  draw();
  system.addEventListener("change", draw);
  addEventListener("storage", (e) => {
    if (e.key !== "theme" && e.key !== null) return;
    choice = read();
    draw();
  });
  document.addEventListener("DOMContentLoaded", () => {
    draw();
    document.querySelector("#themeBtn").onclick = () => {
      choice = root.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem("theme", choice);
      } catch {
        // As above.
      }
      draw();
    };
  });
})();
