"use strict";
const test = require("node:test"), assert = require("node:assert"), vm = require("vm");
const H = require("../holidays.js"), P = require("../holiday-pages.js"), B = require("../bank-today.js"), D = require("../holiday-today.js");
const RBI = { now: { 2026: { Shillong: "12-24 12-25 12-26 12-30", Aizawl: "12-24 12-25 12-31", Mumbai: "12-25", "New Delhi": "12-25" }, 2027: {} }, gone: {}, names: { "2026-12-25": "Christmas", "2026-12-26": "Christmas", "2026-12-30": "Death Anniversary of U Kiang Nangbah", "2026-12-31": "New Year's Eve" } };
const years = H.load().map((o) => P.prepare(o, RBI)), Y = years.find((o) => o.year === 2027), events = Object.assign({}, ...years.map((o) => o.events)), U = { ...P.HELP, sixDay: (h) => /five-day/i.test(h.note) };
const say = (T, lang = "en") => { const R = D.rowsOf(years, RBI, T, U); R.from = T; const X = D.dataFor(R, lang, () => "", (s) => (lang === "hi" ? P.HELP.noteHi[s] || s : s), events); return { R, X, S: D.daySay(X, D.WORDS[lang], T) }; };
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10), dow = (d) => new Date(d + "T00:00:00Z").getUTCDay(), nth = (d) => Math.ceil(d.slice(8) / 7);
const at = (r, slug) => r.X.a.find((a) => a[10] === slug);

