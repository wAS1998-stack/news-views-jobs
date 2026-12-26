#!/usr/bin/env node
"use strict";
/* The first fast of Ramzan in India as the newspapers report it once the moon has been looked for (Google News headlines, no AI).
   Asked only from the evening on which the crescent can first be seen until two days after it must be there, and only until three
   or more newspapers name the same day. ramzan.js then writes "began on" and counts the fasts from that day; until then it says
   "expected". Kerala and coastal Karnataka often begin a day earlier: headlines about them do not count for the rest of India.
   File data/ramzan.json: { "1448": { first: "2027-02-09", papers: 5, on: "2027-02-08" } }, by Islamic year. */
const fs = require("fs");
const L = require("./lib.js"), R = require("./ramzan.js");
const FEED = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:3d")}&hl=en-IN&gl=IN&ceid=IN:en`;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], DAY = 864e5;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10), plus = (d, n) => iso(Date.parse(d + "T00:00:00Z") + n * DAY);
const MONTH = /\bram(?:a?z|a?dh?)a+n\b|\bramazan\b|\broza\b|\bfast(?:ing)?\b/i, BEGIN = /begin|start|commence|first (?:roza|fast|day)|sighted|spotted|\bseen\b/i;
const OPEN = /\?|\b(?:will|may|might|likely|expected|expect|when|could|or)\b/i;                      // a forecast or a question
const ABROAD = /\b(?:saudi|uae|dubai|gulf|oman|qatar|kuwait|bahrain|pakistan|bangladesh|nepal|sri lanka|indonesia|malaysia|singapore|australia|turkey|egypt|uk|usa?|america|london|world\w*)\b/i;
const APART = /\b(?:kerala|karnataka|bhatkal|mangal\w+|udupi|malabar|lakshadweep|mahe)\b/i;

/** The dates a headline names, as ISO days of the year. */
function datesIn(t, year) {
  const out = new Set(), put = (m, d) => { const i = MONTHS.indexOf(m.slice(0, 3).toLowerCase()); if (i >= 0 && d >= 1 && d <= 31) out.add(`${year}-${String(i + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`); };
  const M = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
  for (const x of t.matchAll(new RegExp(`\\b${M}[ -]?(\\d{1,2})(?:st|nd|rd|th)?\\b`, "gi"))) put(x[1], Number(x[2]));
  for (const x of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[ -]${M}\\b`, "gi"))) put(x[2], Number(x[1]));
  return out;
}
/** What the headlines say. xml: feeds; days: the first fasts that are possible; from: headlines before this moment do not count.
    { first, papers, against } or null. */
function decided(xml, days, from) {
  const votes = {};
  for (const b of String(xml).match(/<item>[\s\S]*?<\/item>/g) || []) {
    const pick = (t) => L.decodeEntities((b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || "").trim(), paper = pick("source"), t = pick("title").replace(/ - [^-]*$/, ""), at = Date.parse(pick("pubDate"));
    if (!paper || !(at >= from) || !MONTH.test(t) || !BEGIN.test(t) || OPEN.test(t) || ABROAD.test(t) || APART.test(t)) continue;
    const d = [...datesIn(t, days[0].slice(0, 4))].filter((x) => days.includes(x)); if (d.length === 1) (votes[d[0]] = votes[d[0]] || new Set()).add(paper);
  }
  const [a, b] = Object.entries(votes).map(([d, s]) => [d, s.size]).sort((x, y) => y[1] - x[1]);
  return a && a[1] >= 3 && a[1] >= 4 * (b ? b[1] : 0) ? { first: a[0], papers: a[1], against: b ? b[1] : 0 } : null;
}
/** The hours in which it is worth asking: { from, to } in ms, and the days that are possible. */
function windowOf(s) { const first = s.early || s.late; return { from: Date.parse(plus(first, -1) + "T12:30:00Z"), to: Date.parse(plus(s.late, 2) + "T00:00:00Z"), days: [...new Set([s.early, s.late, plus(s.late, 1)].filter(Boolean))] }; }

async function main({ now = Date.now(), known = R.load(), get = fetch, save = true } = {}) {
  const s = R.current(iso(now + 5.5 * 36e5), known), w = windowOf(s); if (s.set || now < w.from || now > w.to) return null;
  let xml = "", bad = "";
  for (const q of ["Ramzan moon sighted India first roza", `Ramadan first roza India ${Number(s.late.slice(8))} ${MONTHS[Number(s.late.slice(5, 7)) - 1]}`])
    try { const r = await get(FEED(q), { headers: { "user-agent": "Mozilla/5.0", accept: "application/rss+xml, text/xml" }, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error("HTTP " + r.status); xml += await r.text(); } catch (e) { bad = e.message; }
  const v = decided(xml, w.days, w.from);
  if (v && save) fs.writeFileSync(R.FILE, JSON.stringify({ ...known, [s.h]: { first: v.first, papers: v.papers, on: iso(now + 5.5 * 36e5) } }, null, 1) + "\n");
  const say = v ? `first fast ${v.first} (${v.papers} newspapers, ${v.against} against)` : `not decided yet${bad ? ` (${bad})` : ""}`;
  console.log("ramzan: " + say); if (save) L.logRun("ramzan", { ok: !bad, result: say, logLines: 1 });
  return v;
}
module.exports = { decided, datesIn, windowOf, main };
if (require.main === module) main().catch((e) => { console.log("ramzan: " + (e.stack || e.message)); });      // never stops the workflow
