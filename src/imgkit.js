/* imgkit.js: the photo, signature and document tools of /tools/ (served as /imgkit.js, loaded only by those pages).
   Everything happens on the visitor's own phone or computer: no upload, no server, no other library.

   Part 1 is plain byte work (JPEG and PNG headers, KB limits, a small PDF writer). It also runs in Node, where
   test/imgkit.test.js checks it. Part 2 is the page: formtools.js writes <div class="tool kit" data-kit="{…}"> with the
   drop box already in it, and boot() brings it to life.

   A rule is one file a form asks for: { k: photo|sign|thumb|decl|doc|any, t: label, min, max (KB), w, h (pixels we make),
   lo: [w,h], hi: [w,h] (pixels the form accepts), dpi, cm: [w,h], file: "photo", pdf: 1, strip: 1 (name and date) }. */
(function (root, make) {
  var api = make();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.ImgKit = api; if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", api.boot); else api.boot(); }
})(typeof self !== "undefined" ? self : this, function () {
"use strict";

/* ================================ Part 1: bytes ================================ */
var KB = 1024;
/* A portal may count 1 KB as 1,000 or as 1,024 bytes. We stay inside both readings: at least min × 1024, at most max × 1000. */
function limits(rule) { return { lo: Math.ceil((rule.min || 0) * KB), hi: rule.max ? Math.floor(rule.max * 1000) : Infinity }; }

function ascii(b, at, n) { var s = ""; for (var i = at; i < at + n && i < b.length; i++) s += String.fromCharCode(b[i]); return s; }
function u16(b, i) { return (b[i] << 8) | b[i + 1]; }
function u32(b, i) { return ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0; }

/** What a file really is, whatever its name says: { type, w, h, dpi, comps }. */
function info(b) {
  var out = { type: "", w: 0, h: 0, dpi: 0, comps: 3 };
  if (!b || b.length < 12) return out;
  if (b[0] === 0xFF && b[1] === 0xD8) {
    out.type = "jpg";
    var i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xFF) { i++; continue; }
      var m = b[i + 1];
      if (m === 0xFF) { i++; continue; }
      if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      if (m === 0xD9 || m === 0xDA) break;
      var len = u16(b, i + 2);
      if (m === 0xE0 && ascii(b, i + 4, 4) === "JFIF" && !out.dpi) {
        var unit = b[i + 11], x = u16(b, i + 12);
        out.dpi = unit === 1 ? x : unit === 2 ? Math.round(x * 2.54) : 0;
      }
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) { out.h = u16(b, i + 5); out.w = u16(b, i + 7); out.comps = b[i + 9]; }
      i += 2 + len;
    }
    return out;
  }
  if (u32(b, 0) === 0x89504E47) {
    out.type = "png"; out.w = u32(b, 16); out.h = u32(b, 20);
    for (var p = 8; p < b.length - 12;) {
      var n = u32(b, p), t = ascii(b, p + 4, 4);
      if (t === "pHYs") { if (b[p + 16] === 1) out.dpi = Math.round(u32(b, p + 8) * 0.0254); break; }
      if (t === "IDAT") break;
      p += 12 + n;
    }
    return out;
  }
  if (ascii(b, 0, 4) === "%PDF") out.type = "pdf";
  else if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") out.type = "webp";
  else if (ascii(b, 0, 3) === "GIF") out.type = "gif";
  else if (ascii(b, 4, 4) === "ftyp" && /^(hei[cxms]|hev[cx]|mif1|msf1)/.test(ascii(b, 8, 4))) out.type = "heic";
  else if (ascii(b, 4, 4) === "ftyp" && ascii(b, 8, 4) === "avif") out.type = "avif";
  else if (ascii(b, 0, 2) === "BM") out.type = "bmp";
  return out;
}

function join(parts) {
  var n = 0, at = 0; parts.forEach(function (p) { n += p.length; });
  var out = new Uint8Array(n); parts.forEach(function (p) { out.set(p, at); at += p.length; });
  return out;
}

/** Writes the resolution into a JPEG's header. The picture itself is not touched. */
function jpegDpi(b, dpi) {
  if (info(b).type !== "jpg" || !dpi) return b;
  if (b[2] === 0xFF && b[3] === 0xE0 && ascii(b, 6, 4) === "JFIF") {
    var c = b.slice(); c[13] = 1; c[14] = dpi >> 8; c[15] = dpi & 255; c[16] = dpi >> 8; c[17] = dpi & 255;
    return c;
  }
  var app0 = new Uint8Array([0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0]);
  return join([b.subarray(0, 2), app0, b.subarray(2)]);
}

/** Makes a JPEG at least `bytes` long by adding empty comment blocks behind its first header. The picture stays the same. */
function jpegPad(b, bytes) {
  var need = bytes - b.length;
  if (need <= 0 || info(b).type !== "jpg") return b;
  var at = b[2] === 0xFF && b[3] === 0xE0 ? 4 + u16(b, 4) : 2, parts = [b.subarray(0, at)];
  while (need > 0) {
    var body = Math.min(65533, Math.max(1, need - 4)), seg = new Uint8Array(body + 4).fill(0x20);
    seg[0] = 0xFF; seg[1] = 0xFE; seg[2] = (body + 2) >> 8; seg[3] = (body + 2) & 255;
    parts.push(seg); need -= seg.length;
  }
  parts.push(b.subarray(at));
  return join(parts);
}

var CRC = null;
function crc32(b) {
  if (!CRC) { CRC = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  var r = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) r = CRC[(r ^ b[i]) & 255] ^ (r >>> 8);
  return (r ^ 0xFFFFFFFF) >>> 0;
}
function be32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
/** The same for a PNG: its pHYs block says how many dots go into a metre. */
function pngDpi(b, dpi) {
  if (info(b).type !== "png" || !dpi) return b;
  var ppm = Math.round(dpi / 0.0254), core = new Uint8Array([0x70, 0x48, 0x59, 0x73].concat(be32(ppm), be32(ppm), [1]));
  var chunk = join([new Uint8Array(be32(9)), core, new Uint8Array(be32(crc32(core)))]), parts = [b.subarray(0, 8)];
  for (var p = 8, done = false; p < b.length;) {
    var n = u32(b, p) + 12, t = ascii(b, p + 4, 4);
    if (t !== "pHYs") parts.push(b.subarray(p, p + n));
    if (t === "IHDR" && !done) { parts.push(chunk); done = true; }
    p += n;
  }
  return join(parts);
}
function setDpi(b, dpi) { return info(b).type === "png" ? pngDpi(b, dpi) : jpegDpi(b, dpi); }

