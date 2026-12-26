"use strict";
// Salary by post: the pay rules against amounts worked out by hand from the orders, the HRA city list, the pages now and after
// the next Dearness Allowance, and the calculators in the pages (they must show what the build prints).
const test = require("node:test"), assert = require("node:assert"), vm = require("node:vm");
const S = require("../salary-posts.js"), A = require("../da.js"), { nvSalary, LEVELS } = require("../tools.js"), { EXAMS, examOf } = require("../exams.js");
const copy = () => structuredClone(A.load());
const num = (s) => Number(String(s).replace(/[^\d.]/g, ""));

test("central pay: gross and in hand at 63% DA, from the orders", () => {
  const want = { X: { 1: [36941, 33977], 2: [40608, 37334], 3: [47749, 44182], 4: [55083, 50896], 5: [62224, 57434], 6: [74190, 68360], 7: [92525, 85146], 8: [97736, 89917], 10: [120009, 110745] },
    Z: { 1: [32607, 29643], 2: [35894, 32620], 3: [40475, 36908], 4: [47049, 42862], 5: [53450, 48660], 6: [64176, 58346], 7: [80611, 73232], 8: [85282, 77463], 10: [102921, 93657] } };
  for (const c of ["X", "Z"]) for (const [l, [gross, net]] of Object.entries(want[c])) { const s = S.payOf(l, c, 63); assert.deepEqual([s.gross, s.net], [gross, net], `Level ${l}, ${c}`); assert.equal(s.basic + s.da + s.hra + s.ta, s.gross); assert.equal(s.gross - s.ded, s.net); }
  const q = S.payOf("3", "Z", 63, { quarter: true }); assert.equal(q.hra, 0); assert.equal(q.net, 34738);
});

test("transport allowance: Levels 1 and 2 get the higher rate from a basic of 24,200 (order of 2 August 2017)", () => {
  const ta = (basic, lv, higher) => nvSalary(basic, lv, "X", higher, 63, true).ta;
  assert.equal(ta(23800, "1", false), 1467); assert.equal(ta(24500, "1", false), 2934); assert.equal(ta(24200, "2", true), 5868); assert.equal(ta(18000, "1", true), 2201);
  assert.equal(ta(21700, "3", true), 5868); assert.equal(ta(53100, "9", true), 11736); assert.equal(ta(56100, "10", false), 5868);
});

test("bank pay under the 12th settlement and the 9th Joint Note, at 31.33%", () => {
  const b = (...a) => { const s = S.nvBank(...a, 31.33); return [s.gross, s.net]; };
  assert.deepEqual(b(true, 24050, true), [43536, 40378]); assert.deepEqual(b(true, 26730, true), [48263, 44753]);
  assert.deepEqual(b(false, 48480, true), [88805, 82438]); assert.deepEqual(b(false, 48480, false), [86735, 80368]); assert.deepEqual(b(false, 56480, true), [102896, 95478]);
  assert.equal(S.BANK.officer.at(-1), 85920); assert.equal(S.BANK.clerk.at(-1), 64480); assert.equal(S.BANK.officer[4], 56480); assert.equal(S.BANK.clerk[2], 26730);
});

test("GDS pay grows by 3% a year to the end of the official slab", () => {
  assert.equal(S.trca(12000, 29380, 30), 29380); assert.equal(S.trca(10000, 24470, 30), 24470); assert.equal(S.trca(12000, 29380, 1), 12360); assert.equal(S.trca(10000, 24470, 99), 24470);
});

test("HRA list: 8 X cities, 84 Y cities, 4 at the Delhi rate, 5 by special order; 19 cities with the higher transport allowance", () => {
  const by = (f) => S.ALL.filter(f), names = S.ALL.map((x) => x.n[0]);
  assert.equal(by((x) => x.c === "X" && !x.as).length, 8); assert.equal(by((x) => x.c === "Y" && !x.as).length, 84);
  assert.deepEqual(by((x) => x.as === "Delhi").map((x) => x.n[0]).sort(), ["Faridabad", "Ghaziabad", "Gurugram", "Noida"]); assert.equal(by((x) => x.as && x.as !== "Delhi").length, 5);
  assert.equal(by((x) => x.ta).length, 19); assert.equal(new Set(names).size, names.length);
  for (const x of S.ALL) assert.match(x.n[1], /^[ऀ-ॿ ()\-,]+$/, x.n[0]);
});

