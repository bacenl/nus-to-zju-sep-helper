// English for ZJU's own labels. These are working translations, not official names.
export const departments = {
  光华法学院: "Law",
  公共体育与艺术部: "Sports and Arts",
  历史学院: "History",
  哲学学院: "Philosophy",
  数学科学学院: "Mathematical Sciences",
  能源工程学院: "Energy Engineering",
  电气工程学院: "Electrical Engineering",
  生物系统工程与食品科学学院: "Biosystems Engineering and Food Science",
  基础医学系: "Basic Medical Sciences",
  机械工程学院: "Mechanical Engineering",
  材料科学与工程学院: "Materials Science and Engineering",
  临床医学系: "Clinical Medicine",
  公共卫生学院: "Public Health",
  航空航天学院: "Aeronautics and Astronautics",
  创新创业学院: "Innovation and Entrepreneurship",
  就业指导与服务中心: "Career Centre",
  心理健康教育与咨询中心: "Mental Health Centre",
  农业试验站: "Agricultural Experiment Station",
  实验室与设备管理处: "Laboratory and Equipment Office",
  人工智能学院: "Artificial Intelligence",
  生命科学学院: "Life Sciences",
  生物医学工程与仪器科学学院: "Biomedical Engineering and Instrument Science",
  农业与生物技术学院: "Agriculture and Biotechnology",
  动物科学学院: "Animal Sciences",
  化学工程与生物工程学院: "Chemical and Biological Engineering",
  建筑工程学院: "Civil Engineering and Architecture",
  化学系: "Chemistry",
  竺可桢学院: "Chu Kochen Honors College",
  计算机科学与技术学院: "Computer Science and Technology",
  软件学院: "Software Technology",
  控制科学与工程学院: "Control Science and Engineering",
  经济学院: "Economics",
  教育学院: "Education",
  环境与资源学院: "Environmental and Resource Sciences",
  地球科学学院: "Earth Sciences",
  国际教育学院: "International Education",
  信息与电子工程学院: "Information Science and Electronic Engineering",
  文学院: "Literature",
  马克思主义学院: "Marxism",
  脑科学与脑医学系: "Brain Science and Brain Medicine",
  口腔医学系: "Dentistry",
  医学院: "Medicine",
  管理学院: "Management",
  传媒与国际文化学院: "Media and International Culture",
  海洋学院: "Ocean College",
  光电科学与工程学院: "Optical Science and Engineering",
  公共管理学院: "Public Affairs",
  社会学系: "Sociology",
  药学院: "Pharmaceutical Sciences",
  物理学院: "Physics",
  高分子科学与工程学系: "Polymer Science and Engineering",
  心理与行为科学系: "Psychology and Behavioural Sciences",
  艺术与考古学院: "Art and Archaeology",
  外国语学院: "Foreign Languages",
};
export const types = {
  专业课: "Major course",
  专业基础课程: "Major foundation",
  通识: "General education",
  当代社会: "Contemporary society",
  生命探索: "Life sciences",
  博雅技艺: "Liberal arts and skills",
  科技创新: "Technology and innovation",
  自然科学通识类: "Natural sciences",
  中华传统: "Chinese tradition",
  计算机类: "Computing",
  思政类: "Ideology and politics",
  军体类: "Military and sports",
  世界文明: "World civilisations",
  文艺审美: "Arts and literature",
  外语类: "Foreign languages",
};
// Headings used in ZJU's course description page.
export const headings = {
  课程代码: "Course code",
  课程英文名称: "English name",
  开课学院: "Offered by",
  学分: "Credits",
  周学时: "Weekly hours (lecture-lab)",
  权重系数: "Weighting",
  课程归属: "Course category",
  预修要求: "Prerequisites",
  课程简介: "Course description",
  教学大纲: "Syllabus",
  英文课程简介: "English course description",
  英文教学大纲: "English syllabus",
  考核方式: "Assessment",
};
// ZJU puts its English text last. Find it so that it can be shown first.
export function englishPart(outline) {
  const at = outline.search(/^\s*英文(课程简介|教学大纲)\s*$/m);
  if (at < 0) return "";
  const text = outline
    .slice(at)
    .replace(/^\s*英文(课程简介|教学大纲)\s*$/gm, "")
    .trim();
  return /[a-z]{3}/i.test(text) ? text : "";
}
// ZJU's note on who a class is for, in English. closed: the wording leaves out
// a visiting NUS student. ask: made for particular ZJU students, who may still
// share it. know: a condition worth knowing. No note, or open to all: null.
const generic =
  /本课程|该课程|面向|全校|全体|全部|在校|各年级|各专业|全日制|本科|研究|大学|学生|同学|的|生|[、，,]/g;
const years =
  /大[一二三四]|[一二三四]+年级|\d-\d年级|[低中高]年级|年级|(20)?\d\d级|及?以[上后]|及|新/g;
const audiences = new Map();
// The 2027 list names MBBS students on 27 of the 33 clinical medicine courses
// numbered 701, and says nothing on the rest.
const likelyMbbs = "可能仅限MBBS留学生";
export const likelyAudience = (code) =>
  /^701\d{5}$/.test(code) ? likelyMbbs : "";
