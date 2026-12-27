import { parseListing } from "../../web/core.mjs";
import { verified } from "./outline.mjs";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export function merge(previous, next) {
  const items = new Map(previous.map((c) => [c.code, c]));
  for (const c of next) {
    const old = items.get(c.code);
    items.set(
      c.code,
      old && old.zh === c.zh
        ? {
            ...old,
            ...c,
            sections: c.sections.length ? c.sections : old.sections,
            outline: c.outline || old.outline,
          }
        : c,
    );
  }
  return [...items.values()];
}
// Learn a course URL only from a successful detail navigation in this login.
// No POSTs, cookies, headers, account IDs or URLs are written to the cache.
export function derive(url, c) {
  const u = new URL(url);
  if (
    u.origin !== "https://zdbk.zju.edu.cn" ||
    !u.pathname.startsWith("/jwglxt/") ||
    u.username ||
    u.password
  )
    return;
  const fields = [...u.searchParams].filter(
    ([k, v]) =>
      /^(?:kch|kch_id|kcdm|coursecode|code)$/i.test(k) && v === c.code,
  );
  if (fields.length !== 1) return;
  const [field] = fields[0];
  return (code) => {
    if (!/^[A-Z0-9_-]{5,24}$/.test(code)) throw Error("Invalid course code");
    const next = new URL(u);
    next.searchParams.set(field, code);
    return next.href;
  };
}
export async function direct(page, url, c) {
  const r = await page.request.get(url, { timeout: 10000, maxRedirects: 0 });
  try {
    if ([401, 403, 429].includes(r.status()) || r.status() >= 500)
      throw Error("Stop on portal status " + r.status());
    if (!r.ok() || !r.headers()["content-type"]?.includes("text/html")) return;
    const html = await r.text();
    if (/login_slogin|type=["']password/i.test(html))
      throw Error("ZJU login expired");
    // Parse as inert text, without opening another portal window.
    const text = await page.evaluate((source) => {
      const doc = new DOMParser().parseFromString(source, "text/html");
      doc
        .querySelectorAll(
          "script,style,button,iframe,[hidden],input[type=hidden],noscript",
        )
        .forEach((n) => n.remove());
      doc
        .querySelectorAll("input[type=text],textarea")
        .forEach((n) => n.replaceWith(n.value));
      doc
        .querySelectorAll("br,td,th,p,div,tr,li")
        .forEach((n) => n.after("\n"));
      return doc.body.textContent
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .join("\n");
    }, html);
    if (
      text.includes(c.code) &&
      text.includes(c.zh) &&
      verified(text, c) &&
      text.includes("英文课程简介") &&
      text.length > 220
    )
      return text;
  } finally {
    await r.dispose();
  }
}
export async function loadIndex(page, query) {
  const box = page.locator("#cxnr_1_cx");
  if (!query || query.length > 60 || !(await box.isVisible()))
    throw Error("Open 搜索引擎 with course name contains selected.");
  await box.fill(query);
  const body = page.locator("body");
  await page.getByRole("button", { name: "查询教学班", exact: true }).click();
  await wait(1200);
  let seen = 0,
    unchanged = 0;
  for (let attempt = 0; attempt < 26; attempt++) {
    const text = await body.innerText();
    if (/统一身份认证|重新登录/.test(text)) throw Error("ZJU login expired");
    const courses = parseListing(text);
    if (!courses.length && text.includes("无可选课程")) return [];
    if (courses.length && courses.every((c) => c.zh.includes(query))) {
      if (courses.length === seen) unchanged++;
      else {
        seen = courses.length;
        unchanged = 0;
      }
      const more = page.locator("#nextPage");
      if (courses.length >= 50 || (!(await more.isVisible()) && unchanged >= 1))
        return courses.slice(0, 50);
      if (unchanged === 1 && (await more.isVisible()))
        await more.click({ timeout: 3000 });
      if (unchanged >= 6)
        throw Error("Load more stalled. Run a narrower query.");
    }
    await wait(550);
  }
  throw Error("Search did not settle for " + query);
}