/** A PDF with one JPEG on each page. opts.page: "a4" (default) or "fit" (page as large as the picture at 200 dpi). */
function pdf(pages, opts) {
  opts = opts || {};
  var enc = function (s) { var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; };
  var out = [], size = 0, at = [0], put = function (x) { var a = typeof x === "string" ? enc(x) : x; out.push(a); size += a.length; };
  var obj = function (n, head, data) { at[n] = size; put(n + " 0 obj\n" + head); if (data) { put("\nstream\n"); put(data); put("\nendstream"); } put("\nendobj\n"); };
  put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  var kids = pages.map(function (_, i) { return (3 + i * 3) + " 0 R"; });
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Count " + pages.length + " /Kids [" + kids.join(" ") + "] >>");
  pages.forEach(function (p, i) {
    var land = p.w > p.h, W, H, m;
    if (opts.page === "fit") { W = p.w * 72 / 200; H = p.h * 72 / 200; m = 0; }
    else { W = land ? 842 : 595; H = land ? 595 : 842; m = opts.margin == null ? 18 : opts.margin; }
    var s = Math.min((W - 2 * m) / p.w, (H - 2 * m) / p.h), w = p.w * s, h = p.h * s, n = 3 + i * 3, f = function (x) { return x.toFixed(2); };
    obj(n, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + f(W) + " " + f(H) + "] /Resources << /XObject << /Im " + (n + 2) + " 0 R >> >> /Contents " + (n + 1) + " 0 R >>");
    var draw = "q " + f(w) + " 0 0 " + f(h) + " " + f((W - w) / 2) + " " + f((H - h) / 2) + " cm /Im Do Q";
    obj(n + 1, "<< /Length " + draw.length + " >>", enc(draw));
    obj(n + 2, "<< /Type /XObject /Subtype /Image /Width " + p.w + " /Height " + p.h + " /ColorSpace /" + (info(p.jpg).comps === 1 ? "DeviceGray" : "DeviceRGB") +
      " /BitsPerComponent 8 /Filter /DCTDecode /Length " + p.jpg.length + " >>", p.jpg);
  });
  var start = size, count = 3 + pages.length * 3;
  put("xref\n0 " + count + "\n0000000000 65535 f \n");
  for (var k = 1; k < count; k++) put(("000000000" + at[k]).slice(-10) + " 00000 n \n");
  put("trailer\n<< /Size " + count + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n");
  return join(out);
}

/** Does this file meet the rule? One line per point the form checks: { k: type|kb|px, ok, low } (low: too small, not too big). */
function check(inf, bytes, rule) {
  var L = limits(rule), out = [], want = rule.pdf ? "pdf" : "jpg";
  out.push({ k: "type", ok: inf.type === want });
  if (rule.max || rule.min) {
    // the file as it is: accepted when either way of counting a KB accepts it
    var hi = rule.max ? rule.max * KB : Infinity, lo = (rule.min || 0) * 1000;
    out.push({ k: "kb", ok: bytes >= lo && bytes <= hi, low: bytes < lo });
  }
  if (!rule.pdf && inf.w && (rule.lo || rule.hi)) {
    var small = rule.lo && (inf.w < rule.lo[0] || inf.h < rule.lo[1]), big = rule.hi && (inf.w > rule.hi[0] || inf.h > rule.hi[1]);
    out.push({ k: "px", ok: !small && !big, low: !!small });
  }
  return out;
}

/** The pixel size we make for a rule: what the form names, else its size in cm at the dpi it names (300 if it names none). */
function target(rule) {
  if (rule.w && rule.h) return [rule.w, rule.h];
  if (rule.cm) { var d = rule.dpi || 300; return [Math.round(rule.cm[0] / 2.54 * d), Math.round(rule.cm[1] / 2.54 * d)]; }
  return null;
}

/** The box around the ink of a cleaned signature: specks and lines along the edge are left out. g: grey values, w × h. */
function inkBox(g, w, h, dark) {
  var lab = new Int32Array(w * h), stack = [], boxes = [], n = 0, i, d = dark || 150;
  for (i = 0; i < w * h; i++) {
    if (lab[i] || g[i] > d) continue;
    n++; lab[i] = n; stack.push(i);
    var b = { x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    while (stack.length) {
      var p = stack.pop(), x = p % w, y = (p / w) | 0;
      b.n++; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {   // a pen that skips still makes one stroke
        var X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        var q = Y * w + X; if (!lab[q] && g[q] <= d) { lab[q] = n; stack.push(q); }
      }
    }
    boxes.push(b);
  }
  if (!boxes.length) return null;
  var edge = function (b) { return (b.x0 <= 1 || b.y0 <= 1 || b.x1 >= w - 2 || b.y1 >= h - 2); };
  var inner = boxes.filter(function (b) { return !edge(b); }), use = inner.length ? inner : boxes;
  var most = Math.max.apply(null, use.map(function (b) { return b.n; }));
  use = use.filter(function (b) { return b.n >= Math.max(6, most * 0.02); });
  var r = use.reduce(function (a, b) { return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }; }, { x0: w, y0: h, x1: 0, y1: 0 });
  return { x: r.x0, y: r.y0, w: r.x1 - r.x0 + 1, h: r.y1 - r.y0 + 1 };
}

/** White paper, dark ink: divides every pixel by the light around it, so shadows and yellow paper go. px: RGBA bytes. */
function cleanPaper(px, w, h, lo, hi) {
  var S = Math.max(8, Math.round(Math.max(w, h) / 24)), cw = Math.ceil(w / S), ch = Math.ceil(h / S), bg = [], c, x, y, i;
  for (c = 0; c < 3; c++) {
    var g = new Float32Array(cw * ch);
    for (y = 0; y < ch; y++) for (x = 0; x < cw; x++) {           // the bright end of each cell is the paper
      var vals = [];
      for (var yy = y * S; yy < Math.min(h, (y + 1) * S); yy += Math.max(1, S >> 3)) for (var xx = x * S; xx < Math.min(w, (x + 1) * S); xx += Math.max(1, S >> 3)) vals.push(px[(yy * w + xx) * 4 + c]);
      vals.sort(function (a, b) { return a - b; }); g[y * cw + x] = vals[Math.floor(vals.length * 0.85)] || 255;
    }
    for (var pass = 0; pass < 2; pass++) {                        // smooth, and never darker than the cells around it
      var g2 = new Float32Array(g.length);
      for (y = 0; y < ch; y++) for (x = 0; x < cw; x++) {
        var s = 0, n = 0, mx = 0;
        for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) { var X = x + b, Y = y + a; if (X < 0 || Y < 0 || X >= cw || Y >= ch) continue; var v = g[Y * cw + X]; s += v; n++; if (v > mx) mx = v; }
        g2[y * cw + x] = pass ? s / n : (mx + s / n) / 2;
      }
      g = g2;
    }
    bg[c] = g;
  }
  var span = hi - lo;
  for (y = 0; y < h; y++) {
    var fy = Math.min(ch - 1, Math.max(0, (y + 0.5) / S - 0.5)), y0 = fy | 0, y1 = Math.min(ch - 1, y0 + 1), ty = fy - y0;
    for (x = 0; x < w; x++) {
      var fx = Math.min(cw - 1, Math.max(0, (x + 0.5) / S - 0.5)), x0 = fx | 0, x1 = Math.min(cw - 1, x0 + 1), tx = fx - x0;
      i = (y * w + x) * 4;
      for (c = 0; c < 3; c++) {
        var G = bg[c], paper = (G[y0 * cw + x0] * (1 - tx) + G[y0 * cw + x1] * tx) * (1 - ty) + (G[y1 * cw + x0] * (1 - tx) + G[y1 * cw + x1] * tx) * ty;
        var t = (px[i + c] / Math.max(40, paper) - lo) / span; t = t < 0 ? 0 : t > 1 ? 1 : t;
        px[i + c] = Math.round(255 * t * t * (3 - 2 * t));
      }
      px[i + 3] = 255;
    }
  }
  return px;
}

