"use strict";
const test = require("node:test"), assert = require("node:assert"), vm = require("vm");
const H = require("../holidays.js"), P = require("../holiday-pages.js"), B = require("../bank-today.js"), R = require("../fetch-rbi.js");
const RBI = { now: { 2026: { Shillong: "12-24 12-25 12-26 12-30", Aizawl: "12-24 12-25 12-31", Mumbai: "12-25", Nagpur: "12-25 12-29", "New Delhi": "12-25" }, 2027: {} }, gone: {}, names: { "2026-12-25": "Christmas", "2026-12-26": "Christmas", "2026-12-29": "General Election to Municipal Corporation", "2026-12-30": "Death Anniversary of U Kiang Nangbah", "2026-12-31": "New Year's Eve" } };
const years = H.load().map((o) => P.prepare(o, RBI));
const say = (T, lang = "en") => { const L = B.areas(years, RBI, T), D = B.dataFor(L, lang, () => ""); return { L, D, S: B.bankSay(D, B.WORDS[lang], T) }; };
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/* ---- RBI's page, in its own markup ---- */
const OFFICES = ["Agartala", "Ahmedabad", "Aizawl", "Belapur", "Bengaluru", "Bhopal", "Bhubaneswar", "Chandigarh", "Chennai", "Dehradun", "Gangtok", "Guwahati", "Hyderabad", "Imphal", "Itanagar", "Jaipur", "Jammu", "Kanpur", "Kochi", "Kohima", "Kolkata", "Lucknow", "Mumbai", "Nagpur", "New Delhi", "Panaji", "Patna", "Raipur", "Ranchi", "Shillong", "Shimla"];
const html = (title, days, names, mark = "•") => { const nums = [...new Set(Object.values(days).flat())].sort((a, b) => a - b), th = (s) => `<th class="tableheader" ><span class="dop_header">${s}</span> </th>`;
  return `<select><option value="1">Agartala</option></select><table class="tablebgforholiday"><tr>${th(title)}${nums.map(th).join("")}</tr>${OFFICES.map((o) => `<tr><td >${o}</td>${nums.map((n) => (days[o] || days.all || []).includes(n) ? `<td align="center"><span aria-hidden="true">${mark}</span><span class="HideText">Holiday under Negotiable Instruments Act</span></td>` : `<td width="25px">&nbsp;</td>`).join("")}</tr>`).join("")}</table>
    <table class="tablebg"><tr><td><span>•</span></td><td>Holiday under Negotiable Instruments Act</td></tr></table><table><tr><td>Holiday Description</td><td>Day</td></tr>${Object.entries(names).map(([d, n]) => `<tr><td>${n}</td><td>${d}</td></tr>`).join("")}</table>`; };
const fresh = () => ({ read: "", now: {}, gone: {}, names: {}, changed: {}, wait: {}, log: [] });

