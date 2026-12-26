"use strict";
/* Reads the text of an official exam calendar (SSC, IBPS, UPSC, NTA) into rows for exam-calendar.js. No AI: each reader knows
   the table of one body and refuses the document (null) when a serial number, a weekday or a column does not fit, so a new
   layout gives "is out, open it here" on the page and never a wrong date. Tested on the calendars of 2025, 2026 and 2027. */
const DAY = 864e5, MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const two = (n) => String(n).padStart(2, "0"), mon = (s) => MONTHS.indexOf(String(s).slice(0, 3).toLowerCase()) + 1, year = (y) => Number(y) < 100 ? 2000 + Number(y) : Number(y);
const day = (y, m, d) => { const s = `${y}-${two(m)}-${two(d)}`, t = Date.parse(s + "T00:00:00Z"); return m >= 1 && m <= 12 && t && new Date(t).toISOString().slice(0, 10) === s ? s : ""; };

/** One line of plain text: superscripts joined ("21\nst\n" → "21"), glued cells parted ("2026May" → "2026 May"). */
const plain = (t) => String(t).replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/\u00a0/g, " ").replace(/(\d)\s*(?:st|nd|rd|th)\b/gi, "$1").replace(/(20\d\d)(?=\d{1,2}(?:\D|$))/g, "$1 ").replace(/([a-z])(20\d\d)\b/g, "$1 $2").replace(/(20\d\d)(?=[A-Za-z])/g, "$1 ").replace(/\s+/g, " ").trim();

/** The date at the start of s: { d: "2027-01-20..2027-01-24,2027-01-28" } or { m: "2027-05..2027-06" } or {} for "-" and "NA",
    with what follows; null when there is none or it cannot be right. */
function take(s) {
  s = s.trim(); let m = s.match(/^(?:N\.?A\.?|-{1,2})(?=\s|$)/i); if (m) return { v: {}, rest: s.slice(m[0].length).trim() };
  if ((m = s.match(new RegExp(`^${MON},?\\s*(20\\d\\d)?\\s*(?:-|to)\\s*${MON},?[\\s-]*(20\\d\\d|\\d\\d)(?!\\d)`, "i")))) {
    const z = `${year(m[4])}-${two(mon(m[3]))}`, a = `${m[2] || (mon(m[1]) > mon(m[3]) ? year(m[4]) - 1 : year(m[4]))}-${two(mon(m[1]))}`; return a <= z ? { v: { m: a === z ? a : `${a}..${z}` }, rest: s.slice(m[0].length).trim() } : null;
  }
  if ((m = s.match(new RegExp(`^${MON},?[\\s-]*(20\\d\\d|\\d\\d)(?!\\d)`, "i")))) return { v: { m: `${year(m[2])}-${two(mon(m[1]))}` }, rest: s.slice(m[0].length).trim() };
  const L = []; let r = s;
  for (;;) {
    let x;
    if ((m = r.match(/^(\d{1,2})[-./](\d{1,2})[-./](20\d\d)(?!\d)/))) x = { d: +m[1], m: +m[2], y: +m[3] };
    else if ((m = r.match(new RegExp(`^(\\d{1,2})[\\s-]*${MON}(?:[\\s,-]*(20\\d\\d)(?!\\d))?`, "i")))) x = { d: +m[1], m: mon(m[2]), y: m[3] ? +m[3] : 0 };
    else if ((m = r.match(/^(\d{1,2})(?![\d.])/))) x = { d: +m[1], m: 0, y: 0 }; else break;
    r = r.slice(m[0].length); const w = r.match(/^\s*\((sun|mon|tue|wed|thu|fri|sat)[a-z]*\)/i); if (w) { x.w = w[1].toLowerCase(); r = r.slice(w[0].length); }
    L.push(x); const c = r.match(/^\s*(,\s*and|,|and|&|to|-)\s*(?=\d)/i); if (!c) break; x.to = /to|-/i.test(c[1]); r = r.slice(c[0].length);
  }
  if (!L.length || !L[L.length - 1].m || !L[L.length - 1].y) return null;
  for (let i = L.length - 2; i >= 0; i--) { if (!L[i].m) L[i].m = L[i + 1].m; if (!L[i].y) L[i].y = L[i + 1].y - (L[i].m > L[i + 1].m ? 1 : 0); }
  const D = L.map((x) => day(x.y, x.m, x.d)); if (D.some((d) => !d) || L.some((x, i) => x.w && WD[new Date(D[i] + "T00:00:00Z").getUTCDay()] !== x.w)) return null;
  const out = []; for (let i = 0; i < L.length; i++) { if (L[i].to) { out.push(`${D[i]}..${D[i + 1]}`); if (!(D[i] < D[i + 1])) return null; i++; } else out.push(D[i]); }
  for (let i = 1; i < out.length; i++) if (out[i].slice(0, 10) <= out[i - 1].slice(-10)) return null;
  return { v: { d: out.join(",") }, rest: r.trim() };
}
/** "1 … 2 … 3 …": the text of each numbered row, or null when a number is missing. dot: the numbers carry a full stop. */
function numbered(s, dot) {
  const at = []; let p = 0;
  for (let n = 1; ; n++) { const re = new RegExp(`(?:^|\\s)${n}${dot ? "\\." : "\\.?"}\\s*(?=[A-Z])(?!(?:${MONTHS.map((m) => m[0].toUpperCase() + m.slice(1)).join("|")})[a-z]*\\b|D(?:ays?|AYS?)\\b)`, "g"); re.lastIndex = p; const m = re.exec(s); if (!m) break; at.push([m.index, re.lastIndex]); p = re.lastIndex; }
  return at.map(([, z], i) => s.slice(z, i + 1 < at.length ? at[i + 1][0] : s.length).trim());
}

