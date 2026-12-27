# Older collector: searching topic by topic

**Use [Updating the course data](update-courses.md) instead.** It collects every course for a term and has no 50-result limit. This page describes the older `scripts/older-collector/scrape.mjs`, which clicks through the portal. Keep it as a fallback if the main collector stops working.

## Choose the least expensive run

The catalogue can be prepared once by a student with legitimate ZJU access. Other students can plan from reviewed course data. No model calls, paid API, passwords in configuration or screenshot processing are needed. The collector is a local Node program using Playwright, a library that drives Chrome after manual sign-in.

Use a PowerShell terminal at the repo root after the [setup in CONTRIBUTING.md](../CONTRIBUTING.md#set-up-the-tools). The script opens its own temporary Chrome window for each run. Sign in there, open 自主选课 in its own tab, then 搜索引擎. Keep 课程名称 and 包含 selected. Do not open other unrelated tabs. Do not paste credentials into the terminal.

### 1. Collect the index

An index is the small list of course codes, names and credits. Edit scripts/older-collector/queries.txt with one literal Chinese title fragment per line. Start with a narrow subject. Run:

```powershell
node scripts/older-collector/scrape.mjs --index=scripts/older-collector/queries.txt --index-only
```

At the prompt press Enter after opening the search form. With --index the script enters each term, runs 查询教学班, and follows the portal's visible load-more control. With no --index run a search yourself before pressing Enter and only the loaded page is used. The index includes any section already shown. It does not expand every section or open course descriptions.

Each search is limited to 50 courses in the observed portal. A search at the cap is incomplete evidence. Use narrower legitimate subjects, inspect coverage and allow overlap. No hidden pagination or rate-limit bypass is assumed. This pilot permits 1–25 searches per file. Search fragments are literal. Avoid wildcards. A zero result can reflect student restrictions or timing. The snapshot is account-specific and only covers successful queries.

### 2. Enrich a shortlist

Enrichment adds sections or the long text attached to Chinese titles. Run one of these commands. The numeric argument limits detail work across the run. The default is five and the maximum is fifty.

```powershell
node scripts/older-collector/scrape.mjs 1 --index=scripts/older-collector/queries.txt --codes=OPT2020M
node scripts/older-collector/scrape.mjs 5 --index=scripts/older-collector/queries.txt --codes=OPT2020M,CSE2025M,EE2661M --outlines-only
node scripts/older-collector/scrape.mjs 5 --sections-only
```

Use --codes with codes in the results. Skip that flag to process the first courses needing details. The script expands class rows through 展开关闭 and opens the Chinese title within the matching code. It waits for stable text, including textareas, then checks identity and a syllabus heading. It will ask you to close any unhandled detail view. It does not press 选课. Check the output before relying on it. A failure can leave an index row with missing data.

**Optional direct mode** adds --direct to an enrichment command. It first opens a real title and waits for a matching outline. Only if that successful embedded page used a GET request on the ZJU portal with a recognized course-code field can the collector reuse its URL shape for subsequent codes already in the search results. The URL template stays in memory for that login. A mismatched response falls back to the title. Authentication errors, rate responses and server failures stop the direct path. Do not use this mode as proof that a public API exists. This optimization has simulated response tests only. The production route may use a different identifier or require JavaScript, in which case expect normal title clicks.

### 3. Check and resume

- Each search and successful detail update is written via scratch/catalogue.json to web/local.json. The planner uses that file only when the semester's own folder has no courses. Reload the planner to use it. Runs merge by current code within one year and semester. Empty incoming sections or outlines preserve earlier data for the same code and title. Results no longer returned by a query are not automatically removed. The catalogue date is the last update, not the age of every field.
- A rerun skips saved details. Use --refresh to recheck chosen courses. Archive the file on D: before an intentional semester switch, then add --new-term. Move web/local.json out of web to use the bundled pilot again.
- Verify at least one Chinese title and its code, English summary, grading percentages, meetings, location, and exam against the official panel. Check for account data before sharing. Keep personally scoped results local unless redistribution is permitted. Never save cookies, full-page dumps, session URLs or network recordings.
- A login redirect means start a new run. A layout error means compare the visible headings with web/core.mjs. A stalled load means narrow the search. Keep the successful cache. If only one outline fails, paste the course panel into the planner for that browser.
- Rebuild the public NUS cache with `node scripts/nus.mjs 2026-2027`. For an existing download run `node scripts/nus.mjs 2026-2027 scratch/info.json`. It filters [moduleInfo](https://api.nusmods.com/v2/2026-2027/moduleInfo.json) to offerings with semester data. Use `node scripts/trees.mjs CS2105 CS4243` to prefetch graphs for up to 25 codes, skipping existing ones for that year. A year change replaces the tree cache on the first successful download. To intentionally refresh the same year, archive web/trees.json first. The browser can request an individual missing graph via the local server on explicit lookup.

## Verification record

- A signed-in search for 计算机网络 returned OPT2020M, CSE2025M and EE2661M. Two titles were identical and EE2661M had no old code. Clicking the first title produced a 课程简介 dialog with an embedded page and a text area for 英文课程简介. The pilot contains the captured text, including the grading breakdown. Only the first section was visible. A separate 计算机视觉 query returned 无可选课程. Check again in a later round.
- That live test established the data and layout. The repeatable Node workflow has been tested on local fixtures for searches, duplicate handling, three detail layouts, direct HTML parsing and PDF output. A fresh authenticated standalone run is still needed before scaling. No full-school completeness, runtime or server load claim follows from a 50-row parser test.
- No publicly verifiable CC98 bulk feed was found. [QSC's Enroll_nx page](https://www.qsc.zju.edu.cn/Enroll) describes list auto-loading. Its [public code](https://github.com/QSCTech/Enroll_nx/blob/HEAD/src/plugins/zdbk/autoScroll.js) uses the existing load-more control. Use official ZJU results for current eligibility. Forum reviews are outside the catalogue.
