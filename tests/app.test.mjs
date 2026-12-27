import test from "node:test";
import assert from "node:assert/strict";
import {
  parseTime,
  parseListing,
  clash,
  rank,
  completed,
  clock,
  fitting,
  matches,
  readCodes,
  readTranscript,
  findModules,
} from "../web/core.mjs";
import {
  degreeCodes,
  degrees,
  degreesWithCodes,
  faculties,
  mappingAnswer,
} from "../web/degrees.mjs";
import { describe, relink } from "../web/refresh.mjs";
import { audience, englishPart, forYear, likelyAudience } from "../web/zju.mjs";
const row =
  "ECON3028M（01102081） 经济法 3.0 学分课程类别：专业课开课学院：经济学院状态：未选\n展开关闭\n教师\t学期\t上课时间\t上课地点\t考试时间\n张三\t春夏\t周一第6,7,8节\t紫金港北2-114\t2027年06月16日(10:30-12:30)\t--\t--\t否\t线上线下课程\t0/100\t0\t0\t选课\n";
test("ZJU rendered listing and missing section", () => {
  let [c, d] = parseListing(
    row + "【有预修要求】 ECON2016M（01120730） 证券投资学 3.0 学分",
  );
  assert.equal(c.zh, "经济法");
  assert.equal(c.sections[0].room, "紫金港北2-114");
  assert.deepEqual(c.sections[0].meetings, [{ day: 0, start: 6, end: 8 }]);
  assert.ok(d.requires);
  assert.equal(d.sections.length, 0);
});
test("term and period boundaries", () => {
  const a = { term: "春", meetings: parseTime("周六第1-2节;周二第9,10节") };
  const b = { term: "夏", meetings: parseTime("周二第10节") };
  assert.equal(clash(a, b), false);
  assert.ok(clash(a, { ...b, term: "春夏" }));
  assert.deepEqual(parseTime("周一第1节(单周)"), []);
  assert.deepEqual(parseTime("周一第14节"), []);
});
test("odd and even weeks", () => {
  const odd = { term: "春", meetings: parseTime("周一第3,4,5节{单周}") };
  const even = { term: "春", meetings: parseTime("周一第3,4节{双周}") };
  const both = parseTime("周一第3,4,5节{单周}；周一第3,4节{双周}");
  assert.deepEqual(both, [
    { day: 0, start: 3, end: 5, weeks: "odd" },
    { day: 0, start: 3, end: 4, weeks: "even" },
  ]);
  assert.equal(clash(odd, even), false);
  assert.ok(clash(odd, { term: "春夏", meetings: parseTime("周一第5节") }));
});
test("clock times, classes that fit and finder filters", () => {
  assert.equal(clock({ start: 3, end: 5 }), "10:00–12:25");
  assert.equal(clock({ start: 13, end: 13 }), "20:30–21:15");
  const at = (raw) => ({ term: "春", meetings: parseTime(raw) });
  const sections = [at("周一第3节"), at("周二第11节"), at("")];
  // A class with no known time is never said to fit.
  assert.deepEqual(fitting(sections, [at("周一第2-4节")]), [1]);
  const c = { department: "经济学院", type: "专业课", credit: 2.5 };
  assert.ok(matches(c, sections, { day: "1", time: "evening" }));
  // Day and time must belong to the same meeting.
  assert.ok(!matches(c, sections, { day: "0", time: "evening" }));
  assert.ok(matches(c, [], { department: "经济学院", credits: "2-3" }));
  assert.ok(!matches(c, [], { timed: true }));
});
test("module codes from pasted text", () => {
  const known = new Set(["CS1101S", "CS2040S", "MA1101R"]);
  assert.deepEqual(readCodes("AY2025 cs 2040s A+, S1101S MA1101R", known), {
    found: ["CS2040S", "MA1101R"],
    unknown: [{ code: "S1101S", near: ["CS1101S"] }],
  });
  const list = [
    { code: "IT5003", title: "Data Structures" },
    { code: "CS2040S", title: "Data Structures and Algorithms" },
  ];
  assert.equal(findModules(list, "cs 2040s")[0].code, "CS2040S");
  assert.equal(findModules(list, "struct data").length, 2);
});
test("a transcript is sorted by grade", () => {
  const known = new Set(["CS1010", "MA1521", "HY1101", "CFG1002", "CS3230"]);
  const read = readTranscript(
    `National University of Singapore
Unofficial Transcript
ACADEMIC YEAR 2023/2024 SEMESTER 1
AWARDED ADVANCED PLACEMENT CREDITS FOR PASSING THE
PLACEMENT TEST(S) CONDUCTED BY NUS
- 4.00
EXEMPTED FROM THE FOLLOWING COURSES:
MA 1301 INTRODUCTORY MATHEMATICS - 4.00
ENROLLED IN THE FOLLOWING NUS COURSES:
CS 1010 PROGRAMMING METHODOLOGY F 4.00
MA 1521 CALCULUS FOR COMPUTING W 4.00
HY 1101 A LONG TITLE ABOUT THE WORLD
SINCE 1945
B+ 4.00
CFG 1003 FINANCIAL WELLBEING CS -
GRADE POINT AVERAGE: 4.00
ACADEMIC YEAR 2023/2024 SEMESTER 2
CS 1010 PROGRAMMING METHODOLOGY C 4.00
CS 3230 DESIGN AND ANALYSIS OF ALGORITHMS 4.00`,
    known,
  );
  assert.deepEqual(read, {
    done: ["MA1301", "HY1101", "CFG1003", "CS1010"],
    current: ["CS3230"],
    left: [{ code: "MA1521", grade: "W" }],
    unnamed: false,
  });
  assert.equal(readTranscript("CS1010 A", known), null);
});
test("English part of an outline", () => {
  assert.equal(
    englishPart("课程简介\n中文\n英文课程简介\nHello all"),
    "Hello all",
  );
  assert.equal(englishPart("课程简介\n中文"), "");
});
test("completed modules and suggestions", () => {
  assert.deepEqual(completed("cs2040s,EC2101 EC2101"), ["CS2040S", "EC2101"]);
  assert.equal(
    rank(
      [{ code: "EC3343", title: "International Finance I" }],
      "International Finance",
      "",
    )[0].hits.length,
    2,
  );
});
test("50 course search limit", () =>
  assert.equal(parseListing(row.repeat(50)).length, 50));
