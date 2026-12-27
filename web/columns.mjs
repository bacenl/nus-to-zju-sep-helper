// The handle between two columns. Drag it, or use the arrow keys. A double-click brings
// the normal widths back. How narrow a column may get is in style.css, as --least-left
// and --least-right on the element around both.
import { scale } from "./scale.mjs";
import "./storage.mjs";
import { tidyColumns } from "./keep.mjs";

const saved = () => tidyColumns(localStorage.getItem("columns"));

// `name` is what the width is saved under. `scrollers` finds what scrolls on each side,
// and `items` the cards or parts in it, one of which stays where the student sees it.
export function makeDivider(handle, name, { scrollers, items }) {
  const box = handle.parentElement,
    left = handle.previousElementSibling;
  const sizes = () => {
    const css = getComputedStyle(box),
      px = (x) => parseFloat(css.getPropertyValue(x)) || 0;
    const room =
      box.clientWidth -
      parseFloat(css.paddingLeft) -
      parseFloat(css.paddingRight) -
      handle.offsetWidth;
    return { room, low: px("--least-left"), high: room - px("--least-right") };
  };
  // For screen readers. Without room to move there is no handle.
  function tell() {
    const { room, low, high } = sizes();
    handle.classList.toggle("stuck", high - low < 40);
    const percent = (x) => Math.round((100 * x) / room);
    handle.ariaValueMin = percent(low);
    handle.ariaValueMax = percent(high);
    handle.ariaValueNow = percent(left.offsetWidth);
  }
  // What is in view on each side, and where. A side at its very top stays there.
  function look() {
    return scrollers(box).flatMap(([scroller, side]) => {
      if (!scroller.scrollTop) return [];
      const page = scroller === document.scrollingElement,
        edge = () => (page ? 0 : scroller.getBoundingClientRect().top),
        from = edge(),
        to = from + scroller.clientHeight * (page ? 1 : scale());
      const all = [...side.querySelectorAll(items)].map((el) => [
        el,
        el.getBoundingClientRect(),
      ]);
      const [el, r] =
        all.find(([, r]) => r.height && r.top >= from && r.top < to) ||
        all.findLast(([, r]) => r.top < from && r.bottom > from) ||
        [];
      return el ? [{ scroller, el, edge, page, top: r.top - from }] : [];
    });
  }
  function steady(view) {
    for (const { scroller, el, edge, page, top } of view)
      if (el.isConnected)
        scroller.scrollBy({
          top:
            (el.getBoundingClientRect().top - edge() - top) /
            (page ? 1 : scale()),
          behavior: "instant",
        });
  }
  function put(share, view = look()) {
    box.classList.toggle("split", share != null);
    if (share == null) box.style.removeProperty("--split");
    else box.style.setProperty("--split", share);
    steady(view);
    // Cards that came into view are drawn now, and may have another height.
    requestAnimationFrame(() => steady(view));
    tell();
  }
  function move(width, view) {
    const { room, low, high } = sizes();
    const share = Math.max(low, Math.min(width, high)) / room;
    put(+share.toFixed(4), view);
  }
  function save() {
    const all = saved(),
      share = parseFloat(box.style.getPropertyValue("--split"));
    if (share) all[name] = share;
    else delete all[name];
    if (Object.keys(all).length)
      localStorage.setItem("columns", JSON.stringify(all));
    else localStorage.removeItem("columns");
  }

  handle.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    // No text gets selected on the way.
    e.preventDefault();
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(e.pointerId);
    const from = e.clientX,
      width = left.offsetWidth,
      view = look();
    let moved = false;
    const drag = (e) => {
      if (!moved && Math.abs(e.clientX - from) < 3) return;
      moved = true;
      move(width + (e.clientX - from) / scale(), view);
    };
    document.documentElement.classList.add("resizing");
    handle.addEventListener("pointermove", drag);
    handle.addEventListener(
      "lostpointercapture",
      () => {
        handle.removeEventListener("pointermove", drag);
        document.documentElement.classList.remove("resizing");
        if (moved) save();
      },
      { once: true },
    );
  });
  handle.addEventListener("dblclick", () => {
    put(null);
    save();
  });
  handle.addEventListener("keydown", (e) => {
    const { low, high } = sizes(),
      now = left.offsetWidth;
    const to = {
      ArrowLeft: now - 24,
      ArrowRight: now + 24,
      Home: low,
      End: high,
    }[e.key];
    if (to == null || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    move(to);
    save();
  });
  put(saved()[name], []);
  new ResizeObserver(tell).observe(box);
}

makeDivider(document.querySelector("main > .divider"), "main", {
  scrollers: (box) => [
    [document.scrollingElement, box.querySelector("section")],
    [box.querySelector("#results"), box.querySelector("#results")],
  ],
  items: "[data-row], .pick, #grid, #alerts > *, #steps",
});
