// Finds days that need a trip between campuses, and a bus for each trip.
import { clock, days, starts } from "./core.mjs";
import { busesBetween } from "./guide.mjs";

const prefixes = {
  紫金港: "zijingang",
  玉泉: "yuquan",
  西溪: "xixi",
  华家池: "huajiachi",
  之江: "zhijiang",
};
export const campusNames = {
  zijingang: "Zijingang",
  yuquan: "Yuquan",
  xixi: "Xixi",
  huajiachi: "Huajiachi",
  zhijiang: "Zhijiang",
};
// The campus of a class, or "" when a room names none or its rooms disagree.
export function campusOf(section) {
  const found = new Set(
    (section?.room || "")
      .split(/[;；]/)
      .filter((r) => r.trim())
      .map(
        (r) =>
          Object.entries(prefixes).find(([zh]) => r.trim().startsWith(zh))?.[1],
      ),
  );
  const [only] = found;
  return found.size === 1 && only ? only : "";
}
// picks are { course, section }. Neighbouring classes on one day are compared.
export function trips(picks, term) {
  const all = picks
    .filter(({ section }) => !term || section.term.includes(term))
    .flatMap(({ course, section }) =>
      section.meetings.map((m) => ({
        ...m,
        course,
        campus: campusOf(section),
      })),
    )
    .sort((a, b) => a.day - b.day || a.start - b.start);
  const found = [];
  all.forEach((a, i) => {
    const b = all.find(
      (x, j) =>
        j > i &&
        x.day === a.day &&
        x.start > a.end &&
        !(x.weeks && a.weeks && x.weeks !== a.weeks),
    );
    if (!b || !a.campus || !b.campus || a.campus === b.campus) return;
    const trip = {
      day: a.day,
      from: a.campus,
      to: b.campus,
      leave: clock(a).split("–")[1],
      start: starts[b.start - 1],
      after: a.course,
      before: b.course,
    };
    const same = (t) =>
      ["day", "from", "to", "leave", "start"].every((k) => t[k] === trip[k]);
    if (!found.some(same)) found.push(trip);
  });
  return found;
}
// The first bus with listed times that arrives before class, leaving at least five
// minutes to reach it. A student bus wins over one that takes students only when
// seats are left.
export function busFor(bus, trip) {
  const [h, m] = trip.leave.split(":").map(Number);
  const ready = h * 60 + m + 5;
  const after = [Math.floor(ready / 60), ready % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
  const inTime = busesBetween(bus, trip.from, trip.to, {
    day: trip.day,
    after,
  }).filter((b) => b.depart && b.arrive && b.arrive <= trip.start);
  return inTime.find((b) => b.rider === "student") || inTime[0];
}
export function tripText(bus, t) {
  const found = bus && busFor(bus, t);
  return {
    ok: found?.rider === "student",
    // What the bus window needs to show this trip.
    trip: { from: t.from, to: t.to, day: t.day, after: t.leave },
    text:
      `${days[t.day]}: ${t.after.title} ends ${t.leave} at ${campusNames[t.from]}, then ${t.before.title} starts ${t.start} at ${campusNames[t.to]}. ` +
      (!found
        ? "No bus we know of arrives in time."
        : found.rider === "student"
          ? `Student bus ${found.depart}, arrives ${found.arrive}.`
          : `Staff bus ${found.depart}, arrives ${found.arrive}, but only if seats are left.`),
  };
}
