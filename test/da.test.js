"use strict";
// The Dearness Allowance section: the formulas against every rate ever announced, the automatic fetcher against the wording
// of real announcements, and the pages in every state the data can be in.
const test = require("node:test"), assert = require("node:assert");
const A = require("../da.js"), F = require("../fetch-da.js"), P = require("../da-pages.js");
const { num, key } = A;
const copy = () => { const D = A.load(); return structuredClone(D); };
const add = (D, v) => { for (const x of [].concat(v)) { D.last = key(num(D.last) + 1); D.series[D.last] = x; } return D; };

test("every announced rate follows from the index", () => {
  const D = A.load();
  for (const r of D.rates.filter((x) => x.from >= "2022")) assert.equal(A.work(D, "central", r.from.slice(0, 7)).da, r.da, r.from);
  for (const k of Object.keys(D.bank)) assert.equal(A.work(D, "bank", k).da, D.bank[k].da, `bank ${k}`);
  for (const k of Object.keys(D.ida).filter((x) => x >= "2021-07")) assert.equal(A.work(D, "ida", k).da, D.ida[k].da, `ida ${k}`);
});

test("the rate history has every January and July since 2016, with its order", () => {
  const R = A.load().rates;
  R.forEach((r, i) => { assert.equal(r.from, `${2016 + (i >> 1)}-0${i % 2 ? 7 : 1}-01`); if (i) assert.ok(r.da >= R[i - 1].da); if (i < 22) assert.ok(r.no && /^\d{4}-\d\d-\d\d$/.test(r.date), r.from); });
  assert.deepEqual(R.filter((r) => r.frozen).map((r) => [r.from, r.da]), [["2020-01-01", 17], ["2020-07-01", 17], ["2021-01-01", 17]]);
});

test("formula steps: whole numbers on the old base, decimals dropped, bank average cut at two places", () => {
  assert.equal(A.old(156.7), 451); assert.equal(A.old(148.6), 428);
  assert.equal(A.bank([149.9, 150.8, 151.9]).avg, 150.86);                         // the bank circular of August 2026 says 150.86
  assert.deepEqual(A.monthsOf("bank", "2026-11"), ["2026-07", "2026-08", "2026-09"]);
  assert.deepEqual(A.monthsOf("ida", "2027-01"), ["2026-09", "2026-10", "2026-11"]);
  const m = A.monthsOf("central", "2027-01"); assert.equal(m.length, 12); assert.equal(m[0], "2026-01"); assert.equal(m[11], "2026-12");
});

test("release day: the published date, else the last working day of the next month", () => {
  const D = { schedule: { "2026-11": "2026-12-31" } };
  assert.deepEqual(A.releaseOf(D, "2026-11"), { date: "2026-12-31", official: true });
  assert.equal(A.releaseOf(D, "2027-01").date, "2027-02-26");                       // 28 February 2027 is a Sunday
  assert.equal(A.releaseOf(D, "2027-01", new Set(["2027-02-26"])).date, "2027-02-25");
});

test("official index feed: rows become months; a new base year stops the update", () => {
  const feed = (rows) => JSON.stringify({ data: { rows } });
  assert.deepEqual(F.parseIndex(feed([["2", "Oct", "2026", 156.7], ["2", "Sep", "2026", 155.5]])), { "2026-10": 156.7, "2026-09": 155.5 });
  assert.throws(() => F.parseIndex(feed([["3", "Jan", "2027", 101.2]])), /new base year/);
});

test("news posts: only the press release sentence gives an index, never a projected month", () => {
  const got = F.parseIndexPosts([{ text: "The All-India CPI-IW for November, 2026 increased by 0.6 point and stood at 157.3 (one hundred fifty seven point three). Expected index for December 2026 158.0" }, { text: "The All-India CPI-IW for October, 2026 remained stationary at 156.7" }]);
  assert.deepEqual(got, { "2026-10": 156.7, "2026-11": 157.3 });
});

