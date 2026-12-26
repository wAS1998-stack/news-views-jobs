"use strict";
/* Government holiday calendars: central government and states, from data/holidays/<year>.json. Every list is typed from
   the signed order named in it; nothing here is guessed. The pages, the phone calendar (.ics) and the one-page PDF are
   all computed from those dates: weekday, weekend clashes, long weekends, best days to take leave.
   New year: add data/holidays/<year>.json (DoPT issues the central list in June–July, most states in November–December). */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const DAY = 86400000;
const at = (iso) => new Date(iso + "T00:00:00Z");
const MONTHS = { en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  hi: ["जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"] };
const DAYS = { en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  hi: ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"] };
const dow = (iso) => at(iso).getUTCDay();
const dayOf = (iso) => at(iso).getUTCDate();
const monOf = (iso) => at(iso).getUTCMonth();

/** Every list of every year on file, newest year first. Throws on a date outside its year or a name missing: a typing
    mistake must stop the build of this section, not reach a reader. */
function load(dir = path.join(__dirname, "data", "holidays")) {
  let files = []; try { files = fs.readdirSync(dir).filter((f) => /^\d{4}\.json$/.test(f)); } catch { return []; }
  return files.sort().reverse().map((f) => {
    const o = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    for (const l of o.lists) for (const k of ["public", "restricted"]) {
      l[k] = (l[k] || []).map(([d, n, note]) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !d.startsWith(o.year + "-") || Number.isNaN(+at(d)) || at(d).toISOString().slice(0, 10) !== d || !n) throw new Error(`holidays ${f} ${l.slug}: bad entry ${d} ${n}`);
        return { d, n, note: note || "" };
      }).sort((a, b) => a.d.localeCompare(b.d));
    }
    return o;
  });
}
/** Holidays by date: { "2027-08-15": ["Independence Day", "Milad-un-Nabi"] } */
const byDate = (list) => list.reduce((o, x) => { (o[x.d] = o[x.d] || []).push(x.n); return o; }, {});

/* Breaks of a year. days = { iso: [names] }; sat = the weekly off: "all" (Saturday and Sunday), "24" (Sundays, 2nd and
   4th Saturday, as in banks), "2" (Sundays and 2nd Saturday) or "none" (only Sundays). Returns the breaks of 3+ days
   that hold at least one holiday on a working day: leave [] = a long weekend, else the working days to take off.
   Also runs in the reader's browser (no helpers). */
function hdPlan(year, days, sat) {
  var MS = 86400000, t0 = Date.UTC(year, 0, 1), n = Math.round((Date.UTC(year + 1, 0, 1) - t0) / MS), i, j;
  function iso(k) { return new Date(t0 + k * MS).toISOString().slice(0, 10); }
  var off = [], why = [], blocks = [], out = [], base = sat === "all" ? 3 : 2;
  for (i = 0; i < n; i++) {
    var d = new Date(t0 + i * MS), w = d.getUTCDay(), nth = Math.ceil(d.getUTCDate() / 7);
    var rest = w === 0 || (w === 6 && (sat === "all" || (sat === "24" && (nth === 2 || nth === 4)) || (sat === "2" && nth === 2)));
    var h = days[iso(i)];
    off[i] = rest || !!h; why[i] = !rest && h ? h.join(", ") : "";
  }
  for (i = 0; i < n; i++) if (off[i]) { j = i; while (j + 1 < n && off[j + 1]) j++; blocks.push([i, j]); i = j; }
  for (var a = 0; a < blocks.length; a++) for (var b = a; b < blocks.length; b++) {
    var leave = [], names = [];
    for (i = blocks[a][0]; i <= blocks[b][1]; i++) { if (!off[i]) leave.push(iso(i)); else if (why[i]) names.push(why[i]); }
    if (leave.length > 4) break;
    var total = blocks[b][1] - blocks[a][0] + 1;
    if (!names.length || total < Math.max(3, base + [0, 1, 3, 6, 7][leave.length])) continue;
    out.push({ from: iso(blocks[a][0]), to: iso(blocks[b][1]), days: total, leave: leave, names: names });
  }
  return out;
}
/** Restricted (optional) holidays on a working day that join a weekend or a holiday into a break of 3+ days. */
function optionalBreaks(year, publicDays, restricted, sat = "all") {
  const out = [];
  for (const [d, names] of Object.entries(byDate(restricted))) {
    if (publicDays[d]) continue;
    const w = dow(d); if (w === 0 || (w === 6 && sat === "all")) continue;
    const b = hdPlan(year, { ...publicDays, [d]: names }, sat).find((x) => !x.leave.length && x.from <= d && x.to >= d);
    if (b) out.push({ d, names, from: b.from, to: b.to, days: b.days });
  }
  return out;
}

