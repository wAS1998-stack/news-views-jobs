"use strict";
/* Numbers in words (wordtools.js): official Hindi spellings, English words, cheques, dates. */
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const W = require("../wordtools.js"), E = W.E;

test("Hindi one to a hundred, as printed by the Central Hindi Directorate (2024, 4.1)", () => {
  // the printed table, line by line: 1 11 21 … 91, then 2 12 22 …
  const table = `एक ग्यारह इक्कीस इकतीस इकतालीस इक्यावन इकसठ इकहत्तर इक्यासी इक्यानवे
दो बारह बाईस बत्तीस बयालीस बावन बासठ बहत्तर बयासी बानवे
तीन तेरह तेईस तैंतीस तैंतालीस तिरपन तिरसठ तिहत्तर तिरासी तिरानवे
चार चौदह चौबीस चौंतीस चौवालीस चौवन चौंसठ चौहत्तर चौरासी चौरानवे
पाँच पंद्रह पच्चीस पैंतीस पैंतालीस पचपन पैंसठ पचहत्तर पचासी पचानवे
छह सोलह छब्बीस छत्तीस छियालीस छप्पन छियासठ छिहत्तर छियासी छियानवे
सात सत्रह सत्ताईस सैंतीस सैंतालीस सत्तावन सड़सठ सतहत्तर सतासी सत्तानवे
आठ अठारह अट्ठाईस अड़तीस अड़तालीस अट्ठावन अड़सठ अठहत्तर अठासी अट्ठानवे
नौ उन्नीस उनतीस उनतालीस उनचास उनसठ उनहत्तर उनासी नवासी निन्यानवे
दस बीस तीस चालीस पचास साठ सत्तर अस्सी नब्बे सौ`.split("\n").map((l) => l.split(" "));
  const nfc = (s) => s.normalize("NFC");
  for (let n = 1; n <= 100; n++) assert.strictEqual(nfc(W.hiWord(n)), nfc(table[(n - 1) % 10][Math.floor((n - 1) / 10)]), String(n));
  assert.strictEqual(E.NW_HI.length, 100);
  assert.strictEqual(W.ROMAN.length, 100);
  assert.strictEqual(new Set(W.ROMAN).size, 100);
});

test("English words in the Indian and in the international system", () => {
  assert.strictEqual(E.nwIn(0), "Zero");
  assert.strictEqual(E.nwIn(40), "Forty");
  assert.strictEqual(E.nwIn(99), "Ninety-Nine");
  assert.strictEqual(E.nwIn(1005), "One Thousand Five");
  assert.strictEqual(E.nwIn(12345678), "One Crore Twenty-Three Lakh Forty-Five Thousand Six Hundred Seventy-Eight");
  assert.strictEqual(E.nwIn(1e9), "One Hundred Crore");
  assert.strictEqual(E.nwInt(12345678), "Twelve Million Three Hundred Forty-Five Thousand Six Hundred Seventy-Eight");
  assert.strictEqual(E.nwHi(125750), "एक लाख पच्चीस हजार सात सौ पचास");
  assert.strictEqual(E.nwHi(1e9), "एक अरब");
  assert.strictEqual(E.nwHi(1e11), "एक खरब");
});

test("every number up to a lakh reads back to itself, in both languages", () => {
  const en = {}, hi = {};
  for (let i = 0; i < 100; i++) { en[E.nw2(i)] = i; hi[E.NW_HI[i]] = i; }
  const back = (s, words, units) => { let total = 0, cur = 0; for (const w of s.split(" ")) { if (units[w] === 100) cur *= 100; else if (units[w]) { total += cur * units[w]; cur = 0; } else { assert.ok(w in words, w); cur += words[w]; } } return total + cur; };
  for (let n = 1; n <= 100000; n += n < 2000 ? 1 : 37) {
    assert.strictEqual(back(E.nwIn(n), en, { Hundred: 100, Thousand: 1e3, Lakh: 1e5, Crore: 1e7 }), n);
    assert.strictEqual(back(E.nwHi(n), hi, { "सौ": 100, "हजार": 1e3, "लाख": 1e5, "करोड़": 1e7 }), n);
  }
});

