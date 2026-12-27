# Commits on qa/student-loop

The branch holds 242 commits on top of `c02146f` on main: 238 of its own and 4 merges that bring in `feat/zju-guide`. This list ends at `97dfda7`.

## How to keep or drop things

Merge the whole branch, then undo what you don't want. The fixes build on each other, so most can't be picked onto main one at a time.

- **Undo one fix:** `git revert <hash>`. 102 commits marked **off** revert without a conflict in the app, the tests or the docs. The others touch lines that later commits changed again. If a revert stops on a file in `qa/issues/`, keep the current version of that file.
- **Pick one onto main:** only these app commits apply to main on their own without a conflict: `762d71c`, `7f4c4e0`, `edae921`, `49936ff`, `18f68dc`, `8629e70`, `69078e6`, `75fd498`, `340cac7`, `1b36c42`. Even these may rely on something added earlier.
- **Drop a whole feature:** revert its commits from the bottom of its list to the top, and expect conflicts.

These marks come from trying each revert and pick in git. The tests were not run on each result, so run the checks in AGENTS.md after any revert.

**Builds on** names the earlier commits whose lines a commit changed or sits beside. Reverting one of those usually means reverting this one first.

## Merging the branches

A trial merge on 27 December 2026, in a throwaway copy, passed every check. Suggested order:

| Step | Branch                                                                 | Tip         | Conflicts                   |
| ---- | ---------------------------------------------------------------------- | ----------- | --------------------------- |
| 1    | `qa/student-loop`, which already contains `feat/zju-guide` (`71bf19d`) | this branch | None, as main has not moved |
| 2    | `fix/collector`                                                        | `89b40bf`   | None                        |
| 3    | `docs/ui-guide`                                                        | `975bc58`   | None                        |
| 4    | `feat/semesters`                                                       | `e425b37`   | 6 files                     |
| 5    | `ask-ai`                                                               | `d2f370d`   | 7 files                     |

**Step 4, `feat/semesters`**

- `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `docs/design.md`: mostly keep both sides and renumber the steps. In `docs/design.md`, use the official calendar as the source for period times.
- `check-ui.mjs`: keep both sides, waiting for `.finderRow` first.
- `web/app.mjs`, three places. Imports: keep both, but only this branch's `$` and `html`. Loading: take the semester version and add `const bus = await json("bus").catch(() => null);`. The line that fills `#source`: keep the colour saving from here and the empty-semester text from there.
- `check-hosted.mjs` merges cleanly but then fails, because its `#draft .remove` also finds the button that hides the first steps. Use `#draft .remove:not([data-steps])`.

**Step 5, `ask-ai`**

- `AGENTS.md`, `README.md`, `docs/assistant.md`, `docs/update-courses.md`: join the two texts.
- `collect.test.mjs`: keep the tests from `fix/collector`.
- `web/app.mjs`, three places: keep this branch's campus and language filters and its **Confirm mapping** button.
- `web/assist.mjs`, two places: keep the API key box and plan line from `ask-ai`, and the wording here that says the profile is shared too.

On a 390 pixel phone the header takes two rows with the semester picker, and nothing runs off the side. The first-time questions don't ask for the semester yet.

## Locked courses and Build plans

