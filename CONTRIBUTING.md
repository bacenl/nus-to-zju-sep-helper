# Keeping the app going

NUS to ZJU SEP Helper is meant to be passed from one group of ZJU exchange students to the next. You don't need to know the whole project to help. Fixing one wrong translation is useful.

## Ways to help

- **Something is wrong or confusing.** Press **Send feedback** in the app or open an issue. Issues are public, so leave out names, student numbers and grades.
- **A school date is missing or changed.** Edit that semester's `calendar.json`. See [docs/semesters.md](docs/semesters.md).
- **A translation is wrong.** Edit the English `title` in `web/pilot.json`, or ZJU's department and course type names in `web/zju.mjs`.
- **You want to change the app.** Read [AGENTS.md](AGENTS.md) for the layout and tests, and [docs/design.md](docs/design.md) for the rules the planner must keep. They're written for people and coding agents alike.

## Update for a new semester

One student with a ZJU login can do this for everyone. Each semester is its own folder, so nothing here needs code. [docs/semesters.md](docs/semesters.md) explains the files.

1. Collect the new ZJU courses by following [docs/update-courses.md](docs/update-courses.md). Collecting only reads. It never enrols you in or drops a course.
2. Download the matching NUS modules, for example `node scripts/nus.mjs 2027-2028`.
3. Refresh the saved prerequisite graphs for popular modules, for example `node scripts/trees.mjs CS2105 CS4243`. The new year replaces the old graphs.
4. Add the school dates to the new folder's `calendar.json` and run `node scripts/semesters.mjs` to check them.
5. Check that the NUS links and rules still hold: the 24-unit limit in `web/credits.mjs`, the policy link in `web/app.mjs`, [docs/credits.md](docs/credits.md) and the mapping policy in [docs/design.md](docs/design.md).
6. Compare a few courses with ZJU's own site before sharing. Check the time, room, exam and English summary.
7. Update the bus times and ZJU guide by following [docs/guide.md](docs/guide.md).
8. Update the year in the commands in the README and in this file.

Students choose their semester at the top of the app. Schedules are saved separately for each semester, so new data does not overwrite old schedules.

Collected data stays on your computer unless the maintainer decides to publish it. Never share the `course-data` folder itself, because it can hold your ZJU sign-in.

## Set up the tools

Running the app needs only [Node 22](https://nodejs.org/). Collecting courses, changing the code and the browser tests also need Chrome and two packages. In PowerShell, in this folder, run these once:

```powershell
New-Item -ItemType Directory -Force scratch
$env:TEMP = $env:TMP = "$PWD\scratch"
npm.cmd ci --cache ./scratch/npm
node scripts/nus.mjs 2026-2027
```

The last one downloads the NUS module list.

## Publish the web page

**Every push to `main` publishes the web page**, usually within a few minutes. Push only what you have tested. If a check fails, the page stays as it was. In a new copy of this repository, first choose GitHub Actions under Settings, Pages.

The **Publish page** action does this. To publish again without a push, open it under Actions and press **Run workflow**.

`scripts/page.mjs` collects only the app's files, keeps the settings in `web/config.json` except the repository's name, and stops if a setting is missing or a private or debug file got in. To try it on your computer, run `node scripts/nus.mjs 2026-2027`, then `node scripts/page.mjs`.

Pages under the same `name.github.io` address share browser storage, so don't publish untrusted pages there.

## Commits and branches

Small, separate commits let the maintainer keep one feature and undo another.

1. Start a branch from `main` for each piece of work, for example `git switch -c fix-exam-clash main`. If several people or agents share a computer, give each branch its own folder with `git worktree add`.
2. Put one feature or fix in each commit, together with its tests and docs. Keep unrelated tidying separate.
3. Start the message with what changes for the student, such as "Show exam clashes in the timetable". Add the reason below if it isn't obvious.
4. Run the checks below before every commit. Every commit should work on its own.
5. Add files by name and read `git diff --staged` before committing.
6. To undo something on `main`, use `git revert`. To take one commit from another branch, use `git cherry-pick`. Don't rewrite history that others already have.

## Checks before every commit

```powershell
node scripts/check-private.mjs
```

```powershell
node --test "tests/*.test.mjs"
```

1. The first command looks for personal details, sign-ins and private files in everything git would publish. It can miss things, so also read your own changes.
2. Run the browser checks in [AGENTS.md](AGENTS.md) that match what you changed.
3. Keep each pull request to one change too. Say what a student will notice and how you tested it.
4. Use GitHub's no-reply address for commits if you want your email kept private. It's under Settings, Emails on GitHub.

## Handing over

When you finish your exchange, give a student from the next group maintainer access and tell them which semester the data covers. Update the handover section in [AGENTS.md](AGENTS.md) with anything unfinished.
