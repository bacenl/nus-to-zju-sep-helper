import assert from "node:assert/strict";
import test from "node:test";
import { hours, weights } from "../scripts/components.mjs";

const outline = (text) => `考试评分与建议\n${text}\n四、教学安排\n第一章 20%`;
const row = (exam, assignments, quiz, others, remark) => ({
  exam,
  assignments,
  quiz,
  others,
  ...(remark && { remark }),
});

test("hours are kept only when they agree with the credits", () => {
  assert.deepEqual(hours({ weeklyHours: "2.5-2.0", credit: 3.5 }), {
    lecture: 2.5,
    lab: 2,
  });
  // The portal cuts long values short.
  assert.deepEqual(hours({ weeklyHours: "0.0-10.", credit: 5 }), {
    lecture: 0,
    lab: 10,
  });
  assert.equal(hours({ weeklyHours: "4.0-0.0", credit: 2 }), null);
  assert.equal(hours({ weeklyHours: "+8", credit: 6 }), null);
  assert.equal(hours({ credit: 3 }), null);
});
test("a split into lectures and tutorials must add up to ZJU's own hours", () => {
  const c = { weeklyHours: "3.0-0.0", credit: 3 };
  assert.deepEqual(hours(c, "（一）授课方式与要求\n讲授32学时，讨论16学时"), {
    lecture: 2,
    tutorial: 1,
    lab: 0,
  });
  assert.deepEqual(hours(c, "（一）授课方式与要求\n讲授30学时，讨论16学时"), {
    lecture: 3,
    lab: 0,
  });
});
test("each mark goes to its row in EduRec", () => {
  assert.deepEqual(
    weights(
      outline(
        "课程作业占10%；\n随堂测验占10%；\n课程设计占25%；\n期中考试占10%；\n期末考试占45%。",
      ),
    ),
    row(55, 35, 10, 0),
  );
  assert.deepEqual(
    weights(outline("期末考试占60％，平时成绩包括20％的作业和20%的课堂考勤。")),
    row(60, 20, 0, 20, "Attendance"),
  );
  assert.deepEqual(
    weights(
      outline(
        "总分100分，期末开卷考试占50分，课堂讨论占10分，课程作业占40分。",
      ),
    ),
    row(50, 40, 0, 10, "Discussion"),
  );
});
test("parts replace the mark they belong to", () => {
  assert.deepEqual(
    weights(outline("平时成绩40%（作业20%，考勤20%）；期末考试60%。")),
    row(60, 20, 0, 20, "Attendance"),
  );
  assert.deepEqual(
    weights(
      outline("期末考查占30%（其中，期末论文80%，课堂汇报20%），平时测验占70%"),
    ),
    row(0, 24, 70, 6, "Presentation"),
  );
});
test("a mark that covers several things stays whole, under Others", () => {
  assert.deepEqual(
    weights(outline("期末闭卷考试占60%，平时成绩（作业、考勤）占40%")),
    row(60, 0, 0, 40, "Assignments, Attendance"),
  );
  assert.deepEqual(
    weights(outline("期末考试占60%，平时成绩占40%")),
    row(60, 0, 0, 40, "Coursework"),
  );
});
test("nothing is made up when the outline is unclear", () => {
  for (const text of [
    "测试：60%。\n作业：30%。",
    "平时成绩30%-40%，期末成绩60%-70%",
    "期末考试占60%，神秘部分占40%",
    "优秀率控制在25%以内",
    "",
  ])
    assert.equal(weights(outline(text)), null, text);
  assert.equal(weights(""), null);
});
