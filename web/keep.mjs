// What a student's saved work looks like, and the backup file that holds all of it.
// Everything read back is checked here, whether it comes from this browser or from a
// file. web/keeppanel.mjs draws the buttons. See docs/design.md.
import { completed } from "./core.mjs";
import { semester } from "./semesters.mjs";

const isMap = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const isText = (x) => typeof x === "string";
const isCount = (x) => Number.isInteger(x) && x >= 0;
const isTexts = (x) => Array.isArray(x) && x.every(isText);
const isMeeting = (m) =>
  isMap(m) && [m.day, m.start, m.end].every(isCount) && m.day < 7;
const isTime = (t) =>
  isMap(t) &&
  isText(t.term) &&
  Array.isArray(t.meetings) &&
  t.meetings.every(isMeeting) &&
  (t.from == null || isCount(t.from));
const maps = {
  notes: isText,
  maps: isTexts,
  times: isTime,
  outlines: isText,
  passed: isText,
  // How far a mapping has got with NUS, from the list in edurec.mjs. Older ones also
  // hold a date.
  progress: (x) =>
    isMap(x) && ["submitted", "approved", "rejected"].includes(x.stage),
  backups: (b) => isMap(b) && isText(b.code) && isCount(b.section),
  // Typed into the credit calculator of older versions. Nothing uses them now.
  units: Number.isFinite,
  legacy: isTexts,
  colours: (x) => isText(x) && /^#[0-9a-f]{6}$/i.test(x),
  marks: (m) => isMap(m) && isMap(m.classes),
};
const lists = {
  short: isText,
  locked: isText,
  // Courses that keep the class they have, locked in the chat or in Cook schedules.
  held: isText,
  // Courses hidden from the calendar with the eye. They stay in the schedule.
  hidden: isText,
  mappings: (x) => isMap(x) && isTexts(x.zju) && isTexts(x.nus),
  news: (x) => isMap(x) && isText(x.code) && isText(x.kind),
};

// One semester's work, with every part in place. A part of the wrong kind is left out
// and reported through `dropped`. Without readable schedules it throws instead.
export function tidyState(saved, dropped = () => {}) {
  if (!isMap(saved)) throw Error("Not a saved semester");
  const entries = (value, good) => {
    if (value === undefined) return {};
    if (!isMap(value)) return (dropped(), {});
    const all = Object.entries(value),
      kept = all.filter(([k, v]) => k !== "__proto__" && good(v));
    if (kept.length < all.length) dropped();
    return Object.fromEntries(kept);
  };
  const items = (value, good) => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) return (dropped(), []);
    const kept = value.filter(good);
    if (kept.length < value.length) dropped();
    return kept;
  };
  const state = { ...saved };
  for (const [name, good] of Object.entries(maps))
    state[name] = entries(saved[name], good);
  for (const [name, good] of Object.entries(lists))
    state[name] = items(saved[name], good);
  // The first versions had a single schedule.
  const plans = saved.plans ?? [saved.picked ?? {}];
  if (!Array.isArray(plans) || !plans.every(isMap))
    throw Error("No readable schedules");
  state.plans = plans.length ? plans.map((p) => entries(p, isCount)) : [{}];
  state.active = state.plans[saved.active] ? saved.active : 0;
  // Names given by the app used to say Plan. A name the student typed stays.
  state.names = state.plans.map((_, i) =>
    (isText(saved.names?.[i]) && saved.names[i]
      ? saved.names[i]
      : "Schedule " + (i + 1)
    ).replace(/^Plan (?=\d+$)/, "Schedule "),
  );
  state.picked = state.plans[state.active];
  for (const [code, mods] of Object.entries(state.maps))
    if (mods.length > 1) {
      state.legacy[code] = mods;
      state.maps[code] = [];
    }
  return state;
}

export function tidyProfile(saved, dropped = () => {}) {
  if (!isMap(saved)) throw Error("Not a saved profile");
  const profile = { ...saved };
  // Older versions also kept modules for after the exchange.
  delete profile.planned;
  for (const name of ["current", "must"])
    if (!isTexts((profile[name] ??= []))) {
      dropped();
      profile[name] = [];
    } else {
      // Anything that isn't a module code would stop the page from opening.
      const kept = profile[name].filter((x) => completed(x)[0] === x);
      if (kept.length < profile[name].length) dropped();
      profile[name] = kept;
    }
  profile.about = isMap(saved.about) ? { ...saved.about } : {};
  // No longer asked, and nobody could change an old answer.
  delete profile.about.chinese;
  for (const [name, value] of Object.entries(profile.about))
    if (name === "degrees" ? !isTexts(value) : !isText(value)) {
      dropped();
      delete profile.about[name];
    }
  return profile;
}

// Everything a student will have done before the exchange. Older saved work and backups
// keep the mods being taken apart, in `current`.
export const doneBefore = (text, profile) => [
  ...new Set([...completed(text || ""), ...(profile?.current || [])]),
];

export function tidyShades(text) {
  try {
    const saved = JSON.parse(text);
    return isMap(saved)
      ? Object.fromEntries(Object.entries(saved).filter(([, n]) => isCount(n)))
      : {};
  } catch {
    return {};
  }
}

// The share of the width the left column has, for each screen with a handle.
export function tidyColumns(text) {
  try {
    const saved = JSON.parse(text);
    return isMap(saved)
      ? Object.fromEntries(
          Object.entries(saved).filter(
            ([k, n]) => /^(main|cook)$/.test(k) && n > 0 && n < 1,
          ),
        )
      : {};
  } catch {
    return {};
  }
}

