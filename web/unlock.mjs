// NUS transcripts open without a password, but are still encrypted because they
// restrict editing. PDF readers open such files with an empty password, and so do
// we. A file that needs a real password stays closed.
const pad = Uint8Array.from(
  "28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a".match(
    /../g,
  ),
  (h) => parseInt(h, 16),
);
const raw = (s) => Uint8Array.from(s || "", (c) => c.charCodeAt(0));
const join = (...parts) => new Uint8Array(parts.flatMap((p) => [...p]));
const little = (n, size) =>
  Uint8Array.from({ length: size }, (_, i) => (n >> (8 * i)) & 255);

// Browsers offer AES but not MD5 or RC4, which these files also need.
const turns = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const sines = Array.from(
  { length: 64 },
  (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0,
);
export function md5(bytes) {
  const data = new Uint8Array(((bytes.length + 72) >> 6) << 6);
  data.set(bytes);
  data[bytes.length] = 128;
  const view = new DataView(data.buffer);
  view.setUint32(data.length - 8, bytes.length * 8, true);
  const sum = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let at = 0; at < data.length; at += 64) {
    let [a, b, c, d] = sum;
    for (let i = 0; i < 64; i++) {
      const round = i >> 4;
      const [mix, word] = [
        [(b & c) | (~b & d), i],
        [(d & b) | (~d & c), 5 * i + 1],
        [b ^ c ^ d, 3 * i + 5],
        [c ^ (b | ~d), 7 * i],
      ][round];
      const x =
        (a + mix + sines[i] + view.getInt32(at + (word % 16) * 4, true)) | 0;
      const turn = turns[round * 4 + (i % 4)];
      [a, d, c, b] = [d, c, b, (b + ((x << turn) | (x >>> (32 - turn)))) | 0];
    }
    [a, b, c, d].forEach((n, i) => (sum[i] = (sum[i] + n) | 0));
  }
  return join(...sum.map((n) => little(n, 4)));
}
export function rc4(key, data) {
  const box = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + box[i] + key[i % key.length]) & 255;
    [box[i], box[j]] = [box[j], box[i]];
  }
  let i = 0,
    j = 0;
  return data.map((byte) => {
    i = (i + 1) & 255;
    j = (j + box[i]) & 255;
    [box[i], box[j]] = [box[j], box[i]];
    return byte ^ box[(box[i] + box[j]) & 255];
  });
}

// Takes the PDF's Encrypt dictionary and first ID. Gives a function that decrypts
// one stream, or null when the file needs a password or a newer kind of encryption.
export function unlock(dict, id) {
  const version = dict.get("V"),
    revision = dict.get("R");
  if (dict.get("Filter")?.name !== "Standard" || ![1, 2, 4].includes(version))
    return null;
  let method = "V2";
  if (version === 4) {
    const filter = dict.get("StmF")?.name || "Identity";
    method =
      filter === "Identity"
        ? "None"
        : dict.get("CF")?.get(filter)?.get("CFM")?.name;
    if (!["None", "V2", "AESV2"].includes(method)) return null;
  }
  const size =
    version === 1 ? 5 : version === 4 ? 16 : (dict.get("Length") || 40) / 8;
  let key = md5(
    join(
      pad,
      raw(dict.get("O")?.str).subarray(0, 32),
      little(dict.get("P"), 4),
      raw(id),
      revision >= 4 && dict.get("EncryptMetadata")?.op === "false"
        ? [255, 255, 255, 255]
        : [],
    ),
  ).subarray(0, size);
  if (revision >= 3)
    for (let i = 0; i < 50; i++) key = md5(key).subarray(0, size);
  // The file holds a value that only the right password can reproduce.
  let check = pad;
  if (revision >= 3) {
    check = md5(join(pad, raw(id)));
    for (let i = 0; i < 20; i++)
      check = rc4(
        key.map((b) => b ^ i),
        check,
      );
  } else check = rc4(key, check);
  const wanted = raw(dict.get("U")?.str);
  if (wanted.length < 32 || check.some((byte, i) => byte !== wanted[i]))
    return null;

  return async (data, number, generation) => {
    if (method === "None" || !data.length) return data;
    const aes = method === "AESV2";
    const own = md5(
      join(
        key,
        little(number, 3),
        little(generation, 2),
        aes ? raw("sAlT") : [],
      ),
    ).subarray(0, Math.min(size + 5, 16));
    if (!aes) return rc4(own, data);
    const secret = await crypto.subtle.importKey("raw", own, "AES-CBC", false, [
      "decrypt",
    ]);
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-CBC", iv: data.subarray(0, 16) },
        secret,
        data.subarray(16),
      ),
    );
  };
}