- `762d71c` Lock must-have courses and build plans around them
- `b5cad44` Drop the lock of a removed course and shorten department names **off**<br>Builds on `55e5eaf`
- `6f97c7b` Suggest courses in Build plans when few are picked<br>Builds on `762d71c`, `54a3749`, `dea7031`
- `05be53c` Open Build plans again after it was closed<br>Builds on `1bcbdac`
- `6e8bc9f` Offer similar courses when two must-haves always clash<br>Builds on `762d71c`, `4377666`, `6f97c7b`, `dea7031`
- `c2847cd` Leave out course ideas when the degree is unknown<br>Builds on `6f97c7b`, `762d71c`
- `56d0096` Keep course ideas in place while plans are being built<br>Builds on `6f97c7b`, `762d71c`, `c2847cd`, `1bcbdac`
- `7274dc6` Say why a wished-for start time or free day can't be met<br>Builds on `762d71c`, `1bcbdac`, `6e8bc9f`
- `88f9327` Mark courses probably taught in Chinese in Build plans<br>Builds on `762d71c`, `6f97c7b`, `1bcbdac`, `56d0096`
- `236aa98` Treat two courses for one NUS module as a choice in Build plans<br>Builds on `762d71c`, `6f97c7b`, `88f9327`, `7274dc6`
- `763cea1` Find the wanted module a course matches in Build plans<br>Builds on `6f97c7b`, `236aa98`, `88f9327`
- `4c6fb3c` Say how to get the first plan in an empty Build plans<br>Builds on `1bcbdac`, `88f9327`, `762d71c`
- `872960f` Prefer weeks with no rushed trip between campuses<br>Builds on `762d71c`, `236aa98`, `52ec158`, `6f97c7b`
- `4ebf1ba` Offer more ideas in Build plans, with general courses among them<br>Builds on `8483f99`, `762d71c`, `56d0096`, `6f97c7b`
- `ec7c754` Keep the ideas heading on the arrow's line<br>Builds on `52ec158`
- `56c5e11` Start Build plans with as many courses as the plan on screen<br>Builds on `4ebf1ba`, `6f97c7b`, `872960f`
- `e589e24` Add the class taught in English before one that only fits the week<br>Builds on `16661bb`
- `88b2b35` Stop the course buttons in Build plans moving when one is locked<br>Builds on `762d71c`, `88f9327`, `c8a77be`
- `ac57cfa` Show the fullest weeks when the chosen courses can't all fit<br>Builds on `762d71c`, `872960f`, `56d0096`, `6e8bc9f`
- `80e2a27` Start the ideas in Build plans with courses for wanted modules<br>Builds on `4ebf1ba`, `8483f99`, `bfd76f0`
- `d6e2a99` Say a plan saved from Build plans is only a plan, and fill an empty plan **off**<br>Builds on `762d71c`
- `45c19b3` Leave classes for other years out of the ideas in Build plans<br>Builds on `4ebf1ba`, `32ed6a9`, `def6d96`, `30e3547`
- `9042210` Lead the ideas with courses like the degree's own modules<br>Builds on `4ebf1ba`, `80e2a27`, `bfd76f0`
- `1c6b9fc` Pick the English class first in Build plans for students with little Chinese<br>Builds on `762d71c`, `30e3547`, `ac57cfa`, `763cea1`
- `30f379c` Let students keep evenings free in Build plans<br>Builds on `762d71c`, `7274dc6`, `dea7031`, `872960f`
- `80d8ec0` Keep the day of a trip between cities, so Build plans can show it **off**<br>Builds on `872960f`, `52ec158`, `236aa98`
- `edb8a4a` Show only classes that keep to the chosen time of day on every meeting **off**<br>Builds on `16661bb`, `bfd76f0`
- `60e7ed2` Offer to leave out courses that can never meet a wish in Build plans **off**<br>Builds on `762d71c`, `7274dc6`, `4ebf1ba`, `6e8bc9f`
- `15ed129` Rank ideas lower when the student misses the match's prerequisites<br>Builds on `9042210`
- `4bc9b53` Prefer the student's own campus in Build plans, and name the campus on each plan<br>Builds on `9042210`, `4ebf1ba`, `4dac323`, `ac57cfa`
- `1ceaf19` Leave out plans that swap in a class the student can't follow **off**<br>Builds on `762d71c`
- `97dfda7` Show which NUS module each course idea may count as **off**<br>Builds on `4bc9b53`, `4ebf1ba`, `4dac323`

## Transcript PDF

- `4bc88d2` Fill in NUS modules from a transcript PDF<br>Builds on `762d71c`
- `7f4c4e0` Let students upload their transcript and use a real catalogue **off**
- `0670997` Say plainly when a chosen file has no modules in it, and name the file **off**<br>Builds on `4bc88d2`, `a1f9da2`

## Mapping pack and mapping rules

