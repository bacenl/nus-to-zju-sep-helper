// Reads the words out of a PDF inside the browser, so a transcript never has to
// be uploaded. Handles the common kinds of text PDF. Scans and files that need a
// password are refused with a reason, and the page then offers other ways in.
import { unlock } from "./unlock.mjs";
export class Unreadable extends Error {}
const latin = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return s;
};
const inflate = async (bytes) =>
  new Uint8Array(
    await new Response(
      new Blob([bytes])
        .stream()
        .pipeThrough(new DecompressionStream("deflate")),
    ).arrayBuffer(),
  );

// Values: numbers, {ref}, {name}, {str}, arrays, Maps for dictionaries, {op}.
const escapes = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" };
function* read(s, at = 0) {
  const token = /[^\s\0]/g;
  const stack = [];
  let list = null;
  while (true) {
    token.lastIndex = at;
    const found = token.exec(s);
    if (!found) return;
    at = found.index;
    const ch = s[at];
    let value;
    if (ch === "%") {
      while (at < s.length && !"\r\n".includes(s[at])) at++;
      continue;
    } else if (ch === "(") {
      let depth = 1,
        out = "";
      for (at++; at < s.length; at++) {
        const c = s[at];
        if (c === "\\") {
          const octal = /^[0-7]{1,3}/.exec(s.slice(at + 1, at + 4));
          if (octal) {
            out += String.fromCharCode(parseInt(octal[0], 8) & 255);
            at += octal[0].length;
          } else {
            const next = s[++at];
            if (next !== "\n" && next !== "\r") out += escapes[next] ?? next;
          }
          continue;
        }
        if (c === "(") depth++;
        if (c === ")" && !--depth) break;
        out += c;
      }
      at++;
      value = { str: out };
    } else if (s.startsWith("<<", at) || ch === "[") {
      at += ch === "[" ? 1 : 2;
      stack.push({ list, dict: ch !== "[" });
      list = [];
      continue;
    } else if (s.startsWith(">>", at) || ch === "]") {
      at += ch === "]" ? 1 : 2;
      const open = stack.pop();
      if (!open) continue;
      value = list;
      if (open.dict) {
        value = new Map();
        for (let i = 0; i + 1 < list.length; i += 2)
          value.set(list[i].name, list[i + 1]);
      }
      list = open.list;
    } else if (ch === "<") {
      const end = s.indexOf(">", at);
      if (end < 0) return;
      const hex = s.slice(at + 1, end).replace(/\s/g, "");
      value = {
        str: (hex.length % 2 ? hex + "0" : hex).replace(/../g, (h) =>
          String.fromCharCode(parseInt(h, 16)),
        ),
      };
      at = end + 1;
    } else {
      const word = /\/?[^\s\0()<>[\]{}/%]*/y;
      word.lastIndex = at;
      const text = word.exec(s)[0] || ch;
      at += text.length;
      if (text[0] === "/")
        value = {
          name: text
            .slice(1)
            .replace(/#([0-9a-f]{2})/gi, (_, h) =>
              String.fromCharCode(parseInt(h, 16)),
            ),
        };
      else if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)) value = +text;
      else if (text === "R" && list?.length > 1) {
        list.pop();
        value = { ref: list.pop() };
      } else value = { op: text };
    }
    if (list) list.push(value);
    else yield { value, at };
  }
}

