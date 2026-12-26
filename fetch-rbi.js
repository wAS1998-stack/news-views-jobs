#!/usr/bin/env node
"use strict";
/* Bank holidays as the Reserve Bank of India lists them, into data/holidays/rbi.json (no AI).
   RBI changes its list when a state adds a holiday, moves Eid by a day or closes banks for a poll. holidays.js applies
   those changes to the bank days typed from the state orders, so the pages follow by themselves.
   The matrix is a form that answers one month at a time: a table with one row per RBI office ("•" = holiday, "■" = closing
   of accounts) and a table "Holiday Description | Day". Read a few times a day, only the months that are not over yet,
   and from October on the next year as well.
   File: { read, now: { "2027": { "Patna": "01-26 02-11 …" } }, gone: { … days RBI listed once and dropped … },
           names: { "2027-01-26": "Republic Day" }, changed: { "2027": the day we last saw a change }, wait: { … a doubtful
           answer, see take() … }, log: [ … ] } */
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const L = require("./lib.js");
const PAGE = "https://m.rbi.org.in/scripts/holidaymatrixdisplay.aspx";
const FILE = path.join(L.ROOT, "data", "holidays", "rbi.json");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const HEAD = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36", accept: "text/html", "accept-language": "en-IN,en;q=0.8" };
const pad = (n) => String(n).padStart(2, "0");
const days = (s) => (s ? s.split(" ") : []);
const cell = (h) => L.decodeEntities(h.replace(/<[^>]+>/g, " ")).replace(/[\s ]+/g, " ").trim();

/** One month's answer -> { offices: { Patna: ["26"] }, names: { "26": "Republic Day" } }. Throws when it is not that month's table. */
function parse(html, year, month) {
  const text = html.replace(/<(script|style|select)[\s\S]*?<\/\1>/gi, ""), out = { offices: {}, names: {} };
  for (const t of text.match(/<table[\s\S]*?<\/table>/gi) || []) {
    const rows = [...t.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => cell(c[1]))).filter((r) => r.length);
    if (!rows.length) continue;
    if (rows[0][0] === `${MONTHS[month - 1]} ${year}`) {
      const nums = rows[0].slice(1).map(Number); if (!nums.length || nums.some((n) => !(n >= 1 && n <= 31))) throw new Error("odd header row");
      for (const r of rows.slice(1)) if (r.length === nums.length + 1 && /^[A-Z][A-Za-z ]+$/.test(r[0])) out.offices[r[0]] = nums.filter((_, i) => r[i + 1]).map(pad);
    } else if (/^Holiday Desc/i.test(rows[0][0])) for (const r of rows.slice(1)) if (/^\d{1,2}$/.test(r[1] || "")) out.names[pad(r[1])] = [out.names[pad(r[1])], r[0].replace(/’/g, "'")].filter(Boolean).join("/");
  }
  if (Object.keys(out.offices).length < 25) throw new Error(`no table for ${MONTHS[month - 1]} ${year} (${Object.keys(out.offices).length} offices)`);
  return out;
}

/** Puts one month into the file's data. A day that only moved is taken at once. An answer in which more than five marks
    are simply gone looks like a fault: it is taken when it comes back the same three times in a row. */
function take(S, year, month, found, today) {
  const Y = String(year), M = pad(month), first = !S.now[Y] || !Object.values(S.now[Y]).some((s) => days(s).some((d) => d.startsWith(M))), now = S.now[Y] || (S.now[Y] = {}), gone = S.gone[Y] || (S.gone[Y] = {}), lost = [], fresh = [];
  for (const o of new Set([...Object.keys(now), ...Object.keys(found.offices)])) {
    const had = days(now[o]).filter((d) => d.startsWith(M)), has = (found.offices[o] || []).map((d) => `${M}-${d}`);
    for (const d of had) if (!has.includes(d)) lost.push([o, d]);
    for (const d of has) if (!had.includes(d)) fresh.push([o, d]);
  }
  const key = `${Y}-${M}`, moved = new Set(fresh.map(([o]) => o)), bare = lost.filter(([o]) => !moved.has(o));
  if (bare.length > 5) {
    const print = crypto.createHash("md5").update(JSON.stringify(Object.entries(found.offices).sort())).digest("hex").slice(0, 12), w = S.wait[key];
    S.wait[key] = { print, n: w && w.print === print ? w.n + 1 : 1 };
    if (S.wait[key].n < 3) return `${key}: ${bare.length} marks missing, not taken yet (${S.wait[key].n}. time)`;
  }
  delete S.wait[key];
  for (const o of new Set([...lost, ...fresh].map(([x]) => x))) {
    const rest = days(now[o]).filter((d) => !d.startsWith(M)), has = (found.offices[o] || []).map((d) => `${M}-${d}`), out = lost.filter(([x]) => x === o).map(([, d]) => d);
    now[o] = [...rest, ...has].sort().join(" ");
    gone[o] = [...new Set([...days(gone[o]), ...out])].filter((d) => !has.includes(d)).sort().join(" "); if (!gone[o]) delete gone[o];
  }
  for (const o of Object.keys(found.offices)) if (now[o] === undefined) now[o] = "";
  for (const d of Object.keys(S.names)) if (d.startsWith(`${key}-`)) delete S.names[d];
  for (const [d, n] of Object.entries(found.names)) S.names[`${key}-${d}`] = n;
  if (first || (!lost.length && !fresh.length)) return "";
  S.changed[Y] = today;
  const group = (a) => Object.entries(a.reduce((g, [o, d]) => { (g[d] = g[d] || []).push(o); return g; }, {})).map(([d, o]) => `${d} (${o.length > 4 ? o.length + " offices" : o.join(", ")})`).join(", ");
  return `${today} ${Y}: ${[fresh.length && "added " + group(fresh), lost.length && "removed " + group(lost)].filter(Boolean).join("; ")}`;
}