test("RBI's matrix is read as offices and days; another month's answer is refused", () => {
  const p = R.parse(html("June 2027", { all: [16], Aizawl: [15, 30] }, { 15: "YMA Day", 16: "Muharram (Ashoora)" }), 2027, 6);
  assert.strictEqual(Object.keys(p.offices).length, OFFICES.length); assert.deepStrictEqual(p.offices.Aizawl, ["15", "30"]); assert.deepStrictEqual(p.offices.Patna, ["16"]); assert.strictEqual(p.names["16"], "Muharram (Ashoora)");
  assert.throws(() => R.parse(html("May 2027", { all: [16] }, {}), 2027, 6), /no table/); assert.throws(() => R.parse("<html>Service Unavailable</html>", 2027, 6), /no table/);
});
test("a moved holiday is taken at once; a list with many marks missing only when it comes back three times", () => {
  const S = fresh(), read = (d, n = {}) => R.take(S, 2027, 6, R.parse(html("June 2027", d, n), 2027, 6), "2027-06-14");
  assert.strictEqual(read({ all: [16] }, { 16: "Muharram" }), ""); assert.strictEqual(S.changed[2027], undefined);      // the first reading is no change
  assert.strictEqual(read({ all: [16] }, { 16: "Muharram" }), "");
  assert.match(read({ all: [17] }, { 17: "Muharram" }), /^2027-06-14 2027: added 06-17 \(31 offices\); removed 06-16 \(31 offices\)$/);
  assert.deepStrictEqual([S.now[2027].Patna, S.gone[2027].Patna, S.changed[2027], S.names["2027-06-17"], S.names["2027-06-16"]], ["06-17", "06-16", "2027-06-14", "Muharram", undefined]);
  for (const n of [1, 2]) { assert.match(read({ Aizawl: [15] }), new RegExp(`30 marks missing, not taken yet \\(${n}\\. time\\)`)); assert.strictEqual(S.now[2027].Patna, "06-17"); }
  assert.match(read({ Aizawl: [15] }), /removed/); assert.strictEqual(S.now[2027].Patna, "");
  assert.match(read({ Aizawl: [15], Nagpur: [21] }, { 21: "General Election" }), /added 06-21 \(Nagpur\)/);
});
test("the updater asks month by month, and a failed answer keeps the list as it was", async () => {
  const asked = [], get = (bad) => async (u, o = {}) => { const q = new URLSearchParams(String(o.body || "")), m = Number(q.get("drMonth")), y = Number(q.get("drYear")); if (o.method === "POST") asked.push(`${y}-${m}`);
    return { ok: !(bad && m), status: bad && m ? 503 : 200, headers: { getSetCookie: () => ["a=1; path=/"] }, text: async () => o.method === "POST" ? html(`${H.MONTHS.en[m - 1]} ${y}`, { all: [m + 9] }, { [m + 9]: "Test Day" }) : `<input id="__VIEWSTATE" value="x&amp;y" />` }; };
  const S = await R.main({ get: get(false), state: fresh(), today: "2026-11-20", save: false, force: true });
  assert.deepStrictEqual([asked.slice(0, 3), asked.length], [["2026-11", "2026-12", "2027-1"], 14]); assert.strictEqual(S.now[2027].Patna.split(" ").length, 12); assert.ok(S.read);
  const was = JSON.stringify(S.now), again = await R.main({ get: get(true), state: S, today: "2026-11-20", save: false, force: true }); assert.strictEqual(JSON.stringify(again.now), was);
  assert.strictEqual((await R.main({ get: () => assert.fail("asked too soon"), state: { ...S, read: new Date().toISOString() }, today: "2026-11-20", save: false, force: false })).read.length, 24);
});
test("RBI's later changes reach the state's bank days, and only those", () => {
  const base = H.loadRBI(), c = JSON.parse(JSON.stringify(base)), up = ["Lucknow", "Kanpur"], get = (r, s) => P.prepare(H.load().find((o) => o.year === 2027), r).areas.find((a) => a.slug === s);
  const day = "2027-07-20", was = get(base, "uttar-pradesh").days.length;                                       // a Tuesday nobody has off
  for (const f of up) c.now[2027][f] += " 07-20"; c.now[2027].Nagpur += " 07-20"; c.names[day] = "General Election to Municipal Corporation";
  const a = get(c, "uttar-pradesh"); assert.deepStrictEqual([a.days.length, a.days.find((x) => x.d === day).n, a.rbi.add.includes(day)], [was + 1, "Election day", true]);
  const m = get(c, "maharashtra"); assert.ok(!m.days.some((x) => x.d === day)); assert.deepStrictEqual(m.rbi.part.find(([d]) => d === day), [day, ["Nagpur"]]);
  c.now[2027].Lucknow = c.now[2027].Lucknow.replace("10-02 ", ""); c.gone = { 2027: { Lucknow: "10-02" } }; assert.ok(get(c, "uttar-pradesh").days.some((x) => x.d === "2027-10-02"), "still a holiday at the other office");
  c.now[2027].Kanpur = c.now[2027].Kanpur.replace("10-02 ", ""); c.gone[2027].Kanpur = "10-02"; assert.ok(!get(c, "uttar-pradesh").days.some((x) => x.d === "2027-10-02"));
  assert.ok(get(base, "jharkhand").days.some((x) => x.d === "2027-04-01"), "a day RBI never had stays");
  for (const d of Object.keys(base.names)) assert.ok(!/[A-Za-z]/.test(H.nm(H.rbiName(base, d), "hi")), `${base.names[d]} has no Hindi`);
});

