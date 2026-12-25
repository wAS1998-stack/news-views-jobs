#!/usr/bin/env node
"use strict";
/* Keeps data/da.json current without any AI call:
     index   the month's CPI-IW from the Labour Bureau's own data feed; if that is late, from StaffNews, which copies the
             press release (the official figure overrides it later). Asked every run from the release day on, else twice a day.
     rates   newly announced DA: the Cabinet's press release in the Press Information Bureau's list of the day, else the
             newspapers' headlines (four or more must report it as decided), else the ministry's order list. Bank DA and IDA
             from StaffNews when it answers (it refuses GitHub's servers), else by the formula. A rate is taken only when
             the announcement and our own calculation from the published index agree; anything else is written to the run
             log and changes nothing.
   A new month or rate also puts the DA pages on the list of pages to publish and announce. */
const fs = require("fs"), path = require("path");
const L = require("./lib.js"), A = require("./da.js");
const { MONTHS, num, key } = A;
const STAFF = "https://www.staffnews.in/wp-json/wp/v2/posts?_fields=id,date,link,title,content&orderby=date&order=desc";
const DOE = "https://doe.gov.in/orders-circulars/27?page=0";
const PIB = "https://www.pib.gov.in/allRel.aspx?reg=3&lang=1", RELEASE = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=";
const PAPERS = `https://news.google.com/rss/search?q=${encodeURIComponent("cabinet approves dearness allowance central government employees when:9d")}&hl=en-IN&gl=IN&ceid=IN:en`;
const M3 = MONTHS.map((m) => m.slice(0, 3).toLowerCase());
const plain = (h) => L.decodeEntities(String(h || "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const posts = (json) => JSON.parse(json).map((p) => ({ date: String(p.date || "").slice(0, 10), link: p.link, title: plain(p.title && p.title.rendered), text: plain(p.content && p.content.rendered) }));

/** Official feed -> { "2026-10": 156.7, … }. A second base year means a new index series: the formulas would be wrong, so stop. */
function parseIndex(json) {
  const rows = (JSON.parse(json).data || {}).rows || [], out = {};
  if (rows.some((r) => String(r[0]) !== "2")) throw new Error("the index feed has a new base year; da.js needs its linking factor");
  for (const [, m, y, v] of rows) { const i = M3.indexOf(String(m).slice(0, 3).toLowerCase()); if (i >= 0 && /^20\d\d$/.test(y) && Number(v) > 100 && Number(v) < 400) out[`${y}-${String(i + 1).padStart(2, "0")}`] = Number(v); }
  return out;
}
/** The same from StaffNews posts. Only the sentence of the press release counts: their tables also hold projected months. */
function parseIndexPosts(list) {
  const mon = MONTHS.join("|"), out = {};
  const R = [new RegExp(`All[- ]India CPI-IW for (?:the month of )?(${mon}),? ?(20\\d\\d) (?:increased|decreased|remained|declined)[^()]{0,60}? (?:stood|standing|stands|stationary|remained) at (\\d{3}(?:\\.\\d)?)(?! ?%)`, "g"),
    new RegExp(`All[- ]India CPI-IW for (?:the month of )?(${mon}),? ?(20\\d\\d) remained (?:stationary |unchanged )?at (\\d{3}(?:\\.\\d)?)`, "g")];
  for (const p of [...list].reverse()) for (const r of R) for (const [, m, y, v] of p.text.matchAll(r)) out[`${y}-${String(MONTHS.indexOf(m) + 1).padStart(2, "0")}`] = Number(v);
  return out;
}
/** Months to add or correct. The next month only, within 5 points of the last one; the official feed may also correct old months. */
function mergeIndex(D, found, official) {
  const done = [];
  if (official) for (const [k, v] of Object.entries(found)) if (D.series[k] !== undefined && D.series[k] !== v && Math.abs(D.series[k] - v) < 5) { done.push(`${k} corrected ${D.series[k]} -> ${v}`); D.series[k] = v; }
  for (let k = key(num(D.last) + 1); found[k] !== undefined; k = key(num(k) + 1)) {
    if (Math.abs(found[k] - D.series[D.last]) > 5) { done.push(`REJECTED ${k} ${found[k]} (last was ${D.series[D.last]})`); break; }
    D.series[k] = found[k]; D.last = k; done.push(`${k} = ${found[k]}`);
  }
  return done;
}

const SKIP = /expected|\b[568]th\b|\bVI{0,2}\b ?(CPC|BPS)|\bXI BPS|railway|variable|minimum wage|industrial|\bIDA\b|gramin|bank|demand|request|pension/i;
const halfOf = (m, y) => { const i = /^\d/.test(m) ? Number(m) : M3.indexOf(m.slice(0, 3).toLowerCase()) + 1; return i === 1 || i === 7 ? `${y}-0${i}` : ""; };
/** Central DA in a post: { start: "2027-01", da: 68, cabinet: true } or null. cur = the rate paid now. */
function centralIn(p, cur) {
  if (!/dearness allowance|\bDA\b/i.test(p.title) || SKIP.test(p.title.replace(/(?:and|to) pensioners?|pensioners? and|dearness relief/gi, ""))) return null;
  const cab = /cabinet/i.test(p.title), when = `${p.title} ${p.text}`;
  const s = when.match(/(?:from|w\.?e\.?f\.?|effective|effect from)[^.@%]{0,12}?0?1(?:st)?[ .](0?1|0?7|jan\w*|jul\w*)[ .,]*(20\d\d)/i) || p.title.match(/effective (?:from )?(jan\w*|jul\w*)[ .,]*(20\d\d)/i);
  if (!s) return null;
  const start = halfOf(s[1], s[2]), t = p.title.match(/@ ?(\d{1,3}) ?%/);
  const o = p.text.match(/existing rates? of (\d{1,3}) ?% to (\d{1,3}) ?% of the basic pay/i), c = p.text.match(/(\d{1,2}) ?(?:%|per ?cent)[^.]{0,40}over the existing rates? of (\d{1,3}) ?(?:%|per ?cent)/i);
  const da = o && Number(o[1]) === cur ? Number(o[2]) : c && Number(c[2]) === cur ? cur + Number(c[1]) : t && Number(t[1]) > cur ? Number(t[1]) : cab && t && Number(t[1]) <= 12 ? cur + Number(t[1]) : 0;
  return start && da > cur && da < cur + 15 ? { start, da, cabinet: cab } : null;
}
/** Number of the Cabinet's release on DA in the Press Information Bureau's list of the day, or "". */
function releaseIn(html) {
  for (const [, id, t] of String(html).matchAll(/href=['"][^'"]*PRID=(\d+)[^'"]*['"][^>]*>([\s\S]*?)<\/a>/g)) if (/cabinet/i.test(t) && /dearness allowance/i.test(t) && /central government/i.test(t)) return id;
  return "";
}
/** What the newspapers report as decided. xml = Google News feed. { date, papers, against } or null; `date` is the Indian day of
    the first report. Only headlines that say the Centre or the Cabinet has approved it count, never a question, a forecast or a state's DA. */
const DECIDED = /\b(?:approve[sd]|clear(?:s|ed)|hike[sd]|raise[sd]|increase[sd]|nod)\b/i, CENTRE = /\b(?:union|modi|centre|central|govt|government|cabinet)\b/i;
const NOT_YET = /\?|\b(?:will|may|might|could|can|likely|expected|expect|soon|when|why|how|demand\w*|skips?|without|wait\w*|proposal|passes)\b/i;
const STATES = /\b(?:Andhra|Telangana|Arunachal|Assam|Bihar|Chhattisgarh|Goa|Gujarat|Haryana|Himachal|Jharkhand|Karnataka|Kerala|Madhya Pradesh|MP|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Punjab|Rajasthan|Sikkim|Tamil ?Nadu|TN|Tripura|Uttar Pradesh|UP|Uttarakhand|Bengal|J&K|Jammu|Kashmir|Ladakh|Delhi|Puducherry|Chandigarh|state|6th|5th|bank|IDA|railway)\b/i;
function papersIn(xml, cur, da) {
  const yes = new Set(), no = new Set(); let first = Infinity;
  for (const b of String(xml).match(/<item>[\s\S]*?<\/item>/g) || []) {
    const pick = (t) => plain((b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1]), paper = pick("source"), t = pick("title").replace(/ - [^-]*$/, ""), at = Date.parse(pick("pubDate"));
    if (!paper || !at || !/\b(?:DA|dearness)\b/i.test(t) || !DECIDED.test(t) || !CENTRE.test(t) || NOT_YET.test(t) || STATES.test(t)) continue;
    const all = (t.match(/\bto (\d{2,3}) ?(?:%|per ?cent|pc)/i) || [])[1], up = (t.replace(/\b(?:to|from) \d{2,3} ?(?:%|per ?cent|pc)/gi, "").match(/(\d{1,2}) ?(?:%|per ?cent|pc)/i) || [])[1];
    if (!all && !up) continue;
    if (all ? Number(all) === da : Number(up) === da - cur) { yes.add(paper); first = Math.min(first, at); } else no.add(paper);
  }
  return yes.size < 4 || no.size * 4 > yes.size ? null : { date: new Date(first + 5.5 * 3600000).toISOString().slice(0, 10), papers: yes.size, against: no.size };
}
/** Bank DA (12th settlement) in a post: { start: "2027-02", da: 33.67, no, date } or null. */
function bankIn(p) {
  if (!/bank/i.test(p.title) || !/\bXII\b|12th/i.test(p.title + p.text.slice(0, 400)) || /\bXI BPS/i.test(p.title)) return null;
  const v = p.text.match(/shall be ([\d.]+) ?% of/i), m = p.text.match(/months? of (\w+)(?:,? 20\d\d)?,? \w+(?:,? 20\d\d)?,? (?:and|&) (\w+),? (20\d\d)/i);
  const i = m ? M3.indexOf(m[1].slice(0, 3).toLowerCase()) + 1 : 0; if (!v || ![2, 5, 8, 11].includes(i)) return null;
  const no = p.text.match(/No\. ?(CIR\/[\w&/.-]+\d)/), d = p.text.match(new RegExp(`(${MONTHS.join("|")}) (\\d{1,2}), (20\\d\\d)`));
  return { start: `${Number(m[3]) - (i === 11 && /^jan/i.test(m[2]) ? 1 : 0)}-${String(i).padStart(2, "0")}`, da: Number(v[1]), no: no && no[1], date: d ? `${d[3]}-${String(MONTHS.indexOf(d[1]) + 1).padStart(2, "0")}-${d[2].padStart(2, "0")}` : p.date };
}
/** IDA of CPSE executives in a post: { start: "2027-01", da: 62.3, s2007, s1997 } or null. */
function idaIn(p) {
  const s = p.title.match(/(?:\bIDA\b|industrial dearness)[\s\S]*?from 01\.(01|04|07|10)\.(20\d\d)/i); if (!s) return null;
  const v = (y) => { const m = p.text.match(new RegExp(`([\\d.]+) ?% for the ${y} pay scale`)); return m ? Number(m[1]) : undefined; };
  const d = p.text.match(new RegExp(`Dated:?(?: the)? ?(\\d{1,2})(?:st|nd|rd|th)? (${MONTHS.join("|")}) (20\\d\\d)`, "i")), n = p.text.match(/Dated:? ?(\d\d)\.(\d\d)\.(20\d\d)/), no = p.text.match(/No\. ?([A-Z]-?\d[\w/()-]+)/);
  return v(2017) === undefined ? null : { start: `${s[2]}-${s[1]}`, da: v(2017), s2007: v(2007), s1997: v(1997), no: no && no[1], date: d ? `${d[3]}-${String(MONTHS.findIndex((m) => m.toLowerCase() === d[2].toLowerCase()) + 1).padStart(2, "0")}-${d[1].padStart(2, "0")}` : n ? `${n[3]}-${n[2]}-${n[1]}` : p.date };
}
/** Takes over announced rates that agree with the index. Returns what changed; disagreements go to notes. */
function mergeRates(D, list, notes = []) {
  const done = [];
  for (const p of [...list].reverse()) {                                     // oldest first
    const cur = D.rates[D.rates.length - 1], c = centralIn(p, cur.da), nx = A.next(D, "central");
    if (c && c.start === nx) {
      const w = A.work(D, "central", nx);
      if (!w.missing.length && w.da === c.da) { D.rates.push({ from: `${nx}-01`, da: c.da, ...(c.cabinet ? { cabinet: p.date } : {}) }); done.push(`DA ${c.da}% from ${nx}`); }
      else notes.push(`not taken: DA ${c.da}% from ${nx} (index gives ${w.exact.toFixed(2)}, months missing ${w.missing.length}) ${p.link}`);
    }
    // the order can arrive before the Cabinet report does
    if (c === null && !cur.cabinet && cur.from >= "2026-07" && /cabinet/i.test(p.title) && /dearness/i.test(p.title)) { const s = p.title.match(/0?1[ .](0?1|0?7|jan\w*|jul\w*)[ .,]*(20\d\d)/i); if (s && halfOf(s[1], s[2]) === cur.from.slice(0, 7)) cur.cabinet = p.date; }
    for (const [kind, x, tol] of [["bank", bankIn(p), 0.011], ["ida", idaIn(p), 0.11]]) {
      if (!x || D[kind][x.start] || x.start !== A.next(D, kind)) continue;
      const w = A.work(D, kind, x.start); if (w.missing.length || Math.abs(w.da - x.da) > tol) { notes.push(`not taken: ${kind} ${x.da}% from ${x.start} (index gives ${w.da}) ${p.link}`); continue; }
      const { start, ...rest } = x; D[kind][start] = JSON.parse(JSON.stringify(rest)); done.push(`${kind} ${x.da}% from ${start}`);
    }
  }
  return done;
}
/** Order number, date and PDF of the latest central rate, from the Department of Expenditure's list. */
function orderIn(html, from) {
  const day = `01.${from.slice(5, 7)}.${from.slice(0, 4)}`;
  for (const row of String(html).split(/<tr\b/i)) {
    if (!row.includes(day) || !/Central Government employees/i.test(row) || /5th|6th|Railway/i.test(row)) continue;
    const no = plain((row.match(/office-memorandum-no-"[^>]*>([\s\S]*?)<\/td>/) || [])[1]).replace(/E\.II/, "E-II"), date = (row.match(/datetime="(\d{4}-\d{2}-\d{2})/) || [])[1], url = (row.match(/href="([^"]+\.pdf)"/i) || [])[1];
    if (no && date && url) return { no, date, url: new URL(url, "https://doe.gov.in").href };
  }
  return null;
}

/** Bank and IDA quarters that began three weeks ago without an announcement seen: the formula (never wrong so far) fills
    them, marked by: "index", so the page moves on. The central rate is never filled in: only the Cabinet sets it. */
function fillQuarters(D, today) {
  const done = [];
  for (const kind of ["bank", "ida"]) for (let q = A.next(D, kind); `${q}-22` <= today; q = A.next(D, kind)) {
    const w = A.work(D, kind, q); if (w.missing.length) break;
    D[kind][q] = { da: w.da, by: "index" }; done.push(`${kind} ${w.da}% from ${q} (by the index)`);
  }
  return done;
}

async function main() {
  const D = A.load(), today = L.todayIST(), force = process.argv.includes("--force");
  let run = {}; try { run = JSON.parse(fs.readFileSync(path.join(L.ROOT, "data", "last-run.json"), "utf8")).da || {}; } catch {}
  const hours = (Date.now() - Date.parse(run.at || 0)) / 3600000, nextM = key(num(D.last) + 1), due = A.releaseOf(D, nextM).date;
  const waiting = ["central", "bank", "ida"].filter((k) => !A.work(D, k, A.next(D, k)).missing.length), last = D.rates[D.rates.length - 1];
  if (!force && today < due && hours < (waiting.length || !last.no ? 2 : 11)) return console.log(`DA: next index ${nextM} due ${due}; nothing to ask yet.`);
  const done = [], notes = [], add = (x) => done.push(...x);
  try { add(mergeIndex(D, parseIndex((await L.fetchText(D.source, 20000)).text), true)); } catch (e) { notes.push("official index feed: " + e.message.slice(0, 200)); }
  if (today >= due && D.last < nextM) try { add(mergeIndex(D, parseIndexPosts(posts((await L.fetchText(`${STAFF}&tags=342&per_page=8`, 20000, { allowProxy: false })).text)), false)); } catch (e) { notes.push("StaffNews index: " + e.message.slice(0, 160)); }
  // the central rate, once every month it needs is published: the Cabinet's own press release, then the newspapers
  const nc = A.next(D, "central"), wc = A.work(D, "central", nc);
  if (!wc.missing.length) {
    try {
      const id = releaseIn((await L.fetchText(PIB, 20000)).text);
      if (id) add(mergeRates(D, [{ date: today, link: RELEASE + id, title: "Cabinet approves Dearness Allowance", text: plain((await L.fetchText(RELEASE + id, 20000)).text) }], notes));
    } catch (e) { notes.push("press bureau: " + e.message.slice(0, 160)); }
    if (A.next(D, "central") === nc) try {
      const r = papersIn((await L.fetchText(PAPERS, 20000, { allowProxy: false })).text, last.da, wc.da);
      if (r) { D.rates.push({ from: `${nc}-01`, da: wc.da, cabinet: r.date }); add([`DA ${wc.da}% from ${nc} (reported by ${r.papers} papers)`]); }
    } catch (e) { notes.push("newspapers: " + e.message.slice(0, 160)); }
  }
  try { add(mergeRates(D, posts((await L.fetchText(`${STAFF}&search=dearness+allowance&per_page=30`, 25000, { allowProxy: false })).text), notes)); } catch (e) { notes.push("StaffNews rates: " + e.message.slice(0, 160)); }
  add(fillQuarters(D, today));
  // The ministry's own list: number, date and PDF of the latest rate. An order for the next rate that no news post told us
  // about is taken after three days, with the rate the index gives (the list has no percentage).
  const cur = D.rates[D.rates.length - 1], nx = A.next(D, "central"), w = A.work(D, "central", nx), clash = notes.some((x) => /^not taken: DA/.test(x));
  if (!cur.no || !w.missing.length) try {
    const html = (await L.fetchText(DOE, 20000)).text, o = cur.no ? null : orderIn(html, cur.from), y = w.missing.length || clash ? null : orderIn(html, `${nx}-01`);
    if (o) { Object.assign(cur, o); done.push(`order ${o.no} of ${o.date}`); }
    if (y && Date.parse(today) - Date.parse(y.date) >= 3 * 86400000) { D.rates.push({ from: `${nx}-01`, da: w.da, ...y }); done.push(`DA ${w.da}% from ${nx} (order ${y.no})`); }
  } catch (e) { notes.push("order list: " + e.message.slice(0, 160)); }
  for (const k of Object.keys(D.series)) if (k > "2026-10" && !D.released[k]) D.released[k] = today;
  const changed = done.filter((x) => !/^REJECTED/.test(x));
  if (changed.length) {
    D.checked = today; A.save(D); A.load();                                   // load() again: throws before a broken file is committed
    fs.appendFileSync(path.join(L.ROOT, "data", "new-urls.txt"), require("./da-pages.js").urls().map((u) => (L.CONFIG.url || "https://news-views.in").replace(/\/$/, "") + u).join("\n") + "\n");
  }
  console.log(`DA: ${done.length ? done.join("; ") : "nothing new"}; latest index ${D.last} ${D.series[D.last]}, next ${key(num(D.last) + 1)}.`);
  for (const n of notes) console.log("DA note: " + n);
  L.logRun("da", { ok: !done.some((x) => /^REJECTED/.test(x)), latest: `${D.last} ${D.series[D.last]}`, changed: done, notes });
}
if (require.main === module) main().catch((e) => { console.log("DA: skipped this run: " + e.message); });
module.exports = { main, parseIndex, parseIndexPosts, mergeIndex, centralIn, releaseIn, papersIn, bankIn, idaIn, mergeRates, fillQuarters, orderIn, posts, plain };
