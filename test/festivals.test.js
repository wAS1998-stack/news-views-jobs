"use strict";
const test = require("node:test"), assert = require("node:assert"), vm = require("vm");
const A = require("../astro.js"), H = require("../holidays.js"), P = require("../holiday-pages.js"), F = require("../festivals.js"), CITIES = require("../cities.js");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ctx = { esc, SITE: { url: "https://news-views.in", name: "News-Views", brand: "News-Views.in" }, IST_DATE: "2026-12-26", breadcrumbLd: (x) => x, faqLd: (x) => x, adSlot: () => "", foot: () => "",
  head: (o) => `<title>${o.title}</title><meta name="description" content="${esc(o.desc)}">` };
const years = H.load().map((o) => P.prepare(o)), y27 = years.find((o) => o.year === 2027), out = F.build(ctx, years, P.HELP), all = P.build(ctx);
const page = (s, hi) => out.pages.find((p) => p.rel === `${hi ? "hi/" : ""}holidays/2027/${s}/`).html, text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const G = Object.fromEntries(F.yearOf(y27, P.HELP).map((g) => [g.f.slug, g]));
const at = (ms) => { const x = A.ist(ms); return `${x.d.slice(5)} ${String(x.h).padStart(2, "0")}:${String(x.m).padStart(2, "0")}`; }, near = (ms, iso, s, why) => assert.ok(Math.abs(ms - Date.parse(iso + "+05:30")) <= s * 1000, `${why}: ${at(ms)} instead of ${iso}`);

test("Sun, Moon and lunar days match an independent ephemeris (PyEphem) and the published almanacs", () => {
  const D = [28.6139, 77.209], PATNA = [25.5941, 85.1376], M = [19.076, 72.8777];
  for (const [fn, d, c, t] of [["sunset", "2027-11-04", D, "17:34:09"], ["sunrise", "2027-11-05", D, "06:35:41"], ["moonrise", "2027-10-18", D, "19:30:17"], ["sunset", "2027-02-09", D, "18:06:29"], ["sunset", "2027-11-04", PATNA, "17:06:34"], ["sunrise", "2027-11-05", PATNA, "05:59:47"],
    ["moonrise", "2027-10-18", PATNA, "19:05:01"], ["sunset", "2027-11-04", M, "18:03:51"], ["sunrise", "2027-11-05", M, "06:40:29"], ["moonrise", "2027-10-18", M, "20:10:50"]]) near(A[fn](d, ...c), `${d}T${t}`, 20, `${fn} ${d}`);
  near(A.dawn("2027-02-09", ...D, 18), "2027-02-09T05:44:31", 20, "dawn");
  for (const [k, iso, from, to] of [[15, "2027-03-22", "2027-03-21T18:22", "2027-03-22T16:14"], [29, "2027-03-06", "2027-03-06T12:04", "2027-03-07T13:47"], [30, "2027-10-29", "2027-10-28T20:49", "2027-10-29T19:06"], [6, "2027-11-04", "2027-11-03T19:32", "2027-11-04T21:38"], [23, "2027-08-25", "2027-08-24T20:25", "2027-08-25T19:20"], [10, "2027-10-09", "2027-10-09T09:02", "2027-10-10T11:41"], [15, "2027-08-17", "2027-08-16T10:29", "2027-08-17T12:59"]]) { const x = A.tithi(k, iso); near(x.from, from, 90, `tithi ${k} begins`); near(x.to, to, 90, `tithi ${k} ends`); }
  near(A.newMoon("2027-03-10", 2), "2027-03-08T14:59", 120, "new moon"); near(A.sankranti(270, "2026-01-14"), "2026-01-14T15:10", 600, "Makar Sankranti 2026"); near(A.sankranti(270, "2027-01-15"), "2027-01-14T21:10", 600, "Makar Sankranti 2027");
});

