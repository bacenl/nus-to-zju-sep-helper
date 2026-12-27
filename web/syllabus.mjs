// A course's details laid out like the 课程教学大纲 ZJU hands out, as a Word file or
// a page to print. Only ZJU's own text goes in. What it leaves out stays blank.
const LABELS = ["课程简介", "教学大纲", "英文课程简介", "英文教学大纲"];
// What a teacher types when the text is still to come.
const empty = (text) => /^(待填写|暂无|无|\/|-)?$/.test(text.trim());

// ZJU's four texts about a course. An outline a student pasted may not have the
// labels, so all of it counts as the syllabus.
export function outlineParts(outline) {
  const lines = outline.split("\n").map((x) => x.trim());
  const at = [];
  for (const label of LABELS)
    at.push(lines.indexOf(label, (at.at(-1) ?? -1) + 1));
  if (at.includes(-1))
    return {
      zh: "",
      syllabus: lines.filter(Boolean).join("\n"),
      en: "",
      enSyllabus: "",
    };
  const [zh, syllabus, en, enSyllabus] = at.map((from, i) => {
    const text = lines
      .slice(from + 1, at[i + 1])
      .filter(Boolean)
      .join("\n");
    return empty(text) ? "" : text;
  });
  const field = (label) => {
    const i = lines.indexOf(label),
      next = lines[i + 1];
    return i >= 0 && i + 1 < at[0] && !empty(next) ? next : "";
  };
  return { zh, syllabus, en, enSyllabus, before: field("预修要求") };
}
// The total hours the outline states. Without one, the weekly class and practice
// hours over ZJU's 16 weeks, marked as calculated.
export function totalHours(weekly, outline = "") {
  // Not the hours of the lab alone, nor "总学时：16周", which counts weeks.
  const stated = new Set(
    [
      ...outline.matchAll(
        /(?<!(?:实验|实践)[，,]?)总学时数?[ \t]*[:：为是共]?[ \t]*(\d+(?:\.\d+)?)(?![\d.]|[ \t]*[周%/])/g,
      ),
    ].map((m) => String(+m[1])),
  );
  // Two different totals leave no way to tell which is right.
  if (stated.size) return stated.size === 1 ? [...stated][0] : "";
  const [, a, b] = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(weekly || "") || [];
  return a ? `${(+a + +b) * 16}（按16周计算）` : "";
}

// Every line of the document. `size` is in points, 10.5 unless it says.
export function syllabusLines(c, outline, date, { pasted = false } = {}) {
  const { zh, syllabus, en, enSyllabus, before = "" } = outlineParts(outline);
  const weekly = c.weeklyHours || "";
  const line = (text = "", more) => ({ text, ...more });
  const all = (text) => text.split("\n").map((x) => line(x));
  return [
    line(c.zh + "课程教学大纲", { title: true, size: 16 }),
    line(),
    line("课程代码：" + c.code),
    line("课程中文名称：" + c.zh),
    line("课程英文名称：" + (c.title === c.zh ? "" : c.title || "")),
    line(
      `学分：${Number(c.credit).toFixed(1)}\t\t\t周学时：${weekly}\t\t\t总学时：${totalHours(weekly, outline)}`,
    ),
    line("课程类别：" + (c.type || "")),
    line("面向对象："),
    line("预修要求：" + before),
    line(),
    line("一、课程介绍"),
    line("（一）中文简介"),
    ...all(zh),
    line(),
    line("（二）英文简介"),
    ...all(en),
    line(),
    // ZJU sets this part in a little, with some room above it.
    ...(syllabus
      ? all(syllabus).map((x, i) => ({ ...x, inset: true, above: !i }))
      : [
          "二、教学目标",
          "三、课程要求",
          "四、教学安排",
          "五、参考教材及相关资料",
          "六、课程教学网站",
        ].map((x) => line(x))),
    // ZJU's own file has no place for this one, so it keeps ZJU's label.
    ...(enSyllabus ? [line(), line("英文教学大纲"), ...all(enSyllabus)] : []),
    line(),
    line(
      pasted
        ? "Put together from course text the student copied from ZJU. Not a file issued by ZJU. 根据学生复制的课程信息整理，非学校出具。"
        : `Put together from ZJU's course page as of ${date}. Not a file issued by ZJU. 根据浙江大学课程页面整理，非学校出具。`,
      { size: 8, note: true },
    ),
  ];
}

