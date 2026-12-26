#!/usr/bin/env node
"use strict";
/* Trading holidays of the stock exchanges, from the National Stock Exchange's own site into data/holidays/market.json
   (no AI). BSE closes on the same days. Read about four times a day:
   1. the list behind NSE's "Holidays" page (JSON), which also carries days added later, such as a polling day in Mumbai;
   2. the titles of its new circulars: next year's list (December), a sudden holiday, a live session on a Saturday or
      Sunday (Union Budget 2026) and Muhurat trading; the PDFs of these are read as well.
   File: { read, at, circ, years: { "2027": { eq, cd, st: { "2027-01-26": "Republic Day" }, com: { "…": ["Holi", "c", "o"] },
           docs: { eq: ["NSE/CMTR/78111", "2026-12-22", url] }, more: { day added later: [on, url] }, less: { day dropped: [name, on] } } },
           special: { "2026-11-08": { k: "muhurat", from: "14:20", to: "15:30", u, on } }, wait: { … }, log: [ … ] }
   eq = shares, futures and options; cd = currency and debt; com = commodities (morning, evening; o open, c closed);
   st = settlement (days on which money and shares do not move). Days on a Saturday or Sunday are in the lists too. */
const fs = require("fs"), path = require("path");
const FILE = path.join(__dirname, "data", "holidays", "market.json");
const HEAD = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "accept-language": "en-IN,en;q=0.9" };
const API = "https://www.nseindia.com/api/", MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
let pdfParse = null; try { pdfParse = require("pdf-parse/lib/pdf-parse.js"); } catch { /* installed by the workflow */ }
const pad = (n) => String(n).padStart(2, "0"), dow = (d) => new Date(d + "T00:00:00Z").getUTCDay(), plus = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const load = (f = FILE) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return { read: "", at: 0, circ: "", years: {}, special: {}, wait: {}, log: [] }; } };
const flat = (s) => String(s || "").replace(/\s+/g, " ").trim();
/** "January 26,2027", "26-Jan-27", "26-Jan-2027" -> 2027-01-26; "" when it is no date. */
function iso(s) {
  const a = /^([A-Z][a-z]+) (\d{1,2}), ?(20\d\d)$/.exec(s) || [], b = /^(\d{1,2})-([A-Z][a-z]{2})-(?:20)?(\d\d)$/.exec(s) || [];
  const m = MON.indexOf(String(a[1] || b[2] || "").slice(0, 3).toLowerCase()), d = m < 0 ? "" : `${a[3] || "20" + b[3]}-${pad(m + 1)}-${pad(a[2] || b[1])}`;
  return d && !Number.isNaN(Date.parse(d)) && new Date(d + "T00:00:00Z").toISOString().startsWith(d) ? d : "";
}
const DATE = "(?:[A-Z][a-z]+ \\d{1,2}, ?20\\d\\d|\\d{1,2}-[A-Z][a-z]{2}-\\d\\d)", DOW = `(?:${DAYS.join("|")})`;
/** The table of a yearly circular -> { year, days: { date: name or [name, morning, evening] } }. Null unless every serial
    number follows the one before it, every weekday fits its date and all dates lie in the year of the title. */
function parseList(text) {
  const t = flat(text), year = (/calend[ea]r year (20\d\d)/i.exec(t) || [])[1], days = {}; let no = 0, twice = 0, n = 0;
  if (!year) return null;
  const re = new RegExp(`(?:^| )(\\d{1,2}) (${DATE}) (${DOW}) (.+?)(?= \\d{1,2} ${DATE} ${DOW}| \\*Muhurat| The holidays falling| For and on behalf| National Stock Exchange of India| NSE Clearing Limited|$)`, "g");
  for (const [, serial, date, day, rest] of t.matchAll(re)) {
    const d = iso(date), s = /^(.*?) (Open|Closed) (Open|Closed)$/.exec(rest), name = (s ? s[1] : rest).replace(/\*+$/, "").trim();
    if (Number(serial) === 1 && no) { twice++; no = 0; }
    if (!d || !d.startsWith(year) || DAYS[dow(d)] !== day || Number(serial) !== ++no || twice > 1 || !name || name.length > 90 || days[d]) return null;
    days[d] = s ? [name, s[2][0].toLowerCase(), s[3][0].toLowerCase()] : name; n++;
  }
  return n >= 12 && twice === 1 ? { year, days } : null;
}
/** The day and the hours of Muhurat trading. money: the circular for currencies, a table of two lines; shares: the one for
    shares, which has to name the same day and both times. */