/* ---- Phone calendar file ---------------------------------------------- */
function ics(name, url, list, stamp) {
  const esc = (s) => String(s).replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  // RFC 5545: a line holds at most 75 bytes, the rest continues after a space
  const fold = (s) => { const out = []; let cur = ""; for (const ch of s) { if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) { out.push(cur); cur = ""; } cur += ch; } out.push(cur); return out.join("\r\n "); };
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//News-Views.in//Holiday calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(name)}`];
  for (const h of list) L.push("BEGIN:VEVENT", `UID:${h.d}-${(h.id || h.n).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}@news-views.in`, `DTSTAMP:${stamp.replace(/-/g, "")}T000000Z`,
    `DTSTART;VALUE=DATE:${h.d.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${new Date(+at(h.z || h.d) + DAY).toISOString().slice(0, 10).replace(/-/g, "")}`, `SUMMARY:${esc(h.n)}`, `DESCRIPTION:${esc(`${name} – ${url}`)}`, "TRANSP:TRANSPARENT", "END:VEVENT");
  L.push("END:VCALENDAR");
  return L.map(fold).join("\r\n") + "\r\n";
}

/* ---- One A4 sheet: the year with its holidays, as drawing steps ---------
   Two outputs share it: the PDF (written here, no library) and an SVG that og.js turns into the page's picture. */
