# Hosting and privacy

What the app promises students is in web/privacy.mjs, behind the **Privacy** button. Change it in the same commit as anything that starts sending something new.

## Where it runs

The page is on GitHub Pages. Ask AI goes through a small relay on Cloudflare.

On 27 December 2026 public test machines inside mainland China opened sample addresses. github.io answered 23 of 24 times, pages.dev 24 of 24, api.nusmods.com 9 of 12 and workers.dev 0 of 12. Most were in data centres, so a phone may differ. GreatFire also lists github.io and pages.dev as sometimes disrupted. Moving the page to another address later would leave every student's saved work behind at the old one, unless they carry it over with a backup file.

Cloudflare Pages refuses files over 25 MiB, so hosting the page there means splitting outlines.json first.

## Who receives what

| When                   | Who            | What they get                                                                                  |
| ---------------------- | -------------- | ---------------------------------------------------------------------------------------------- |
| Opening the page       | GitHub         | The internet address, which it [logs for security][pages]                                      |
| Ask AI on the page     | Cloudflare     | The internet address, and the question as it passes through                                    |
| Ask AI on the page     | DeepSeek       | The question, the chat so far, what the app looked up, and the profile and schedules if shared |
| Own ChatGPT or API key | That service   | The same as DeepSeek above                                                                     |
| Opening an NUS module whose prerequisites we don't have | NUSMods        | The internet address and one public module code                                                |
| Send feedback          | GitHub, public | The text, the open screen or course, and the window size                                       |
| Opening a shared link  | GitHub         | Only that the page was opened. Browsers never send the part after #                            |

The transcript is read inside the browser. Nothing else is contacted: the page's own policy in web/index.html blocks it.

## Logs

- **The page** writes nothing to the console or to any log.
- **The local app** keeps its last 200 steps in memory until it stops, with times, statuses and error codes only. While no GitHub repository is set, feedback is saved in `data/feedback.jsonl` on that computer.
- **The relay** has Cloudflare's stored logs switched off. It keeps counts under a scrambled browser number until midnight in China, and never reads the network address.
- **The course collector** saves course data, not student data. The collected files stay out of Git.
- **What we can't switch off:** GitHub records the internet address of each visit. Cloudflare handles the address of each question. DeepSeek and NUSMods follow their own policies.

## DeepSeek

- Its [privacy policy][policy] (10 February 2026) stores data in China, sets no fixed time for deleting it, and allows its use to improve models. It lists a right to opt out by writing to them. It doesn't say clearly whether this covers questions sent with an API key, so the app says "may".
- Its [developer terms][terms] (29 April 2026) make whoever owns the key responsible for the app's users. They must be told how their data is handled, agree or have another legal basis, and be told that answers are AI-generated.

[pages]: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
[policy]: https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html
[terms]: https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html
