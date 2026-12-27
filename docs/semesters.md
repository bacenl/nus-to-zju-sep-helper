# Adding or updating a semester

Each exchange semester is one folder in `web/semesters`. You can add or update one without changing any code. Students choose theirs in the first questions, or later under **Exchange semester** in **My profile**. A semester without courses says so and names one that has them.

Folder names look like `2027-2028-1`. The last digit is ZJU's own: **1** is autumn and winter, **2** is spring and summer.

| File              | What it holds                                                                     | In Git |
| ----------------- | --------------------------------------------------------------------------------- | ------ |
| `calendar.json`   | School dates, each with the page they came from                                   | Yes    |
| `local.json`      | Courses you collected. `scripts/to-app.mjs` writes it. Only your computer has it  | Never  |
| `courses.json`    | Courses shared with everyone. Used when there is no `local.json`                  | Yes    |
| `outlines.json`   | The long course outlines for `courses.json`, loaded after the page opens          | Yes    |
| `components.json` | Guessed weekly hours and weightages for the EduRec helper, made from the outlines | Yes    |

A semester can have dates and no courses, or the other way round. The app says what is missing.

## Start a semester

```powershell
node scripts/semesters.mjs 2027-2028-2
```

This creates the folder with an empty calendar and adds it to the list in the app. Collecting courses does the same by itself.

## Add the courses

One student with a ZJU login can do this while course selection is open. Follow [Updating the course data](update-courses.md). It collects the term ZJU has open and saves it in the right folder. Other semesters are untouched.

Then run `node scripts/nus.mjs 2027-2028` for the matching NUS modules. The app holds one NUS year at a time and says so when it differs from the semester on screen.

To share the courses with everyone, run these and commit `courses.json`, `outlines.json` and `components.json`:

```powershell
node scripts/to-app.mjs --share
```

```powershell
node scripts/check-private.mjs
```

The first removes the phone numbers, emails, staff numbers and passwords that it recognises in some syllabuses. Read a few outlines yourself too, because it can miss an unusual one. Never commit `local.json` or anything in `course-data/`.

## Add the dates

ZJU publishes one calendar for the whole year on [its calendar page](https://ugrs.zju.edu.cn/28218/list.htm). The 2026–27 one came out on 10 July 2026. NUS keeps its calendars on the [Registrar's site](https://nus.edu.sg/registrar/). China's public holidays come from the State Council each November, for the next calendar year.

Copy the layout of [2026-2027-2/calendar.json](../web/semesters/2026-2027-2/calendar.json).

- **terms** has the first Monday of teaching and the number of teaching weeks for each term. The app uses it for week numbers. Leave it empty until ZJU publishes its calendar.
- **sources** has one entry for each official page, with its link, the day it was `published` and the day you `checked` it.
- **events** belong to the source that states them. `type` is `date`, `exam`, `holiday`, `break` or `swap`. Use `swap` for a day that takes another day's classes. `en` is plain English and `zh` is ZJU's wording. Leave out `end` for a single day.

Only add dates you have read on an official page. Leave out anything you can't confirm and say so in `note`. Don't copy last year's dates forward.

## Check it

```powershell
node scripts/semesters.mjs
```

It lists every semester and explains any mistake, such as a missing link, an impossible date or courses saved in the wrong folder. Reload the app, choose the semester and open **ZJU guide**, then **School calendar**.

## What to recheck during a semester

ZJU announces make-up classes for public holidays separately. As of 27 December 2026 it had not done so for Qingming, Labour Day and Dragon Boat Festival 2027. Add them as `swap` events once ZJU does.

## When a semester is over

Delete its folder in `web/semesters/` and run `node scripts/semesters.mjs`. It leaves the list, and a student who had it chosen moves to the newest semester with courses. Their NUS modules and mappings come along. The list is always in date order.