function parseMuhurat(money, shares) {
  const a = flat(money), b = flat(shares), day = (t) => iso((/held on [A-Z][a-z]+ ?, ([A-Z][a-z]+ \d{1,2}, ?20\d\d) on account of Muhurat/i.exec(t) || [])[1] || "");
  const d = day(a), from = (/Normal Market open(?: time)? (\d\d:\d\d)/i.exec(a) || [])[1], to = (/Normal Market close(?: time)? (\d\d:\d\d)/i.exec(a) || [])[1];
  if (!d || d !== day(b)) return null;
  return from && to && from < to && from >= "09:00" && to <= "22:00" && b.includes(from) && b.includes(to) ? { d, from, to } : { d };
}
/** NSE's two JSON lists -> { "2026": { eq, cd, com, st, odd } }. odd: dates whose weekday does not fit; they change nothing. */
function parseFeed(trading, clearing) {
  const Y = {}, put = (key, rows) => { for (const r of rows || []) {
    const d = iso(String(r.tradingDate || "")), n = flat(r.description).replace(/\*+$/, ""); if (!d || !n) throw new Error(`odd row ${JSON.stringify(r).slice(0, 120)}`);
    const o = Y[d.slice(0, 4)] = Y[d.slice(0, 4)] || { eq: {}, cd: {}, com: {}, st: {}, odd: {} }, s = (x) => (/^open/i.test(x || "") ? "o" : "c");
    if (DAYS[dow(d)] !== r.weekDay) o.odd[d] = 1; else o[key][d] = key === "com" ? [n, s(r.morning_session), s(r.evening_session)] : n;
  } };
  put("eq", trading.CM); put("cd", trading.CD); put("com", trading.COM); put("st", (clearing || {}).CM);
  for (const y of Object.keys(Y)) if (Object.keys(Y[y].eq).length < 8) delete Y[y];                     // a few stray rows are no list
  if (!Object.keys(Y).length) throw new Error("no list in the answer");
  return Y;
}
const LIST = { eq: "shares", cd: "currency", com: "commodities", st: "settlement" }, nameOf = (v) => (Array.isArray(v) ? v[0] : v);
/** Puts NSE's present list over ours. A new day counts at once, a day that is gone only when it is missing three times. */
function take(M, found, T) {
  const say = [];
  for (const [y, F] of Object.entries(found)) {
    if (y < T.slice(0, 4)) continue;
    const O = M.years[y] || (M.years[y] = { eq: {}, cd: {}, com: {}, st: {}, docs: {}, more: {}, less: {} }), fresh = !Object.keys(O.eq).length;
    for (const k of Object.keys(LIST)) {
      if (Object.keys(F[k]).length < 8) continue;
      for (const [d, v] of Object.entries(F[k])) {
        delete M.wait[`${k} ${d}`]; const old = O[k][d], turn = Array.isArray(v) && old && (old[1] !== v[1] || old[2] !== v[2]); if (old && !turn) continue;
        O[k][d] = v; if (fresh) continue; delete O.less[d]; if (k === "eq" && dow(d) % 6 && !O.more[d]) O.more[d] = [T, ""];
        say.push(`${LIST[k]} ${turn ? "sessions changed" : "added"} ${d} ${nameOf(v)}`);
      }
      for (const [d, v] of Object.entries(O[k])) if (!F[k][d] && !(F.odd || {})[d] && d >= T) {
        const w = `${k} ${d}`; M.wait[w] = (M.wait[w] || 0) + 1; if (M.wait[w] < 3) continue;
        delete M.wait[w]; delete O[k][d]; if (k === "eq" && dow(d) % 6) { O.less[d] = [nameOf(v), T]; delete O.more[d]; } say.push(`${LIST[k]} removed ${d} ${nameOf(v)}`);
      }
    }
    if (fresh) say.push(`list for ${y} taken from the holiday page`);
  }
  return say;
}
const KIND = [["eq", /^Capital Market/i], ["cd", /^Currency/i], ["com", /^Commodity/i]];
/** What the titles of new circulars tell. file(url) gives the text of a PDF. */
async function circulars(M, rows, T, file) {
  const say = [], L = rows.map((r) => ({ on: String(r.cirDate || "").replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3"), dep: String(r.circDepartment || ""), s: flat(r.sub), no: String(r.circDisplayNo || ""), u: String(r.circFilelink || "").replace("nsearchives.nseindia.in", "nsearchives.nseindia.com") })).filter((r) => /^https:\/\/nsearchives\.nseindia\.com\//.test(r.u));
  const inTry = async (what, f) => { try { await f(); } catch (e) { say.push(`${what}: ${String(e.message).slice(0, 80)}`); } };
  for (const r of L) {                                                                                    // next year's lists
    const y = (/^(?:trading holidays for the|CM - settlement holidays for the) calend[ea]r year (20\d\d)$/i.exec(r.s) || [])[1]; if (!y || y < T.slice(0, 4) || !/\.pdf$/i.test(r.u)) continue;
    const k = /settlement/i.test(r.s) ? "st" : (KIND.find(([, re]) => re.test(r.dep)) || [])[0], O = M.years[y] || {}; if (!k || (O.docs || {})[k]) continue;
    await inTry(`list ${y} ${k}`, async () => {
      const p = parseList(await file(r.u)); if (!p || p.year !== y) throw new Error("the PDF does not read as a list");
      const N = M.years[y] || (M.years[y] = { eq: {}, cd: {}, com: {}, st: {}, docs: {}, more: {}, less: {} });
      N[k] = p.days; N.docs[k] = [r.no || r.u.replace(/^.*\/([A-Z]+)(\d+)\.pdf$/, "NSE/$1/$2"), r.on, r.u]; say.push(`list for ${y}: ${LIST[k]}, ${Object.keys(p.days).length} days (${r.u.split("/").pop()})`);
    });
  }
  for (const r of L.filter((x) => KIND[0][1].test(x.dep))) {
    let m = /^trading holiday (?:\([^)]*\) )?on (?:[A-Z][a-z]+day,? )?([A-Z][a-z]+ \d{1,2}, ?20\d\d)(?: on account of (.+?))?(?: in capital market segment)?$/i.exec(r.s), d = m && iso(m[1]), O = d && M.years[d.slice(0, 4)];
    if (O && d >= T && dow(d) % 6) { if (!O.eq[d]) { O.eq[d] = m[2] || "Trading holiday"; delete O.less[d]; say.push(`shares added ${d} ${O.eq[d]} (circular)`); } if (!(O.more[d] || [])[1]) O.more[d] = [r.on, r.u]; }
    m = /^(?:special )?live trading session on (?:[A-Z][a-z]+day,? )?([A-Z][a-z]+ \d{1,2}, ?20\d\d)(?:\W+(.+))?$/i.exec(r.s); d = m && iso(m[1]);
    if (d && d >= T && dow(d) % 6 === 0 && !M.special[d]) { M.special[d] = { k: "live", why: m[2] || "", u: r.u, on: r.on }; say.push(`live session on ${d}`); }
  }
  const mu = (re) => L.filter((x) => re.test(x.dep) && /^muhurat tradin/i.test(x.s) && /\.pdf$/i.test(x.u)).sort((a, b) => b.on.localeCompare(a.on))[0], eq = mu(KIND[0][1]), cd = mu(KIND[1][1]);
  if (eq && !Object.values(M.special).some((x) => x.u === eq.u && x.from)) await inTry("Muhurat", async () => {
    const p = parseMuhurat(cd ? await file(cd.u) : "", await file(eq.u)); if (!p || p.d < T) throw new Error("the circulars do not name the same day");
    M.special[p.d] = { k: "muhurat", ...(p.from ? { from: p.from, to: p.to } : {}), u: eq.u, on: eq.on }; say.push(`Muhurat trading ${p.d} ${p.from || "?"}-${p.to || "?"}`);
  });
  return say;
}

async function main({ now = Date.now(), M = load(), save = true, force = process.argv.includes("--all"), get = fetch, text = async (b) => { if (!pdfParse) throw new Error("no PDF reader"); return (await pdfParse(b)).text; } } = {}) {
  const T = new Date(now + 198e5).toISOString().slice(0, 10), out = { at: new Date(now).toISOString().slice(0, 16) }, say = [];
  if (!force && now - (M.at || 0) < 5 * 36e5) return { ...out, status: `read ${Math.round((now - M.at) / 36e5)} h ago` };
  const ask = async (u) => { const r = await get(u, { headers: HEAD, signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; }, json = async (u) => (await ask(API + u)).json(), notes = [];
  try { say.push(...take(M, parseFeed(await json("holiday-master?type=trading"), await json("holiday-master?type=clearing")), T)); M.read = T; } catch (e) { notes.push("list: " + String(e.message).slice(0, 100)); }
  try {
    const dmy = (d) => d.split("-").reverse().join("-"), from = M.circ && M.circ > plus(T, -40) ? plus(M.circ, -2) : plus(T, -12);
    const r = await json(`circulars?fromDate=${dmy(from)}&toDate=${dmy(T)}`); if (!Array.isArray(r.data)) throw new Error("no titles in the answer");
    const c = await circulars(M, r.data, T, async (u) => text(Buffer.from(await (await ask(u)).arrayBuffer()))); notes.push(...c.filter((x) => /^(?:list \d|Muhurat:)/.test(x))); say.push(...c.filter((x) => !/^(?:list \d|Muhurat:)/.test(x)));
    if (!notes.some((x) => /^(?:list \d|Muhurat:)/.test(x))) M.circ = T;                                  // a PDF that failed is asked for again
  } catch (e) { notes.push("circulars: " + String(e.message).slice(0, 100)); }
  M.at = now; M.log = [...say.map((s) => `${T} ${s}`), ...(M.log || [])].slice(0, 40);
  for (const w of Object.keys(M.wait)) if (w.slice(-10) < T) delete M.wait[w];
  if (save) write(M);
  return { ...out, status: notes.length === 2 || !M.read ? "failed" : "ok", ...(say.length ? { changes: say } : {}), ...(notes.length ? { notes } : {}) };
}
/** One line per list, so that a change is easy to see in git. */
function write(M, f = FILE) {
  const sort = (o) => Object.fromEntries(Object.entries(o || {}).sort(([a], [b]) => a.localeCompare(b))), j = JSON.stringify;
  const year = (o) => `{\n${["eq", "cd", "com", "st", "docs", "more", "less"].map((k) => `   ${j(k)}: ${j(k === "docs" ? o[k] : sort(o[k]))}`).join(",\n")} }`;
  fs.writeFileSync(f, `{ "read": ${j(M.read)}, "at": ${M.at}, "circ": ${j(M.circ)},\n "years": {\n  ${Object.entries(sort(M.years)).map(([y, o]) => `${j(y)}: ${year(o)}`).join(",\n  ")} },\n "special": ${j(sort(M.special))},\n "wait": ${j(M.wait)},\n "log": ${j(M.log, null, 1)} }\n`);
}
module.exports = { main, load, write, parseList, parseMuhurat, parseFeed, take, circulars, iso, FILE };

if (require.main === module) {
  main().catch((e) => ({ status: "failed", notes: [String(e.message).slice(0, 160)] })).then((r) => {                 // never stops the workflow
    console.log("market: " + JSON.stringify(r)); require("./lib.js").logRun("market", { ok: r.status !== "failed", ...r, logLines: 1 });
  });
}