- `b4e558f` Make one mapping pack PDF for a plan<br>Builds on `762d71c`, `4bc88d2`, `4377666`
- `74feaa6` Word mapping help for every faculty and flag the sample list early<br>Builds on `b4e558f`, `080ce24`
- `e02d8ed` Say a possible NUS match is not approved<br>Builds on `080ce24`, `70cdae2`
- `c480e59` Go back to the mapping pack after choosing a module from it<br>Builds on `b4e558f`, `3e7a22a`
- `ae6651a` Link each student to the mapping rules of their own faculty<br>Builds on `b4e558f`, `6003ad3`, `55e5eaf`, `407eb2a`
- `1954c71` Put the student's own mapping rules before the note about Computing<br>Builds on `b4e558f`, `ae6651a`
- `49936ff` Keep saying a match is not approved after it is chosen **off**
- `1596537` Say how a course with no NUS match can still count<br>Builds on `b4e558f`, `ae6651a`
- `b23fb25` Open the prerequisite check from the mapping pack<br>Builds on `762d71c`, `c480e59`, `3e7a22a`, `b4e558f`
- `372d44f` Include backups in the mapping pack, since NUS approves those too<br>Builds on `b4e558f`, `d442382`, `09c7257`, `dea7031`
- `96d2aba` Name the possible match for each course in the mapping pack<br>Builds on `b4e558f`, `372d44f`, `b23fb25`
- `bd9d16d` Choose a possible match inside the mapping pack, and say why nothing was saved<br>Builds on `b4e558f`, `ae6651a`, `b23fb25`, `96d2aba`
- `444a7de` Mention electives and faculty rules when no course has an NUS match **off**<br>Builds on `83559f4`, `f0d39aa`
- `f87c532` Put the mapping rules of the student's own faculty first in the guide **off**<br>Builds on `614209f`

## Backup course for each choice

- `70cdae2` Offer a backup for each course in case it is full<br>Builds on `762d71c`, `b4e558f`, `55e5eaf`, `1bd0bba`
- `8aec178` Suggest closer backups, and order NUS matches by how much of the title fits<br>Builds on `70cdae2`, `6e8bc9f`, `d78b512`, `9ef7952`
- `21c042c` Show the teaching language in the backup list<br>Builds on `70cdae2`, `34c0468`
- `5d26ad8` Don't offer Management Communication as a backup in Engineering **off**<br>Builds on `70cdae2`, `8aec178`

## Campuses, buses and travel warnings

- `52ec158` Warn about travelling between campuses in one day<br>Builds on `762d71c`, `dea7031`, `70cdae2`, `b4e558f`
- `16661bb` Ask for the student's campus and filter classes by it<br>Builds on `52ec158`, `080ce24`, `108c640`, `70cdae2`
- `7572fe7` Warn about clashes and trips in both halves of the semester **off**<br>Builds on `52ec158`, `50aa226`, `34c0468`
- `3968c0e` Count buses when saying what fits the timetable<br>Builds on `deb914b`, `75fd498`, `70cdae2`, `16661bb`
- `b68b647` Tell students placed at Haining that this list has no classes there<br>Builds on `080ce24`, `16661bb`, `74feaa6`, `34c0468`
- `e33e8d5` Keep the Haining note above the course examples **off**<br>Builds on `b68b647`, `080ce24`, `6c88290`
- `3415beb` Mention Haining in Build plans and the bus times<br>Builds on `763cea1`, `1c6b9fc`, `7274dc6`, `1bcbdac`
- `4dac323` Treat Zhoushan as a campus in another city, in the finder, plans and guide<br>Builds on `52ec158`, `b68b647`, `16661bb`, `3415beb`

## First-time questions and getting started

- `1bd0bba` Let students hide the getting started steps<br>Builds on `762d71c`
- `a31b76f` Ask only for NUS modules up to the exchange
- `080ce24` Ask first-time students a few questions, one step at a time<br>Builds on `108c640`, `55e5eaf`, `4bc88d2`, `70cdae2`
- `b1379fb` Put whole-word matches first and say what adding a module means<br>Builds on `108c640`, `16661bb`, `a31b76f`
- `f84b402` Say that adding is not enrolling from the class list too<br>Builds on `55e5eaf`, `080ce24`
- `614209f` Keep saying that a plan is not an enrolment, with a link to when it is<br>Builds on `1bd0bba`, `52ec158`
- `b4b72bf` Say which semester we ask about, and that a match still needs approval<br>Builds on `080ce24`, `37d1c39`
- `8e4d849` Ask for wanted modules before current ones **off**<br>Builds on `080ce24`, `b4b72bf`
- `6c88290` Say how many courses the unit estimate covers, and tidy the end of setup<br>Builds on `080ce24`, `434b32a`, `b4e558f`, `34c0468`
- `0471dcb` Show the months the semester covers in the welcome window and above the timetable **off**<br>Builds on `080ce24`, `8629e70`
- `2e616f4` Put the keyboard at the first answer in setup, then at the course list, and stay in place in the mapping pack **off**<br>Builds on `080ce24`, `bd9d16d`, `743bafb`

