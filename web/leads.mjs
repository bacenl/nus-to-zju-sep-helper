// ZJU courses worth comparing with one NUS module, best first. A title in the
// other direction, such as Computer Control for Feedback Control Systems, is a
// lead to check and never a match.
import { related, topic } from "./requirements.mjs";

// near(c) says whether a course is in the student's own field.
export function leadsFor(module, courses, near = () => false, limit = 8) {
  const seen = new Map();
  for (const c of courses)
    for (const w of topic(c.title)) seen.set(w, (seen.get(w) || 0) + 1);
  // A rare word such as "hydraulics" says more than "system".
  const weight = (words) =>
    words.reduce(
      (n, w) => n + Math.log(2 + courses.length / (seen.get(w) || 1)),
      0,
    );
  const wanted = [...topic(module.title)];
  return courses
    .map((c) => {
      const words = topic(c.title);
      const both = weight(wanted.filter((w) => words.has(w)));
      return {
        c,
        score:
          both / (weight([...new Set([...wanted, ...words])]) || 1) +
          (related(c, module) ? 0.5 : 0) +
          (both && near(c) ? 0.2 : 0),
      };
    })
    .filter((x) => x.score >= 0.45)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.c);
}