// ---- The backup file

// Only what is named here goes into a file. Sign-ins, keys and chats are not.
const semesterOf = (name) =>
  name.match(/^crossing-(\d{4}-\d{4})(秋冬|春夏)-(local|pilot)$/);
const codes = (text) => completed(text).join(" ");
const oneOf = (pattern) => (text) => {
  if (!pattern.test(text)) throw Error("Unknown setting");
  return text;
};
const others = {
  completed: codes,
  targets: codes,
  nusProfile: (text) => JSON.stringify(tidyProfile(JSON.parse(text))),
  semester: oneOf(/^\d{4}-\d{4}-[12]$/),
  shades: (text) => JSON.stringify(tidyShades(text)),
  columns: (text) => JSON.stringify(tidyColumns(text)),
  setup: oneOf(/^[a-z]{1,20}$/),
  setupLater: oneOf(/^1$/),
  tour: oneOf(/^(due|started|seen)$/),
  hideHelp: oneOf(/^1$/),
  hidePlanOnly: oneOf(/^1$/),
  toldPlanOnly: oneOf(/^1$/),
};
export const inBackup = (name) =>
  !!semesterOf(name) || Object.hasOwn(others, name);
const clean = (name, text) =>
  semesterOf(name)
    ? JSON.stringify(tidyState(JSON.parse(text)))
    : others[name](text);

const kind = "zju-sep-helper-backup",
  version = 1,
  biggest = 10_000_000;
export class BadBackup extends Error {}

export function makeBackup(names, read, date) {
  const data = {};
  for (const name of names.filter(inBackup).sort())
    try {
      data[name] = clean(name, read(name));
    } catch {
      // One damaged part must not stop the rest from being kept.
    }
  return JSON.stringify({ kind, version, saved: date, data }, null, 1);
}

// Returns { saved, data }, where data is ready to store. Throws BadBackup with words
// for the student.
export function readBackup(text) {
  if (/#s=[\w.-]/.test(text.slice(0, 2000)))
    throw new BadBackup(
      "This is a shared schedule, not a backup. Open it with Share at the top.",
    );
  let file;
  try {
    file = text.length < biggest && JSON.parse(text);
  } catch {
    // Not JSON at all. Handled with the rest.
  }
  if (!isMap(file) || file.kind !== kind || !isMap(file.data))
    throw new BadBackup(
      "This isn't a backup from this app, or the file is damaged.",
    );
  if (file.version !== version)
    throw new BadBackup(
      "This backup is from a newer version of the app. Reload this page and try again.",
    );
  const data = {};
  for (const [name, value] of Object.entries(file.data)) {
    if (!inBackup(name)) continue;
    try {
      data[name] = clean(name, value);
    } catch {
      // A setting can start over. Schedules and the profile can't be guessed.
      if (semesterOf(name) || name === "nusProfile")
        throw new BadBackup(
          "This backup is damaged, so nothing was changed. Try an older one.",
        );
    }
  }
  return {
    saved: /^\d{4}-\d{2}-\d{2}/.exec(file.saved)?.[0] || "",
    data,
  };
}

// What saved work holds, to show before it replaces something.
export function contents(data) {
  const semesters = Object.keys(data)
    .filter(semesterOf)
    .flatMap((name) => {
      const [, year, letters] = semesterOf(name);
      const state = tidyState(JSON.parse(data[name]));
      const plans = state.plans
        .map((p, i) => ({ name: state.names[i], size: Object.keys(p).length }))
        .filter((p) => p.size);
      const notes = Object.values(state.notes).filter((x) => x.trim()).length;
      const extra =
        state.mappings.length + state.short.length + Object.keys(state.maps).length;
      if (!plans.length && !notes && !extra) return [];
      const { id, name: title } = semester(`${year}-${letters === "秋冬" ? 1 : 2}`);
      return [{ id, name: title, plans, notes }];
    });
  const count = (name) => completed(data[name] || "").length;
  const profile = data.nusProfile ? JSON.parse(data.nusProfile) : {},
    about = profile.about || {},
    done = doneBefore(data.completed, profile).length;
  return {
    semesters,
    done,
    wanted: count("targets"),
    about,
    any:
      semesters.length + done + count("targets") > 0 ||
      Object.keys(about).length > 0,
  };
}

// The newest semester with something in it.
export function lastWorkedOn(names, read) {
  const found = names
    .filter((name) => semesterOf(name)?.[3] === "local")
    .flatMap((name) => {
      try {
        const work = contents({ [name]: read(name) }).semesters;
        return work.length ? [work[0].id] : [];
      } catch {
        return [];
      }
    });
  return found.sort().at(-1);
}

// A short mark of a text, to see whether anything changed since the last backup.
export function markOf(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}
// Is there something a student would hate to lose, with no recent copy of it?
export function shouldSuggest({ state, done, goals, last, changed, now }) {
  const picks = new Set(state.plans.flatMap(Object.keys)).size;
  const written =
    Object.values(state.notes).filter((x) => x.trim()).length +
    state.mappings.length;
  if (picks + written < 3 && done.length + goals.length < 5) return false;
  return !last || (now - last > 7 * 864e5 && changed());
}
// Safari, and every browser on an iPhone or iPad, clears a site's data after seven days
// of use without a visit, unless the site was added to the Home Screen.
// https://webkit.org/tracking-prevention/
export const clearsUnvisited = (agent, installed) =>
  !installed && /AppleWebKit\//.test(agent) && !/Chrom(e|ium)\//.test(agent);