## Timetable and plans on screen

- `4377666` Show 45 minute periods, breaks, lunch and dinner in the week<br>Builds on `762d71c`
- `d03cc17` Give the plan buttons clear icons, groups and a delete step<br>Builds on `762d71c`
- `1932673` Draw each class as one block in the timetable<br>Builds on `4377666`
- `54a3749` Put everything in one bottom bar on phones and show the week first<br>Builds on `4377666`, `1bcbdac`
- `dea7031` Give each course in a plan its own colour<br>Builds on `1932673`, `762d71c`, `b4e558f`, `4377666`
- `d9cbea7` Place classes whose times differ between spring and summer<br>Builds on `52ec158`, `dea7031`, `16661bb`
- `50aa226` Say when a class without a time can't be checked for clashes<br>Builds on `30e3547`, `16661bb`
- `c83452e` Say which class time the student added, and put the exam status in English<br>Builds on `50aa226`, `30e3547`
- `8629e70` Show how many classes each half of the semester has
- `69078e6` Let a student come back to an earlier plan, and add Wen **off**
- `d442382` Let students add a changed time to a class that has one<br>Builds on `50aa226`, `b4e558f`, `c83452e`
- `4e8f224` Share a plan as text **off**<br>Builds on `d03cc17`, `8483f99`
- `fc7e794` Keep the plan buttons on one row on phones<br>Builds on `ec7c754`
- `9cf2b04` Say Remove on a chosen course instead of ×<br>Builds on `0f92168`, `762d71c`
- `deb914b` Say on each course which class in the plan it clashes with<br>Builds on `30e3547`, `fc7e794`
- `3738186` Put the clash note on its own line **off**<br>Builds on `deb914b`
- `2d2400d` Give wanted modules room for their full names<br>Builds on `88b2b35`
- `7546d86` Say in the course list when a class runs for half the semester<br>Builds on `deb914b`
- `e510eca` Give course names the whole box in the phone timetable **off**<br>Builds on `dea7031`, `4dac323`, `16661bb`, `b4e558f`
- `a57442f` Name the courses in the delete box and mark those in no other plan **off**<br>Builds on `d03cc17`, `55e5eaf`
- `029a80e` Keep each course's colour after a refresh **off**<br>Builds on `dea7031`

## Finding courses among 2,363

- `108c640` Show teaching language and put useful courses first<br>Builds on `4377666`
- `f0d39aa` Forgive typos and find courses by part of an NUS code
- `bc74063` Say when a class is probably taught in Chinese<br>Builds on `108c640`
- `ec63ddf` Say how many search results the filters hide<br>Builds on `108c640`, `bc74063`
- `cb0ad1c` Understand a sentence typed into the course search<br>Builds on `f0d39aa`
- `97195a0` Ignore words such as easy and exam that no course title answers<br>Builds on `cb0ad1c`
- `bfd76f0` Filter for nothing before ten, and vary the course ideas<br>Builds on `c2847cd`, `16661bb`, `6f97c7b`
- `30e3547` Say in English who ZJU keeps a class for<br>Builds on `762d71c`, `70cdae2`, `52ec158`, `108c640`
- `def6d96` Say which years of study a class is for<br>Builds on `30e3547`
- `6e62f97` Say how many courses each filter choice leaves<br>Builds on `d03cc17`
- `8483f99` List the student's own subject and general courses first<br>Builds on `6e62f97`, `bfd76f0`, `d03cc17`, `16661bb`
- `407eb2a` Count courses named like a degree's own modules as close to it<br>Builds on `080ce24`, `6e62f97`, `8483f99`, `9ef7952`
- `6ab320b` Keep the search and filters after a reload, and show messages longer **off**<br>Builds on `55e5eaf`
- `b9ed7ed` Match British and American spelling<br>Builds on `f0d39aa`, `d78b512`, `108c640`, `d9cbea7`
- `7d1d607` Offer general courses beside the departments<br>Builds on `080ce24`, `6e62f97`, `407eb2a`
- `83559f4` Offer to remove the one filter that hides everything<br>Builds on `f0d39aa`
- `c8fbe39` Filter for classes in English or bilingual **off**<br>Builds on `16661bb`, `108c640`, `7d1d607`
- `34c0468` Warn students with little Chinese about classes that are probably in Chinese<br>Builds on `080ce24`, `88f9327`, `108c640`, `30e3547`
- `b1f8a5c` Say where a search has results when this tab has none<br>Builds on `f0d39aa`, `cb0ad1c`
- `73a53b1` Simplify the message for an empty Saved search **off**<br>Builds on `b1f8a5c`
- `54b2122` Offer general courses when a search sentence names no subject<br>Builds on `cb0ad1c`, `f0d39aa`, `b1f8a5c`
- `43f725f` Skip the word fun when reading a search sentence **off**<br>Builds on `cb0ad1c`, `97195a0`
- `635c467` Say that a starting year is about ZJU's own students **off**<br>Builds on `def6d96`
- `7c448ed` Leave sports out of the courses close to Music **off**<br>Builds on `080ce24`, `407eb2a`
- `75fd498` Speed up what fits the timetable
- `7232f08` Say what language each chosen course is taught in **off**<br>Builds on `bc74063`, `21c042c`, `34c0468`, `b9d3705`
- `e45def3` Show results for the likely spelling right away<br>Builds on `f0d39aa`, `ec63ddf`, `cb0ad1c`, `54b2122`
- `876e12b` Line up the spelling note with the course list<br>Builds on `e45def3`, `ec63ddf`, `bc74063`
- `ea6a9a1` Open the class times from “more classes” in the course list **off**<br>Builds on `7546d86`
- `18bd5f3` Understand slips and “in English” in a sentence search **off**<br>Builds on `cb0ad1c`
- `e0939cc` Search all departments when the ones close to a degree have nothing **off**<br>Builds on `e45def3`, `54b2122`, `f0d39aa`, `876e12b`
- `12876f5` Warn that some clinical courses are probably for ZJU's MBBS students<br>Builds on `30e3547`, `32ed6a9`
- `9eed132` Put courses with the exact word first in a search **off**<br>Builds on `b1379fb`, `8483f99`, `6a48eb9`, `47c96fe`
- `79cd40a` Show the language on every class row **off**<br>Builds on `50aa226`, `d442382`
- `49ed714` Warn when a class is for other years of study than the student's **off**<br>Builds on `30e3547`, `407eb2a`, `8483f99`, `108c640`