/* ---- pages ---- */
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const render = (D, iso) => { const heads = []; const o = S.build({ esc, SITE: { url: "https://x.in", name: "X", brand: "X" }, IST_DATE: iso, breadcrumbLd: () => ({}), faqLd: () => ({}), adSlot: () => "", head: (h) => { heads.push(h); return ""; }, foot: () => "", ogImage: () => undefined }, D);
  o.html = Object.fromEntries(o.pages.map((p) => [p.rel, p.html])); o.heads = heads;
  o.text = Object.fromEntries(o.pages.map((p) => [p.rel, p.html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")])); return o; };
const sane = (o, name) => { for (const [k, t] of Object.entries(o.text)) { assert.doesNotMatch(t, /undefined|NaN|null|\[object|Infinity|  ,|₹0\b|₹-|₹−/, `${name}: ${k}`); if (!k.startsWith("hi/")) assert.doesNotMatch(t.replace(/हिंदी|हिन्दी/g, ""), /[ऀ-ॿ]/, `${name}: Hindi on ${k}`); }
  for (const h of o.heads) assert.ok(h.title.length <= 72 && h.desc.length <= 175 && h.desc.length >= 70, `${name}: ${h.title} (${h.title.length}) / ${h.desc.length}`); };
const NOW = render(copy(), "2026-12-26");

test("every address is built, both languages point at each other, titles are unique", () => {
  assert.equal(NOW.pages.length, 36); assert.deepEqual(NOW.pages.map((p) => "/" + p.rel).sort(), [...S.urls()].sort());
  for (const h of NOW.heads) assert.equal(h.alternates.length, 3, h.title);
  assert.equal(new Set(NOW.heads.map((h) => h.title)).size, 36); sane(NOW, "now");
  for (const p of NOW.pages) for (const m of p.html.matchAll(/href="(\/(?:hi\/)?salary\/[^"#]*)"/g)) assert.ok(S.urls().includes(m[1]) || /^\/salary\/pay-level-\d+a?\/$/.test(m[1]), `${p.rel} → ${m[1]}`);
});

test("pages follow the rates: the next DA announced, a new bank quarter, a new year", () => {
  const D = copy(); if (A.next(D, "central") !== "2027-01") return;                 // written for this half-year
  assert.match(NOW.text["salary/ssc-cgl/"], /DA from 1 January 2027 works out to 68%/); assert.match(NOW.text["salary/ssc-cgl/"], /₹87,347 instead of ₹85,146/);
  let o = render(copy(), "2027-01-02"); sane(o, "January"); assert.match(o.heads.find((h) => /SSC CGL/.test(h.title)).title, /2027/);
  let k = A.num(D.last); while (D.last < "2026-12") { D.last = A.key(++k); D.series[D.last] = 157; }
  D.rates.push({ from: "2027-01-01", da: 68, cabinet: "2027-03-20" }); o = render(D, "2027-03-25"); sane(o, "announced");
  assert.match(o.text["salary/ssc-cgl/"], /₹87,3\d\d/); assert.match(o.text["salary/ssc-cgl/"], /68%/); assert.match(o.text["hi/salary/ssc-mts/"], /68%/);
});

/* ---- the calculators, run without a browser ---- */
function run(html, set = {}) {
  const el = {}, get = (id) => el[id] || (html.includes(`id="${id}"`) ? (el[id] = { value: "", checked: false, innerHTML: "", on: [], addEventListener(t, f) { this.on.push(f); } }) : null);
  for (const m of html.matchAll(/<select id="(\w+)">([\s\S]*?)<\/select>/g)) get(m[1]).value = (m[2].match(/value="([^"]*)" selected/) || m[2].match(/value="([^"]*)"/))[1];
  for (const m of html.matchAll(/<input id="(\w+)"[^>]*? value="([^"]*)"/g)) get(m[1]).value = m[2];
  const document = { getElementById: get, createElement: () => ({ set textContent(v) { this.innerHTML = esc(v); } }) };
  vm.runInNewContext([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n"), { document });
  const go = (o) => { for (const [id, v] of Object.entries(o)) { const e = get(id); if (typeof v === "boolean") e.checked = v; else e.value = v; e.on.forEach((f) => f()); } return el.sr || el.br || el.hr; };
  return { go, out: () => (el.sr || el.br || el.hr).innerHTML, first: go(set) && (el.sr || el.br || el.hr).innerHTML };
}
const big = (h) => num(h.match(/<p class="big">([^<]+)/)[1]);

test("the calculator shows the pay slip of the page, for every post, town and year", () => {
  for (const p of S.PAGES.filter((x) => x.posts)) for (const l of ["", "hi/"]) {
    const html = NOW.html[`${l}salary/${p.slug}/`], c = run(html); const levels = new Set(p.posts.map((x) => x[0]));
    for (const lv of levels) for (const [town, cls, ta] of [["X1", "X", true], ["Y1", "Y", true], ["Y0", "Y", false], ["Z0", "Z", false]]) for (const years of [0, 7]) for (const quarter of [false, true])
      assert.equal(big(c.go({ sp: lv, sc: town, sy: String(years), sq: quarter }).innerHTML), S.payOf(lv, cls, 63, { years, quarter, ta }).net, `${l}${p.slug} ${lv} ${town} ${years} ${quarter}`);
    assert.doesNotMatch(c.out(), /NaN|undefined/);
  }
  const b = run(NOW.html["salary/bank-po/"]); assert.equal(big(b.first), 82438); assert.equal(big(b.go({ bm: "0" }).innerHTML), 80368); assert.equal(big(b.go({ bm: "1", bp: "4" }).innerHTML), 95478); assert.doesNotMatch(b.go({ by: "99" }).innerHTML, /NaN/);
  assert.equal(big(run(NOW.html["hi/salary/bank-clerk/"]).go({ bp: "2" }).innerHTML), 44753);
});

test("the city finder knows other names, suburbs and Hindi names; an unknown town is Z", () => {
  const cls = (html, town) => run(html).go({ hc: town }).innerHTML, en = NOW.html["salary/hra-city-list/"], hi = NOW.html["hi/salary/hra-city-list/"], letter = (h) => h.match(/<p class="big">([XYZ])/)[1];
  for (const [t, c] of Object.entries({ Delhi: "X", "new delhi": "X", Bombay: "X", Thane: "X", howrah: "X", Gurgaon: "X", noida: "X", Bangalore: "X", Allahabad: "Y", Prayagraj: "Y", panaji: "Y", Chandigarh: "Y", Mohali: "Y", lucknow: "Y", Trichy: "Y", Shimla: "Z", Hisar: "Z", "दिल्ली": "X", "लखनऊ": "Y" })) assert.equal(letter(cls(en, t)), c, t);
  for (const [t, c] of Object.entries({ "दिल्ली": "X", "ठाणे": "X", "लखनऊ": "Y", "पटना": "Y", "शिमला": "Z", Patna: "Y" })) assert.equal(letter(cls(hi, t)), c, t);
  assert.match(cls(en, "<img src=x onerror=1>"), /&lt;img/); assert.match(cls(en, "  "), /Type the name/);
  const l = run(en); assert.match(l.first, /₹7,080/); assert.match(l.go({ hv: "7" }).innerHTML, /₹8,980/);          // Lucknow: 20% of 35,400, then of 44,900
});

test("exam pages take only the notices of their own exam", () => {
  const of = (t) => { const e = examOf(t); return e ? e.slug : null; };
  assert.equal(of("SSC CGL 2026 Notification Out for 14582 Posts"), "ssc-cgl"); assert.equal(of("SSC CHSL Tier 1 Result 2026"), "ssc-chsl"); assert.equal(of("SSC JE Admit Card 2026"), "ssc-je");
  assert.notEqual(of("OSSC CGL Recruitment 2026 - 1,133 Group B and C Posts Notification Out"), "ssc-cgl"); assert.notEqual(of("UPSSSC Junior Engineer Recruitment 2026"), "ssc-je");
  assert.notEqual(of("Railway Gate Keeper Recruitment 2026"), "gate"); assert.equal(of("GATE 2027 Admit Card"), "gate");
  for (const e of EXAMS) { const p = S.forExam(e.slug); if (p) assert.ok(S.urls().includes(`/salary/${p.slug}/`), e.slug); }
  for (const p of S.PAGES) for (const x of p.exams) assert.ok(EXAMS.some((e) => e.slug === x), `${p.slug}: ${x}`);
  for (const l of LEVELS || []) for (const p of S.forLevel(typeof l === "object" ? l.level : l)) assert.ok(S.PAGES.some((x) => x.slug === p.slug));
});
