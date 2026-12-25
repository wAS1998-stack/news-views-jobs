"use strict";
/* Retirement calculators (retire.js) against official illustrations and worked examples. */
const test = require("node:test"), assert = require("node:assert");
const R = require("../retire.js"), { MATRIX } = require("../tools.js"), E = R.E;

test("commutation: government table and the usual worked example", () => {
  assert.strictEqual(E.NV_COMM.length, 62);                                     // ages 20 to 81
  assert.deepStrictEqual([20, 40, 60, 61, 81].map(E.nvFactor), [9.188, 9.09, 8.287, 8.194, 4.611]);
  for (let i = 1; i < E.NV_COMM.length; i++) assert.ok(E.NV_COMM[i] < E.NV_COMM[i - 1], `value falls with age ${i + 20}`);
  assert.deepStrictEqual(E.nvCommute(50000, 40, 60), { part: 20000, factor: 8.194, sum: 1966560 });
  assert.strictEqual(E.nvCommute(39401, 40, 60).part, 15760);                   // a fraction of a rupee is ignored
  const i = E.nvLoan(8.194) / 1200, paid = (1 - Math.pow(1 + i, -180)) / i;
  assert.ok(Math.abs(paid - 8.194 * 12) < 1e-3);
});

test("service counts in half-years; ten years include nine years nine months", () => {
  assert.deepStrictEqual([[9, 8], [9, 9], [10, 0], [10, 2], [10, 3], [32, 11]].map(([y, m]) => E.nvHalf(y, m)), [19, 20, 20, 20, 21, 66]);
  assert.strictEqual(E.nvPension({ pay: 50000, y: 9, m: 8, da: 50, pct: 0, age: 60 }).ok, false);
  assert.strictEqual(E.nvPension({ pay: 50000, y: 9, m: 9, da: 50, pct: 0, age: 60 }).pension, 25000);
});

test("pension: half of the better pay, 9,000 to 1,25,000", () => {
  const p = (o) => E.nvPension({ y: 20, m: 0, da: 63, pct: 40, age: 60, ...o });
  assert.strictEqual(p({ pay: 18000 }).pension, 9000);
  assert.strictEqual(p({ pay: 17000 }).pension, 9000);
  assert.strictEqual(p({ pay: 250000 }).pension, 125000);
  assert.strictEqual(p({ pay: 60001 }).pension, 30001);                         // rounded up
  assert.strictEqual(p({ pay: 60000, avg: 62000 }).pension, 31000);
  const x = p({ pay: 78800 });
  assert.strictEqual(x.month, x.pension - x.part + x.dr);
  assert.strictEqual(x.dr, Math.ceil(39400 * 0.63));                            // relief on the full pension, not on what is left
  assert.deepStrictEqual([x.famHigh, x.famLow], [39400, 23640]);
  assert.strictEqual(p({ pay: 250000 }).famLow, 75000);
});

test("the notional increment raises the pension only (DoPT, 7 Dec 2026)", () => {
  const o = { pay: 78800, y: 33, m: 0, da: 63, pct: 40, age: 60, el: 300 }, a = E.nvPension(o), b = E.nvPension({ ...o, notional: true });
  assert.strictEqual(b.pension, 40600);                                         // next cell of Level 7 is 81,200
  assert.ok(MATRIX.find((l) => l.level === "7").cells.includes(81200));
  for (const k of ["part", "sum", "gratuity", "leave", "famHigh", "famLow"]) assert.strictEqual(b[k], a[k], k);
});

test("central gratuity, death gratuity and their limit", () => {
  assert.strictEqual(E.nvGratuity(100000, 9), 0);
  assert.strictEqual(E.nvGratuity(100000, 40), 1000000);                        // 20 years: ten times
  assert.strictEqual(E.nvGratuity(100000, 80), 1650000);                        // never more than 16.5 times
  assert.strictEqual(E.nvGratuity(200000, 66), 2500000);
  assert.deepStrictEqual([[0, 11], [1, 0], [4, 11], [5, 0], [10, 11], [11, 0], [19, 11], [20, 0]].map(([y, m]) => E.nvDeath(10000, y, m) / 10000), [2, 6, 6, 12, 12, 20, 20, 20]);
  assert.strictEqual(E.nvDeath(10000, 40, 0), 330000);
  assert.strictEqual(E.nvDeath(200000, 25, 0), 2500000);
});

