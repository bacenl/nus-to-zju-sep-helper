// The Privacy window. Each line has to match what the app really does, so change it
// together with anything that starts sending something new. See docs/privacy.md.
const link = (url, text) =>
  `<a href="${url}" target="_blank" rel="noreferrer">${text}</a>`;

// `hosted` is the public page, not a copy on the student's computer. `chat` is the
// address of the page's Ask AI, if there is one.
export function privacy({ hosted, chat }) {
  const ai = chat
    ? `<b>Ask AI:</b> your questions go to DeepSeek, which may keep them and use them to improve its AI. Your profile and schedules go only if you share them. The questions pass through our relay on Cloudflare, which doesn't save them. It counts them for each browser under a scrambled number, deleted every day, so that Ask AI keeps working for everyone. ${link("https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html", "DeepSeek's policy")}`
    : "";
  const own = hosted
    ? ""
    : `<b>Ask AI with your own ChatGPT or key:</b> your questions go to OpenAI, or the service you set up. Your profile and schedules go too if you share them.`;
  const leaves = [
    hosted &&
      `<b>Opening this page:</b> GitHub hosts it and records your internet address, as most websites do. ${link("https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement", "GitHub's policy")}`,
    ai,
    own,
    "<b>Share:</b> the link itself holds the schedules you tick. Anyone who has it can read them.",
    "<b>Send feedback:</b> it opens a public GitHub post for you to check first.",
    "<b>Opening an NUS module:</b> if we don't have its prerequisites, NUSMods sees which module you looked up, and your internet address.",
  ].filter(Boolean);
  return `<div class="privacy"><h2>Privacy</h2>
<p>You can plan everything without sending us anything. There are no accounts, ads or tracking, and we can't see what you save.</p>
<h3>Stays on this device</h3>
<p>Your modules, schedules, notes and last Ask AI chat, until you delete them. A transcript is read here too, and only its modules are kept. On a shared computer, clear this site's data when you finish.</p>
<h3>${hosted ? "Leaves this device" : "Leaves only when you use it"}</h3>
<ul>${leaves.map((x) => `<li>${x}</li>`).join("")}</ul></div>`;
}
