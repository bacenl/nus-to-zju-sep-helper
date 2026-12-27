// Works out weekly hours and assessment weightages from the course outlines, for the
// EduRec helper. Reads the shared courses.json and outlines.json of a semester and
// writes components.json next to them.
//
//   node scripts/components.mjs 2026-2027-2                 write the file
//   node scripts/components.mjs 2026-2027-2 --sample 40     print results beside the outline
//
// Works offline and gives the same answer every time. These are guesses from free text.
// A value that the outline does not clearly give is left out, never filled in.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const round = (n) => Math.round(n * 100) / 100;

// ZJU writes weekly hours as class-practice over 16 weeks, also for courses that last
// 8 weeks. Class plus half of practice equals the credits, so anything else is unclear.
export function hours(course, outline = "") {
  const [, a, b] =
    /^(\d+(?:\.\d+)?)-(\d+)\.?(\d*)$/
      .exec(course.weeklyHours || "")
      ?.map((x, i, all) => (i === 2 ? +`${all[2]}.${all[3] || 0}` : x)) || [];
  if (a === undefined || Math.abs(+a + b / 2 - course.credit) > 0.01)
    return null;
  const found = { lecture: +a, lab: b };
  // Some outlines split the same hours further, such as 讲授32学时，讨论16学时.
  const split = splitHours(outline);
  if (split && split.lecture + split.tutorial + split.lab === (+a + b) * 16)
    return {
      lecture: split.lecture / 16,
      tutorial: split.tutorial / 16,
      lab: split.lab / 16,
    };
  // With no practice at all there is no room for a lab.
  return found;
}
function splitHours(outline) {
  const at = outline.search(/授课方式与要求/);
  if (at < 0) return null;
  const text = outline.slice(at, at + 1500);
  const sum = { lecture: 0, tutorial: 0, lab: 0 };
  const seen = new Set();
  const each =
    /(理论课?讲?授?课?|讲授|授课|讲课|讨论课?|习题课|研讨课?|实验课?|实践课?|上机|见习)(?:教学|部分|环节)?\s*[(（:：为共占]*\s*(\d+)\s*(?:个)?(?:学时|课时)/g;
  for (const [, name, n] of text.matchAll(each)) {
    if (seen.has(name)) return null;
    seen.add(name);
    const kind = /讨论|习题|研讨/.test(name)
      ? "tutorial"
      : /实验|实践|上机|见习/.test(name)
        ? "lab"
        : "lecture";
    sum[kind] += +n;
  }
  return sum.tutorial ? sum : null;
}

// The part of the outline about grading, up to the next numbered heading.
export function grading(outline) {
  const own = outline.split(/^英文课程简介$/m);
  for (const [text, start] of [
    [own[0], /(?:考试?评分与建议|考核与评分)/],
    [own[0], /(?:考核方式|成绩评定|评分标准|考核方法|成绩构成|成绩组成)/],
    [
      own[1] || "",
      /^.{0,12}(?:Grading|Assessment|Evaluation|Examination and Scoring).{0,60}$/im,
    ],
  ]) {
    const at = text.search(start);
    if (at < 0) continue;
    const rest = text.slice(at);
    const end = rest
      .slice(4)
      .search(
        /\n\s*(?:[四五六七]、|（三）|教学安排|参考教材|(?:IV|V|4|5)\s*[.、]\s*(?:Teaching|Course|Schedule|Reference))/,
      );
    const part = (end < 0 ? rest.slice(0, 1500) : rest.slice(0, end + 4)).slice(
      0,
      2500,
    );
    if (/\d\s*[%％分]/.test(part)) return part;
  }
  return "";
}

const kinds = [
  [
    "exam",
    /期[末终中].{0,8}(?:考试|笔试|闭卷|开卷|测试|机考|卷面|口试|测验|考查)|(?:闭|开)卷|笔试|口试|考试|期中考|期末考(?!核)|\bexam|mid-?term|final test/i,
  ],
  [
    "assignments",
    /作业|论文|报告|大程|课程设计|作品|项目|习题|练习|设计|计划|日志|笔记|心得|综述|翻译|程序|编程|案例分析|读书|写作|assignment|homework|project|essay|paper|report|problem set/i,
  ],
  ["quiz", /测验|小测|随堂测|单元测|阶段测|测试|小考|quiz|\btests?\b/i],
];
const finalMark = /期[末终中](?!.{0,8}(?:考试|笔试|测试|测验))|\bfinal\b/i;
// Marks for turning up, taking part or presenting have no row of their own in EduRec.
const names = [
  [/考勤|出勤|到课|签到|出席|attendance/i, "Attendance"],
  [
    /参与|表现|互动|发言|提问|问答|回答|participation|performance/i,
    "Class participation",
  ],
  [/讨论|研讨|discussion/i, "Discussion"],
  [/展示|汇报|演讲|讲演|答辩|presentation/i, "Presentation"],
  [/实验|试验|上机|\blab/i, "Lab work"],
  [/实践|见习|实习|实操/, "Practical work"],
  [/小组/, "Group work"],
  [/线上|慕课|SPOC|MOOC|在线|online/i, "Online learning"],
];
const usual = /平时|并时成绩|过程|形成性|usual|regular grade/i;
// The rows and names that some words point to.
function read(text) {
  const words = text.replace(
    /平时(?=课?[堂后]?(?:作业|测验|小测|测试|练习|考试))/g,
    "",
  );
  const rows = kinds.filter(([, test]) => test.test(words)).map(([row]) => row);
  // 期末考试 holds the word for a test, and 实验报告 the word for a report.
  const left = words.replace(new RegExp(kinds[0][1], "gi"), "");
  return {
    words,
    rows: rows.filter(
      (row) =>
        row === "exam" ||
        !rows.includes("exam") ||
        kinds.find(([r]) => r === row)[1].test(left),
    ),
    names: names.filter(([test]) => test.test(words)).map(([, name]) => name),
  };
}
const rowNames = { exam: "Exam", assignments: "Assignments", quiz: "Quizzes" };
// The row for one mark, or null when its words say nothing. `inside` is the text in
// brackets after its name or number.
export function place(label, inside = "") {
  const own = read(label);
  const parts = read(inside);
  const listed = [...parts.rows.map((r) => rowNames[r]), ...parts.names];
  if (usual.test(own.words) && !own.rows.length) {
    // 平时成绩（作业） is homework. With several things in it, it cannot be split.
    if (listed.length === 1 && parts.rows.length) return { row: parts.rows[0] };
    const all = [...new Set([...own.names, ...listed])];
    return { row: "others", remark: all.length ? all : ["Coursework"] };
  }
  if (own.rows.length === 1 && !own.names.length) return { row: own.rows[0] };
  if (own.rows.length) {
    // The final exam stays an exam, whatever else the words mention.
    if (
      own.rows.length === 1 &&
      own.rows[0] === "exam" &&
      /期[末终中]/.test(own.words)
    )
      return { row: "exam" };
    // 期末考试为课程论文, or a report on lab work.
    if (
      own.rows.includes("assignments") &&
      !/闭卷|开卷|笔试|[和+＋、及]/.test(own.words)
    )
      if (own.rows.length === 2 && own.rows[0] === "exam")
        return { row: "assignments" };
    if (
      own.rows.length === 1 &&
      own.rows[0] === "assignments" &&
      /报告|论文/.test(own.words) &&
      !/[和+＋、及与]/.test(own.words)
    )
      return { row: "assignments" };
    if (
      own.rows.length === 1 &&
      own.names.length === 1 &&
      /^(?:Online learning|Group work)$/.test(own.names[0])
    )
      return { row: own.rows[0] };
    return {
      row: "others",
      remark: [...new Set([...own.rows.map((r) => rowNames[r]), ...own.names])],
    };
  }
  if (finalMark.test(own.words)) {
    // 期末考核（论文） is written work.
    if (parts.rows.length === 1 && !parts.names.length)
      return { row: parts.rows[0] === "quiz" ? "exam" : parts.rows[0] };
    if (listed.length && !parts.rows.includes("exam"))
      return { row: "others", remark: listed };
    if (!own.names.length) return { row: "exam" };
  }
  return own.names.length ? { row: "others", remark: own.names } : null;
}

// Percentages that are not marks: pass rates, how often to attend, grade limits.
const notMark =
  /(?:率(?!占|为)|控制在|不低于|不超过|不少于|高于|低于|超过|达到?|至|至少|大于|小于|前|≥|≤|<|>|＜|＞)\s*$/;
// Every percentage with the words that name it.
export function marks(text) {
  // "考试占50分" means the same when nothing is given in percent.
  const points = !/\d\s*[%％]/.test(text);
  const unit = points ? "分(?!钟|组|析|为|别|数|制)" : "[%％]";
  const number = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${unit}`, "g");
  const flat = text.replace(/[（(][^（）()]*[)）]/g, (x) =>
    // A name's own brackets stay with it. Those with a number in them are marks.
    new RegExp(`\\d\\s*${unit}`).test(x)
      ? x
      : x.replace(/[；;。\n，,、]/g, " "),
  );
  const found = [];
  let from = 0;
  for (const m of flat.matchAll(number)) {
    const before = flat.slice(from, m.index);
    const after = flat.slice(m.index + m[0].length);
    from = m.index + m[0].length;
    if (
      notMark.test(before) ||
      /^\s*(?:以[上下内]|的?(?:课时|学时|时间|学生|人)|及以)/.test(after)
    )
      continue;
    if (points && /[-~～–—]\s*$/.test(before)) continue;
    // A range such as 30%-40% gives no single number.
    if (
      /^\s*[-~～–—至到]\s*\d/.test(after) ||
      (!points && /(?:^|\d)\s*[-~～–—至到]\s*$/.test(before))
    ) {
      found.push({ value: NaN, label: "", inside: "" });
      continue;
    }
    const clauses = before
      .split(/[；;。\n，]|,(?!\d)/)
      .map((x) => x.trim())
      .filter((x) => /[a-z\u4e00-\u9fa5]/i.test(x));
    // "A、B和C各占20%" is one mark for each name.
    const each = /各(?:占|为)?(?:总?成绩的?)?\s*$/.test(before);
    if (each) {
      const list = before
        .replace(/各(?:占|为)?(?:总?成绩的?)?\s*$/, "")
        .split(/[；;。\n：:]/)
        .at(-1)
        .split(/[，、和与+＋]|以及/)
        .filter((x) => place(x));
      for (const label of list) found.push({ value: +m[1], label, inside: "" });
      if (list.length) continue;
    }
    let label = "";
    for (let i = clauses.length - 1; i >= 0 && i >= clauses.length - 3; i--) {
      label = clauses[i] + label;
      if (place(label)) break;
    }
    const follows =
      /^\s*(?:的|为|是)?([^\d；;。\n，,、）)%％（(]{2,16})/.exec(after)?.[1] ||
      "";
    if (
      ((/^\s*(?:的|为|是)(?!比例|比重|权重|成绩|分)/.test(after) &&
        !/(?:占|为|[：:])[^，,；;。]{0,6}$/.test(before)) ||
        /(?:包括|包含|其中|含|由)\s*$/.test(before) ||
        !place(label)) &&
      place(follows)
    )
      label = follows;
    // "过程评分：到课率、讨论、作业等占40%" names the mark first, then what is in it.
    const [, head, body] =
      /([^；;。\n：:]{2,20})[：:]([^；;。\n]*[、，][^；;。\n]*)$/.exec(
        before,
      ) || [];
    if (head && (usual.test(head) || finalMark.test(head)) && place(head)) {
      found.push({
        value: +m[1],
        label: head.trim(),
        inside: body,
        opens: false,
      });
      continue;
    }
    const inside = (
      /[（(]([^（）()]*)[)）]\s*[（(：:占为约]*\s*$/.exec(label)?.[1] ??
      /^\s*[)）]?\s*(?:[（(：:]|[：:，,]?\s*(?:包括|主要包括|包含|含))([^（）()\d%％。；;\n]*)/.exec(
        after,
      )?.[1] ??
      ""
    ).trim();
    found.push({
      value: +m[1],
      label: label.replace(/[（(][^（）()]*[)）]?/g, "").trim() || label.trim(),
      // "平时70%（含期中考试30%）" does not say what the other 40% is.
      inside: /^\s*[（(][^（）()]*\d\s*[%％]/.test(after) ? "" : inside,
      opens:
        /^\s*[)）]?\s*(?:[（(：:]|[，,；;]?\s*(?:其中|包括|包含|含|由))/.test(
          after,
        ),
    });
  }
  // A sum, or the heading over a table, repeats other marks.
  return found.filter(
    (x) =>
      !/(?:合计|共计|小计|总计|总分|总评)\s*(?:占|为)?$|占总(?:成绩|分)比例$/.test(
        x.label,
      ) || place(x.label),
  );
}

// Reads marks in order until they reach 100. A mark followed by its own parts, such as
// 平时40%（作业20%，考勤20%）, gives way to them. Parts may also be out of 100.
function tree(list) {
  const walk = (i, left, need) => {
    if (left === 0) return { items: [], next: i };
    if (i >= list.length || !(list[i].value <= left)) return null;
    const own = list[i];
    if (need !== "part")
      for (const scale of [own.value, 100]) {
        if (scale === 100 && !own.opens) continue;
        const parts = walk(i + 1, scale, "part");
        // One part is only the same mark said twice.
        if (parts?.items.length < 2) continue;
        // Every part needs a name, or the mark they belong to is the better answer.
        if (!parts || !parts.items.every((x) => place(x.label, x.inside)))
          continue;
        const rest = walk(parts.next, round(left - own.value));
        if (rest)
          return {
            items: [
              ...parts.items.map((x) => ({
                ...x,
                value: round((x.value * own.value) / scale),
              })),
              ...rest.items,
            ],
            next: rest.next,
          };
      }
    const rest = walk(i + 1, round(left - own.value), need);
    return rest && { items: [own, ...rest.items], next: rest.next };
  };
  // "视频8%+测验8%+讨论4%，线上成绩占总成绩的比例：20%" ends with the sum.
  list = list.filter((x, i) => {
    if (!/成绩占总成绩的?比例/.test(x.label)) return true;
    for (let j = i - 1, sum = 0; j >= 0 && sum < x.value; j--) {
      sum = round(sum + list[j].value);
      if (sum === x.value && i - j > 1) return false;
    }
    return true;
  });
  // A table that says the same marks again adds nothing.
  for (let n = 2, sum = list[0]?.value; n * 2 <= list.length; n++) {
    sum += list[n - 1].value;
    if (
      sum === 100 &&
      list.slice(0, n).every((x, i) => x.value === list[n + i].value)
    )
      list = list.slice(0, n);
  }
  const top = walk(0, 100);
  if (!top) return null;
  // Parts listed after the whole, as in 平时40%，期末60%。平时：作业20%，考勤20%.
  // Used only when they explain everything that is left.
  let { items, next } = top;
  for (const own of top.items) {
    const parts = next < list.length && walk(next, own.value, "part");
    if (
      parts?.items?.length > 1 &&
      top.items.filter((x) => x.value === own.value).length === 1 &&
      parts.items.every((x) => place(x.label, x.inside))
    ) {
      items = items.flatMap((x) => (x === own ? parts.items : [x]));
      next = parts.next;
    }
  }
  return next === list.length ? items : top.items;
}
export function weights(outline) {
  const list = marks(grading(outline))
    .filter((x) => x.value !== 0 && x.value !== 100)
    .slice(0, 16);
  // Anything but 100 means a part was missed or repeated, so say nothing.
  const items = tree(list);
  // Some final marks turn out to be a paper a sentence later.
  const written =
    /期末(?:考查|考核|考察|成绩)[^。；;\n\d]{0,30}(?:论文|报告)|期末(?:考查|考核)[：:][^\n]{0,40}(?:论文|报告)/.test(
      grading(outline),
    );
  if (!items) return null;
  const result = { exam: 0, assignments: 0, quiz: 0, others: 0 };
  const said = [];
  for (const { value, label, inside } of items) {
    let at = place(label, inside);
    if (at?.row === "exam" && written && !/考试|卷|笔试|口试|测/.test(label))
      at = { row: "assignments" };
    // One mark that nobody can name spoils the rest.
    if (!at) return null;
    result[at.row] = round(result[at.row] + value);
    if (at.remark) said.push(...at.remark);
  }
  if (said.length) result.remark = [...new Set(said)].join(", ");
  return result;
}

export function components(courses, outlines) {
  const found = {};
  for (const c of courses) {
    const text = outlines[c.code] || "";
    const h = hours(c, text),
      w = weights(text);
    if (h || w)
      found[c.code] = { ...(h && { hours: h }), ...(w && { weights: w }) };
  }
  return found;
}
// One course per line, so that Git shows which courses an update changed.
export function writeComponents(id) {
  const read = (name) =>
    JSON.parse(readFileSync(`web/semesters/${id}/${name}.json`, "utf8"));
  const { courses } = read("courses"),
    outlines = read("outlines");
  const found = components(courses, outlines);
  writeFileSync(
    `web/semesters/${id}/components.json`,
    "{\n" +
      Object.entries(found)
        .map(([code, x]) => JSON.stringify(code) + ":" + JSON.stringify(x))
        .join(",\n") +
      "\n}\n",
  );
  return { courses, outlines, found };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [id, option, n] = process.argv.slice(2);
  if (!/^\d{4}-\d{4}-[12]$/.test(id || ""))
    throw Error("Name a semester, such as 2026-2027-2");
  const { courses, outlines, found } = writeComponents(id);
  const all = Object.values(found);
  console.log(
    `${courses.length} courses: ${all.filter((x) => x.hours).length} with hours, ${all.filter((x) => x.weights).length} with weightages`,
  );
  if (option === "--sample") {
    // Spread over the whole list, so every department has a chance.
    const step = Math.max(1, Math.floor(courses.length / (+n || 40)));
    for (let i = Math.floor(step / 2); i < courses.length; i += step) {
      const c = courses[i];
      console.log(
        `\n## ${c.code} ${c.zh} ${c.weeklyHours}, ${c.credit} credits\n${JSON.stringify(found[c.code] || null)}\n${grading(outlines[c.code] || "").slice(0, 700)}`,
      );
    }
  }
}