import { readFileSync } from "node:fs";
import { roomsAt, timeText, understand, vocabulary } from "../web/core.mjs";
import {
  normalize,
  readRule,
  assess,
  linkVersions,
  met,
  closest,
  plainLanguage,
  related,
  partOf,
} from "../web/requirements.mjs";
import { derive, merge } from "../scripts/older-collector/ingest.mjs";
import { verified } from "../scripts/older-collector/outline.mjs";
const { trees } = JSON.parse(readFileSync("web/trees.json"));
test("CS4243 nested alternative and count", () => {
  const rule = normalize(trees.CS4243),
    base = ["MA2001", "ST2334", "CS2030S", "CS2040S"];
  assert(!met(rule, [...base, "MA1511"]));
  assert(met(rule, [...base, "MA1511", "MA1512"]));
  assert(met(rule, [...base, "MA2002"]));
  assert(!normalize(trees.EC4343));
  assert.equal(
    assess({ code: "CS4243", rule, preclusion: "EE4212" }, [
      ...base,
      "MA2002",
      "EE4212",
    ]),
    "Check preclusion",
  );
});
test("each meeting of a class finds its own room", () => {
  const s = {
    raw: "周二第1,2节；周四第7,8节；周四第9,10节",
    room: "紫金港西2-201；玉泉教7-301；玉泉教7-302",
  };
  assert.deepEqual(roomsAt(s, { day: 1, start: 1, end: 2 }), ["紫金港西2-201"]);
  assert.deepEqual(roomsAt(s, { day: 3, start: 7, end: 10 }), [
    "玉泉教7-301",
    "玉泉教7-302",
  ]);
  assert.deepEqual(roomsAt({ room: "玉泉" }, { day: 1, start: 1, end: 2 }), []);
});
test("a class time gives the clock first, then its periods", () => {
  assert.equal(
    timeText({ start: 1, end: 2 }),
    "08:00–09:35 (periods 1–2)",
  );
  assert.equal(
    timeText({ start: 3, end: 3, weeks: "odd" }),
    "10:00–10:45 (period 3, odd weeks only)",
  );
});
test("a plain language class is told apart from courses about a country", () => {
  for (const t of ["Chinese (B) Ⅱ", "French Ⅳ", "Japanese 2"])
    assert(plainLanguage(t), t);
  for (const t of ["Chinese Politics", "Spanish Grammar", "Contract Law"])
    assert(!plainLanguage(t), t);
});
test("duplicate names, missing legacy code, preserved outlines", () => {
  const a = parseListing(
    "CSE2025M（86120520） 计算机网络原理 2.5 学分\nEE2661M 计算机网络原理 2.5 学分",
  );
  assert.equal(a.length, 2);
  assert(!verified("课程代码 CSE2025M 计算机网络原理 课程简介", a[1]));
  assert.equal(merge([{ ...a[0], outline: "ok" }], a)[0].outline, "ok");
  assert.equal(merge([], a).length, 2);
});
test("only same-site exact query field accepted for optional GET", () => {
  const c = { code: "OPT2020M" };
  assert(!derive("https://example.com/jwglxt/course?kch=OPT2020M", c));
  assert(!derive("https://zdbk.zju.edu.cn/jwglxt/course?id=OPT2020M", c));
  assert.equal(
    derive("https://zdbk.zju.edu.cn/jwglxt/course?kch=OPT2020M", c)("EE2661M"),
    "https://zdbk.zju.edu.cn/jwglxt/course?kch=EE2661M",
  );
});
import { allUnits, projection, toUnits } from "../web/credits.mjs";
test("credits follow NUS's calculator and exclude unpaired or duplicate targets", () => {
  // 13 ZJU credits are 20 NUS units, rounded up for each course.
  for (const [zju, nus] of [[1.5, 3], [2.5, 4], [4, 7], [4.5, 7], [6.5, 10], [13, 20], [0, 0]])
    assert.equal(toUnits(zju), nus);
  const courses = [
    { code: "A", credit: 1.5 },
    { code: "B", credit: 2.5 },
    { code: "C", credit: 3 },
  ];
  const maps = { A: ["CS2105"], B: ["CS4243"] };
  assert.equal(projection(courses, maps).total, 7);
  assert.equal(allUnits(projection(courses, maps)), 12);
  assert.equal(projection(courses, maps, { A: 2 }).total, 6);
  assert.equal(projection(courses, maps, { A: 14, B: 12 }).over, 2);
  assert.equal(projection(courses, { ...maps, C: ["CS2105"] }).total, 4);
});
import { problems } from "../scripts/check-private.mjs";
test("privacy check reports private files and text without repeating them", () => {
  const number = "A" + "0123456" + "X";
  assert.deepEqual(problems("notes.md", "ok\nid " + number), [
    "notes.md:2: NUS student or staff number",
  ]);
  assert.equal(problems("a.md", "me" + "@" + "example.com").length, 1);
  assert.equal(problems("data/feedback.jsonl", "").length, 1);
  assert.equal(problems("web/local.json", "").length, 1);
  assert.equal(problems(".claude/settings.local.json", "").length, 1);
  assert.deepEqual(problems("a.md", "ECON3028M (01102081) 2026-2027"), []);
  // Links in a course outline hold long numbers. The same number alone is reported.
  const id = "120" + "5907819";
  const outlines = "web/semesters/2026-2027-2/outlines.json";
  const link = "https://www.icourse163.org/course/ZJU-" + id;
  assert.deepEqual(problems(outlines, `"A":"${link}\\n"`), []);
  assert.equal(problems(outlines, `"A":"${link}\\n${id}"`).length, 1);
});
test("the week shows 13 periods of 45 minutes with lunch and dinner", async () => {
  const { dayRows } = await import("../web/core.mjs");
  assert.equal(dayRows.filter((r) => r.period).length, 13);
  assert.equal(dayRows[0].time, "08:00–08:45");
  assert.deepEqual(dayRows[1], { gap: 5, name: "", time: "08:45–08:50" });
  assert.deepEqual(
    dayRows.filter((r) => r.name).map((r) => r.name + " " + r.time),
    ["Lunch 12:25–13:25", "Dinner 17:50–18:50"],
  );
});
test("courses taught in English come first and theses last", async () => {
  const { usefulness } = await import("../web/core.mjs");
  const timed = { meetings: [{}] };
  const order = [
    [{ zh: "国际金融学" }, [{ ...timed, teachingMode: "全外文" }]],
    [{ zh: "经济法" }, [{ ...timed, teachingMode: "双语" }]],
    [{ zh: "设计与实践" }, [timed]],
    [{ zh: "计算机网络" }, [{ meetings: [] }]],
    [{ zh: "毕业设计（论文）" }, [timed]],
  ].map((x) => usefulness(...x));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => b - a),
  );
  assert.equal(new Set(order).size, 5);
});

