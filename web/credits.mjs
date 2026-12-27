export const limit = 24;
// 13 ZJU credits are 20 NUS units, from NUS's own SEP calculator. Each course is
// rounded up before anything is added. See docs/credits.md, and check it each year.
export const rate = { zju: 13, nus: 20 };
export const toUnits = (credits) =>
  credits > 0 ? Math.ceil((credits * rate.nus) / rate.zju - 1e-9) : 0;
// Units for every course in the plan, whether or not a mapping is chosen.
export const allUnits = (p) => p.rows.reduce((sum, r) => sum + r.value, 0);
// Counts courses with a mapping. A number the student entered comes first.
export function projection(courses, maps, units = {}) {
  const seen = new Set(),
    duplicates = new Set();
  for (const c of courses) {
    const target = maps[c.code]?.[0];
    if (!target) continue;
    if (seen.has(target)) duplicates.add(target);
    seen.add(target);
  }
  const rows = courses.map((c) => {
    const target = maps[c.code]?.[0],
      entered = units[c.code];
    return {
      c,
      target,
      value: Number.isInteger(entered) && entered > 0 ? entered : toUnits(c.credit),
      duplicate: duplicates.has(target),
    };
  });
  const total = rows
    .filter((r) => r.target && !r.duplicate)
    .reduce((sum, r) => sum + r.value, 0);
  return {
    rows,
    total,
    over: Math.max(0, total - limit),
    duplicates: [...duplicates],
  };
}