test("index update: the next month only, no big jump, corrections only from the official feed", () => {
  let D = copy(); const last = D.series[D.last], n1 = key(num(D.last) + 1), n2 = key(num(D.last) + 2);
  assert.equal(F.mergeIndex(D, { [n2]: last }, true).length, 0);                    // a gap: wait
  assert.match(F.mergeIndex(D, { [n1]: last + 9 }, true)[0], /^REJECTED/); assert.equal(D.series[n1], undefined);
  assert.equal(F.mergeIndex(D, { [n1]: last + 0.6, [n2]: last + 1 }, false).length, 2); assert.equal(D.last, n2);
  D = copy(); F.mergeIndex(D, { [D.last]: last - 1 }, false); assert.equal(D.series[D.last], last);
  F.mergeIndex(D, { [D.last]: last - 1 }, true); assert.equal(D.series[D.last], last - 1);
});

test("announcements are read from the wording the notices use", () => {
  const p = (title, text = "", date = "2027-03-20") => ({ title, text, date, link: "x" });
  assert.deepEqual(F.centralIn(p("Dearness Allowance and Dearness Relief from 01 Jan 2027 @ 68%- Approved by Cabinet"), 63), { start: "2027-01", da: 68, cabinet: true });
  assert.deepEqual(F.centralIn(p("Dearness Allowance and Dearness Relief w.e.f. 01.01.2027 @ 5% for CG Employees and Pensioner: Cabinet Approval"), 63), { start: "2027-01", da: 68, cabinet: true });
  assert.deepEqual(F.centralIn(p("Revision of rates of Dearness Allowance from 01.01.2027 @ 68% – 5% hike for Central Govt. Employees: DoE"), 63), { start: "2027-01", da: 68, cabinet: false });
  for (const t of ["6th Central Pay Commission Dearness Allowance w.e.f. 1st January, 2027 @ 275%", "Expected DA/DR from Jan 2027 @ 68% – All-India CPI-IW for November", "Industrial Dearness Allowance (IDA) Rates from 01.01.2027", "Payment of Dearness Allowance from 01.01.2027 to Gramin Dak Sevaks"]) assert.equal(F.centralIn(p(t, "existing rate of 63% to 68% of the basic pay with effect from 1st January, 2027"), 63), null, t);
  const b = p("Bank Dearness Allowance for Nov-26, Dec-26 and Jan-2027 @ 31.33% Under XII BPS / 9th Joint Note: IBA", "No.CIR/HR&IR/D/2026-27/3690 November 2, 2026 the rate of Dearness Allowance payable to workmen and officer employees for the months of November, December 2026 and January 2027 shall be 31.33% of ‘pay’");
  assert.deepEqual(F.bankIn(b), { start: "2026-11", da: 31.33, no: "CIR/HR&IR/D/2026-27/3690", date: "2026-11-02" });
  assert.equal(F.bankIn({ ...b, title: "Bank Dearness Allowance for Nov-26 @ 66.36% under XI BPS/ 8th Joint Note" }), null);
  const i = F.idaIn(p("Industrial Dearness Allowance (IDA) Rates from 01.10.2026 for Executives: DPE", "No. W-02/0037/2025-DPE(WC)/FTS-14505 Dated 27th October 2026 489.5% for the 1997 pay scale, 249.2% for the 2007 pay scale and 59.1% for the 2017 pay scale"));
  assert.deepEqual([i.start, i.da, i.s2007, i.s1997, i.date], ["2026-10", 59.1, 249.2, 489.5, "2026-10-27"]);
});

test("a rate is taken only when all months are known and the index gives the same figure", () => {
  const post = (n) => [{ title: `Dearness Allowance from 01 Jan 2027 @ ${n}%- Approved by Cabinet`, text: "", date: "2027-03-20", link: "x" }];
  let D = copy(); if (A.next(D, "central") !== "2027-01") return;                  // written for the January 2027 rate
  const notes = []; assert.equal(F.mergeRates(D, post(68), notes).length, 0); assert.match(notes[0], /months missing/);
  while (D.last < "2026-12") add(D, 156.7);
  assert.equal(F.mergeRates(D, post(70), notes).length, 0); assert.match(notes[1], /index gives 68/);
  assert.deepEqual(F.mergeRates(D, post(68)), ["DA 68% from 2027-01"]); assert.deepEqual(D.rates.at(-1), { from: "2027-01-01", da: 68, cabinet: "2027-03-20" });
  assert.equal(F.mergeRates(D, post(68)).length, 0);                                // once
});