/* ================================ Part 2: the page ================================ */
var T = {
  en: {
    big: "too big", small: "too small", need: "needs", yours: "Your file", notJpg: "not a JPG", notPdf: "not a PDF", 
    turn: "Turn", drag: "Drag the picture to move it. Pinch or use the slider to zoom.", dl: "Download", share: "Save or share",
    clean: "Make the paper white", strip: "Print name and date at the bottom", nm: "Name", dt: "Date of the photo", ink: "Ink", inkA: "As it is", inkB: "Black", fmt: "Save as", fmtA: "JPG, white background", fmtB: "PNG, transparent background",
    all: "This file already meets the limits. You can upload it as it is, or crop it again here.", bad: "This file cannot be opened as a picture.",
    heic: "This is an iPhone HEIC photo and this browser cannot open it. Open this page in Safari, or take a screenshot of the photo and choose that.",
    pdf: "This is already a PDF. This tool makes a PDF from photos: take a photo of each page and choose them here.", app: "If nothing is saved, open this page in Chrome or Safari: some apps block downloads.",
    lost: "The picture has very little detail for its size; it is saved at the best quality the limit allows.", grow: "Your photo is smaller than the size asked for, so it may look soft. Use a larger photo if you have one.",
    pad: "The picture was below the minimum KB even at full quality, so empty data was added. The picture itself is unchanged.", page: "Page", up: "Move up", del: "Remove", add: "Add another page", scan: "Scan look (white paper, dark text)", 
    pk: { photo: "Choose your photo", sign: "Choose a photo of your signature", thumb: "Choose a photo of the impression", decl: "Choose a photo of the declaration", doc: "Choose a photo of the document", any: "Choose a picture" },
    pkPdf: "Choose photos of the certificate", other: "Choose another picture", oval: "Move and zoom until the head fills the oval. Drag the picture, or use the sliders.",
    wait: "Working…", px: "px", first: "Choose the photo and the signature to see the joined picture.", same: "The picture is not changed, only the number in the file.", noDpi: "not stated"
  },
  hi: {
    big: "बड़ी है", small: "छोटी है", need: "चाहिए", yours: "आपकी फाइल", notJpg: "JPG नहीं है", notPdf: "PDF नहीं है", 
    turn: "घुमाएँ", drag: "फोटो को उँगली से खिसकाएँ। दो उँगलियों या स्लाइडर से ज़ूम करें।", dl: "डाउनलोड करें", share: "सेव या शेयर करें",
    clean: "कागज़ को सफ़ेद करें", strip: "नीचे नाम और तारीख लिखें", nm: "नाम", dt: "फोटो की तारीख", ink: "स्याही", inkA: "जैसी है", inkB: "काली", fmt: "किस रूप में सेव करें", fmtA: "JPG, सफ़ेद बैकग्राउंड", fmtB: "PNG, पारदर्शी बैकग्राउंड",
    all: "यह फाइल पहले से सीमा के अंदर है। इसे ऐसे ही अपलोड कर सकते हैं, या यहाँ फिर से क्रॉप करें।", bad: "यह फाइल फोटो के रूप में नहीं खुल रही है।",
    heic: "यह iPhone की HEIC फोटो है और यह ब्राउज़र इसे नहीं खोल सकता। यह पेज Safari में खोलें, या फोटो का स्क्रीनशॉट लेकर उसे चुनें।",
    pdf: "यह पहले से PDF है। यह टूल फोटो से PDF बनाता है: हर पेज की फोटो लें और यहाँ चुनें।", app: "अगर फाइल सेव नहीं हो रही है, तो यह पेज Chrome या Safari में खोलें: कुछ ऐप डाउनलोड रोक देते हैं।",
    lost: "इस साइज़ के लिए फोटो में डिटेल कम है; इसे सीमा के अंदर सबसे अच्छी क्वालिटी में सेव किया गया है।", grow: "आपकी फोटो माँगे गए साइज़ से छोटी है, इसलिए धुंधली दिख सकती है। बड़ी फोटो हो तो वही चुनें।",
    pad: "पूरी क्वालिटी पर भी फाइल न्यूनतम KB से छोटी थी, इसलिए उसमें खाली डेटा जोड़ा गया। फोटो वही है।", page: "पेज", up: "ऊपर करें", del: "हटाएँ", add: "एक और पेज जोड़ें", scan: "स्कैन जैसा बनाएँ (सफ़ेद कागज़, गहरे अक्षर)", 
    pk: { photo: "अपनी फोटो चुनें", sign: "हस्ताक्षर की फोटो चुनें", thumb: "निशान की फोटो चुनें", decl: "डिक्लेरेशन की फोटो चुनें", doc: "दस्तावेज़ की फोटो चुनें", any: "फोटो चुनें" },
    pkPdf: "प्रमाणपत्र की फोटो चुनें", other: "दूसरी फोटो चुनें", oval: "फोटो को खिसकाएँ और ज़ूम करें, जब तक सिर गोले में भर न जाए।",
    wait: "बन रही है…", px: "px", first: "जुड़ी हुई फोटो देखने के लिए फोटो और हस्ताक्षर दोनों चुनें।", same: "फोटो नहीं बदलती, सिर्फ़ फाइल में लिखा नंबर बदलता है।", noDpi: "नहीं लिखा"
  }
};

function make(w, h) { var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function kbText(n) { return n >= KB * KB ? (n / KB / KB).toFixed(1) + " MB" : (n / KB).toFixed(n < 100 * KB ? 1 : 0) + " KB"; }
function later(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
function toJpg(c, q) { return new Promise(function (res, rej) { c.toBlob(function (b) { if (!b) return rej(new Error("jpeg")); b.arrayBuffer().then(function (a) { res(new Uint8Array(a)); }); }, "image/jpeg", q); }); }

/** Opens a chosen file: the picture (upright, at most 2600 px) and what the file itself is. */
function open(file) {
  return file.arrayBuffer().then(function (a) {
    var bytes = new Uint8Array(a), inf = info(bytes), src = { file: file, bytes: bytes, info: inf };
    if (inf.type === "pdf") throw Object.assign(new Error("pdf"), { src: src });
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var W = im.naturalWidth, H = im.naturalHeight, s = Math.min(1, 2600 / Math.max(W, H));
        if (!W) return rej(Object.assign(new Error("bad"), { src: src }));
        var c = make(W * s, H * s), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);   // a transparent PNG gets white paper
        x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        src.pic = c; src.w = W; src.h = H; src.zoomed = s; res(src);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(Object.assign(new Error(inf.type === "heic" ? "heic" : "bad"), { src: src })); };
      im.src = url;
    });
  });
}

/** Shrinks in halves, so thin pen strokes and hair stay smooth in every browser. */
function shrink(c, W, H) {
  while (c.width > W * 2 && c.height > H * 2) { var n = make(c.width / 2, c.height / 2), x = n.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, n.width, n.height); c = n; }
  if (c.width === W && c.height === H) return c;
  var o = make(W, H), y = o.getContext("2d"); y.imageSmoothingQuality = "high"; y.drawImage(c, 0, 0, W, H);
  return o;
}

/** JPEG bytes of a canvas inside the rule's KB range: the best quality that fits, filled up when even that is too small. */
function encode(c, rule, floorQ) {
  var L = limits(rule), best = null, lo = floorQ || 0.3, hi = 0.96, dpi = rule.dpi || 0;
  function fin(b, q, pad) { if (dpi) b = jpegDpi(b, dpi); if (pad) b = jpegPad(b, L.lo); return { bytes: b, q: q, pad: !!pad, w: c.width, h: c.height }; }
  return toJpg(c, hi).then(function (b) {
    if (b.length <= L.hi - 20) return fin(b, hi, b.length < L.lo);
    var n = 0;
    return (function step() {
      if (n++ > 7) {
        if (best) return fin(best.b, best.q, best.b.length < L.lo);
        return toJpg(c, 0.12).then(function (z) { return z.length <= L.hi - 20 ? fin(z, 0.12, z.length < L.lo) : null; });
      }
      var q = (lo + hi) / 2;
      return toJpg(c, q).then(function (z) { if (z.length > L.hi - 20) hi = q; else { best = { b: z, q: q }; lo = q; } return step(); });
    })();
  });
}

