# ZJU guide and bus times

**ZJU guide** in the header answers common questions and finds buses between campuses. Everything it shows is in two files, so nobody has to edit code to update it. The guide works on the hosted page and sends nothing anywhere.

## Each semester

1. Open ZJU's [bus search](http://www.life.zju.edu.cn/_web/_apps/lightapp/busQuery/mobile/app/pub/index.html). If its timetable is newer than `updated` in `web/bus.json`, edit the trips and the source links. Holidays and long breaks have separate timetables, which are not included.
2. Open every source link in `web/guide.json` and compare the answer. Look for the new exchange fact sheet, guidebook and school calendar. The semester question holds the main dates in English, so rewrite it for the new semester.
3. Change `checked` in each file to the day you finished.
4. Run `node --test tests/guide.test.mjs`, then open the guide and read it once.

Most NUS faculty sites show scripts a blank page, so check those links in a browser. The Business, Law, Nursing and Global Relations Office answers were written from search engine copies in December 2026 and need that check first.

Keep each question's `id` the same when you reword it, because other parts of the app link to it.

Leave out anything you can't confirm on an official page. Practical tips from students who went are fine if the answer says they come from past students. Visa rules always need an official source. Link to a source instead of copying it. Don't add names, phone numbers or email addresses.

## `web/bus.json`

Each trip is one line. `stops` lists campuses in order with ZJU's time there, or `null` where ZJU gives none.

| Field | Values |
|---|---|
| `days` | `weekday`, `weekend`, `daily` or `mon-thu` |
| `rider` | Who ZJU lists the bus for: `student`, `spare` for staff buses with spare seats, `grad` or `staff`. The app doesn't show it, because students say they take all of them |
| `classOnly` | `true` when the bus runs only on class days |

The 17 November 2026 timetable was typed from ZJU's sheet for each bus and compared with its sheet for each campus. The two sheets differ by a few minutes on some runs. The times here follow the sheet for each bus.

## `web/guide.json`

Each question has an `id`, a `topic`, the question `q`, the answer `a` and at least one source. The page shows the first sentence in bold and each later one as a point, so start with the direct answer. Optional `words` are other words students might search, such as "money" for the payment question. They aren't shown.

## Using it elsewhere

`web/guide.mjs` has no page code. `busesBetween(bus, "yuquan", "zijingang", { day: 0, after: "08:00" })` lists the buses, with Monday as day 0. `findAnswers(guide, "visa")` searches the questions.
