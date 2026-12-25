"use strict";
/* Dearness Allowance, worked out from the All-India CPI-IW index (Labour Bureau, 2016=100) in data/da.json.
   One index, three rates:
     central government (7th Pay Commission), 1 January and 1 July: average of 12 months, each turned into a whole number
       on the 2001 base (x 2.88), measured from 261.42; decimals dropped. Matches all ten rates announced 2022-2026.
     bank staff (12th Bipartite Settlement), Feb/May/Aug/Nov: average of 3 months cut at two decimals, minus 123.03.
     CPSE staff on IDA scales, Jan/Apr/Jul/Oct: average of 3 months x 2.88, measured from 277.33 (2017 scales) or 126.33
       (2007 scales), one decimal.
   fetch-da.js keeps the file current; da-pages.js builds /da/. test/da.test.js checks every rate ever announced. */
const fs = require("fs"), path = require("path");
const FILE = path.join(__dirname, "data", "da.json");
const num = (k) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)) - 1;               // "2026-10" -> month number
const key = (n) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
const range = (a, b) => Array.from({ length: num(b) - num(a) + 1 }, (_, i) => key(num(a) + i));
const tenths = (v) => Math.round(v * 10);

function load(file = FILE) {
  const D = JSON.parse(fs.readFileSync(file, "utf8")), months = Object.keys(D.series).sort();
  for (const [i, k] of months.entries()) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(k) || !(D.series[k] > 100 && D.series[k] < 400)) throw new Error(`da.json: bad index ${k} ${D.series[k]}`);
    if (i && num(k) !== num(months[i - 1]) + 1) throw new Error(`da.json: no index for the month before ${k}`);
  }
  D.first = months[0]; D.last = months[months.length - 1];
  D.rates.sort((a, b) => a.from.localeCompare(b.from));
  return D;
}
function save(D, file = FILE) {
  const o = { ...D }; delete o.first; delete o.last;
  const lines = (x) => Array.isArray(x) ? `[\n${x.map((r) => " " + JSON.stringify(r)).join(",\n")}\n]` : x && typeof x === "object" ? `{\n${Object.keys(x).sort().map((k) => ` ${JSON.stringify(k)}: ${JSON.stringify(x[k])}`).join(",\n")}\n}` : JSON.stringify(x);
  fs.writeFileSync(file, `{\n${Object.keys(o).map((k) => `${JSON.stringify(k)}: ${lines(o[k])}`).join(",\n")}\n}\n`);
}

/* ---- the three formulas (vals = index values, 2016=100) ---- */
const old = (v) => Math.round(tenths(v) * 288 / 1000);                                     // on the 2001 base, whole number
const central = (vals) => { const x = (vals.reduce((a, v) => a + old(v), 0) / vals.length - 261.42) / 261.42 * 100; return { exact: x, da: Math.floor(x + 1e-9) }; };
const bank = (vals) => { const avg = Math.floor(vals.reduce((a, v) => a + tenths(v), 0) * 10 / vals.length + 1e-9) / 100; return { avg, da: Math.round((avg - 123.03) * 100) / 100 }; };
const ida = (vals) => { const avg = Math.round(vals.reduce((a, v) => a + tenths(v), 0) * 288 / (vals.length * 10)) / 100, r = (x) => Math.floor(x * 10 + 0.5 + 1e-9) / 10;
  return { avg, da: r((avg - 277.33) / 277.33 * 100), s2007: r((avg - 126.33) / 126.33 * 100), s1997: r((Math.round(avg * 4.63 * 4.93) - 1708) / 1708 * 100) }; };

/** Months a rate is worked out from: central = the 12 months before it; bank and IDA = three months ending two before it. */
const monthsOf = (kind, start) => kind === "central" ? range(key(num(start) - 12), key(num(start) - 1)) : range(key(num(start) - 4), key(num(start) - 2));
const FORMULA = { central, bank, ida };
/** A rate, with months still to come set to the last index plus step for each month ahead (step 0 = no change), or to given values. */
function work(D, kind, start, step = 0, given) {
  const m = monthsOf(kind, start), missing = m.filter((k) => D.series[k] === undefined), base = D.series[D.last];
  const vals = m.map((k) => D.series[k] !== undefined ? D.series[k] : given && given[k] !== undefined ? given[k] : Math.round((base + step * (num(k) - num(D.last))) * 10) / 10);
  return { start, months: m, missing, vals, ...FORMULA[kind](vals) };
}
/** 12-month figure at the end of a month (what the central rate would be if it were counted then). */
const running = (D, k) => { const m = range(key(num(k) - 11), k); return m.every((x) => D.series[x] !== undefined) ? central(m.map((x) => D.series[x])).exact : null; };

/** The next rate of each kind that has not been announced yet. */
function next(D, kind) {
  if (kind === "central") return key(num(D.rates[D.rates.length - 1].from.slice(0, 7)) + 6);
  const L = Object.keys(D[kind]).sort(); return key(num(L[L.length - 1]) + 3);
}
/** The lowest level the missing months must all have for the central rate to reach `target`. */
function needed(D, start, target) {
  const w = work(D, "central", start); if (!w.missing.length) return null;
  for (let v = 1000; v < 4000; v++) if (work(D, "central", start, 0, Object.fromEntries(w.missing.map((k) => [k, v / 10]))).da >= target) return v / 10;
  return null;
}
/** Release day of a month's index: the Labour Bureau's date, else the last working day of the following month. */
function releaseOf(D, k, holidays = new Set()) {
  if (D.schedule[k]) return { date: D.schedule[k], official: true };
  const n = num(k) + 2, d = new Date(Date.UTC(Math.floor(n / 12), n % 12, 0));
  while ([0, 6].includes(d.getUTCDay()) || holidays.has(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() - 1);
  return { date: d.toISOString().slice(0, 10), official: false };
}
const MONTHS = "January February March April May June July August September October November December".split(" ");
/** Rates for the salary tools: config.json payRates with the DA fields taken from the last announced rate. */
function payRates(cfg = {}, D = load()) {
  const [prev, cur] = D.rates.slice(-2), nx = next(D, "central"), w = work(D, "central", nx), name = (iso) => `1 ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
  return { ...cfg, daPercent: cur.da, daPrevious: prev.da, daEffective: name(cur.from),
    daNextExpected: `The rate from ${name(nx)} works out to ${w.da}% ${w.missing.length ? `if the price index stays at its ${MONTHS[num(D.last) % 12]} ${D.last.slice(0, 4)} level` : "on the published index"}; it is official only once the Cabinet approves it.` };
}
module.exports = { FILE, load, save, num, key, range, old, central, bank, ida, monthsOf, work, running, next, needed, releaseOf, payRates, MONTHS };