test("private gratuity under the labour code: wages are at least half of the pay", () => {
  assert.deepStrictEqual([[40000, 100000, 10], [30000, 60000, 10], [15000, 50000, 8]].map(([b, t, y]) => E.nvPrivate(b, t, y, 0).sum), [288462, 173077, 115385]);
  assert.strictEqual(E.nvPrivate(30000, 0, 9, 7).years, 10);
  assert.strictEqual(E.nvPrivate(30000, 0, 9, 6).years, 9);
  assert.deepStrictEqual([E.nvPrivate(30000, 0, 4, 11).ok, E.nvPrivate(30000, 0, 1, 0, true).ok], [false, true]);
  assert.deepStrictEqual([E.nvPrivate(300000, 0, 30, 0).sum, E.nvPrivate(300000, 0, 30, 0).over], [2000000, true]);
});

test("leave encashment: 300 days are ten months; half-pay leave only fills the gap", () => {
  assert.strictEqual(E.nvLeave(56900, 63, 300, 200).sum, (56900 + 35847) * 10);
  assert.deepStrictEqual([E.nvLeave(60000, 50, 200, 200).hpl, E.nvLeave(60000, 50, 200, 200).sum], [100, 600000 + 150000]);
  assert.strictEqual(E.nvLeaveTax(900000, 90000, 300, 25, 400).free, 900000);
  assert.strictEqual(E.nvLeaveTax(900000, 90000, 300, 20, 400).free, 600000);   // 30 x 20 - 400 = 200 days
  assert.strictEqual(E.nvLeaveTax(4000000, 500000, 300, 30, 0).free, 2500000);
});

test("UPS: the official illustration (191 months, average pay 52,894, DR 56%)", () => {
  const u = E.nvUps(52894, 53600, 56, 191, 0), ratio = 2743000 / 2938130, up = (x) => Math.ceil(x - 1e-6);
  assert.strictEqual(u.full, 16838);
  assert.strictEqual(u.lump, 259210);
  const all = Math.round(u.full * ratio), cut = Math.round(u.full * ratio * 0.4);
  assert.deepStrictEqual([all, all + up(all * 0.56), cut, cut + up(cut * 0.56)], [15720, 24524, 6288, 9810]);
  assert.strictEqual(E.nvUps(18000, 18000, 63, 300, 0).full, 10000);            // lowest assured payout
  assert.strictEqual(E.nvUps(50000, 50000, 63, 119, 0).full, 0);
  assert.strictEqual(E.nvUps(50000, 50000, 63, 400, 0).full, 25000);            // no more after 25 years
});

test("UPS and NPS projection agrees with a month-by-month sum", () => {
  const o = { pay: 35400, da: 63, done: 0, left: 33, fund: 0, grow: 8, ret: 9, ann: 6, price: 5 }, q = E.nvPlan(o), i = Math.pow(1.09, 1 / 12);
  let nps = 0; for (let m = 0; m < 396; m++) nps += 35400 * 1.63 * Math.pow(1.08, Math.floor(m / 12)) * 0.24 * Math.pow(i, 395 - m);
  assert.ok(Math.abs(q.npsFund / nps - 1) < 1e-9);
  assert.ok(Math.abs(q.upsFund / q.npsFund - 20 / 24) < 1e-9);
  assert.ok(Math.abs(E.nvPlan({ ...o, left: 0, done: 30 }).ups - 35400 * 1.63 / 2) < 1e-6);
  assert.strictEqual(E.nvPlan({ ...o, left: 9 }).ups, 0);
});

test("pages: both languages complete, numbers computed, no leftovers", () => {
  const en = R.tools("en", { daPercent: 63 }, MATRIX), hi = R.tools("hi", { daPercent: 63 }, MATRIX);
  assert.deepStrictEqual(en.map((t) => t.slug), R.SLUGS); assert.deepStrictEqual(hi.map((t) => t.slug), R.SLUGS);
  for (const [i, t] of en.entries()) for (const [x, L] of [[t, "en"], [hi[i], "hi"]]) {
    const all = JSON.stringify([x.h1, x.title, x.desc, x.intro, x.article, x.faq]);
    assert.ok(!/undefined|NaN|\$\{/.test(all + x.body.replace(/<script>[\s\S]*/, "")), `${L} ${x.slug}`);
    assert.ok(x.title.length <= 66 && x.desc.length <= 185, `${L} ${x.slug}: title ${x.title.length}, description ${x.desc.length}`);
    assert.strictEqual(/[\u0900-\u097F]/.test(all), L === "hi", `${L} ${x.slug}: language`);
    assert.strictEqual(x.article.length, t.article.length); assert.strictEqual(x.faq.length, t.faq.length);
    for (const s of x.body.match(/<script>([\s\S]*?)<\/script>/g)) new Function(s.replace(/<\/?script>/g, ""));   // parses
  }
});
