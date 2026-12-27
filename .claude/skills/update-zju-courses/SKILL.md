---
name: update-zju-courses
description: Collect or refresh ZJU course data (courses, classes, times, summaries, syllabuses) for the current term with scripts/collect.mjs. Use when a student asks to update, refresh or re-collect the ZJU courses, when a new term opens, or when the collector stops working after a portal change.
---

# Update ZJU courses

Read `docs/update-courses.md` first. It has the commands, output files, safety rules and what to check when the portal changes. Follow it rather than writing a new scraper or clicking through the portal.

1. Run `node --test tests/collect.test.mjs`.
2. Tell the student that a Chrome window will open, that they sign in there themselves, and that they should not sign in to ZJU elsewhere during the run. Never ask for or type their password.
3. Run `node scripts/collect.mjs --limit 20`. Check that `failed.json` is empty, that `incomplete` in the list file is empty, and that classes and both summaries are filled in for most courses.
4. If the sample is good and the student agrees to the full run, run `node scripts/collect.mjs` in the background. It takes about 80 minutes. If it stops, run it again to resume.
5. Run `node scripts/to-app.mjs` to load the result into the planner. It writes `local.json` in that semester's folder under `web/semesters`, which must stay out of Git. If the semester is new, add its official dates by following `docs/semesters.md`.
6. Report the number of courses saved and skipped, and compare the total with the previous term if there is one.

Rules that always apply:

- Only read. Never call the enrol, drop or reorder requests named in the guide, and never add them to `PAGES`.
- Keep the pace at one request per second.
- Never print, save or commit cookies, student numbers or anything from `course-data/`.
