# How the app should look

The aim is **less text, more colour, clear cards and obvious buttons**. Rules in [design.md](design.md) still win: never hide an uncertain time or an unmet prerequisite to make a screen tidier.

We borrow ideas, not other sites' code, logos or artwork. The notes describe the app and the linked pages as seen on 27 December 2026.

## Where it stands

A flat restyle was tried on 27 December 2026 and taken back. The look described here is the one to keep: soft colours, separate course cards and few words. Change one thing at a time and show it before restyling anything. Still to do:

- **Compare** for two or three schedules side by side.
- A dashed outline of a class on the week before it is added.

## First rules

- Show it before you say it. Use an icon, a colour or a position before a sentence.
- Give things room. Remove a line before making it smaller.
- Search results stay white. Only timetable blocks and the selected courses take a course's colour.
- Nothing moves when a student points at it or types. Keep room for a button that appears later.
- Use ZJU's own words where it has them: 双语, 全外文, 春, 夏, 玉泉, 第1–2节, 周一, 单周, 双周, 午餐 and 晚餐. Give each an English label on hover and for screen readers. Course names stay English, with the Chinese beside them. Where ZJU says nothing, show nothing.
- Say once, in the EduRec helper, that NUS decides on a match. Course cards only show the closest module. Say **Mapping**, not "NUS match".
- My profile shows year, degree and campus as dropdowns, then one card with bookmark tabs. Want to map comes first. Importing opens on top.

## Colour

| Use | Background | Text |
|---|---|---|
| Main button, selected item | `#2159c9` | `#ffffff` |
| Page / card | `#f3f6fa` / `#ffffff` | `#192844`, quieter `#56657d` |
| Good: fits, met | `#dff5ec` | `#0f5f49` |
| Check: time or prerequisite unknown | `#fff0cc` | `#7a4a00` |
| Problem: clash, not met | `#fde4e1` | `#9b2318` |

A class takes its campus's colour wherever it shows, and each course there has its own shade. The shades are in web/style.css, eight each for 紫金港 and 玉泉 and six for the others, and `hue` in web/app.mjs gives them out.

A student can pick their own colour for a course with **Colour** on its card. It replaces the campus shade everywhere that course is coloured, and **Use campus colour** brings the shade back. The campus name stays on the block. web/paint.mjs picks dark or white words for it, at 4.5:1 or more.

| Campus | Colour |
|---|---|
| 紫金港 | Purple |
| 玉泉 | Green |
| 西溪 | Blue |
| 华家池 | Orange |
| 之江 | Coral |
| 舟山 | Yellow |
| No campus listed | Grey |