/* ---- the crop window ---- */
function Stage(box, ctl, S, change) {
  var cv = box.querySelector("canvas"), me = { src: null, z: 1, x: 0, y: 0, rot: 0, tilt: 0, ratio: 1 }, pts = {}, last = null, zoom = ctl.querySelector(".kz"), tilt = ctl.querySelector(".kt");
  function base() { var s = me.src, r = me.rot % 2, w = r ? s.height : s.width, h = r ? s.width : s.height; return { w: w, h: h, cover: Math.max(1 / w, 1 / (me.ratio * h)) }; }   // frame = 1 wide, 1/ratio high
  me.least = function () { var b = base(); return Math.min(1 / b.w, 1 / (me.ratio * b.h)) / b.cover; };
  function hold() {                                      // the picture never leaves the frame
    var b = base(), s = b.cover * me.z, w = b.w * s, h = b.h * s, H = 1 / me.ratio, more = me.loose ? 0.4 : 0, X = Math.abs(w - 1) / 2 + more, Y = Math.abs(h - H) / 2 + more * H;
    me.x = Math.max(-X, Math.min(X, me.x)); me.y = Math.max(-Y, Math.min(Y, me.y));
  }
  /** Draws the frame at any size: the same picture on the screen and in the file. */
  me.draw = function (W, H, quick) {
    var b = base(), s = b.cover * me.z * W, k = 1; while (!quick && s * k < 0.5 && k < 8 && W * k * 2 <= 4096) k *= 2;
    var c = make(W * k, H * k), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high";
    x.translate(c.width / 2 + me.x * W * k, c.height / 2 + me.y * W * k); x.rotate(me.rot * Math.PI / 2 + me.tilt * Math.PI / 180); x.scale(s * k, s * k);
    x.drawImage(me.src, -me.src.width / 2, -me.src.height / 2);
    return shrink(c, W, H);
  };
  me.across = function () { return 1 / (base().cover * me.z); };   // pixels of the picture across the frame
  me.paint = function (quick) {
    if (!me.src) return;
    var w = Math.min(box.clientWidth || 320, 460), h = w / me.ratio, tall = Math.min(420, (window.innerHeight || 700) * 0.55); if (h > tall) { h = tall; w = h * me.ratio; }
    var d = Math.min(2, window.devicePixelRatio || 1), c = me.draw(Math.round(w * d), Math.round(h * d), quick);
    cv.width = c.width; cv.height = c.height; cv.style.width = Math.round(w) + "px"; cv.style.height = Math.round(h) + "px"; cv.getContext("2d").drawImage(c, 0, 0);
    zoom.min = Math.min(1, me.least()).toFixed(3); zoom.value = me.z; tilt.value = me.tilt;
  };
  var sharp = later(function () { me.paint(); }, 90), go = function () { hold(); me.paint(true); sharp(); change(); };
  me.set = function (src, ratio, loose) { me.src = src; me.ratio = ratio; me.loose = !!loose; me.z = 1; me.x = me.y = 0; me.rot = 0; me.tilt = 0; go(); };
  me.shape = function (ratio) { me.ratio = ratio; hold(); me.paint(); };
  /** Puts a box of the picture (for example the ink of a signature) into the middle of the frame. */
  me.frame = function (r, pad) {
    var s = me.src, b = base(), H = 1 / me.ratio, k = Math.min((1 - 2 * pad) / r.w, (H - 2 * pad * H) / r.h);
    me.rot = 0; me.tilt = 0; me.z = k / b.cover; me.x = -(r.x + r.w / 2 - s.width / 2) * k; me.y = -(r.y + r.h / 2 - s.height / 2) * k; me.paint(); change();
  };
  function dist() { var a = Object.keys(pts).map(function (k) { return pts[k]; }); return a.length < 2 ? 0 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
  cv.addEventListener("pointerdown", function (e) { cv.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY }; last = dist(); e.preventDefault(); });
  cv.addEventListener("pointermove", function (e) {
    var p = pts[e.pointerId]; if (!p) return;
    var n = Object.keys(pts).length, w = cv.clientWidth || 1;
    me.x += (e.clientX - p.x) / w / n; me.y += (e.clientY - p.y) / w / n; p.x = e.clientX; p.y = e.clientY;
    if (n > 1) { var d = dist(); if (last) me.z = Math.max(me.least(), Math.min(8, me.z * d / last)); last = d; }
    go();
  });
  ["pointerup", "pointercancel"].forEach(function (t) { cv.addEventListener(t, function (e) { delete pts[e.pointerId]; last = dist(); }); });
  cv.addEventListener("wheel", function (e) { e.preventDefault(); me.z = Math.max(me.least(), Math.min(8, me.z * (e.deltaY < 0 ? 1.06 : 0.94))); go(); }, { passive: false });
  cv.addEventListener("keydown", function (e) { var d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key]; if (d) { me.x += d[0]; me.y += d[1]; go(); e.preventDefault(); } });
  zoom.addEventListener("input", function () { me.z = +zoom.value; go(); });
  tilt.addEventListener("input", function () { me.tilt = +tilt.value; go(); });
  ctl.querySelector(".kr").addEventListener("click", function () { me.rot = (me.rot + 1) % 4; me.x = me.y = 0; me.z = 1; go(); });
  ctl.querySelector(".kf").addEventListener("click", function () { me.z = me.least(); me.x = me.y = 0; go(); });
  window.addEventListener("resize", later(function () { me.paint(); }, 150));
  return me;
}

/** A second copy of the picture with white paper and dark ink, made once and kept with it. */
function cleaned(src, black, soft) {
  var key = "c" + (black ? 1 : 0) + (soft ? 1 : 0); if (src[key]) return src[key];
  var s = Math.min(1, (soft ? 1800 : 1500) / Math.max(src.pic.width, src.pic.height)), c = shrink(src.pic, Math.round(src.pic.width * s), Math.round(src.pic.height * s));
  if (c === src.pic) { c = make(src.pic.width, src.pic.height); c.getContext("2d").drawImage(src.pic, 0, 0); }
  var x = c.getContext("2d"), d = x.getImageData(0, 0, c.width, c.height); cleanPaper(d.data, c.width, c.height, soft ? 0.3 : 0.42, soft ? 0.93 : 0.87);
  if (black) for (var i = 0; i < d.data.length; i += 4) { var g = Math.min(d.data[i], d.data[i + 1], d.data[i + 2]); d.data[i] = d.data[i + 1] = d.data[i + 2] = g; }
  x.putImageData(d, 0, 0); src[key] = c; return c;
}
function findInk(c) {
  var s = Math.min(1, 500 / Math.max(c.width, c.height)), m = shrink(c, Math.max(1, Math.round(c.width * s)), Math.max(1, Math.round(c.height * s))), d = m.getContext("2d").getImageData(0, 0, m.width, m.height).data, g = new Uint8Array(m.width * m.height);
  for (var i = 0; i < g.length; i++) g[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  var b = inkBox(g, m.width, m.height, 160); if (!b || b.w * b.h < m.width * m.height * 0.0004) return null;
  var k = c.width / m.width; return { x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k };
}

/** White paper becomes see-through: the darker the ink, the more it covers. */
function glass(c) {
  var x = c.getContext("2d"), d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (var i = 0; i < p.length; i += 4) { var a = 255 - Math.min(p[i], p[i + 1], p[i + 2]); if (a < 12) { p[i + 3] = 0; continue; } for (var k = 0; k < 3; k++) p[i + k] = Math.max(0, Math.round(255 - (255 - p[i + k]) * 255 / a)); p[i + 3] = a; }
  x.putImageData(d, 0, 0); return c;
}
function dmy(v) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v || ""); return m ? m[3] + "-" + m[2] + "-" + m[1] : ""; }
/** The white band with name and date that some forms want at the bottom of the photo. */
function band(c, name, date) {
  var lines = [String(name || "").trim(), date].filter(Boolean); if (!lines.length) return c;
  var x = c.getContext("2d"), W = c.width, lh = Math.max(11, Math.round(c.height * 0.075)), H = Math.round(lh * lines.length * 1.18 + lh * 0.3);
  x.fillStyle = "#fff"; x.fillRect(0, c.height - H, W, H); x.fillStyle = "#000"; x.textAlign = "center"; x.textBaseline = "middle";
  lines.forEach(function (s, i) {
    var f = lh; do { x.font = "600 " + f + "px Arial, 'Noto Sans Devanagari', sans-serif"; f--; } while (x.measureText(s).width > W * 0.94 && f > 6);
    x.fillText(s, W / 2, c.height - H + lh * 0.15 + lh * 1.18 * (i + 0.5));
  });
  return c;
}

function boot() { Array.prototype.forEach.call(document.querySelectorAll(".kit[data-kit]"), function (r) { if (!r.ready) { r.ready = true; try { start(r, JSON.parse(r.getAttribute("data-kit"))); } catch (e) { if (window.console) console.error(e); } } }); }

