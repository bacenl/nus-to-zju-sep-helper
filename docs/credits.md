# Mapping choices and credits

## What the labels mean

**My targets** comes from the NUS codes entered in the profile. A must-have star means the student wants to protect this target when switching schedules. Optional means it can give way to another course. The finder can show similar titles for these targets. **Find suggestions** also searches the catalogue by shared title words. Both are leads for comparison. A recommendation is never written into the profile or chosen as a pairing.

**Your choice** appears after a student explicitly pairs a ZJU class with a NUS course. This is a draft. Only the faculty can approve the mapping. A saved course, a timetable entry, and a mapping are three separate choices. A must-map target counts as paired only when a chosen ZJU class is in the selected schedule. Multiple alternatives for a single NUS course are alternatives, so keep them in separate schedules.

## How credits become units

NUS converts partner credits with its own Excel calculator, linked from the [Registrar's student exchange page](https://www.nus.edu.sg/registrar/academic-information-policies/undergraduate-students/special-programmes/student-exchange-programmes). The version updated on 12 December 2025 gives Zhejiang University **13 ZJU credits for 20 NUS units**. Each course is converted and rounded up on its own, then the rounded numbers are added.

| ZJU credits | NUS units |
|---:|---:|
| 1.5 | 3 |
| 2 | 4 |
| 2.5 | 4 |
| 3 | 5 |
| 4 | 7 |
| 4.5 | 7 |

**Recheck the rate every year**, before students start planning. The rate is one constant in `web/credits.mjs`, and `toUnits()` there is the only place that converts, so anything that shows units should use it.

The [NUS credit transfer policy](https://www.science.nus.edu.sg/wp-content/uploads/2026/11/Credit-Transfer-Policy-for-students_20261111.pdf#page=8) explains the rounding and the 24-unit semester limit on slides 8–10. The 24 units are a ceiling, not a required workload. Slides 11–13 cover differences between converted units and the units of the NUS course, which may need faculty adjustments. Standalone summer and winter programmes have different limits.

The line above the selected courses adds up every course in the open schedule, whether or not a mapping is chosen, such as **4 courses · 12 ZJU credits = 19 NUS units**. It adds the ZJU credits first and rounds only the total up. NUS rounds each course up on its own, so NUS's total can be a little higher. Passing the courses and getting approval remain necessary.
