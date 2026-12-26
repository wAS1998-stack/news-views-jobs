"use strict";
const test = require("node:test"), assert = require("node:assert"), vm = require("vm"), fs = require("fs"), path = require("path");
const S = require("../date-sheet.js"), W = require("../watch-datesheets.js"), H = require("../holidays.js"), D = S.load(), Y = D.year;
const SITE = { url: "https://news-views.in", name: "News-Views.in", brand: "News-Views.in" }, esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const make = (T = "2026-12-26", watch = {}) => S.build({ IST_DATE: T, SITE, esc, head: (o) => `<!--H${JSON.stringify([o.title, o.desc])}-->`, foot: () => "", breadcrumbLd: () => ({}), faqLd: () => ({}), adSlot: () => "<ad>" }, { watch });
const meta = (p) => JSON.parse(p.html.match(/<!--H(\[[\s\S]*?\])-->/)[1]), plain = (h) => h.replace(/<script>[\s\S]*?<\/script>/g, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&(?:nbsp|rsaquo|rarr|middot);/g, " ").replace(/\s+/g, " ");
const head = (list, title, at, papers) => papers.map((p, i) => `<item><title>${title} - ${p}</title><pubDate>${new Date(Date.parse(at) + i * 36e5).toUTCString()}</pubDate><source url="x">${p}</source></item>`).join("");