/** One line per point, for the visitor's own file and for the new one. */
function marks(inf, bytes, rule, S, noPx) {                       // noPx: the caller adds the pixels itself
  var c = check(inf, bytes, rule).filter(function (m) { return !noPx || !m.ok || m.k === "type" || m.k === "kb"; }), li = function (ok, s) { return '<li class="' + (ok ? "y" : "n") + '">' + s + "</li>"; };
  return c.map(function (m) {
    if (m.k === "type") return li(m.ok, m.ok ? (rule.pdf ? "PDF" : "JPG") : (inf.type ? inf.type.toUpperCase() + ": " : "") + (rule.pdf ? S.notPdf : S.notJpg));
    if (m.k === "kb") return li(m.ok, kbText(bytes) + (m.ok ? "" : ": " + (m.low ? S.small : S.big) + ", " + S.need + " " + range(rule)));
    return li(m.ok, inf.w + "×" + inf.h + " " + S.px + (m.ok ? "" : ": " + (m.low ? S.small : S.big)));
  }).join("");
}
function range(r) { return r.min && r.max ? r.min + "–" + r.max + " KB" : r.max ? "≤ " + r.max + " KB" : r.min ? "≥ " + r.min + " KB" : ""; }

function start(root, cfg) {
  var S = T[cfg.lang] || T.en, $ = function (q) { return root.querySelector(q); }, inApp = /\bwv\b|FBAN|FBAV|Instagram|Telegram|Line\//.test(navigator.userAgent);
  if (cfg.mode === "pdf") return pdfTool(root, cfg, S);
  if (cfg.mode === "dpi") return dpiTool(root, cfg, S);
  if (cfg.mode === "grow") return growTool(root, cfg, S);
  if (cfg.mode === "join") return joinTool(root, cfg, S);
  var items = cfg.items, cur = 0, state = {}, pdfs = {}, busy = 0;
  var drop = $(".drop"), file = $(".drop input"), work = $(".kit-work"), out = $(".kit-out"), img = $(".kit-out img"), meta = $(".kit-meta"), dl = $(".kit-dl"), yours = $(".kit-yours"), opt = $(".kit-opt"), say = $(".kit-say");
  var stage = Stage($(".kit-stage"), $(".kit-ctl"), S, later(render, 140));
  function rule() { return items[cur]; }
  function st(i) { if (i == null) i = cur; return state[i] || (state[i] = { clean: true, black: false, strip: !!items[i].strip, name: "", date: "" }); }
  var bold = root.querySelector(".drop b"), hint = $(".kit-hint");

  function pick(i) {
    cur = i; var r = rule();
    Array.prototype.forEach.call(root.querySelectorAll(".kit-tabs button"), function (b, k) { b.classList.toggle("on", k === i); b.setAttribute("aria-selected", k === i); });
    Array.prototype.forEach.call(root.querySelectorAll(".kit-rule"), function (p, k) { p.hidden = k !== i; });
    var isPdf = !!r.pdf; $(".kit-pdf") && ($(".kit-pdf").hidden = !isPdf); drop.parentNode.hidden = isPdf; say.textContent = "";
    if (isPdf) { if (!pdfs[i]) pdfs[i] = pdfBox($(".kit-pdf"), r, S, inApp); pdfs[i].show(); return; }
    face();
    options(); if (st().src) show(); else { work.hidden = true; drop.classList.remove("small"); }
  }

  /** The oval that shows how large the head should be: the share of the photo the form asks for, else 70%. */
  function face() { var r = rule(), win = $(".kit-stage"); win.classList.toggle("face", r.k === "photo"); win.style.setProperty("--face", (r.face || 70) + "%"); if (hint) hint.textContent = r.k === "photo" ? S.oval : S.drag; if (bold) bold.textContent = st().src ? S.other : r.pick || S.pk[r.k] || S.pk.any; }
  function told() {
    var s = st(), r = rule(), fine = check(s.src.info, s.src.bytes.length, r).every(function (m) { return m.ok; });
    yours.innerHTML = "<b>" + S.yours + "</b><ul>" + marks(s.src.info, s.src.bytes.length, r, S) + "</ul>" + (fine ? '<p class="ok">' + S.all + "</p>" : "");
  }
  function options() {
    var r = rule(), s = st(), paper = r.k !== "photo" && r.k !== "any", h = "";
    if (paper) h += '<label class="chk"><input type="checkbox" class="o-clean"' + (s.clean ? " checked" : "") + "> " + S.clean + "</label>";
    if (r.k === "sign") h += "<label>" + S.ink + '<select class="o-ink"><option value="0">' + S.inkA + '</option><option value="1"' + (s.black ? " selected" : "") + ">" + S.inkB + "</option></select></label>";
    if (r.alpha) h += "<label>" + S.fmt + '<select class="o-fmt"><option value="0">' + S.fmtA + '</option><option value="1"' + (s.png ? " selected" : "") + ">" + S.fmtB + "</option></select></label>";
    if (r.k === "photo" && (r.strip || r.canStrip)) h += '<label class="chk"><input type="checkbox" class="o-strip"' + (s.strip ? " checked" : "") + "> " + S.strip + '</label><label class="o-s">' + S.nm + '<input type="text" class="o-name" maxlength="40" autocomplete="name" value="' + esc(s.name) + '"></label><label class="o-s">' + S.dt + '<input type="date" class="o-date" value="' + esc(s.date) + '"></label>';
    opt.innerHTML = h; opt.hidden = !h;
    var on = function (q, ev, fn) { var e = opt.querySelector(q); if (e) e.addEventListener(ev, function () { fn(e); }); };
    var see = function () { Array.prototype.forEach.call(opt.querySelectorAll(".o-s"), function (l) { l.style.display = s.strip ? "" : "none"; }); }; see();
    on(".o-clean", "change", function (e) { s.clean = e.checked; swap(); }); on(".o-ink", "change", function (e) { s.black = e.value === "1"; swap(); });
    on(".o-fmt", "change", function (e) { s.png = e.value === "1"; render(); });
    on(".o-strip", "change", function (e) { s.strip = e.checked; see(); render(); }); var r2 = later(render, 200);
    on(".o-name", "input", function (e) { s.name = e.value; r2(); }); on(".o-date", "input", function (e) { s.date = e.value; r2(); });
  }
  function view() { var r = rule(), s = st(); return (r.k === "photo" || r.k === "any" || !s.clean) ? s.src.pic : cleaned(s.src, s.black, r.k === "thumb" || r.k === "doc"); }
  function ratioOf() { var r = rule(), t = target(r), p = st().src.pic; return t ? t[0] / t[1] : p.width / p.height; }
  function find(v) { var b = rule().k === "photo" || rule().k === "any" ? null : findInk(st().clean ? v : cleaned(st().src, true, false)); if (b && !st().clean) { var k = v.width / cleaned(st().src, true, false).width; b = { x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k }; } return b; }
  function swap() { if (!st().src) return; var v = view(), b = find(v); stage.set(v, ratioOf(), rule().k !== "photo" && rule().k !== "any"); if (b) stage.frame(b, 0.06); }
  function show() {
    work.hidden = false; drop.classList.add("small"); if (bold) bold.textContent = S.other; told(); swap();
  }

  function load(f) {
    if (!f) return; say.textContent = S.wait; var at = cur;
    open(f).then(function (src) { say.textContent = ""; st(at).src = src; if (at === cur) show(); },
      function (e) { say.textContent = S[e.message] || S.bad; work.hidden = true; });
  }

  function render() {
    var s = st(), r = rule(), my = ++busy; if (!s.src || r.pdf) return;
    var t = target(r), src = stage.src, W, H;
    if (t) { W = t[0]; H = t[1]; } else {                    // only a KB limit: keep the shape, as many pixels as the KB can carry
      var cap = Math.min(2600, Math.max(400, Math.round(Math.sqrt((r.max || 400) * 1000) * 4.6))), k = Math.min(1, cap / Math.max(s.src.w, s.src.h)), turned = stage.rot % 2;
      W = Math.round((turned ? s.src.h : s.src.w) * k); H = Math.round((turned ? s.src.w : s.src.h) * k);
      if (Math.abs(stage.ratio - W / H) > 0.01) stage.shape(W / H);
    }
    var tries = 0;
    if (s.png) return glass(stage.draw(W * 2, H * 2)).toBlob(function (blob) {
      if (my !== busy) return; if (s.url) URL.revokeObjectURL(s.url); s.url = URL.createObjectURL(blob); img.src = s.url; dl.href = s.url; dl.download = (r.file || "signature") + ".png"; dl.textContent = S.dl + " " + dl.download; out.hidden = false;
      meta.innerHTML = '<ul class="kit-marks"><li class="y">PNG</li><li class="y">' + W * 2 + "×" + H * 2 + ' px</li><li class="y">' + kbText(blob.size) + "</li></ul>"; shareBtn(root, blob, dl.download, S);
    }, "image/png");
    (function attempt(w, h) {
      var c = stage.draw(w, h); if (r.k === "photo" && s.strip) band(c, s.name, dmy(s.date));
      return encode(c, r, t && !r.lo ? 0.2 : 0.45).then(function (o) {
        if (my !== busy) return;
        var room = !t || (r.lo && w * 0.85 >= r.lo[0] && h * 0.85 >= r.lo[1]);
        if ((!o || o.q < 0.5) && room && tries++ < 9 && Math.min(w, h) > 60) return attempt(Math.round(w * 0.86), Math.round(h * 0.86));   // fewer pixels look better than a blocky picture
        if (!o) { say.textContent = S.big; return; }
        var blob = new Blob([o.bytes], { type: "image/jpeg" }); if (s.url) URL.revokeObjectURL(s.url); s.url = URL.createObjectURL(blob);
        img.src = s.url; img.width = o.w; img.height = o.h; dl.href = s.url; dl.download = (r.file || "photo") + ".jpg"; dl.textContent = S.dl + " " + dl.download; out.hidden = false;
        var inf = info(o.bytes), soft = t && stage.across() / s.src.zoomed < 0.6 * w * (stage.src === s.src.pic ? 1 : stage.src.width / s.src.pic.width), n = [];
        if (o.pad) n.push(S.pad); if (o.q < 0.4) n.push(S.lost); if (soft) n.push(S.grow); if (inApp) n.push(S.app);
        meta.innerHTML = '<ul class="kit-marks">' + marks(inf, o.bytes.length, r, S, true) + "<li class=\"y\">" + o.w + "×" + o.h + " " + S.px + (r.dpi ? ", " + r.dpi + " DPI" : "") + "</li></ul>" + n.map(function (x) { return "<p>" + x + "</p>"; }).join("");
        if (rule().sheet) sheetTool(root, c, S);
        shareBtn(root, blob, dl.download, S);
      });
    })(W, H);
  }

  file.addEventListener("change", function () { load(file.files[0]); file.value = ""; });
  ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("on"); }); });
  ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("on"); }); });
  drop.addEventListener("drop", function (e) { load(e.dataTransfer.files[0]); });
  Array.prototype.forEach.call(root.querySelectorAll(".kit-tabs button"), function (b, i) { b.addEventListener("click", function () { pick(i); }); });

  /* the general resizer: the same tool with a list of ready-made limits and free fields */
  var form = $(".kit-free");
  if (form) {
    var F = function (n) { return form.querySelector("[name=" + n + "]"); }, U = { px: 0, cm: 1, mm: 0.1, inch: 2.54 };
    var fill = function (r) { F("w").value = r.cm ? r.cm[0] : r.w || ""; F("h").value = r.cm ? r.cm[1] : r.h || ""; F("u").value = r.cm ? "cm" : "px"; F("dpi").value = r.dpi || ""; F("min").value = r.min || ""; F("max").value = r.max || ""; };
    var read = function () {
      var u = U[F("u").value], w = +F("w").value, h = +F("h").value, d = +F("dpi").value || (u ? 300 : 0), old = items[0], r = { k: F("k").value, t: "", min: +F("min").value || 0, max: +F("max").value || 0, dpi: d || undefined, file: old.file, canStrip: 1, sheet: cfg.sheet, alpha: cfg.alpha }, pre = F("p") && F("p").value !== "" ? cfg.presets[+F("p").value] : null;
      if (pre) ["lo", "hi", "face", "strip", "pick"].forEach(function (n) { if (pre[n]) r[n] = pre[n]; });
      else if (old.k === r.k) ["face", "strip", "pick"].forEach(function (n) { if (old[n]) r[n] = old[n]; });      // the page's own rule: a name strip stays a name strip
      if (w && h) { r.w = u ? Math.round(w * u / 2.54 * d) : Math.round(w); r.h = u ? Math.round(h * u / 2.54 * d) : Math.round(h); r.w = Math.min(5000, r.w); r.h = Math.min(5000, r.h); }
      if (r.max && r.min >= r.max) r.min = 0;
      return r;
    };
    var apply = function (reset) {
      var k = items[0].k, name = items[0].file, fp = reset && F("p") && F("p").value !== "" ? cfg.presets[+F("p").value] : null; items[0] = read();
      items[0].file = fp && fp.file || (items[0].k === k && !fp ? name : { sign: "signature", thumb: "thumb", decl: "declaration" }[items[0].k] || "photo");
      if (fp) st().strip = !!items[0].strip;
      var anew = reset || k !== items[0].k; if (anew) { face(); options(); }
      if (st().src) { if (anew) show(); else { stage.shape(ratioOf()); told(); render(); } }                     // a changed number keeps the crop the visitor chose
    };
    if (F("p")) F("p").addEventListener("change", function () { var v = F("p").value, r = v === "" ? null : cfg.presets[+v], a = $(".kit-src"); if (a) a.innerHTML = ""; if (r) { F("k").value = r.k; fill(r); apply(true); if (a) a.innerHTML = r.u ? '<a href="' + r.u + '">' + esc(r.n) + "</a>" : ""; } });
    ["w", "h", "u", "dpi", "min", "max", "k"].forEach(function (n) { F(n).addEventListener("change", function () { if (F("p")) { F("p").value = ""; if ($(".kit-src")) $(".kit-src").innerHTML = ""; } apply(n === "k"); }); });
    var now = function () { var r = items[0], n = $(".kit-now"); if (n) n.textContent = [r.w && r.h ? r.w + "×" + r.h + " " + S.px : "", range(r)].filter(Boolean).join(", "); };
    form.addEventListener("change", now); items[0] = read(); now();
  }
  pick(0);
}