export function audience(raw) {
  const text = (raw || "").replace(/\s/g, "");
  if (!text) return null;
  if (!audiences.has(text)) audiences.set(text, readAudience(text));
  return audiences.get(text);
}
function yearsText(text) {
  const from = /^(?:面向)?(20\d\d)级(及以后)?/.exec(text);
  if (from)
    return `For ZJU students who started in ${from[1]}${from[2] ? " or later" : ""}`;
  if (/新生/.test(text)) return "For first-year students";
  if (/低年级/.test(text)) return "For younger years, usually 1 and 2";
  if (/中年级/.test(text)) return "For the middle years, usually 2 and 3";
  if (/高年级/.test(text)) return "For older years, usually 3 and 4";
  const span = /(\d)-(\d)年级/.exec(text);
  const named = [...text.matchAll(/[一二三四]/g)].map(
    ([n]) => "一二三四".indexOf(n) + 1,
  );
  const which = span ? [span[1], span[2]] : named;
  if (!which.length) return "For certain years of study";
  if (/以[上后]/.test(text)) return `For Year ${which[0]} and above`;
  return which.length > 1
    ? `For Years ${which[0]} to ${which.at(-1)}`
    : `For Year ${which[0]} students`;
}
// False when a class names years of study and the student's isn't one of them.
export function forYear(raw, year) {
  const n = +/\d/.exec(year || "")?.[0];
  const text = audience(raw)?.text || "";
  if (!n) return true;
  if (/^For first-year/.test(text)) return n === 1;
  if (/^For younger years/.test(text)) return n <= 2;
  if (/^For the middle years/.test(text)) return n === 2 || n === 3;
  if (/^For older years/.test(text)) return n >= 3;
  const [, from, rest] = /^For Years? (\d)(.*)/.exec(text) || [];
  if (!from) return true;
  if (/above/.test(rest)) return n >= +from;
  return n >= +from && n <= +(/to (\d)/.exec(rest)?.[1] || from);
}
function readAudience(text) {
  const note = (level, english) => ({ level, text: english, zh: text });
  if (/非(国际学生|留学生)/.test(text))
    return note("closed", "Not for international students");
  if (text === likelyMbbs)
    return {
      ...note(
        "ask",
        "Probably for international medical (MBBS) students, ask first",
      ),
      guess: true,
    };
  if (/MBBS/i.test(text))
    return note("closed", "Only for international medical (MBBS) students");
  if (/仅限留学生/.test(text))
    return note("know", "For international students only");
  if (/文莱班/.test(text))
    return note("closed", "Only for ZJU's Brunei programme");
  if (/辅修|微专业/.test(text))
    return note("closed", "For students taking a ZJU minor");
  if (/缓考/.test(text))
    return note("closed", "Only for students sitting a postponed exam");
  if (/已发表论文/.test(text))
    return note("closed", "Only for students with a published paper");
  if (/上过|选够|修读过/.test(text))
    return note("know", "You need to have taken an earlier level");
  if (/会.*泳/.test(text)) return note("know", "You need to know how to swim");
  if (/自备/.test(text)) return note("know", "Bring your own instrument");
  if (/竺院|混合班/.test(text))
    return note("ask", "For Chu Kochen Honors College students");
  if (/^(面向|全校)?.{0,4}非|不含|除/.test(text))
    return note("know", "Not meant for some ZJU majors");
  const rest = text.replace(generic, "");
  if (!rest) return null;
  if (!rest.replace(years, "")) return note("know", yearsText(text));
  return note("ask", "For certain ZJU majors or classes");
}
// Chinese subject words and the start of the English ones NUS uses in titles,
// for students who remember a module by its Chinese name.
const subjects = Object.entries({
  研究方法: "research method",
  数据结构: "data structure",
  操作系统: "operating system",
  人工智能: "artificial intelligence",
  机器学习: "machine learning",
  程序设计: "programming",
  线性代数: "linear algebra",
  微积分: "calculus",
  计算机: "comput",
  数据库: "database",
  机器人: "robot",
  人类学: "anthropolog",
  热力学: "thermodynamic",
  现代汉语: "chinese language",
  语法: "grammar",
  语言: "language",
  汉语: "chinese",
  中文: "chinese",
  中国: "chin",
  古典: "classical",
  古代: "classical",
  现代: "modern",
  文学: "litera",
  小说: "fiction",
  方言: "dialect",
  翻译: "translat",
  历史: "histor",
  哲学: "philosoph",
  心理: "psycholog",
  社会: "soci",
  政治: "politic",
  地理: "geograph",
  经济: "econom",
  金融: "financ",
  会计: "account",
  管理: "manag",
  营销: "marketing",
  贸易: "trade",
  国际: "international",
  统计: "statistic",
  概率: "probab",
  数学: "mathematic",
  离散: "discrete",
  算法: "algorithm",
  数据: "data",
  网络: "network",
  编程: "programming",
  软件: "software",
  物理: "physic",
  化学: "chemi",
  有机: "organic",
  生物: "biolog",
  生态: "ecolog",
  环境: "environment",
  医学: "medic",
  解剖: "anatomy",
  生理: "physiolog",
  药: "pharm",
  刑法: "criminal law",
  法律: "law",
  建筑: "architect",
  材料: "material",
  力学: "mechanic",
  电路: "circuit",
  电子: "electr",
  信号: "signal",
  控制: "control",
  设计: "design",
  艺术: "art",
  音乐: "music",
  戏剧: "theatre",
  电影: "film",
  媒体: "media",
  传媒: "media",
  传播: "communication",
  文化: "cultur",
  教育: "educat",
  英语: "english",
  日本: "japan",
  诗: "poetry",
  史: "histor",
});
export function subjectWords(text) {
  let left = text;
  const at = [];
  for (const [zh, english] of subjects) {
    const i = left.indexOf(zh);
    if (i < 0) continue;
    at.push([i, english]);
    left = left.replace(zh, "\u3000".repeat(zh.length));
  }
  return at.sort((a, b) => a[0] - b[0]).map(([, english]) => english);
}
