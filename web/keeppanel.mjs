// Save a backup and Open a backup. web/keep.mjs makes and checks the file. app.mjs
// passes in its helpers.
import { savedNames, saving } from "./storage.mjs";
import { icon } from "./icons.mjs";
import {
  BadBackup,
  clearsUnvisited,
  contents,
  inBackup,
  makeBackup,
  markOf,
  readBackup,
  shouldSuggest,
} from "./keep.mjs";

const count = (n, one) => `${n} ${n === 1 ? one : one + "s"}`;
const mine = () => savedNames().filter(inBackup);
const now = () =>
  Object.fromEntries(mine().map((name) => [name, localStorage.getItem(name)]));
const mark = () =>
  markOf(
    ["completed", "targets", "nusProfile"]
      .concat(mine().filter((name) => name.startsWith("crossing-")).sort())
      .map((name) => localStorage.getItem(name))
      .join("\n"),
  );
const day = (date) =>
  new Date(date + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
const unvisited = clearsUnvisited(
  navigator.userAgent,
  navigator.standalone || matchMedia("(display-mode: standalone)").matches,
);
const canPutBack = () => sessionStorage.getItem("beforeBackup") !== null;

export function keeping(app) {
  const { $, show, esc, windows, toast } = app;

  function save() {
    // Today where the student is, not in London.
    const d = new Date(),
      date = [d.getFullYear(), d.getMonth() + 1, d.getDate()]
        .map((n) => String(n).padStart(2, "0"))
        .join("-");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([makeBackup(savedNames(), (n) => localStorage.getItem(n), date)], {
        type: "application/json",
      }),
    );
    a.download = `zju-backup-${date}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    localStorage.setItem("lastBackup", Date.now() + " " + mark());
    remind();
    toast(`Saved ${a.download} to your downloads. It has your notes in it, so keep it to yourself.`);
  }

  // Puts saved work in place, all of it or none.
  function write(data) {
    const before = now();
    const put = (values) => {
      for (const name of Object.keys(before))
        if (!(name in values)) localStorage.removeItem(name);
      for (const [name, value] of Object.entries(values))
        localStorage.setItem(name, value);
    };
    const worked = saving.works;
    put(data);
    if (saving.works || !worked) return before;
    put(before);
    return null;
  }
  function putBack() {
    const before = JSON.parse(sessionStorage.getItem("beforeBackup"));
    sessionStorage.removeItem("beforeBackup");
    if (write(before)) location.reload();
  }

  // `back` returns to the screen the student came from.
  function open(back) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,.txt,application/json,text/plain";
    input.id = "backupFile";
    input.hidden = true;
    $("#backupFile")?.remove();
    // Some browsers forget a chooser that is not on the page.
    windows.top().append(input);
    input.onchange = async () => {
      const [file] = input.files;
      input.remove();
      if (!file) return;
      try {
        preview(readBackup(await file.text()), back);
      } catch (e) {
        if (!(e instanceof BadBackup)) throw e;
        toast(e.message);
      }
    };
    input.click();
  }
  function preview({ saved, data }, back) {
    const has = contents(data),
      here = contents(now());
    if (!has.any) return toast("This backup is empty.");
    const { about } = has;
    const profile = [
      about.year,
      about.degrees?.join(", ") || about.faculty,
      has.done && count(has.done, "mod") + " done before exchange",
      has.wanted && count(has.wanted, "mod") + " to map",
    ].filter(Boolean);
    const rows = has.semesters.map(
      ({ name, plans, notes }) =>
        `<li><b lang="zh">${esc(name)}</b><ul class="inside">${plans.map((p) => `<li><span>${esc(p.name)}<small>${count(p.size, "course")}</small></span></li>`).join("")}${notes ? `<li><span>${count(notes, "note")}</span></li>` : ""}${plans.length || notes ? "" : "<li><span>Saved courses and mappings</span></li>"}</ul></li>`,
    );
    if (profile.length)
      rows.push(
        `<li><b>My profile</b><ul class="inside"><li><span>${esc(profile.join(" · "))}</span></li></ul></li>`,
      );
    $("#toast")?.remove();
    show(
      `<div class="share backup"><h2>Open this backup?</h2>${saved ? `<p>Saved on ${day(saved)}.</p>` : ""}<ul class="parts">${rows.join("")}</ul>${here.any ? `<p class="problem">This replaces what's on this device now. You can undo it.</p>` : ""}<div class="decision"><button id="backupYes" class="primary">${here.any ? "Replace mine" : "Open backup"}</button><button id="backupNo">Not now</button></div></div>`,
    );
    $("#backupNo").onclick = back;
    $("#backupYes").onclick = () => {
      // Work for a semester that is not in the file has nothing to replace it.
      const others = Object.entries(now()).filter(([name]) =>
        name.startsWith("crossing-"),
      );
      const before = write({ ...Object.fromEntries(others), ...data });
      if (!before)
        return toast(
          "This device has no room for this backup, so nothing was changed.",
        );
      if (here.any)
        sessionStorage.setItem("beforeBackup", JSON.stringify(before));
      else sessionStorage.removeItem("beforeBackup");
      sessionStorage.setItem("openedBackup", "1");
      location.reload();
    };
  }

  // The quiet line at the bottom of the schedule.
  function remind() {
    const [at, was] = (localStorage.getItem("lastBackup") || "").split(" ");
    $("#status").textContent = saving.works
      ? "Saved on this device."
      : "Not saved.";
    const suggest =
      saving.works &&
      shouldSuggest({
        ...app.now(),
        last: +at || 0,
        changed: () => was !== mark(),
        now: Date.now(),
      });
    $("#remind").hidden = !suggest;
    $("#remind span").textContent = unvisited
      ? "This browser may clear it if you don't visit for a week. "
      : "";
    return suggest;
  }
  $("#remind button").onclick = save;

  return {
    save,
    open,
    remind,
    // The part of My profile about backups.
    section: () =>
      `<section id="backups"><h3>Backup</h3><p>Your work is saved on this device as you go. A backup is a file you can open on another one.</p><div><button id="backupSave">${icon("file")}Save a backup</button><button id="backupOpen">Open a backup</button>${canPutBack() ? '<button id="backupUndo" class="text">Put back what I had before</button>' : ""}</div><small>${icon("lock")}Sign-ins and AI chats are never in it.</small></section>`,
    wire(back) {
      $("#backupSave").onclick = save;
      $("#backupOpen").onclick = () => open(back);
      if ($("#backupUndo")) $("#backupUndo").onclick = putBack;
    },
    // After the reload that opening one ends with.
    opened() {
      if (!sessionStorage.getItem("openedBackup")) return;
      sessionStorage.removeItem("openedBackup");
      toast("Opened your backup.", canPutBack() && putBack);
    },
  };
}

// Asks the browser not to clear this site when the device runs low on space. Most
// decide by themselves. Firefox asks the student, so not more than once a month.
export async function askToKeep() {
  const { storage } = navigator;
  if (!storage?.persist || Date.now() - localStorage.getItem("askedToKeep") < 30 * 864e5)
    return;
  localStorage.setItem("askedToKeep", Date.now());
  try {
    if (!(await storage.persisted())) await storage.persist();
  } catch {
    // Not offered here. The backup is there for that.
  }
}
