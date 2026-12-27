// Reads the bus timetable (bus.json) and questions (guide.json). No page code,
// so Ask AI and the travel warnings can use it too.
const runs = {
  daily: () => true,
  weekday: (day) => day < 5,
  weekend: (day) => day > 4,
  "mon-thu": (day) => day < 4,
};

// Buses from one campus to another, earliest first. day is 0 for Monday.
// Staff and graduate buses are left out unless asked for in riders.
export function busesBetween(bus, from, to, options = {}) {
  const { day, after = "", riders = ["student", "spare"] } = options;
  const found = [];
  for (const trip of bus.trips) {
    if (day !== undefined && !runs[trip.days](day)) continue;
    if (!riders.includes(trip.rider)) continue;
    const start = trip.stops.findIndex(([id]) => id === from);
    const end = trip.stops.findIndex(([id], i) => i > start && id === to);
    if (start < 0 || end < 0) continue;
    const { stops, ...rest } = trip;
    const depart = stops[start][1];
    // Some stops have no time. The next timed stop still gives the order.
    const order = stops.slice(start).find(([, time]) => time)?.[1] ?? "";
    if ((depart ?? order) >= after)
      found.push({ ...rest, depart, arrive: stops[end][1], order });
  }
  return found
    .sort((a, b) => a.order.localeCompare(b.order))
    .map(({ order, ...trip }) => trip);
}

const words = (text) =>
  text
    .toLowerCase()
    .replaceAll("wi-fi", "wifi")
    .replace(/['’]/g, "")
    .match(/[a-z0-9]+|[㐀-鿿]+/g) ?? [];
const skip = new Set(
  "a an and are at can do does dont for from get how i in is it me my of on or the there to what when where which will with".split(
    " ",
  ),
);

// Questions that match the most words that matter, best first. No words gives all.
// An answer as one line to read first and short points after it. The words are
// unchanged, so guide.json stays plain text.
export function points(answer) {
  const sentences = answer.split(/\n\n|(?<=[.?!])\s+(?=[A-Z“])/);
  // "Yes." alone says too little.
  const lead = sentences.splice(0, sentences[0].length < 20 ? 2 : 1).join(" ");
  return { lead, rest: sentences };
}
export function findAnswers(guide, query) {
  const all = words(query);
  const useful = all.filter((word) => !skip.has(word));
  const wanted = useful.length ? useful : all;
  if (!wanted.length) return guide.questions;
  const topics = new Map(guide.topics.map((t) => [t.id, t.title]));
  // "mappings" should find "mapping", and "map" should find both.
  const hit = (list, word) => {
    const stem = word.length > 4 ? word.replace(/s$/, "") : word;
    return list.some((other) => other.startsWith(stem));
  };
  const found = guide.questions.map((item) => {
    const title = words(item.q);
    const also = words((item.words ?? []).join(" "));
    const rest = words(`${item.a} ${topics.get(item.topic)}`);
    const scores = wanted.map((word) =>
      hit(title, word) ? 3 : hit(also, word) ? 2 : hit(rest, word) ? 1 : 0,
    );
    return {
      item,
      matched: scores.filter(Boolean).length,
      score: scores.reduce((a, b) => a + b),
    };
  });
  const most = Math.max(...found.map(({ matched }) => matched));
  return found
    .filter(({ matched }) => matched && matched === most)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}
