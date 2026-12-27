import test from "node:test";
import assert from "node:assert/strict";
import { pack, unpack } from "../web/chatlog.mjs";

test("a saved chat finds its courses again in the list", () => {
  const course = { code: "OPT2020M", title: "Networks", sections: [{ term: "春" }] };
  const list = new Map([[course.code, course]]);
  const chat = {
    turns: [{ question: "Which?", cards: [{ kind: "courses", items: [{ c: course, index: 0 }] }] }],
  };
  const text = pack(chat, list);
  assert(!text.includes("Networks"));
  const newer = { ...course, title: "Computer Networks" };
  const back = unpack(text, new Map([[course.code, newer]]));
  assert.equal(back.turns[0].cards[0].items[0].c, newer);
});