/** "Save or share": the way out on phones whose browser does not save a file made by the page. */
function shareBtn(root, blob, name, S) {
  var b = root.querySelector(".kit-share"); if (!b || !navigator.canShare) return;
  var f = new File([blob], name, { type: blob.type }); if (!navigator.canShare({ files: [f] })) return;
  b.hidden = false; b.textContent = S.share; b.onclick = function () { navigator.share({ files: [f] }).catch(function () {}); };
}

/* ---- sheet of passport photos for printing ---- */
function sheetTool(root, photo, S) {
  var box = root.querySelector(".kit-sheet"); if (!box) return; box.hidden = false; box.photo = photo; if (box.ready) return; box.ready = true;
  var sizes = { "4x6": [1800, 1200, "4x6"], a4: [2480, 3508, "a4"] };                                    // 300 dots per inch
  Array.prototype.forEach.call(box.querySelectorAll("button"), function (b) {
    b.addEventListener("click", function () {
      var z = sizes[b.getAttribute("data-s")], c = make(z[0], z[1]), x = c.getContext("2d"), cm = box.getAttribute("data-cm").split("x"), w = Math.round(cm[0] / 2.54 * 300), h = Math.round(cm[1] / 2.54 * 300), g = 24;
      var nx = Math.floor((z[0] - g) / (w + g)), ny = Math.floor((z[1] - g) / (h + g)), ox = (z[0] - nx * w - (nx - 1) * g) / 2, oy = (z[1] - ny * h - (ny - 1) * g) / 2;
      x.fillStyle = "#fff"; x.fillRect(0, 0, z[0], z[1]); x.imageSmoothingQuality = "high"; x.strokeStyle = "#bbb"; x.lineWidth = 1;
      for (var i = 0; i < nx; i++) for (var j = 0; j < ny; j++) { var X = Math.round(ox + i * (w + g)), Y = Math.round(oy + j * (h + g)); x.drawImage(box.photo, X, Y, w, h); x.strokeRect(X - 0.5, Y - 0.5, w + 1, h + 1); }
      toJpg(c, 0.93).then(function (jb) {
        var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([jpegDpi(jb, 300)], { type: "image/jpeg" })); a.download = "photo-sheet-" + z[2] + ".jpg"; document.body.appendChild(a); a.click(); a.remove();
        box.querySelector(".kit-n").textContent = nx * ny + " × " + a.download;
      });
    });
  });
}

