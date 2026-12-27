# How Crossing should look

A guide for the next redesign. The aim is **less text, more colour, clear cards and obvious buttons**. Rules in [design.md](design.md) still win: never hide an uncertain time, an unmet prerequisite or an unapproved mapping to make a screen tidier.

We borrow ideas, not other sites' code, logos or artwork. The notes describe the app and the linked pages as seen on 27 December 2026.

## Do these first

1. **Draw each class as one block.** A three-period class now looks like three small boxes, with its title, room and time split between them. Use one tall block, with thin lines inside it marking every 45-minute period and 5-minute break.
2. **Get the floating buttons out of the way.** On a phone they cover course links and touch the **Done** button in My NUS modules. Use a bottom bar on phones: Find, My plan, Ask AI, **Send feedback**. On desktop, keep the labelled **Send feedback** button floating at the bottom left, and leave empty space under the lists so it never hides the last course.
3. **Show the week sooner.** On a phone the timetable starts about 1,000 px down. Put it straight after the plan tabs, and list the selected courses below it as its legend.
4. **Make filters visible and removable.** Show each one in use as a chip above the results, with a count and **Clear all**. Make **Fits my timetable** a clear on/off button.
5. **Use stronger course colours and short status badges.** Give a course the same colour in its card, class block and Ask AI answers. Replace grey sentences with badges such as **✓ Prerequisites met**.

## Colour

| Use | Background | Text |
|---|---|---|
| Main button, selected item | `#2159c9` | `#ffffff` |
| Page / card | `#f3f6fa` / `#ffffff` | `#192844`, quieter `#56657d` |
| Good: fits, met | `#dff5ec` | `#0f5f49` |
| Check: time or prerequisite unknown | `#fff0cc` | `#7a4a00` |
| Problem: clash, not met | `#fde4e1` | `#9b2318` |

Course colours, given out in this order so neighbours look different:

| | Background | Text |
|---|---|---|
| Blue | `#bcd4ff` | `#123a7d` |
| Orange | `#ffd0a3` | `#6e3208` |
| Green | `#a6e6d3` | `#0b4a3d` |
| Purple | `#dcc6ff` | `#4a2687` |
| Yellow | `#ffe08a` | `#5c4300` |
| Pink | `#ffc2d4` | `#7a1f41` |
| Cyan | `#aee3f5` | `#0d4a5f` |
| Lime | `#d3eb9c` | `#37500a` |

