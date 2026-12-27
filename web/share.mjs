// Turns schedules into a link and back. The link carries everything after its #,
// which a browser never sends to the site, so there is no server or account.
// A link can come from anyone. unpack() keeps only fields it knows, in the shape it
// expects, and resolveShare() looks every course up in the app's own list.
// web/sharepanel.mjs draws the windows. See docs/design.md for the format.
import { starts, termOf } from "./core.mjs";
import { semester } from "./semesters.mjs";

export const version = 1;
// Some chat apps cut a long message. This is a careful guess, not a known limit.
export const longLink = 2000;
const biggest = { text: 60_000, json: 300_000 };
const most = { plans: 20, courses: 60, codes: 400, meetings: 20 };

// What went wrong, in words for the student.
export class BadShare extends Error {}
const broken = () =>
  new BadShare("This link is incomplete or damaged. Ask for a new one.");

// A short mark of a class, so it is found again when ZJU's list changes order. It is
// the same comparison as in web/refresh.mjs.
export function classMark(s) {
  let h = 0x811c9dc5;
  for (const ch of [s.teacher, s.term, s.raw].join("\n"))
    h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return h.toString(36);
}
const hasTimes = (c) => c.sections.some((s) => s.meetings.length);

// plans are [{ name, picks: { course code: class number } }]. Notes, backups, progress
// and the profile are never read here, so they cannot end up in a link.
export function makeShare({
  semester,
  plans,
  state,
  byCode,
  want = [],
  passed = [],
}) {
  const used = new Set(),
    times = new Map();
  const at = (c, i) => (c.sections[i] ? classMark(c.sections[i]) : "");
  const p = plans.map(({ name, picks }) => [
    name,
    Object.entries(picks).flatMap(([code, i]) => {
      const c = byCode.get(code);
      if (!c) return [];
      used.add(code);
      const added = state.times[code],
        own = added && i >= c.sections.length;
      // A time the student typed in goes along only where this class uses it.
      if (added && (own || !hasTimes(c)))
        times.set(code, [
          added.term,
          added.from ?? 0,
          at(c, added.from ?? 0),
          added.meetings.map((m) => [m.day, m.start, m.end]),
        ]);
      return [own && hasTimes(c) ? [code, -1, ""] : [code, i, at(c, i)]];
    }),
  ]);
  return {
    s: semester,
    p,
    m: [...used].flatMap((code) =>
      state.maps[code]?.[0] ? [[code, state.maps[code][0]]] : [],
    ),
    k: state.locked.filter((code) => used.has(code)),
    t: [...times],
    w: want,
    d: passed,
  };
}

const isText = (x, form) => typeof x === "string" && form.test(x);
const isInt = (x, from, to) => Number.isInteger(x) && x >= from && x <= to;
const zjuCode = /^[A-Z0-9]{4,14}$/,
  nusCode = /^[A-Z]{2,6}\d{4}[A-Z]{0,3}$/,
  mark = /^[a-z0-9]{0,7}$/;
function need(ok) {
  if (!ok) throw broken();
}
function list(x, limit, each) {
  need(Array.isArray(x) && x.length <= limit);
  return x.map((item) => {
    need(typeof item === "string" || Array.isArray(item));
    return each(item);
  });
}
// Rebuilds the content field by field. Anything extra is dropped.
export function checkShare(x) {
  need(
    x && typeof x === "object" && isText(x.s, /^[\d-]{11}$/) && semester(x.s),
  );
  const codes = (value, form) =>
    list(value ?? [], most.codes, (code) => {
      need(isText(code, form));
      return code;
    });
  return {
    s: x.s,
    p: list(x.p, most.plans, ([name, picks]) => {
      need(typeof name === "string");
      return [
        // No line breaks or hidden characters that reorder text.
        name.replace(/\p{C}/gu, "").trim().slice(0, 30),
        list(picks, most.courses, ([code, i, was]) => {
          need(isText(code, zjuCode) && isInt(i, -1, 999) && isText(was, mark));
          return [code, i, was];
        }),
      ];
    }),
    m: list(x.m ?? [], most.codes, ([code, nus]) => {
      need(isText(code, zjuCode) && isText(nus, nusCode));
      return [code, nus];
    }),
    k: codes(x.k, zjuCode),
    t: list(x.t ?? [], most.codes, ([code, time]) => {
      need(isText(code, zjuCode) && Array.isArray(time));
      const [term, from, was, meetings] = time;
      need(
        isText(term, /^[春夏秋冬]{1,2}$/) &&
          isInt(from, 0, 999) &&
          isText(was, mark),
      );
      return [
        code,
        [
          term,
          from,
          was,
          list(meetings, most.meetings, ([day, start, end]) => {
            need(isInt(day, 0, 6) && isInt(start, 1, starts.length));
            need(isInt(end, start, starts.length));
            return [day, start, end];
          }),
        ],
      ];
    }),
    w: codes(x.w, nusCode),
    d: codes(x.d, nusCode),
  };
}