test("a quarterly circular nobody saw is filled by the index three weeks into the quarter", () => {
  const D = copy(), q = A.next(D, "bank"); while (A.work(D, "bank", q).missing.length) add(D, D.series[D.last]);
  assert.equal(F.fillQuarters(D, `${q}-20`).filter((x) => x.startsWith("bank")).length, 0);
  assert.equal(F.fillQuarters(D, `${q}-22`).filter((x) => x.startsWith("bank")).length, 1);
  assert.equal(D.bank[q].by, "index"); assert.equal(A.next(D, "bank"), key(num(q) + 3));
});

test("order list of the Department of Expenditure: the row of the central order, not the older pay commissions'", () => {
  const row = (no, t, d, f) => `<tr><td headers="view-field-office-memorandum-no-" >${no}</td><td>${t}</td><td><time datetime="${d}T12:00:00Z">x</time></td><td><a href="/files/circulars_document/${f}">x</a></td></tr>`;
  const html = row("1/3(ii)/2026-E.II(B)", "Revision of rates of Dearness Allowance to Central Government employees in 6th CPC - effective from 01.07.2026.", "2026-10-29", "6thCPCEng.pdf")
    + `<tr><td class="views-field-office-memorandum-no-">1/2(i)/2026-E.II(B)</td>`.replace('office-memorandum-no-"', 'office-memorandum-no-" x') + `<td>Revision of rates of Dearness Allowance to Central Government employees- effective from 01.07.2026.</td><td><time datetime="2026-10-29T12:00:00Z">x</time></td><td><a href="/files/circulars_document/7thCPCEng.pdf">x</a></td></tr>`;
  assert.deepEqual(F.orderIn(html, "2026-07-01"), { no: "1/2(i)/2026-E-II(B)", date: "2026-10-29", url: "https://doe.gov.in/files/circulars_document/7thCPCEng.pdf" });
  assert.equal(F.orderIn(html, "2027-01-01"), null);
});