const xml = (s) =>
  s
    // Characters that XML, and so Word, refuses.
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export const syllabusHtml = (lines) =>
  `<div class="syllabus">${lines
    .map(
      (x) =>
        `<p${x.title ? ' class="title"' : x.note ? ' class="note"' : x.inset ? ' class="inset"' : ""}>${
          x.text
            .split(/\t+/)
            .map((part) => `<span>${xml(part)}</span>`)
            .join("") || "<br>"
        }</p>`,
    )
    .join("")}</div>`;

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006";
const TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml";
function documentXml(lines) {
  const body = lines.map(({ text, size, title, note, inset, above }) => {
    const run =
      (title ? "<w:b/><w:bCs/>" : "") +
      (note ? '<w:color w:val="666666"/>' : "") +
      (size ? `<w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/>` : "");
    const words = text
      .split("\t")
      .map((t) => (t ? `<w:t xml:space="preserve">${xml(t)}</w:t>` : ""))
      .join("<w:tab/>");
    return `<w:p><w:pPr>${above ? '<w:spacing w:before="100"/>' : ""}${inset ? '<w:ind w:left="120" w:right="120"/>' : ""}<w:jc w:val="${title ? "center" : "left"}"/></w:pPr>${
      words ? `<w:r>${run ? `<w:rPr>${run}</w:rPr>` : ""}${words}</w:r>` : ""
    }</w:p>`;
  });
  return `${HEAD}<w:document xmlns:w="${W}"><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1134" w:bottom="1440" w:left="1134" w:header="851" w:footer="992" w:gutter="0"/><w:cols w:space="425"/><w:docGrid w:type="lines" w:linePitch="312"/></w:sectPr></w:body></w:document>`;
}
const STYLES = `${HEAD}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="SimSun" w:hAnsi="SimSun" w:eastAsia="宋体" w:cs="Times New Roman"/><w:sz w:val="21"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:eastAsia="zh-CN" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="a"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:widowControl w:val="0"/><w:jc w:val="both"/></w:pPr><w:rPr><w:kern w:val="2"/></w:rPr></w:style></w:styles>`;
// ZJU's own settings that decide where tabs land and lines break.
const SETTINGS = `${HEAD}<w:settings xmlns:w="${W}"><w:defaultTabStop w:val="420"/><w:characterSpacingControl w:val="compressPunctuation"/><w:compat><w:balanceSingleByteDoubleByteWidth/><w:doNotExpandShiftReturn/><w:useFELayout/><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
const files = (lines) => ({
  "[Content_Types].xml": `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TYPE}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TYPE}.styles+xml"/><Override PartName="/word/settings.xml" ContentType="${TYPE}.settings+xml"/></Types>`,
  "_rels/.rels": `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`,
  "word/_rels/document.xml.rels": `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}/settings" Target="settings.xml"/></Relationships>`,
  "word/styles.xml": STYLES,
  "word/settings.xml": SETTINGS,
  "word/document.xml": documentXml(lines),
});
function crc32(bytes) {
  let crc = -1;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}
// A Word file is a zip of XML files. Nothing in it needs squeezing.
export function syllabusDocx(lines) {
  const parts = [],
    index = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files(lines))) {
    const path = new TextEncoder().encode(name),
      bytes = new TextEncoder().encode(text);
    const fields = new DataView(new ArrayBuffer(26));
    fields.setUint16(0, 20, true);
    fields.setUint16(2, 0x800, true); // Names are UTF-8
    fields.setUint16(8, 0x21, true); // 1 January 1980, the earliest zip date
    fields.setUint32(10, crc32(bytes), true);
    fields.setUint32(14, bytes.length, true);
    fields.setUint32(18, bytes.length, true);
    fields.setUint16(22, path.length, true);
    const shared = new Uint8Array(fields.buffer);
    const start = new Uint8Array([0x50, 0x4b, 3, 4, ...shared, ...path]);
    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, offset, true);
    index.push(
      new Uint8Array([
        ...[0x50, 0x4b, 1, 2, 20, 0],
        ...shared,
        ...new Uint8Array(tail.buffer),
        ...path,
      ]),
    );
    parts.push(start, bytes);
    offset += start.length + bytes.length;
  }
  const size = index.reduce((n, x) => n + x.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, index.length, true);
  end.setUint16(10, index.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const part of [...parts, ...index, new Uint8Array(end.buffer)]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

// An email asking ZJU for its own file. It opens in the student's mail app, and
// nothing is sent from here.
export const syllabusEmail = (address, c) =>
  `mailto:${address}?subject=${encodeURIComponent(`Course syllabus 课程教学大纲: ${c.code} ${c.zh}`)}&body=${encodeURIComponent(
    [
      "您好！",
      "我是参加浙江大学交换项目的新加坡国立大学（NUS）学生。请问能否提供以下课程的官方教学大纲，用于学分转换？谢谢！",
      "",
      "Hello, I'm a student from the National University of Singapore on the exchange programme with ZJU. Could you send me the official syllabus of this course for my credit transfer? Thank you!",
      "",
      `课程代码 Course code: ${c.code}`,
      `课程中文名称 Chinese name: ${c.zh}`,
      ...(c.title && c.title !== c.zh
        ? [`课程英文名称 English name: ${c.title}`]
        : []),
      "",
      "[Your name]",
    ].join("\r\n"),
  )}`;