async function load(bytes) {
  const s = latin(bytes);
  if (!s.slice(0, 1024).includes("%PDF"))
    throw new Unreadable("That file isn't a PDF.");
  const objects = new Map();
  const trailers = [...s.matchAll(/\btrailer\s*(?=<<)/g)].map(
    (m) => read(s, m.index + m[0].length).next().value?.value,
  );
  const head = /(\d+)\s+(\d+)\s+obj\b/g;
  for (let m; (m = head.exec(s));) {
    const first = read(s, head.lastIndex).next().value;
    if (!first) continue;
    const object = { value: first.value, id: [+m[1], +m[2]] };
    const start = /\s*stream\r?\n?/y;
    start.lastIndex = first.at;
    if (first.value instanceof Map && start.exec(s)) {
      const from = start.lastIndex,
        length = first.value.get("Length");
      let to = from + length;
      if (!(length >= 0) || !/^\s*endstream/.test(s.slice(to, to + 14)))
        to = s.indexOf("endstream", from);
      if (to < 0) to = s.length;
      object.data = bytes.subarray(from, to);
      head.lastIndex = to;
    } else head.lastIndex = first.at;
    objects.set(+m[1], object);
  }
  for (const object of objects.values())
    if (object.data && object.value.get("Type")?.name === "XRef")
      trailers.push(object.value);
  const trailer = trailers.find((t) => t instanceof Map && t.has("Encrypt"));
  if (trailer) {
    const get = (x) => (x?.ref != null ? objects.get(x.ref)?.value : x);
    const dict = get(trailer.get("Encrypt"));
    const open =
      dict instanceof Map && unlock(dict, get(trailer.get("ID"))?.[0]?.str);
    if (!open)
      throw new Unreadable(
        "That PDF is locked with a password, so we can't read it.",
      );
    for (const object of objects.values())
      if (object.data && object.value.get("Type")?.name !== "XRef")
        try {
          object.data = await open(object.data, ...object.id);
        } catch {
          // One damaged picture or font should not stop the rest.
          object.data = new Uint8Array();
        }
  }
  const unpack = async (object) => {
    if (!object?.data) return "";
    const filters = [object.value.get("Filter")].flat().filter(Boolean);
    if (!filters.length) return latin(object.data);
    if (filters.length > 1 || filters[0].name !== "FlateDecode") return "";
    try {
      return latin(await inflate(object.data));
    } catch {
      return "";
    }
  };
  for (const object of [...objects.values()]) {
    if (!object.data) continue;
    if (object.value.get("Type")?.name !== "ObjStm") continue;
    const text = await unpack(object),
      first = object.value.get("First");
    const index = text.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i + 1 < index.length; i += 2) {
      const inner = read(text, first + index[i + 1]).next().value;
      if (inner && !objects.has(index[i]))
        objects.set(index[i], { value: inner.value });
    }
  }
  return { objects, unpack };
}

const number = (str) => [...str].reduce((n, c) => n * 256 + c.charCodeAt(0), 0);
const utf16 = (str) =>
  (str.match(/[\s\S]{2}/g) || [])
    .map((pair) => String.fromCharCode(number(pair)))
    .join("");
function unicodeMap(text) {
  const map = new Map();
  for (const [, kind, body] of text.matchAll(
    /beginbf(char|range)([\s\S]*?)endbf\1/g,
  )) {
    const values = [...read(body)].map((x) => x.value);
    if (kind === "char")
      for (let i = 0; i + 1 < values.length; i += 2)
        map.set(number(values[i].str), utf16(values[i + 1].str));
    else
      for (let i = 0; i + 2 < values.length; i += 3) {
        const [from, to, target] = values.slice(i, i + 3);
        const low = number(from.str),
          high = Math.min(number(to.str), low + 65535);
        for (let code = low; code <= high; code++)
          if (Array.isArray(target)) {
            if (target[code - low])
              map.set(code, utf16(target[code - low].str));
          } else {
            const base = utf16(target.str);
            map.set(
              code,
              base.slice(0, -1) +
                String.fromCharCode(
                  base.charCodeAt(base.length - 1) + code - low,
                ),
            );
          }
      }
  }
  return map;
}