/* ---- pages ---- */
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const render = (D, iso) => { const heads = []; const o = P.build({ esc, SITE: { url: "https://x.in", name: "X", brand: "X" }, IST_DATE: iso, breadcrumbLd: () => ({}), faqLd: () => ({}), adSlot: () => "", head: (h) => { heads.push(h); return ""; }, foot: () => "", matrix: require("../tools.js").MATRIX }, D);
  o.text = Object.fromEntries(o.pages.map((p) => [p.rel, p.html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")])); o.heads = heads; return o; };
const sane = (o, name) => { for (const [k, t] of Object.entries(o.text)) assert.doesNotMatch(t, /undefined|NaN|null|\[object|Infinity|  ,/, `${name}: ${k}`); for (const h of o.heads) assert.ok(h.title.length <= 72 && h.desc.length <= 175 && h.desc.length > 70, `${name}: ${h.title.length}/${h.desc.length} ${h.title}`); };

test("pages: every address is built, both languages point at each other", () => {
  const D = copy(), o = render(D, "2026-12-26");
  assert.deepEqual(o.pages.map((p) => "/" + p.rel).sort(), [...P.urls()].sort());
  for (const h of o.heads) if (h.alternates.length) assert.equal(h.alternates.length, 3);
  sane(o, "now"); assert.equal(P.images(D).length, 5);
});

test("pages say what is known: months missing, all months out, rate announced, index late, quarter over", () => {
  const D0 = copy(); if (A.next(D0, "central") !== "2027-01" || D0.last !== "2026-10") return;      // written for this half-year
  let o = render(copy(), "2026-12-26"); assert.match(o.text["da/"], /points to a DA of 68% from 1 January 2027, 5 points above the 63% paid now\. Two of the twelve/); assert.match(o.text["hi/da/"], /दो महीनों के आंकड़े आने बाकी हैं/);
  o = render(copy(), "2027-01-02"); sane(o, "late"); assert.match(o.text["da/cpi-iw-index/"], /was due on 31 December 2026 and is not out yet/);
  o = render(add(copy(), 157), "2027-01-02"); sane(o, "one month"); assert.match(o.text["da/"], /One of the twelve monthly figures is still to come/); assert.match(o.text["da/ida/"], /which settles the rate; the Department of Public Enterprises confirms it in an order/);
  let D = add(copy(), [157, 157.4]); o = render(D, "2027-02-02"); sane(o, "all out");
  assert.match(o.text["da/"], /All twelve index figures are out, and DA from 1 January 2027 works out to 68%/); assert.doesNotMatch(o.text["da/"], /What can still change/); assert.match(o.text["da/bank/"], /which settles the rate; the Indian Banks' Association confirms it in a circular/);
  o = render(D, "2027-02-02"); assert.match(o.text["da/bank/"], /Last circular/);
  D.rates.push({ from: "2027-01-01", da: 68, cabinet: "2027-03-20" }); add(D, 158); o = render(D, "2027-03-25"); sane(o, "announced");
  assert.match(o.text["da/"], /DA is 68% from 1 January 2027, up from 63%\. The Cabinet approved it on 20 March 2027\./); assert.match(o.heads[0].title, /Expected DA from July 2027/); assert.match(o.text["da/rates/"], /68% \+5 Cabinet, 20 March 2027/);
  assert.equal(A.payRates({}, D).daPercent, 68); assert.equal(A.payRates({}, D).daPrevious, 63); assert.equal(A.payRates({}, D).daEffective, "1 January 2027");
});

test("the Cabinet's decision is found in the press bureau's list and in the newspapers", () => {
  assert.equal(F.releaseIn(`<a title='PM' href='/PressReleaseDetail.aspx?PRID=1' target="_blank">Cabinet approves two rail projects</a><a title='x' href='/PressReleaseDetail.aspx?PRID=2355999' target="_blank">Cabinet approves Dearness Allowance to Central Government employees and Dearness Relief to Pensioners </a>`), "2355999");
  assert.equal(F.releaseIn("<a href='/PressReleaseDetail.aspx?PRID=7'>Dearness allowance of bank staff</a>"), "");
  // the release of 28 October 2026, word for word
  const text = "The Union Cabinet chaired by the Prime Minister Shri Narendra Modi today has approved to release an additional instalment of Dearness Allowance (DA) to Central Government employees and Dearness Relief (DR) to pensioners w.e.f. 01.07.2026 representing an increase of 3% over the existing rates of 60% of the Basic Pay/Pension, to compensate against price rise.";
  assert.deepEqual(F.centralIn({ title: "Cabinet approves Dearness Allowance to Central Government employees and Dearness Relief to Pensioners", text }, 60), { start: "2026-07", da: 63, cabinet: true });
  const feed = (L) => L.map(([t, s, d = "Wed, 28 Oct 2026 10:40:00 GMT"]) => `<item><title>${t} - ${s}</title><pubDate>${d}</pubDate><source url="https://x">${s}</source></item>`).join("");
  const real = [["Cabinet approves 3% hike in dearness allowance for central government employees", "The Hindu"], ["Govt hikes DA, DR to 63% from 60%, benefiting 11.75 million people", "Business Standard"], ["Cabinet approves 3 pc hike in dearness allowance for central govt employees", "Greater Kashmir", "Wed, 28 Oct 2026 09:55:00 GMT"], ["Ahead of Diwali, Union Cabinet approves 3 per cent DA, DR hike for Central Government employees, pensioners", "The Statesman"]];
  const talk = [["DA hike July 2026: Will cabinet approve 4% dearness allowance increase for central government employees on October 28?", "Livemint"], ["Tamil Nadu announces 3% hike in DA for state govt staff, pensioners", "DT Next"], ["Bihar Cabinet approves 5% DA hike for employees", "Moneycontrol.com"], ["DA Hike 2026: October 21 Cabinet meeting passes without announcement of 3%", "Mint"]];
  assert.deepEqual(F.papersIn(feed([...real, ...talk]), 60, 63), { date: "2026-10-28", papers: 4, against: 0 });
  assert.equal(F.papersIn(feed(real), 60, 64), null);                              // the index gives another rate: wait for the order
  assert.equal(F.papersIn(feed([...real.slice(0, 3), ...talk]), 60, 63), null);    // three papers are not enough
  assert.equal(F.papersIn(feed([...real, ["Cabinet approves 4% DA hike for central staff", "A"], ["Centre hikes DA by 4%", "B"]]), 60, 63), null);
});
