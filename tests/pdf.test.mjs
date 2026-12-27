import assert from "node:assert/strict";
import { createCipheriv, createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import test from "node:test";
import { pdfText, Unreadable } from "../web/pdf.mjs";
import { md5, rc4 } from "../web/unlock.mjs";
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
  const squash = (s) =>
    deflateSync(Buffer.from(s, "latin1")).toString("latin1");
  const text = await pdfText(
    bytes(page(squash(words), "/Filter /FlateDecode")),
  );
  assert.match(text, /CS2040S Data/);
  const inner =
    "<</Type /Page /Resources <</Font <</F1 2 0 R>>>> /Contents 3 0 R>>";
  const packed = squash("1 0 " + inner);
  const file =
    page(words).replace(/1 0 obj[^\n]*/, "") +
    `\n5 0 obj <</Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${packed.length}>> stream\n${packed}\nendstream endobj`;
  assert.match(await pdfText(bytes(file)), /MA1521/);
});
// Encrypted like an NUS transcript, which restricts editing. With a password, the
// file needs it to open.
function encrypted(content, password = "") {
  const pad = Buffer.from(
    "28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a",
    "hex",
  );
  const hash = (...parts) =>
    createHash("md5").update(Buffer.concat(parts)).digest();
  const owner = Buffer.alloc(32, 7),
    id = Buffer.alloc(16, 9),
    rights = Buffer.alloc(4);
  rights.writeInt32LE(-1340);
  let key = hash(
    Buffer.concat([Buffer.from(password), pad]).subarray(0, 32),
    owner,
    rights,
    id,
  );
  for (let i = 0; i < 50; i++) key = hash(key);
  let user = hash(pad, id);
  for (let i = 0; i < 20; i++)
    user = rc4(
      key.map((b) => b ^ i),
      user,
    );
  const own = hash(key, Buffer.from([3, 0, 0, 0, 0]), Buffer.from("sAlT"));
  const iv = Buffer.alloc(16, 5),
    aes = createCipheriv("aes-128-cbc", own, iv);
  const body = Buffer.concat([iv, aes.update(content, "latin1"), aes.final()]);
  const hex = (b) => Buffer.from(b).toString("hex");
  return page(body.toString("latin1")).replace(
    "trailer <<",
    () => `8 0 obj <</Filter /Standard /V 4 /R 4 /Length 128 /P -1340 /O <${hex(owner)}> /U <${hex(user)}${"00".repeat(16)}> /CF <</StdCF <</CFM /AESV2 /Length 16>>>> /StmF /StdCF /StrF /StdCF>> endobj
trailer <</Encrypt 8 0 R /ID [<${hex(id)}> <${hex(id)}>] `,
  );
}
test("opens files that are encrypted without a password", async () => {
  assert.equal(
    Buffer.from(md5(bytes("abc"))).toString("hex"),
    "900150983cd24fb0d6963f7d28e17f72",
  );
  assert.equal(
    Buffer.from(rc4(bytes("Key"), bytes("Plaintext"))).toString("hex"),
    "bbf316e8d940af0ad3",
  );
  assert.match(await pdfText(bytes(encrypted(words))), /CS2040S Data/);
  await assert.rejects(pdfText(bytes(encrypted(words, "secret"))), /password/);
});
test("explains files it cannot read", async () => {
  const locked = page(words).replace("/Root", "/Encrypt 8 0 R /Root");
  await assert.rejects(pdfText(bytes(locked)), /locked/);
  await assert.rejects(pdfText(bytes("hello")), Unreadable);
  await assert.rejects(pdfText(bytes(page("0 0 5 5 re f"))), /scan/);
});
