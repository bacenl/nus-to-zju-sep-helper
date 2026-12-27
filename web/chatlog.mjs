// The Ask AI conversation, kept only in this browser. It has its own store, so a long
// chat never takes room from the student's schedules, and it never goes into a backup.
// Without that store, as in some private windows, the chat lasts until a reload.
const open = () =>
  new Promise((done, fail) => {
    const ask = indexedDB.open("ask-ai", 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore("chat");
    ask.onsuccess = () => done(ask.result);
    ask.onerror = ask.onblocked = () => fail(ask.error);
  });
async function use(mode, act) {
  const db = await open();
  try {
    return await new Promise((done, fail) => {
      const work = db.transaction("chat", mode);
      const asked = act(work.objectStore("chat"));
      work.oncomplete = () => done(asked.result);
      work.onerror = work.onabort = () => fail(work.error);
    });
  } finally {
    db.close();
  }
}
// One after another, so a chat deleted while it is being saved stays deleted.
let last = Promise.resolve();
const queue = (act) => (last = last.then(act).catch(() => null));

// Courses are saved as their codes and found again in the list.
export const pack = (chat, byCode) =>
  JSON.stringify(chat, (_, x) =>
    x?.code && x.sections && byCode.get(x.code) === x ? { $course: x.code } : x,
  );
export const unpack = (text, byCode) =>
  JSON.parse(text, (_, x) => (x?.$course ? byCode.get(x.$course) : x));

export const saveChat = (chat, byCode) =>
  queue(() => {
    const text = pack(chat, byCode);
    return use("readwrite", (store) => store.put(text, "now"));
  });
export const loadChat = (byCode) =>
  queue(async () => {
    const text = await use("readonly", (store) => store.get("now"));
    return text ? unpack(text, byCode) : null;
  });
export const deleteChat = () =>
  queue(() => use("readwrite", (store) => store.delete("now")));
