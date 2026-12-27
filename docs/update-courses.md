# Updating the course data

`scripts/collect.mjs` collects every undergraduate course the ZJU portal lists for the term that is open for course selection: classes, times, rooms, exams, places, summaries and syllabuses. It asks the server directly, so there is no clicking through pages and no AI cost.

Run it once when a new term opens. Run it again with `--fresh` when classes or times have changed.

## What you need

- A ZJU account that can open 自主选课 while course selection is open.
- Windows, Mac or Linux with Node 22 and Chrome, and the project installed as described in [CONTRIBUTING.md](../CONTRIBUTING.md#set-up-the-tools).
- About an hour and a half with the computer awake. The first full run covered 2,363 courses.

## Run it

1. Try a small sample. A Chrome window opens. Sign in to ZJU there. The script notices and carries on.

   ```
   node scripts/collect.mjs --limit 20
   ```

2. Open `course-data/catalogue.json` and compare two or three courses with the portal: teacher, time, room, exam and English summary.
3. Collect everything. Courses from the sample are kept.

   ```
   node scripts/collect.mjs
   ```

4. Load the result into the planner, then reload the page.

   ```
   node scripts/to-app.mjs
   ```

   This writes `local.json` in that semester's folder, such as `web/semesters/2026-2027-2/`. It stays on your computer. The file it replaces is kept as `course-data/2026-2027-2.previous.json`. See [Adding or updating a semester](semesters.md). It also lists class times the planner cannot place. Those classes keep their original text.

During a collection, leave the window open and do not sign in to ZJU anywhere else. ZJU appears to allow one session per account. If you get signed out, run the same command again. It resumes where it stopped.

To collect the same term again from the start, use `node scripts/collect.mjs --fresh`. The earlier files are kept with `.previous` at the end of their names. A new term never needs this, because each term has its own files.

## What you get

Everything is in `course-data/`, which Git ignores.

| File                    | Contents                                                                                             |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| `catalogue.json`        | The result of the latest run, sorted by course code                                                  |
| `2026-2027-2.jsonl`     | Saved progress for one term, one course per line. The last digit is the semester: 2 is spring/summer |
| `2026-2027-2.list.json` | The course list for that term. `incomplete` should be empty                                          |
| `failed.json`           | Courses that were skipped, with the reason. Run again to retry them                                  |

`places` is places left and total at the time of collection. The portal calls this 余量/容量, and the first number can be negative. It goes out of date quickly during course selection.

Graduate courses and resits are not included. The list is what one account can see, so another student might see slightly different courses.

The first full run was on 27 December 2026 for 2026–27 spring/summer. It saved all 2,363 listed courses with 4,772 classes and skipped none. One course had no classes, and 20 had no summary on ZJU's page. The run was interrupted once by a computer crash and resumed from the saved courses.

Some syllabuses list a teacher's phone number, email or staff number, or the password of a shared account. `scripts/to-app.mjs` removes these from the planner's copy, but the files in `course-data/` still have them. Never share that folder. To publish a term for everyone, see [Adding or updating a semester](semesters.md#add-the-courses).

## Safety rules

Please keep these when you change the script.

- **Read only.** The script can only reach the pages in `PAGES`. Never add `xkBcZyZzxkGhb` (enrol), `tuikBcZzxkGhb` (drop) or `xkBcZypxZzxkGhb` (reorder).
- **Gentle.** One request per second. Do not lower `GAP` or run several copies at once.
- **Private.** Never save cookies, passwords, student numbers or which courses the account has selected. ZJU's class IDs are left out because they contain teachers' staff numbers.
- **Nothing raw in Git.** Do not commit `course-data/` or saved portal pages. Tests use made-up examples.

## When the portal changes

Run `node --test tests/collect.test.mjs` first. If it passes, the portal has probably changed. The portal's own script shows which requests its pages make and can be read without signing in:

`https://zdbk.zju.edu.cn/jwglxt/js/comp/jwglxt/xkgl/xsxk/zzxkghb.js`

| Message                         | Where to look                                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Could not read the term         | Course selection may be closed. Otherwise compare the page's hidden `xn` and `xq` fields with `readTerm` |
| The portal listed no courses    | `cxZzxkGhbKcList` and `cxZzxkGhbDdkcList` in the portal script, then `listCourses`                       |
| Unexpected details page         | `parseDetails`. The details arrive as escaped HTML inside a field named `xkjjHtml`                       |
| Prefixes that may be incomplete | More than 50 courses could not be split by code. See `sweep`                                             |
| ZJU signed this session out     | Sign in again by rerunning the command                                                                   |

How the list gets past the search limit: the portal's search never returns more than 50 courses, but its category tabs have no limit. The script reads the tabs, then searches by code prefix and splits every group that reaches 50. One extra "none of these" search per group catches codes it did not know about. In the first run the tabs missed 29 courses and the searches found them.

After a fix, add a small made-up example of the new format to `tests/collect.test.mjs`, try `--limit 20`, and update this page.
