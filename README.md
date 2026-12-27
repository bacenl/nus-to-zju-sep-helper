# Crossing | NUS → Zhejiang University

Find ZJU classes, compare backup timetables and prepare NUS mapping requests. This is a local planning tool for exchange students. It never enrols you or submits a mapping.

**Start here** · [Student workflow](#plan-your-exchange) · [Add a semester](docs/semesters.md) · [Collect courses](docs/update-courses.md) · [Rules and design](docs/design.md) · [Look and feel](docs/ui-guide.md) · [Update or improve it](CONTRIBUTING.md) · [Developer handover](AGENTS.md)

## Start on Windows

Use Node 22. Chrome is needed for collection and browser tests. In PowerShell at the project root, run these commands once for a fresh clone. Keep the project and its scratch directory on D: when available.

```powershell
New-Item -ItemType Directory -Force scratch
$env:TEMP = $env:TMP = "$PWD\scratch"
npm.cmd ci --cache ./scratch/npm
node nus.mjs 2026-2027
```

Run `node server.mjs` and open [Crossing](http://127.0.0.1:4180/). Stop with Ctrl+C. A ZJU account is needed only to refresh ZJU data. With no NUS download the ZJU timetable still works.

## Plan your exchange

First choose your **Exchange semester** at the top. **School calendar**, above the timetable, shows its ZJU and NUS dates with links to the official pages. If nobody has collected that semester's courses yet, the app says so.

1. The first visit asks a few short questions, one at a time: year, faculty, degree, Chinese, exchange semester, campus, and your NUS modules. Skip any of them, or press **Just look around**. Change answers later under **My NUS modules**.
2. **My NUS modules** is where you say what you have taken. Search by name or code and press the module to add it. To add many at once, paste a list into the search box, or drop your transcript PDF under **Add them all from my transcript**. The page reads it on your computer and never uploads it. You can also paste the text, or copy a ready-made request for your own AI. Only module codes are kept. A code we don't recognise is pointed out with the closest real ones. Use the three coloured lists for modules you passed, are taking now, or want to map at ZJU. Star a module you must have. Changes save as you make them.
3. **Find ZJU courses** lists everything, with courses taught in English first and graduation theses last. The buttons beside the search box filter with one press. **Filters** opens the rest, with a department search, and says how many courses are left. **Fits my timetable** shows only courses with a class that doesn't clash with your current plan. Classes with no listed time are hidden by these filters, and the page says how many. ☆ saves a course for later without adding it to a plan. **+ Add** puts it in your plan. **My semester plan** shows your selected courses, clashes and the week in clock times. **+ New plan** makes a backup version. **Edit plan** copies, shares, renames or deletes the one you are looking at. Press **Must have?** on a selected course to lock it. **Build plans for me** then offers up to four clash-free weeks that keep every locked course and add as many of your other saved or selected courses as you ask for. Pick days to keep free or a later start, and save the one you like as a new plan. **Pick a backup** on a selected course lists other classes and similar courses that still fit if it is full, and **Swap in** exchanges the two. On phones, use the **My plan** tab.
4. **Possible NUS matches** shows ZJU courses whose title looks like an NUS module you can take. Modules you want to map come first. Before you add your modules, it shows every title match and says prerequisites are not checked. It can miss relevant courses. You can also search the finder for an NUS code such as CS2105. A similar title never proves content overlap.
5. **Check prerequisites** shows required groups and alternatives. Tick what you have passed. Ticks save to **My NUS modules** at once. **Choose** sets the NUS module you plan around. If you are not sure you meet the prerequisites, you can choose it anyway and it stays marked to check. **Remove mapping** keeps the class for interest. See [limits and official guidance](docs/design.md#mapping-policy).
6. Open **数据通信与计算机网络** for a real bilingual example. **Export outline PDF** opens the print dialog. Choose Save as PDF. Only the course identifiers and course text are included. For missing outlines use **Import ZJU course text** or refresh the catalogue. Notes are private to the browser. No PDFs are created during normal scraping.
   For a real request, open **Mapping pack** in your plan. It saves one PDF with the teaching hours, assessment weights and full outline of every course you matched to an NUS module or want counted as an elective, and says what is missing. You still add your own grades and submit in EduRec.

7. **Send feedback** (bottom left) opens a prefilled public GitHub issue that you check and submit. Until a repository is set in `web/config.json`, it saves to `data/feedback.jsonl` on this computer. **Ask AI** (bottom right) answers questions about the catalogue using your own ChatGPT Plus or Pro plan, or an API key. It is optional. See [feedback and AI chat](docs/assistant.md).

**ZJU guide** (top right) answers common questions about visas, arriving, ZJU classes and the NUS side, each with its official source. Its **Buses** tab finds buses between campuses that students may board. See [how to update it](docs/guide.md).

The planner stores plans, profile codes and notes in this browser at this address. Clearing site data removes them. Using another browser or port creates a separate store. **See an example** uses made-up class times and leaves your plan alone. Mappings, saved courses and your modules are shared between plans.

## Credit calculator

Open the NUS units counter in your plan. Enter the individual results from the [NUS SEP calculator](https://myportal.nus.edu.sg/studentportal/academics/ug/) or choose a custom estimate. [Credit rules and examples](docs/credits.md) explain rounding, the 24-unit semester exchange limit, and the difference between a target, a chosen pairing and an approved transfer.

## Privacy

- There is no Crossing account, tracking or advertising. Your answers to the first questions, modules, plans and notes are saved only in your browser.
- The browser blocks the page from fetching or sending data to any site except the one it came from and NUSMods. Pressing **Check prerequisites** tells NUSMods which public module code you asked about.
- Information leaves your computer in two other cases, both started by you. **Ask AI** sends your questions to OpenAI, with your year, faculty, degree, Chinese level, campus, modules and plans while that box is ticked. **Send feedback** opens a public GitHub issue once a repository is set, and otherwise saves a file on your computer.
- The local app listens only on your own computer and refuses requests from other websites. It never asks for your ZJU password. You type that into ZJU's own page when collecting courses.
- Collected ZJU data, sign-ins and feedback are ignored by git. `node check-private.mjs` checks everything git would publish.

### Web page or download

The planner also works as a plain web page. AI chat and course collection need the download. If you'd rather not trust a web page, read the code and run it yourself with the steps above. GitHub can see visits to a page it hosts, as with any website. Pages under the same `name.github.io` address share browser storage, so the owner should not publish untrusted pages there.

Maintainers publish with the **Publish page** action, which runs only when started by hand. First choose GitHub Actions under Settings, Pages.

## Course coverage

Crossing comes with the 2,363 undergraduate courses one ZJU account could see for 2026–27 spring and summer, collected on 26 and 27 December 2026. Places, times and rooms change, so check them in [ZJU](https://zdbk.zju.edu.cn/). Phone numbers, emails, staff numbers and passwords found in ZJU's course outlines were removed. The outlines belong to ZJU and its teachers.

A smaller sample, `web/pilot.json`, is used by the tests. It has 23 course headings, two sections and one full captured outline. It combines 20 economics results with three network results. The exact 计算机视觉 search returned no selectable courses for this account at the time. That does not establish university-wide absence. Most English display titles are working translations. Review eligibility and times in [ZJU](https://zdbk.zju.edu.cn/).

Crossing is meant to be kept up by each new group of exchange students. [CONTRIBUTING.md](CONTRIBUTING.md) covers updating it for a new semester, fixing translations and handing it over. Use [the course update guide](docs/update-courses.md) to collect every course for a term. Use [AGENTS.md](AGENTS.md) to continue development or verify a change.