export async function pdfText(bytes) {
  const { objects, unpack } = await load(bytes);
  const get = (x) => (x?.ref != null ? objects.get(x.ref)?.value : x);
  const fonts = new Map();
  async function font(ref) {
    const key = ref?.ref ?? ref;
    if (fonts.has(key)) return fonts.get(key);
    const dict = get(ref);
    const made = { wide: false, map: new Map(), widths: new Map(), other: 500 };
    fonts.set(key, made);
    if (!(dict instanceof Map)) return made;
    made.wide = dict.get("Subtype")?.name === "Type0";
    const unicode = dict.get("ToUnicode");
    if (unicode?.ref != null)
      made.map = unicodeMap(await unpack(objects.get(unicode.ref)));
    if (made.wide) {
      const child = get(get(dict.get("DescendantFonts"))?.[0]);
      made.other = child?.get("DW") ?? 1000;
      const w = get(child?.get("W")) || [];
      for (let i = 0; i < w.length;) {
        const next = get(w[i + 1]);
        if (Array.isArray(next)) {
          next.forEach((n, j) => made.widths.set(w[i] + j, n));
          i += 2;
        } else {
          for (let c = w[i]; c <= Math.min(next, w[i] + 65535); c++)
            made.widths.set(c, w[i + 2]);
          i += 3;
        }
      }
    } else
      (get(dict.get("Widths")) || []).forEach((n, j) =>
        made.widths.set((get(dict.get("FirstChar")) || 0) + j, n),
      );
    return made;
  }
  let out = "";
  async function draw(content, resources, depth = 0) {
    let face = null,
      size = 1,
      leading = 0,
      line = [1, 0, 0, 1, 0, 0], // where the current line starts
      pen = 0, // how far along it we have written
      end = null, // where the last glyph finished on the page
      args = [];
    const place = () => [
      line[0] * pen + line[4],
      line[1] * pen + line[5],
      Math.hypot(line[0], line[1]) * Math.abs(size) || 1,
    ];
    const move = (x, y) => {
      line = [
        ...line.slice(0, 4),
        line[0] * x + line[2] * y + line[4],
        line[1] * x + line[3] * y + line[5],
      ];
      pen = 0;
    };
    const write = (str) => {
      if (!face) return;
      const [x, y, em] = place();
      if (!end || Math.abs(y - end[1]) > em * 0.4) out += "\n";
      else if (Math.abs(x - end[0]) > em * 0.15) out += " ";
      const step = face.wide ? 2 : 1;
      for (let i = 0; i + step <= str.length; i += step) {
        const code = number(str.slice(i, i + step));
        out +=
          face.map.get(code) ?? (face.wide ? "" : String.fromCharCode(code));
        pen += ((face.widths.get(code) ?? face.other) / 1000) * size;
      }
      end = place();
    };
    for (const { value } of read(content)) {
      if (value?.op === undefined) {
        args.push(value);
        continue;
      }
      const [a, b] = args;
      if (value.op === "BT") {
        line = [1, 0, 0, 1, 0, 0];
        pen = 0;
      } else if (value.op === "Tf") {
        face = await font(get(resources?.get("Font"))?.get(a?.name));
        size = b;
      } else if (value.op === "TL") leading = a;
      else if (value.op === "Td") move(a, b);
      else if (value.op === "TD") {
        leading = -b;
        move(a, b);
      } else if (value.op === "T*") move(0, -leading);
      else if (value.op === "Tm") {
        line = args.slice(0, 6);
        pen = 0;
      } else if (value.op === "Tj") write(a?.str || "");
      else if (value.op === "'" || value.op === '"') {
        move(0, -leading);
        write(args.at(-1)?.str || "");
      } else if (value.op === "TJ") {
        for (const part of a || [])
          if (part.str != null) write(part.str);
          else pen -= (part / 1000) * size;
      } else if (value.op === "Do" && depth < 5) {
        const ref = get(resources?.get("XObject"))?.get(a?.name);
        const form = objects.get(ref?.ref);
        if (form?.value.get("Subtype")?.name === "Form")
          await draw(
            await unpack(form),
            get(form.value.get("Resources")) || resources,
            depth + 1,
          );
      }
      args = [];
    }
  }
  for (const { value } of [...objects.values()]) {
    if (!(value instanceof Map) || value.get("Type")?.name !== "Page") continue;
    let owner = value;
    for (let i = 0; i < 20 && owner && !owner.has("Resources"); i++)
      owner = get(owner.get("Parent"));
    const contents = value.get("Contents");
    const parts = Array.isArray(get(contents)) ? get(contents) : [contents];
    let text = "";
    for (const part of parts)
      text += (await unpack(objects.get(part?.ref))) + "\n";
    await draw(text, get(owner?.get("Resources")));
  }
  if (!/\w{3}/.test(out))
    throw new Unreadable("That PDF has no text in it. It may be a scan.");
  return out;
}
