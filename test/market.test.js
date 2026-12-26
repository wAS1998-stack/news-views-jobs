"use strict";
const test = require("node:test"), assert = require("node:assert"), vm = require("vm"), fs = require("fs"), path = require("path");
const F = require("../fetch-market.js"), M = require("../market.js"), HP = require("../holiday-pages.js"), H = require("../holidays.js");
const X = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "market", "nse.json"), "utf8")), data = F.load();
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10), dow = (d) => new Date(d + "T00:00:00Z").getUTCDay(), copy = (o) => JSON.parse(JSON.stringify(o));
const fresh = () => ({ read: "", at: 0, circ: "", years: {}, special: {}, wait: {}, log: [] });
const file = async (u) => { const t = X.texts[u.split("/").pop().replace(".pdf", "")]; if (!t) throw new Error("HTTP 404"); return t; };
/* The weekday holidays of 2027 as I read them in NSE's circular 78111 and BSE's notice 20261222-8. */
const SHUT = "01-26 03-10 03-22 03-26 04-14 04-15 04-19 05-17 06-16 10-29".split(" ").map((d) => "2027-" + d), PAY = [...SHUT, "2027-02-19", "2027-04-01", "2027-04-07", "2027-05-20"];

/* ---- fetch-market.js ---- */
test("the yearly circulars are read completely, and the file holds what they say", () => {
  for (const [k, f, n] of [["eq", "CMTR78111", 19], ["cd", "CD78114", 23], ["com", "COM78146", 20], ["st", "CMPT78129", 23]]) { const p = F.parseList(X.texts[f]); assert.strictEqual(p.year, "2027"); assert.strictEqual(Object.keys(p.days).length, n); assert.deepStrictEqual(Object.fromEntries(Object.entries(data.years["2027"][k]).filter(([d]) => !(data.years["2027"].more || {})[d])), p.days, f); }
  for (const [f, n] of [["CMTR71775", 19], ["CD71962", 23], ["COM71784", 20]]) { const p = F.parseList(X.texts[f]); assert.strictEqual(p.year, "2026"); assert.strictEqual(Object.keys(p.days).length, n, f); }
  assert.deepStrictEqual(Object.keys(F.parseList(X.texts.CMTR78111).days).filter((d) => dow(d) % 6).sort(), SHUT); assert.deepStrictEqual(Object.keys(F.parseList(X.texts.CMPT78129).days).filter((d) => dow(d) % 6).sort(), [...PAY].sort());
  assert.deepStrictEqual(F.parseList(X.texts.COM78146).days["2027-01-01"], ["New year", "o", "c"]); assert.deepStrictEqual(F.parseList(X.texts.COM78146).days["2027-03-10"], ["Id-Ul-Fitr (Ramadan Eid)", "c", "o"]);
});
test("a circular that does not fit is refused as a whole", () => {
  const t = X.texts.CMTR78111;
  assert.strictEqual(F.parseList(t.replace("March 10,2027", "March 11,2027")), null, "weekday"); assert.strictEqual(F.parseList(t.replace(/ 4 March 26,2027 \n?Friday \n?Good Friday/, "")), null, "a missing number");
  assert.strictEqual(F.parseList(t.replace(/calendar year 2027/g, "calendar year 2028")), null, "the year"); assert.strictEqual(F.parseList("Trading holidays for the calendar year 2027"), null); assert.strictEqual(F.parseList(""), null);
  assert.strictEqual(F.parseList(t.slice(0, t.indexOf("The holidays falling"))), null, "one table only");
});
test("the hours of Muhurat trading come from two circulars that agree", () => {
  assert.deepStrictEqual(F.parseMuhurat(X.texts.CD76972, X.texts.CMTR76941), { d: "2026-11-08", from: "14:20", to: "15:30" }); assert.deepStrictEqual(F.parseMuhurat(X.texts.CD70321, X.texts.CMTR70319), { d: "2025-10-21", from: "13:45", to: "14:45" });
  assert.strictEqual(F.parseMuhurat(X.texts.CD70321, X.texts.CMTR76941), null); assert.strictEqual(F.parseMuhurat("", X.texts.CMTR76941), null);
  assert.deepStrictEqual(F.parseMuhurat(X.texts.CD76972.replace("14:20", "13:20"), X.texts.CMTR76941), { d: "2026-11-08" });      // the times differ: only the day is taken
});
test("a holiday that is added later counts at once, a missing one after three readings", async () => {
  const m = fresh(); await F.circulars(m, X.rows.dec25, "2025-12-24", file); assert.ok(!m.years["2026"].eq["2026-01-15"]);
  const say = F.take(m, F.parseFeed(X.trading, X.clearing), "2026-01-10");
  assert.ok(say.includes("shares added 2026-01-15 Municipal Corporation Election - Maharashtra")); assert.deepStrictEqual(m.years["2026"].more["2026-01-15"], ["2026-01-10", ""]); assert.ok(m.years["2026"].com["2026-01-15"].join().endsWith(",c,o"));
  assert.deepStrictEqual(F.take(m, F.parseFeed(X.trading, X.clearing), "2026-01-11"), []);
  const less = copy(X.trading); less.CM = less.CM.filter((r) => r.tradingDate !== "26-Jun-2026");
  for (const n of [1, 2]) { assert.deepStrictEqual(F.take(m, F.parseFeed(less, X.clearing), "2026-01-12"), [], n + ". time"); assert.ok(m.years["2026"].eq["2026-06-26"]); }
  F.take(m, F.parseFeed(X.trading, X.clearing), "2026-01-13"); assert.deepStrictEqual(m.wait, {});                                 // back again: the count starts anew
  for (let n = 0; n < 3; n++) F.take(m, F.parseFeed(less, X.clearing), "2026-01-14"); assert.ok(!m.years["2026"].eq["2026-06-26"]); assert.deepStrictEqual(m.years["2026"].less["2026-06-26"], ["Muharram", "2026-01-14"]);
  const odd = copy(X.trading); odd.CM.find((r) => r.tradingDate === "20-Oct-2026").weekDay = "Monday"; for (let n = 0; n < 4; n++) F.take(m, F.parseFeed(odd, X.clearing), "2026-01-15"); assert.ok(m.years["2026"].eq["2026-10-20"], "a slip in the list removes nothing");
  assert.throws(() => F.parseFeed({ CM: [] }, {}), /no list/); assert.throws(() => F.parseFeed({ CM: [{ tradingDate: "soon", description: "x" }] }, {}), /odd row/);
});
test("circulars: next year's lists, a polling day, the Budget session on a Sunday, Muhurat trading", async () => {
  const m = fresh(), a = await F.circulars(m, X.rows.dec25, "2025-12-24", file);
  assert.deepStrictEqual(["eq", "cd", "com"].map((k) => Object.keys(m.years["2026"][k]).length), [19, 23, 20]); assert.strictEqual(m.years["2026"].docs.eq[2], "https://nsearchives.nseindia.com/content/circulars/CMTR71775.pdf"); assert.ok(a.some((s) => /^list 2026 st: HTTP 404/.test(s)));
  const b = await F.circulars(m, X.rows.jan26, "2026-01-12", file); assert.ok(b.some((s) => /^shares added 2026-01-15 Municipal Corporation Election in Maharashtra/.test(s)), b.join("\n"));
  assert.deepStrictEqual(m.years["2026"].more["2026-01-15"], ["2026-01-12", "https://nsearchives.nseindia.com/content/circulars/CMTR72260.pdf"]); assert.deepStrictEqual(m.special["2026-02-01"], { k: "live", why: "Presentation of Union Budget", u: "https://nsearchives.nseindia.com/content/circulars/CMTR72349.pdf", on: "2026-01-16" });
  await F.circulars(m, X.rows.oct26, "2026-10-22", file); assert.deepStrictEqual(m.special["2026-11-08"], { k: "muhurat", from: "14:20", to: "15:30", u: "https://nsearchives.nseindia.com/content/circulars/CMTR76941.pdf", on: "2026-10-19" });
  assert.deepStrictEqual(await F.circulars(m, X.rows.oct26, "2026-10-23", file), []);                                              // nothing twice
  const n = fresh(); await F.circulars(n, X.rows.sep25, "2025-10-01", file); assert.deepStrictEqual([n.special["2025-10-21"].from, n.special["2025-10-21"].to], ["13:45", "14:45"]);
});
test("a whole reading: asks at most every five hours, survives one source that fails", async () => {
  const answer = (o) => ({ ok: true, json: async () => o, arrayBuffer: async () => new TextEncoder().encode("x").buffer }), now = Date.parse("2026-12-27T03:00:00Z"), asked = [];
  const get = (bad) => async (u) => { asked.push(u); if (bad.test(u)) return { ok: false, status: 403 }; return answer(/clearing/.test(u) ? X.clearing : /trading/.test(u) ? X.trading : { data: [] }); }, m = copy(data);
  let r = await F.main({ now, M: m, save: false, force: true, get: get(/none/), text: async () => "" }); assert.strictEqual(r.status, "ok"); assert.strictEqual(m.read, "2026-12-27"); assert.deepStrictEqual(m.years["2027"], data.years["2027"]); assert.match(asked[2], /circulars\?fromDate=\d\d-12-2026&toDate=27-12-2026$/);
  asked.length = 0; r = await F.main({ now: now + 36e5, M: m, save: false, force: false, get: get(/none/) }); assert.match(r.status, /^read 1 h ago/); assert.deepStrictEqual(asked, []);
  r = await F.main({ now: now + 9e7, M: m, save: false, force: true, get: get(/circulars/) }); assert.strictEqual(r.status, "ok"); assert.match(r.notes[0], /^circulars: HTTP 403/); assert.strictEqual(m.circ, "2026-12-27");
  r = await F.main({ now: now + 2e8, M: m, save: false, force: true, get: get(/./) }); assert.strictEqual(r.status, "failed"); assert.strictEqual(m.read, "2026-12-28", "the day of the last reading stays");
});

