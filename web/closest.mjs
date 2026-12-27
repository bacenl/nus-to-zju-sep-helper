// The ZJU courses that teach something close to an NUS module when no title matches.
// NUS writes in English and most ZJU outlines are only in Chinese, so the words are
// carried over with the course list's own pairs of Chinese and English titles. These
// are ideas to check and never a mapping. No page code.
import { stems } from "./requirements.mjs";
import { englishPart } from "./zju.mjs";

// Words any description uses.
const common = stems(
  `able about activities also among analyse analyze and application approaches aim aims
  aspects assessment basic based between build both broad common concepts context
  cover covers course courses critical current design develop development different
  discuss emphasis enable engineering equip examine example examples expected explore
  field focus foundation fundamental fundamentals gain general good have how important
  include includes including into introduce introduces introduction issues key
  knowledge learn learning lecture lectures main major methods model models module
  modules more new objective objectives other perspective perspectives practical practice principles
  problem problems process project provide provides range real relevant research role
  science sciences selected several skill skills solve some strategies students study such system systems
  techniques technology their them theory these they this tools topic topics
  understand understanding use used using various well what which while will with work world`,
);
const chinese = (text) => text.replace(/[^\u4e00-\u9fff]+/g, " ");
function grams(text) {
  const out = new Set();
  for (const run of chinese(text).split(" "))
    for (let n = 2; n <= 4; n++)
      for (let i = 0; i + n <= run.length; i++) out.add(run.slice(i, i + n));
  return out;
}
// What the outline says the course is about, before the aims and the weekly plan.
const intro = (text) =>
  (
    /课程简介\s*\n([\s\S]*?)(?=\n\s*(?:教学大纲|二、|英文课程简介))/.exec(
      text,
    )?.[1] || text.slice(0, 1200)
  ).slice(0, 1500);
const add = (map, key, n = 1) => map.set(key, (map.get(key) || 0) + n);

export function closestFinder(courses, outline) {
  let ready;
  function prepare() {
    const words = new Map(),
      chars = new Map(),
      pairs = new Map(),
      seen = new Map();
    const all = courses.map((c) => {
      const title = stems(c.title || ""),
        zh = grams(c.zh || ""),
        about = outline(c) || "";
      const text = new Set([
        ...title,
        ...stems(englishPart(about).slice(0, 2500)),
      ]);
      for (const w of title) {
        add(words, w);
        if (!pairs.has(w)) pairs.set(w, new Map());
        for (const g of zh) add(pairs.get(w), g);
      }
      for (const g of zh) add(chars, g);
      for (const w of text) add(seen, w);
      return { c, title, text, zh: c.zh || "", about: intro(about) };
    });
    // "network" and 网络 turn up in the same titles again and again.
    const inChinese = new Map();
    for (const [w, found] of pairs) {
      const best = [...found]
        .filter(([, n]) => n > 1)
        .map(([g, n]) => [g, (2 * n) / (words.get(w) + chars.get(g))])
        .filter(([, x]) => x >= 0.4)
        .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
        .slice(0, 2);
      if (best.length)
        inChinese.set(
          w,
          best.map(([g]) => g),
        );
    }
    ready = { all, seen, inChinese };
  }
  const kept = new Map();
  return (m, limit = 10) => {
    if (kept.has(m.code)) return kept.get(m.code);
    if (!ready) prepare();
    const { all, seen, inChinese } = ready;
    const weight = (w) => Math.log(2 + all.length / (1 + (seen.get(w) || 0)));
    const title = stems(m.title),
      said = [...stems(m.description || "")].filter(
        (w) => !common.has(w) && !title.has(w),
      );
    const subject = [...title].filter((w) => !common.has(w));
    const main = subject.length ? subject : [...title];
    const level = +/\d/.exec(m.code)?.[0];
    // "Accounting for Decision Makers" is about accounting first.
    const after = stems(
      /\b(?:for|using|with|in)\b(.*)$/i.exec(m.title)?.[1] || "",
    );
    const worth = (w) => weight(w) * (after.has(w) ? 0.4 : 1);
    const whole = main.reduce((n, w) => n + worth(w), 0) || 1;
    const has = (w, zh) => inChinese.get(w)?.some((g) => zh.includes(g));
    const sum = (list, by = weight) => list.reduce((n, w) => n + by(w), 0);
    const found = all
      .map((x) => {
        const inTitle = main.filter((w) => x.title.has(w) || has(w, x.zh));
        const inText = main.filter(
          (w) => !inTitle.includes(w) && (x.text.has(w) || has(w, x.about)),
        );
        const also = said.filter(
          (w) => x.text.has(w) || has(w, x.zh + x.about),
        );
        const extra = [...x.title].filter(
          (w) => !common.has(w) && !title.has(w) && !said.includes(w),
        ).length;
        const own = +/\d/.exec(x.c.code)?.[0];
        return {
          c: x.c,
          score:
            (sum(inTitle, worth) + sum(inText, worth) * 0.35) / whole +
            Math.min(sum(also) / 40, 0.5) +
            // Making Sense of Society never says "sociology" in its title.
            Math.min(
              sum(also.filter((w) => x.title.has(w) || has(w, x.zh))) / 12,
              0.6,
            ) -
            extra * 0.12 -
            (/实验|实习|实践|lab|experiment/i.test(x.zh + x.c.title) &&
            !/lab|experiment|practic/i.test(m.title)
              ? 0.4
              : 0) -
            Math.max(0, Math.abs(own - level) - 1) * 0.08,
        };
      })
      .filter((x) => x.score >= 0.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    kept.set(m.code, found);
    return found;
  };
}
