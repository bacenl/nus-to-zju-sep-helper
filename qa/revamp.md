# Ranked list for the UI and UX revamp

These are the things simulated students kept tripping over that a small fix would not solve. The order puts the ones that cost the most time, or hit the most students, first. It is a judgement from 32 rounds, not a count from real students. Work against the look guide in `docs/ui-guide.md`.

**All 14 were worked on in the redesign of 27 December 2026** (branch `feat/revamp`). No simulated student has used that version yet, so treat each one as waiting for a retest. The first-time questions also ask for the exchange semester now.

1. **Make the long course list easier to move through on a phone.** Keep the search box within reach while scrolling, return to the same place after visiting the plan, and let a second tap on **Find courses** go to the top. See [QA-134](issues/QA-134.md), the only open issue of this kind.
2. **Shrink the filters.** On a phone they fill half the screen before the first course. Put them behind one button with a count, show the chosen ones as chips, and add **Clear all**. **Fits my timetable** needs a clear on and off look.
3. **Recommend a few matches instead of listing many.** Students scroll through long lists of possible NUS modules with no hint about where to start.
4. **Shorten the course and plan cards.** They are tall on small phones, the Chinese title comes first, and plan cards move as others are removed.
5. **Make "only a plan" unmissable.** Almost every student first thinks that adding a course enrols them. The line under the title is small and grey, and the message after adding passes quickly.
6. **Tell "passed" and "want to map" apart when adding modules.** Students often put a module in the wrong list, because **Completed** opens first. Undo works.
7. **Give a plain answer on units.** ZJU credits sit beside a range of NUS units, and students can't tell whether they have enough.
8. **Shorten the first-time questions.** There are eight steps, and the degree step shows a wall of choices. If `feat/semesters` is merged, they also need a step for the semester.
9. **Calm the plan toolbar.** Copy, Share, Rename, Delete, New plan and Build plans compete. Some students deleted the wrong plan.
10. **Move the floating buttons off the text.** **Send feedback** and **Ask AI** cover course rows on a laptop.
11. **Bring evening classes into view.** They sit far down the timetable.
12. **Break up the guide's long answers** and the prerequisites text.
13. **Merge "Save ticks" and "Choose"** in the prerequisite window into one step.
14. **Replace the plain dropdown for departments** with one that can be searched.
