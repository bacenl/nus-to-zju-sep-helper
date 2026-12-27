// A menu for trying fonts, sizes, spacing and colour on the real page. app.mjs
// loads it only on this computer and only when the address ends in ?design.
const english = {
  "Segoe UI": "'Segoe UI'",
  "Segoe UI Variable": "'Segoe UI Variable Text','Segoe UI Variable'",
  Arial: "Arial",
  Calibri: "Calibri",
  "Trebuchet MS": "'Trebuchet MS'",
  Verdana: "Verdana",
  Bahnschrift: "Bahnschrift",
  "Georgia (serif)": "Georgia",
};
const chinese = {
  "微软雅黑 YaHei": "'Microsoft YaHei'",
  "等线 DengXian": "DengXian",
  "思源黑体 Noto Sans": "'Noto Sans SC'",
  "黑体 SimHei": "SimHei",
  "楷体 KaiTi": "KaiTi",
  "思源宋体 Noto Serif": "'Noto Serif SC'",
};
const start = {
  english: "Segoe UI",
  chinese: "微软雅黑 YaHei",
  text: 100,
  space: 100,
  accent: "#2159c9",
};
let now = { ...start };
try {
  Object.assign(now, JSON.parse(localStorage.getItem("design")));
} catch {
  // A broken copy starts again from the usual look.
}
// Every size in the style sheets, as written, so each change starts from there.
const sizes = [];
function collect(rules) {
  for (const rule of rules) {
    if (rule.media?.mediaText === "print") continue;
    if (rule.style)
      for (const name of rule.style) {
        const kind =
          name === "font-size"
            ? "text"
            : /^(padding|margin|row-gap|column-gap)/.test(name)
              ? "space"
              : "";
        const value = rule.style.getPropertyValue(name);
        if (kind && /\d(px)/.test(value) && !value.includes("("))
          sizes.push([rule.style, name, value, kind]);
      }
    if (rule.cssRules?.length) collect(rule.cssRules);
  }
}
const own = document.createElement("style");
const box = document.createElement("aside");
box.id = "design";
box.setAttribute("aria-label", "Design menu");
const picker = (key, label, list) =>
  `<label>${label}<select data-design="${key}">${Object.keys(list)
    .map((x) => `<option>${x}</option>`)
    .join("")}</select></label>`;
box.innerHTML = `<details open><summary>Design</summary>
${picker("english", "English font", english)}${picker("chinese", "Chinese font", chinese)}
<label>Text size <output></output><input type="range" min="85" max="125" step="5" data-design="text"></label>
<label>Spacing <output></output><input type="range" min="60" max="150" step="10" data-design="space"></label>
<label>Accent colour<input type="color" data-design="accent"></label>
<div><button type="button" id="designReset">Reset</button><button type="button" id="designCopy">Copy settings</button></div></details>`;
function apply() {
  for (const [style, name, value, kind] of sizes)
    style.setProperty(
      name,
      value.replace(
        /-?[\d.]+px/g,
        (x) => Math.round(parseFloat(x) * now[kind]) / 100 + "px",
      ),
      style.getPropertyPriority(name),
    );
  // The English font has no Chinese in it, so each script gets its own.
  own.textContent = `body, body :is(button, input, select, textarea) { font-family: ${english[now.english] || english[start.english]}, ${chinese[now.chinese] || chinese[start.chinese]}, sans-serif; }
:root { --blue: ${now.accent}; --main: ${now.accent}; --blue-soft: color-mix(in srgb, ${now.accent} 9%, white); }
#design { position: fixed; z-index: 99; right: 16px; bottom: 76px; top: auto; width: 230px; height: auto; max-height: none; padding: 12px 14px; font: 13px/1.4 "Segoe UI", sans-serif; background: var(--pop); border: 1px solid #b9c6dc; border-radius: 12px; box-shadow: 0 12px 34px #0f1c4140; }
#design details { margin: 0; padding: 0; background: none; border: 0; }
#design summary { font-size: 14px; }
#design label { display: block; margin-top: 10px; }
#design :is(select, input) { display: block; width: 100%; margin-top: 3px; padding: 5px 8px; font-size: 13px; }
#design input[type="color"] { height: 34px; }
#design output { float: right; }
#design div { display: flex; gap: 8px; margin-top: 12px; }
#design button { flex: 1; padding: 6px; font-size: 12px; }`;
  for (const field of box.querySelectorAll("[data-design]")) {
    field.value = now[field.dataset.design];
    const out = field.parentElement.querySelector("output");
    if (out) out.textContent = field.value + "%";
  }
  localStorage.setItem("design", JSON.stringify(now));
}
box.addEventListener("input", (e) => {
  const { design } = e.target.dataset;
  now[design] = e.target.type === "range" ? +e.target.value : e.target.value;
  apply();
});
box.querySelector("#designReset").onclick = () => {
  now = { ...start };
  apply();
};
box.querySelector("#designCopy").onclick = async (e) => {
  const text = `English font: ${now.english}\nChinese font: ${now.chinese}\nText size: ${now.text}%\nSpacing: ${now.space}%\nAccent: ${now.accent}`;
  try {
    await navigator.clipboard.writeText(text);
    e.target.textContent = "Copied";
  } catch {
    prompt("Copy these settings", text);
  }
  setTimeout(() => (e.target.textContent = "Copy settings"), 1500);
};
function begin() {
  for (const sheet of document.styleSheets) collect(sheet.cssRules);
  document.head.append(own);
  document.body.append(box);
  apply();
}
document.readyState === "complete" ? begin() : addEventListener("load", begin);
