// Draws an NUS module's prerequisites as a graph: the module, then a joint such as
// "one of", then boxes to press. The look follows NUSMods, written from scratch.
import { scale } from "./scale.mjs";
import { begins, met } from "./requirements.mjs";
import { icon } from "./icons.mjs";

const FEW = 8;
// The same rule with as few joints as possible. codes lists every module code, for
// "any module starting with". done is only read for those too many to list.
export function simplify(node, codes = [], done = []) {
  if (!node) return null;
  if (node.prefix) {
    const { prefix, grade, min = 1 } = node;
    const mods = (list) =>
      [...new Set(list)]
        .filter((code) => begins(code, prefix))
        .map((code) => ({ code, grade }));
    const all = mods([...done, ...codes]);
    if (all.length === 1 && min === 1) return all[0];
    if (all.length <= FEW && all.length >= min)
      return { children: all, min, starts: prefix };
    // Too many to list, so only the student's own and a note.
    const own = mods(done);
    return own.length
      ? { children: [...own, { prefix, grade, min }], min, starts: prefix }
      : { prefix, grade, min };
  }
  if (node.code) return node;
  const all = node.min === node.children.length;
  let children = node.children.flatMap((child) => {
    const x = simplify(child, codes, done);
    // "One of A or (one of B or C)" is one of three. The same goes for "all of".
    const same =
      x.children &&
      (all
        ? x.min === x.children.length && !x.starts
        : node.min === 1 && x.min === 1);
    return same ? x.children : [x];
  });
  if (all || node.min === 1) {
    const seen = new Set();
    children = children.filter((x) => {
      const key = x.code && x.code + ":" + x.grade;
      return !key || (!seen.has(key) && seen.add(key));
    });
  }
  if (children.length === 1) return children[0];
  return { children, min: all ? children.length : node.min };
}
// How much of the rule is done, as [2, 3] for "2 of 3".
export function progress(node, done) {
  const need = node.min || 1;
  const have = node.children
    ? node.children.filter((x) => met(x, done)).length
    : +met(node, done);
  return node.children ? [Math.min(have, need), need] : [have, 1];
}
export const jointText = ({ children, min, starts }) =>
  starts
    ? `any ${min > 1 ? min + " " : ""}${starts}…`
    : min === children.length
      ? "all of"
      : min === 1
        ? "one of"
        : `${min} of`;
// A pass is the usual need, so only another one is said.
export const gradeText = (grade) =>
  !grade || grade === "D"
    ? ""
    : grade === "CS"
      ? "CS grade"
      : `${grade} or better`;

