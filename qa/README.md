# The student

A simulated NUS student uses the app and complains. The complaints become issues. Fixes go into a copy of the app and the student tries again.

A coding agent runs it, one step at a time, with the student and the triager as subagents:

1. `node qa/session.mjs start . jun qa/runs/<run>/r1-jun <desk folder>` in the background. It copies the app, serves the copy and stops when the student leaves. Use a desk folder outside the repo. Set `CROSSING_CATALOGUE` to a converted catalogue to use real courses. Several students can run at once.
2. Start an Explore subagent and tell it to read `you.md` in the desk folder and follow it. In our check that agent type did not receive AGENTS.md or project memory.
3. When it has left, run `node qa/audit.mjs <subagent transcript>` to see that it stayed at the screen.
4. Give a second subagent the text from `node qa/session.mjs triage <out>`, save its JSON and run `node qa/session.mjs file <out> <json>`.
5. Check each issue by hand in the app. Students miss silent failures and misread things.
6. Fix the worst ones, one commit each, mark them with `node qa/issues.mjs set QA-001 status retest`, and start again.

## What the student has

- **No context.** They get a link and who they are, in [student.md](student.md) and [personas](personas), never a description of the app. They are told to use only the screen command and are not locked to it, so run the audit.
- **Slow eyes.** A glance is a blurred screenshot. Reading small text is a separate action that costs time by word count.
- **Slow hands.** About two characters a second, with slips. Time is simulated, so a 40 minute evening does not take 40 minutes.
- **Bad memory.** They half remember a few modules. Digging out the transcript costs 8 minutes. It is a PDF they can then drop into the app.
- **Silly moments.** Each session plants three mistakes from [slips.json](slips.json), such as deleting the wrong plan or pasting a chat message, chosen from the run's name so a run can be repeated. Clicks sometimes double or land off target. The list is saved as `slips.json` in the run folder, so triage can tell an app problem from a student who was simply wrong. The app passes if it prevents the mistake, explains it or makes it easy to undo.
- **Limited patience.** They leave when a real person would.

They can only reach the local copy. Links to other sites fail, and the AI chat cannot sign in, so the student sees it fail too.

## Who they are

| Student | Faculty | Year | Chinese | Campus | Screen |
| --- | --- | --- | --- | --- | --- |
| jun | Computing | 2 | A little | Not told | Laptop |
| hui | Economics | 2 | Simple | Not told | Laptop |
| marcus | Engineering | 3 | Comfortable | Yuquan | Laptop |
| priya | Business | 2 | None | Not told | Laptop |
| weiling | Life Sciences | 3 | Speaks, reads slowly | Zijingang | Laptop |
| daniel | Media | 2 | Basic | Not told | Phone |
| aisyah | Architecture | 2 | None | Not told | Phone |
| rohan | Data Science and Economics | 3 | Basic | Zijingang | Laptop |
| jiawen | Chinese Language | 2 | Fluent | Not told | Laptop |
| nadia | Psychology | 3 | Little | Not told | Laptop |
| kai | Electrical Engineering | 3 | Speaks it | Yuquan | Laptop |
| grace | Law | 3 | Basic | Not told | Laptop |
| sufi | Nursing | 2 | None | Zijingang | Laptop |
| theo | Physics | 2 | Little | Not told | Phone |
| leah | Music | 2 | Simple | Not told | Laptop |
| farid | Information Systems, keyboard only | 2 | None | Not told | Laptop, zoomed in |
| wen | Accountancy, second visit | 3 | Basic | Zijingang | Laptop |

Most open the app for the first time. A persona with `saved` and `opening` comes back to a plan made earlier.

All are invented. Each file also holds their habits, goal, patience and the modules on their transcript.

## What comes out

Each session folder in qa/runs has screenshots, `trace.jsonl` with every action and thought, `exit.json` with parting words, any exported PDF, and `metrics.json`. Metrics come from the app's saved state, not from what the student claims: how many completed modules got in and how many are correct, courses, plans, mappings, PDFs, and when each first happened.

[commits.md](commits.md) lists every commit by feature and how to merge or undo it. [revamp.md](revamp.md) ranks what is left for a bigger redesign.

[triage.md](triage.md) turns a trace into at most eight issues, each citing steps, and drops complaints caused by the persona or the simulation.

## Issues

One Markdown file each in [issues](issues/README.md). `node qa/issues.mjs` lists them and `node qa/issues.mjs set QA-001 status wontfix` changes one. Status is open, retest (changed, waiting for a session), fixed or wontfix. An issue seen again after a change reopens. Nothing is marked fixed automatically, because a student not mentioning a problem does not prove that it is gone. 

## Limits

This is a rehearsal, not evidence about real students. Models read faster and give up less than people, even with these brakes. Trust where they got stuck more than their ratings, and try each big change on a real person.

Sources: the persona-then-filter approach is adapted from [adversarial-ux-test](https://github.com/NousResearch/hermes-agent/tree/main/optional-skills/dogfood/adversarial-ux-test) (MIT). What the student needs at the end follows [NUS Computing's mapping rules](https://www.comp.nus.edu.sg/programmes/ug/beyond/global/course-mappings). The limits follow [UXAgent](https://arxiv.org/abs/2504.09407).