test("the data: dates in order, no Sunday, sittings and subject keys that exist, the boards' own subject counts", () => {
  for (const [k, v] of Object.entries(D.sheets)) {
    const P = S.papers(v.rows), keys = new Set(P.map((p) => p.k)), b = D.boards[v.b]; assert.ok(b, k); assert.ok([10, 11, 12].includes(v.c), k);
    for (const [i, r] of v.rows.entries()) { assert.match(r, /^20\d\d-\d\d-\d\d \S+ \| /, `${k}: ${r}`); const d = r.slice(0, 10); assert.ok(d.startsWith(`${Y}-`) && H.dow(d) !== 0, `${k}: ${d} is a Sunday or in another year`); if (i) assert.ok(d >= v.rows[i - 1].slice(0, 10), `${k}: ${d} out of order`); }
    for (const p of P) { assert.ok(v.t[p.z], `${k}: sitting ${p.z}`); assert.ok(p.n && p.n === p.n.trim(), `${k}: ${JSON.stringify(p)}`); }
    for (const q of [...v.main.split(" "), ...(v.pick || "").split(" "), ...(v.sets || []).flatMap((s) => s[2].split(" ")), ...Object.keys(v.groups || {})].filter(Boolean)) assert.ok(keys.has(S.keyOf(q)), `${k}: no paper with the key ${q}`);
    for (const t of Object.values(v.t)) assert.match(t, /^\d\d:\d\d-\d\d:\d\d(\/\d\d:\d\d-\d\d:\d\d)?$/, k);
    const seen = {}; for (const p of P) { const q = `${p.d} ${p.z} ${p.k}`; assert.ok(!seen[q], `${k}: twice ${q}`); seen[q] = 1; }
  }
  const n = (k) => new Set(S.papers(D.sheets[k].rows).map((p) => p.k)).size; assert.strictEqual(n("cbse-class-10"), 83); assert.strictEqual(n("cbse-class-12"), 121);
});
test("corrected papers: Chhattisgarh Class 12 of 22 December, Economics in Maharashtra in the afternoon", () => {
  const at = (k, n) => S.papers(D.sheets[k].rows).filter((p) => p.n === n).map((p) => p.d + " " + p.z), M = D.sheets["maharashtra-hsc"];
  assert.deepStrictEqual([at("cg-board-class-12", "Physics"), at("cg-board-class-12", "Geography"), at("cg-board-class-12", "Sociology"), at("cg-board-class-12", "Psychology"), at("cg-board-class-12", "Urdu"), at("cg-board-class-12", "Retail Marketing Management")], [["2027-03-24 A"], ["2027-03-24 A"], ["2027-04-05 A"], ["2027-04-07 A"], ["2027-04-01 A"], ["2027-04-08 A"]]);
  assert.strictEqual(at("maharashtra-hsc", "Economics").length, 1); assert.match(M.t[at("maharashtra-hsc", "Economics")[0].split(" ")[1]], /^15:00-18:00/);
});
test("Hindi pages have every subject, sentence and board in Hindi", () => {
  for (const [k, v] of Object.entries(D.sheets)) { const b = D.boards[v.b]; if (!b.n[1]) continue; assert.ok(v.n[1] && b.full[1] && b.w[1] && b.doc[1], k);
    for (const p of S.papers(v.rows)) assert.ok(D.hi[p.n], `${k}: no Hindi name for ${p.n}`); for (const i of v.info || []) assert.ok(i[2], `${k}: ${i[1]}`); for (const r of b.rules || []) assert.ok(r[1], `${k}: ${r[0]}`); for (const s of v.sets || []) assert.ok(s[1], k); }
});
test("gaps, sentences and next paper", () => {
  const x = S.shape(D, "cbse-class-10", "en"), X = S.dsKit(x.D, S.words("en")), K = x.D.d, R = X.rows(K);
  assert.strictEqual(X.say(K), "5 papers in 20 days. The longest gap is 4 days, before Science."); assert.strictEqual(X.free(["2027-02-17"], ["2027-02-22"]), 4); assert.strictEqual(X.rest(-1), "same day"); assert.strictEqual(X.rest(0), "no gap"); assert.strictEqual(X.rest(1), "1 day");
  assert.strictEqual(R.length, 5); assert.deepStrictEqual(X.next("2027-02-18", K), ["2027-02-22", ["Science"]]); assert.strictEqual(X.next("2027-03-10"), null); assert.match(X.tile("2027-02-17"), /today<small>17 February: Mathematics/); assert.match(X.tile("2027-02-16"), /today<small>16 February: Painting/); assert.match(X.tile("2027-03-10"), /all papers are over/);
  assert.match(X.table(K, "2027-02-23"), /<tr class="old"><td><b>17 February[\s\S]*<tr class="old"><td><b>22 February[\s\S]*<tr class="next"><td><b>26 February/); assert.strictEqual(X.sp("2027-02-05", "2027-02-24"), "5–24 February"); assert.strictEqual(X.sp("2027-02-16", "2027-04-09"), "16 February – 9 April");
  const b = S.shape(D, "bihar-board-class-10", "hi"), B = S.dsKit(b.D, S.words("hi")); assert.match(B.say(b.D.d), /^6 पेपर, 8 दिन में।/); assert.strictEqual(B.time(B.rows(b.D.d)[0]), "सुबह 9:30 या दोपहर 2:00"); assert.strictEqual(S.dsKit(b.D, S.words("hi"), 1).time(B.rows(b.D.d)[0]), "दोपहर 2:00 – शाम 5:15");
});
test("pages: every link has a twin, titles fit, nothing undefined, FAQ answers agree with the tables", () => {
  const R = make(), rel = new Set(R.pages.map((p) => p.rel)); assert.strictEqual(R.pages.length, Object.keys(D.sheets).length + Object.values(D.sheets).filter((v) => D.boards[v.b].n[1]).length + 2);
  for (const p of R.pages) { const [t, d] = meta(p), text = plain(p.html); assert.ok(t.length <= 68, `${t.length} ${t}`); assert.ok(d.length >= 80 && d.length <= 160, `${d.length} ${d}`); assert.ok(!/undefined|NaN|\[object|null|\{\d\}/.test(text), `${p.rel}: ${text.match(/.{30}(undefined|NaN|\[object|null|\{\d\}).{20}/)?.[0]}`);
    for (const [, u] of p.html.matchAll(/href="\/((?:hi\/)?date-sheet\/[^"#]*)"/g)) assert.ok(rel.has(u), `${p.rel} links ${u}`);
    for (const [, u] of p.html.matchAll(/href="#([a-z]+)"/g)) assert.ok(p.html.includes(`id="${u}"`), `${p.rel}: no #${u}`);
    if (p.hi) { const left = [...new Set((text.replace(/News-Views\.in|https?:\S+/g, "").match(/[A-Za-z]*[a-z][A-Za-z]*/g) || []).filter((w) => w.length > 3 && !/^(Main|ITeS|html)$/.test(w)))]; assert.deepStrictEqual(left, [], p.rel); } }
  const c = plain(R.pages.find((p) => p.rel === "date-sheet/cg-board-class-12/").html); assert.match(c, /Dates changed: The board changed the Class 12 dates on 22 December 2026 because of JEE Main/); assert.match(c, /Has the CG Board Class 12 time table 2027 changed\? Yes\./); assert.ok(!/Official PDF of the board|Copy of the board's paper/.test(c));
  assert.match(plain(R.pages.find((p) => p.rel === "date-sheet/cbse-class-12/").html), /On Tuesday, 9 March 2027, 10:30 AM – 1:30 PM\. There are 3 free days before it, after English on 5 March\./);
});
test("the scripts run in a browser and write what the build wrote", () => {
  for (const p of make().pages.filter((q) => /cbse-class-12|bihar-board-class-10|date-sheet\/$/.test(q.rel))) for (const [, js] of p.html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(js);
  for (const lang of ["en", "hi"]) { const x = S.shape(D, "cbse-class-12", lang), box = vm.createContext({}); vm.runInContext(S.dsKit.toString() + S.dsHub.toString() + `;var D=${JSON.stringify(x.D)},W=${JSON.stringify(S.words(lang))}`, box);
    for (const T of ["2026-12-26", "2027-02-27", "2027-04-12"]) assert.strictEqual(vm.runInContext(`(function(){var k=dsKit(D,W);return k.table(D.d,"${T}")+k.say(D.d)+k.tile("${T}")})()`, box), ((k) => k.table(x.D.d, T) + k.say(x.D.d) + k.tile(T))(S.dsKit(x.D, S.words(lang)))); }
});
test("holidays between the papers come from the state's own order", () => {
  const off = (k, l = "en") => S.daysOff(S.shape(D, k, l), Y, l).map((r) => r.slice(0, 2).join(" ")); assert.deepStrictEqual(off("up-board-class-10"), ["2027-02-20 Guru Ravidas Jayanti"]); assert.ok(off("cbse-class-12").some((r) => /^2027-03-26 Good Friday$/.test(r))); assert.ok(off("cg-board-class-12", "hi").every((r) => !/[A-Za-z]/.test(r)));
});
test("the season is over after the last paper: no links any more, the pages stay", () => {
  const last = Object.values(D.sheets).map((v) => v.rows[v.rows.length - 1].slice(0, 10)).sort().pop(), R = make(new Date(Date.parse(last) + 864e5).toISOString().slice(0, 10)); assert.strictEqual(R.live, false); assert.strictEqual(R.foot(), ""); assert.strictEqual(R.stateLink("bihar"), ""); assert.strictEqual(R.home(), ""); assert.ok(R.pages.length > 30);
  const A = make(); assert.match(A.home("hi"), /href="\/hi\/date-sheet\/bihar-board-class-12\/"/); assert.match(A.stateLink("bihar"), /Bihar Board Class 10 Time Table 2027/); assert.strictEqual(A.stateLink("sikkim"), "");
});

/* ---- the watcher ---- */
const rows = fs.readFileSync(path.join(__dirname, "fixtures", "datesheets", "headlines.tsv"), "utf8").trim().split("\n").map((l) => l.split("\t")), xml = (y, id) => rows.filter((r) => r[0] === String(y) && r[1] === id).map(([, , at, p, t]) => `<item><title>${esc(t)} - x</title><pubDate>${new Date(at + ":00Z").toUTCString()}</pubDate><source url="x">${esc(p)}</source></item>`).join("");
const alarms = (y, id) => { const X = xml(y, id), A = []; let from = 0; for (let i = 0; i < 9; i++) { const v = W.changed(X, id, String(y), from); if (!v) break; A.push(v.on + (v.c ? ` ${v.c}` : "")); from = Date.parse(v.on) + 9 * 864e5; } return A; };
test("changed dates: every change of two seasons is noticed, and nothing else", () => {
  const all = (y) => Object.fromEntries(Object.keys(W.NAMES).map((id) => [id, alarms(y, id)]).filter(([, a]) => a.length));
  assert.deepStrictEqual(all(2026), { cbse: ["2025-12-30"], "up-board": ["2025-11-12"], "mp-board": ["2026-01-13"], telangana: ["2025-12-16 12"], andhra: ["2025-12-20 12"] });
  assert.deepStrictEqual(all(2027), { "cg-board": ["2026-12-22 12"], "west-bengal": ["2026-12-05 10"] });
});
test("changed dates: guesses, demands, denials and other exams do not count", () => {
  const P = ["A", "B", "C", "D"], at = "2027-01-04T06:00:00Z", no = (t, id = "cbse") => assert.strictEqual(W.changed(head([], t, at, P), id, "2027", 0), null, t), yes = (t, id = "cbse", c = "") => assert.strictEqual((W.changed(head([], t, at, P), id, "2027", 0) || {}).c, c, t);
  yes("CBSE revises Class 10, 12 date sheet 2027"); yes("CBSE Class 12 exam postponed, new dates here", "cbse", "12"); yes("बिहार बोर्ड मैट्रिक परीक्षा 2027 की तारीख बदली", "bihar-board", "10"); yes("CBSE Class 12 papers rescheduled to avoid JEE Main clash", "cbse", "12");
  for (const t of ["Will CBSE revise the date sheet 2027?", "Students demand CBSE to postpone Class 12 exams", "Fake notice: CBSE date sheet not changed", "CBSE Class 10 compartment exam dates revised", "CTET 2027 exam postponed by CBSE", "CBSE may change Class 12 exam dates", "CBSE date sheet 2026 revised", "CBSE revises grading rules for board exam"]) no(t);
  assert.strictEqual(W.changed(head([], "CBSE revises Class 10, 12 date sheet 2027", at, ["A", "B"]), "cbse", "2027", 0), null); assert.strictEqual(W.changed(head([], "CBSE revises Class 10, 12 date sheet 2027", at, P), "cbse", "2027", Date.parse("2027-01-10")), null);
});
test("a finding is shown until the board's new paper is typed, only for its class; missing boards are marked as out", () => {
  const typed = (id, c) => W.typedOf(D.boards[id], c, D.read), f = { news: { "cbse:12": { on: "2026-12-30", papers: 9, typed: typed("cbse", "12") }, "bihar-board:10": { on: "2026-12-29", papers: 5, typed: "2026-01-01" }, "gujarat:10": { on: "2027-01-02", papers: 0, u: "https://www.gsebeservice.com/new.pdf", typed: typed("gujarat", "10") } }, out: { rajasthan: { on: "2026-12-28" } } };
  const R = make("2027-01-03", f), t = (r) => plain(R.pages.find((p) => p.rel === r).html); assert.match(t("date-sheet/cbse-class-12/"), /Changed date sheet: newspapers report a change of the CBSE dates \(30 December\)\. The tables below follow the paper of 6 November\./); assert.ok(!/Changed date sheet/.test(t("date-sheet/cbse-class-10/"))); assert.ok(!/Changed date sheet/.test(t("date-sheet/bihar-board-class-10/")));
  assert.match(t("hi/date-sheet/cbse-class-12/"), /बदली हुई डेट शीट: अख़बारों के अनुसार CBSE की तारीखें बदली हैं \(30 दिसंबर\)/); assert.match(t("date-sheet/gujarat-ssc/"), /the board has put up a newer document \(2 January\)/); assert.match(t("date-sheet/"), /Rajasthan Board \(RBSE\) Date sheet out, reported on 28 December/); assert.strictEqual(R.D.notes.length, 3);
});
test("the boards' own lists: a newer paper is reported once; the first run only takes note; a list that is down changes nothing", async () => {
  const A = (n) => `<a href="documents/${n}">Date Sheet of Class X and XII 2027</a>`, page = { cbse: A("Datesheet_ClassX%20_XII_2027_Main_06112026.pdf") }, D2 = { ...D, boards: { cbse: D.boards.cbse }, sheets: { "cbse-class-10": D.sheets["cbse-class-10"], "cbse-class-12": D.sheets["cbse-class-12"] }, others: [] };
  const get = async (u) => ({ ok: !(/cbse\.gov/.test(u) && !page.cbse), status: 503, text: async () => (/news\.google/.test(u) ? "" : page.cbse) }), run = (W0, now) => W.main({ now: Date.parse(now), W: W0, D: D2, save: false, force: false, get });
  let r = await run({}, "2027-01-04T06:00:00Z"); assert.deepStrictEqual(r.fresh, []); assert.deepStrictEqual(r.S.seen.cbse, ["datesheet_classx _xii_2027_main_06112026.pdf"]);
  page.cbse += A("Datesheet_Revised_2027_05012027.pdf") + A("Datesheet_Compartment_2027.pdf"); r = await run(r.S, "2027-01-05T06:00:00Z"); assert.deepStrictEqual(r.fresh, ["cbse:10", "cbse:12"]); assert.match(r.S.news["cbse:12"].u, /Datesheet_Revised_2027/);
  const S2 = JSON.stringify(r.S.news); r = await run(r.S, "2027-01-06T06:00:00Z"); assert.deepStrictEqual(r.fresh, []); page.cbse = ""; r = await run(r.S, "2027-01-07T06:00:00Z"); assert.strictEqual(JSON.stringify(r.S.news), S2); assert.match(r.log.join(), /list was not read/);
  assert.deepStrictEqual((await run(r.S, "2027-01-07T09:00:00Z")).log, ["not due"]); assert.deepStrictEqual((await run({}, "2027-05-07T09:00:00Z")).log, ["not due"]);
});
test("Maharashtra's page data: time tables and corrections of the February exam, not tenders or forms", () => {
  const J = { nodes: [null, { type: "data", data: [{ list: 1 }, [2, 8, 12], { Title: 3, date: 4, pdf: 5 }, "Corrigendum in Time Table of 12th (HSC) Exam Feb-March 2027", "2026-11-19", { name: 6, url: 7 }, "4927.pdf", "https://x.example/4927_a.pdf", { Title: 9, date: 4, pdf: 10 }, "SSC Exam Feb-March 2027 Time Table", { url: 11 }, "https://x.example/SSC_TT.pdf", { Title: 13, date: 4, pdf: 10 }, "Tender: printing of time table for exam 2027"] }] };
  assert.deepStrictEqual(W.LISTS.maharashtra.read(JSON.stringify(J), "2027"), [["https://x.example/4927_a.pdf", "12"], ["https://x.example/SSC_TT.pdf", "10"]]); assert.deepStrictEqual(W.sveltekit("<html>"), []);
});