// Fills `box`. `rule` is a simplified rule, `ruleOf` gives one for a deeper module, and
// `press` hears about each box pressed. `done` returns the codes the student has.
export function drawTree(box, { module, rule, title, ruleOf, done, press, esc }) {
  // Every box and joint, with the one its line comes from.
  const parts = [];
  const part = (node, from, trail) =>
    parts.push({ node, from, trail }) - 1;
  const at = (id) => box.querySelector(`[data-q="${id}"]`);
  const mark = `<span class="pqMark">${icon("check")}</span>`;

  function leaf(node, from, trail) {
    const id = part(node, from, trail);
    if (node.prefix)
      return `<div class="pqMod pqAny" data-q="${id}"><span><b>Any ${node.min > 1 ? node.min + " " : ""}${esc(node.prefix)}…</b><small>Add yours in My profile</small></span></div>`;
    const { code } = node,
      grade = gradeText(node.grade),
      more = !trail.includes(code) && trail.length < 4 && ruleOf(code);
    return `<div class="pqMod" data-q="${id}"><label><input type="checkbox" data-node="${esc(code)}">${mark}<span><b>${esc(code)}</b><small title="${esc(title(code))}">${esc(title(code))}</small>${grade ? `<em>${esc(grade)}</em>` : ""}</span></label>${more ? `<button type="button" data-more="${esc(code)}" aria-expanded="false" aria-label="What ${esc(code)} needs" title="What ${esc(code)} needs">${icon("down")}</button>` : ""}</div>${more ? '<div class="pqMore" hidden></div>' : ""}`;
  }
  function branch(node, from, trail) {
    if (!node.children) return `<div>${leaf(node, from, trail)}</div>`;
    const id = part(node, from, trail);
    const leaves = node.children.filter((x) => !x.children);
    let rest = node.children,
      tray = "";
    // Many choices sit side by side in one tray.
    if (leaves.length > 4) {
      rest = node.children.filter((x) => x.children);
      const min = node.min === node.children.length ? leaves.length : 1;
      const own = part({ children: leaves, min }, id, trail);
      tray = `<div class="pqTray" data-q="${own}">${leaves.map((x) => leaf(x, own, trail)).join("")}</div>`;
    }
    const text = esc(jointText(node));
    return `<div class="pqNode" role="group" aria-label="${text}"><div class="pqJoint" data-q="${id}">${mark}${text}</div><div class="pqList">${tray}${rest.map((x) => branch(x, id, trail)).join("")}</div></div>`;
  }

  function wires() {
    const svg = box.querySelector(".pqWires"),
      size = scale(),
      // Where something is, in the pixels that the lines are drawn in.
      spot = (el) => {
        const r = el.getBoundingClientRect();
        return Object.fromEntries(
          ["left", "right", "top", "bottom", "width", "height"].map((k) => [k, r[k] / size]),
        );
      },
      base = spot(box),
      lines = ["", ""];
    const draw = (up, el, ok) => {
      const a = spot(up),
        b = spot(el);
      if (!a.width || !b.width) return;
      const y = Math.round(b.top + b.height / 2 - base.top),
        left = Math.round(b.left - base.left);
      let d;
      if (b.left >= a.right) {
        const x0 = Math.round(a.right - base.left),
          y0 = Math.round(a.top + a.height / 2 - base.top),
          x = Math.round((x0 + left) / 2),
          r = Math.min(8, Math.abs(y - y0) / 2),
          s = Math.sign(y - y0);
        d =
          Math.abs(y - y0) < 2
            ? `M${x0} ${y0}H${left}`
            : `M${x0} ${y0}H${x - r}Q${x} ${y0} ${x} ${y0 + s * r}V${y - s * r}Q${x} ${y} ${x + r} ${y}H${left}`;
      } else {
        const x = Math.round(a.left - base.left) + 14,
          y0 = Math.round(a.bottom - base.top);
        // Under a box further right in its tray, the line comes in from above.
        d =
          left >= x + 8
            ? `M${x} ${y0}V${y - 8}Q${x} ${y} ${x + 8} ${y}H${left}`
            : `M${x} ${y0}V${y0 + 7}H${left + 24}V${Math.round(b.top - base.top)}`;
      }
      lines[+ok] += d;
    };
    const isMet = (el) => el.classList.contains("pqMet");
    parts.forEach(({ from }, id) => {
      const el = at(id),
        up = from >= 0 && at(from);
      if (!up || up.matches(".pqTray")) return;
      if (!el.matches(".pqTray")) return draw(up, el, isMet(el));
      // In a tray only the first box of each row gets a line, for the whole row.
      const rows = new Map();
      for (const mod of el.querySelectorAll(":scope > .pqMod"))
        rows.set(mod.offsetTop, [...(rows.get(mod.offsetTop) || []), mod]);
      for (const row of rows.values()) draw(up, row[0], row.some(isMet));
    });
    svg.innerHTML = `<path d="${lines[0]}"/><path class="pqMet" d="${lines[1]}"/>`;
  }
  function update() {
    const have = done(),
      state = [];
    parts.forEach(({ node, from }, id) => {
      const el = at(id),
        up = state[from],
        ok = met(node, have);
      // Another choice already does the job.
      const spare = !ok && !!up && (up.ok || up.spare);
      state[id] = { ok, spare };
      if (!el) return;
      el.classList.toggle("pqMet", ok);
      el.classList.toggle("pqSpare", spare);
      const input = el.querySelector("input");
      if (input) input.checked = have.includes(node.code);
    });
    wires();
  }
  // In a wide window a joint sits in the middle of its branch. The places are worked
  // out with nothing opened and then stay, so only what lies below a press moves. In a
  // long graph the module stays near the top, where it can be seen.
  const LOW = 230;
  function settle() {
    const tree = box.firstElementChild,
      open = [...box.querySelectorAll(".pqMore:not([hidden])")];
    for (const el of open) el.hidden = true;
    tree.classList.remove("settled");
    const size = scale(),
      top = [tree.firstElementChild, tree.querySelector(".pqJoint")];
    const spots = [...box.querySelectorAll(".pqRoot, .pqJoint, .pqList")]
      .filter((el) => !el.closest(".pqMore"))
      .map((el) => {
        const own = el.getBoundingClientRect(),
          up = el.parentElement.getBoundingClientRect(),
          at = (own.top - up.top) / size;
        return [
          el,
          top.includes(el) ? Math.min(at, LOW - own.height / size / 2) : at,
        ];
      });
    for (const [el, at] of spots) el.style.setProperty("--at", at + "px");
    // The whole graph sits in the middle. A tray takes all the room it can get.
    tree.style.setProperty("--mid", "0px");
    const { left, right } = tree.getBoundingClientRect();
    const end = Math.max(
      left,
      ...[...tree.querySelectorAll(".pqRoot, .pqTray, .pqMod")].map(
        (el) => el.getBoundingClientRect().right,
      ),
    );
    tree.style.setProperty("--mid", Math.max(0, (right - end) / size / 2) + "px");
    tree.classList.add("settled");
    for (const el of open) el.hidden = false;
  }

  const root = part(rule, -1, []);
  box.innerHTML = `<div class="pqAcross"><div class="pqRoot" data-q="${root}"><b>${esc(module.code)}</b><small>${esc(module.title || "")}</small></div>${branch(rule, root, [module.code])}</div><svg class="pqWires" aria-hidden="true"></svg>`;
  box.onchange = (e) => {
    const { node } = e.target.dataset;
    if (!node) return;
    press(node, e.target.checked);
    update();
  };
  box.onclick = (e) => {
    const btn = e.target.closest("[data-more]");
    if (!btn) return;
    const mod = btn.closest(".pqMod"),
      more = mod.nextElementSibling,
      open = more.hidden;
    if (open && !more.firstChild) {
      const id = +mod.dataset.q,
        { code } = parts[id].node;
      more.innerHTML = branch(ruleOf(code), id, [...parts[id].trail, code]);
    }
    more.hidden = !open;
    btn.setAttribute("aria-expanded", open);
    update();
  };
  let width;
  new ResizeObserver(() => {
    if (width !== box.clientWidth) settle();
    width = box.clientWidth;
    wires();
  }).observe(box);
  settle();
  update();
}
