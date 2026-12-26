const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export function verified(text, c) {
  const flat = text.replace(/\s/g, "");
  const labelled = text.match(/课程代码\s*[:：]?\s*([A-Z0-9_-]{5,})/);
  if (labelled && labelled[1] !== c.code) return false;
  return (
    (flat.includes(c.zh.replace(/\s/g, "")) ||
      flat.includes(c.code) ||
      (c.old && flat.includes(c.old))) &&
    /简介|教学大纲|教学内容|课程介绍|考核方式|课程描述|课程概要|教学目标|course(description|overview|introduction|summary|syllabus)/i.test(
      flat,
    ) &&
    !/已获得学分|选课搜索引擎|个人信息|学号[:：]|统一身份认证|查询教学班/.test(
      flat,
    )
  );
}
export async function capture(page, c, { timeout = 13000, onFrame } = {}) {
  const ctx = page.context(),
    before = new Set(ctx.pages()),
    url = page.url();
  const title = page
    .locator('[id="kcmc_' + c.code + '"]')
    .getByText(c.zh, { exact: true });
  const link =
    (await title.count()) === 1
      ? title
      : page.getByRole("link", { name: c.zh, exact: true });
  if ((await link.count()) !== 1)
    throw Error("Cannot uniquely identify " + c.code);
  const popupList = () => ctx.pages().filter((p) => !before.has(p));
  await link.click({ timeout: 8000 });
  const stop = Date.now() + timeout;
  let previous = "",
    stable = 0;
  while (Date.now() < stop) {
    await pause(400);
    for (const view of [...popupList(), page]) {
      if (view.isClosed()) continue;
      if (
        (await view.locator("input[type=password]:visible").count()) ||
        /login_(?:s?login)|cas\/login/i.test(view.url())
      )
        throw Error("ZJU login expired. Sign in again.");
      const panel = view
        .locator(
          ".modal:visible,[role=dialog]:visible,.layui-layer:visible,.bootbox:visible,.ui-dialog:visible",
        )
        .last();
      const scopes = [],
        frameUrls = new Map();
      if (view !== page || view.url() !== url)
        scopes.push(view.locator("body"));
      if (await panel.count()) scopes.push(panel);
      for (const frame of view.frames().slice(1)) {
        if (
          !(await frame
            .frameElement()
            .then((el) => el.isVisible())
            .catch(() => false))
        )
          continue;
        const body = frame.locator("body");
        scopes.push(body);
        frameUrls.set(body, frame.url());
      }
      for (const scope of scopes) {
        const text = await scope
          .evaluate(
            (root) => {
              // Copy rendered fields too, since innerText skips textarea contents.
              const rows = [];
              function walk(n) {
                if (n.nodeType === 3) {
                  rows.push(n.textContent);
                  return;
                }
                if (
                  n.nodeType !== 1 ||
                  n.matches(
                    "script,style,noscript,button,[hidden],input[type=hidden]",
                  )
                )
                  return;
                const style = getComputedStyle(n);
                if (style.display === "none" || style.visibility === "hidden")
                  return;
                const block =
                  /^(block|flex|grid|table-row|list-item)$/.test(
                    style.display,
                  ) || n.tagName === "BR";
                if (block) rows.push("\n");
                if (
                  n.matches(
                    "textarea,input[type=text],input:not([type]),select",
                  )
                )
                  rows.push(
                    n.matches("select")
                      ? n.selectedOptions[0]?.text || ""
                      : n.value,
                  );
                else for (const child of n.childNodes) walk(child);
                if (n.matches("td,th")) rows.push("\t");
                if (block) rows.push("\n");
              }
              walk(root);
              return rows
                .join("")
                .split(/\r?\n/)
                .map((x) => x.trim())
                .filter((x) => x && !/^(关闭|返回|打印|×|Close)$/.test(x))
                .join("\n");
            },
            undefined,
            { timeout: 1500 },
          )
          .catch(() => "");
        if (!verified(text, c) || /加载中|loading\.\.\./i.test(text)) continue;
        if (previous !== text) {
          previous = text;
          stable = Date.now();
        }
        if (Date.now() - stable < 850) continue;
        if (frameUrls.has(scope)) onFrame?.(frameUrls.get(scope));
        if (view !== page) await view.close();
        else if (page.url() !== url) await page.goBack();
        else if (await panel.count()) {
          const close = panel
            .locator("button,a")
            .filter({ hasText: /^\s*(关\s*闭|×|Close)\s*$/i })
            .first();
          if (await close.isVisible())
            await close.click({ timeout: 2000 }).catch(() => {});
          await panel
            .waitFor({ state: "hidden", timeout: 1500 })
            .catch(() => {});
        }
        if (await panel.isVisible().catch(() => false))
          await page.keyboard.press("Escape");
        return text;
      }
    }
  }
  throw Error(
    "No matching outline opened for " +
      c.code +
      " — check the login and the Chinese title link.",
  );
}
