// node --test: government jobs by place (near.js): the finder's arithmetic, which towns get a page, what the pages say.
"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const N = require("../near.js"), B = require("../build.js"), L = require("../lib.js"), P = require("../places.js"), K = N.nearKit(), ROOT = path.join(__dirname, "..");
const T = "2026-12-26", plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const SITE = { url: "https://news-views.in", name: "News-Views.in", brand: "News-Views.in" }, esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const fn = (day) => ({ jobPlaces: B.jobPlaces, orgKey: B.orgKey, statesOf: B.statesOf, qualsOf: B.qualsOf, isWalkin: B.isWalkin, shortTitle: B.shortTitle, strength: B.strength, isOpen: (j) => !j.notice_status && !(j.application_end && j.application_end < day) });
const make = (jobs, day = T, saved = {}) => N.build({ IST_DATE: day, SITE, esc, head: (o) => `<!--H${JSON.stringify({ t: o.title, d: o.desc, no: !!o.noindex })}-->`, foot: () => "", breadcrumbLd: () => ({}), faqLd: () => ({}), adSlot: () => "<ad>",
  ogImage: () => undefined, QUALS: B.QUALS, STATES: B.STATES, have: () => false, orgPages: new Set(["aiims"]), fn: fn(day) }, { jobs, every: jobs }, { saved });
