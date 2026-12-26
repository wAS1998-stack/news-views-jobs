#!/usr/bin/env node
"use strict";
/* Watches the board exam date sheets (date-sheet.js) without anyone's work and without AI. Boards change dates after the first
   paper (Chhattisgarh Class 12 because of JEE Main, 22 Dec 2026; one paper in Maharashtra, 19 Nov; CBSE on 30 Dec 2025), and a
   student must not learn an old date from us:
     a changed date sheet   when three newspapers or exam sites report within four days that a board has revised, postponed or
                            rescheduled its exams, or when the board's own list of notices (LISTS) shows a newer paper, the pages of
                            that board and class say so at the top and link the board. Dates are typed only from the board's paper.
     boards still missing   Rajasthan, Jharkhand, Haryana …: the hub says "out" once four papers report it.
   Findings are in data/date-sheet-watch.json; `apply` lays them over data/date-sheets.json at each build. A finding no longer
   counts once the board's paper is typed again (new `on` / `on12`). Runs in update-jobs.yml while exams are still to come. */
const fs = require("fs"), path = require("path"), FILE = path.join(__dirname, "data", "date-sheet-watch.json"), DAY = 864e5;
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } };
const ist = (ms) => new Date(ms + 5.5 * 36e5).toISOString().slice(0, 10);

/** How each board is named in headlines: [English search words, what a headline must say, Hindi search words]. */
const NAMES = { cbse: ["CBSE board exam", /\bcbse\b|सीबीएसई/i, "सीबीएसई बोर्ड परीक्षा"], "up-board": ["UP Board exam", /\bup ?board\b|\bupmsp\b|यूपी बोर्ड/i, "यूपी बोर्ड परीक्षा"], "bihar-board": ["Bihar Board exam", /\bbihar board\b|\bbseb\b|बिहार बोर्ड/i, "बिहार बोर्ड परीक्षा"],
  "mp-board": ["MP Board exam", /\bmp ?board\b|\bmpbse\b|एमपी बोर्ड|मध्य ?प्रदेश.*बोर्ड/i, "एमपी बोर्ड परीक्षा"], "cg-board": ["CGBSE CG Board exam", /\bcg ?board\b|\bcgbse\b|chhattisgarh.*\b(?:board|class|exam)|\bcg बोर्ड|छत्तीसगढ़.*(?:बोर्ड|परीक्षा)|सीजी ?बोर्ड|सीजीबीएसई/i, "छत्तीसगढ़ बोर्ड परीक्षा"],
  icse: ["CISCE ICSE ISC exam", /\bicse\b|\bisc\b|\bcisce\b/i], maharashtra: ["Maharashtra Board SSC HSC exam", /maharashtra.*\b(?:board|ssc|hsc)\b|\bmsbshse\b|\bhsc\b.*maharashtra|महाराष्ट्र.*बोर्ड/i],
  "west-bengal": ["West Bengal Madhyamik HS exam", /madhyamik|\bwbbse\b|\bwbchse\b|west bengal (?:board|class|hs|higher secondary)/i], gujarat: ["Gujarat Board GSEB exam", /gujarat.*\b(?:board|ssc|hsc)\b|\bgse?b\b|\bgshseb\b/i], karnataka: ["Karnataka SSLC 2nd PUC exam", /karnataka.*\b(?:sslc|puc|board)\b|\bkseab\b|\b(?:sslc|2nd puc)\b.*karnataka/i],
  "tamil-nadu": ["Tamil Nadu 10th 12th public exam", /(?:tamil nadu|\btn\b).*\b(?:sslc|public exam|10th|12th|class|board|\+2|plus two)/i], telangana: ["Telangana Inter exam", /(?:telangana|\bts\b|\btg\b).*\binter|\btgbie\b|\btsbie\b/i], andhra: ["AP Inter exam", /(?:andhra|\bap\b).*\binter|\bbieap\b/i] };