test("the two sentences on top: plain days, some states, every state, Sundays, Saturdays, a year without lists", () => {
  assert.match(say("2027-01-04").S.lede, /^Today, Monday, 4 January 2027, is a working day\. No state on our list has a government holiday\. Tomorrow, Tuesday, 5 January, is a working day\. .* Banks are open today and tomorrow\.$/);
  assert.match(say("2027-01-13").S.tomorrow, /^Tomorrow, Thursday, 14 January, is a government holiday in Andhra Pradesh, Arunachal Pradesh, Gujarat, Jharkhand, Odisha, Telangana and Uttar Pradesh for Makar Sankranti \/ Bhogi\. Everywhere else it is a working day\.$/);
  assert.match(say("2027-01-25").S.lede, /Tomorrow, Tuesday, 26 January, is a holiday in every state on our list: Republic Day\. Banks are open today and closed tomorrow\.$/);
  assert.match(say("2027-02-06").S.tomorrow, /^Tomorrow is Sunday, 7 February: government offices and banks are closed everywhere\.$/);
  assert.match(say("2027-02-06").S.today, /^Today, Saturday, 6 February 2027, is the first Saturday of the month\. State offices are closed in 15 states and territories and open in Andhra Pradesh, Assam, Gujarat, Himachal Pradesh, Karnataka, Kerala, Nagaland, Odisha, Sikkim and Telangana\. In Bihar, Jammu & Kashmir, Jharkhand, Uttar Pradesh and Uttarakhand, offices with a five-day week are closed and the others are open\.$/);
  assert.match(say("2027-01-08").S.tomorrow, /^Tomorrow, Saturday, 9 January, is a government holiday in Manipur/);
  assert.match(say("2026-12-28").S.lede, /^Today, Monday, 28 December, and tomorrow, Tuesday, 29 December, are weekdays\. .* Banks are open today and tomorrow\.$/);
  assert.match(say("2027-01-13").S.hing, /^Kuch states mein\. Kal Guruvar, 14 January ko .* aur Uttar Pradesh mein sarkari chhutti hai/);
  assert.match(say("2027-01-13", "hi").S.tomorrow, /^कल, गुरुवार, 14 जनवरी को आंध्र प्रदेश, .* में सरकारी छुट्टी है \(मकर संक्रांति \/ भोगी\)। बाकी जगह कामकाजी दिन है।$/);
});
test("every list's answer agrees with its order on every day it carries", () => {
  for (let T = "2027-01-01"; T < "2027-12-30"; T = add(T, 7)) { const r = say(T);
    for (const l of Y.lists) for (let i = 0; i < 7; i++) { const d = add(T, i), a = at(r, l.slug), got = r.S.one(a, d)[0]; if (d > "2027-12-31") break;
      const H0 = l.public.filter((h) => h.d === d && h.note !== "banks"), odd = l.public.some((h) => /^the order prints/.test(h.note) && (h.d === d || h.note.endsWith(` ${Number(d.slice(8))} ${H.MONTHS.en[H.monOf(d)]}`)));
      const full = H0.some((h) => !/ only$|^half-day|five-day|^the order prints/.test(h.note)), sat = dow(d) === 6 && !(l.workSat || []).includes(d), week = dow(d) === 0 || (sat && !l.mix && (l.off === "all" || nth(d) === 2 || (l.off === "24" && nth(d) === 4)));
      const want = full || dow(d) === 0 ? 1 : week ? 1 : odd ? 2 : H0.some((h) => /five-day|^half-day/.test(h.note)) ? 3 : H0.length ? 0 : dow(d) === 6 && l.mix ? 3 : 0;
      assert.strictEqual(got, want, `${l.name} ${d}: ${JSON.stringify(H0)}`); } }
});
test("banks: the same answer as the bank page gives", () => {
  for (const T of ["2027-01-01", "2027-01-14", "2027-03-22", "2027-04-01", "2027-10-07"]) { const r = say(T), L = B.areas(years, RBI, T);
    for (const x of L) for (const d of [T, add(T, 1)]) assert.strictEqual(r.S.bank(at(r, x.slug), d)[0], P.bankOff(d) || x.days[d] ? 1 : 0, `${x.name} ${d}`); }
});
test("dates the order leaves unclear, offices with a six-day week, Saturdays worked, districts", () => {
  const T = say("2027-03-20"); assert.strictEqual(T.S.one(at(T, "telangana"), "2027-03-22")[0], 2); assert.strictEqual(T.S.one(at(T, "telangana"), "2027-03-23")[0], 2); assert.match(T.S.one(at(T, "telangana"), "2027-03-23")[1], /^Holi: the order prints 23 March/);
  const J = say("2027-01-14"); assert.deepStrictEqual(J.S.one(at(J, "uttar-pradesh"), "2027-01-15"), [3, "Guru Gobind Singh Jayanti: not for offices on a five-day week"]); assert.deepStrictEqual(J.S.one(at(J, "jammu-kashmir"), "2027-01-13")[0], 0);
  const F = say("2027-02-25"); assert.deepStrictEqual(F.S.one(at(F, "meghalaya"), "2027-02-27").slice(0, 2), [0, D.WORDS.en.workSat]); assert.strictEqual(F.S.one(at(F, "meghalaya"), "2027-02-20")[0], 1);
  assert.match(J.S.one(at(J, "himachal-pradesh"), "2027-01-14")[1], /^Optional holiday: Makar Sankranti$/); assert.strictEqual(at(J, "tripura")[2], "");
  assert.match(J.S.states, /Uttar Pradesh<\/td><td><b class="no">Holiday<\/b><small>Makar Sankranti<\/small><\/td><td><b class="">Partly closed<\/b>/); assert.ok(!/Tripura/.test(J.S.states));
});
test("the page's script runs on its own in a browser and writes what the build wrote; the Hindi page is in Hindi", () => {
  for (const lang of ["en", "hi"]) for (const T of ["2026-12-26", "2026-12-30", "2027-01-01", "2027-01-14", "2027-03-22", "2027-10-08", "2027-12-30"]) { const { X, S } = say(T, lang), box = vm.createContext({}); vm.runInContext(D.daySay.toString(), box); box.D = X; box.W = D.WORDS[lang]; box.T = T;
    const all = (s, n) => JSON.stringify([s.lede, s.today, s.tomorrow, s.next, s.sat, s.hing, s.school, s.week, s.states, s.soon, ...Array.from({ length: n + 1 }, (_, i) => s.state(i - 1))]);
    const r = vm.runInContext(`(function(){var s=daySay(D,W,T),L=[],i;for(i=-1;i<D.a.length;i++)L.push(s.state(i));return JSON.stringify([s.lede,s.today,s.tomorrow,s.next,s.sat,s.hing,s.school,s.week,s.states,s.soon].concat(L))})()`, box);
    assert.strictEqual(r, all(S, X.a.length)); assert.ok(!/undefined|NaN|\{\d\}|null|\bclosed\b"/.test(r), `${lang} ${T}: ${r.match(/.{40}(undefined|NaN|\{\d\}|null).{20}/)?.[0]}`);
    if (lang === "hi") { const text = r.replace(/<[^>]+>/g, " ").replace(/\\n|\\"|&amp;/g, " "); assert.ok(!/[A-Za-z]{3,}/.test(text), text.match(/.{20}[A-Za-z]{3,}.{30}/)?.[0]); } }
});
test("every holiday name and note the lists use has a Hindi form", () => {
  for (const o of years) for (const l of o.lists) for (const h of l.public) { assert.ok(!/[A-Za-z]/.test(H.nm(h.n, "hi")), `${l.name}: ${h.n}`); if (h.note && !/^(closed|banks)$/.test(h.note)) assert.ok(P.HELP.noteHi[h.note], `${l.name}: ${h.note}`); }
});
test("no holiday is shown with a bank answer the page does not know", () => {                // the bank days of one state are carried for 100 days
  for (const T of ["2026-12-26", "2027-04-10", "2027-08-20"]) { const r = say(T); for (const l of Y.lists) { if (!l.bank) continue; const a = at(r, l.slug), days = new Set(l.bankDays.map((x) => x.d));
    for (const d of Object.keys(a[3])) assert.strictEqual(r.S.bank(a, d)[0], P.bankOff(d) || days.has(d) ? 1 : 0, `${l.name} ${d} from ${T}`); } }
});
