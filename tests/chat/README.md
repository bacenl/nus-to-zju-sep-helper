# Testing the chat's answers

73 questions from invented students, from "find me a UE" to "email the prof to move the class". A third are deliberately awkward: a friend's exact classes, a long lunch every day, or things the app can't do. Code checks each answer against the course list, so a pass doesn't depend on anyone's opinion.

| File          | What it does                                                          |
| ------------- | --------------------------------------------------------------------- |
| `cases.mjs`   | The students, their questions and what a right answer needs           |
| `run.mjs`     | Opens the real app in Chrome, asks each question, saves the answers   |
| `grade.mjs`   | Checks the saved answers and prints the pass rate, time and data sent |
| `modules.mjs` | Works out possible mappings on its own, to check the app's            |

You need a full course list, `web/nus.json` and Chrome.

With a real AI, through an app that is already running and signed in:

```
node tests/chat/run.mjs --out scratch/chat/real --relay http://127.0.0.1:4180
node tests/chat/grade.mjs scratch/chat/real
```

This uses up part of your ChatGPT allowance. Add `--only fun,ue-map` for a few questions.

Without one, leave out `--relay`. Something else then plays the AI: it reads `GET /next` and replies to `POST /answer` with `{"text": "…", "calls": [{"name": "…", "arguments": {}}]}`. Times then include that stand-in's own speed, so only compare runs that used the same one.

`--app FOLDER` tests another copy of the app, which is how to compare before and after a change.
