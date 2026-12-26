"use strict";
/* Picture tools (src/imgkit.js): the parts that write bytes. What the browser does with real pictures is checked by hand. */
const test = require("node:test"), assert = require("node:assert"), zlib = require("node:zlib");
const K = require("../src/imgkit.js");

/** The smallest JPEG the reader understands: start, JFIF with 72 DPI, frame header with the size, one scan, end. */
const jpg = (w, h, jfif = true) => new Uint8Array([0xff, 0xd8, ...(jfif ? [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, 0, 72, 0, 72, 0, 0] : []),
  0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x12, 0x34, 0xff, 0xd9]);
const be = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const chunk = (type, data) => { const b = [...Buffer.from(type, "latin1"), ...data]; return [...be(data.length), ...b, ...be(K.crc32(new Uint8Array(b)))]; };
const png = (w, h) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, ...chunk("IHDR", [...be(w), ...be(h), 8, 0, 0, 0, 0]), ...chunk("IDAT", [...zlib.deflateSync(Buffer.alloc((w + 1) * h))]), ...chunk("IEND", [])]);

test("the file type and size are read from the bytes, not from the name", () => {
  const j = K.info(jpg(413, 531)); assert.deepStrictEqual([j.type, j.w, j.h, j.dpi], ["jpg", 413, 531, 72]);
  const p = K.info(png(20, 10)); assert.deepStrictEqual([p.type, p.w, p.h], ["png", 20, 10]);
  assert.strictEqual(K.info(new Uint8Array(Buffer.from("%PDF-1.7\n1 0 obj\n<<>>"))).type, "pdf");
  assert.strictEqual(K.info(new Uint8Array(Buffer.from("hello world, this is text"))).type || "", "");
  assert.notStrictEqual(K.info(new Uint8Array(Buffer.from("\0\0\0\x18ftypheic\0\0\0\0mif1heic", "latin1"))).type, "jpg");
});

test("DPI is written into the file and the picture stays as it was", () => {
  for (const src of [jpg(300, 400), jpg(300, 400, false)]) for (const d of [72, 200, 300]) {
    const b = K.setDpi(src, d), i = K.info(b);
    assert.deepStrictEqual([i.type, i.w, i.h, i.dpi], ["jpg", 300, 400, d]);
    assert.strictEqual(Buffer.from(b.slice(-13)).toString("hex"), Buffer.from(src.slice(-13)).toString("hex"));
    assert.strictEqual(K.setDpi(b, d).length, b.length);                        // a second time changes no length
  }
  const q = K.setDpi(png(20, 10), 200), i = K.info(q); assert.deepStrictEqual([i.type, i.w, i.h, i.dpi], ["png", 20, 10, 200]);
  assert.strictEqual(K.crc32(new Uint8Array(Buffer.from("123456789"))), 0xcbf43926);
  for (let at = 8; at < q.length;) { const n = Buffer.from(q).readUInt32BE(at); assert.strictEqual(Buffer.from(q).readUInt32BE(at + 8 + n), K.crc32(q.slice(at + 4, at + 8 + n)), "chunk checksum"); at += 12 + n; }
});

test("a file below the minimum KB is filled up to the byte, however much is missing", () => {
  for (const want of [100, 20480, 51200, 70000, 204800, 900000]) {
    const src = jpg(140, 60), b = K.jpegPad(src, want), i = K.info(b);
    assert.ok(b.length >= want && b.length <= want + 8, `${want}: ${b.length}`); assert.deepStrictEqual([i.type, i.w, i.h], ["jpg", 140, 60]);
  }
});

test("a KB limit is met whether the form counts 1,000 or 1,024 bytes", () => {
  const L = K.limits({ min: 20, max: 50 }); assert.deepStrictEqual([L.lo, L.hi], [20480, 50000]);
  const ok = (n, r) => K.check({ type: "jpg", w: 200, h: 230 }, n, r).every((m) => m.ok), r = { min: 20, max: 50 };
  assert.ok(ok(20480, r) && ok(50000, r));
  assert.ok(ok(51200, r) && ok(20000, r));                                       // a visitor's own file passes under either reading
  assert.ok(!ok(19000, r) && !ok(52000, r));
  assert.ok(!K.check({ type: "png", w: 200, h: 230 }, 30000, r).every((m) => m.ok));
  assert.ok(K.check({ type: "pdf" }, 90000, { pdf: 1, min: 50, max: 300 }).every((m) => m.ok));
  assert.deepStrictEqual([K.range({ min: 20, max: 50 }), K.range({ max: 80 }), K.range({ min: 5 }), K.range({})], ["20–50 KB", "≤ 80 KB", "≥ 5 KB", ""]);
});

test("the PDF is a real one: page count, A4, and every object where the table says", () => {
  for (const n of [1, 3]) {
    const b = Buffer.from(K.pdf(Array.from({ length: n }, () => ({ jpg: jpg(800, 1100), w: 800, h: 1100 })))), s = b.toString("latin1");
    assert.ok(s.startsWith("%PDF-1.") && /%%EOF\s*$/.test(s)); assert.match(s, new RegExp(`/Count ${n}\\b`)); assert.match(s, /\/MediaBox ?\[ ?0 0 595(\.\d+)? 842/);
    const at = +/startxref\s+(\d+)/.exec(s)[1]; assert.strictEqual(s.slice(at, at + 4), "xref");
    const rows = [...s.slice(at).matchAll(/^(\d{10}) \d{5} n/gm)].map((m) => +m[1]); assert.ok(rows.length >= 2 + 3 * n);
    rows.forEach((o, i) => assert.strictEqual(s.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
    for (const m of s.matchAll(/\/Length (\d+)[^>]*>>\s*stream\r?\n/g)) assert.match(s.slice(m.index + m[0].length + +m[1], m.index + m[0].length + +m[1] + 12), /^\s*endstream/);
  }
});

test("ink on uneven paper: the paper turns white, the ink stays, and its frame is found", () => {
  const w = 240, h = 120, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 225 - 90 * (x / w), ink = y >= 55 && y < 61 && x >= 60 && x < 180, i = (y * w + x) * 4; px[i] = ink ? 40 : v; px[i + 1] = ink ? 45 : v; px[i + 2] = ink ? 110 : v; px[i + 3] = 255; }
  const out = K.cleanPaper(px, w, h, 0.42, 0.87), at = (x, y) => (out[(y * w + x) * 4] + out[(y * w + x) * 4 + 1]) / 2;
  assert.ok(at(5, 5) > 245 && at(235, 115) > 245 && at(200, 20) > 245, "paper is white in the light and in the shadow"); assert.ok(at(120, 58) < 120, "ink stays dark");
});

test("English and Hindi have the same messages", () => {
  assert.deepStrictEqual(Object.keys(K.T.hi).sort(), Object.keys(K.T.en).sort()); assert.deepStrictEqual(Object.keys(K.T.hi.pk).sort(), Object.keys(K.T.en.pk).sort());
  for (const [k, v] of Object.entries(K.T.hi)) if (typeof v === "string") assert.ok(v.trim(), k);
});