- Every pair above has at least 5.5:1 contrast, by calculation. The [minimum for normal text](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) is 4.5:1.
- Colour never carries meaning alone. Add a word or icon.
- Course colours say *which course*. Green, amber and red badges say *how it is going*. Keep badges on white so the two do not mix.
- [NUSMods](https://nusmods.com/timetable) uses solid blocks with a darker edge and repeats the colour in the list below. Copy that idea. [Hyperschedule](https://hyperschedule.io/) shows how strong colour on every row becomes tiring, so keep search results white.

## Type and spacing

- Keep the system fonts, including Microsoft YaHei for Chinese.
- Four sizes: 24 page title, 18 section, 15 course title and buttons, 13 details. Nothing under 12, except clock times in the phone timetable at 11.
- Two weights: normal and semibold.
- Gaps: 4, 8, 12, 16, 24. Cards have 16 inside and 12 between them.
- Corners: 8 for buttons and class blocks, 12 for cards, fully round for chips and badges.

## Words

- One short line of help per section at most. Remove it if the button already says it.
- Buttons start with a verb: **Add**, **Copy plan**, **Clear all**.
- Data sources and disclaimers go behind one **About this data** button. **Adding here does not enrol you** stays visible.

## Buttons

| Kind | Look | Use |
|---|---|---|
| Main | Solid blue | One per area, such as **Build plans for me** |
| Normal | White, outlined, icon and word | Copy, Rename, Print |
| On/off | Outline when off, soft blue with ✓ when on | Filters, Must have, Saved |
| Remove | × or bin, then **Undo** | Courses, plans, modules |

- Size: 44 px high on phones and 36 on desktop. [24 px](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) is the smallest allowed.
- Use an icon alone only for ×, star and arrows, with a spoken label.
- Put rarely used plan actions in one **More** menu on phones.

## Course cards

Same order in every card, because [cards are harder to scan than lists](https://www.nngroup.com/articles/cards-component/) when items are similar:

1. English title, then the Chinese title in a quieter colour.
2. Day and clock time, credits, campus.
3. At most three badges, most serious first: **Clashes with Economic Law**, **Check prerequisites**, **May match EE4204**.
4. **Add** and the star, always on the right.

Code, teacher and full summary open with the card. [Berkeleytime](https://berkeleytime.com/catalog) keeps cards to three short lines. [NUSMods search](https://nusmods.com/courses) shows full descriptions, which makes its list very long.

## Finding courses

- One bar: search, **Fits my timetable**, department, day, **More filters**.
- [Show filters in use above the results](https://baymard.com/blog/how-to-design-applied-filters), each with ×.
- Put a [result count](https://nusmods.com/courses) beside each choice. Let students search the department list.
- On a phone, filters open as a sheet with **Show 42 courses** at the bottom. [Never jump the page or freeze it](https://smashingmagazine.com/2021/07/frustrating-design-patterns-broken-frozen-filters/) after one choice.

## Timetable

- One block per class: title, clock time, room. On a phone, title and room only, and tap for the rest.
- Show every 45-minute period and 5-minute break, in the time column and as thin lines inside the class block. The block stays one shape with one title.
- Clock times first, period numbers smaller.
- Keep the lunch and dinner bands and the thicker gaps for longer breaks.
- Clash: place both side by side with a red edge and ⚠, and [say it in words above the week](https://law.utexas.edu/ux-case-studies/schedule-planner) too. Spring-only and Summer-only classes do not clash.
- No time: list the course in a yellow **No time yet** box beside the week, as the [UCSD planner](https://classplanner.apps.ucsd.edu/) does. Never leave it out silently.
- Before adding, show the class on the week as a dashed outline when a student points at it or opens it.

## Comparing plans

- Plans are tabs. **Compare** puts two or three side by side, each with a tiny week and the same four lines: NUS units, clashes, modules mapped, free days.
- Built plans show one at a time with **Plan 1 of 5** and arrows, then **Use this plan**.
- Highlight only what differs.

## Adding NUS modules

- Search, press Enter, repeat. Keep the cursor in the box.
- Added modules appear as removable chips grouped by subject, with a count.
- Give transcript upload and typing two equal cards at the top. Show what was found before saving it.

## Ask AI

- Answer with cards that match the finder, plus a small week. One sentence above them is enough.
- Follow-ups are [buttons](https://www.nngroup.com/articles/genui-buttons-and-checkboxes/): **Add to plan**, **Show others**, **No Friday classes**.
- Suggested questions [use what the student has done](https://www.nngroup.com/articles/prompt-suggestions/), such as **Find something that fits Tuesday**.
- Show a preview before changing a plan, then offer **Undo**.

## Empty, waiting and error states

- **Empty:** [say what goes here and give the button](https://www.nngroup.com/articles/empty-state-interface-design/). A new week shows **Find courses** and **See an example**.
- **No results:** name the filter to blame, with a button to remove it.
- **Waiting:** grey card shapes. After a few seconds, say what is happening.
- **Error:** what failed, what is still safe, and one button. "Couldn't reach NUS. Your plan is saved. **Try again**"
- **Removing:** do it and offer **Undo**. [Ask first](https://www.nngroup.com/articles/confirmation-dialog/) only when it cannot be undone, and name the thing: **Delete Plan 2**, not **Yes**.

## Phones

- One column with no sideways page scrolling. Five days must fit at 390 px.
- Nothing floats over content or window buttons. **Send feedback** keeps its words in the bottom bar.
- Windows fill the screen, with the main button fixed at the bottom.

## Check a new screen

1. Can a new student name the next step within five seconds?
2. Does it hold fewer words than before? On 27 December the page with three courses had about 1,000 on desktop, and the phone plan view about 400.
3. Does it still work in greyscale, at 390 px, and by keyboard?
4. Are unknown times, unmet prerequisites and unapproved mappings still plain to see?

## What we could not see

The UCSD planner needs a login, so those notes come from its public guide. We did not see Penn Course Plan's or Berkeleytime's signed-in planners. Course colours and badge colours here are proposals and have not been tried with students.
