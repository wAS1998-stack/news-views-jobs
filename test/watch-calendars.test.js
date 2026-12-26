"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const X = require("../calendar-docs.js"), W = require("../watch-calendars.js"), C = require("../exam-calendar.js"), P = require("../holiday-pages.js"), { EXAMS } = require("../exams.js");
const T = (f) => fs.readFileSync(path.join(__dirname, "fixtures", "calendars", f + ".txt"), "utf8"), D = C.load(), pend = (k) => D.pending.find((p) => p.who[0].startsWith(k)), copy = (o) => JSON.parse(JSON.stringify(o));
const later = (o) => JSON.parse(JSON.stringify(o).replace(/20(2[5-9])/g, (_, y) => `20${Number(y) + 1}`));       // the same calendar a year later
const row = (R, re) => R.rows.find((r) => re.test(r.n));

test("SSC's calendars, all three layouts: every row, months and days", () => {
  const a = X.ssc(T("ssc-2026-27")), b = X.ssc(T("ssc-2025-26")), c = X.ssc(T("ssc-2025-26-revised"));
  assert.deepStrictEqual([a.y, a.rows.length, b.y, b.d, b.rows.length, c.y, c.rows.length], ["2026-27", 12, "2025-26", "2024-12-05", 20, "2025-26", 20]);
  assert.deepStrictEqual([row(a, /CGL/).m, row(a, /CGL/).nm, row(a, /GD/).m, row(a, /GD/).n], ["2026-05..2026-06", "2026-03", "2027-01..2027-03", "SSC GD Constable 2027"]);
  assert.deepStrictEqual([row(b, /CHSL/).no, row(b, /CHSL/).last, row(b, /CHSL/).m], ["2025-05-27", "2025-06-25", "2025-07..2025-08"]); assert.deepStrictEqual([row(c, /CGL/).d, row(c, /Selection Post/).n, row(c, /Selection Post/).d], ["2025-08-13..2025-08-30", "SSC Selection Post Phase XIII, 2025", "2025-07-24..2025-08-04"]);
  assert.strictEqual(row(b, /^ASO/).n, "ASO departmental exam 2024"); assert.match(row(b, /^ASO/).h, /विभागीय परीक्षा 2024$/);
});
test("IBPS, UPSC and NTA: the readers give the dates typed by hand", () => {
  const i = X.ibps(T("ibps-2026-27")), u = X.upsc(T("upsc-2027")), n = X.nta(T("nta-2026-27")), day = (r) => r.d.slice(0, 10);
  assert.deepStrictEqual([i.y, i.d, i.rows.length], ["2026-27", "2026-01-16", 11]); assert.deepStrictEqual([row(i, /^IBPS PO prelims/).d, row(i, /^IBPS PO main/).d, row(i, /Office Assistant.*prelims/).d, row(i, /Office Assistant.*main/).d, row(i, /Scale 2 and 3/).d], ["2026-08-22,2026-08-23", "2026-10-04", "2026-12-06,2026-12-12,2026-12-13", "2027-01-30", "2026-12-20"]);
  assert.deepStrictEqual([u.y, u.d, u.rows.length, u.reserved.length], ["2027", D.bodies.upsc.docs[0].d, 18, D.bodies.upsc.reserved.length]); assert.deepStrictEqual(u.rows.map(day).sort(), D.bodies.upsc.rows.map(day).sort()); assert.deepStrictEqual(u.reserved, D.bodies.upsc.reserved);
  for (const r of u.rows.filter((q) => q.no)) assert.ok(D.bodies.upsc.rows.some((t) => t.d.slice(0, 10) === day(r) && t.no === r.no && t.last === r.last), `${r.n} ${r.no} ${r.last}`);
  for (const r of D.bodies.nta.rows.filter((q) => q.d && !(q.doc > 0))) assert.ok(n.rows.some((q) => W.daysOf(q.d) === W.daysOf(r.d)), `${r.n} ${r.d}`);
});
test("a document that does not fit is refused, never half read", () => {
  const s = T("ssc-2025-26"), i = T("ibps-2026-27"), u = T("upsc-2027");
  assert.strictEqual(X.ssc(s.replace(/\n7\n/, "\n")), null, "a number is missing"); assert.strictEqual(X.ssc(s.replace("(Friday)", "(Monday)")), null, "a wrong weekday"); assert.strictEqual(X.ssc(s.replace(/Combined\s+Graduate[\s\S]*?CBE\)?\s*\*?/, (m) => m + " 1 ")), null);
  assert.strictEqual(X.ssc(s.replace(/STAFF SELECTION COMMISSION/gi, "BEST COACHING")), null); assert.strictEqual(X.ibps(i.replace(/22/, "32")), null); assert.strictEqual(X.upsc(u.replace("(Sunday)", "(Monday)")), null); assert.strictEqual(X.nta("Examination Calendar 2027"), null); for (const f of ["ssc", "ibps", "upsc", "nta"]) assert.strictEqual(X[f](""), null, f);
});
test("every exam page the readers link exists", () => {
  const S = new Set(EXAMS.map((e) => e.slug)); for (const r of [...X.ssc(T("ssc-2026-27")).rows, ...X.ssc(T("ssc-2025-26")).rows, ...X.ibps(T("ibps-2026-27")).rows]) { if (r.x) assert.ok(S.has(r.x), r.x); if (r.re) new RegExp(r.re, "i"); assert.match(r.h, /[\u0900-\u097F]/, r.n); }
});