## NUS matches and finding modules

- `2738aed` List modules with a similar title first when choosing a match<br>Builds on `3e7a22a`
- `6a3268d` Say when no NUS module matches what was typed<br>Builds on `55e5eaf`
- `a1f9da2` Move a module put in the wrong list with one press<br>Builds on `2738aed`
- `edae921` Stop suggesting internships and theses as matches for a course
- `8229a81` Show module names beside the prerequisite tick boxes **off**<br>Builds on `3e7a22a`
- `d78b512` Suggest loosely related NUS modules when no title matches<br>Builds on `edae921`, `55e5eaf`, `080ce24`, `af1eb63`
- `606ca70` Stop matching computer architecture with buildings<br>Builds on `d78b512`
- `c2f1753` Search NUS modules the same way in the mapping window<br>Builds on `6a3268d`
- `d0520ca` Match titles that differ only in word endings or level<br>Builds on `d78b512`, `606ca70`
- `9ef7952` Suggest modules from the student's own subjects first<br>Builds on `d78b512`
- `a0f40a2` Find NUS modules by their Chinese names<br>Builds on `c2f1753`, `30e3547`, `f0d39aa`
- `53d961b` Prefer undergraduate modules when searching by a Chinese name **off**<br>Builds on `a0f40a2`
- `8f0c2e6` Test the module codes listed for each degree<br>Builds on `080ce24`
- `9041efb` List a module once when NUS splits it into class groups<br>Builds on `d78b512`, `8aec178`, `c2f1753`
- `32ed6a9` Search for an NUS match in the student's own subject first<br>Builds on `9041efb`, `30e3547`, `d78b512`
- `18f68dc` Put the student's own subjects first when finding a module by name **off**
- `6a48eb9` Show possible matches in the student's own subjects first<br>Builds on `108c640`, `407eb2a`, `b1379fb`
- `e363258` Leave one-unit add-on modules out of NUS matches<br>Builds on `d78b512`
- `6a8a658` Stop matching vague one-word titles to longer ones<br>Builds on `d0520ca`
- `cde9560` Name the possible match on the plan's course cards<br>Builds on `50aa226`
- `0f92168` Show the same possible match in the plan as in the list<br>Builds on `cde9560`
- `2d76295` Match part II of a course with part II of a module<br>Builds on `8aec178`, `d0520ca`, `6a8a658`
- `e805560` Offer the right spelling when a module search finds nothing<br>Builds on `c2f1753`, `cb0ad1c`, `f0d39aa`
- `3baca76` Revert "Offer the right spelling when a module search finds nothing"<br>Builds on `e805560`, `c2f1753`, `cb0ad1c`, `f0d39aa`
- `3396525` Don't match a plain Management course to Financial Management<br>Builds on `6a8a658`, `d0520ca`
- `b9d3705` Mark NUS modules that belong to part-time degrees<br>Builds on `d78b512`, `e363258`, `9cf2b04`
- `1306c69` Find Chinese language modules for 现代汉语 **off**<br>Builds on `a0f40a2`
- `47c96fe` List the closest ZJU courses for an NUS code<br>Builds on `4bc88d2`, `f0d39aa`, `70cdae2`, `3968c0e`
- `340cac7` Find ZJU courses for each module the student wants **off**
- `41e865f` Offer the next closest modules when the only match is already passed<br>Builds on `9041efb`, `d78b512`, `2738aed`
- `0eb831a` Treat lettered versions of a passed module as passed<br>Builds on `41e865f`, `a1f9da2`
- `7ff6a11` Show one version of each module among the closest matches **off**<br>Builds on `9ef7952`, `d78b512`
- `d832997` Look past words such as theory and methods when finding close NUS modules<br>Builds on `d78b512`, `d0520ca`
- `a52cdd3` Match NUS modules more carefully: skip scattered words, and find leads despite one unknown word **off**<br>Builds on `d78b512`, `d0520ca`, `3396525`, `6a8a658`
- `257933e` Point to the course in the plan that may cover a wanted module **off**<br>Builds on `37d1c39`, `b4b72bf`, `b4e558f`
- `15272ee` Match a course to the module that says the same thing, not just the same subject **off**<br>Builds on `9ef7952`, `407eb2a`, `2d76295`

