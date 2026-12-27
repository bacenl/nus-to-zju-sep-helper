// Keeps the student's work in this browser. Some browsers refuse to store anything,
// and storage can fill up. Whatever can't be written then stays in memory, is tried
// again with the next change, and the page says so. This is loaded before the rest,
// so every other module can use localStorage as usual.
export const saving = { works: true, trouble: "" };
const areas = new Map();
const { setItem, getItem, removeItem } = Storage.prototype;
let local;
for (const name of ["localStorage", "sessionStorage"]) {
  const held = new Map();
  try {
    areas.set(window[name], held);
    if (name === "localStorage") local = window[name];
  } catch {
    // Blocked completely, so everything stays in memory.
    if (name === "localStorage") saving.works = false;
    Object.defineProperty(window, name, {
      configurable: true,
      value: {
        getItem: (key) => held.get(key) ?? null,
        setItem: (key, value) => void held.set(key, String(value)),
        removeItem: (key) => void held.delete(key),
      },
    });
    areas.set(window[name], held);
  }
}
function put(area, key, value) {
  try {
    setItem.call(area, key, value);
    return true;
  } catch {
    return false;
  }
}
Storage.prototype.setItem = function (key, value) {
  const held = areas.get(this);
  if (!held) return setItem.call(this, key, value);
  value = String(value);
  let ok = put(this, key, value);
  if (!ok && this === local) {
    // The spare copies matter less than the work itself.
    for (const name of Object.keys(this))
      if (name.startsWith("spare-")) removeItem.call(this, name);
    ok = put(this, key, value);
  }
  if (ok) {
    held.delete(key);
    for (const [k, v] of held) if (put(this, k, v)) held.delete(k);
  } else held.set(key, value);
  if (this === local) saving.works = !held.size;
};
Storage.prototype.getItem = function (key) {
  return areas.get(this)?.get(key) ?? getItem.call(this, key);
};
Storage.prototype.removeItem = function (key) {
  areas.get(this)?.delete(key);
  removeItem.call(this, key);
};
if (local) {
  localStorage.setItem("storage-check", "1");
  localStorage.removeItem("storage-check");
}
// Everything saved, including what is only in memory.
export const savedNames = () => [
  ...new Set([
    ...(local ? Object.keys(local) : []),
    ...areas.get(localStorage).keys(),
  ]),
];

// Damaged work is never thrown away. The text is kept under another name, where a
// maintainer can still help to read it.
function setAside(name, text) {
  if (!local) return;
  const kept = Object.keys(local).filter((k) => k.startsWith("damaged-" + name));
  if (kept.length > 2 || kept.some((k) => getItem.call(local, k) === text))
    return;
  put(local, `damaged-${name}-${Date.now()}`, text);
}
// Reads saved work, or the spare copy from the last time it opened well. `tidy` takes
// the parsed value and a function to call when it leaves something out. It throws on
// a value it can't use at all.
export function readSaved(name, tidy) {
  const text = localStorage.getItem(name);
  if (text === null) return tidy({}, () => {});
  try {
    let lost = false;
    const value = tidy(JSON.parse(text), () => (lost = true));
    if (lost) setAside(name, text);
    else if (local && getItem.call(local, "spare-" + name) !== text)
      put(local, "spare-" + name, text);
    return value;
  } catch {
    setAside(name, text);
  }
  let value;
  try {
    value = tidy(JSON.parse(localStorage.getItem("spare-" + name)), () => {});
    saving.trouble ||= "copy";
  } catch {
    value = tidy({}, () => {});
    saving.trouble = "empty";
  }
  localStorage.setItem(name, JSON.stringify(value));
  return value;
}
