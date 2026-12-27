<div align="center">

# NUS to ZJU SEP Helper

**Going on exchange to Zhejiang University? Find your courses, map them to NUS mods and build your schedule, all on one page.**

<a href="https://bacenl.github.io/nus-to-zju-sep-helper/"><img src="docs/media/open.svg" alt="Open the app" width="220"></a>

<img src="docs/media/using-the-page.gif" alt="The app in use" width="820">

</div>

## Why this exists

ZJU's courses are on one website, mostly in Chinese. NUS mods and mappings are on others. You have to find a course, work out which mod it could map to, and still end up with a week that doesn't clash.

This puts it all in one place, in English and Chinese.

## How it works

1. **Find a course.** Search 2,363 ZJU courses for spring and summer 2027.
2. **Map it.** See which NUS mods look close, and check their prerequisites.
3. **Build your schedule.** Pick class times, or let it show you weeks that don't clash.
4. **Fill in EduRec.** Copy your answers into the mapping form, box by box.

There's also a ZJU guide for visas, arrival and campus buses. [See everything it does](docs/using-the-app.md).

## Good to know

> [!IMPORTANT]
> **This only helps you see your options.** It never registers you for a course or submits a mapping. You are responsible for your own registration and mappings, so check everything with ZJU and NUS.

- **Course details change.** These were collected on 26 and 27 December 2026.
- **Your work stays in your browser** unless you share it or send feedback, which is public.
- **Ask AI sends what you type to DeepSeek**, and your profile and schedules if you share them. Leave out names, student numbers and grades.
- **This is a student project**, not an official NUS or ZJU one.

## Start on Windows

You only need this to run the app on your own computer.

1. Install [Node 22](https://nodejs.org/).
2. Press the green **Code** button at the top of this page, then **Download ZIP**. Right-click the file, choose **Extract All** and open the new folder.
3. Click the address bar at the top of that window, type `powershell` and press Enter.
4. Get the NUS mods. You only do this once.

   ```powershell
   node scripts/nus.mjs 2026-2027
   ```

5. Start the app, then open <http://127.0.0.1:4180/>. Press Ctrl+C to stop it.

   ```powershell
   node server.mjs
   ```

### Use your own ChatGPT plan

With ChatGPT Plus or Pro, the app on your own computer can use it for **Ask AI**. Open the small menu under the question box, press **Use my ChatGPT plan instead** and sign in. Your questions then go to OpenAI, not DeepSeek.

## Help keep it going

Each new group of exchange students keeps this up to date. You don't need to code. Fixing one translation helps.

[Ways to help](CONTRIBUTING.md) · [Add a semester](docs/semesters.md) · [Update the courses](docs/update-courses.md) · [Developer notes](AGENTS.md)

## Licence

The code and guides are under the [MIT licence](LICENSE), and the icons have [their own](web/licences.txt). Course information belongs to ZJU and its teachers, and module information belongs to NUS.