## Prerequisites

- `3e7a22a` Let students choose an NUS module before checking prerequisites<br>Builds on `b4e558f`
- `a020d22` Show prerequisite tick boxes without a second button<br>Builds on `dea7031`, `4377666`, `1932673`
- `09c7257` Say when a wanted module still needs its prerequisites checked<br>Builds on `b4e558f`
- `616f4c7` Put prerequisites above a module's description **off**<br>Builds on `ec63ddf`, `3e7a22a`
- `37d1c39` Say when a chosen module is known to lack a prerequisite<br>Builds on `3e7a22a`, `09c7257`
- `f915038` Work out prerequisites from NUS's own wording
- `536354f` Don't claim missing prerequisites before any module is entered **off**<br>Builds on `37d1c39`, `3e7a22a`, `b9d3705`

## NUS units

- `3aafa47` Show a rough range of NUS units before results are entered<br>Builds on `b4e558f`, `762d71c`
- `434b32a` Show about how many NUS units a plan could give before it is matched<br>Builds on `3aafa47`, `b4e558f`
- `1b36c42` Name the possible match in the credit calculator
- `75ba971` Show NUS units beside ZJU credits, and leave backups out of the matched count<br>Builds on `372d44f`, `6c88290`, `b4e558f`
- `d80a097` Keep the unit total steady while matches are being chosen **off**<br>Builds on `75ba971`, `1b36c42`
- `22e82eb` Make the units calculator agree with the box that opens it **off**<br>Builds on `3aafa47`

## Windows, keyboard, Back button and saving

- `1bcbdac` Stop windows from jumping while a student uses them<br>Builds on `762d71c`
- `55e5eaf` Let students undo removals and use the Back button safely<br>Builds on `d03cc17`, `4bc88d2`, `b4e558f`, `762d71c`
- `af1eb63` Ignore the second half of a double-click in a window that just opened<br>Builds on `55e5eaf`, `54a3749`, `080ce24`
- `6003ad3` Close the guide with the browser's Back button<br>Builds on `407eb2a`, `9ef7952`, `52ec158`
- `e524651` Close Ask AI and Send feedback with the Back button too **off**<br>Builds on `ae6651a`, `55e5eaf`, `6003ad3`, `f84b402`
- `141a6c6` Keep the guide open after a double-click **off**<br>Builds on `614209f`
- `743bafb` Keep the keyboard's place when a list is redrawn<br>Builds on `55e5eaf`, `af1eb63`, `32ed6a9`, `080ce24`
- `c8a77be` Let keyboard users skip the course list<br>Builds on `deb914b`
- `765996d` Give windows the full height on short screens, so module results stay in view **off**<br>Builds on `2d2400d`
- `2014213` Keep two open tabs in step, so neither wipes the other's changes **off**<br>Builds on `55e5eaf`, `a31b76f`, `080ce24`
- `fea09d0` Find saved classes again after the course list is updated, and say what changed<br>Builds on `70cdae2`, `47c96fe`, `75fd498`, `b68b647`
- `3d3b644` Keep working, and say so, when the browser refuses to save **off**<br>Builds on `3aafa47`, `6f97c7b`

