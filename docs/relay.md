# The page's chat

Ask AI on the public page sends questions to DeepSeek through a small program on Cloudflare, called the relay here. A web page can't keep a secret, so the relay holds the key. Matching, checks and cards run in the student's browser. The app on a student's own computer uses the same relay until they choose their ChatGPT plan or their own key.

The relay writes the instructions, tools, model and answer length itself. The page sends only the conversation, and the profile if sharing is on. Anything else is refused or dropped. The settings are in `relay/site/wrangler.jsonc`, and any `CHAT` but `on` switches the chat off.

## What is kept

Before the first question the chat says where questions go, and nothing is sent until the student chooses whether to include their profile and schedules. The choice stays in their browser and they can change it under the question box.

The relay stores and logs no questions, answers or profiles. Until midnight in China it keeps counts under a browser's random number, scrambled with a secret that also changes then. It never reads the network address. A timer deletes the counts, so they don't wait for the next question. Only a monthly total stays. DeepSeek gets the scrambled number too, so that it can stop abuse without knowing who asked.

Cloudflare's stored logs are off for the counter. Pages has no such setting, and keeps none unless someone turns them on or watches live. Never add a `console.log` to the relay. Cloudflare and DeepSeek handle the requests under their own policies. DeepSeek's (10 February 2026) says data is stored in China, may be used to improve its models and has no fixed end date. It isn't clear about questions sent through an app's key, so the chat says "may".

## Where it runs

| Part               | What it is                                               |
| ------------------ | -------------------------------------------------------- |
| `relay/chat.mjs`   | Checks a request, asks DeepSeek and passes the answer on |
| `relay/limits.mjs` | Counts use                                               |
| `relay/site/`      | The public address, a Cloudflare Pages project           |
| `relay/limits/`    | The counter, a Worker with no address of its own         |

**Why Pages.** Workers normally live at `workers.dev`. On 27 December 2026 a computer on a campus network in China had every connection to `workers.dev` cut, while `pages.dev`, `github.io` and Cloudflare's own site connected. That was tested without a VPN by connecting to known addresses. Looking the names up there could not be tested.

## Setting it up

You need a Cloudflare account and a DeepSeek key. Choose your own project names in the two `wrangler.jsonc` files, and use the site's name for `<project>` below. A new Cloudflare account must open its Workers page once first. Keep `--cwd relay/site` in the Pages commands. Without it, Wrangler 4.177 tried to upload the whole `web` folder instead. From the top folder:

```powershell
npx wrangler login
```

```powershell
npx wrangler deploy -c relay/limits/wrangler.jsonc
```

```powershell
npx wrangler pages project create <project> --production-branch main --cwd relay/site
```

This asks for the key and hides what you type. Cloudflare can't show it again.

```powershell
npx wrangler pages secret put DEEPSEEK_KEY --project-name <project> --cwd relay/site
```

```powershell
npx wrangler pages deploy --cwd relay/site --branch main
```

Then put the address in `chat` in `web/config.json`. It must also be in the `connect-src` list in `web/index.html`, and `scripts/page.mjs` checks that. An empty `chat` turns the page's chat off everywhere.

**Deploy again after changing the instructions or tools** in `web/advisor.mjs`, or a setting. The relay carries its own copy.

## Testing it

`node --test tests/relay.test.mjs` checks the rules. `node tests/browser/relay.mjs` runs the page, the relay's code and a pretend DeepSeek together. Neither needs an account.
