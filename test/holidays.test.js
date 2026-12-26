"use strict";
const test = require("node:test"), assert = require("node:assert"), vm = require("vm");
const H = require("../holidays.js"), P = require("../holiday-pages.js");
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const heads = [];
const ctx = { esc, SITE: { url: "https://news-views.in", name: "News-Views", brand: "News-Views.in" }, IST_DATE: "2026-12-25", breadcrumbLd: (x) => x, faqLd: (x) => x, adSlot: () => "",
  ogImage: (f) => "https://news-views.in/" + f, stateCounts: new Map([["bihar", 60]]), head: (o) => { heads.push(o); return `<title>${esc(o.title)}</title>`; }, foot: () => "" };
const years = H.load(), y27 = years.find((o) => o.year === 2027), list = (s) => y27.lists.find((l) => l.slug === s), out = P.build(ctx);

test("holiday lists: every date is real, inside its year, and the counts match the signed orders", () => {
  const n = Object.fromEntries(y27.lists.map((l) => [l.slug, [l.public.length, l.restricted.length, (l.bank || []).length]]));
  assert.deepStrictEqual(n.central, [17, 32, 0]);
  assert.deepStrictEqual(n["uttar-pradesh"], [29, 27, 27]);
  assert.deepStrictEqual(n.bihar, [36, 22, 24]);
  assert.deepStrictEqual(n["west-bengal"], [49, 4, 28]);
  assert.deepStrictEqual([n.assam, n.delhi, n["jammu-kashmir"], n.nagaland, n.sikkim], [[38, 39, 20], [15, 0, 15], [47, 4, 23], [24, 66, 17], [44, 7, 22]]);
  assert.strictEqual(y27.lists.length, 31);
  for (const o of years) for (const l of o.lists) for (const k of ["order", "issued", "source", "by", "off"]) assert.ok(l[k], `${l.slug} has no ${k}`);
});
test("bank days: each has a name, and the national holidays are in every state", () => {
  for (const o of years.map(P.prepare)) for (const a of o.areas) {
    for (const x of a.days) assert.ok(x.n && x.d.startsWith(String(o.year)), `${a.slug} ${x.d}`);
    for (const d of ["01-26", "10-02"]) assert.ok(a.days.some((x) => x.d.endsWith(d)), `${a.slug} misses ${d}`);
  }
  assert.ok(P.bankOff("2027-01-09") && P.bankOff("2027-01-23") && P.bankOff("2027-01-31") && !P.bankOff("2027-01-02") && !P.bankOff("2027-01-30"));
});
test("long weekends of the central list, with Saturday and Sunday off", () => {
  const plan = H.hdPlan(2027, P.planDays(list("central"), "all"), "all"), free = plan.filter((b) => !b.leave.length).map((b) => `${b.from.slice(5)}..${b.to.slice(5)}`);
  assert.deepStrictEqual(free, ["03-26..03-28", "04-17..04-19", "05-15..05-17", "10-29..10-31"]);
  const one = plan.find((b) => b.leave.join() === "2027-04-16"); assert.strictEqual(one.days, 5);
  for (const sat of ["all", "24", "2", "none"]) for (const b of H.hdPlan(2027, P.planDays(list("bihar"), sat), sat)) {
    assert.strictEqual(b.days, (Date.parse(b.to) - Date.parse(b.from)) / 86400000 + 1); assert.ok(b.days >= 3);
    for (const d of b.leave) assert.ok(!P.isOff(d, sat) && !P.planDays(list("bihar"), sat)[d], `${d} is already a day off`);
  }
  // UP gives two holidays only to offices that also work on Saturdays
  assert.ok(!P.planDays(list("uttar-pradesh"), "all")["2027-01-15"] && P.planDays(list("uttar-pradesh"), "2")["2027-01-15"]);
});
test("the planner's code runs in a browser on its own (it is copied into the page as text)", () => {
  const box = vm.createContext({}); vm.runInContext(H.hdPlan + "\n" + H.hdTable, box);
  box.days = P.planDays(list("kerala"), "2"); box.W = H.WORDS.en;
  assert.strictEqual(vm.runInContext(`hdTable(hdPlan(2027, days, "2"), W)`, box), H.hdTable(H.hdPlan(2027, box.days, "2"), H.WORDS.en));
});
test("Hindi pages show no English holiday name", () => {
  const names = new Set(Object.values(y27.events));
  for (const l of y27.lists) { for (const d of l.bankDays || []) names.add(d.n); if (l.rulesHi) for (const h of [...l.public, ...l.restricted]) names.add(h.n); }
  for (const a of P.prepare(H.load()[0]).areas) for (const x of a.days) names.add(x.n);
  const missing = [...names].filter((n) => /[A-Za-z]/.test(H.nm(n, "hi")));
  assert.deepStrictEqual(missing, [], "add these to data/holidays/names-hi.json");
});
test("every page has its own title and description, no broken values, and links only to pages that exist", () => {
  const have = new Set([...out.pages.map((p) => "/" + p.rel), ...out.files.map(([f]) => "/" + f)]), titles = new Set();
  assert.ok(out.pages.length >= 69 && heads.length === out.pages.length);
  for (const h of heads) { assert.ok(!titles.has(h.title), "twice: " + h.title); titles.add(h.title); assert.ok(h.title.length <= 72 && h.desc.length >= 70 && h.desc.length <= 170, `${h.title.length}/${h.desc.length} ${h.title}`); }
  for (const p of [...out.pages, { rel: "home", html: out.home() + out.home("hi") + out.foot() + out.stateLink("assam") + out.stateLink("bihar", "hi") + out.stateLink("all-india") }]) {
    assert.ok(!/undefined|NaN|\[object|null/.test(p.html.replace(/<script[\s\S]*?<\/script>/g, "")), p.rel);
    for (const [, u] of p.html.matchAll(/href="(\/(?:hi\/)?holidays\/[^"#?]*)/g)) assert.ok(have.has(u), `${p.rel} links to ${u}`);
  }
});
test("PDF and phone calendar files are well formed", () => {
  for (const [f, data] of out.files) {
    if (f.endsWith(".pdf")) { const s = data.toString("latin1"), at = Number(s.match(/startxref\n(\d+)/)[1]); assert.ok(s.startsWith("%PDF-1.4") && s.slice(at, at + 4) === "xref", f);
      for (const [i, off] of [...s.slice(at).matchAll(/^(\d{10}) 00000 n/gm)].entries()) assert.ok(s.slice(Number(off[1])).startsWith(`${i + 1} 0 obj`), f); }
    else { assert.ok(data.split("\r\n").every((x) => Buffer.byteLength(x) <= 75), f); assert.strictEqual((data.match(/BEGIN:VEVENT/g) || []).length, (data.match(/END:VEVENT/g) || []).length); const u = [...data.matchAll(/^UID:(.*)$/gm)].map((m) => m[1]); assert.strictEqual(new Set(u).size, u.length, f + " repeats a UID"); }
  }
});
test("a page answers for its date: past holidays are not 'next'", () => {
  const later = P.build({ ...ctx, IST_DATE: "2027-08-20" });
  assert.match(later.pages.find((p) => p.rel === "holidays/2027/").html, /Next holiday<\/dt><dd>Janmashtami/);
  assert.match(later.home(), /Bank holidays in August[\s\S]*Bank holidays in September/);
  const end = P.build({ ...ctx, IST_DATE: "2028-01-02" }); assert.ok(!/Next holiday/.test(end.pages.find((p) => p.rel === "holidays/2027/").html));
});