const SHEET = /\bdate ?-?sheets?\b|\btime ?-?tables?\b|\broutine\b|\bschedule\b|\bexam(?:ination)?s?\b|\bpapers?\b|डेट ?शीट|टाइम[ -]?टेबल|समय[ -]?सार(?:णी|िणी)|परीक्षा|एग्जाम|पेपर|शेड्यूल/i, PAPER = /\bdate ?-?sheets?\b|\btime ?-?tables?\b|\broutine\b|डेट ?शीट|टाइम[ -]?टेबल|समय[ -]?सार(?:णी|िणी)/i;
const CHANGED = /\brevise[sd]?\b|\brevision\b|\bre-?schedul(?:ed|es)\b|\bpostpone[sd]\b|\bdefer(?:red|s)\b|\bcancel(?:led|s|ed)?\b|\bcorrigendum\b|\bnew (?:exam )?dates?\b|\bchang(?:ed|es)\b|\b(?:shifted|moved)\b|संशोधित|स्थगित|रद्द|(?:तारीख|तिथि|डेट|टाइम|समय|शेड्यूल|कार्यक्रम|परीक्षा|पेपर|एग्जाम).*(?:बदल(?:ी|ीं|ा|े|ाव)(?![ऀ-ॿ])|टल[ीा](?![ऀ-ॿ]))|(?:बदल(?:ी|ीं|ा|े|ाव)(?![ऀ-ॿ])).*(?:तारीख|तिथि|डेट|टाइम|समय|शेड्यूल|कार्यक्रम)/i;
const OUT = /\b(?:out|releas(?:ed|es)|issue[sd]|announce[sd]|publishe[sd]|declare[sd]|live)\b|जारी|घोषित/i;
const HEDGE = /\?|\b(?:likely|expected|may|might|could|soon|demand(?:s|ed)?|seeks?|urge[sd]?|appeal(?:s|ed)?|fake|false|clarif\w*|no change|not (?:been |yet )?(?:changed|postponed|revised|out|released|cancelled)|rumou?rs?|plea|petition|awaited|yet to|to be|when|will|shortly|kab)\b|मांग|फर्जी|अफवाह|कब|जल्द|संभाव|सकत|तैयारी|बदलेग/i;
/** Other exams of the same bodies, other classes, and things that change besides the dates. */
const OTHER = /\b(?:ctet|cuet|neet|jee|net|compartment(?:al)?|supplementary|supply|improvement|half ?-?yearly|pre-?boards?|practicals?|results?|re-?evaluation|(?:class(?:es)?|grade) (?:5|8|9|11|v|viii|ix|xi)(?:th)?|(?:5|8|9|11)th|admit cards?|registration|application|deadline|form|fees?|syllabus|pattern|sample papers?|pre-?final|model exam|teachers?|constable|police|recruitment|cent(?:re|er)s?|grading|marks|rules|middle east|gulf|uae|dubai)\b|कंपार्टमेंट|प्रैक्टिकल|प्रायोगिक|रिजल्ट|भर्ती|अर्धवार्षिक|प्री-?बोर्ड|पैटर्न|नियम|केंद्र|सेंटर|आवेदन|फीस|फॉर्म|सिलेबस|मूल्यांकन|9वीं|11वीं|5वीं|8वीं/i;
const WHY = /\b(?:to )?avoid\w*\b|\bclash\w*\b|\boverlap\w*\b|\b(?:due to|because of|after|over|amid)\b|टकरा|चलते|कारण/i, FOREIGN = /\b(?:jee(?: mains?| advanced)?|neet(?: ug)?|cuet(?: ug)?)\b|जेईई(?: मेन्?स?)?|नीट/gi;
const wrongYear = (t, y) => { const Y = t.match(/\b20\d\d\b/g) || []; return Y.length > 0 && !Y.includes(String(y)); };
const decode = (s) => String(s).replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const items = (xml) => (String(xml).match(/<item>[\s\S]*?<\/item>/g) || []).map((b) => { const pick = (t) => decode((b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || "").trim(); return { t: pick("title").replace(/ - [^-]*$/, ""), paper: pick("source"), at: Date.parse(pick("pubDate")) }; }).filter((x) => x.paper && x.at);
/** The first day on which `need` papers say the same within four days: { on, papers, hits } or null. */
function agree(list, need) {
  const V = [...list].sort((a, b) => a.at - b.at);
  for (const v of V) { const hits = V.filter((w) => w.at >= v.at && w.at - v.at <= 4 * DAY), near = new Set(hits.map((w) => w.paper)); if (near.size >= need) return { on: ist(v.at), papers: near.size, hits }; }
  return null;
}
/** A headline that speaks of this board's written exams of this year, without doubt or question. "… to avoid a JEE Main clash" is about the board. */
const says = (re, y, t) => { const s = WHY.test(t) ? t.replace(FOREIGN, " ") : t; return re.test(s) && SHEET.test(s) && !HEDGE.test(s) && !OTHER.test(s) && !wrongYear(s, y); };
/** Classes a headline names: "10", "12" or both. */
const classes = (t) => { const a = /\b(?:10th|x|matric|ssc|sslc|madhyamik|icse|high school|class(?:es)? 10|class(?:es)? x)\b|\b10\b|10वीं|मैट्रिक|हाई ?स्कूल/i.test(t), b = /\b(?:12th|xii|inter(?:mediate)?|hsc|hs|isc|puc|plus two|\+2|class(?:es)? 12|class(?:es)? xii)\b|\b12\b|12वीं|इंटर/i.test(t); return a === b ? "" : a ? "10" : "12"; };
/** Has the board changed its dates after `from`? { on, papers, c: "10" | "12" | "" for both } */
function changed(xmls, id, y, from, need = 3) {
  const L = [].concat(xmls).flatMap(items).filter((x) => x.at >= from && says(NAMES[id][1], y, x.t) && CHANGED.test(x.t)), v = agree(L, need); if (!v) return null;
  const N = { 10: 0, 12: 0, "": 0 }; for (const x of v.hits) N[classes(x.t)]++; const c = Object.keys(N).find((k) => k && N[k] >= v.hits.length * 0.6);       // one class only when most headlines name just that one
  return { on: v.on, papers: v.papers, c: c || "" };
}
/** Is the date sheet of a missing board out? */
const isOut = (xml, re, y, from, need = 4) => { const v = agree(items(xml).filter((x) => x.at >= from && says(new RegExp(re, "i"), y, x.t) && PAPER.test(x.t) && OUT.test(x.t)), need); return v && { on: v.on, papers: v.papers }; };

/** The boards' own lists of notices that answer our servers: newer papers of this year, as [address, class or ""]. */
const pdfLinks = (html, base) => [...String(html).matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+?\.pdf[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => { try { return [new URL(decode(m[1]).replace(/ /g, "%20"), base).href, decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()]; } catch { return ["", ""]; } }).filter((x) => x[0]);
const LISTS = {
  cbse: { u: "https://www.cbse.gov.in/cbsenew/examination_circular.html", read: (s, y) => pdfLinks(s, "https://www.cbse.gov.in/cbsenew/").filter(([u, t]) => { const x = decodeURIComponent(u) + " " + t; return /date[\s_-]*sheet/i.test(x) && x.includes(y) && !/compart|suppl|second|phase|practical/i.test(x); }).map(([u]) => [u, ""]) },
  // the board's page data (SvelteKit): notices of the February–March exam that carry a time table or a corrigendum to one
  maharashtra: { u: "https://mahahsscboard.in/en/__data.json?x-sveltekit-invalidated=001", read: (s, y) => sveltekit(s).filter((o) => { const t = String(o.Title || ""); return /time ?-?table|corrigendum/i.test(t) && /exam/i.test(t) && t.includes(y) && !/vocational courses \(|tender|form|june|july|oct|nov/i.test(t); }).flatMap((o) => o.files.slice(0, 1).map((u) => [u, /12th|HSC|Higher/i.test(o.Title) ? "12" : "10"])) },
  gujarat: { u: "https://www.gsebeservice.com/", read: (s, y) => pdfLinks(s, "https://www.gsebeservice.com/").filter(([u, t]) => { const x = decodeURIComponent(u) + " " + t; return /time[\s_-]*table/i.test(x) && x.includes(y) && !/practical|suppl|purak|gujcet/i.test(x); }).map(([u]) => [u, ""]) },
};
/** Objects with their files out of a SvelteKit __data.json. */
function sveltekit(s) {
  const out = []; let J; try { J = JSON.parse(s); } catch { return out; }
  for (const n of J.nodes || []) { const A = n && n.data; if (!Array.isArray(A)) continue; const at = (i) => A[i];
    const files = (i, d = 0, S = new Set()) => { const v = at(i); if (d > 6 || S.has(i)) return []; S.add(i); if (typeof v === "string") return /^https?:\S+\.pdf$/i.test(v) ? [v] : []; return v && typeof v === "object" ? Object.values(v).flatMap((k) => (Number.isInteger(k) && k >= 0 ? files(k, d + 1, S) : [])) : []; };
    A.forEach((o, i) => { if (o && typeof o === "object" && !Array.isArray(o) && "Title" in o) { const f = files(i); if (f.length) out.push({ Title: at(o.Title), date: at(o.date), files: f }); } }); }
  return out;
}

const typedOf = (b, c, read) => (c === "12" && b.on12) || b.on || read, same = (u) => { try { return decodeURIComponent(u).split("/").pop().toLowerCase(); } catch { return u; } };
/** The typed date sheets with what was found since. */
function apply(D, W, T) {
  D = JSON.parse(JSON.stringify(D)); W = W || {};
  for (const v of Object.values(D.sheets)) { const c = v.c > 10 ? "12" : "10", n = (W.news || {})[`${v.b}:${c}`]; if (n && n.typed === typedOf(D.boards[v.b], c, D.read)) v.news = { on: n.on, u: n.u || "", by: n.u ? 1 : 0 }; }
  for (const o of D.others) { const f = (W.out || {})[o.id]; if (f && f.on <= T) o.out = { on: f.on }; }
  return D;
}

async function main({ now = Date.now(), W = load(), D = require("./date-sheet.js").load(), save = true, force = process.argv.includes("--all"), get = fetch } = {}) {
  const L = require("./lib.js"), T = ist(now), hour = new Date(now + 5.5 * 36e5).getUTCHours(), log = [], fresh = [], Y = String(D.year), S = { at: "", news: {}, out: {}, seen: {}, ...W };
  const page = async (u) => { const r = await get(u, { headers: { ...L.HDRS }, signal: AbortSignal.timeout(25000), redirect: "follow" }); if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); };
  const news = (q, hl = "en-IN") => page(`https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:8d`)}&hl=${hl}&gl=IN&ceid=IN:${hl.slice(0, 2)}`), last = {}; for (const v of Object.values(D.sheets)) { const d = v.rows[v.rows.length - 1].slice(0, 10); if (!last[v.b] || d > last[v.b]) last[v.b] = d; }
  const open = Object.keys(D.boards).filter((id) => last[id] >= T && NAMES[id]), due = force || !(now - Date.parse(S.at) < 11 * 36e5); if (!open.length || !due || (!force && hour < 7)) return { S, fresh, log: ["not due"] };
  S.at = new Date(now).toISOString(); let bad = 0; const mark = (id, c, v) => { const k = `${id}:${c}`, typed = typedOf(D.boards[id], c, D.read), was = S.news[k]; if (was && was.typed === typed && (was.u || was.on >= v.on)) return; S.news[k] = { ...v, typed }; fresh.push(k); log.push(`${k}: ${v.u ? "newer paper " + v.u : `${v.papers} papers report changed dates since ${v.on}`}`); };
  for (const [k, n] of Object.entries(S.news)) { const [id, c] = k.split(":"); if (!D.boards[id] || n.typed !== typedOf(D.boards[id], c, D.read)) delete S.news[k]; }              // typed again since
  for (const id of open) {
    const b = D.boards[id], from = (c) => Date.parse(typedOf(b, c, D.read)) + 2 * DAY;                                                                                          // the paper itself is in the news on its day
    try { const x = [await news(`${NAMES[id][0]} ${Y} revised time table date sheet`), ...(NAMES[id][2] ? [await news(`${NAMES[id][2]} ${Y} तारीख बदली संशोधित टाइम टेबल`, "hi")] : [])]; for (const c of ["10", "12"]) { const v = changed(x, id, Y, from(c)); if (v && (!v.c || v.c === c)) mark(id, c, { on: v.on, papers: v.papers }); } } catch (e) { bad++; log.push(`${id}: headlines not read (${e.message.slice(0, 50)})`); }
    if (LISTS[id]) try { const P = LISTS[id].read(await page(LISTS[id].u), Y), own = [b.u, b.u12, ...(b.known || [])].filter(Boolean).map(same), old = S.seen[id]; if (!P.length) throw new Error("no time table in the list"); for (const [u, c] of P) if (!own.includes(same(u)) && old && !old.includes(same(u))) for (const k of c ? [c] : ["10", "12"]) mark(id, k, { on: T, papers: 0, u }); S.seen[id] = [...new Set([...(old || []), ...P.map(([u]) => same(u))])].slice(-40); } catch (e) { log.push(`${id}: the board's list was not read (${e.message.slice(0, 50)})`); }
  }
  for (const o of D.others) { if (S.out[o.id]) continue; try { const v = isOut(await news(`${o.n[0].replace(/[()]/g, "")} class 10 12 date sheet ${Y}`), o.re, Y, Date.parse(D.read)); if (v) { S.out[o.id] = v; fresh.push(o.id); log.push(`${o.id}: out since ${v.on} (${v.papers} papers)`); } } catch (e) { bad++; log.push(`${o.id}: headlines not read (${e.message.slice(0, 50)})`); } }
  S.log = log.slice(0, 20); if (save) { fs.writeFileSync(FILE, JSON.stringify(S, null, 1) + "\n"); try { L.logRun("datesheets", { ok: bad < open.length, checked: open.length + D.others.length, fresh, notes: log.slice(0, 6) }); } catch (e) { log.push(e.message); } }
  return { S, fresh, log };
}
module.exports = { FILE, NAMES, LISTS, CHANGED, OUT, PAPER, load, apply, items, agree, says, classes, changed, isOut, sveltekit, typedOf, main };
if (require.main === module) main().then((r) => console.log(`Date sheets: ${r.fresh.length ? "new: " + r.fresh.join(", ") : "nothing new"}${r.log.length ? "\n  " + r.log.join("\n  ") : ""}`)).catch((e) => { console.log("Date sheets not checked: " + e.message); process.exitCode = 0; });
