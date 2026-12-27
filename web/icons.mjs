// The one set of icons: plain lines in the colour of the words beside them.
// Shapes are from Lucide (https://lucide.dev), ISC licence,
// Copyright (c) Lucide Contributors. Parts are from Feather, MIT licence,
// Copyright (c) 2013-present Cole Bemis. Both are in full in licences.txt.
const shapes = {
  place:
    '<path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  term: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  star: '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.1-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  bus: '<rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M12 3v8M7 18v3M17 18v3M8 14.5h.01M16 14.5h.01"/>',
  warn: '<path d="M12 3 2 20h20zM12 10v4M12 17h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
};
export const icon = (name) =>
  `<svg class="icon i-${name}" viewBox="0 0 24 24" aria-hidden="true">${shapes[name]}</svg>`;
Object.assign(shapes, {
  share: '<path d="M12 15V2M7 7l5-5 5 5M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
  // Each has a filled twin for when it is on.
  starred: shapes.star,
  save: shapes.bookmark,
  saved: shapes.bookmark,
  bad: shapes.close,
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4.5M12 8h.01"/>',
  trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M6 6l1 14a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-14M10 11v6M14 11v6"/>',
  paint:
    '<path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4.5 4H15a2 2 0 0 0-1.5 3.3A1.6 1.6 0 0 1 12 22z"/><path d="M7.5 12h.01M9.5 8h.01M14.5 7.5h.01M17.5 11h.01"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  unseen:
    '<path d="M9.9 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.4 3.3M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20"/>',
  want: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.8-4.8"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  next: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  out: '<path d="M7 17 17 7M8 7h9v9"/>',
  expand: '<path d="M15 3h6v6M21 3l-7 7M9 21H3v-6M3 21l7-7"/>',
  shrink: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  send: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  filter:
    '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
  swap: '<path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/>',
});
// Text can hold one of these marks. The page shows the icon in its place.
const marks = {
  "✓": "check",
  "✕": "bad",
  "★": "starred",
  "☆": "star",
  "⚠": "warn",
  "🔒": "lock",
  "🚌": "bus",
  "⚙": "gear",
  "←": "back",
  "→": "next",
  "↗": "out",
  "⇄": "swap",
};
const any = new RegExp(`[${Object.keys(marks).join("")}]`, "gu");
// Changes the words between tags and leaves the tags and their labels alone.
export const icons = (html) =>
  String(html)
    .split(/(<[^>]*>)/)
    .map((part) =>
      part[0] === "<"
        ? part
        : part.trim() === "×"
          ? icon("close")
          : part.replace(any, (mark) => icon(marks[mark])),
    )
    .join("");
// The same for an element that is already on the page.
export function drawIcons(element) {
  element.innerHTML = icons(element.innerHTML);
  return element;
}
