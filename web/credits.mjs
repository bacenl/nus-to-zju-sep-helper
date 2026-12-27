// 13 ZJU credits are 20 NUS units, from NUS's own SEP calculator. See docs/credits.md,
// and check it each year.
export const rate = { zju: 13, nus: 20 };
export const toUnits = (credits) =>
  credits > 0 ? Math.ceil((credits * rate.nus) / rate.zju - 1e-9) : 0;
// For a whole schedule the credits are added first, and only the total is rounded up.
export const unitsOf = (courses) =>
  toUnits(courses.reduce((sum, c) => sum + c.credit, 0));