test("a date on a festival page is always one that an order prints", () => {
  const printed = new Set(y27.lists.flatMap((l) => [...l.public, ...l.restricted].map((h) => h.d)));
  for (const g of Object.values(G)) { for (const d of [...g.ask, ...Object.keys(g.pub), g.d0]) assert.ok(printed.has(d), `${g.f.slug} ${d}`); assert.ok(g.ask.length <= 3, `${g.f.slug}: ${g.ask}`); }
  assert.strictEqual(Object.keys(G).length, F.FESTS.length);
  assert.deepStrictEqual(["holi", "makar-sankranti", "muharram", "janmashtami", "durga-puja-dussehra", "diwali", "eid-ul-fitr", "chhath-puja"].map((s) => G[s].ask.map((d) => d.slice(5)).join(" ")), ["03-22 03-23", "01-14 01-15", "06-15 06-16", "08-24 08-25", "10-09 10-10", "10-28 10-29", "03-10", "11-04 11-05"]);
});

test("the states that close are counted from the lists: colour day, Pongal and Bihu count, side days and doubtful prints do not", () => {
  const on = (s, d) => y27.states.filter((l) => l.public.some((h) => h.d === d && s.test(h.n) && !/jammu province/i.test(h.note || "") && !/order prints/.test(h.note || ""))).map((l) => l.slug);
  const colour = on(/holi\b(?! \(day after)|dhul/i, "2027-03-23"); assert.ok(colour.length >= 15 && colour.includes("gujarat") && !colour.includes("telangana") && !colour.includes("jammu-kashmir"));
  assert.strictEqual(G.holi.pub["2027-03-23"], new Set([...colour, ...on(/yaosang|dol|holi/i, "2027-03-23")]).size); assert.strictEqual(G.holi.pub["2027-03-24"], undefined);        // Bihar's second day
  assert.strictEqual(G["makar-sankranti"].pub["2027-01-15"], new Set([...on(/sankranti/i, "2027-01-15"), ...on(/pongal|magh bihu/i, "2027-01-15")]).size);
  assert.match(text(page("holi")), /17 give the holiday on 23 March and 10 on 22 March \(Manipur, Odisha and West Bengal on both days\)/);
  assert.match(text(page("eid-ul-fitr")), /All 30 states and union territories on our list give the holiday on 10 March/);
  assert.match(text(page("holi")), /Not counted: Telangana\./); assert.ok(!/In Telangana it is a holiday for Holi/.test(text(page("holi"))));
});

test("banks: closed for the festival is told apart from closed for another holiday on that day", () => {
  const t = text(page("guru-gobind-singh-jayanti")); assert.match(t, /no state on our list closes its banks for Guru Gobind Singh Jayanti\. In Andhra Pradesh, Assam, .* they are closed that day for another holiday/);
  assert.match(text(page("bakrid")), /17 May banks close in all states on our list except Arunachal Pradesh, Odisha and Sikkim/); assert.match(text(page("guru-nanak-jayanti")), /all banks are closed, because it is a Sunday/);
  for (const g of Object.values(G)) assert.ok(!/State offices work in/.test(page(g.f.slug)), g.f.slug);
});

test("times by town and the time of worship", () => {
  assert.strictEqual(Object.keys(CITIES).length, 133); for (const c of Object.values(CITIES)) assert.ok(/[ऀ-ॿ]/.test(c[0]) && c[1] > 6 && c[1] < 37 && c[2] > 68 && c[2] < 98);
  assert.match(page("chhath-puja"), /<td>Patna<\/td><td>5:07 pm<\/td><td>6:00 am<\/td>/); assert.match(page("karwa-chauth"), /<b>7:30 pm<\/b> Delhi/); assert.match(page("karwa-chauth", true), /<b>रात 7:30<\/b> दिल्ली/);
  assert.match(text(page("maha-shivratri")), /night from 6 March to 7 March, from 12:0[78] am to 12:5[67] am in Delhi/); assert.match(text(page("ram-navami")), /15 April, from 11:04 am to 1:21 pm in Delhi/); assert.match(text(page("diwali")), /29 October, from 5:3[89] pm to 7:0[67] pm in Delhi/);
  const c = F.crescent("2027-03-10", 1); assert.deepStrictEqual([c.easy.d, c.easy.then], ["2027-03-09", "2027-03-10"]); const m = F.crescent("2027-06-16", 10); assert.deepStrictEqual([m.hard.then, m.easy.then], ["2027-06-15", "2027-06-16"]);
});

test("every page has a twin in the other language, its own title, and no broken value or dead link", () => {
  assert.strictEqual(out.pages.length, 2 * (F.FESTS.length + 1)); const rels = new Set([...out.pages, ...all.pages].map((p) => p.rel)), files = new Set([...out.files, ...all.files].map((f) => f[0])), seen = new Set();
  for (const p of out.pages) {
    const [, title, desc] = p.html.match(/<title>(.*?)<\/title><meta name="description" content="(.*?)">/s); assert.ok(!seen.has(title), title); seen.add(title);
    assert.ok(title.length <= 70 && desc.length >= 80 && desc.length <= 170, `${p.rel}: ${title.length}, ${desc.length}`); assert.ok(!/undefined|NaN|\[object|null/.test(text(p.html)), p.rel);
    assert.ok(rels.has(p.hi ? p.rel.slice(3) : "hi/" + p.rel)); assert.match(p.html, /<h1/);
    if (p.hi) assert.ok(!/State offices|optional|Banks closed|closes?\b/.test(text(p.html)), p.rel);
    for (const [, u] of p.html.matchAll(/href="\/((?:hi\/)?holidays\/[^"#]*)/g)) assert.ok(rels.has(u) || files.has(u), `${p.rel} → ${u}`);
    assert.ok(/id="why"/.test(p.html) || p.rel.endsWith("festivals/"), p.rel);
  }
  assert.match(all.pages.find((p) => p.rel === "holidays/2027/").html, /href="\/holidays\/2027\/holi\/"/); assert.match(all.pages.find((p) => p.rel === "hi/holidays/2027/").html, /href="\/hi\/holidays\/2027\/diwali\/"/);
  assert.match(out.home("en"), /Makar Sankranti: 14\/15 Jan/); assert.match(out.home("hi"), /मकर संक्रांति: 14\/15 जन/);
});

test("the state box shows that state's row, and remembers the state", () => {
  const html = page("holi"), code = html.match(/<script>(\(function\(\)\{var s=document\.getElementById\("fs"\)[\s\S]*?)<\/script>/)[1], store = {};
  const rows = Object.fromEntries([...html.matchAll(/<tr id="(s-[^"]+)">(.*?)<\/tr>/g)].map(([, id, r]) => [id, { cells: [...r.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((c) => ({ innerHTML: c[1] })) }]));
  const span = { innerHTML: "" }, el = { fs: { value: "central" }, fo: { innerHTML: "" }, fb: { innerHTML: "" }, fw: { hidden: false, querySelector: () => span } }, env = { document: { getElementById: (i) => el[i] || rows[i] || null }, localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } } };
  vm.runInNewContext(code, env); el.fs.value = "maharashtra"; el.fs.onchange();
  assert.match(el.fo.innerHTML, /Mon 22 March/); assert.match(el.fb.innerHTML, /22 March/); assert.strictEqual(store.nv_bank, "maharashtra"); assert.strictEqual(el.fw.hidden, false); assert.match(span.innerHTML, /20–22 March/);
  el.fs.value = "bihar"; el.fs.onchange(); assert.match(el.fo.innerHTML, /23 March.*24 March/s); vm.runInNewContext(code, env); assert.strictEqual(el.fs.value, "bihar");
});

test("the next year's lists get their pages by themselves", () => {
  const raw = JSON.parse(JSON.stringify(H.load().find((o) => o.year === 2027)).replace(/2027-(\d\d-\d\d)/g, "2028-$1")); raw.year = 2028;
  const next = P.prepare(raw), o = F.build({ ...ctx, IST_DATE: "2027-12-28" }, [...years, next], P.HELP), p = o.pages.find((x) => x.rel === "holidays/2028/holi/");
  assert.ok(p); assert.ok(o.pages.some((x) => x.rel === "hi/holidays/2028/festivals/")); assert.match(p.html, /<h1[^>]*>Holi 2028/); assert.match(p.html, /href="\/holidays\/2027\/holi\/"/); assert.ok(!/\b2027\b/.test(text(p.html).replace(/Years.*$/, "")), "2027 on the 2028 page");
  assert.match(o.home("en"), /2028/);
});
