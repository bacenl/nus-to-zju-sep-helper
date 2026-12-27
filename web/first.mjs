// The first thing anyone sees on each visit: the limit on mappings, and what this app
// does not do. A visit is one browser tab, so a reload or another semester doesn't show
// it again. Everything else waits for `agreed`.
import "./storage.mjs";

const box = document.querySelector("#readFirst");
export const agreed = new Promise((done) => {
  if (sessionStorage.getItem("readFirst")) return done();
  let read = false;
  box.showModal();
  // Escape must not skip it. Some browsers close it anyway, so it opens again.
  box.addEventListener("cancel", (e) => e.preventDefault());
  box.addEventListener("close", () => (read ? done() : box.showModal()));
  box.querySelector("button").onclick = () => {
    sessionStorage.setItem("readFirst", "1");
    read = true;
    box.close();
  };
});