test("module search forgives one wrong letter and puts undergraduate modules first", async () => {
  const { findModules } = await import("../web/core.mjs");
  const list = [
    { code: "BL5216", title: "Advanced Genetics" },
    { code: "LSM2105", title: "Molecular Genetics" },
    { code: "NM1101E", title: "Introduction to Media" },
  ];
  const codes = (q) => findModules(list, q).map((m) => m.code);
  assert.deepEqual(codes("genetics"), ["LSM2105", "BL5216"]);
  assert.deepEqual(codes("introdution media"), ["NM1101E"]);
  assert.deepEqual(codes("lsm2"), ["LSM2105"]);
  assert.deepEqual(codes("zzzzz"), []);
});
test("finds near modules when no title matches fully", () => {
  const near = closest([
    { code: "MNO3701", title: "Human Capital Management" },
    { code: "ST1131", title: "Introduction to Statistics" },
    { code: "PF1101", title: "Project Management and Finance" },
  ]);
  assert.equal(near("Human Resource Management")[0].code, "MNO3701");
  assert.equal(
    near("Introduction to Statistical Principles")[0].code,
    "ST1131",
  );
  assert.deepEqual(near("Dermatology"), []);
});
test("keeps buildings and computers apart", () => {
  const c = { title: "Computer Architecture", zh: "" };
  assert(related(c, { title: "Computer Architecture" }));
  assert(!related(c, { title: "History & Theory of Architecture II" }));
});
test("turns a sentence into filters", () => {
  const titles = vocabulary(["Life Science", "Physiology"]);
  assert.deepEqual(
    understand("life science class on monday afternoon not on friday", titles),
    {
      filters: { day: "0", time: "afternoon" },
      avoid: [4],
      words: ["life", "science"],
    },
  );
  assert.deepEqual(understand("easy mods no exam not on friday", titles), {
    filters: {},
    avoid: [4],
    words: [],
  });
  assert.deepEqual(understand("no exam not on frida", titles).avoid, [4]);
  assert.deepEqual(understand("n life class on monday", titles).words, [
    "life",
  ]);
  assert.equal(understand("human physiology", titles), null);
});
test("matches titles that differ only in word endings or level", () => {
  const same = (a, b) => related({ title: a, zh: "" }, { title: b });
  assert(same("Database System", "Database Systems"));
  assert(same("Basic Pharmacology", "Fundamental Pharmacology"));
  assert(!same("Applied Statistics", "Law and State Power"));
});
test("filters out any class that starts before ten", () => {
  const at = (...starts) => [
    { meetings: starts.map((start) => ({ day: 0, start, end: start + 1 })) },
  ];
  assert(matches({ credit: 2 }, at(3, 6), { time: "late" }));
  assert(!matches({ credit: 2 }, at(1, 6), { time: "late" }));
  assert(!matches({ credit: 2 }, at(), { time: "late" }));
});
test("times that differ between the two halves of a semester", () => {
  const split = {
    term: "春夏",
    meetings: parseTime("春周四第1,2节；夏周五第6-9节"),
  };
  assert.deepEqual(split.meetings, [
    { day: 3, start: 1, end: 2, term: "春" },
    { day: 4, start: 6, end: 9, term: "夏" },
  ]);
  const thursday = (term) => ({ term, meetings: parseTime("周四第2节") });
  assert(clash(split, thursday("春")));
  assert(clash(split, thursday("春夏")));
  assert(!clash(split, thursday("夏")));
  assert.deepEqual(parseTime("春周一第11,12节；夏周一第11,12节"), [
    { day: 0, start: 11, end: 12, term: "春夏" },
  ]);
  // Still unplaced when any part of the text is not understood.
  assert.deepEqual(parseTime("春周四第1节；夏另行通知"), []);
});
test("says in English who a class is for", () => {
  const level = (raw) => audience(raw)?.level;
  assert.equal(audience("非国际学生").text, "Not for international students");
  for (const raw of ["MBBS留学生", "24级英语辅修", "仅面向具身智能微专业学生"])
    assert.equal(level(raw), "closed", raw);
  // ZJU leaves the audience blank on a few courses of the same series.
  assert.equal(level(likelyAudience("70120190")), "ask");
  assert.equal(likelyAudience("MED2034M"), "");
  for (const raw of ["竺院", "25级英语", "仅面向建筑学专业"])
    assert.equal(level(raw), "ask", raw);
  for (const raw of [
    "2026级及以后年级学生",
    "全校一二年级本科生",
    "大一、大二本科生",
    "需会游泳",
  ])
    assert.equal(level(raw), "know", raw);
  assert.equal(audience("全校1-3年级本科生").text, "For Years 1 to 3");
  assert.equal(audience("二年级及以上").text, "For Year 2 and above");
  assert.equal(audience("大一学生").text, "For Year 1 students");
  assert.equal(forYear("全校1-2年级本科生", "Year 3"), false);
  assert.equal(forYear("二年级及以上", "Year 3"), true);
  assert.equal(forYear("大一学生", "Year 2"), false);
  assert.equal(forYear("", "Year 3"), true);
  assert.equal(forYear("大一学生", undefined), true);
  for (const raw of ["", undefined, "全校学生", "全体本科生", "本科生、研究生"])
    assert.equal(level(raw), undefined, raw);
});
test("finds NUS modules by their Chinese name", () => {
  const list = [
    { code: "CL2111", title: "Chinese Grammar" },
    { code: "CL2120", title: "History of Chinese Literature" },
    { code: "EN2201", title: "Literature and Film" },
  ];
  assert.equal(findModules(list, "现代汉语语法")[0].code, "CL2111");
  assert.equal(findModules(list, "中国文学史")[0].code, "CL2120");
  assert.deepEqual(findModules(list, "你好"), []);
});
test("module codes belong to degrees we list", () => {
  for (const name of degreesWithCodes) assert(degrees[name], name);
  assert.deepEqual(degreeCodes({ degrees: ["Psychology"] }), ["PL"]);
  assert.deepEqual(degreeCodes({}), []);
});
test("matches British and American spelling", () => {
  const nus = { code: "MNO1706", title: "Organisational Behaviour" };
  assert(related({ title: "Organizational Behavior", zh: "" }, nus));
  assert.equal(findModules([nus], "organizational behavior").length, 1);
  assert.equal(findModules([nus], "behaviour").length, 1);
  assert.equal(findModules([nus], "labour").length, 0);
});
test("points each student to a mapping answer that exists", () => {
  const { questions } = JSON.parse(readFileSync("web/guide.json", "utf8"));
  const ids = questions.map((q) => q.id);
  for (const [faculty, list] of [["", {}], ...Object.entries(faculties)])
    for (const degree of [undefined, ...Object.keys(list)])
      assert(
        ids.includes(mappingAnswer({ faculty, degrees: degree && [degree] })),
      );
  const chs = "Humanities and Sciences";
  assert.equal(
    mappingAnswer({ faculty: chs, degrees: ["Physics"] }),
    "mapping-science",
  );
  assert.equal(
    mappingAnswer({ faculty: chs, degrees: ["History"] }),
    "mapping-fass",
  );
});
test("a vague one-word title does not match a longer one", () => {
  const like = (a, b) => related({ zh: "", title: a }, { title: b });
  assert(!like("Analysis Ⅱ", "Introduction to Economic Analysis"));
  assert(like("Accounting", "Financial Accounting"));
});
test("reads the part of a series from a title", () => {
  const titles = ["Quantum Mechanics II", "Robotics Ⅰ", "Calculus 3", "Optics"];
  assert.deepEqual(titles.map(partOf), [2, 1, 3, 0]);
});
test("reads a prerequisite from NUS's sentence, or gives up", () => {
  const read = (s) =>
    readRule("If undertaking an Undergraduate Degree THEN " + s, 2026);
  const fin = read(
    "( must have completed 1 of any Courses beginning with FIN2704 at a grade of at least D and must be in one of the cohorts from 2017 inclusive )",
  );
  assert(met(fin, ["FIN2704X"]));
  assert(!met(fin, ["FIN2705"]));
  const two = read(
    "( must have completed 2 of MLE1001B, MLE2001A, MLE1002/MLE2104 at a grade of at least D)",
  );
  assert(!met(two, ["MLE1002", "MLE2104"]));
  assert(met(two, ["MLE1002", "MLE2001A"]));
  assert(
    !met(
      read("must have completed all of CS1010/CS1231 at a grade of at least D"),
      ["CS1010"],
    ),
  );
  const many = read(
    "(if in one of the cohorts from 2021 inclusive THEN must have completed 2 of any Courses (Modules) beginning with GE4 at a grade of at least D)",
  );
  assert(!met(many, ["GE4220", "GE3204"]));
  assert(met(many, ["GE4220", "GE4221"]));
  for (const s of [
    "( must have completed CS1010 AND the student must have achieved at least 80 units prior to enrolment)",
    "must have completed CS1010 and must have completed CS1231 or must have completed MA1100",
    "must be in one of the cohorts from 2025 inclusive and must have completed CS1010",
    "( must have completed CS1010",
  ])
    assert.equal(read(s), null, s);
  assert.equal(
    readRule(
      "If undertaking a Graduate Degree Coursework THEN must have completed CS5250",
      2026,
    ),
    null,
  );
});

