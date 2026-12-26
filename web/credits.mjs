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