const toUrl = (bytes) => {
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
};
const fromUrl = (text) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (x) =>
    x.charCodeAt(0),
  );
// Stops as soon as there is too much, so a tiny link cannot unpack into gigabytes.
async function through(bytes, stream, limit) {
  const parts = [];
  let size = 0;
  for (
    let reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(),
      step;
    !(step = await reader.read()).done;
  ) {
    size += step.value.length;
    if (size > limit) {
      reader.cancel().catch(() => {});
      throw broken();
    }
    parts.push(step.value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
// "1z" is version 1, compressed. "1j" is the same without compression, for a browser
// that has none.
export async function pack(content) {
  const bytes = new TextEncoder().encode(JSON.stringify(content));
  if (typeof CompressionStream === "undefined")
    return version + "j." + toUrl(bytes);
  return (
    version +
    "z." +
    toUrl(await through(bytes, new CompressionStream("deflate-raw"), Infinity))
  );
}
// Finds a share in an address, a pasted message or a file.
export const findShare = (text) =>
  String(text).match(/#s=([\w.-]*)/)?.[1] ?? null;
export async function unpack(text) {
  const [, number, kind, body] =
    /^(\d{1,4})([a-z])\.([\w-]+)$/.exec(text) || [];
  if (!body || text.length > biggest.text) throw broken();
  if (+number > version)
    throw new BadShare(
      "This link comes from a newer version of the app. Reload the page, or update your copy.",
    );
  if (!+number || !"zj".includes(kind)) throw broken();
  if (kind === "z" && typeof DecompressionStream === "undefined")
    throw new BadShare(
      "This browser is too old to open the link. Update it or try another one.",
    );
  let content;
  try {
    let bytes = fromUrl(body);
    if (kind === "z")
      bytes = await through(
        bytes,
        new DecompressionStream("deflate-raw"),
        biggest.json,
      );
    content = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    );
  } catch {
    throw broken();
  }
  return checkShare(content);
}

// The public page. The app on a student's own computer has an address nobody else can
// open, so its links go to the GitHub page of the repository in web/config.json.
export function shareSite({ hostname, origin, pathname }, repo) {
  const own = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(hostname);
  const [owner, name] = (repo || "").split("/");
  return own && name
    ? `https://${owner.toLowerCase()}.github.io/${name}/`
    : origin + pathname;
}

const sameTime = (added, [term, , , meetings]) =>
  added.term === term &&
  JSON.stringify(added.meetings.map((m) => [m.day, m.start, m.end])) ===
    JSON.stringify(meetings);
// Finds a shared class in this app's list: at the same place, or wherever it moved to.
function findClass(c, i, was) {
  if (!c.sections.length) return i === 0 && !was ? 0 : -1;
  if (c.sections[i] && classMark(c.sections[i]) === was) return i;
  return c.sections.findIndex((s) => classMark(s) === was);
}
// What a share means in this app. Each pick is either { course, section, index, ... } or
// { title, why } when it has to be left out. Nothing is ever swapped for another class.
export function resolveShare(
  x,
  { state, byCode, nusCodes, want = [], passed = [] },
) {
  const maps = new Map(x.m),
    times = new Map(x.t),
    stars = new Set(x.k);
  const has = (code) => state.plans.some((p) => Object.hasOwn(p, code));
  const place = ([code, i, was]) => {
    const c = byCode.get(code);
    if (!c) return { title: code, why: "Not in this course list" };
    const out = (why) => ({ title: c.title, zh: c.zh, why });
    const time = times.get(code),
      mine = state.times[code],
      listed = hasTimes(c);
    let index = i,
      own = null;
    if (i === -1) {
      // Their own time was one more class. ZJU must still list times for that.
      if (!time || !listed) return out("ZJU has changed this course");
      const from = findClass(c, time[1], time[2]);
      if (from < 0) return out("ZJU has changed this class");
      own = { term: time[0], from, meetings: time[3] };
      index = c.sections.length;
    } else {
      index = findClass(c, i, was);
      if (index < 0) return out("ZJU has changed this class");
      // Since then ZJU may have listed the time that a student had to type in.
      if (time && !listed)
        own = { term: time[0], from: index, meetings: time[3] };
    }
    if (own && mine && !sameTime(mine, time))
      return out("You added a different time for it");
    // Without a listed time, theirs would also fill in this course in my schedules.
    if (own && !mine && !listed && has(code))
      return out("They added a time that your schedule doesn't have");
    if (own)
      own = {
        term: own.term,
        room: "Manual",
        from: own.from,
        meetings: own.meetings.map(([day, start, end]) => ({
          day,
          start,
          end,
        })),
      };
    const base = c.sections[own && listed ? own.from : index];
    const section = own
      ? { ...base, term: own.term, meetings: own.meetings, own: true }
      : base || { term: semester(x.s).semester, meetings: [] };
    const nus = maps.get(code),
      kept = state.maps[code]?.[0];
    return {
      course: c,
      title: c.title,
      zh: c.zh,
      index,
      section,
      time: own && !mine ? own : null,
      star: stars.has(code),
      mapping: nusCodes.has(nus) ? nus : "",
      // My own mapping stays, whatever theirs is.
      kept: kept && kept !== nus ? kept : "",
      mine: state.plans.some((p) => p[code] === index)
        ? "same"
        : has(code)
          ? "other"
          : "",
    };
  };
  const fresh = (codes, have) =>
    [...new Set(codes)].filter(
      (code) => nusCodes.has(code) && !have.includes(code),
    );
  return {
    plans: x.p.map(([name, list]) => {
      const seen = new Set();
      const picks = list
        .filter(([code]) => !seen.has(code) && seen.add(code))
        .map(place);
      return {
        name: name || "Shared schedule",
        picks: picks.filter((p) => p.course),
        out: picks.filter((p) => !p.course),
      };
    }),
    want: fresh(x.w, want),
    passed: fresh(x.d, passed),
  };
}
// Terms of a week to draw first: the half where the first class meets.
export const firstTerm = (picks, letters) =>
  [...letters].find((t) =>
    picks.some((p) =>
      p.section.meetings.some((m) => termOf(m, p.section).includes(t)),
    ),
  ) || letters[0];

// Adds the ticked parts and changes nothing that is already there. `state` is edited.
export function addShare(state, plans) {
  const added = [];
  for (const { name, picks } of plans) {
    // "Schedule 1" says nothing in someone else's app.
    const base = /^(Schedule|Plan) \d+$/.test(name) ? "Shared schedule" : name;
    let free = base;
    for (let n = 2; state.names.includes(free); n++) free = `${base} ${n}`;
    const isNew = new Map(
      picks.map((p) => [
        p,
        !state.plans.some((plan) => Object.hasOwn(plan, p.course.code)),
      ]),
    );
    for (const p of picks) {
      const { code } = p.course;
      if (p.time) state.times[code] ??= p.time;
      if (p.mapping && !state.maps[code]?.length)
        state.maps[code] = [p.mapping];
      // A star shapes every schedule we suggest, so a course I had keeps my choice.
      if (p.star && isNew.get(p) && !state.locked.includes(code))
        state.locked.push(code);
    }
    state.plans.push(
      Object.fromEntries(picks.map((p) => [p.course.code, p.index])),
    );
    state.names.push(free);
    added.push(free);
  }
  return added;
}