const feed = (L) => L.map(([t, paper, at]) => `<item><title>${t} - ${paper}</title><pubDate>${new Date(at + "T06:00:00Z").toUTCString()}</pubDate><source url="https://x.in">${paper}</source></item>`).join("");
test("out only when four papers say so within four days", () => {
  const p = pend("SSC"), at = Date.parse("2026-12-26"), say = (t, day = "2027-01-07") => ["A", "B", "C", "D"].map((n) => [t, n, day]);
  assert.deepStrictEqual(W.reported(feed(say("SSC Exam Calendar 2027-28 Released: Check CGL, CHSL Dates")), p, at), { on: "2027-01-07", papers: 4 }); assert.deepStrictEqual(W.reported(feed(say("SSC releases exam calendar for 2027-2028")), p, at), { on: "2027-01-07", papers: 4 });
  for (const t of ["SSC Exam Calendar 2027 Out", "SSC Exam Calendar 2027-28 Expected Soon", "SSC Calendar 2027-28: When will it be released?", "SSC Exam Calendar 2027-28 Not Out Yet", "SSC Exam Calendar 2026-27 Released", "SSC Calendar 2027-28 to be released shortly", "Maharashtra SSC Board Exam Calendar 2027-28 Released", "HSSC Exam Calendar 2027-28 Released", "SSC CGL 2027 Notification Out", "SSC revised exam calendar 2027-28 released"]) assert.strictEqual(W.reported(feed(say(t)), p, at), null, t);
  assert.strictEqual(W.reported(feed(say("SSC Exam Calendar 2027-28 Released").slice(0, 3)), p, at), null, "three papers"); assert.strictEqual(W.reported(feed([...say("SSC Exam Calendar 2027-28 Released").slice(0, 2), ...say("SSC Exam Calendar 2027-28 Released", "2027-01-15").slice(2)]), p, at), null, "too far apart"); assert.strictEqual(W.reported(feed(say("SSC Exam Calendar 2027-28 Released", "2026-12-20")), p, at), null, "before we looked");
  assert.ok(W.reported(feed(say("RRB Exam Calendar 2027 Out: ALP, NTPC, Group D")), pend("RRB"), at)); assert.strictEqual(W.reported(feed(say("IBPS RRB Exam Calendar 2027 Out")), pend("RRB"), at), null); assert.strictEqual(W.reported(feed(say("Mizoram MPSC Exam Calendar 2027 Released")), pend("MPSC"), at), null);
});
const note = (o) => ({ id: "ssc-calendar-2027-28", type: "exam-date", date: "2027-01-08", title: "SSC Exam Calendar 2027-28 Out - Download PDF", org_short: "SSC", organization: "Staff Selection Commission", official_link: "https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Tentative_Calendar_2027_28.pdf", ...o });
test("our own notice counts with an official address and for the right body only", () => {
  const p = pend("SSC"), f = (o) => W.ownNotice(p, [note(o)], p.was[0][1]);
  assert.ok(f({})); assert.strictEqual(f({ official_link: "https://www.freejobalert.com/x" }), null); assert.strictEqual(f({ title: "SSC Exam Calendar 2027-28 Expected Soon" }), null); assert.strictEqual(f({ title: "SSC CGL Exam Date 2027-28 Out" }), null); assert.strictEqual(f({ date: "2026-01-08" }), null); assert.strictEqual(f({ title: "HSSC Exam Calendar 2027-28 Out" }), null);
  const m = pend("MPSC"), g = (org) => W.ownNotice(m, [note({ title: "MPSC Exam Calendar 2027 Out", organization: org, official_link: "https://mpsc.gov.in/a.pdf" })], m.was[0][1]); assert.ok(g("Maharashtra Public Service Commission")); assert.strictEqual(g("Meghalaya Public Service Commission"), null);
});

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const ctx = (T) => ({ esc, SITE: { url: "https://news-views.in", name: "News-Views.in", brand: "News-Views.in" }, IST_DATE: T, adSlot: () => "", ogImage: () => undefined, foot: () => "", breadcrumbLd: () => ({}), faqLd: (f) => ({ f }), head: (o) => `<title>${o.title}</title><meta desc="${o.desc}">` });
const site = (day, watch, updates = []) => { const R = C.build(ctx(day), { jobs: [], updates, watch }), H = Object.fromEntries(R.pages.map((p) => [p.rel, p.html])); return { R, H, t: (k) => text(H[k]) }; };
const full = (S, day) => { for (const [k, h] of Object.entries(S.H)) { const [, a, b] = h.match(/<title>(.*?)<\/title><meta desc="(.*?)">/), x = text(h) + a + b; assert.ok(!/undefined|NaN|\bnull\b|\[object|Invalid/.test(x), `${day} ${k}: ${(x.match(/.{30}(?:undefined|NaN|\bnull\b|\[object|Invalid).{20}/) || [])[0]}`); assert.ok(a.length <= 75, `${a.length} ${a}`); assert.ok(b.length >= 60 && b.length <= 165, `${b.length} ${b}`); } };
const SSC = (() => { const r = later(X.ssc(T("ssc-2026-27"))); return { on: "2027-01-08", read: "2027-01-08", papers: 5, doc: { t: ["Tentative calendar of examinations 2027-28", "परीक्षाओं का संभावित कैलेंडर 2027-28"], d: "", u: note().official_link }, rows: r.rows }; })();
const IBPS = (() => { const r = later(X.ibps(T("ibps-2026-27"))); return { on: "2027-01-16", read: "2027-01-17", papers: 5, doc: { t: ["IBPS tentative calendar 2027-28", "IBPS संभावित कैलेंडर 2027-28"], d: "2027-01-16", u: "https://www.ibps.in/wp-content/uploads/IBPS_CALENDAR_2027-28.pdf" }, rows: r.rows }; })();

test("not out: the page says so with the day of the last look", () => {
  const S = site("2027-01-05", { asked: { "SSC 2027-28": "2027-01-05" } }); full(S, "not out"); assert.match(S.t("exam-calendar/ssc/"), /not published yet, checked on 5 January 2027/); assert.match(S.t("hi/exam-calendar/ssc/"), /अभी जारी नहीं हुआ, 5 जनवरी 2027 को जांचा गया/);
  assert.match(S.t("exam-calendar/bank/"), /checked on 26 December 2026/, "never looked again: the day the calendars were typed"); assert.match(S.t("exam-calendar/"), /Calendars not published yet/); assert.ok(!/New calendars/.test(S.t("exam-calendar/")));
});
test("out, but not read: the page says it is out and links the document or the notice", () => {
  const S = site("2027-01-09", { out: { "SSC 2027-28": { on: "2027-01-08", papers: 5 } }, asked: {} }), h = S.H["exam-calendar/ssc/"]; full(S, "out"); assert.match(text(h), /SSC calendar 2027-28: out, reported on 8 January 2027\./); assert.match(h, /href="https:\/\/ssc\.gov\.in\/"/); assert.ok(!/not published/.test(text(h)));
  const N = site("2027-01-09", {}, [note({})]), n = N.H["exam-calendar/ssc/"]; full(N, "own notice"); assert.match(n, /href="https:\/\/ssc\.gov\.in\/api\/[^"]+Tentative_Calendar_2027_28\.pdf"/); assert.match(n, /href="\/updates\/ssc-calendar-2027-28\/"/); assert.match(N.t("exam-calendar/"), /New calendars Body Calendar Out since SSC 2027&#8209;28 8 January 2027/); assert.match(N.t("exam-calendar/"), /Is the SSC exam calendar 2027-28 out\? Yes\./);
  const U = site("2027-02-01", {}, [note({ id: "uppsc-cal", title: "UPPSC Exam Calendar 2027 Out", organization: "Uttar Pradesh Public Service Commission", org_short: "UPPSC", official_link: "https://uppsc.up.nic.in/cal.pdf", date: "2027-01-30" })]); full(U, "UPPSC"); assert.match(U.H["exam-calendar/"], /href="\/updates\/uppsc-cal\/"/);
});
test("out and read: SSC's exams stand on the page, the box is gone, exam pages get the new date", () => {
  const S = site("2027-01-09", { out: { "SSC 2027-28": SSC } }), t = S.t("exam-calendar/ssc/"), h = S.H["exam-calendar/ssc/"]; full(S, "SSC read"); assert.ok(!/not published yet/.test(t)); assert.match(h, /<title>SSC Exam Calendar 2027-28: /); assert.match(t, /SSC CGL 2027 Tier 1/); assert.match(t, /May–June 2027/); assert.match(t, /Read on 8 January 2027/); assert.match(t, /Is the SSC exam calendar 2027-28 out\? Yes, since 8 January 2027/);
  assert.match(S.t("hi/exam-calendar/ssc/"), /SSC CGL 2027 टियर 1/); assert.strictEqual(S.R.forExam("ssc-cgl").date, "May–June 2027"); assert.ok(!S.R.D.pending.some((p) => p.b === "ssc")); assert.ok(h.includes(note().official_link)); const rows = S.R.D.bodies.ssc.rows; assert.ok(rows.some((r) => /Skill|skill/.test(r.n) && r.doc === 1), "typed rows keep their document"); assert.ok(rows.some((r) => /GD Constable 2027/.test(r.n)) && rows.some((r) => /GD Constable 2028/.test(r.n)));
  const B = site("2027-01-18", { out: { "IBPS 2027-28": IBPS } }), b = B.t("exam-calendar/bank/"); full(B, "IBPS read"); assert.match(b, /IBPS PO prelims 2027/); assert.match(b, /The dates of the previous cycle, for comparison/); assert.match(b, /RBI Grade B Phase 1/); assert.match(b, /Calendar issued 16 Jan/); assert.strictEqual(B.R.forExam("ibps-clerk").next.n, "IBPS Clerk prelims 2027");
});
test("a later notice gives a month the days; another year, tier or exam does not", () => {
  const u = (o) => ({ id: "cgl-date", type: "exam-date", date: "2027-04-20", title: "SSC CGL Tier 1 Exam Date 2027 Out", org_short: "SSC", organization: "Staff Selection Commission", summary: "The SSC CGL Tier 1 examination will be held from 1 June 2027 to 20 June 2027.", ...o }), cgl = (o) => { const R = site("2027-04-21", { out: { "SSC 2027-28": SSC } }, [u(o)]).R; return [R.G.rows.find((r) => /CGL 2027/.test(r.n)), R]; };
  const [x, R] = cgl({}); assert.deepStrictEqual([x.a, x.z, x.up, x.plan[0]], ["2027-06-01", "2027-06-20", "cgl-date", "2027-05"]); assert.match(text(R.pages.find((p) => p.rel === "exam-calendar/ssc/").html), /Planned for May–June 2027/); assert.strictEqual(R.G.rows.filter((r) => r.own).length, 0);
  assert.ok(!cgl({ title: "SSC CGL Tier 2 Exam Date 2027 Out" })[0].days.length); assert.ok(!cgl({ title: "SSC CGL Tier 1 Exam Date 2026 Out" })[0].days.length); assert.ok(!cgl({ title: "SSC CHSL Tier 1 Exam Date 2027 Out" })[0].days.length);
});
test("UPSC and NTA: a new day in a newer document moves the typed exam, and only that one", () => {
  const A = X.upsc(T("upsc-2027")).rows, B = copy(A), k = B.findIndex((r) => /^Combined Medical/.test(r.n)); B[k].d = "2027-08-01"; const M = W.moved(A, B); assert.deepStrictEqual(M.map(([p, q, n]) => [p.d, q.d, n]), [["2027-07-18", "2027-08-01", "Combined Medical Services Examination 2027"]]); assert.deepStrictEqual(W.moved(A, copy(A)), []); assert.strictEqual(W.moved(A, A.slice(0, 8)), null, "half of it gone is no change of dates");
  const b = D.bodies.upsc, watch = { moves: { upsc: { typed: `${b.docs[0].d} ${b.docs[0].u}`, on: "2027-01-12", list: M } } }, S = site("2027-01-12", watch); full(S, "moved"); const m = S.R.D.bodies.upsc.rows.filter((r) => r.by); assert.deepStrictEqual(m.map((r) => [r.n.slice(0, 16), r.d, r.was]), [["Combined Medical", "2027-08-01", "2027-07-18"]]); assert.match(S.t("exam-calendar/upsc/"), /moved from 18 July to 1 August 2027 \(calendar read on 12 January 2027\)/);
  assert.ok(!site("2027-01-12", { moves: { upsc: { ...watch.moves.upsc, typed: "2026-01-01 https://old" } } }).R.D.bodies.upsc.rows.some((r) => r.by), "typed anew since");
});
test("a newer calendar of a typed body is shown with its notice, the same document again is not", () => {
  const u = (o) => [{ id: "hssc-2", type: "exam-date", date: "2027-02-10", title: "HSSC Exam Calendar 2027 Released for April to December", org_short: "HSSC", organization: "Haryana Staff Selection Commission", official_link: "https://hssc.gov.in/file/zz/publicNotice", ...o }], has = (o) => { const S = site("2027-02-11", {}, u(o)); full(S, "newer"); return /Newer calendar: a notice of 10 February 2027/.test(S.t("exam-calendar/hssc/")); };
  assert.ok(has({})); assert.ok(!has({ official_link: D.bodies.hssc.docs[0].u })); assert.ok(!has({ official_link: "https://hssc.gov.in/" })); assert.ok(!has({ title: "HSSC CET Exam Date 2027 Out" })); assert.ok(!has({ title: "OSSC Exam Calendar 2027 Released", org_short: "OSSC", organization: "Odisha Staff Selection Commission" }));
});

const pdf = (s) => Buffer.from("%PDF-" + s), html = (...u) => u.map((x) => `<a href="${x}">Download</a>`).join("");
test("the document: official address, or two sites with the same one, or a reported release; else wait", async () => {
  const p = pend("SSC"), now = later({ t: T("ssc-2026-27") }).t, old = T("ssc-2026-27"), name = "Tentative_Calendar2027_28_08012027.pdf", go = (pages, files, o = {}) => W.document(p, { page: async (u) => { const h = Object.entries(pages).find(([k]) => u.includes(k)); if (!h) throw new Error("HTTP 403"); return h[1]; }, file: async (u) => { if (!(u in files)) throw new Error("HTTP 404"); return pdf(files[u]); }, text: async (b) => b.toString("utf8").slice(5), ...o });
  const e = `https://entri.app/blog/wp-content/${name}`, l = `https://download.oliveboard.in/pdf/SSC-Calendar-2027-28.pdf`;
  let r = await go({ entri: html(e), oliveboard: html(l) }, { [e]: now, [l]: now }); assert.strictEqual(r.rows.length, 12); assert.strictEqual(r.doc.from, "entri.app, oliveboard.in"); assert.strictEqual(r.doc.u, `https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/${name}`);
  r = await go({ entri: html(e) }, { [e]: now }); assert.ok(!r.rows && /waiting for a second/.test(r.log.join())); r = await go({ entri: html(e) }, { [e]: now }, { said: true }); assert.strictEqual(r.rows.length, 12);
  const known = {}; r = await go({ entri: html(e) }, { [e]: old }, { said: true, known }); assert.ok(!r.rows); assert.deepStrictEqual(known, { [e]: "2026-27" });
  r = await go({ entri: html(e), oliveboard: html(l) }, { [e]: now, [l]: now.replace(/May - June 2027|May – June 2027/, "June - July 2027") }, { said: true }); assert.ok(!r.rows && /two different/.test(r.log.join()));
  r = await go({}, { [note().official_link]: now }, { direct: note().official_link }); assert.strictEqual(r.doc.u, note().official_link);
  assert.deepStrictEqual(W.pdfs(`<iframe src="https://docs.google.com/viewer?url=https%3A%2F%2Fa.in%2FExam-Calendar.pdf"></iframe><a href='/x/Holiday.pdf'>x</a>`, "https://a.in/"), ["https://a.in/Exam-Calendar.pdf"]);
});
test("a whole run: looks, finds, remembers, and never asks again once the exams are in", async () => {
  const now = later({ t: T("ssc-2026-27") }).t, e = "https://entri.app/blog/wp-content/Tentative_Calendar2027_28.pdf", asked = []; let rss = "";
  const get = async (u) => { asked.push(u); const b = /news\.google/.test(u) ? (/SSC/.test(u) ? rss : "") : /entri\.app\/blog\/ssc/.test(u) ? html(e) : u === e ? pdf(now) : null; return b === null ? { ok: false, status: 404 } : { ok: true, status: 200, text: async () => String(b), arrayBuffer: async () => Buffer.from(b) }; }, text = async (b) => b.toString("utf8").slice(5), run = (at, S, u = []) => W.main({ now: Date.parse(at), D, W: S, updates: u, save: false, get, text });
  let S = await run("2027-01-07T06:00:00Z", {}); assert.strictEqual(S.asked["SSC 2027-28"], "2027-01-07"); assert.deepStrictEqual(S.out, {}, "one copy and no news: not yet"); let n = asked.length; S = await run("2027-01-07T07:00:00Z", S); assert.strictEqual(asked.length, n, "not twice within three hours"); await run("2027-01-07T22:00:00Z", S); assert.strictEqual(asked.length, n, "not at night");
  rss = feed(["A", "B", "C", "D"].map((p) => ["SSC Exam Calendar 2027-28 Released", p, "2027-01-08"])); S = await run("2027-01-08T10:00:00Z", S); const o = S.out["SSC 2027-28"]; assert.deepStrictEqual([o.on, o.papers, o.rows.length, o.read], ["2027-01-08", 4, 12, "2027-01-08"]);
  n = asked.length; S = await run("2027-01-08T14:00:00Z", S); assert.ok(!asked.slice(n).some((u) => /SSC|ssc/.test(u)), "SSC is done"); assert.ok(asked.slice(n).some((u) => /UPPSC/.test(u))); full(site("2027-01-08", S), "after the run");
  const typed = copy(D); typed.pending = typed.pending.filter((p) => p.b !== "ssc"); S = await W.main({ now: Date.parse("2027-01-12T10:00:00Z"), D: typed, W: S, updates: [], save: false, get, text }); assert.ok(!S.out["SSC 2027-28"], "forgotten once it is typed");
});
