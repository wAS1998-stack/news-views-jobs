#!/usr/bin/env node
"use strict";
/* Keeps the exam calendar going without anyone's work and without AI:
     calendars not out yet   `pending` in data/exam-calendar.json (SSC 2027-28, IBPS 2027-28, RRB 2027 …). A calendar is out when
                             our own notices bring it with an official link, or when four newspapers or exam sites say so within four
                             days. For SSC and IBPS the document itself is then looked for and read (calendar-docs.js), and its exams
                             go on the page; for the others the page says that it is out and links it.
     calendars we follow     UPSC's and NTA's own documents once a day: an exam that got another day moves on our pages.
   Everything it finds is in data/calendar-watch.json; `apply` puts it over the typed calendars at each build. Once someone types a
   calendar into data/exam-calendar.json, what was found about it here no longer counts. Runs in update-jobs.yml. */
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const DOC = require("./calendar-docs.js");
const FILE = path.join(__dirname, "data", "calendar-watch.json"), DAY = 864e5;
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } };
const keyOf = (p) => `${p.who[0]} ${p.y}`, plus = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10), ist = (ms) => new Date(ms + 5.5 * 36e5).toISOString().slice(0, 10);

/* ---- is it out? ---- */
const CAL = /\bcalend[ae]rs?\b|\bplanner\b|कैलेंडर/i, OUT = /\b(?:out|releas(?:ed|es)|issue[sd]|announce[sd]|publishe[sd]|unveil(?:s|ed)|declare[sd]|live)\b|जारी/i;
const OPEN = /\?|\b(?:soon|expected|likely|not (?:yet )?(?:out|released|announced)|yet to|to be (?:released|announced|out|issued)|to release|will|when|kab|awaited|shortly|revised|postponed|updated?|changed)\b|कब|जल्द/i;
/** The season a headline must name: "2027-28", "2027-2028", "202728" or, for a yearly calendar, 2027. */
const season = (y) => { const [a, z] = String(y).split("-"); return new RegExp(z ? `\\b${a}\\s*[-–—/ ]?\\s*(?:20)?${z}\\b` : `\\b${a}\\b(?!\\s*[-–—/]\\s*(?:20)?\\d\\d\\b)`); };
const about = (p, t) => new RegExp(p.re, "i").test(t) && !(p.not && new RegExp(p.not, "i").test(t)) && CAL.test(t) && season(p.y).test(t);
const decode = (s) => String(s).replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** Headlines that report the calendar as out: { on: the first day, papers } when `need` papers do so within four days, else null. */
function reported(xml, p, from, need = 4) {
  const V = [];
  for (const b of String(xml).match(/<item>[\s\S]*?<\/item>/g) || []) {
    const pick = (t) => decode((b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || "").trim(), paper = pick("source"), t = pick("title").replace(/ - [^-]*$/, ""), at = Date.parse(pick("pubDate"));
    if (paper && at >= from && about(p, t) && OUT.test(t) && !OPEN.test(t)) V.push({ at, paper });
  }
  V.sort((a, b) => a.at - b.at);
  for (const v of V) { const near = new Set(V.filter((w) => w.at >= v.at && w.at - v.at <= 4 * DAY).map((w) => w.paper)); if (near.size >= need) return { on: ist(v.at), papers: near.size }; }
  return null;
}
const OFFICIAL = /^https?:\/\/(?:[^/]+\.)?(?:gov\.in|nic\.in|ibps\.in|edu\.in|ac\.in)\//i, DEEP = /\.pdf(?:$|\?)|\/file\/|\/storage\/|viewpdf|download|\/uploads?\//i;
const linkOf = (u) => [u.official_link, u.link].find((x) => x && OFFICIAL.test(x)) || "";
/** Our own notice that brings the calendar (newest first), with the official address in it. */
const ownNotice = (p, updates, after) => (updates || []).filter((u) => String(u.date || "") > after && about(p, u.title) && !/\?|\b(?:expected|soon|likely|not (?:yet )?(?:out|released))\b/i.test(u.title) && (!p.org || new RegExp(p.org, "i").test(u.organization || "")) && linkOf(u)).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0] || null;

