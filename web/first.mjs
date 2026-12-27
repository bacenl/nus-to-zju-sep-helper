// The first thing anyone sees, once in each browser: what this app does not do, and
// the limit on mappings. Everything else waits for `agreed`.
import "./storage.mjs";

const box = document.querySelector("#readFirst");
export const agreed = new Promise((done) => {
  if (localStorage.getItem("readFirst")) return done();
  let read = false;
  box.showModal();
  // Escape must not skip it. Some browsers close it anyway, so it opens again.
  box.addEventListener("cancel", (e) => e.preventDefault());
  box.addEventListener("close", () => (read ? done() : box.showModal()));
  box.querySelector("button").onclick = () => {
    localStorage.setItem("readFirst", "1");
    read = true;
    box.close();
  };
});
