import assert from "node:assert/strict";
import test from "node:test";
import { hours, hoursText, weights } from "./web/mapping.mjs";

test("weekly hours become semester hours only when they match the credits", () => {
  assert.deepEqual(hours({ weeklyHours: "2.5-2.0", credit: 3.5 }), {
    taught: 40,
    lab: 32,
  });
  assert.equal(
    hoursText({ weeklyHours: "2.0-0.0", credit: 2 }),
    "32 hours of classes",
  );
  assert.equal(hours({ weeklyHours: "4.0-0.0", credit: 2 }), null);
  assert.equal(
    hoursText({ weeklyHours: "+8", credit: 6 }),
    "ZJU lists “+8” a week",
  );
  assert.equal(hoursText({ credit: 3 }), "");
});
test("assessment weights stop at the next heading", () => {
  const outline = `三、课程要求
出勤 100%
（二）考试评分与建议
作业（Homework）： 10%
期末笔试：40％
按时完成
四、教学安排
第一章 20%`;
  assert.deepEqual(weights(outline), [
    "作业（Homework）： 10%",
    "期末笔试：40％",
  ]);
  assert.deepEqual(weights("课程简介"), []);
});