/* ---- certificates and marksheets: photos to one PDF inside a KB range ---- */
function pdfBox(host, rule, S, inApp) {
  var box = el("div", "kit-pdfbox", '<label class="drop"><input type="file" accept="image/*" multiple><span><b>' + esc(rule.pick || S.pkPdf) + "</b><br><small>" + range(rule) + '</small></span></label><p class="kit-say" aria-live="polite"></p><ol class="kit-pages"></ol><label class="chk"><input type="checkbox" class="o-scan" checked> ' + S.scan + '</label><div class="kit-out" hidden><div class="kit-meta"></div><p class="cta-row"><a class="btn btn-primary kit-dl" download></a> <button type="button" class="btn btn-ghost kit-share" hidden></button></p></div>');
  host.appendChild(box); var pages = [], say = box.querySelector(".kit-say"), list = box.querySelector(".kit-pages"), scan = box.querySelector(".o-scan"), out = box.querySelector(".kit-out"), drop = box.querySelector(".drop"), url = "", my = 0;
  function add(files) {
    say.textContent = S.wait;
    Array.prototype.reduce.call(files, function (p, f) { return p.then(function () { return open(f).then(function (s) { pages.push(s); }); }); }, Promise.resolve()).then(function () { say.textContent = ""; }, function (e) { say.innerHTML = esc(S[e.message] || S.bad) + (e.src && e.src.info.type === "pdf" ? '<span class="kit-yours"><ul>' + marks(e.src.info, e.src.bytes.length, rule, S) + "</ul></span>" : ""); }).then(build);
  }
  function build() {
    drop.querySelector("b").textContent = pages.length ? S.add : rule.pick || S.pkPdf; drop.classList.toggle("small", !!pages.length); list.innerHTML = ""; pages.forEach(function (p, i) {
      var li = el("li"), t = shrink(p.pic, Math.round(p.pic.width * 90 / p.pic.height), 90), b1 = el("button", "btn btn-ghost", "↑"), b2 = el("button", "btn btn-ghost", "×"), b3 = el("button", "btn btn-ghost", "↻");
      b1.type = b2.type = b3.type = "button"; b1.title = S.up; b2.title = S.del; b3.title = S.turn; b1.setAttribute("aria-label", S.up); b2.setAttribute("aria-label", S.del); b3.setAttribute("aria-label", S.turn); b1.disabled = !i;
      b1.onclick = function () { pages.splice(i - 1, 0, pages.splice(i, 1)[0]); build(); }; b2.onclick = function () { pages.splice(i, 1); build(); };
      b3.onclick = function () { var c = make(p.pic.height, p.pic.width), x = c.getContext("2d"); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(p.pic, 0, 0); p.pic = c; p.c01 = null; build(); };
      li.appendChild(t); li.appendChild(el("span", "", S.page + " " + (i + 1))); li.appendChild(b3); li.appendChild(b1); li.appendChild(b2); list.appendChild(li);
    });
    if (!pages.length) { out.hidden = true; return; }
    var n = ++my, L = limits(rule), each = (Math.min(L.hi, 4e6) - 1500) / pages.length, tries = 0; say.textContent = S.wait;
    (function attempt(side) {
      return Promise.all(pages.map(function (p) {
        var v = scan.checked ? cleaned(p, false, true) : p.pic, k = Math.min(1, side / Math.max(v.width, v.height)), c = shrink(v, Math.round(v.width * k), Math.round(v.height * k));
        return encode(c, { max: each / 1000, dpi: 200 }, 0.35);
      })).then(function (r) {
        if (n !== my) return;
        if (r.some(function (o) { return !o || o.q < 0.5; }) && tries++ < 6 && side > 700) return attempt(Math.round(side * 0.84));
        if (r.some(function (o) { return !o; })) { say.textContent = S.big; return; }
        var P = r.map(function (o) { return { jpg: o.bytes, w: o.w, h: o.h }; }), b = pdf(P), pad = b.length < L.lo;
        if (pad) { P[0].jpg = jpegPad(P[0].jpg, P[0].jpg.length + L.lo - b.length); b = pdf(P); }
        var blob = new Blob([b], { type: "application/pdf" }), a = box.querySelector(".kit-dl"); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob);
        a.href = url; a.download = (rule.file || "document") + ".pdf"; a.textContent = S.dl + " " + a.download; out.hidden = false; say.textContent = "";
        box.querySelector(".kit-meta").innerHTML = '<ul class="kit-marks">' + marks(info(b), b.length, rule, S) + '<li class="y">' + pages.length + " × A4</li></ul>" + (pad ? "<p>" + S.pad + "</p>" : "") + (inApp ? "<p>" + S.app + "</p>" : "");
        shareBtn(box, blob, a.download, S);
      });
    })(1754);                                                                                              // A4 at 150 dots per inch
  }
  drop.querySelector("input").addEventListener("change", function (e) { add(e.target.files); e.target.value = ""; });
  ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("on"); }); });
  ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("on"); }); });
  drop.addEventListener("drop", function (e) { add(e.dataTransfer.files); }); scan.addEventListener("change", build);
  return { show: function () { Array.prototype.forEach.call(host.children, function (c) { c.hidden = c !== box; }); }, set: function (r) { rule = r; if (pages.length) build(); } };
}
function pdfTool(root, cfg, S) {
  var host = root.querySelector(".kit-pdf"), inApp = /\bwv\b|FBAN|FBAV|Instagram|Telegram/.test(navigator.userAgent), form = root.querySelector(".kit-free"), F = function (n) { return form.querySelector("[name=" + n + "]"); };
  host.innerHTML = ""; var b = pdfBox(host, cfg.items[0], S, inApp); b.show();
  var read = function () { return Object.assign({}, cfg.items[0], { min: +F("min").value || 0, max: +F("max").value || 0, file: (F("f").value || "document").replace(/[^A-Za-z0-9_-]+/g, "_") }); };
  F("p").addEventListener("change", function () { var r = cfg.presets[+F("p").value]; if (r) { F("min").value = r.min || ""; F("max").value = r.max || ""; if (r.file) F("f").value = r.file; b.set(read()); } });
  ["min", "max", "f"].forEach(function (n) { F(n).addEventListener("change", function () { b.set(read()); }); });
}