const meta = (p) => JSON.parse(p.html.match(/<!--H(\{[\s\S]*?\})-->/)[1]), plain = (h) => h.replace(/<script>[\s\S]*?<\/script>/g, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const job = (id, o) => ({ id, title: "AIIMS Recruitment 2026 – Apply Online for 3 Staff Nurse Posts", organization: "All India Institute of Medical Sciences (AIIMS), Nagpur", org_short: "AIIMS", location: "Nagpur, Maharashtra", post_name: "Staff Nurse", total_vacancies: 3, qualification: "B.Sc Nursing", application_end: "2027-01-10", published: "2026-12-20", ...o });
const few = (town, n, open, o = {}) => Array.from({ length: n }, (_, i) => job(`${slug(town)}-${i}`, { location: town, organization: `Office ${i} ${town}`, org_short: "", title: `Office ${i} Recruitment 2026 – Apply Online for 3 Clerk Posts`, post_name: "Clerk", application_end: i < open ? "2027-01-10" : "2026-12-01", published: "2026-11-25", ...o }));

test("distances, and the towns a typed word may mean", () => {
  const geo = N.geo().own, g = (k) => geo.get(k), d = (a, b) => Math.round(K.km(...g(a), ...g(b)));
  assert.ok(Math.abs(d("Nagpur|maharashtra", "Wardha|maharashtra") - 68) < 6); assert.ok(Math.abs(d("Mumbai|maharashtra", "Pune|maharashtra") - 120) < 12); assert.ok(Math.abs(d("Delhi|delhi", "Chennai|tamil-nadu") - 1760) < 40);
  const L1 = K.towns({ t: "Nagaon,0,26.3,92.7;Nagpur,1,21.1,79.1;Mumbai,1,19.1,72.9;Navi Mumbai,1,19,73;Bilaspur,2,22.1,82.1;Bilaspur,3,31.3,76.8", f: "bombay,2;nagpore,1" });
  K.weigh(L1, { p: [["Nagpur", 1], ["Mumbai", 1]], j: [["a", "", "", 0, "", [0]], ["b", "", "", 0, "", [0, 1]]] });
  assert.deepStrictEqual(K.find(L1, "nag").map((t) => t.n), ["Nagpur", "Nagaon"], "the town with jobs first"); assert.deepStrictEqual(K.find(L1, "Bombay").map((t) => t.n), ["Mumbai"]);
  assert.deepStrictEqual(K.find(L1, "mumbai").map((t) => t.n), ["Mumbai", "Navi Mumbai"], "the exact name first"); assert.strictEqual(K.find(L1, "bilaspur").length, 2, "both states"); assert.deepStrictEqual(K.find(L1, "n"), []); assert.deepStrictEqual(K.find(L1, "नागपुर"), []);
});

test("jobs around a point: nearest town first, each job once, filters and last dates", () => {
  const D = { p: [["Nagpur", 1, 21.15, 79.09], ["Wardha", 1, 20.75, 78.6], ["Pune", 1, 18.52, 73.86]], j: [["a", "A", "", 2, "2027-01-09", [0], 1, 0], ["b", "B", "", 0, "", [0], 4, 1], ["c", "C", "", 1, "2027-01-02", [0], 4, 0], ["d", "D", "", 1, "2027-01-05", [1, 0], 4, 0], ["e", "E", "", 1, "2027-01-05", [2], 4, 0]] };
  const at = (r, q, w) => K.around(D, 20.75, 78.6, r, q, w), show = (G) => G.places.map((g) => `${g.p[0]}:${g.jobs.map((j) => j[0]).join("")}`).join(" ");
  assert.strictEqual(show(at(100)), "Wardha:d Nagpur:cab", "the last date first, no date last"); assert.strictEqual(at(100).n, 4); assert.strictEqual(show(at(20)), "Wardha:d");
  assert.strictEqual(show(at(100, 4)), "Wardha:d Nagpur:cb"); assert.strictEqual(show(at(100, 0, true)), "Nagpur:b"); assert.strictEqual(at(5000).n, 5);
});

test("which towns have a page: enough jobs, a lower mark for big cities, never Delhi, and a page stays", () => {
  const J = [...few("Nagpur, Maharashtra", 20, 6), ...few("Latur, Maharashtra", 20, 6), ...few("Yavatmal, Maharashtra", 30, 6), ...few("New Delhi", 60, 40), ...few("Pune, Maharashtra", 60, 5)];
  const T1 = N.gather({ jobs: J, every: J }, fn(T), T).T, C = N.choose(T1, {}, { today: T }); assert.deepStrictEqual(Object.keys(C).sort(), ["nagpur", "yavatmal"]); assert.strictEqual(N.classOf("Nagpur").c, "Y"); assert.strictEqual(N.classOf("Latur").c, "Z");
  assert.deepStrictEqual(C.nagpur, ["Nagpur|maharashtra", T]); assert.deepStrictEqual(Object.keys(N.choose(T1, { gaya: ["Gaya|bihar", "2026-12-26"], ...C }, { today: "2027-02-01" })).sort(), ["gaya", "nagpur", "yavatmal"]);
  assert.strictEqual(N.choose(T1, { gaya: ["Gaya|bihar", "2026-12-26"] }, { today: "2027-02-01" }).gaya[1], "2026-12-26", "the first day stays"); assert.strictEqual(T1.get("Delhi|delhi").open.length, 40, "New Delhi counts for Delhi"); assert.strictEqual(N.slugOf("Bilaspur|chhattisgarh"), "bilaspur-chhattisgarh"); assert.strictEqual(N.slugOf("Navi Mumbai|maharashtra"), "navi-mumbai");
});

test("names: the headline without its filler, the place without the town, one employer under many spellings", () => {
  const n = (title) => N.nameOf({ title }, B.shortTitle);
  assert.strictEqual(n("NIT Raipur Junior Research Fellow Recruitment 2026 – Apply Online for 1 Post"), "NIT Raipur Junior Research Fellow"); assert.strictEqual(n("RU Recruitment 2026 – Apply Online for 123 Guest Faculty Posts"), "RU"); assert.strictEqual(n("BMC Senior Inspector Recruitment 2026"), "BMC Senior Inspector");
  const t = { name: "Nagpur", region: "Maharashtra" }, s = (location) => N.spotOf({ location }, t); assert.strictEqual(s("Nagpur, Maharashtra"), ""); assert.strictEqual(s("Nagpur, Maharashtra, India"), ""); assert.strictEqual(s("College of Agriculture, Nagpur, Maharashtra"), "College of Agriculture, Nagpur"); assert.strictEqual(s(""), "");
  assert.strictEqual(N.spotOf({ location: "Bangalore" }, { name: "Bengaluru", region: "Karnataka" }), "");
  assert.strictEqual(N.postOf({ post_name: "Junior Research Fellow", title: "" }, "NIT Raipur Junior Research Fellow"), "", "not twice"); assert.strictEqual(N.postOf({ title: "RU Recruitment 2026 – Apply Online for 123 Guest Faculty Posts" }, "RU"), "Guest Faculty");
  const J = [...few("Kharagpur, West Bengal", 6, 6), ...["Indian Institute of Technology Kharagpur", "Indian Institute of Technology (IIT), Kharagpur", "Indian Institute of Technology, Kharagpur"].map((organization, i) => job(`k${i}`, { organization, org_short: ["IIT Kharagpur", "IIT", "IIT KGP"][i], location: "Kharagpur, West Bengal" })),
    ...["Kamptee", "Umred", "Saoner"].map((x, i) => job(`t${i}`, { organization: `Office of the Tahsildar, ${x}`, org_short: `Tahsildar ${x}`, location: "Kharagpur, West Bengal" }))];
  const R = make(J, T, { kharagpur: ["Kharagpur|west-bengal", T] }), h = plain(R.pages.find((p) => p.rel === "jobs-in/kharagpur/").html), who = h.slice(h.indexOf("Who recruits")), rows = (x) => who.split(x).length - 1;
  assert.strictEqual(rows("Indian Institute of Technology"), 1, "one line for one institute"); assert.strictEqual(rows("Tahsil and taluka offices"), 1); assert.ok(!/Tahsildar/.test(who.split("Central government pay")[0]));
});

test("a page without an open job stays, says so and is not indexed; an empty site builds", () => {
  const R = make([], "2027-06-01", { nagpur: ["Nagpur|maharashtra", T] }), p = R.pages.find((x) => x.rel === "jobs-in/nagpur/"); assert.ok(p && p.noindex && meta(p).no); assert.match(plain(p.html), /No open recruitment names Nagpur/); assert.doesNotMatch(p.html, /undefined|NaN|null/); assert.doesNotMatch(meta(p).t, /\b0\b/);
  const one = make([job("a", { application_end: "2027-06-05" })], "2027-06-01", { nagpur: ["Nagpur|maharashtra", T] }), q = one.pages.find((x) => x.rel === "jobs-in/nagpur/"); assert.ok(!q.noindex); assert.match(meta(q).t, /^Government Jobs in Nagpur: 1 Open \(Jun 2027\)/); assert.match(plain(q.html), /1 government recruitment with a workplace in Nagpur or its district is open today\. One closes within a week, so it comes first\./);
});

const REAL = L.loadJobs().map((j) => { const o = L.sanitizeJob(j); if (!o.application_end) { const d = L.closesOn(o); if (d) o.application_end = d; } return o; }).filter((j) => j.id && j.title && !L.isNonGovt(j));
test("the real listings: titles, descriptions, links and the finder's files, today and in five weeks", () => {
  const last = REAL.reduce((m, j) => (String(j.published) > m ? String(j.published).slice(0, 10) : m), T), ids = new Set(REAL.map((j) => j.id)), saved = JSON.parse(fs.readFileSync(N.FILE, "utf8"));
  for (const day of [last, plus(last, 35)]) {
    const R = make(REAL, day, saved), rels = new Set(R.pages.map((p) => "/" + p.rel)), seen = new Set(); assert.ok(R.pages.length > 30 && R.pages[0].rel === "jobs-near-me/", day);
    for (const p of R.pages) {
      const m = meta(p), text = plain(p.html); assert.ok(m.t.length >= 25 && m.t.length <= 72, `${m.t} (${m.t.length})`); assert.ok(m.d.length >= 70 && m.d.length <= 165, `${m.d} (${m.d.length})`); assert.ok(!seen.has(m.t) && !seen.has(m.d), m.t); seen.add(m.t).add(m.d);
      assert.doesNotMatch(text, /undefined|NaN|\bnull\b|\[object/, p.rel); assert.doesNotMatch(p.html, /AINow|<b>₹NaN/);
      for (const [, u] of p.html.replace(/<script>[\s\S]*?<\/script>/g, "").matchAll(/href="(\/[^"#]*)/g)) { const x = u.match(/^\/jobs\/([^/]+)\/$/); if (x) assert.ok(ids.has(x[1]), `${p.rel}: ${u}`); else if (/^\/jobs-(in|near)/.test(u)) assert.ok(rels.has(u), `${p.rel}: ${u}`); }
      for (const [, s] of p.html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(s);
    }
    const D = JSON.parse(R.files.find((f) => f[0] === "near.json")[1]), Q = JSON.parse(R.files.find((f) => f[0] === "towns.json")[1]), W = K.towns(Q), at = new Set(W.map((t) => `${t.n}|${t.s}`));
    for (const j of D.j) { assert.ok(ids.has(j[0]) && j[1] && j[5].length && j[5].every((i) => D.p[i]) && (!j[4] || j[4] >= day), JSON.stringify(j)); }
    for (const p of D.p) { assert.ok(at.has(`${p[0]}|${p[1]}`), `${p[0]} is not in the town list`); assert.ok(p[2] > 6 && p[2] < 36 && p[3] > 68 && p[3] < 98, p[0]); assert.ok(!p[4] || p[4] === "/state/delhi/" || rels.has(p[4]), p[4]); }
    for (const t of W) assert.ok(D.s[t.s] && t.a > 6 && t.a < 36 && t.o > 68 && t.o < 98, JSON.stringify(t));
    if (day === last) assert.ok(D.j.length > 300, `${D.j.length} open jobs with a town`);
  }
});

test("typed names lead to the right town in the real list", () => {
  const R = make(REAL.slice(0, 3000), T, {}), D = JSON.parse(R.files[0][1]), W = K.weigh(K.towns(JSON.parse(R.files[1][1])), D), first = (q) => (K.find(W, q)[0] || {}).n;
  for (const [q, n] of [["bangalore", "Bengaluru"], ["bombay", "Mumbai"], ["calcutta", "Kolkata"], ["madras", "Chennai"], ["new delhi", "Delhi"], ["trivandrum", "Thiruvananthapuram"], ["allahabad", "Prayagraj"], ["gurgaon", "Gurugram"], ["trichy", "Tiruchirappalli"], ["ernakulam", "Kochi"], ["Greater Noida", "Greater Noida"], ["nagpur", "Nagpur"], ["pondicherry", "Puducherry"], ["ahmednagar", "Ahilyanagar"], ["secunderabad", "Secunderabad"]]) assert.strictEqual(first(q), n, q);
});

test("the towns of a notice: a territory is not a town, an office named after its town is in it", () => {
  const at = (o) => B.jobPlaces({ id: "x", title: "X Recruitment 2026", organization: "X", ...o }).map((p) => p.name), names = (t) => P.placesIn(t).map((p) => p.name);
  assert.deepStrictEqual(names("Union Territory of Jammu and Kashmir"), []); assert.deepStrictEqual(names("Jammu & Kashmir"), []); assert.deepStrictEqual(names("Jammu, Jammu and Kashmir"), ["Jammu"]); assert.deepStrictEqual(names("AIIMS Jammu"), ["Jammu"]); assert.deepStrictEqual(names("Daman and Diu"), []);
  assert.deepStrictEqual(at({ organization: "Civil Surgeon, Dharashiv", location: "Maharashtra" }), ["Dharashiv"]); assert.deepStrictEqual(at({ organization: "Indian Institute of Technology Kanpur, Department of Physics" }), ["Kanpur"]); assert.deepStrictEqual(at({ organization: "Office of the Collector and District Magistrate, Balasore", location: "Odisha" }), ["Balasore"]);
  assert.deepStrictEqual(at({ organization: "Rajasthan Staff Selection Board, Jaipur", location: "Rajasthan" }), [], "a recruiting board's office is not the place of work"); assert.deepStrictEqual(at({ organization: "Civil Surgeon, Dharashiv", location: "Various places in Maharashtra" }), []);
});

test("every function of the site has its address in _routes.json, or Cloudflare answers 404 for it", () => {
  const files = [], walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => e.isDirectory() ? !e.name.startsWith("_") && walk(path.join(d, e.name)) : /\.js$/.test(e.name) && !e.name.startsWith("_") && files.push(path.relative(path.join(ROOT, "functions"), path.join(d, e.name)))); walk(path.join(ROOT, "functions")); assert.ok(files.length >= 3);
  for (const f of files) { const u = "/" + f.replace(/\.js$/, "").replace(/\[[^\]]+\]/g, "x").replace(/(^|\/)index$/, "$1"); assert.ok(B.ROUTES.some((r) => (r.endsWith("*") ? u.startsWith(r.slice(0, -1)) : u === r)), `${f} is not served: add ${u} to ROUTES in build.js`); }
});
