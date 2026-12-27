// 13 ZJU credits are 20 NUS units, from NUS's own SEP calculator. Each course is
// rounded up before anything is added. See docs/credits.md, and check it each year.
export const rate = { zju: 13, nus: 20 };
export const toUnits = (credits) =>
  credits > 0 ? Math.ceil((credits * rate.nus) / rate.zju - 1e-9) : 0;
// Units for every course in a schedule, whether or not a mapping is chosen.
export const unitsOf = (courses) =>
  courses.reduce((sum, c) => sum + toUnits(c.credit), 0);