/* ---- what the pages use ---- */
const RIGHT = { ssc: "SSC", bank: "IBPS" };
/** The typed calendars with everything found since. Pending calendars get `out` { on, u, id } or `asked` (the day of the last look). */
function apply(D, W, now) {
  D = JSON.parse(JSON.stringify(D)); W = W || {}; const T = now.today, asked = W.asked || {}, found = W.out || {}, left = [];
  for (const p of D.pending) {
    const k = keyOf(p), n = ownNotice(p, now.updates, p.was[0][1]), f = found[k] && found[k].on > p.was[0][1] ? found[k] : null; p.asked = [asked[k] || D.read, D.read].sort().pop();
    if (!n && !f) { left.push(p); continue; }
    const on = [f && f.on, n && n.date].filter(Boolean).sort()[0], doc = (f && f.doc) || {}, u = doc.u || (n && linkOf(n)) || "", b = D.bodies[p.b];
    if (f && f.rows && f.rows.length && b) {
      b.docs = [{ t: doc.t, d: doc.d || on, u: u || b.site, found: 1 }, ...b.docs]; const same = (r, q) => r.x && r.x === q.x && stageOf(r.n) === stageOf(q.n) && yearOf(r.n) === yearOf(q.n);
      b.rows = [...b.rows.filter((r) => !f.rows.some((q) => same(q, r) && !(r.d && r.d.slice(0, 10) < (doc.d || on)))).map((r) => ({ ...r, doc: (r.doc || 0) + 1 })), ...f.rows]; b.season = p.y; b.read = f.read || on;
      if (b.late) { for (const [q, v] of Object.entries(b.late)) if (q === "plan" && b.plan) b.plan.p = v; else b[q] = v; }
    } else left.push({ ...p, out: { on, u, id: n ? n.id : "" } });
  }
  D.pending = left;
  // UPSC and NTA: the exams that got another day in a newer version of their document
  for (const [slug, m] of Object.entries(W.moves || {})) { const b = D.bodies[slug]; if (!b || m.typed !== typedOf(b)) continue; for (const [was, to, name] of m.list) { const R = b.rows.filter((r) => r.d && daysOf(r.d) === daysOf(was.d)), r = R.length === 1 ? R[0] : R.find((q) => close(q.n, name)); if (!r) continue; r.was = r.d.slice(0, 10); r.d = to.d; if (r.ad) delete r.ad; for (const q of ["no", "last"]) if (r[q] && to[q]) r[q] = to[q]; r.by = [`calendar read on ${dayWord(m.on)}`, `${dayWord(m.on, 1)} को पढ़ा गया कैलेंडर`]; } b.read = m.on; if (m.d) b.docs[0].d = m.d; if (m.u) b.docs[0].u = m.u; }
  // a newer calendar of a body we have typed: shown with its link until it is typed too
  for (const [slug, b] of Object.entries(D.bodies)) {
    const since = b.docs.map((d) => d.d || "").sort().pop() || D.read, urls = new Set(b.docs.map((d) => d.u)), base = plus(since, 3);
    const n = (now.updates || []).filter((u) => String(u.date || "") >= base && String(u.date) <= T && CAL.test(u.title) && /\b202[7-9]\b/.test(u.title) && now.belongs(b, u) && DEEP.test(linkOf(u)) && !urls.has(linkOf(u)) && !D.pending.some((p) => p.b === slug && about(p, u.title))).sort((p, q) => String(q.date).localeCompare(String(p.date)))[0];
    if (n && !(b.docs[0].found && n.date <= plus(b.docs[0].d, 20))) b.newer = { on: n.date, id: n.id };
  }
  return D;
}
/** "2027-03-08,2027-03-09" and "2027-03-08..2027-03-09" are the same days. */
const daysOf = (d) => d.split(",").flatMap((p) => { const [a, z = a] = p.split(".."), L = []; for (let x = a; x <= z; x = plus(x, 1)) L.push(x); return L; }).join();
const yearOf = (n) => (String(n).match(/20\d\d/) || [""])[0], stageOf = (n) => /\bmains?\b|tier.?2/i.test(n) ? "main" : /skill|physical/i.test(n) ? "skill" : "first";
const bag = (s) => new Set(String(s).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w.length > 1 && !/^(?:exam|examination|and|the|of|20\d\d)$/.test(w)));
const close = (a, b) => { const A = bag(a), B = bag(b), n = [...A].filter((w) => B.has(w)).length; return n / Math.max(1, Math.min(A.size, B.size)) >= 0.6; };
const MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], MH = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
const dayWord = (d, hi) => `${Number(d.slice(8))} ${(hi ? MH : MN)[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`, typedOf = (b) => `${b.docs[0].d} ${b.docs[0].u}`;

