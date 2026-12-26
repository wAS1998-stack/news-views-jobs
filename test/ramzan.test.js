"use strict";
const test = require("node:test"), assert = require("node:assert"), vm = require("vm");
const R = require("../ramzan.js"), G = require("../fetch-ramzan.js"), A = require("../astro.js"), C = require("../cities.js"), H = require("../holidays.js"), P = require("../holiday-pages.js");
const at = (c) => [c, C[c][1], C[c][2]], plus = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const RBI = { now: { 2027: {} }, gone: {}, names: {} }, years = H.load().map((o) => P.prepare(o, RBI));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pages = (T, known = {}, ys = years) => R.build({ esc, SITE: { url: "https://news-views.in", name: "News-Views.in", brand: "News-Views.in" }, IST_DATE: T, adSlot: () => "", head: (o) => `<title>${o.title}</title><meta desc="${o.desc}">${JSON.stringify(o.alternates)}`, foot: () => "", breadcrumbLd: () => ({}), faqLd: () => ({}) }, ys, { kit: P.kit, urlOf: P.urlOf }, known).pages;
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("the page's own Sun formula agrees with astro.js in every town", () => {
  const X = R.rzSay(R.WORDS.en, "2027-02-09", [0, 0]);
  for (const c in C) for (const d of ["2027-02-08", "2027-02-20", "2027-03-10", "2028-02-01", "2029-01-20"]) for (const [deg, eve, ms] of [[18, 0, A.dawn(d, C[c][1], C[c][2], 18)], [0.8333, 1, A.sunset(d, C[c][1], C[c][2])]]) {
    const diff = Math.abs(X.sun(d, C[c][1], C[c][2], deg, eve) * 60 - (ms - Date.parse(d + "T00:00:00+05:30")) / 1000); assert.ok(diff < 2.5, `${c} ${d} ${deg}: ${diff.toFixed(1)} s`);
  }
});
test("2026: within a minute of the tables newspapers printed", () => {
  const X = R.rzSay(R.WORDS.en, "2026-02-19", [0, 0]), m = (s) => { const [h, x] = s.split(":").map(Number); return h * 60 + x; };
  for (const [d, c, s, i] of [["2026-02-24", "Delhi", "5:33", "18:18"], ["2026-02-24", "Lucknow", "5:18", "18:05"], ["2026-02-24", "Hyderabad", "5:25", "18:22"], ["2026-03-10", "Delhi", "5:18", "18:28"], ["2026-03-10", "Lucknow", "5:04", "18:13"], ["2026-03-10", "Hyderabad", "5:15", "18:26"], ["2026-02-26", "Delhi", "5:30"], ["2026-02-26", "Hyderabad", "5:24"], ["2026-02-26", "Lucknow", "5:16"]]) {
    assert.ok(Math.abs(X.sehri(d, at(c)) - m(s)) <= 1, `${c} ${d} sehri`); if (i) assert.ok(Math.abs(X.iftar(d, at(c)) - m(i)) <= 1, `${c} ${d} iftar`);
  }
});
test("the first fast of past years comes out as it was; 2023 with the earlier day of Kerala", () => {
  for (const [h, first, early = ""] of [[1442, "2021-04-14"], [1443, "2022-04-03"], [1444, "2023-03-24", "2023-03-23"], [1445, "2024-03-12"], [1446, "2025-03-02"], [1447, "2026-02-19"]]) { const s = R.season(h); assert.strictEqual(s.first, first); assert.strictEqual(s.early, early); }
  for (const [h, eid] of [[1442, "2021-05-14"], [1443, "2022-05-03"], [1444, "2023-04-22"], [1445, "2024-04-11"], [1446, "2025-03-31"], [1447, "2026-03-21"]]) assert.strictEqual(R.season(h).eid, eid);
  const s = R.season(1448); assert.deepStrictEqual([s.year, s.first, s.early, s.eid], [2027, "2027-02-09", "2027-02-08", "2027-03-10"]);
  const set = R.season(1448, { 1448: { first: "2027-02-08" } }); assert.deepStrictEqual([set.first, set.eid], ["2027-02-08", "2027-03-10"]);
});
test("the season turns over by itself, and a month never has more than 30 fasts", () => {
  assert.strictEqual(R.current("2026-12-26", {}).h, 1448); assert.strictEqual(R.current("2027-03-13", {}).h, 1448); assert.strictEqual(R.current("2027-03-20", {}).h, 1449);
  for (let h = 1448; h < 1475; h++) { const s = R.season(h), n = (Date.parse(s.eid) - Date.parse(s.first)) / 864e5; assert.ok(n === 29 || n === 30, `${h}: ${n}`); assert.ok(!s.early || plus(s.early, 1) === s.late, `${h}: ${s.early} ${s.late}`); assert.strictEqual(R.current(s.first, {}).h, h); }
});
const item = (t, paper, when) => `<item><title>${t} - ${paper}</title><pubDate>${when}</pubDate><source url="https://x">${paper}</source></item>`;
/* Real headlines of 17–19 February 2026. */
const REAL = [["Ramadan crescent moon sighted in Delhi, Hyderabad, Mumbai; first day of Ramzan 2026 to begin on Thursday, Feb 19", "Livemint"], ["Ramadan Chand Mubarak 2026: Crescent Moon Spotted In India; First Roza On Feb-19; Best Wishes To Share", "Goodreturns"], ["Ramadan 2026: Ramadan-ul-Mubarak 1447 moon sighted, fasting to start from February 19", "India TV News"], ["Ramadan 2026: Moon sighted in Lucknow, first Roza on February 19", "Asianet Newsable"]];
const NOISE = [["Ramadan Start Date 2026: Will Rozas Begin In India On February 18 Or February 19?", "Republic World"], ["Ramadan 2026 moon sighted in Saudi Arabia, fasting begins February 18", "The Times of India"], ["Kerala announces first Ramadan fast on February 20 after moon not sighted", "Mathrubhumi English"], ["Ramadan 2026 likely to begin on February 20 in India", "ABP Live English"], ["Ramadan Dates 2026 India: Ramazan begins from February 18 or 19? Check suhoor and iftar timings", "The Economic Times"]];
test("the newspapers' day is taken from real headlines, never from forecasts, other countries or Kerala alone", () => {
  const s = R.season(1447), w = G.windowOf(s), on = "Wed, 18 Feb 2026 14:10:00 GMT", feed = (L, when = on) => L.map(([t, p]) => item(t, p, when)).join("");
  assert.deepStrictEqual(w.days, ["2026-02-19", "2026-02-20"]);
  assert.deepStrictEqual(G.decided(feed([...REAL, ...NOISE]), w.days, w.from), { first: "2026-02-19", papers: 4, against: 0 });
  assert.strictEqual(G.decided(feed(NOISE), w.days, w.from), null); assert.strictEqual(G.decided(feed(REAL.slice(0, 2)), w.days, w.from), null);
  assert.strictEqual(G.decided(feed(REAL, "Wed, 18 Feb 2026 08:00:00 GMT"), w.days, w.from), null, "before the evening of the moon");
  assert.strictEqual(G.decided(feed([...REAL, ["Ramadan 2026: moon not sighted in India, first roza on February 20", "News18"]]), w.days, w.from).against, 1);
  assert.strictEqual(G.decided(feed([...REAL, ["Ramadan: moon not sighted in India, first roza on February 20", "News18"], ["Ramzan moon not seen, fast begins 20th February", "Mint"]]), w.days, w.from), null, "two against four");
  assert.deepStrictEqual([...G.datesIn("fast from 9 Feb, not 8th February, Eid March 10", "2027")].sort(), ["2027-02-08", "2027-02-09", "2027-03-10"]);
});
test("the reader asks only around the new moon", async () => {
  let asked = 0; const get = async () => { asked++; return { ok: true, text: async () => REAL.map(([t, p]) => item(t.replace(/2026/g, "2027").replace(/19/g, "8"), p, "Sun, 07 Feb 2027 14:30:00 GMT")).join("") }; }, go = (now, known = {}) => G.main({ now: Date.parse(now), known, get, save: false });
  assert.strictEqual(await go("2026-12-26T06:00:00Z"), null); assert.strictEqual(await go("2027-02-07T11:00:00Z"), null); assert.strictEqual(await go("2027-02-12T00:00:00Z"), null); assert.strictEqual(asked, 0);
  assert.strictEqual(await go("2027-02-08T00:00:00Z", { 1448: { first: "2027-02-08" } }), null); assert.strictEqual(asked, 0);
  assert.strictEqual((await go("2027-02-07T15:00:00Z")).first, "2027-02-08"); assert.strictEqual(asked, 2);
});
test("pages: every phase of the year, both languages, no gaps, every link's page is there", () => {
  for (const [T, known, re] of [["2026-12-26", {}, /expected on Tuesday, 9 February/], ["2027-02-10", {}, /By our calculation the first fast/], ["2027-02-10", { 1448: { first: "2027-02-08", papers: 5 } }, /Ramzan 2027 began in India on Monday, 8 February/], ["2027-03-12", {}, /The month of Ramzan is over/], ["2027-06-01", {}, /Ramzan 2028/], ["2027-12-20", {}, /expected on Saturday, 29 January/]]) {
    const L = pages(T, known), rel = new Set(L.map((p) => p.rel)); assert.strictEqual(L.length, 26);
    assert.match(text(L[0].html), re, T);
    for (const p of L) { const body = text(p.html), [, title, desc] = p.html.match(/<title>(.*?)<\/title><meta desc="(.*?)">/); assert.ok(!/undefined|NaN|null|\{\d\}/.test(body), `${T} ${p.rel}`); assert.ok(title.length <= 70, `${title.length} ${title}`); assert.ok(desc.length <= 160, `${desc.length} ${desc}`);
      assert.ok(rel.has(p.hi ? p.rel.slice(3) : "hi/" + p.rel)); for (const [, u] of p.html.matchAll(/href="\/((?:hi\/)?ramzan-time-table\/[^"#]*)/g)) assert.ok(rel.has(u), u); assert.strictEqual((p.html.match(/<tbody id="rr">([\s\S]*?)<\/tbody>/)[1].match(/<tr/g) || []).length, 30); }
  }
});
test("the box speaks of the right day at every hour", () => {
  const box = vm.runInNewContext(`(${R.rzSay})(W, "2027-02-09", [0, 0])`, { W: R.WORDS.en }), p = at("Hyderabad"), say = (T, h, m = 0) => text(box.box(p, T, h * 60 + m)).trim();
  assert.match(say("2026-12-26", 12), /5:31 am Iftar 6:16 pm First fast: Tuesday, 9 February, in 45 days/); assert.match(say("2027-02-08", 23), /tomorrow, Tuesday, 9 February/);
  assert.match(say("2027-02-12", 4, 30), /5:30 am Iftar 6:17 pm Today is the 4th fast, Friday, 12 February\. Sehri ends in 1 h 0 min/); assert.match(say("2027-02-12", 12), /Iftar in 6 h 17 min/); assert.match(say("2027-02-12", 18, 17), /4th fast/); assert.match(say("2027-02-12", 18, 18), /Times for tomorrow, the 5th fast, Saturday, 13 February/);
  assert.match(say("2027-03-10", 23), /30th fast/); assert.match(say("2027-03-11", 9), /over/);
  const care = R.rzSay(R.WORDS.hi, "2027-02-09", [3, 2]); assert.strictEqual(care.hm(care.sehri("2027-02-09", p)), "5:28"); assert.strictEqual(care.at(care.iftar("2027-02-09", p)), "शाम 6:18");
});
test("other pages link to it only while it is near", () => {
  assert.strictEqual(R.linkFor("2026-10-01"), null); assert.strictEqual(R.linkFor("2026-12-26").url, "/ramzan-time-table/"); assert.strictEqual(R.linkFor("2026-12-26", "hi").url, "/hi/ramzan-time-table/"); assert.strictEqual(R.linkFor("2027-03-12"), null);
});