/* ---- The answers ---- */
const box = (T, m = -1, lang = "en", D = data) => M.mkSay(M.dataFor(D, lang, T), M.WORDS[lang], T, m);
test("every day of 2027: open or closed, settlement and expiry as the lists say", () => {
  const off = (d) => dow(d) % 6 === 0 || SHUT.includes(d), nopay = (d) => dow(d) % 6 === 0 || PAY.includes(d), nice = (d) => `${H.DAYS.en[dow(d)]}, ${+d.slice(8)} ${H.MONTHS.en[+d.slice(5, 7) - 1]}`, up = (d) => { do d = add(d, 1); while (off(d)); return d; };
  const expiry = (w, T) => { for (let t = T; ; t = add(t, 1)) if (dow(t) === w) { let x = t; while (off(x)) x = add(x, -1); if (x >= T) return x; } };
  for (let T = "2027-01-01", n = 0; T <= "2027-12-20"; T = add(T, 1)) {
    const S = box(T), hi = box(T, -1, "hi"), mu = T === "2027-10-29";
    assert.match(S.lede, mu ? /^Only for Muhurat trading\./ : off(T) ? /^No\. The share market is closed today/ : /^Yes\. The share market is open today/, T); assert.match(hi.lede, mu ? /^केवल मुहूर्त/ : off(T) ? /^नहीं।/ : /^हां।/, T);
    assert.strictEqual(S.open, !off(T), T); if (off(T)) assert.ok(S.lede.includes(nice(up(T))), T + S.lede); assert.ok(S.exp.includes(`Nifty expiry is ${nice(expiry(2, T))}`) && S.exp.includes(`Sensex expiry is ${nice(expiry(4, T))}`), T + " " + S.exp);
    let p = off(T) ? up(T) : T; do p = add(p, 1); while (nopay(p)); assert.ok(S.pay.includes(`settled on ${nice(p)}:`), T + S.pay);
    for (const v of [...Object.values(S), ...Object.values(hi)]) assert.ok(!/undefined|NaN|null|\{\d\}/.test(String(v)), T + String(v)); for (const v of Object.values(hi)) assert.ok(!/\b(?!NSE|BSE|T|b|td|tr|small|class|div|ok|no|big|off|full|p|true|false|p)[A-Za-z]{2,}/.test(String(v)), T + String(v).slice(0, 300)); n++;
  }
});
test("special days: Muhurat hours, the Budget Sunday, a polling day, settlement holidays", () => {
  assert.match(box("2026-11-08").lede, /^Only for Muhurat trading\. Today, Sunday, 8 November 2026, is a stock market holiday, Diwali \(Laxmi Pujan\), with a special session from 2:20 pm to 3:30 pm\./); assert.match(box("2026-11-08", 870).box, /Open now.*Open until 3:30 pm: 1 h to go/); assert.match(box("2026-11-08", 700).box, /Trading starts at 2:20 pm, in 2 h 40 min\./); assert.match(box("2026-11-08", 940).box, /Closed now/);
  assert.match(box("2027-10-29").lede, /special session of about an hour/); assert.match(box("2027-10-28").tomorrow, /^Only for Muhurat trading\. Tomorrow, Friday, 29 October/);
  const m = copy(data); m.special["2026-02-01"] = { k: "live", why: "Presentation of Union Budget" }; assert.match(box("2026-02-01", -1, "en", m).lede, /^Yes, for a special session\. NSE has announced live trading today, Sunday, 1 February 2026 \(Union Budget\)\./); assert.match(box("2026-01-31", -1, "hi", m).tomorrow, /^हां, विशेष सत्र के लिए।.*\(केंद्रीय बजट\)/); assert.ok(box("2026-01-31", -1, "en", m).lede.includes("opens again tomorrow, Sunday, 1 February"));
  assert.match(box("2026-01-15").lede, /closed today, Thursday, 15 January 2026, for Municipal elections in Maharashtra\. It opens again tomorrow, Friday, 16 January/); assert.match(box("2026-01-14").pay, /settled on Friday, 16 January/); assert.match(box("2027-02-18").pay, /settled on Monday, 22 February/); assert.match(box("2027-02-19").pay, /settled on Monday, 22 February/);
  assert.match(box("2026-11-09").isExp, /^Yes\. Nifty contracts on NSE expire today, Monday, 9 November/); assert.match(box("2026-11-09").expBox, /It moves because Tuesday, 10 November is a holiday \(Diwali \(Balipratipada\)\)|It moves because Tuesday, 10 November is a holiday \(Diwali, Balipratipada\)/);
  assert.match(box("2027-01-25").isExp, /^Yes\. Nifty/); assert.match(box("2027-04-13").isExp, /^Yes\. Nifty and Sensex contracts both expire today/); assert.match(box("2027-01-26").isExp, /^No\. Today, Tuesday, 26 January, is not an expiry day/);
});
test("the clock on a trading day, before a weekend and in a year without a list", () => {
  const at = (T, h, m, lang) => box(T, h * 60 + m, lang).box;
  assert.match(at("2026-12-28", 8, 0), /Trading starts at 9:15 am, in 1 h 15 min\./); assert.match(at("2026-12-28", 9, 5), /pre-open session is running/); assert.match(at("2026-12-28", 9, 15), /Open now.*Open until 3:30 pm: 6 h 15 min to go/); assert.match(at("2026-12-28", 15, 29), /1 min to go/);
  assert.match(at("2026-12-28", 15, 30), /Closed now.*Futures and options trade until 3:45 pm\. Next trading day: Tuesday, 29 December/); assert.match(at("2026-12-28", 15, 45), /Trading starts again on Tuesday, 29 December at 9:15 am, in 17 h 30 min\./); assert.match(at("2027-01-01", 23, 0), /Trading starts again on Monday, 4 January at 9:15 am, in 2 days 10 h\./);
  assert.match(at("2026-12-26", 12, 0), /in 1 day 21 h\./); assert.match(at("2026-12-28", 14, 0, "hi"), /अभी खुला है.*दोपहर 3:30 बजे तक खुला है। 1 घंटे 30 मिनट बाकी।/);
  assert.match(box("2028-01-05").lede, /holiday list for that year is not in yet/); assert.match(box("2028-01-08").lede, /^No\./); assert.match(box("2027-12-30").next, /not known yet/);
  assert.match(box("2027-03-12").seg, /5:00 pm to 11:55 pm/); assert.match(box("2027-03-15").seg, /5:00 pm to 11:30 pm/); assert.match(box("2027-11-05").seg, /11:30 pm/); assert.match(box("2027-11-08").seg, /11:55 pm/);
  assert.match(box("2027-01-01").seg, /day session<small>[^<]*<\/small><\/td><td><b class="ok">Open.*evening session<small>[^<]*<\/small><\/td><td><b class="no">Closed/);
});
test("the function runs on its own, as it does in the page", () => {
  const ctx = {}; vm.createContext(ctx); vm.runInContext(M.mkSay.toString() + ";this.f=mkSay", ctx); assert.ok(!/=>|`|\bconst\b|\blet\b/.test(M.mkSay.toString()), "old phones");
  for (const [T, m] of [["2027-01-26", 600], ["2027-05-17", 1100], ["2027-10-29", 800]]) assert.deepStrictEqual(JSON.parse(JSON.stringify(ctx.f(copy(M.dataFor(data, "hi", T)), copy(M.WORDS.hi), T, m))), JSON.parse(JSON.stringify(box(T, m, "hi"))));
});
test("names: every day of every list has a Hindi form; an unknown reason is not shown in English there", () => {
  for (const c of Object.values(M.closed(data))) { assert.ok(!/[a-z]/i.test(M.nameOf(c.raw, "hi")), c.raw); assert.ok(!/एक्सचेंज की/.test(M.nameOf(c.raw, "hi")), c.raw); }
  assert.strictEqual(M.nameOf("Mourning for a leader", "hi"), "एक्सचेंज की घोषित छुट्टी"); assert.strictEqual(M.nameOf("Mourning for a leader"), "Mourning for a leader");
  assert.strictEqual(M.nameOf("Id-E-Milad"), "Milad-un-Nabi"); assert.strictEqual(M.nameOf("Municipal Corporation Election - Maharashtra"), "Municipal elections in Maharashtra");
});
test("2027 in numbers", () => {
  const Y = M.yearOf(data, "2027"); assert.deepStrictEqual(Y.week, SHUT); assert.strictEqual(Y.trade.length, 251); assert.strictEqual(Y.lost.length, 9); assert.deepStrictEqual(Y.free.map((b) => b.from + " " + b.days), ["2027-03-20 3", "2027-03-26 3", "2027-04-17 3", "2027-05-15 3", "2027-10-29 3"]);
  assert.deepStrictEqual(Y.only.map((d) => d + " " + Y.settle(d)), ["2027-02-19 2027-02-22", "2027-04-01 2027-04-02", "2027-04-07 2027-04-08", "2027-05-20 2027-05-21"]); assert.strictEqual(Y.months.reduce((n, m) => n + m.trade, 0), 251);
  assert.deepStrictEqual([...Y.nifty, ...Y.sensex].filter((x) => x.on !== x.due).map((x) => x.due + " " + x.on), ["2027-01-26 2027-01-25", "2027-04-15 2027-04-13"]); assert.strictEqual(Y.nifty.filter((x) => x.month).length, 12); assert.strictEqual(Y.sensex.filter((x) => x.month).length, 12);
  assert.strictEqual(M.yearFor(data, "2026-12-26"), "2027"); const m = copy(data); m.years["2028"] = copy(m.years["2027"]); assert.deepStrictEqual(["2027-12-19", "2027-12-20", "2028-01-01", "2029-03-01"].map((d) => M.yearFor(m, d)), ["2027", "2028", "2028", "2028"]);
});

/* ---- The pages ---- */
const pages = (T, D = data) => { const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), K = HP.kit;
  return M.build({ esc, SITE: { url: "https://x.in", name: "X", brand: "X" }, IST_DATE: T, adSlot: () => "", ogImage: () => undefined, head: (h) => `<title>${h.title}</title><meta content="${esc(h.desc)}">${JSON.stringify(h.ld)}`, foot: () => "", breadcrumbLd: () => ({}), faqLd: (f) => f }, { kit: K, grid: () => "", years: [{ year: 2027 }], data: D }); };
test("pages: both languages, titles that fit, no holes; files are there", () => {
  const o = pages("2026-12-26"), rel = o.pages.map((p) => p.rel); assert.deepStrictEqual(rel.sort(), ["hi/holidays/2027/stock-market/", "hi/nifty-sensex-expiry-dates/", "hi/share-market-open-today/", "holidays/2027/stock-market/", "nifty-sensex-expiry-dates/", "share-market-open-today/"]);
  for (const p of o.pages) { assert.ok(!/undefined|NaN|\[object|>null</.test(p.html.replace(/<script>[\s\S]*?<\/script>/g, "")), p.rel); const title = /<title>([^<]*)/.exec(p.html)[1], desc = /content="([^"]*)/.exec(p.html)[1]; assert.ok(title.length <= 68, `${p.rel}: ${title.length} ${title}`); assert.ok(desc.length <= 165 && desc.length > 90, `${p.rel}: ${desc.length} ${desc}`); assert.ok(!/\([^()]*\([^()]*\)\)/.test(p.html.replace(/<script>[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "")), p.rel + ": brackets in brackets"); }
  const f = Object.fromEntries(o.files); assert.deepStrictEqual(Object.keys(f).sort(), ["hi/holidays/2027/stock-market.ics", "holidays/2027/expiry-dates.ics", "holidays/2027/stock-market-holidays-2027.pdf", "holidays/2027/stock-market.ics"]); assert.strictEqual(String(f["holidays/2027/stock-market.ics"]).match(/BEGIN:VEVENT/g).length, 10); assert.strictEqual(String(f["holidays/2027/expiry-dates.ics"]).match(/BEGIN:VEVENT/g).length, 52 + 52); assert.ok(f["holidays/2027/stock-market-holidays-2027.pdf"].length > 2000);
  const list = o.pages.find((p) => p.rel === "holidays/2027/stock-market/").html; assert.strictEqual(SHUT.every((d) => list.includes(`>${+d.slice(8)} ${H.SHORT.en[+d.slice(5, 7) - 1]}<`)), true); assert.ok(list.includes("New Year's Day is not a holiday on NSE or BSE"));
});
test("pages after a change: the added day is marked, a removed one named, the Muhurat hours shown, the next year taken over", () => {
  const m = copy(data), O = m.years["2027"]; O.eq["2027-02-10"] = "Municipal Corporation Election - Maharashtra"; O.cd["2027-02-10"] = O.st["2027-02-10"] = O.eq["2027-02-10"]; O.com["2027-02-10"] = [O.eq["2027-02-10"], "c", "o"]; O.more["2027-02-10"] = ["2027-02-03", "https://nsearchives.nseindia.com/content/circulars/CMTR1.pdf"]; delete O.eq["2027-06-16"]; O.less["2027-06-16"] = ["Muharram", "2027-06-10"];
  m.special["2027-10-29"] = { k: "muhurat", from: "18:00", to: "19:00", u: "https://nsearchives.nseindia.com/content/circulars/CMTR2.pdf", on: "2027-10-01" };
  for (const p of pages("2027-02-05", m).pages) { assert.ok(!/undefined|NaN|\[object/.test(p.html.replace(/<script>[\s\S]*?<\/script>/g, "")), p.rel); if (p.rel === "holidays/2027/stock-market/") for (const s of ["Wednesday, 10 February was added on 3 February: Municipal elections in Maharashtra", "Wednesday, 16 June (Muharram) was taken off the list on 10 June", "from 6:00 pm to 7:00 pm"]) assert.ok(p.html.includes(s), s); if (p.rel === "hi/holidays/2027/stock-market/") assert.ok(p.html.includes("शाम 6:00 से शाम 7:00")); }
  const n = copy(data); n.years["2028"] = Object.fromEntries(Object.entries(n.years["2027"]).map(([k, o]) => [k, /^(eq|cd|com|st)$/.test(k) ? Object.fromEntries(Object.entries(o).map(([d, v]) => [d.replace("2027", "2028"), v])) : k === "docs" ? o : {}]));
  const o = pages("2027-12-26", n); assert.ok(o.pages.some((p) => p.rel === "holidays/2028/stock-market/")); assert.ok(o.pages.find((p) => p.rel === "nifty-sensex-expiry-dates/").html.includes("Nifty and Sensex Expiry Dates 2028")); assert.strictEqual(pages("2026-12-26", fresh()).pages.length, 0);
  assert.deepStrictEqual(M.links("2026-12-26").map((x) => x[0]), ["/holidays/2027/stock-market/", "/share-market-open-today/"]); assert.deepStrictEqual(M.links("2026-12-26", fresh()), []); assert.strictEqual(M.images("https://x.in").length, 4);
});