/* ---- one file in, one file out: DPI, and more KB ---- */
function oneFile(root, S, run) {
  var drop = root.querySelector(".drop"), say = root.querySelector(".kit-say"), src = null, go = function () { if (src) run(src); };
  function load(f) { if (!f) return; f.arrayBuffer().then(function (a) { var b = new Uint8Array(a), i = info(b); if (!i.type || i.type === "pdf") { say.textContent = S.bad; return; } src = { file: f, bytes: b, info: i }; say.textContent = ""; go(); }); }
  drop.querySelector("input").addEventListener("change", function (e) { load(e.target.files[0]); e.target.value = ""; });
  drop.addEventListener("dragover", function (e) { e.preventDefault(); }); drop.addEventListener("drop", function (e) { e.preventDefault(); load(e.dataTransfer.files[0]); });
  Array.prototype.forEach.call(root.querySelectorAll("select,input:not([type=file])"), function (e) { e.addEventListener("change", go); });
  return go;
}
function hand(root, S, bytes, type, name, lines) {
  var a = root.querySelector(".kit-dl"), blob = new Blob([bytes], { type: type }); if (root.url) URL.revokeObjectURL(root.url); root.url = URL.createObjectURL(blob);
  a.href = root.url; a.download = name; a.textContent = S.dl + " " + name; root.querySelector(".kit-meta").innerHTML = lines; root.querySelector(".kit-out").hidden = false;
  var im = root.querySelector(".kit-out img"); if (im) im.src = root.url; shareBtn(root, blob, name, S);
}
function dpiTool(root, cfg, S) {
  oneFile(root, S, function (s) {
    var d = Math.max(30, Math.min(1200, +root.querySelector("[name=dpi]").value || 200)), jp = s.info.type === "jpg", png = s.info.type === "png", say = root.querySelector(".kit-say");
    var done = function (b, ext) { var i = info(b); hand(root, S, b, ext === "png" ? "image/png" : "image/jpeg", "photo-" + d + "dpi." + ext, '<ul class="kit-marks"><li class="y">DPI: ' + (s.info.dpi || S.noDpi) + " → <b>" + i.dpi + '</b></li><li class="y">' + i.w + "×" + i.h + ' px</li><li class="y">' + (i.w / d * 2.54).toFixed(1) + " × " + (i.h / d * 2.54).toFixed(1) + ' cm</li><li class="y">' + kbText(b.length) + "</li></ul><p>" + (jp || png ? S.same : "") + "</p>"); };
    if (jp || png) return done(setDpi(s.bytes, d), jp ? "jpg" : "png");
    open(s.file).then(function (o) { return toJpg(o.pic, 0.95).then(function (b) { done(jpegDpi(b, d), "jpg"); }); }, function (e) { say.textContent = S[e.message] || S.bad; });
  });
}
function growTool(root, cfg, S) {
  oneFile(root, S, function (s) {
    var want = Math.max(1, Math.min(10240, +root.querySelector("[name=kb]").value || 50)), way = root.querySelector("[name=way]").value, say = root.querySelector(".kit-say");
    var done = function (b, pad) { var i = info(b); hand(root, S, b, "image/jpeg", "photo-" + want + "kb.jpg", '<ul class="kit-marks"><li class="y">' + kbText(s.bytes.length) + " → <b>" + kbText(b.length) + '</b></li><li class="y">' + i.w + "×" + i.h + " px</li></ul>" + (pad ? "<p>" + S.pad + "</p>" : "")); };
    if (s.bytes.length >= want * KB) { say.textContent = kbText(s.bytes.length) + ": " + S.big; root.querySelector(".kit-out").hidden = true; return; }
    say.textContent = "";
    if (s.info.type === "jpg" && way === "same") return done(jpegPad(s.bytes, want * KB), true);
    open(s.file).then(function (o) {
      if (way === "same") return toJpg(o.pic, 0.95).then(function (b) { if (b.length > want * 1100) return encode(o.pic, { max: want * 1.02, min: want }).then(function (r) { done(r.bytes, r.pad); }); done(jpegPad(b, want * KB), true); });
      var k = Math.min(3, Math.sqrt(want * KB / Math.max(4000, s.bytes.length))), c = make(o.pic.width * k, o.pic.height * k), x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(o.pic, 0, 0, c.width, c.height);
      return encode(c, { min: want, max: want * 1.15 }, 0.3).then(function (r) { if (r) done(r.bytes, r.pad); });
    }, function (e) { say.textContent = S[e.message] || S.bad; });
  });
}

/* ---- photo and signature in one picture ---- */
function joinTool(root, cfg, S) {
  var form = root.querySelector(".kit-free"), F = function (n) { return form.querySelector("[name=" + n + "]"); }, slots = [], n = 0, out = root.querySelector(".kit-out"), say = root.querySelector(".kit-main-say");
  Array.prototype.forEach.call(root.querySelectorAll(".kit-slot"), function (b, i) {
    var o = { box: b, k: i ? "sign" : "photo" }; slots.push(o); o.stage = Stage(b.querySelector(".kit-stage"), b.querySelector(".kit-ctl"), S, later(render, 140));
    var f = b.querySelector("input[type=file]"), d = b.querySelector(".drop"), load = function (x) { if (!x) return; b.querySelector(".kit-say").textContent = S.wait; open(x).then(function (s) { b.querySelector(".kit-say").textContent = ""; o.src = s; b.querySelector(".kit-work").hidden = false; d.classList.add("small"); put(o); }, function (e) { b.querySelector(".kit-say").textContent = S[e.message] || S.bad; }); };
    f.addEventListener("change", function () { load(f.files[0]); f.value = ""; }); d.addEventListener("dragover", function (e) { e.preventDefault(); }); d.addEventListener("drop", function (e) { e.preventDefault(); load(e.dataTransfer.files[0]); });
  });
  function plan() {                                      // where the two parts go, in the pixels of the new picture
    var w = Math.max(60, Math.min(3000, +F("w").value || 200)), h = Math.max(60, Math.min(3000, +F("h").value || 300)), side = F("lay").value === "side", g = Math.max(2, Math.round(Math.min(w, h) * 0.02)), s;
    if (side) { s = Math.round(w * 0.5); return { w: w, h: h, a: [0, 0, s - g, h], b: [s, Math.round(h * 0.3), w - s, Math.round(h * 0.4)] }; }
    s = Math.round(h * 0.76); return { w: w, h: h, a: [0, 0, w, s - g], b: [0, s, w, h - s] };
  }
  function put(o) {
    if (!o.src) return; var p = plan(), r = o.k === "photo" ? p.a : p.b, v = o.k === "photo" || !F("clean").checked ? o.src.pic : cleaned(o.src, false, false);
    o.stage.set(v, r[2] / r[3], o.k === "sign"); if (o.k === "sign") { var b = findInk(cleaned(o.src, false, false)); if (b) { var k = v.width / cleaned(o.src, false, false).width; o.stage.frame({ x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k }, 0.06); } }
    render();
  }
  function render() {
    if (!slots[0].src || !slots[1].src) { say.textContent = slots[0].src || slots[1].src ? S.first : ""; return; }
    var p = plan(), my = ++n, rule = { k: "photo", min: +F("min").value || 0, max: +F("max").value || 0, dpi: +F("dpi").value || 200 }; if (rule.max && rule.min >= rule.max) rule.min = 0; say.textContent = "";
    var c = make(p.w, p.h), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, p.w, p.h);
    var a = slots[0].stage.draw(p.a[2], p.a[3]); if (F("strip").checked) band(a, F("name").value, dmy(F("date").value));
    x.drawImage(a, p.a[0], p.a[1]); x.drawImage(slots[1].stage.draw(p.b[2], p.b[3]), p.b[0], p.b[1]);
    encode(c, rule, 0.2).then(function (o) { if (my !== n) return; if (!o) { say.textContent = S.big; return; } hand(root, S, o.bytes, "image/jpeg", "photo-signature.jpg", '<ul class="kit-marks">' + marks(info(o.bytes), o.bytes.length, rule, S) + '<li class="y">' + o.w + "×" + o.h + " px, " + rule.dpi + " DPI</li></ul>" + (o.pad ? "<p>" + S.pad + "</p>" : "")); out.hidden = false; });
  }
  F("p").addEventListener("change", function () { var r = cfg.presets[+F("p").value]; if (!r) return; ["w", "h", "min", "max", "dpi"].forEach(function (k) { F(k).value = r[k] || ""; }); F("lay").value = r.lay || "below"; F("strip").checked = !!r.strip; see(); slots.forEach(put); });
  var see = function () { Array.prototype.forEach.call(form.querySelectorAll(".o-s"), function (l) { l.style.display = F("strip").checked ? "" : "none"; }); }; see();
  ["w", "h", "lay", "clean"].forEach(function (k) { F(k).addEventListener("change", function () { slots.forEach(put); }); });
  ["min", "max", "dpi", "date"].forEach(function (k) { F(k).addEventListener("change", render); }); F("name").addEventListener("input", later(render, 200)); F("strip").addEventListener("change", function () { see(); render(); });
}

return { info: info, limits: limits, jpegDpi: jpegDpi, jpegPad: jpegPad, pngDpi: pngDpi, setDpi: setDpi, crc32: crc32, pdf: pdf, check: check, target: target, inkBox: inkBox, cleanPaper: cleanPaper, range: range, T: T, boot: boot };
});
