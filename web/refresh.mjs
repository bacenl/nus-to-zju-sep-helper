// Saved plans point at a class by its place in ZJU's list, and a newer course list
// can move or drop it. These notes find each class again and say what changed.
const note = (c, i) => {
  const s = c?.sections[i];
  return s && { teacher: s.teacher, term: s.term, raw: s.raw };
};
const same = (a, b) =>
  a.teacher === b.teacher && a.term === b.term && a.raw === b.raw;
const everyPick = (state) => [
  ...state.plans.flatMap((plan) => Object.entries(plan)),
  ...Object.values(state.backups).map((b) => [b.code, b.section]),
  ...Object.entries(state.times).map(([code, t]) => [code, t.from ?? 0]),
];
// What each chosen class looks like now, to save beside the plans.
export function describe(state, byCode) {
  const marks = {};
  for (const [code, i] of everyPick(state)) {
    const c = byCode.get(code);
    // A course that left the list keeps its old title until it is removed.
    if (!c) {
      if (state.marks?.[code]) marks[code] = state.marks[code];
      continue;
    }
    marks[code] ??= { title: c.title, size: c.sections.length, classes: {} };
    const x = note(c, i);
    if (x) marks[code].classes[i] = x;
  }
  return marks;
}
// Points every saved class at the same class in a newer list. Returns the changes
// a student should know about as [{ title, code, kind }], where kind is "gone",
// "time" or "class".
export function relink(state, byCode) {
  const news = new Map();
  const tell = (code, title, kind) =>
    news.set(code + kind, { code, title, kind });
  const move = (code, i) => {
    const mark = state.marks?.[code],
      c = byCode.get(code);
    if (!mark || !c) return i;
    // The student's own time sits after ZJU's classes.
    if (i >= mark.size) return i - mark.size + c.sections.length;
    const was = mark.classes[i];
    if (!was || !c.sections.length) return i;
    if (c.sections[i] && same(was, c.sections[i])) return i;
    const at = c.sections.findIndex((s) => same(was, s));
    if (at >= 0) return at;
    const theirs = c.sections.filter((s) => s.teacher === was.teacher);
    if (theirs.length) {
      const next = theirs.find((s) => s.term === was.term) || theirs[0];
      tell(code, c.title, theirs.length === 1 ? "time" : "class");
      return c.sections.indexOf(next);
    }
    tell(code, c.title, "class");
    return 0;
  };
  for (const plan of state.plans)
    for (const [code, i] of Object.entries(plan)) {
      if (byCode.has(code)) plan[code] = move(code, i);
      else {
        tell(code, state.marks?.[code]?.title || code, "gone");
        delete plan[code];
      }
    }
  for (const [code, spare] of Object.entries(state.backups)) {
    if (byCode.has(spare.code)) spare.section = move(spare.code, spare.section);
    else {
      tell(spare.code, state.marks?.[spare.code]?.title || spare.code, "gone");
      delete state.backups[code];
    }
  }
  for (const [code, t] of Object.entries(state.times))
    if (t.from != null) t.from = move(code, t.from);
  state.locked = state.locked.filter((code) => byCode.has(code));
  if (state.held) state.held = state.held.filter((code) => byCode.has(code));
  state.short = state.short.filter((code) => byCode.has(code));
  return [...news.values()];
}
