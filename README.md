# NUS to ZJU SEP Helper

Plan a student exchange from NUS to Zhejiang University. Find ZJU classes, compare backup timetables and prepare your NUS mapping requests. It runs on your own computer, and it never enrols you or submits a mapping.

**[Using the app](docs/using-the-app.md)** · [Add a semester](docs/semesters.md) · [Contribute](CONTRIBUTING.md)

## What it does

- **Finds courses.** Search ZJU's courses in English or Chinese, and filter to those that fit your timetable.
- **Builds timetables.** Lock the courses you must have, and get up to four weeks without clashes. Keep several schedules and a backup for each course.
- **Suggests NUS matches.** See which ZJU courses look like your NUS modules, and check the prerequisites.
- **Prepares the paperwork.** Copy each box of EduRec's mapping form, and export a course's syllabus as Word or PDF.
- **Answers questions.** Look up visas, arrival and campus buses, each with its official source.

It comes with 2,363 undergraduate ZJU courses for spring and summer 2027, collected on 26 and 27 December 2026. Places, times and rooms change, so check them in [ZJU](https://zdbk.zju.edu.cn/). To refresh them, [collect them again](docs/update-courses.md) with your own ZJU login. That takes about 80 minutes.

## Start on Windows

You need [Node 22](https://nodejs.org/). Chrome is needed only to collect courses and to run the browser tests. In PowerShell, in this folder, run these once:

```powershell
New-Item -ItemType Directory -Force scratch
$env:TEMP = $env:TMP = "$PWD\scratch"
npm.cmd ci --cache ./scratch/npm
node scripts/nus.mjs 2026-2027
```

Then start the app, and open <http://127.0.0.1:4180/>. Stop it with Ctrl+C.

```powershell
node server.mjs
```

The last setup command downloads the NUS module list. Without it the ZJU timetable still works.

## Use your own ChatGPT plan

If you have ChatGPT Plus or Pro, you can use your own plan for Ask AI.

1. Press the green **Code** button at the top of this page, then **Download ZIP**. Right-click the file, choose **Extract All** and open the new folder.
2. Follow [Start on Windows](#start-on-windows) above. To open PowerShell in the folder, click the address bar at the top of its window, type `powershell` and press Enter.
3. Open **Ask AI** at the bottom right and choose what to share.
4. Open the small menu under the question box, press **Use my ChatGPT plan instead** and sign in.

Your questions then go from your computer to OpenAI, and none go to DeepSeek. The sign-in stays on your computer.

## Privacy

The **Privacy** button at the bottom of the app says this in short. [Hosting and privacy](docs/privacy.md) says who receives what, and why the app is hosted where it is.

- There is no account, tracking or advertising. Your answers to the first questions, modules, schedules, notes and last Ask AI chat are saved only in your browser.
- The browser blocks the page from fetching or sending data to any site except the one it came from, NUSMods and our Ask AI relay. Opening an NUS module whose prerequisites the app can't read tells NUSMods which public module code you asked about.
- Information leaves your computer in two other cases, both started by you. **Ask AI** asks first, then sends your questions to DeepSeek through our relay, or to OpenAI if you use your own ChatGPT plan, or to the service whose key you set up. DeepSeek may keep the questions and use them to improve its AI. The relay runs on Cloudflare and doesn't save them. Ask AI adds your year, faculty, degree, campus, modules and schedules only if you share them. **Send feedback** opens a public GitHub issue with your text in it, and nothing is posted until you press Create there. Anyone can read it.
- **Share** puts the schedules you tick into the link itself, with their names, classes and mappings. Anyone you give the link to can see them. The site never receives them.
- The local app listens only on your own computer and refuses requests from other websites. It never asks for your ZJU password. You type that into ZJU's own page when collecting courses.
- Collected ZJU data, sign-ins and feedback are ignored by git. `node scripts/check-private.mjs` checks everything git would publish.

### Web page or download

The planner also works as a plain web page. Course collection and using your own ChatGPT plan need the download. If you'd rather not trust a web page, read the code and run it yourself with the steps above. GitHub can see visits to a page it hosts, as with any website. Pages under the same `name.github.io` address share browser storage, so the owner should not publish untrusted pages there.

Maintainers publish with the **Publish page** action, which runs only when started by hand. First choose GitHub Actions under Settings, Pages. `scripts/page.mjs` collects only the app's files, keeps the settings in `web/config.json` except the repository's name, and stops if a setting is missing or a private or debug file got in. To try it here, run `node scripts/nus.mjs 2026-2027`, then `node scripts/page.mjs`.

## What is in this repository

| Folder              | What it holds                                                                    |
| ------------------- | -------------------------------------------------------------------------------- |
| `server.mjs`        | Starts the app                                                                   |
| [web/](web)         | The planner, and its courses and school dates in [web/semesters/](web/semesters) |
| [server/](server)   | Feedback and the optional AI chat                                                |
| [scripts/](scripts) | Commands for collecting courses and adding a semester                            |
| [tests/](tests)     | Tests. Run them with `npm.cmd test`                                              |
| [qa/](qa)           | Simulated students who try the app, and what they found                          |
| [docs/](docs)       | Guides                                                                           |

## Keep it going

Each new group of exchange students keeps this up to date. You can help without knowing the code, and one corrected translation is useful.

- [Contributing](CONTRIBUTING.md): ways to help, updating for a new semester, and handing over
- [Collecting courses](docs/update-courses.md) and [adding a semester](docs/semesters.md)
- [Rules and design](docs/design.md), [look and feel](docs/ui-guide.md) and [credit rules](docs/credits.md)
- [Developer notes](AGENTS.md): the layout in detail and how to test a change

## Licence

The code and guides are under the [MIT licence](LICENSE), so you can use, change and share them if you keep its notice. The icons have [their own licences](web/licences.txt).

The licence doesn't cover other people's data. Course names, times and outlines belong to ZJU and its teachers, and module information belongs to NUS. This is a student project, not an official NUS or ZJU one.
