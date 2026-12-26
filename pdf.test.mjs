import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import test from "node:test";
import { pdfText, Unreadable } from "./web/pdf.mjs";
const bytes = (s) => new Uint8Array(Buffer.from(s, "latin1"));
const page = (content, extra = "") =>
  `%PDF-1.4
1 0 obj <</Type /Page /Resources <</Font <</F1 2 0 R>>>> /Contents 3 0 R>> endobj
2 0 obj <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>> endobj
3 0 obj <</Length ${content.length} ${extra}>> stream
${content}
endstream endobj
trailer <</Root 9 0 R>>`;
const words = `BT /F1 10 Tf 50 700 Td (CS2040S) Tj 90 0 Td [(Da) -20 (ta) -400 (\\(x\\))] TJ T*
0 -14 Td (MA1521) Tj ET`;

test("reads rows, gaps and escaped brackets", async () => {
  assert.equal(
    (await pdfText(bytes(page(words)))).trim(),
    "CS2040S Data (x)\nMA1521",
  );
});
test("reads compressed pages and objects packed in a stream", async () => {
  const squash = (s) => deflateSync(Buffer.from(s, "latin1")).toString("latin1");
  const text = await pdfText(bytes(page(squash(words), "/Filter /FlateDecode")));
  assert.match(text, /CS2040S Data/);
  const inner =
    "<</Type /Page /Resources <</Font <</F1 2 0 R>>>> /Contents 3 0 R>>";
  const packed = squash("1 0 " + inner);
  const file = page(words).replace(/1 0 obj[^\n]*/, "") +
    `\n5 0 obj <</Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${packed.length}>> stream\n${packed}\nendstream endobj`;
  assert.match(await pdfText(bytes(file)), /MA1521/);
});
test("explains files it cannot read", async () => {
  const locked = page(words).replace("/Root", "/Encrypt 8 0 R /Root");
  await assert.rejects(pdfText(bytes(locked)), /locked/);
  await assert.rejects(pdfText(bytes("hello")), Unreadable);
  await assert.rejects(pdfText(bytes(page("0 0 5 5 re f"))), /scan/);
});