/* ---- The page ---- */
test("the answer for a day: Sundays, second and fourth Saturdays, state holidays, all-India holidays", () => {
  assert.match(say("2026-12-26").S.lede, /^Today, Saturday, 26 December 2026, banks are closed all over India: it is the fourth Saturday of the month\. Tomorrow, Sunday, 27 December, banks are closed all over India, as on every Sunday\. They open again on Monday, 28 December\.$/);
  assert.match(say("2026-12-30").S.lede, /^Today, Wednesday, 30 December 2026, banks are open, except in Meghalaya \(U Kiang Nangbah's Death Anniversary\)\. Tomorrow, Thursday, 31 December, banks are open, except in Mizoram \(New Year's Eve\)\.$/);
  assert.match(say("2027-01-25").S.lede, /Tomorrow, Tuesday, 26 January, banks are closed in every state on our list for Republic Day\.$/);
  assert.match(say("2027-04-01").S.today, /closed in most states for [^.]+\. They are open in Himachal Pradesh, Meghalaya and Sikkim\.|closed in most states\. They are open in Himachal Pradesh, Meghalaya and Sikkim\./);
  assert.match(say("2027-10-01").S.sat, /^No\. Saturday, 2 October, is a holiday in every state on our list\.$/);
  assert.match(say("2026-12-28").S.sat, /^Yes, in most states: Saturday, 2 January, .* It is a holiday in Kerala and Mizoram\.$/);
  assert.match(say("2026-12-28").S.next, /^On Wednesday, 30 December, banks close in Meghalaya\. .*Tuesday, 26 January 2027 \(Republic Day\)/);       // an election in Nagpur alone is not a state holiday
  assert.match(say("2026-12-28").S.week, /29 December[^\n]*?Open in most states<\/b><small>Maharashtra \(Nagpur only\): Election day<\/small>/);
  assert.match(say("2027-12-31").S.lede, /the bank list for that year is not out yet\.$/); assert.match(say("2026-12-26", "hi").S.lede, /^आज, शनिवार, 26 दिसंबर 2026 को पूरे भारत में बैंक बंद हैं, क्योंकि यह महीने का चौथा शनिवार है।/);
});
test("every state's answer agrees with its list on every day of the year", () => {
  for (let T = "2026-12-28"; T < "2027-12-30"; T = add(T, 1)) { const { L, S } = say(T); if (T > "2027-02-15" && Number(T.slice(8)) % 5) continue;
    L.forEach((a, k) => [T, add(T, 1)].forEach((d, i) => { const y = years.find((o) => String(o.year) === d.slice(0, 4)), list = y && y.areas.find((x) => x.slug === a.slug); if (!list) return;
      const shut = P.bankOff(d) || list.days.some((x) => x.d === d), got = [...S.state(k).matchAll(/class="big (\w*)"/g)].map((m) => m[1]); assert.strictEqual(got[i], shut ? "no" : "ok", `${a.name} ${d}`); })); }
});
test("the page's script runs on its own in a browser and writes what the build wrote", () => {
  for (const lang of ["en", "hi"]) { const { D, S } = say("2027-01-14", lang), box = vm.createContext({}); vm.runInContext(B.bankSay.toString(), box); box.D = D; box.W = B.WORDS[lang];
    const r = vm.runInContext(`(function(){var s=bankSay(D,W,"2027-01-14");return JSON.stringify([s.lede,s.today,s.tomorrow,s.sat,s.next,s.week,s.states,s.soon,s.state(-1),s.state(3)])})()`, box);
    assert.strictEqual(r, JSON.stringify([S.lede, S.today, S.tomorrow, S.sat, S.next, S.week, S.states, S.soon, S.state(-1), S.state(3)])); assert.ok(!/undefined|NaN|\{\d\}|null/.test(r), r.match(/.{40}(undefined|NaN|\{\d\}|null).{20}/)?.[0]);
    if (lang === "hi") assert.ok(!/[A-Za-z]{3,}/.test(r.replace(/<[^>]+>/g, "").replace(/\\n|&amp;/g, "")), r.replace(/<[^>]+>/g, "").match(/[A-Za-z]{3,}.{30}/)?.[0]); }
});