- Every badge above has at least 5.5:1 contrast, and every shade at least 4.7:1, by calculation. The [minimum for normal text](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) is 4.5:1.
- Colour never carries meaning alone. Add a word or icon.
- Colours on the calendar say *which campus*, and the shade says *which course*. Green, amber and red badges say *how it is going*. Keep badges on white so the two do not mix.
- [NUSMods](https://nusmods.com/timetable) uses solid blocks with a darker edge and repeats the colour in the list below. Copy that idea. [Hyperschedule](https://hyperschedule.io/) shows how strong colour on every row becomes tiring, so keep search results white.

### Dark mode

The moon between **ZJU guide** and **Share** switches it. It follows the computer until a student presses it, and the choice stays on the device. web/theme.mjs sets it before the page is drawn, and web/theme.css holds every dark colour.

- Never write a bare colour in the other style sheets. Use a shared name, such as `var(--card)`, or a name with its light value, such as `var(--warn-bg, #fff0cc)`, and give the name a dark value in web/theme.css.
- The levels are the same as in light mode, and each is a little lighter than the one it lies on: `--page`, `--card`, `--inner` for a card in a card, and `--pop` for a window. `--main` is the main button, and `--blue` is for words and lines.
- Blocks on the calendar keep their colours. A selected course keeps its colour as an edge and a tint, because a whole pale card outshines a dark page.
- Print, PDF and Word stay light.
- `node tests/browser/theme.mjs` opens about 50 screens in both modes and fails under 4.5:1 for words, or 3:1 for icons, large words and the edges of dark mode's fields and buttons. Light mode's edges are fainter than that, and stay as they were.

## Type and spacing

- Keep the system fonts, including Microsoft YaHei for Chinese.
- Four sizes: 24 page title, 18 section, 15 course title and buttons, 13 details. Nothing under 12, except clock times in the phone timetable at 11.
- Two weights: normal and semibold.
- Gaps: 4, 8, 12, 16, 24. Cards have 16 inside and 12 between them.
- Corners: 8 for buttons and class blocks, 12 for cards, fully round for chips and badges.

## Words

- One short line of help per section at most. Remove it if the button already says it.
- The student's week is a **schedule**, never a plan. A campus named in English has its Chinese name beside it, from `campusLabels` or `withCampusZh` in web/core.mjs.
- Buttons start with a verb: **Add**, **Copy schedule**, **Clear filters**.
- Data sources and disclaimers go behind one **About this data** button. **Only a draft** shows until the student closes it. The ZJU guide says the same.

## Buttons

| Kind | Look | Use |
|---|---|---|
| Main | Solid blue | One per area, such as **Cook schedules** |
| Normal | White, outlined, icon and word | Copy, Rename, Print |
| On/off | Outline when off, filled when on. The width stays the same | Filters, saved, must-have |
| Take out | × for a module, a bin for a course, then **Undo** | Mappings, courses, schedules |

- Size: 44 px high on phones and 36 on desktop. [24 px](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) is the smallest allowed.
- On a computer everything is drawn at 85%, so more of the week shows at once. Write sizes as if it were 100%. The one number is `--scale` in web/style.css, and words never get smaller than they were or than 11 px, whichever is less.
- Icons are plain lines in one colour, from web/icons.mjs. Never emoji. An icon alone always has a hover and a spoken label.
- A button that shows more of a list is a full-width blue one with the number and an arrow (`showMore`). Small links are easy to miss.
- One meaning each: star for must-have, bookmark to save a course for later, flag for a module on **Want to map**, tick to choose, × to take out, bin to remove, i for more about a course, eye to show or hide on the calendar, magnifying glass to find ZJU courses, arrow out of a box to share.
- Rarely used schedule actions sit behind the ⚙ in that schedule's own tab.

## Course cards

Same order in every card, because [cards are harder to scan than lists](https://www.nngroup.com/articles/cards-component/) when items are similar:

1. The English title, the Chinese title in a quieter colour, then the code and credits. The i follows the last word of the English title, and the bookmark is on the right.
2. The timings. Each is one choice in one box, because a course has several timings and each can hold two or more meetings.
   - One line for each meeting: day, clock time in large type, 第3–5节 small beside it, then a pin and the place. The same day is not repeated.
   - Under a thin line, once: 春 or 夏, the language label and the teacher, who matters least.
   - Clashes and groups the class is not for come last, as red or amber labels.
3. **Mapping:** and the closest module, only when there is one.

The full summary opens with the card. [Berkeleytime](https://berkeleytime.com/catalog) keeps cards to three short lines. [NUSMods search](https://nusmods.com/courses) shows full descriptions, which makes its list very long.

An icon that belongs to a name sits right after its last word, never at the far edge.

A selected course has its star, name and times on the left, its mapping in a box beside them, and the bin in a last column of its own. **Change time** says how many other classes there are and opens them in a window like the one for backups, with the class now at the top. Nothing on the page behind it moves. A backup sits inside the course it backs up, as a smaller version of the same card.

## Want to map and mapping

- **Want to map** runs across the top: heading and search first, then a card for each module with its star, name and matched ZJU course, then a magnifying glass to find ZJU courses for it. The EduRec helper is at the right.
- An NUS module is the same card everywhere. The chosen one sits in a slot at the top of the **Mapping** tab. A tick slides a card into the slot and × sends it back. Reduced motion turns the slide off.
- Pressing an NUS module's name opens it in a window on top, the same one everywhere: name, units, prerequisites, what it teaches and preclusions. Opened to pick a mapping, it has a large **Choose** beside its name, always in view, or **Chosen** when it already is. What lies below never turns into something else.
- Leave out sentences here. The prerequisites have a short status beside them, such as **2 of 3 done**.
- They are a graph laid out like [NUSMods](https://nusmods.com/courses/CS3230): the module, a joint such as **one of**, then a box for each module. Pressing a box marks it as done in My profile. A met branch turns green and its other choices step back. The arrow on a box opens what that module needs, below it, and nothing above moves. Only a grade other than D is written out. On a phone it runs from top to bottom.

## Finding courses

- Search, then the quick filters with **More filters** fixed at the right end, then **All courses**, **Mappings** and **Saved**.
- [Show filters in use above the results](https://baymard.com/blog/how-to-design-applied-filters), each with ×.
- Put a [result count](https://nusmods.com/courses) beside each choice. Let students search the department list.
- On a phone, filters open as a sheet with **Show 42 courses** at the bottom. [Never jump the page or freeze it](https://smashingmagazine.com/2021/07/frustrating-design-patterns-broken-frozen-filters/) after one choice.

## Timetable

- One solid block per class: title, clock time and campus, with no line through it. On a phone, title only, and tap for the rest.
- A day with a class in only odd or only even weeks splits into 单周 and 双周. Other days stay whole.
- Show the clock time first and the period small beside it, as 第1–2节. Never a bare "P", which reads as a place. Never the length. The time column does the same, so students learn which period is when.
- Every class of a course can be picked in the course list. The whole class is the button. Never make a student open a window to choose a time.
- Lunch and dinner are pale bands. Short breaks are a thin line and longer ones a thin gap.
- Clash: place both side by side with a red edge and ⚠, and [say it in words above the week](https://law.utexas.edu/ux-case-studies/schedule-planner) too. Spring-only and Summer-only classes do not clash.
- No time: list the course in a yellow **No time yet** box beside the week, as the [UCSD planner](https://classplanner.apps.ucsd.edu/) does. Never leave it out silently.
- Pressing a class on the calendar changes its time there and never opens the course. The name with the i does that. The class keeps growing and shrinking by 5%, also with reduced motion, because that is what says which class is changing. Its other times show in a paler tint of its colour with a dashed edge, and all the meetings of one light up together. Rows keep their height, and a busy day grows sideways until each option can be pressed. The behaviour follows [NUSMods](https://github.com/nusmodifications/nusmods), written from scratch.
- The eye hides a course from the calendar only. It is open while the course shows and crossed out while it is hidden, and the card turns grey.
- Before adding, show the class on the week as a dashed outline when a student points at it or opens it.

## Comparing schedules

- Schedules are tabs. **Compare** puts two or three side by side, each with a tiny week and the same four lines: NUS units, clashes, modules mapped, free days.
- Built schedules show one at a time with **Schedule 1 of 5** and arrows, then **Use this schedule**.
- Highlight only what differs.

## Adding NUS modules

- Search, press Enter, repeat. Keep the cursor in the box.
- Added modules appear as removable chips grouped by subject, with a count.
- The first questions ask for the mods done in three ways: **Upload transcript**, **Search mods** and **Paste a list**. They are bookmarks on one card, like the lists in My profile, and only one is open. All three take the same room, and **Your mods** stays below in the same place.
- **Import from transcript** opens its own card on top of My profile. Say what was added and what was left out.

## Ask AI

- Answers use the finder's own course card, from web/app.mjs, and the same week drawing as My schedule, from web/week.mjs. One or two sentences above them are enough.
- A course in the chat always says what it maps to, or **No mapping found**. In the finder nothing shows when there is none.
- Below a small week, list every class with its full name, also one that only meets in the other half.
- The student's words sit in a bubble on the right. Answers are plain text. Only things to press look like buttons.
- The panel is 580 px wide, can take most of the window, and fills a phone. What is shared shows beside the question, and pressing it opens the settings.
- Follow-ups are at most two small [buttons](https://www.nngroup.com/articles/genui-buttons-and-checkboxes/): **Add to schedule**, **Show others**, **No Friday classes**.
- Suggested questions [use what the student has done](https://www.nngroup.com/articles/prompt-suggestions/), such as **Find something that fits Tuesday**.
- Show a preview before changing a schedule, then offer **Undo**.

## Tutorial

- One short sentence for each step, beside the real part of the page. Everything else goes dark.
- The box is solid blue with white text and points at the lit part, which keeps its own look. Green and purple stay for campuses.
- Nothing jumps or glides. Between steps the dark fades away, the page scrolls only if it must, and the student gets a moment to see it as it is. Then the dark comes back slowly around the next part, and the box last.
- The **Ask AI** step quotes two or three examples that show the range. They are not buttons. Only quote what the chat can really do. On a hosted copy without a chat address it also says the chat needs the app on your own computer, and links to how.
- The three core things are learnt by doing. Pressing the lit part is the only way on, so there is no **Next** to press without reading.
- There is no **Back** in any step. **Tutorial** at the top starts it again.
- Then **Show me extras** and **Start using it** look the same, so neither is the expected answer.
- Extras are for fun and can be skipped at any point. Don't add a fourth core thing.
- It always ends by lighting up **Tutorial** at the top, also for students who skip the extras.
- The count is of the screens, so the same number never shows twice.

## Empty, waiting and error states

- **Empty:** [say what goes here and give the button](https://www.nngroup.com/articles/empty-state-interface-design/). A new week shows three short **Instructions** that can be closed. The week itself stays blank.
- **No results:** name the filter to blame, with a button to remove it.
- **Waiting:** grey card shapes. After a few seconds, say what is happening.
- **Error:** what failed, what is still safe, and one button. "Couldn't reach NUS. Your schedule is saved. **Try again**"
- **Removing:** do it and offer **Undo**. [Ask first](https://www.nngroup.com/articles/confirmation-dialog/) only when it cannot be undone, and name the thing: **Delete Schedule 2**, not **Yes**.

## Phones

- One column with no sideways page scrolling. Five days must fit at 390 px.
- The two views and **Ask AI** float at the bottom. **Feedback** is an icon in the top bar, so it covers nothing. The page ends above them, so its last row can always be scrolled clear.
- Windows fill the screen, with the main button fixed at the bottom.

## Nothing jumps

- When something opens, nothing behind it moves, resizes or scrolls. When it closes, the page and the keyboard are where they were.
- web/layers.mjs does this for every `<dialog>`, and for anything with `data-layer` and a `data-shut` button. Don't write another way to open or close things.
- The order is at the start of web/style.css: page, floating buttons, Ask AI and feedback, phone filters, windows. Never pick a new z-index number for something that covers the page.
- Room for a scrollbar is always kept. Use `100%`, never `100vw`, which counts the scrollbar and makes the page too wide.
- Keep the room for anything that loads late, and for a message that may appear.
- The button a student pressed stays under their finger.
- Students can drag the handle between the two columns, so a column can be narrow on a wide screen. The least is 400 px on the left, and on the right enough for the whole week. Use a container query, not the window's width, for anything in a column that has to change shape.
- `node tests/browser/steady.mjs` finds every kind of button by itself, presses it at three sizes and fails if anything moves. It takes five to ten minutes. Add a width, such as `390`, to run one size.

## Check a new screen

1. Can a new student name the next step within five seconds?
2. Does it hold fewer words than before? On 27 December the page with three courses had about 1,000 on desktop, and the phone schedule view about 400.
3. Does it still work in greyscale, at 390 px, and by keyboard?
4. Are unknown times, clashes and unmet prerequisites still plain to see?

## What we could not see

The UCSD planner needs a login, so those notes come from its public guide. We did not see Penn Course Plan's or Berkeleytime's signed-in planners. Course colours and badge colours here are proposals and have not been tried with students.
