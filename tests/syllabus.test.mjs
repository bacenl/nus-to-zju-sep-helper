import test from "node:test";
import assert from "node:assert/strict";
import {
  outlineParts,
  syllabusDocx,
  syllabusEmail,
  syllabusHtml,
  syllabusLines,
  totalHours,
} from "../web/syllabus.mjs";

const course = {
  code: "XX1001M",
  zh: "示例课程",
  title: "Sample & Example",
  credit: 4,
  weeklyHours: "3.0-2.0",
  type: "专业课",
};
const outline = `示例课程
课程代码
XX1001M
预修要求
课程简介
中文介绍。
教学大纲
二、教学目标
目标 <一>
英文课程简介
English summary.
英文教学大纲`;
const words = (lines) => lines.map((x) => x.text);

test("the document follows ZJU's order and keeps its text", () => {
  const lines = words(syllabusLines(course, outline, "2026-12-26"));
  assert.deepEqual(lines.slice(0, 19), [
    "示例课程课程教学大纲",
    "",
    "课程代码：XX1001M",
    "课程中文名称：示例课程",
    "课程英文名称：Sample & Example",
    "学分：4.0\t\t\t周学时：3.0-2.0\t\t\t总学时：80（按16周计算）",
    "课程类别：专业课",
    "面向对象：",
    "预修要求：",
    "",
    "一、课程介绍",
    "（一）中文简介",
    "中文介绍。",
    "",
    "（二）英文简介",
    "English summary.",
    "",
    "二、教学目标",
    "目标 <一>",
  ]);
  assert.match(lines.at(-1), /2026-12-26.*Not a file issued by ZJU/);
});
test("what ZJU leaves out stays blank under its heading", () => {
  const bare = outline
    .replace("二、教学目标\n目标 <一>", "待填写")
    .replace("中文介绍。", "待填写");
  const lines = words(syllabusLines(course, bare, "2026-12-26"));
  assert(!lines.join().includes("待填写"));
  for (const heading of ["二、教学目标", "六、课程教学网站"])
    assert(lines.includes(heading));
  assert.equal(totalHours("+10"), "");
  assert.equal(totalHours("1.5-1.0"), "40（按16周计算）");
});
test("a total the outline states comes before a calculated one", () => {
  const total = (text) => totalHours("3.0-1.0", text);
  const calculated = "64（按16周计算）";
  assert.equal(total("周学时：3.0-1.0 总学时：80学时"), "80");
  assert.equal(total("总学时：192.0"), "192");
  assert.equal(total("本课程总学时48学时，其中课堂讲授32学时"), "48");
  assert.equal(total("（课程总学时为32）"), "32");
  assert.equal(total("总学时：64"), "64");
  assert.equal(total("总学时：16周，每周课堂教学4学时"), calculated);
  assert.equal(total("实验总学时16，实验学分0.5"), calculated);
  assert.equal(total("课程实验，总学时32学时"), calculated);
  assert.equal(total("约占总学时的70%"), calculated);
  assert.equal(total("总学时：48\n总学时：64"), "");
});
test("a prerequisite ZJU names is kept, and pasted text says where it is from", () => {
  const { before } = outlineParts(
    outline.replace("预修要求\n", "预修要求\n微积分\n"),
  );
  assert.equal(before, "微积分");
  const lines = words(
    syllabusLines(course, "Pasted text", "2026-12-26", { pasted: true }),
  );
  assert(lines.includes("Pasted text"));
  assert.match(lines.at(-1), /the student copied/);
});
test("the Word file is a sound zip with escaped text", () => {
  const bytes = Buffer.from(
    syllabusDocx(syllabusLines(course, outline + "\u0001", "2026-12-26")),
  );
  const found = {};
  const end = bytes.length - 22;
  let at = bytes.readUInt32LE(end + 16);
  for (let i = 0; i < bytes.readUInt16LE(end + 10); i++) {
    assert.equal(bytes.readUInt32LE(at), 0x02014b50);
    const size = bytes.readUInt32LE(at + 20),
      long = bytes.readUInt16LE(at + 28),
      from = bytes.readUInt32LE(at + 42);
    const name = bytes.toString("utf8", at + 46, at + 46 + long);
    assert.equal(bytes.readUInt32LE(from), 0x04034b50);
    found[name] = bytes.toString(
      "utf8",
      from + 30 + long,
      from + 30 + long + size,
    );
    at += 46 + long;
  }
  assert.equal(at, end);
  assert.equal(Object.keys(found).length, 6);
  const text = found["word/document.xml"];
  assert(text.includes("Sample &amp; Example") && text.includes("&lt;一&gt;"));
  assert(!text.includes("\u0001"));
  assert(syllabusHtml([{ text: "<b>" }]).includes("&lt;b&gt;"));
});
test("the email names the course and only opens a mail app", () => {
  const link = syllabusEmail("someone.example", course);
  assert(link.startsWith("mailto:someone.example?subject="));
  const text = decodeURIComponent(link);
  for (const x of [course.code, course.zh, course.title])
    assert(text.includes(x));
  assert(!link.includes("Sample & "));
});
