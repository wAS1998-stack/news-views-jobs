"use strict";
const test = require("node:test"), assert = require("node:assert"), vm = require("vm");
const C = require("../exam-calendar.js"), E = require("../exam-dates.js"), H = require("../holidays.js"), P = require("../holiday-pages.js");
const D = C.load(), B = D.bodies, iso = /^20\d\d-\d\d-\d\d$/, real = (d) => iso.test(d) && new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ctx = (T) => ({ esc, SITE: { url: "https://news-views.in", name: "News-Views.in", brand: "News-Views.in" }, IST_DATE: T, adSlot: () => "", ogImage: () => undefined, foot: () => "", breadcrumbLd: () => ({}), faqLd: (f) => ({ f }), head: (o) => `<title>${o.title}</title><meta desc="${o.desc}">` });
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("the typed calendars: real days in order, forms close before the exam, names in both languages", () => {
  for (const [k, b] of Object.entries(B)) {
    assert.ok(["central", "state", "entrance"].includes(b.g), k); assert.ok(b.n.length === 2 && b.full.length === 2, k); new RegExp(b.o, "i"); if (b.ot) new RegExp(b.ot, "i");
    for (const d of b.docs) { assert.match(d.u, /^https:\/\//, k); assert.ok(d.t[0], k); if (d.d) assert.ok(real(d.d) && d.d <= D.read, `${k} ${d.d}`); }
    const ids = new Set();
    for (const r of b.rows) {
      const w = `${k}: ${r.n}`; assert.ok(r.n && (r.d || r.m) && !(r.d && r.m), w); if (b.hi) { assert.match(r.h || "", /[\u0900-\u097F]|NEET|GATE|CUET|CMAT|JEE|SHRESHTA/, w); if (r.s) assert.ok(r.s[1], w); }
      if (r.d) { let last = "2026-11-30"; for (const p of r.d.split(",")) { const [a, z = a] = p.split(".."); assert.ok(real(a) && real(z) && a <= z && a > last, `${w} ${p}`); last = z; } assert.ok(last < "2028-03-01", w); }
      if (r.m) for (const m of r.m.split("..")) assert.match(m, /^202[678]-(0[1-9]|1[0-2])$/, w);
      if (r.no) assert.ok(real(r.no) && (!r.last || (real(r.last) && r.no < r.last)) && (!r.d || (r.last || r.no) < r.d.slice(0, 10)), w); if (r.ad) assert.ok(real(r.ad) && r.ad < r.d.slice(0, 10), w); if (r.was) assert.ok(real(r.was), w); if (r.re) new RegExp(r.re, "i");
      const x = C.shape(k, b, r); assert.ok(!ids.has(x.id + x.a), `${w} twice`); ids.add(x.id + x.a);
    }
  }
  for (const p of D.pending) for (const [y, d] of p.was) assert.ok(y && real(d) && d < D.read, p.who[0]);
});
test("weekdays: big written exams stand on the day the calendars print", () => {
  const day = (k, re) => { const r = B[k].rows.find((q) => re.test(q.n)); return `${r.d.slice(0, 10)} ${H.DAYS.en[H.dow(r.d.slice(0, 10))]}`; };
  assert.strictEqual(day("upsc", /^Civil Services \(Prelim/), "2027-05-23 Sunday"); assert.strictEqual(day("upsc", /^NDA and NA Examination \(I\)/), "2027-04-11 Sunday"); assert.strictEqual(day("upsc", /^Civil Services \(Main/), "2027-08-20 Friday");
  assert.strictEqual(day("nta", /^NEET/), "2027-05-02 Sunday"); assert.strictEqual(day("mppsc", /^State Service and State Forest/), "2027-02-07 Sunday"); assert.strictEqual(day("bpsc", /^72nd/), "2027-01-17 Sunday"); assert.strictEqual(day("tnpsc", /^Group 4/), "2027-12-11 Saturday");
});
test("dates are read only where a notice says that the exam is held then", () => {
  const yes = [["The written exam will be held on 4 and 5 January 2027 at Guwahati.", [["2027-01-04", "2027-01-04"], ["2027-01-05", "2027-01-05"]]], ["the exam will be held on 03/01/2027 and 04/01/2027 in four shifts.", [["2027-01-03", "2027-01-03"], ["2027-01-04", "2027-01-04"]]],
    ["The combined Subject Knowledge Test (SKT) for all three posts will be held on 21.01.2027 (Thursday)", [["2027-01-21", "2027-01-21"]]], ["The preliminary examination for the Junior Assistant posts is scheduled between December 4, 2026, and January 1, 2027.", [["2026-12-04", "2027-01-01"]]],
    ["The CBT is scheduled from 28 December to 15 January 2027.", [["2026-12-28", "2027-01-15"]]], ["Paper-I of the T-TET 2026 will be held on 06.02.2027", [["2027-02-06", "2027-02-06"]]]];
  for (const [s, days] of yes) assert.deepStrictEqual(E.examDays(s, "2026-12-01"), days, s);
  for (const s of ["The admit card for the written exam will be released on 4 January 2027.", "The interview will be held on 4 January 2027.", "The typing test is scheduled for 07.12.2026 at 10:00 AM", "Applications for the exam open on 4 January 2027.", "The notice is No. 55/2025/372 dated 19-09-2026", "The exam was held on 4 January 2020.", "The skill test will be held on 3 January 2027.", "The exam will be held in January 2027."]) assert.strictEqual(E.examDays(s, "2026-12-01"), null, s);
  assert.strictEqual(E.examName("PSSSB JE Mechanical Exam Date 2026 Out - Check Exam Schedule"), "PSSSB JE Mechanical"); assert.strictEqual(E.examName("J&K Bank PO Admit Card 2026 Out - Download Prelims Call Letter"), "J&K Bank PO prelims");
});
const DEMO = { year: 2027, read: "2026-12-26", pending: [], bodies: { x: { g: "state", o: "XPSC", n: ["XPSC", "XPSC"], full: ["X Commission", "X आयोग"], docs: [{ t: ["Calendar", ""], d: "2026-12-01", u: "https://x.gov.in/" }], rows: [{ n: "State Service Prelims 2027", d: "2027-02-07", re: "state service.*prelim" }, { n: "Junior Engineer main exam", d: "2027-03-14" }] } } };
const upd = (o) => ({ id: "u-" + Math.abs(JSON.stringify(o).length), type: "exam-date", date: "2026-12-20", org_short: "XPSC", organization: "X Commission", ...o });
test("a later notice moves an exam; an older one, another exam or a wrong stage does not", () => {
  const go = (u, jobs = []) => C.gather(JSON.parse(JSON.stringify(DEMO)), { today: "2026-12-26", updates: u, jobs }), pre = (G) => G.rows.find((r) => /^State Service/.test(r.n));
  let G = go([upd({ id: "new-date", title: "XPSC State Service Prelims Exam Date 2027 Revised", summary: "The State Service preliminary examination will now be held on 21 March 2027." })]);
  assert.deepStrictEqual([pre(G).a, pre(G).was, pre(G).up, G.moved.length], ["2027-03-21", "2027-02-07", "new-date", 1]);
  // brought forward and over: the old day in the calendar does not come back
  G = C.gather(JSON.parse(JSON.stringify(DEMO)), { today: "2027-02-01", jobs: [], updates: [upd({ id: "early", title: "XPSC State Service Prelims Exam Date 2027 Revised", summary: "The State Service preliminary examination will now be held on 17 January 2027." })] }); assert.deepStrictEqual([pre(G).a, G.rows.filter((r) => r.own).length], ["2027-01-17", 0]);
  G = go([upd({ title: "XPSC State Service Prelims Exam Date 2027", date: "2026-11-20", summary: "The exam will be held on 24 January 2027." })]); assert.strictEqual(pre(G).a, "2027-02-07"); assert.ok(!G.rows.some((r) => r.a === "2027-01-24"), "the calendar replaced it");
  G = go([upd({ title: "XPSC State Service Mains Exam Date 2027", summary: "The main exam will be held on 21 March 2027." })]); assert.strictEqual(pre(G).a, "2027-02-07"); assert.ok(G.rows.some((r) => r.own && r.a === "2027-03-21"));
  G = go([upd({ id: "confirm", title: "XPSC State Service Prelims Admit Card 2027", type: "admit-card", summary: "The exam will be held on 7 February 2027." })]); assert.strictEqual(pre(G).up, "confirm"); assert.ok(!pre(G).was); assert.strictEqual(G.rows.filter((r) => r.own).length, 0);
  G = go([upd({ id: "cal", title: "XPSC Exam Calendar 2027 Out", summary: "The State Service exam is scheduled for 24 January 2027." })]); assert.strictEqual(G.rows.filter((r) => r.own).length, 0, "a calendar notice is no exam");
});
test("a vacancy's date is a first day only, unless its text names the day", () => {
  const job = (o) => ({ id: "zz-clerk-2027", title: "ZZ Board Clerk Recruitment 2027 – 500 Posts", organization: "ZZ Board", total_vacancies: 500, exam_date: "2027-01-10", published: "2026-12-20", selection_process: ["Written exam"], qualification: "Degree", apply_link: "https://zz.gov.in/apply", official_notification: "https://zz.gov.in/n.pdf", ...o });
  const own = (j) => C.gather(DEMO, { today: "2026-12-26", updates: [], jobs: [j] }).rows.filter((r) => r.own)[0], K = P.kit("en");
  const a = own(job({ summary: "500 clerk posts." })), b = own(job({ summary: "The written examination is scheduled for January 10, 2027." }));
  assert.strictEqual(C.when(a, K), "from 10 January 2027"); assert.ok(!a.short); assert.strictEqual(C.when(b, K), "10 January 2027"); assert.ok(b.short); assert.ok(!own(job({ exam_date: "2027-02-01", summary: "x" })), "the 1st of a month means only the month is known");
});
test("only recruitments with a written exam get into the calendar", () => {
  const n = (o) => E.noticeRows([], [{ id: "q", title: "QQ Guard Recruitment 2027 – 500 Posts", organization: "QQ Board", total_vacancies: 500, exam_date: "2027-01-10", published: "2026-12-20", qualification: "10th", fee: "₹100", apply_link: "https://qq.gov.in/apply", summary: "Candidates who passed the SSLC exam can apply.", ...o }], "2026-12-26").length;
  assert.strictEqual(n({ selection_process: ["Shortlist on SSLC marks", "Physical Standard Test", "Medical examination"] }), 0); assert.strictEqual(n({ selection_process: ["CGCAT", "PSB", "Medical Examination"] }), 1); assert.strictEqual(n({ selection_process: ["Written Examination", "Interview"] }), 1); assert.strictEqual(n({ selection_process: ["Interview"], summary: "The degree exam must be passed." }), 0);
  assert.strictEqual(n({}), 0, "passing an old exam is no exam"); assert.strictEqual(n({ summary: "A computer based test decides." }), 1); assert.strictEqual(n({ selection_process: ["Written test"], total_vacancies: 40 }), 0); assert.strictEqual(n({ selection_process: ["Written test"], notice_status: "cancelled" }), 0);
});
test("no ad stands next to the download button", () => {
  const R = C.build({ ...ctx("2026-12-26"), adSlot: () => "<i>AD</i>" }, { jobs: [], updates: [] }); let n = 0;
  for (const p of R.pages) { n += p.html.split("<i>AD</i>").length - 1; assert.ok(!/<p class="cta-row">(?:(?!<\/p>)[\s\S])*<\/p>\s*<i>AD<\/i>|<i>AD<\/i>\s*<p class="cta-row">/.test(p.html), p.rel); }
  assert.ok(n >= 20, `${n} ads`);
});
test("dates in words", () => {
  const K = P.kit("en"), k = P.kit("hi"), s = (o) => C.shape("x", null, { n: "X", ...o });
  assert.strictEqual(C.when(s({ d: "2027-01-20..2027-01-24,2027-01-28" }), K), "20–24 and 28 January 2027"); assert.strictEqual(C.when(s({ d: "2027-01-20..2027-01-24,2027-01-28" }), k), "20–24 और 28 जनवरी 2027");
  assert.strictEqual(C.when(s({ d: "2026-12-26..2027-01-09" }), K), "26 December 2026 – 9 January 2027"); assert.strictEqual(C.when(s({ d: "2026-12-26,2026-12-27" }), K), "26–27 December 2026"); assert.strictEqual(C.when(s({ d: "2027-08-20", len: 5 }), K), "from 20 August 2027"); assert.strictEqual(C.when(s({ d: "2027-06-18", len: 3 }), K), "18–20 June 2027");
  assert.strictEqual(C.when(s({ m: "2027-01..2027-03" }), K), "January to March 2027"); assert.strictEqual(C.when(s({ m: "2027-04..2027-05" }), K), "April–May 2027"); assert.strictEqual(C.when(s({ m: "2027-02", wk: "1-2" }), k), "फरवरी 2027 का पहला या दूसरा सप्ताह"); assert.strictEqual(C.when(s({ m: "2027-01", wk: "last" }), K), "last week of January 2027");
});
test("days left, as the page's own script writes them", () => {
  const box = { console }; vm.createContext(box); vm.runInContext(`${C.leftSay};this.f=leftSay`, box); const D1 = "2027-01-20..2027-01-24,2027-01-28";
  for (const [T, en, hi] of [["2027-01-18", "in 2 days", "2 दिन बाद"], ["2027-01-19", "tomorrow", "कल"], ["2027-01-20", "today", "आज"], ["2027-01-22", "going on", "चल रही है"], ["2027-01-26", "in 2 days", "2 दिन बाद"], ["2027-01-28", "today", "आज"], ["2027-01-29", "over", "हो चुकी"]]) { assert.strictEqual(box.f(D1, T), en, T); assert.strictEqual(box.f(D1, T, true), hi, T); }
});
test("pages at every time of the year: no gaps, every link's page is there, titles and descriptions fit", () => {
  for (const T of ["2026-12-26", "2027-01-20", "2027-05-23", "2027-09-19", "2027-12-31", "2028-02-15"]) {
    const R = C.build(ctx(T), { jobs: [], updates: [] }), rel = new Set(R.pages.map((p) => p.rel)), bodies = Object.keys(B).filter((k) => !B[k].hub);
    assert.strictEqual(R.pages.length, 2 + bodies.length + bodies.filter((k) => B[k].hi).length); assert.ok(rel.has("exam-calendar/") && rel.has("hi/exam-calendar/"));
    for (const p of R.pages) {
      const body = text(p.html), [, title, desc] = p.html.match(/<title>(.*?)<\/title><meta desc="(.*?)">/); assert.ok(!/undefined|NaN|\bnull\b|\[object|from from| से से /.test(body + title + desc), `${T} ${p.rel}`); assert.ok(title.length <= 75, `${title.length} ${title}`); assert.ok(desc.length <= 165 && desc.length >= 60, `${desc.length} ${p.rel} ${desc}`);
      for (const [, u] of p.html.matchAll(/href="\/((?:hi\/)?exam-calendar\/[^"#]*)/g)) assert.ok(u.endsWith(".ics") ? R.files.some(([f]) => f === u) : rel.has(u), `${p.rel} → ${u}`);
      if (p.rel.startsWith("hi/") && T === "2026-12-26") assert.ok(!/>(Next exam|Form|Written test|Date)</.test(p.html), p.rel);
    }
    for (const lang of ["en", "hi"]) assert.ok(!/undefined|null/.test(R.home(lang))); assert.ok(R.stateLink("tamil-nadu").includes("/exam-calendar/tnpsc/")); assert.strictEqual(R.stateLink("goa"), "");
  }
});
test("calendar files: every event ends after it starts, on whole days", () => {
  const R = C.build(ctx("2026-12-26"), { jobs: [], updates: [] }), f = new Map(R.files);
  for (const [n, s] of R.files) { const a = [...s.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((m) => m[1]), z = [...s.matchAll(/DTEND;VALUE=DATE:(\d{8})/g)].map((m) => m[1]), ids = [...s.matchAll(/UID:(.*)/g)].map((m) => m[1]); assert.strictEqual(a.length, z.length, n); a.forEach((d, i) => assert.ok(d < z[i], `${n} ${d}`)); assert.strictEqual(new Set(ids).size, ids.length, n); }
  assert.match(f.get("exam-calendar/upsc-exam-calendar-2027.ics"), /DTSTART;VALUE=DATE:20270523\r?\nDTEND;VALUE=DATE:20270524\r?\nSUMMARY:UPSC: Civil Services \(Preliminary\)/); assert.match(f.get("exam-calendar/nta-exam-calendar-2027.ics"), /DTSTART;VALUE=DATE:20270120\r?\nDTEND;VALUE=DATE:20270125/);
});
test("job and exam pages get the calendar of their own body only", () => {
  const R = C.build(ctx("2026-12-26"), { jobs: [], updates: [] }), u = (o, t) => (R.forOrg(o, t) || {}).url;
  assert.strictEqual(u("SSC Staff Selection Commission", "SSC CGL 2026"), "/exam-calendar/ssc/"); assert.strictEqual(u("SSC Sainik School Chittorgarh", "Sainik School TGT"), undefined); assert.strictEqual(u("HSSC Haryana Staff Selection Commission", "HSSC CET"), "/exam-calendar/hssc/"); assert.strictEqual(u("OSSC Odisha Staff Selection Commission", "OSSC CGL"), undefined); assert.strictEqual(u("BSSC Bihar Staff Selection Commission", "BSSC Inter Level"), undefined);
  assert.strictEqual(u("IBPS Institute of Banking Personnel Selection", "IBPS RRB PO"), "/exam-calendar/bank/"); assert.strictEqual(u("RRB Railway Recruitment Board", "RRB NTPC"), "/exam-calendar/railway/"); assert.strictEqual(u("GPSC Goa Public Service Commission", "GPSC Goa Lecturer"), undefined); assert.strictEqual(u("UKSSSC Uttarakhand Subordinate Service Selection Commission", "UKSSSC SI"), undefined);
  const c = R.forExam("upsc-cse"); assert.deepStrictEqual([c.url, c.date], ["/exam-calendar/upsc/", "23 May 2027"]); assert.strictEqual(R.forExam("upsc-cse", "hi").url, "/hi/exam-calendar/upsc/"); assert.strictEqual(R.forExam("no-such-exam"), null);
});