test("amounts as people type them, and as a cheque needs them", () => {
  assert.deepStrictEqual(E.nwRead("₹ 1,25,750.50"), { r: 125750, p: 50 });
  assert.deepStrictEqual(E.nwRead("Rs. 5,000/-"), { r: 5000, p: 0 });
  assert.deepStrictEqual(E.nwRead("१२३"), { r: 123, p: 0 });
  assert.deepStrictEqual(E.nwRead("12.5"), { r: 12, p: 50 });
  assert.deepStrictEqual(E.nwRead(".05"), { r: 0, p: 5 });
  assert.deepStrictEqual(E.nwRead("999.999"), { r: 1000, p: 0 });
  for (const s of ["", ".", "abc", "-5", "1e5", "12.3.4", "1234567890123456"]) assert.strictEqual(E.nwRead(s), null, s);
  const a = (s, m, i) => E.nwAmount(E.nwRead(s), m, i);
  assert.strictEqual(a("125750.50", "en"), "Rupees One Lakh Twenty-Five Thousand Seven Hundred Fifty and Fifty Paise Only");
  assert.strictEqual(a("125750.50", "hi"), "एक लाख पच्चीस हजार सात सौ पचास रुपये पचास पैसे मात्र");
  assert.strictEqual(a("50000", "cheque"), "Fifty Thousand Only");
  assert.strictEqual(a("1", "en"), "Rupee One Only");
  assert.strictEqual(a("1", "hi"), "एक रुपया मात्र");
  assert.strictEqual(a("0.75", "hi"), "पचहत्तर पैसे मात्र");
  assert.strictEqual(a("1500000", "en", true), "Rupees One Million Five Hundred Thousand Only");
  assert.deepStrictEqual([5, 999, 1000, 99999, 100000, 1234567, 1e9].map(E.nwComma), ["5", "999", "1,000", "99,999", "1,00,000", "12,34,567", "1,00,00,00,000"]);
});

test("dates in words, both ways to write a year, real days only", () => {
  assert.strictEqual(E.nwDate(15, 8, 1999, 0), "Fifteenth August Nineteen Hundred Ninety-Nine");
  assert.strictEqual(E.nwDate(15, 8, 1999, 1), "Fifteenth August One Thousand Nine Hundred Ninety-Nine");
  assert.strictEqual(E.nwDate(15, 8, 1999, 0, true), "पंद्रह अगस्त उन्नीस सौ निन्यानवे");
  assert.strictEqual(E.nwDate(15, 8, 1999, 1, true), "पंद्रह अगस्त एक हजार नौ सौ निन्यानवे");
  for (const y of [2000, 2005, 2010, 2026]) assert.strictEqual(E.nwYear(y, 0), E.nwYear(y, 1));     // one way only from 2000 to 2099
  assert.strictEqual(E.nwYear(2005, 0), "Two Thousand Five");
  assert.strictEqual(E.nwYear(1900, 0, true), "उन्नीस सौ");
  assert.deepStrictEqual([1, 2, 3, 12, 20, 21, 30, 31].map(E.nwOrd), ["First", "Second", "Third", "Twelfth", "Twentieth", "Twenty-First", "Thirtieth", "Thirty-First"]);
  assert.deepStrictEqual([[2, 2024], [2, 2023], [2, 1900], [2, 2000], [4, 2001], [12, 1999]].map(([m, y]) => E.nwDays(m, y)), [29, 28, 28, 29, 30, 31]);
  for (const [d, m, y] of [[15, 8, 1947], [26, 1, 1950], [1, 1, 2000], [29, 2, 2004], [31, 12, 2026]]) assert.strictEqual(E.nwDow(d, m, y), new Date(Date.UTC(y, m - 1, d)).getUTCDay());
});

test("pages: both languages, texts that fit, related tools that exist, one printable sheet", () => {
  const T = require("../tools.js"), en = T.buildDefs({}).map((d) => d.slug);
  for (const lang of ["en", "hi"]) {
    const L = W.tools(lang);
    assert.deepStrictEqual(L.map((d) => d.slug), W.SLUGS);
    for (const d of L) {
      assert.ok(d.title.length <= 60, d.title);
      assert.ok(d.desc.length >= 90 && d.desc.length <= 200, `${d.slug} ${lang} ${d.desc.length}`);
      assert.ok(d.faq.length >= 3);
      for (const r of d.related) assert.ok(en.includes(r), r);
      const html = JSON.stringify(d);
      assert.ok(!/undefined|NaN|\[object/.test(html.replace(/=== ?undefined/g, "")), d.slug);
    }
  }
  assert.ok(fs.statSync(path.join(__dirname, "../src", W.PDF)).size < 300000);
});