const PW = 595, PH = 842;
function sheet({ title, sub, foot, year, pub, breaks = [], breaksTitle = "" }) {
  const S = [], H = byDate(pub);
  const text = (x, y, s, size, o = {}) => S.push({ t: "text", x, y, s: String(s), size, ...o });
  const rect = (x, y, w, h, fill) => S.push({ t: "rect", x, y, w, h, fill });
  rect(0, 0, PW, PH, "#FFFFFF"); rect(0, 0, PW, 62, "#14213D"); rect(0, 62, PW, 3, "#E8772E");
  text(32, 32, title, 19, { bold: true, fill: "#FFFFFF" }); text(32, 50, sub, 9, { fill: "#C9D2E3" });
  const GX = 32, GW = 167, GAP = 15, top = 84, RH = 104, cw = GW / 7;
  for (let m = 0; m < 12; m++) {
    const x0 = GX + (m % 3) * (GW + GAP), y0 = top + Math.floor(m / 3) * RH;
    text(x0 + 4, y0 + 9, MONTHS.en[m], 10, { bold: true, fill: "#14213D" });
    "SMTWTFS".split("").forEach((c, i) => text(x0 + cw * (i + 0.5), y0 + 22, c, 7, { mid: true, fill: i ? "#5C6370" : "#B3261E" }));
    const first = new Date(Date.UTC(year, m, 1)).getUTCDay(), n = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    for (let d = 1; d <= n; d++) {
      const i = first + d - 1, cx = x0 + cw * (i % 7 + 0.5), cy = y0 + 33 + Math.floor(i / 7) * 12;
      const iso = `${year}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      if (H[iso]) rect(cx - 8, cy - 8, 16, 11, "#C2560F");
      text(cx, cy, d, 8, { mid: true, bold: !!H[iso], fill: H[iso] ? "#FFFFFF" : i % 7 === 0 ? "#B3261E" : "#1B2433" });
    }
  }
  // the list under the grid, in two columns; long lists use a smaller line
  const y1 = top + 4 * RH + 20, room = PH - 46 - y1, half = Math.ceil(pub.length / 2), lh = Math.min(17, room / Math.max(half, 1)), fs = Math.min(9.5, lh * 0.72);
  text(GX, y1 - 6, "Holidays", 11, { bold: true, fill: "#14213D" });
  pub.forEach((h, i) => {
    const x = GX + (i < half ? 0 : 272), y = y1 + 10 + (i % half) * lh;
    text(x, y, `${String(dayOf(h.d)).padStart(2, "0")} ${MONTHS.en[monOf(h.d)].slice(0, 3)}, ${DAYS.en[dow(h.d)].slice(0, 3)}`, fs, { bold: true, fill: "#B4530F" });
    text(x + fs * 7.6, y, h.n.length > 44 ? h.n.slice(0, 43) + "…" : h.n, fs, { fill: "#1B2433" });
  });
  const y2 = y1 + 10 + half * lh + 12, fit = Math.min(breaks.length, Math.floor((PH - 46 - y2 - 14) / 14) * 2);
  if (fit > 0) {
    text(GX, y2, breaksTitle, 11, { bold: true, fill: "#14213D" });
    breaks.slice(0, fit).forEach((b, i) => { const x = GX + (i % 2) * 272, y = y2 + 16 + Math.floor(i / 2) * 14; text(x, y, b[0], 9.5, { bold: true, fill: "#B4530F" }); text(x + 78, y, b[1], 9.5, { fill: "#1B2433" }); });
  }
  rect(GX, PH - 34, PW - 2 * GX, 0.7, "#D9D5CB");
  foot.forEach((f, i) => text(GX, PH - 23 + i * 10, f, 7.5, { fill: "#5C6370" }));
  return S;
}
const WIN = { "–": "\x96", "—": "\x97", "’": "\x92", "‘": "\x91", "…": "\x85", "·": "\xB7", "•": "\x95" };
/** A one-page PDF from the drawing steps, in the two Helvetica fonts every PDF reader has. */
function pdf(steps, { title }) {
  const col = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");
  const str = (s) => "(" + String(s).replace(/[^\x20-\x7E]/g, (c) => WIN[c] || (c.charCodeAt(0) < 256 ? c : "?")).replace(/[\\()]/g, "\\$&") + ")";
  const c = steps.map((s) => s.t === "rect"
    ? `${col(s.fill)} rg ${s.x} ${(PH - s.y - s.h).toFixed(2)} ${s.w} ${s.h} re f`
    // digits are 0.556 em wide in Helvetica and capitals about 0.68: enough to centre day numbers and weekday letters
    : `BT ${col(s.fill || "#000000")} rg /${s.bold ? "B" : "R"} ${s.size.toFixed(2)} Tf ${(s.mid ? s.x - s.s.length * s.size * (/\d/.test(s.s) ? 0.556 : 0.68) / 2 : s.x).toFixed(2)} ${(PH - s.y).toFixed(2)} Td ${str(s.s)} Tj ET`).join("\n");
  const stream = zlib.deflateSync(Buffer.from(c, "latin1"), { level: 9 });
  const font = (n) => Buffer.from(`<< /Type /Font /Subtype /Type1 /BaseFont /${n} /Encoding /WinAnsiEncoding >>`);
  const objs = [Buffer.from("<< /Type /Catalog /Pages 2 0 R /Lang (en-IN) >>"), Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Contents 4 0 R /Resources << /Font << /R 5 0 R /B 6 0 R >> >> >>`),
    Buffer.concat([Buffer.from(`<< /Length ${stream.length} /Filter /FlateDecode >>\nstream\n`), stream, Buffer.from("\nendstream")]),
    font("Helvetica"), font("Helvetica-Bold"), Buffer.from(`<< /Title ${str(title)} /Author (News-Views.in) >>`, "latin1")];
  const parts = [Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1")], pos = []; let len = parts[0].length;
  objs.forEach((o, i) => { const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), o, Buffer.from("\nendobj\n")]); pos.push(len); parts.push(b); len += b.length; });
  parts.push(Buffer.from(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, "0") + " 00000 n ").join("\n")}\ntrailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${len}\n%%EOF\n`));
  return Buffer.concat(parts);
}
/** The same sheet as SVG (Inter, the font og.js has). */
function svg(steps) {
  const x = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PW * 2}" height="${PH * 2}" viewBox="0 0 ${PW} ${PH}">${steps.map((s) => s.t === "rect"
    ? `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${s.fill}"/>`
    : `<text x="${s.x}" y="${s.y}" font-family="Inter" font-weight="${s.bold ? 800 : 600}" font-size="${s.size}"${s.mid ? ' text-anchor="middle"' : ""} fill="${s.fill || "#000"}">${x(s.s)}</text>`).join("")}</svg>`;
}

/* ---- RBI's own bank list (data/holidays/rbi.json, read by fetch-rbi.js) -- */
const nth = (d) => Math.ceil(dayOf(d) / 7);
const isOff = (d, sat) => dow(d) === 0 || (dow(d) === 6 && (sat === "all" || (sat === "24" && nth(d) % 2 === 0) || (sat === "2" && nth(d) === 2)));
const bankOff = (d) => isOff(d, "24");
/* State: name, Hindi name, RBI's offices there. Punjab, Haryana and Puducherry have none of their own (the Chandigarh list
   is the city's). */
const AREAS = {
  "andhra-pradesh": ["Andhra Pradesh", "आंध्र प्रदेश", "Vijayawada"], "arunachal-pradesh": ["Arunachal Pradesh", "अरुणाचल प्रदेश", "Itanagar"], assam: ["Assam", "असम", "Guwahati"],
  bihar: ["Bihar", "बिहार", "Patna"], chandigarh: ["Chandigarh", "चंडीगढ़", "Chandigarh"], chhattisgarh: ["Chhattisgarh", "छत्तीसगढ़", "Raipur"], delhi: ["Delhi", "दिल्ली", "New Delhi"],
  goa: ["Goa", "गोवा", "Panaji"], gujarat: ["Gujarat", "गुजरात", "Ahmedabad"], "himachal-pradesh": ["Himachal Pradesh", "हिमाचल प्रदेश", "Shimla"],
  "jammu-kashmir": ["Jammu & Kashmir", "जम्मू-कश्मीर", "Jammu", "Srinagar"], jharkhand: ["Jharkhand", "झारखंड", "Ranchi"], karnataka: ["Karnataka", "कर्नाटक", "Bengaluru"],
  kerala: ["Kerala", "केरल", "Thiruvananthapuram", "Kochi"], "madhya-pradesh": ["Madhya Pradesh", "मध्य प्रदेश", "Bhopal"],
  maharashtra: ["Maharashtra", "महाराष्ट्र", "Mumbai", "Nagpur", "Belapur"], manipur: ["Manipur", "मणिपुर", "Imphal"], meghalaya: ["Meghalaya", "मेघालय", "Shillong"],
  mizoram: ["Mizoram", "मिज़ोरम", "Aizawl"], nagaland: ["Nagaland", "नागालैंड", "Kohima"], odisha: ["Odisha", "ओडिशा", "Bhubaneswar"], rajasthan: ["Rajasthan", "राजस्थान", "Jaipur"],
  sikkim: ["Sikkim", "सिक्किम", "Gangtok"], "tamil-nadu": ["Tamil Nadu", "तमिलनाडु", "Chennai"], telangana: ["Telangana", "तेलंगाना", "Hyderabad"],
  tripura: ["Tripura", "त्रिपुरा", "Agartala"], "uttar-pradesh": ["Uttar Pradesh", "उत्तर प्रदेश", "Lucknow", "Kanpur"], uttarakhand: ["Uttarakhand", "उत्तराखंड", "Dehradun"],
  "west-bengal": ["West Bengal", "पश्चिम बंगाल", "Kolkata"] };
const loadRBI = (file = path.join(__dirname, "data", "holidays", "rbi.json")) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return { now: {}, gone: {}, names: {} }; } };
/** What RBI's list says that ours (ISO dates) does not. add: working days it has and we lack; part: the same, but only at
    some of the state's offices; drop: days of ours that it had once and took off. A day it never had (1 April in three
    states whose orders close banks) stays. */
function rbiDiff(rbi, year, slug, ours) {
  const Y = String(year), now = (rbi.now || {})[Y] || {}, gone = (rbi.gone || {})[Y] || {}, set = (s) => new Set(String(s || "").split(" ").filter(Boolean).map((d) => `${Y}-${d}`));
  const offices = (AREAS[slug] || []).slice(2).filter((o) => now[o]), has = offices.map((o) => set(now[o])), all = [...new Set(has.flatMap((s) => [...s]))].sort(), mine = new Set(ours);
  const more = all.filter((d) => !mine.has(d) && !bankOff(d));
  return { add: more.filter((d) => has.every((s) => s.has(d))), part: more.filter((d) => !has.every((s) => s.has(d))).map((d) => [d, offices.filter((_, i) => has[i].has(d))]),
    drop: [...mine].filter((d) => offices.some((o) => set(gone[o]).has(d)) && !all.includes(d)) };
}
/** RBI's wording -> our name for the day (its Hindi is in names-hi.json). */
const RBI_NAMES = [[/yearly accounts/i, "Annual closing of bank accounts"], [/election|\bpoll/i, "Election day"], [/khutub|fitr|ramjan/i, "Eid-ul-Fitr"], [/bakri|zuha|azha/i, "Eid-ul-Zuha (Bakrid)"], [/last day of moh?arr?am/i, "Muharram (last day)"], [/shab-i-qadr/i, "Shab-i-Qadr"],
  [/m[ou]harr?[au]m|ashoora/i, "Muharram"], [/friday following eid/i, "Friday after Eid-i-Milad"], [/milad|mawlid/i, "Milad-un-Nabi"], [/togan/i, "Pa Togan Nengminja Sangma's Death Anniversary"], [/kiang n/i, "U Kiang Nangbah's Death Anniversary"],
  [/soso tham/i, "U SoSo Tham's Death Anniversary"], [/tirot/i, "U Tirot Sing's Death Anniversary"], [/christmas celebration/i, "Christmas celebration"], [/holi.*(second|2nd) day/i, "Holi (second day)"], [/dhulandi/i, "Holi"], [/dol jatra/i, "Doljatra"],
  [/yaosang/i, "Yaosang (second day)"], [/navratra sth/i, "Navratra Sthapana"], [/1st navratra/i, "First Navratra"], [/^a+yu[dt]ha? poo?ja/i, "Ayudha Pooja"], [/ayyan ?kali/i, "Ayyankali Jayanthi"], [/basanta? panchami/i, "Basant Panchami"], [/saraswati puja/i, "Saraswati Puja"],
  [/nababarsha/i, "Bengali New Year (Nababarsha)"], [/parshuram/i, "Parshuram Jayanti"], [/raghunath murmu/i, "Pandit Raghunath Murmu Jayanti"], [/vivekananda/i, "Swami Vivekananda's Birthday"], [/syama prasad/i, "Dr. Syama Prasad Mookerjee's Birthday"],
  [/buisu/i, "Buisu festival"], [/nazrul/i, "Kazi Nazrul Islam's Birthday"], [/bir bikram/i, "Maharaja Bir Bikram Kishore Manikya's Birthday"], [/hari singh/i, "Maharaja Hari Singh's Birthday"], [/netaji/i, "Netaji Subhas Chandra Bose Jayanti"],
  [/chh?ath/i, "Chhath Puja"], [/ambedkar/i, "Dr. B. R. Ambedkar Jayanti"], [/drukpa/i, "Drukpa Tshe-zi"], [/deepavali\)|kali puja/i, "Diwali"], [/durga ?shtami|maha ashtami/i, "Durga Ashtami"], [/maha saptami/i, "Durga Puja (Maha Saptami)"], [/^maha ?navami/i, "Maha Navami"],
  [/^maha dashami/i, "Vijaya Dashami"], [/^dussehra/i, "Dussehra"], [/ganesh ch|vinayaka/i, "Ganesh Chaturthi"], [/samvatsari/i, "Samvatsari"], [/govardhan/i, "Govardhan Puja"], [/imoinu/i, "Imoinu Iratpa"], [/janmashtami|krishna/i, "Janmashtami"], [/kanakadasa/i, "Kanakadasa Jayanti"],
  [/^kang|^rath/i, "Rath Yatra"], [/rajyo/i, "Kannada Rajyotsava"], [/shivratri/i, "Maha Shivratri"], [/mahalaya/i, "Mahalaya Amavasya"], [/mahavir/i, "Mahavir Jayanti"], [/new year's day celeb/i, "New Year celebration"], [/pang.?lhabsol/i, "Pang Lhabsol"], [/patriot/i, "Patriots' Day"],
  [/kabir/i, "Sant Kabir Jayanti"], [/ram navami/i, "Ram Navami"], [/state inauguration/i, "Statehood Day"], [/sankardev/i, "Srimanta Sankardeva's Tirubhav Tithi"], [/uttarayana/i, "Makar Sankranti"], [/vikram sam/i, "Gujarati New Year (Vikram Samvat)"]];
/** RBI's name for a day in our words. A name nobody has translated yet is "a holiday declared by the state" on Hindi pages. */
function rbiName(rbi, d) {
  const n = [...new Set(String((rbi.names || {})[d] || "Bank holiday").split("/").map((x) => x.trim()).filter(Boolean).map((x) => (RBI_NAMES.find(([re]) => re.test(x)) || [, x])[1]))].slice(0, 3).join(" / ").slice(0, 90);
  if (/[A-Za-z]/.test(nm(n, "hi"))) HI[n] = [...new Set(n.split(" / ").map((p) => HI[p] || "राज्य में घोषित अवकाश"))].join(" / ");
  return n;
}

/* ---- Words ------------------------------------------------------------ */
const SHORT = { en: MONTHS.en.map((m) => m.slice(0, 3)), hi: ["जन.", "फर.", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अग.", "सित.", "अक्टू.", "नव.", "दिस."] };
const DSHORT = { en: DAYS.en.map((d) => d.slice(0, 3)), hi: ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"] };
const fmt = (iso, lang = "en") => `${dayOf(iso)} ${MONTHS[lang][monOf(iso)]} ${iso.slice(0, 4)}`;
/* Hindi names, written by hand in data/holidays/names-hi.json. "A / B" is looked up part by part; a name that is not
   there is shown in English (test/holidays.test.js lists any that a Hindi page would show). */
let HI = {}; try { HI = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "holidays", "names-hi.json"), "utf8")); } catch { /* English names */ }
const nm = (n, lang) => lang !== "hi" ? n : HI[n] || String(n).split(" / ").map((p) => HI[p] || p).join(" / ");
/* Moon-dependent festivals: the order gives a date, the sighting decides. */
const MOON = /\b(id|eid|ramzan|bakrid|muharram|ashoora|milad|barawafat|chehl?um|chehallum|shab|jamat|jumat|lailath?ul|lailatur|fateha|prophet|urs|nauroz|ali'?s birthday|martyrdom day of hazrat)\b/i;

/* The two tables of the planner. Runs at build time and again in the reader's browser when the weekly off changes, so it
   uses only its arguments. W: words { mon, dow, none, h0, h1, off, leave, hol, day, days }. */
function hdTable(plan, W) {
  function p(iso) { return new Date(iso + "T00:00:00Z"); }
  function s(iso) { return p(iso).getUTCDate() + " " + W.mon[p(iso).getUTCMonth()]; }
  function span(a, b) { return p(a).getUTCMonth() === p(b).getUTCMonth() ? p(a).getUTCDate() + "–" + s(b) : s(a) + " – " + s(b); }
  function e(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  // "Durga Puja (Maha Saptami) + Durga Puja (Maha Ashtami)" reads better as "Durga Puja"
  function names(b) { return e(b.names.join(", ").replace(/ \([^)]*\)/g, "").split(", ").filter(function (x, i, a) { return a.indexOf(x) === i; }).join(", ")); }
  var free = plan.filter(function (b) { return !b.leave.length; }), paid = plan.filter(function (b) { return b.leave.length; });
  // at most ten suggestions: the most days off per day of leave, shown in date order
  paid = paid.slice().sort(function (a, b) { return b.days / b.leave.length - a.days / a.leave.length || b.days - a.days; }).slice(0, 10).sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : a.days - b.days; });
  var h = "<h3>" + W.h0 + "</h3>";
  h += free.length ? '<div class="table-wrap"><table class="hol"><thead><tr><th>' + W.off + "</th><th>" + W.days + "</th><th>" + W.hol + "</th></tr></thead><tbody>" + free.map(function (b) {
    return "<tr><td><b>" + span(b.from, b.to) + "</b></td><td>" + b.days + "</td><td>" + names(b) + "</td></tr>"; }).join("") + "</tbody></table></div>" : "<p>" + W.none + "</p>";
  if (paid.length) h += "<h3>" + W.h1 + '</h3><div class="table-wrap"><table class="hol lv"><thead><tr><th>' + W.leave + "</th><th>" + W.off + "</th><th>" + W.days + "</th></tr></thead><tbody>" + paid.map(function (b) {
    return "<tr><td><b>" + b.leave.map(function (d) { return W.dow[p(d).getUTCDay()] + " " + s(d); }).join(", ") + "</b></td><td><b>" + span(b.from, b.to) + "</b><br><small>" + names(b) + "</small></td><td>" + b.days + "</td></tr>"; }).join("") + "</tbody></table></div>";
  return h;
}
const WORDS = {
  en: { mon: SHORT.en, dow: DSHORT.en, h0: "Long weekends without any leave", h1: "Where a day of leave goes furthest", off: "You are off", leave: "Take leave on", hol: "Holiday", days: "Days", none: "No holiday joins a weekly off in this pattern." },
  hi: { mon: SHORT.hi, dow: DSHORT.hi, h0: "बिना छुट्टी लिए लंबे वीकेंड", h1: "कम छुट्टी में ज़्यादा दिन आराम", off: "आपकी छुट्टी", leave: "इन दिनों छुट्टी लें", hol: "अवकाश", days: "दिन", none: "इस साप्ताहिक अवकाश के साथ कोई लंबा वीकेंड नहीं बनता।" },
};

module.exports = { nth, isOff, bankOff, AREAS, loadRBI, rbiDiff, rbiName, hdTable, WORDS, HI, nm, MOON, fmt, load, byDate, hdPlan, optionalBreaks, ics, sheet, pdf, svg, MONTHS, DAYS, SHORT, DSHORT, dow, dayOf, monOf, at };