/* ---- the documents ---- */
/** Pages that link the newest calendar as a PDF (ssc.gov.in itself does not answer our servers), and what to call the document. */
const FIND = {
  SSC: { read: DOC.ssc, pages: ["https://entri.app/blog/ssc-exam-calendar/", "https://www.oliveboard.in/blog/ssc-calendar/", "https://www.practicemock.com/blog/ssc-calendar/"], t: (y) => [`Tentative calendar of examinations ${y}`, `परीक्षाओं का संभावित कैलेंडर ${y}`] },
  IBPS: { read: DOC.ibps, pages: ["https://www.ibps.in/", "https://www.practicemock.com/blog/ibps-calendar/", "https://www.oliveboard.in/blog/ibps-calendar/"], t: (y) => [`IBPS tentative calendar ${y}`, `IBPS संभावित कैलेंडर ${y}`] },
};
const NOTICES = "https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/";
/** PDF addresses on a page that may be the calendar. */
function pdfs(html, base) {
  const out = []; for (const [, a, b] of String(html).matchAll(/(?:href|src|data-src|file)\s*=\s*(?:"([^"]+?\.pdf[^"]*)"|'([^']+?\.pdf[^']*)')/gi)) { let u; try { u = new URL(decode(a || b), base); } catch { continue; } if (/viewer|gview/i.test(u.pathname + u.hostname)) { const q = u.searchParams.get("file") || u.searchParams.get("url"); try { u = new URL(q); } catch { continue; } }
    if (u.protocol === "https:" && /cal(?:e|a)nd|\bcal\b|exam|notice|schedule|tentative/i.test(u.pathname)) out.push(u.href.split("#")[0]); }
  return [...new Set(out)].slice(0, 8);
}
/** The document counts when it lies on the office's own site, when two sites carry the same bytes, or when the papers report it as out.
    direct: the address our own notice gives. */
async function document(p, { page, file, text, known = {}, said = false, direct = "" }) {
  const F = FIND[p.who[0]], C = new Map(), log = []; if (!F) return { log };
  const one = async (q) => { try {
    if (known[q]) return; const b = await file(q); if (b.subarray(0, 5).toString("latin1") !== "%PDF-") { known[q] = "no PDF"; return; }
    const md5 = crypto.createHash("md5").update(b).digest("hex"), c = C.get(md5) || { hosts: new Set(), u: q, md5 }; c.hosts.add(new URL(q).hostname.replace(/^.*?([^.]+\.[^.]+)$/, "$1")); if (OFFICIAL.test(q)) c.u = q; if (!("r" in c)) c.r = F.read(await text(b)); C.set(md5, c);
    if (!c.r || c.r.y !== p.y) known[q] = c.r ? c.r.y : "not readable as this calendar";
  } catch (e) { log.push(`${q.slice(0, 90)}: ${e.message.slice(0, 60)}`); } };
  if (/\.pdf(?:$|\?)/i.test(direct)) await one(direct);
  for (const u of F.pages) { let L = []; try { L = pdfs(await page(u), u); } catch (e) { log.push(`${new URL(u).hostname}: ${e.message.slice(0, 60)}`); } for (const q of L) await one(q); }
  const good = [...C.values()].filter((c) => c.r && c.r.y === p.y), same = (a, b) => JSON.stringify(a.r.rows) === JSON.stringify(b.r.rows);
  for (const c of good) for (const d of good) if (c !== d && same(c, d)) d.hosts.forEach((h) => c.hosts.add(h));
  const c = good.sort((a, b) => OFFICIAL.test(b.u) - OFFICIAL.test(a.u) || b.hosts.size - a.hosts.size)[0]; if (!c) return { log };
  if (good.some((d) => !same(c, d))) { log.push(`${keyOf(p)}: two different documents`); return { log }; }
  if (!OFFICIAL.test(c.u) && c.hosts.size < 2 && !said) { log.push(`${keyOf(p)}: one copy only (${[...c.hosts][0]}), waiting for a second`); return { log }; }
  const name = decodeURIComponent(c.u.split("/").pop().split("?")[0]), u = OFFICIAL.test(c.u) ? c.u : p.who[0] === "SSC" && /^[\w .()-]{4,80}\.pdf$/i.test(name) && !/adda|entri|olive|practice|testbook/i.test(name) ? NOTICES + encodeURIComponent(name) : "";
  return { log, rows: c.r.rows, doc: { t: F.t(p.y), d: c.r.d, u, md5: c.md5, from: [...c.hosts].join(", ") } };
}
/** UPSC and NTA: exams whose day differs between two readings, as [before, after, name]. Null when too much differs to be a change. */
function moved(A, B) {
  const list = [], by = new Map(B.map((r) => [r.n, r])), slim = (r) => ({ d: r.d, ...(r.no ? { no: r.no, last: r.last } : {}) });
  for (const a of A) { const b = by.get(a.n); if (b && b.d !== a.d) list.push([slim(a), slim(b), a.n]); }
  const gone = A.filter((a) => !by.has(a.n)).length; return gone > A.length / 3 || list.length > A.length / 2 ? null : list;
}