test("lettered versions of one module count as passed together", () => {
  const list = [
    { code: "MKT1705A", title: "Principles of Marketing" },
    { code: "MKT1705X", title: "Principles of Marketing" },
    { code: "AR5951D", title: "Topics 4" },
    { code: "AR5951E", title: "Topics 5" },
  ];
  linkVersions(list);
  assert.equal(assess(list[0], ["MKT1705X"]), "Already completed");
  assert.notEqual(assess(list[2], ["AR5951E"]), "Already completed");
});

test("words such as theory and methods do not hide a close module", () => {
  const filler = Array.from({ length: 200 }, (_, i) => ({
    code: "XX1" + i,
    title: "Subject" + i + "x Theory Methods",
  }));
  const re = { code: "RE3706", title: "Principles of Real Estate Valuation" };
  const [first] = closest([...filler, re])(
    "Real Estate Evaluation Theory and Methods",
  );
  assert.equal(first, re);
});
test("finds saved classes again in a newer course list", () => {
  const at = (teacher, raw) => ({ teacher, term: "春", raw });
  const list = (sections, extra = []) =>
    new Map(
      [{ code: "A", title: "Tea", sections }, ...extra].map((c) => [c.code, c]),
    );
  const old = list(
    [at("Li", "Mon"), at("Wu", "Tue"), at("Wu", "Wed")],
    [{ code: "B", title: "Law", sections: [at("Xu", "Fri")] }],
  );
  const fresh = (over) => {
    const state = {
      plans: [{ A: 1, B: 0 }],
      backups: {},
      times: {},
      short: ["B"],
      locked: ["B"],
      ...over,
    };
    state.marks = describe(state, old);
    return state;
  };
  // Nothing changed, so nothing moves.
  let state = fresh();
  assert.deepEqual(relink(state, old), []);
  assert.deepEqual(state.plans, [{ A: 1, B: 0 }]);
  // A new class in front, and a course that ZJU dropped.
  state = fresh();
  assert.deepEqual(
    relink(state, list([at("Zhou", "Mon"), at("Li", "Mon"), at("Wu", "Tue")])),
    [{ code: "B", title: "Law", kind: "gone" }],
  );
  assert.deepEqual(state.plans, [{ A: 2 }]);
  assert.deepEqual([state.short, state.locked], [[], []]);
  // The same teacher's only class has a new time.
  state = fresh();
  assert.equal(
    relink(state, list([at("Li", "Mon"), at("Wu", "Thu")]))[0].kind,
    "time",
  );
  assert.deepEqual(state.plans, [{ A: 1 }]);
  // The class is gone.
  state = fresh();
  assert.equal(relink(state, list([at("Li", "Mon")]))[0].kind, "class");
  assert.deepEqual(state.plans, [{ A: 0 }]);
  // The student's own time comes after ZJU's classes, however many there are.
  state = fresh({ plans: [{ A: 3 }], times: { A: { from: 1 } } });
  relink(state, list([at("Zhou", "Mon"), at("Wu", "Tue")]));
  assert.deepEqual(
    [state.plans, state.times],
    [[{ A: 2 }], { A: { from: 1 } }],
  );
});
test("does not match a title whose words are scattered in a longer one", () => {
  const like = (zju, nus) => related({ title: zju, zh: "" }, { title: nus });
  assert(!like("Urban Design", "Concrete Design for Urban Infrastructure"));
  assert(like("Economic Law", "Law and Economics"));
  assert(like("Contract Law", "Law Of Contract"));
  assert(like("Transport Planning", "Transportation Planning"));
  const lead = closest([
    { code: "CE1", title: "Concrete Design for Urban Infrastructure" },
    { code: "CG1", title: "Transistor-level Digital Circuits" },
  ]);
  assert.equal(lead("Design of Reinforced Concrete")[0].code, "CE1");
  assert.deepEqual(lead("Volleyball (Intermediate Level)"), []);
});
test("the page asks for every script it uses up front", () => {
  const page = readFileSync("web/index.html", "utf8");
  const needed = new Set();
  const follow = (file) => {
    if (needed.has(file)) return;
    needed.add(file);
    const text = readFileSync("web/" + file, "utf8");
    for (const [, next] of text.matchAll(
      /^(?:import|export)[^;]*?from "\.\/([\w-]+\.mjs)"/gm,
    ))
      follow(next);
  };
  for (const [, file] of page.matchAll(/<script type="module" src="([^"]+)"/g))
    follow(file);
  const asked = [...page.matchAll(/modulepreload" href="([^"]+)"/g)];
  assert.deepEqual(asked.map((m) => m[1]).sort(), [...needed].sort());
});
