import test from "node:test";
import assert from "node:assert/strict";
import { shared, toApp, withoutContacts } from "../scripts/to-app.mjs";
import {
  SignedOut,
  parseDetails,
  pickClass,
  plain,
  portal,
  readTerm,
  sweep,
} from "../scripts/collect.mjs";

// Behaves like the portal search: prefix filters and a hard 50-row cap.
function fakeSearch(codes) {
  const query = async (conditions) => {
    query.calls++;
    return codes
      .filter((c) =>
        conditions.every(
          ([how, v]) => c.startsWith(v) === (how === "leftlike"),
        ),
      )
      .slice(0, 50)
      .map((kcdm) => ({ kcdm }));
  };
  query.calls = 0;
  return query;
}
test("sweep gets past the cap and finds prefixes it was never told about", async () => {
  const codes = [];
  for (const p of ["ECON", "ECE", "CS", "MATH", "ZZ9"])
    for (let i = 0; i < 180; i++) codes.push(p + (1000 + i * 7) + "M");
  const known = new Map();
  const query = fakeSearch(codes);
  assert.deepEqual(await sweep(query, known), []);
  assert.deepEqual([...known.keys()].sort(), codes.sort());
});
test("sweep handles a code that is itself a prefix", async () => {
  const codes = [
    "AB",
    ...Array.from({ length: 60 }, (_, i) => "AB" + (10 + i)),
  ];
  const known = new Map();
  assert.deepEqual(await sweep(fakeSearch(codes), known), []);
  assert.equal(known.size, 61);
});
test("details are unescaped once per layer and keep English spaces", () => {
  const inner = `<span id="kczwmc">经济法</span><span id="kcdm">ECON3028M</span>
    <span id="kcywmc">Economic Law</span><td class="label">课程简介</td>
    <td><textarea name="kcjj">第一行
A &lt; B &amp; C</textarea></td><td class="label">教学大纲</td>
    <td><div class="jxdg-div"><style>td{x:1}</style><p>第一章</p><p>第二章</p></div></td>
    <td class="label">英文课程简介</td><td><textarea name="ywkcjj">Basic law</textarea></td>
    <td class="label">英文教学大纲</td><td><div></div></td>`;
  const esc = (s) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;");
  const d = parseDetails(
    `<input type="text" name="xkjjHtml" value="${esc(inner)}">`,
  );
  assert.equal(d.en, "Economic Law");
  assert.equal(d.summaryZh, "第一行\nA < B & C");
  assert.equal(d.summaryEn, "Basic law");
  assert.equal(d.syllabusZh, "第一章\n第二章");
  assert.equal(d.syllabusEn, "");
});
test("class rows drop personal status and placeholder dashes", () => {
  const c = pickClass({
    xkkh: "x",
    sksj: "周一第1,2节<br/>周三第3节",
    sfxz: "1",
    mxdx: "--",
  });
  assert.equal(c.time, "周一第1,2节\n周三第3节");
  assert.equal(c.audience, "");
  assert.ok(!("sfxz" in c) && !("id" in c));
  assert.equal(plain("a&nbsp;b"), "a b");
  assert.equal(
    plain("1.&ensp;&ldquo;x&rdquo; &mdash; y&sup2; &foo;"),
    "1. “x” — y² &foo;",
  );
});
test("the term and tabs come from the page, not from this year", () => {
  const page = `<input type="hidden" id="xn" value="2031-2032"/>
    <input type="hidden" id="xq" value="1"/><input id="nj" value="2030"/>
    <input id="zydm" value="0001"/><ul>
    <li title="通识选修课程"><a>通识</a><ul>
    <li title="全部课程" kclbmc="通识选修" kcbs=""><a onclick="categroyClick(this,'xk_n','bl')">全部</a></li>
    <li title="搜索引擎"><a onclick="categroyClick(this,'xk_9','bl')">搜索</a></li></ul></li></ul>`;
  const t = readTerm(page);
  assert.equal(t.xn + "-" + t.xq, "2031-2032-1");
  assert.deepEqual(t.tabs, [
    { dl: "xk_n", lx: "bl", xkmc: "通识选修", kcbs: "" },
  ]);
  assert.throws(() => readTerm("<html>closed</html>"), /course selection open/);
});
test("conversion keeps class details and reads odd weeks", () => {
  const k = {
    teacher: "甲\n乙",
    term: "春",
    time: "周一第1,2节\n周三第3节",
    room: "A\nB",
    exam: "",
    places: "3/40",
    textbook: "",
    teachingMode: "全英文",
    format: "",
    audience: "",
    international: "否",
  };
  const app = toApp({
    year: "2031-2032",
    semester: "2",
    date: "2032-01-02T00:00:00Z",
    courses: [
      {
        code: "AB1000M",
        old: "",
        zh: "例",
        credits: "2.0",
        weeklyHours: "2.0-0.0",
        requires: false,
        type: "",
        group: "",
        tag: "",
        department: "化学系",
        classes: [k, { ...k, term: "夏", time: "周一第1,2节{单周}" }],
        details: null,
      },
    ],
  });
  const [a, b] = app.courses[0].sections;
  assert.equal(app.semester, "春夏");
  assert.equal(app.courses[0].credit, 2);
  assert.deepEqual(a.meetings, [
    { day: 0, start: 1, end: 2 },
    { day: 2, start: 3, end: 3 },
  ]);
  assert.equal(a.teacher, "甲；乙");
  assert.equal(a.teachingMode, "全英文");
  assert.equal(a.places, "3/40");
  assert.deepEqual(b.meetings, [{ day: 0, start: 1, end: 2, weeks: "odd" }]);
  assert.equal(b.raw, "周一第1,2节{单周}");
});
test("a dropped connection is waited out, a sign-out is not", async () => {
  let calls = 0;
  const get = portal(
    async () => {
      if (++calls < 20) throw Error("offline");
      return { status: 200, body: "ok" };
    },
    async () => {},
  );
  assert.equal(await get("index"), "ok");
  assert.equal(calls, 20);
  const out = portal(
    async () => ({ status: 302, body: "" }),
    async () => {},
  );
  await assert.rejects(out("index"), SignedOut);
  let errors = 0;
  const broken = portal(
    async () => (errors++, { status: 500, body: "" }),
    async () => {},
  );
  await assert.rejects(broken("index"), /status 500/);
  assert.equal(errors, 4);
});
test("a prerequisite box that says none is not a prerequisite", () => {
  const read = (prerequisites) =>
    toApp({
      year: "2031-2032",
      semester: "2",
      date: "2032-01-02T00:00:00Z",
      courses: [
        {
          code: "AB1000M",
          zh: "例",
          requires: true,
          classes: [],
          details: { prerequisites },
        },
      ],
    }).courses[0].requires;
  assert.equal(read("无"), false);
  assert.equal(read("微积分"), true);
});
test("teachers' contact details stay out of the planner's copy", () => {
  // Joined here so the private-details check does not mistake these for real ones.
  const email = ["a.b1", "example.edu.cn"].join("@");
  const mobile = "138" + "0".repeat(8);
  const landline = "0571-" + "1234".repeat(2);
  assert.equal(
    withoutContacts(`邮箱：${email}，电话：${landline}；手机 ${mobile}`),
    "邮箱：[email removed]，电话：[number removed]；手机 [number removed]",
  );
  assert.equal(
    withoutContacts(`办公室 ${landline}`),
    "办公室 [number removed]",
  );
  const plainText =
    "1. ISBN 9787040396638，2019年 QQ群答疑，第1-16周，2027-06-18，https://new.qq.com/omn/20190101/1.html";
  assert.equal(withoutContacts(plainText), plainText);
  assert.equal(
    withoutContacts("用户名：课程；密码：example1，首次登录密码：Abc@学号）"),
    "用户名：课程；密码：[removed]，首次登录密码：[removed]）",
  );
  assert.equal(withoutContacts("张三" + "0000001"), "张三[number removed]");
  const ciphers = "分组密码: ECB、CBC；《生命密码：基因科普书》";
  assert.equal(withoutContacts(ciphers), ciphers);
});
test("the shared copy keeps outlines in their own file, one course per line", () => {
  const app = {
    year: "2026-2027",
    courses: [{ code: "A1", zh: "甲", outline: "one\ntwo" }, { code: "B2" }],
  };
  const files = shared(app);
  assert.deepEqual(JSON.parse(files["courses.json"]), {
    year: "2026-2027",
    courses: [{ code: "A1", zh: "甲" }, { code: "B2" }],
  });
  assert.deepEqual(JSON.parse(files["outlines.json"]), { A1: "one\ntwo" });
  assert.equal(files["courses.json"].split("\n").length, 5);
});