/* ---- the run ---- */
let pdfParse = null; try { pdfParse = require("pdf-parse/lib/pdf-parse.js"); } catch { /* installed by the workflow */ }
async function main({ now = Date.now(), D, W = load(), updates, save = true, force = process.argv.includes("--all"), get = fetch, text = async (b) => { if (!pdfParse) throw new Error("no PDF reader"); return (await pdfParse(b)).text; } } = {}) {
  const L = require("./lib.js"), T = ist(now), hour = new Date(now + 5.5 * 36e5).getUTCHours(), log = [], fresh = []; D = D || require("./exam-calendar.js").load(); updates = updates || JSON.parse(fs.readFileSync(path.join(__dirname, "data", "updates.json"), "utf8"));
  const S = { at: "", asked: {}, out: {}, docs: {}, moves: {}, not: {}, log: [], ...W };
  const pull = async (u, ms = 25000) => { const r = await get(u, { headers: { ...L.HDRS }, signal: AbortSignal.timeout(ms), redirect: "follow" }); if (!r.ok) throw new Error("HTTP " + r.status); return r; };
  const page = async (u) => (await pull(u)).text(), file = async (u) => { const b = Buffer.from(await (await pull(u, 40000)).arrayBuffer()); if (b.length > 15e6) throw new Error("too large"); return b; };
  for (const k of Object.keys(S.out)) if (!D.pending.some((p) => keyOf(p) === k)) delete S.out[k];                                        // typed in since
  for (const k of Object.keys(S.asked)) if (!D.pending.some((p) => keyOf(p) === k)) delete S.asked[k];
  const gap = [11, 0, 1, 2].includes(new Date(now).getUTCMonth()) ? 3 : 12, due = force || !(now - Date.parse(S.at) < (gap - 0.3) * 36e5), awake = force || hour >= 7;       // the months in which the calendars come out
  if (due && awake) {
    S.at = new Date(now).toISOString(); let bad = 0;
    for (const p of D.pending) {
      const k = keyOf(p), o = S.out[k]; if (o && (o.rows || !FIND[p.who[0]] || (Date.parse(T) - Date.parse(o.on)) / DAY > 20)) continue;
      const own = ownNotice(p, updates, p.was[0][1]); let v = null, ok = true;
      if (!o) try { v = reported(await page(`https://news.google.com/rss/search?q=${encodeURIComponent(`${p.q || p.who[0]} exam calendar ${p.y} when:10d`)}&hl=en-IN&gl=IN&ceid=IN:en`), p, Date.parse(D.read)); } catch (e) { ok = false; bad++; log.push(`${k}: headlines not read (${e.message.slice(0, 50)})`); }
      const said = !!(o || own || v); let d = { log: [] };
      if (FIND[p.who[0]] && (said || S.looked !== T || force)) { const N = S.not[k] = S.not[k] || {}; d = await document(p, { page, file, text, known: N, said, direct: own ? linkOf(own) : "" }); for (const q of Object.keys(N).slice(0, -60)) delete N[q]; log.push(...d.log); }
      if (d.rows || said) {
        S.out[k] = { on: (o && o.on) || [v && v.on, own && own.date, d.rows && d.doc.d].filter(Boolean).sort()[0] || T, papers: (v && v.papers) || (o && o.papers) || 0, ...(d.rows ? { read: T, doc: d.doc, rows: d.rows } : {}) };
        if (!o || d.rows) { fresh.push(p); log.push(`${k}: out since ${S.out[k].on}${d.rows ? `, ${d.rows.length} exams read from ${d.doc.from}` : ", document not read"}`); }
      } else if (ok) S.asked[k] = T;
    }
    if (S.looked !== T || force) for (const [slug, u] of [["upsc", "https://upsc.gov.in/examination-calendar/"], ["nta", "https://nta.ac.in/Download/Notice/ExamcalendarRevised.pdf"]]) {
      const b = D.bodies[slug]; if (!b) continue; let q = S.docs[slug]; if (q && q.typed !== typedOf(b)) { q = null; delete S.docs[slug]; delete S.moves[slug]; }
      try {
        let a = u; if (slug === "upsc") { const y = String(D.year), H = await page(u), A = [...H.matchAll(/https?:\\?\/\\?\/[^"'\s<>]+?\.pdf/gi)].map((m) => m[0].replace(/\\/g, "")).filter((x) => x.includes(y) && /cal/i.test(x) && !/hin/i.test(x)); if (!A.length) throw new Error("no calendar on the page"); const age = (x) => ((x.match(/uploads\/(20\d\d)\/(\d\d)/) || []).slice(1).join("") + (x.match(/(\d\d)(\d\d)(\d\d)\.pdf$/i) || []).slice(1).reverse().join("")); a = [...new Set(A)].sort((p, q) => age(q).localeCompare(age(p)))[0]; }
        const r = DOC[slug](await text(await file(a))); if (!r || (slug === "upsc" && r.y !== String(D.year))) throw new Error("layout not recognised");
        const rows = r.rows.map(({ n, d, no, last }) => ({ n, d, ...(no ? { no, last } : {}) })); if (!q) { S.docs[slug] = { typed: typedOf(b), rows, on: T }; continue; }
        const M = moved(q.rows, rows); if (!M) { log.push(`${slug}: the document differs too much from the one read on ${q.on}`); continue; }
        const was = JSON.stringify((S.moves[slug] || {}).list || []); if (JSON.stringify(M) === was) continue;
        if (M.length) { S.moves[slug] = { typed: q.typed, on: T, list: M, ...(r.d ? { d: r.d } : {}), ...(slug === "upsc" ? { u: a } : {}) }; fresh.push({ b: slug }); } else delete S.moves[slug]; log.push(`${slug}: ${M.map(([x, y, n]) => `${n}: ${x.d} -> ${y.d}`).join("; ") || "back to the earlier dates"}`);
      } catch (e) { log.push(`${slug}: ${e.message.slice(0, 70)}`); }
    }
    if (!bad) S.looked = T;
  }
  if (log.length) S.log = [...log.map((s) => `${T} ${s}`), ...S.log.filter((s) => !log.some((l) => s === `${T} ${l}`))].slice(0, 40);
  if (save) {
    fs.writeFileSync(FILE, JSON.stringify(S, null, 1) + "\n");
    if (fresh.length) { const site = (L.CONFIG.url || "https://news-views.in").replace(/\/$/, ""); fs.appendFileSync(path.join(L.ROOT, "data", "new-urls.txt"), [...new Set(["", ...fresh.map((p) => p.b).filter(Boolean).map((s) => s + "/")])].flatMap((s) => [`${site}/exam-calendar/${s}`, `${site}/hi/exam-calendar/${s}`]).join("\n") + "\n"); }      // announced with the next build
    const say = due && awake ? `${Object.keys(S.out).length} out, ${Object.keys(S.asked).length} not yet${log.length ? "; " + log.join("; ") : ""}` : `next look after ${S.at}`; console.log("calendars: " + say); if (due && awake) L.logRun("calendars", { ok: !log.some((s) => /not read \(/.test(s)), result: say.slice(0, 600), logLines: 1 });
  }
  return S;
}
module.exports = { FILE, load, apply, daysOf, reported, ownNotice, about, pdfs, document, moved, keyOf, main, RIGHT };
if (require.main === module) main().catch((e) => { console.log("calendars: " + (e.stack || e.message)); });      // never stops the workflow
