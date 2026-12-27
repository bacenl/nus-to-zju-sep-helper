import test from "node:test";
import assert from "node:assert/strict";
import { privacy } from "../web/privacy.mjs";

test("the privacy window names only the services this copy uses", () => {
  const page = privacy({ hosted: true, chat: "https://ask.example" });
  assert.match(page, /GitHub hosts it/);
  assert.match(page, /DeepSeek/);
  assert.doesNotMatch(page, /OpenAI/);
  assert.doesNotMatch(privacy({ hosted: true, chat: "" }), /DeepSeek|OpenAI/);
  const own = privacy({ hosted: false, chat: "" });
  assert.match(own, /OpenAI/);
  assert.doesNotMatch(own, /DeepSeek|GitHub hosts it/);
});