## Simulated students, issue list and checks

These hold the test students, their issue list, the tools and some docs. They barely touch the app.

- `0951817` Add simulated students who try the app and report problems
- `8d9dc7a` Leave the student loop out of the copies it serves **off**
- `a27accf` Make simulated students do silly things now and then **off**
- `0b44118` Check the collector and planner side by side **off**
- `0b0bdc7` Record what the first two rounds of students ran into **off**
- `da747c6` Record what the third round of students ran into **off**
- `14c5d2e` Record what Economics and Life Sciences students ran into **off**
- `fa043ad` Record what the Computing student ran into **off**
- `872efb1` Record what the Media student ran into on the second try **off**
- `6dcbcdd` Record what the Mechanical student ran into on the second try **off**
- `b95e501` Add architecture, data science and Chinese students to the test group **off**<br>Builds on `108c640`, `ec63ddf`
- `9cec36d` Record what the Business student ran into on the second try **off**
- `575e07d` Record what the Architecture and Chinese students ran into **off**
- `d7def69` Mark the guide gaps for a retest **off**
- `fa576d5` Record what the Life Sciences student ran into on the third try **off**
- `80969b0` Record what the Data Science student ran into **off**
- `cb49bb8` Add a Psychology student who needs dates and freezes at long lists **off**
- `8dfd0a9` Record round 8, on all 2,363 courses **off**
- `2dc7db1` Add an Electrical Engineering student at Yuquan **off**
- `a0521ad` Record what the Communications student ran into on the third try **off**
- `c3088e2` Record what the Engineering and Business students ran into **off**
- `ad3e90d` Add a Law student **off**
- `3ef8e0d` Mark the faculty mapping answers for a retest **off**
- `4120d12` Record what the Law, Computing and Chinese students ran into, and add a Nursing student **off**
- `6bd3135` Record round 11: Nursing, Mechanical Engineering and Economics students **off**
- `c39f068` Mark the prayer answer for a retest **off**
- `3c19141` Record round 12: two phones and a double major **off**
- `8b6e2a6` Record round 13: a second visit, Nursing and Psychology **off**
- `577f0bb` Add Theo, who closes every welcome screen **off**
- `fb376c3` Correct a module name in Theo's transcript **off**
- `f885295` Record round 14 and explain how prerequisites are read **off**
- `d6b954e` Add Leah, a violinist who reads every line **off**
- `86b056e` Record round 15: Music, Engineering and Media **off**
- `4f1cf7e` Add Farid, who uses only the keyboard **off**
- `bd52d2c` Record round 16: keyboard only, Chinese Language and Architecture **off**
- `69ae3ee` Record round 17: Law, Life Sciences, Electrical Engineering
- `d5e4258` Add a Pharmacy student on a phone **off**
- `835415b` Record round 18: Pharmacy, Economics, Data Science **off**
- `b299351` Scroll test students about three wheel notches, less than the course list **off**
- `0e78ffd` Record round 19: Physics, Mechanical Engineering, Business **off**
- `a743460` Add a tablet student and one placed at Haining **off**
- `53a2e7f` Record round 21: a tablet, Haining, Nursing. Add a student who works backwards **off**
- `99dfbe9` Use modules NUS lists for the student who works backwards **off**
- `2e02e59` Record round 22: Haining again, a phone, a student who works backwards **off**
- `272752f` Add students for the Zhoushan campus and a page zoomed to 200 percent **off**
- `8b8c769` Record round 23: Zhoushan, a zoomed page, a returning student **off**
- `7213bcf` Add a student with a very small phone and a full load **off**
- `b20c039` Add a Medicine student with no Chinese **off**
- `c37d1be` Add a careful Civil Engineering student with older modules, and correct Farid's test data **off**