/* ---- SSC ---- */
const SSC = [   // [what the calendar calls it, English, Hindi, what later headlines call it, exam page, a main exam]; {y} = the year in the name
  [/limited\s+departmental/i, "", ""],
  [/combined\s+graduate\s+level/i, "SSC CGL {y} Tier 1", "SSC CGL {y} टियर 1", "\\bcgl\\b", "ssc-cgl", 1], [/combined\s+higher\s+secondary/i, "SSC CHSL {y} Tier 1", "SSC CHSL {y} टियर 1", "\\bchsl\\b", "ssc-chsl", 1],
  [/multi[-\s]*tasking/i, "SSC MTS and Havaldar {y}", "SSC MTS और हवलदार {y}", "\\bmts\\b", "ssc-mts", 1], [/constables?\s*\(\s*gd\s*\)/i, "SSC GD Constable {y}", "SSC GD कांस्टेबल {y}", "\\bgd\\b", "ssc-gd", 1],
  [/junior\s+engineer/i, "SSC Junior Engineer {y} Paper 1", "SSC जूनियर इंजीनियर {y} पेपर 1", "\\bje\\b|junior engineer", "ssc-je"], [/selection\s+posts?/i, "SSC Selection Post {p}{y}", "SSC सेलेक्शन पोस्ट {q}{y}", "selection post"],
  [/stenographer\s+grade.*c.*d/i, "SSC Stenographer Grade C and D {y}", "SSC स्टेनोग्राफर ग्रेड C और D {y}", "\\bsteno", "ssc-stenographer"], [/hindi\s+translators?/i, "SSC Combined Hindi Translators {y} Paper 1", "SSC संयुक्त हिंदी अनुवादक {y} पेपर 1", "\\bjht\\b|hindi translator"],
  [/sub-?\s*inspector.*(?:delhi\s+police|central\s+armed)/i, "SSC CPO {y} Paper 1 (Sub-Inspector in Delhi Police and CAPFs)", "SSC CPO {y} पेपर 1 (दिल्ली पुलिस और CAPF सब-इंस्पेक्टर)", "\\bcpo\\b|delhi police.*(?:sub.?inspector|\\bsi\\b)", "ssc-cpo"],
  [/head\s+constable\s*\(\s*ministerial/i, "Delhi Police Head Constable (Ministerial) {y}", "दिल्ली पुलिस हेड कांस्टेबल (मिनिस्टीरियल) {y}", "delhi police.*(?:head constable|\\bhcm?\\b).*minis"], [/head\s+constable.*(?:awo|wireless)/i, "Delhi Police Head Constable (AWO and TPO) {y}", "दिल्ली पुलिस हेड कांस्टेबल (AWO और TPO) {y}", "delhi police.*\\b(?:awo|tpo)\\b"],
  [/constable\s*\(\s*driver/i, "Delhi Police Constable (Driver) {y}", "दिल्ली पुलिस कांस्टेबल (ड्राइवर) {y}", "delhi police.*driver"], [/constable\s*\(\s*executive/i, "Delhi Police Constable (Executive) {y}", "दिल्ली पुलिस कांस्टेबल (एग्ज़ीक्यूटिव) {y}", "delhi police constable(?!.*driver)"],
];
/** { y: "2027-28", rows, d: the day the document carries } or null. */
function ssc(text) {
  let s = plain(text); const T = s.match(/calendar\s+of\s+examinations?\s+for\s+the\s+year\s+(20\d\d)\s*-\s*(20)?(\d\d)/i); if (!T || !/staff\s+selection\s+commission/i.test(s) || Number(T[3]) !== (Number(T[1]) + 1) % 100) return null;
  const Y = Number(T[1]), on = s.match(/\bdated?\s*:?\s*(\d{1,2})[-./](\d{1,2})[-./](20\d\d)/i);
  s = s.replace(/\*\s*CBE\s*-.*?(?=\sSTAFF SELECTION|$)/i, " ").replace(/\bdated?\s*:?\s*\d{1,2}[-./]\d{1,2}[-./]20\d\d/i, " ").replace(/staff\s+selection\s+commission/gi, " ").replace(/tentative\s+calendar\s+of\s+examinations?\s+for\s+the\s+year\s+20\d\d\s*-\s*\d+/gi, " ").replace(/S\.\s*No\.?\s*Name\s+of\s+Examination.*?Month\s+of\s+Exam(?:ination)?/gi, " ").replace(/\s+/g, " ").trim();
  const rows = []; let n = 0;
  while (s) {
    const h = s.match(/^(\d{1,2})\s*\.?\s+(.+?)\s*((?:(?:paper|tier)\s*-?\s*I+\s*)?\(?\s*CBE\s*\)?\s*\*?)/i); if (!h || Number(h[1]) !== ++n) return null;
    const V = []; let r = s.slice(h[0].length); for (let i = 0; i < 3; i++) { const t = take(r); if (!t) return null; V.push(t.v); r = t.rest; }
    const [ad, last, ex] = V, raw = h[2].replace(/\s+/g, " ").replace(/- /g, "-").trim(), y = (raw.match(/20\d\d(?!.*20\d\d)/) || [])[0] || "", k = SSC.find(([re]) => re.test(raw)); s = r; if (!ex.d && !ex.m) continue;
    const row = { ...(ex.d ? { d: ex.d } : { m: ex.m }) };
    if (k && !k[1]) { const w = (raw.match(/^(.*?)\s+(?:grade\s+)?limited/i) || [])[1] || raw, name = w.replace(/\s*\/\s*/g, "/").replace(/^grade\s+'c'\s+/i, "Grade C ").replace(/\s+grade$/i, ""); row.n = `${name} departmental exam ${y}`; row.h = `${name} विभागीय परीक्षा ${y}`; }
    else if (k) { const ph = (raw.match(/phase\s*-?\s*([ivxl]+)/i) || [])[1], f = (t) => t.replace("{y}", y).replace("{p}", ph ? `Phase ${ph.toUpperCase()}, ` : "").replace("{q}", ph ? `फ़ेज़ ${ph.toUpperCase()}, ` : "").trim(); row.n = f(k[1]); row.h = f(k[2]); row.re = k[3]; if (k[4]) row.x = k[4]; if (k[5]) row.key = 1; }
    else { row.n = raw.replace(/\s*examination\s*,?\s*-?\s*(20\d\d)/i, " $1"); row.h = row.n; }
    if (ad.d) { row.no = ad.d.slice(0, 10); if (last.d) row.last = last.d.slice(0, 10); } else if (ad.m) row.nm = ad.m.slice(0, 7);
    const a = (row.d || row.m).slice(0, 7); if (a < `${Y}-03` || a > `${Y + 2}-03` || (row.no && (row.no >= (row.d || row.m + "-31").slice(0, 10) || (row.last && row.last <= row.no)))) return null;
    rows.push(row);
  }
  return rows.length >= 8 ? { y: `${T[1]}-${T[3]}`, rows, d: on ? day(+on[3], +on[2], +on[1]) : "" } : null;
}

/* ---- IBPS ---- */
function ibps(text) {
  const s = plain(text), T = s.match(/calendar\s+of\s+online\s+CRP.*?\(\s*(20\d\d)\s*-\s*(?:20)?(\d\d)\s*\)/i); if (!T || !/ibps/i.test(s) || Number(T[2]) !== (Number(T[1]) + 1) % 100) return null;
  const Y = Number(T[1]), on = s.match(/\bdate\s*:?\s*(\d{1,2})[-./](\d{1,2})[-./](20\d\d)/i), three = (t) => { const V = []; let r = t; for (let i = 0; i < 3; i++) { const x = take(r); if (!x || x.v.m) return null; V.push(x.v.d || ""); r = x.rest; } return r && !/^(?:process|probationary|\(|psbs|rrbs|detailed|disclaimer)/i.test(r) ? null : V; };
  /** The three columns under a header: names in the order in which the header has them. */
  const part = (from, cols) => {
    const i = s.search(from); if (i < 0) return null; const t = s.slice(i), m = t.match(/^(.*?)\s*Preliminary\s+Examination\s+(.*?)\s*(?:Main\s*(?:\/\s*Single)?|Single\s*\/\s*Main)\s*Examination\s+(.*)$/i); if (!m || m[1].length > 260) return null;
    const pos = cols.map(([re]) => m[1].search(re)); if (pos.some((p) => p < 0) || pos.some((p, k) => k && p <= pos[k - 1])) return null; const a = three(m[2]), b = three(m[3]); return a && b ? cols.map((c, k) => [c[1], a[k], b[k]]) : null;
  };
  const A = part(/Officers?\s+Scale\s+I\s+Officers?\s+Scale\s+II/i, [[/Scale\s+I\b(?!\s*,)/i, "o1"], [/Scale\s+II/i, "o2"], [/Office\s+Assistants?/i, "oa"]]);
  const P = part(/Probationary\s+Officers\s*\/?\s*Management\s+Trainees\s*\(\s*PO\s*\/\s*MT\s*\)/i, [[/Probationary/i, "po"], [/Specialist/i, "so"], [/Customer\s+Service|Clerks?/i, "csa"]]); if (!A || !P) return null;
  const N = { po: ["IBPS PO", "IBPS PO", "ibps-po", 1, "ibps po\\b"], so: ["IBPS SO", "IBPS SO", "ibps-so", 0, "ibps so\\b"], csa: ["IBPS Clerk", "IBPS क्लर्क", "ibps-clerk", 1, "ibps (?:clerk|csa)\\b"], o1: ["IBPS RRB Officer Scale 1", "IBPS RRB ऑफ़िसर स्केल 1", "ibps-rrb", 1, "ibps rrb (?:po|officer|scale)"], o2: ["IBPS RRB Officer Scale 2 and 3", "IBPS RRB ऑफ़िसर स्केल 2 और 3", "ibps-rrb", 0, "ibps rrb.*scale.?(?:2|3|ii)"], oa: ["IBPS RRB Office Assistant (Clerk)", "IBPS RRB ऑफ़िस असिस्टेंट (क्लर्क)", "ibps-rrb", 0, "ibps rrb.*(?:clerk|assistant)"] };
  const rows = []; for (const [k, pre, main] of [...P, ...A]) { const [n, h, x, key, re] = N[k]; if (!main) return null; if (pre) rows.push({ n: `${n} prelims ${Y}`, h: `${h} प्रारंभिक परीक्षा ${Y}`, d: pre, re, x, ...(key ? { key: 1 } : {}) }); rows.push({ n: pre ? `${n} main exam ${Y}` : `${n} single exam ${Y}`, h: pre ? `${h} मुख्य परीक्षा ${Y}` : `${h} परीक्षा ${Y}`, d: main, re, x }); if (pre && pre.slice(-10) >= main.slice(0, 10)) return null; }
  if (rows.some((r) => r.d < `${Y}-05-01` || r.d.slice(-10) > `${Y + 1}-04-30`)) return null;
  return { y: `${T[1]}-${T[2]}`, rows: rows.sort((p, q) => p.d.localeCompare(q.d)), d: on ? day(+on[3], +on[2], +on[1]) : "" };
}

/* ---- UPSC and NTA: the calendar we already have, in a newer version ---- */
const letters = (s) => s.replace(/\b(?:[A-Z]\.\s?){2,}/g, (m) => m.replace(/[.\s]/g, "") + " ").replace(/\s+/g, " ").replace(/ (?=[/,])/g, "").trim();
function upsc(text) {
  const s = plain(text), y = (s.match(/programme\s+of\s+examinations.*?-\s*(20\d\d)/i) || [])[1], on = s.match(/as\s+on\s+(\d{1,2})[-./](\d{1,2})[-./](20\d\d)/i); if (!y) return null;
  const L = numbered(s.replace(/\bNote\s*:.*$/i, ""), true); if (L.length < 15) return null; const rows = [], reserved = []; let prev = null;
  for (const t of L) {
    const D = [...t.matchAll(/(\d\d)\.(\d\d)\.(20\d\d)(?:\s*\((\w+)\))?/g)], n = letters(t.replace(/\s*\d\d\.\d\d\.20\d\d.*$/, "").replace(/\s*,\s*(20\d\d)/, " $1").trim()), iso = D.map((m) => day(+m[3], +m[2], +m[1])), len = Number((t.match(/(\d+)\s*DAYS?\b/i) || [])[1]) || 0;
    if (iso.some((d) => !d) || D.some((m, i) => m[4] && WD[new Date(iso[i] + "T00:00:00Z").getUTCDay()] !== m[4].slice(0, 3).toLowerCase())) return null;
    if (/^reserved/i.test(n)) { if (iso.length !== 1) return null; reserved.push(iso[0]); prev = null; continue; }
    if (iso.length === 3) prev = { no: iso[0], last: iso[1], d: iso[2], len }; else if (iso.length === 1) prev = { d: iso[0], len }; else if (iso.length || !prev) return null;
    rows.push({ n, ...prev });
  }
  return { y, rows, reserved, d: on ? day(+on[3], +on[2], +on[1]) : "" };
}
function nta(text) {
  const s = plain(text); if (!/national\s+testing\s+agency/i.test(s) || !/examination\s+calendar/i.test(s)) return null;
  const L = numbered(s.replace(/\bNote\s*:.*$/i, "").replace(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d\s+(?=\d{1,2}\s*(?!Days?\b)[A-Z])/g, " ").replace(/Examination\s+Calendar\s+20\d\d/gi, " ")); if (L.length < 6) return null; const rows = [];
  for (const t of L) {
    const x = t.replace(/\s*\d+\s*Days?\s*(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d\s*)?$/i, ""), days = Number((t.match(/(\d+)\s*Days?\b/i) || [])[1]) || 0; let ok = null;
    for (const m of x.matchAll(/\d+/g)) { const v = take(x.slice(m.index)); if (v && !v.rest && v.v.d) { ok = { n: x.slice(0, m.index).replace(/\s*-\s*/g, " - ").trim(), d: v.v.d }; break; } }
    if (!ok) return null; const sum = ok.d.split(",").reduce((k, p) => { const [a, z = a] = p.split(".."); return k + (Date.parse(z) - Date.parse(a)) / DAY + 1; }, 0); if (days && sum !== days) ok.odd = `${sum} days listed, ${days} counted`; rows.push(ok);
  }
  return { y: "", rows, d: "" };
}
module.exports = { plain, take, numbered, letters, ssc, ibps, upsc, nta };