/** Asks for the months of one year, one after the other. */
async function matrix(year, months, get = fetch) {
  const jar = new Map(), keep = (r) => { for (const c of r.headers.getSetCookie ? r.headers.getSetCookie() : []) { const [k, ...v] = c.split(";")[0].split("="); jar.set(k.trim(), v.join("=")); } };
  const head = () => ({ ...HEAD, ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}) });
  const r0 = await get(PAGE, { headers: head(), signal: AbortSignal.timeout(40000) }); if (!r0.ok) throw new Error("HTTP " + r0.status); keep(r0);
  const form = await r0.text(), hidden = {};
  for (const k of ["__EVENTTARGET", "__EVENTARGUMENT", "__VIEWSTATE", "__VIEWSTATEGENERATOR", "__EVENTVALIDATION"]) hidden[k] = L.decodeEntities((form.match(new RegExp(`id="${k}" value="([^"]*)"`)) || [])[1] || "");
  if (!hidden.__VIEWSTATE) throw new Error("the page has no form");
  const out = [];
  for (const m of months) {
    const r = await get(PAGE, { method: "POST", headers: { ...head(), "content-type": "application/x-www-form-urlencoded", referer: PAGE }, body: new URLSearchParams({ ...hidden, drRegionalOffice: "0", drMonth: String(m), drYear: String(year), btnGo: "GO" }), signal: AbortSignal.timeout(40000) });
    if (!r.ok) throw new Error(`HTTP ${r.status} for month ${m}`); keep(r);
    out.push([m, parse(await r.text(), year, m)]);
    await new Promise((ok) => setTimeout(ok, 600));
  }
  return out;
}

function load() { let S = {}; try { S = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { /* first run */ } return { read: "", now: {}, gone: {}, names: {}, changed: {}, wait: {}, log: [], ...S }; }
async function main({ force = process.argv.includes("--all"), get = fetch, state = load(), today = L.todayIST(), save = true } = {}) {
  const S = state, year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7)), notes = [];
  if (!force && S.read && Date.now() - Date.parse(S.read) < 5 * 3600e3) return S;                         // about four times a day
  const from = (y, m) => Array.from({ length: 13 - m }, (_, i) => m + i), plan = [[year, from(year, month)], ...(month >= 10 ? [[year + 1, from(year + 1, 1)]] : [])];
  let read = 0;
  for (const [y, months] of plan) {
    try { for (const [m, found] of await matrix(y, months, get)) { read++; const s = take(S, y, m, found, today); if (s) notes.push(s); } }
    catch (e) { notes.push(`${y}: not read (${e.message}${e.cause && e.cause.code ? ", " + e.cause.code : ""})`); }
  }
  if (read) S.read = new Date().toISOString();
  for (const k of ["now", "gone", "changed"]) for (const y of Object.keys(S[k])) if (Number(y) < year) delete S[k][y];
  for (const d of Object.keys(S.names)) if (Number(d.slice(0, 4)) < year) delete S.names[d];
  S.log = [...notes.filter((n) => /added|removed/.test(n)), ...S.log].slice(0, 40);
  if (save) {
    if (read) fs.writeFileSync(FILE, JSON.stringify(S, null, 1) + "\n");
    for (const n of notes) console.log("rbi: " + n);
    L.logRun("rbi", { ok: read > 0, months: read, notes, logLines: notes.length + 1 });
  }
  return S;
}
module.exports = { parse, take, matrix, main, FILE };
if (require.main === module) main().catch((e) => { console.log("rbi: " + (e.stack || e.message)); });      // never stops the workflow
