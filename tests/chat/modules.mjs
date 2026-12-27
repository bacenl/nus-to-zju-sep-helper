// NUS modules as the grader sees them, kept apart from the page's own code.
import {
  assess as status,
  normalize,
  readRule,
  related,
} from "../../web/requirements.mjs";
export { related };
export function versions({ year, courses }, { about }, trees) {
  for (const m of courses) {
    m.description ??= about[m.code];
    m.rule =
      normalize(trees.year === year ? trees.trees?.[m.code] : null) ||
      readRule(m.prerequisite, parseInt(year));
  }
  return courses.filter(
    (m) =>
      /^[A-Z]{2,6}[1-4]/.test(m.code) &&
      !/^T(CE|CN|CX|EE|IC|IE|MA|ME|SC|TG)\d/.test(m.code) &&
      !(/\dR$/.test(m.code) && Number(m.units) < 2) &&
      !/\b(internship|thesis|dissertation|independent study|honours project|urops?|exchange)\b/i.test(
        m.title,
      ),
  );
}
const short = {
  "Codes met": "ok",
  "No prerequisites listed": "ok",
  "Missing prerequisites": "missing",
  "Already completed": "completed",
};
export const assess = (m, done) => short[status(m, done)] || "check";
