export const limit = 24;
// The ratio is a student scenario only. Explicit per-course inputs take precedence.
export function estimate(credits, ratio) {
  if (
    !ratio ||
    ![credits, ratio.zju, ratio.nus].every((x) => Number.isFinite(x) && x > 0)
  )
    return null;
  return Math.ceil((credits * ratio.nus) / ratio.zju - 1e-10);
}
// NUS publishes no rate for ZJU here, so show the spread between the two
// comparisons in docs/credits.md, never one number that looks official.
const guesses = [
  { zju: 15, nus: 20 },
  { zju: 1.6, nus: 2.5 },
];
export const roughly = (credits) => guesses.map((g) => estimate(credits, g));
export function range([low, high]) {
  return low === high ? "" + low : `${low}–${high}`;
}
// Units for the whole plan, using rough values where none was entered.
export function roughTotal(p) {
  return p.rows
    .filter((r) => r.target && !r.duplicate)
    .map((r) => (r.value == null ? roughly(r.c.credit) : [r.value, r.value]))
    .reduce(([a, b], [low, high]) => [a + low, b + high], [0, 0]);
}
export function projection(courses, maps, units = {}, ratio = null) {
  const seen = new Set(),
    duplicates = new Set();
  for (const c of courses) {
    const target = maps[c.code]?.[0];
    if (!target) continue;
    if (seen.has(target)) duplicates.add(target);
    seen.add(target);
  }
  const rows = courses.map((c) => {
    const target = maps[c.code]?.[0];
    const entered = units[c.code];
    const manual = Number.isInteger(entered) && entered > 0;
    return {
      c,
      target,
      manual,
      value: manual ? entered : estimate(c.credit, ratio),
      duplicate: duplicates.has(target),
    };
  });
  const counted = rows.filter(
    (r) => r.target && !r.duplicate && r.value != null,
  );
  const total = counted.reduce((sum, r) => sum + r.value, 0);
  return {
    rows,
    total,
    over: Math.max(0, total - limit),
    remaining: Math.max(0, limit - total),
    missing: rows.filter((r) => r.target && !r.duplicate && r.value == null)
      .length,
    duplicates: [...duplicates],
    estimated: counted.some((r) => !r.manual),
  };
}
