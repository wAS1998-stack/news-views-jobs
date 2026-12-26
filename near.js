"use strict";
/* Government jobs by place, English.
     /jobs-near-me/      the finder: open jobs by distance from the visitor's town or position; every town with its count
     /jobs-in/<town>/    a town with many recruitments: open jobs with a filter, who recruits there, central pay there,
                         state-wide recruitments and the towns around it
     /near.json, /towns.json   what the finder loads (open jobs with their towns; 4,000 towns with their position)
   Everything is computed from our own listings at every build. The town comes from the notice's text (places.js, never
   guessed); positions are GeoNames' (data/towns.json, CC BY 4.0). Search engines listed rivals' town pages full of closed
   jobs when this was written (26 Dec 2026), so these pages show open jobs only, the nearest last date first.
   A town gets its page by itself once it has 6 open jobs and 30 notices in 90 days (config.json minCityJobs, minCityNotices;
   20 notices for a city of class X or Y) and keeps it for good: data/city-pages.json remembers the pages (the bots commit it). Delhi's page is /state/delhi/. */
const fs = require("fs"), path = require("path");
const PLACES = require("./places.js"), S = require("./salary-posts.js"), A = require("./da.js"), H = require("./holidays.js");
const FILE = path.join(__dirname, "data", "city-pages.json"), GEO = path.join(__dirname, "data", "towns.json");
const SINCE = "2026-12-26";                                                 // first day of the section
const STORE = "2026-10-20";                                                 // our listings are complete from this day on
/* Places that people know as part of a bigger town: they count for its page (the notice's own words stay in the list). */
const GROUP = { "New Delhi": "Delhi", Secunderabad: "Hyderabad", Ernakulam: "Kochi", Kalamassery: "Kochi", Udyogamandal: "Kochi", Vallarpadam: "Kochi", Kharghar: "Navi Mumbai", "Naya Raipur": "Raipur", "Bodh Gaya": "Gaya",
  Changsari: "Guwahati", Dispur: "Guwahati", "Greater Noida": "Noida", Burla: "Sambalpur", "Imphal East": "Imphal", "Imphal West": "Imphal", "Kamrup Metropolitan": "Guwahati" };
/* The older name many still type. */
const ALSO = { Bengaluru: "Bangalore", Thiruvananthapuram: "Trivandrum", Prayagraj: "Allahabad", Gurugram: "Gurgaon", Mysuru: "Mysore", Visakhapatnam: "Vizag", Puducherry: "Pondicherry", Kochi: "Cochin", Kozhikode: "Calicut", Vadodara: "Baroda",
  Mangaluru: "Mangalore", Belagavi: "Belgaum", "Chhatrapati Sambhajinagar": "Aurangabad", Tiruchirappalli: "Trichy", Kalaburagi: "Gulbarga", Shivamogga: "Shimoga", Hubballi: "Hubli", Ahilyanagar: "Ahmednagar" };
const plus = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const inr = (n) => Number(n).toLocaleString("en-IN");
const many = (n, one, more) => `${inr(n)} ${n === 1 ? one : more || one + "s"}`;
const and = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`);
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/[,;&(\s]+\S*$/, "") + "…");

let GEO_MEMO = null;
/** Positions: own = the towns places.js knows ("Nagpur|maharashtra" → [lat, lon]), raw = the file. */
function geo() {
  if (GEO_MEMO) return GEO_MEMO;
  const raw = JSON.parse(fs.readFileSync(GEO, "utf8")), own = new Map();
  for (const r of raw.own.split(";")) { const [n, s, a, o] = r.split(","); own.set(`${n}|${raw.states[s]}`, [Number(a), Number(o)]); }
  return (GEO_MEMO = { raw, own });
}

/* ---- the finder's arithmetic: runs in the visitor's browser (copied into the page) and in the tests ---- */
function nearKit() {
  function low(s) { return String(s).toLowerCase().replace(/[^a-z]/g, ""); }
  function km(a, b, c, d) { var r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * 6371; }
  /** towns.json → [{ n: name, s: state, a: latitude, o: longitude }], the towns of our listings first, then by size */
  function towns(T) {
    var L = T.t.split(";").map(function (x) { var p = x.split(","); return { n: p[0], s: +p[1], a: +p[2], o: +p[3], l: low(p[0]) }; });
    T.f.split(";").forEach(function (x) { var p = x.split(","), t = L[+p[1]]; if (t) (t.f = t.f || []).push(low(p[0])); });
    return L;
  }
  /** How many open jobs each town has: t.w. */
  function weigh(L, D) {
    var M = {}; L.forEach(function (t) { M[t.n + "|" + t.s] = t; });
    D.j.forEach(function (j) { j[5].forEach(function (i) { var t = M[D.p[i][0] + "|" + D.p[i][1]]; if (t) t.w = (t.w || 0) + 1; }); });
    return L;
  }
  /** Towns a typed word may mean, the best first. */
  function find(L, q, max) {
    q = low(q); if (q.length < 2) return [];
    var A = [[], [], []];
    L.forEach(function (t) {
      var alt = q.length > 3 && (t.f || []).some(function (f) { return f.indexOf(q) === 0; });
      if (t.l === q || (t.f || []).indexOf(q) >= 0) A[0].push(t); else if (t.l.indexOf(q) === 0 || alt) A[1].push(t); else if (q.length > 3 && t.l.indexOf(q) > 0) A[2].push(t);
    });
    A.forEach(function (l) { l.sort(function (x, y) { return (y.w || 0) - (x.w || 0); }); });   // towns with more open jobs first (the sort keeps the order of equals)
    return A[0].concat(A[1], A[2]).slice(0, max || 8);
  }
  function nearest(L, a, o) { var b = null, m = 1e9; L.forEach(function (t) { var d = km(a, o, t.a, t.o); if (d < m) { m = d; b = t; } }); return b ? { t: b, km: m } : null; }
  /** Open jobs within r km of a point: [{ p: place, km, jobs }], the nearest place first; a job in several towns counts at the nearest. */
  function around(D, a, o, r, q, walk) {
    var P = D.p.map(function (p) { return km(a, o, p[2], p[3]); }), G = {}, n = 0;
    D.j.forEach(function (j) {
      if (q && !(j[6] & q) || walk && !(j[7] & 1)) return;
      var best = -1; j[5].forEach(function (i) { if (P[i] <= r && (best < 0 || P[i] < P[best])) best = i; });
      if (best < 0) return; (G[best] = G[best] || []).push(j); n++;
    });
    var L = Object.keys(G).map(function (i) { return { p: D.p[i], km: P[i], jobs: G[i].sort(function (x, y) { return (x[4] || "9") < (y[4] || "9") ? -1 : (x[4] || "9") > (y[4] || "9") ? 1 : 0; }) }; });
    L.sort(function (x, y) { return x.km - y.km; });
    return { n: n, places: L };
  }
  return { low: low, km: km, towns: towns, weigh: weigh, find: find, nearest: nearest, around: around };
}
/* ---- the finder's page script ---- */
function nearUi(K, W) {
  var $ = function (id) { return document.getElementById(id); }, inp = $("nj-q"); if (!inp) return;
  var D = null, T = null, busy = null, at = null, R = 0, open = {}, list = $("nj-l"), out = $("nj-out"), say = $("nj-say"), KEY = "nv-near";
  var e = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function load() {
    if (!busy) busy = Promise.all(["/near.json", "/towns.json"].map(function (u) { return fetch(u).then(function (r) { if (!r.ok) throw 0; return r.json(); }); }))
      .then(function (x) { D = x[0]; T = K.weigh(K.towns(x[1]), D); }, function () { busy = null; say.textContent = W.fail; throw 0; });
    return busy;
  }
  function today() { var d = new Date(Date.now() + 198e5); return d.toISOString().slice(0, 10); }
  function when(j) {
    if (!j[4]) return j[7] & 1 ? W.walkday : W.nodate;
    var n = Math.round((Date.parse(j[4]) - Date.parse(today())) / 864e5), p = j[4].split("-");
    return (j[7] & 1 ? W.walk : W.last) + " " + (+p[2]) + " " + W.m[p[1] - 1] + (n === 0 ? " (" + W.now + ")" : n === 1 ? " (" + W.tom + ")" : n > 1 ? " (" + W.inn.replace("#", n) + ")" : "");
  }
  function row(j) { return '<li><a href="/jobs/' + e(j[0]) + '/">' + e(j[1]) + (j[3] ? ": " + j[3].toLocaleString("en-IN") + " " + (j[3] === 1 ? W.post : W.posts) : "") + "</a>" + (j[7] & 2 ? ' <small class="tag">' + W.fresh + "</small>" : "") + (j[2] ? "<small>" + e(j[2]) + "</small>" : "") + '<small class="nj-d">' + when(j) + "</small></li>"; }
  function shown(j) { return !j[4] || j[4] >= today(); }
  function draw() {
    if (!at || !D) return;
    var q = +$("nj-k").value, walk = $("nj-w").checked, S = [25, 50, 100, 200, 400], r = R || 50, G, up = 0;
    var X = { p: D.p, j: D.j.filter(shown) };
    G = K.around(X, at.a, at.o, r, q, walk);
    if (!R) while (G.n < 5 && r < 400) { r = S[S.indexOf(r) + 1]; G = K.around(X, at.a, at.o, r, q, walk); up = r; }
    [].forEach.call(document.querySelectorAll("#nj-r button"), function (b) { b.setAttribute("aria-pressed", +b.getAttribute("data-r") === r ? "true" : "false"); });
    say.textContent = G.n ? (G.n === 1 ? W.one : W.found.replace("#", G.n.toLocaleString("en-IN"))).replace("%", r).replace("$", at.n) + (up ? " " + W.wider : "") : W.none.replace("%", r).replace("$", at.n);
    out.innerHTML = G.places.map(function (g) {
      var k = g.p[0] + g.p[1], all = open[k] || g.jobs.length <= 6, L = all ? g.jobs : g.jobs.slice(0, 5), d = Math.round(g.km);
      return "<h3>" + (g.p[4] ? '<a href="' + g.p[4] + '">' + e(g.p[0]) + "</a>" : e(g.p[0])) + " <small>" + (d < 4 ? W.here : W.km.replace("#", d)) + ", " + (g.jobs.length === 1 ? W.job1 : W.jobs.replace("#", g.jobs.length)) + "</small></h3><ul>" + L.map(row).join("") + "</ul>" +
        (all ? "" : '<p><button type="button" class="chip" data-all="' + e(k) + '">' + W.all.replace("#", g.jobs.length).replace("$", e(g.p[0])) + "</button></p>");
    }).join("") + (at.st ? '<p class="nj-more">' + W.state.replace(/\$/g, e(at.st[1])).replace("#", at.st[0]) + "</p>" : "");
    try { localStorage.setItem(KEY, JSON.stringify([at.n, at.a, at.o, R, q, walk ? 1 : 0, at.s])); } catch (x) { /* private mode */ }
  }
  function set(t, name) { at = { n: name || t.n, a: t.a, o: t.o, s: t.s, st: D.s[t.s] && D.s[t.s][0] ? D.s[t.s] : null }; open = {}; inp.value = t.n; list.hidden = true; inp.setAttribute("aria-expanded", "false"); draw(); }
  function hints() {
    var L = T ? K.find(T, inp.value, 8) : []; list.innerHTML = L.map(function (t, i) { return '<li role="option"><button type="button" data-i="' + T.indexOf(t) + '">' + e(t.n) + " <small>" + e(D.s[t.s][1]) + "</small></button></li>"; }).join("");
    list.hidden = !L.length; inp.setAttribute("aria-expanded", L.length ? "true" : "false");
  }
  inp.addEventListener("focus", function () { load().then(hints, function () {}); });
  inp.addEventListener("input", function () { load().then(hints, function () {}); });
  inp.addEventListener("keydown", function (ev) { if (ev.key !== "Enter") return; ev.preventDefault(); load().then(function () { var L = K.find(T, inp.value, 1); if (L.length) set(L[0]); else say.textContent = W.notown; }, function () {}); });
  list.addEventListener("click", function (ev) { var b = ev.target.closest("button"); if (b) set(T[+b.getAttribute("data-i")]); });
  document.addEventListener("click", function (ev) { if (!ev.target.closest("#nj-box")) list.hidden = true; });
  $("nj-g").addEventListener("click", function () {
    if (!navigator.geolocation) { say.textContent = W.nogeo; return; }
    say.textContent = W.wait;
    navigator.geolocation.getCurrentPosition(function (p) {
      load().then(function () { var a = p.coords.latitude, o = p.coords.longitude, b = K.nearest(T, a, o); if (!b || b.km > 150) { say.textContent = W.far; return; } set({ n: b.t.n, a: a, o: o, s: b.t.s }); }, function () {});
    }, function () { say.textContent = W.nogeo; }, { timeout: 15000, maximumAge: 6e5 });
  });
  $("nj-r").addEventListener("click", function (ev) { var b = ev.target.closest("button"); if (!b) return; R = +b.getAttribute("data-r"); if (at) draw(); else [].forEach.call(this.children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); });
  $("nj-k").addEventListener("change", draw); $("nj-w").addEventListener("change", draw);
  out.addEventListener("click", function (ev) { var b = ev.target.closest("[data-all]"); if (b) { open[b.getAttribute("data-all")] = 1; draw(); } });
  // a town in the address (/jobs-near-me/#nagpur, or #bilaspur,chhattisgarh), else the visitor's last choice
  function fromAddress() {
    var h = decodeURIComponent(location.hash.slice(1)).split(","); if (!h[0]) return false;
    load().then(function () { var L = K.find(T, h[0].replace(/-/g, ""), 8).filter(function (t) { return !h[1] || D.s[t.s][0] === h[1]; }); if (L.length) { set(L[0]); $("nj-box").parentNode.scrollIntoView(); } }, function () {}); return true;
  }
  window.addEventListener("hashchange", fromAddress);
  var old = null; try { old = JSON.parse(localStorage.getItem(KEY)); } catch (x) { old = null; }
  if (fromAddress()) return;
  if (old && old.length === 7) { R = +old[3] || 0; $("nj-k").value = String(+old[4] || 0); $("nj-w").checked = !!old[5]; load().then(function () { set({ n: String(old[0]), a: +old[1], o: +old[2], s: +old[6] }); }, function () {}); }
}
/* ---- the filter above a town's list ---- */
function listUi(W) {
  var box = document.getElementById("nj-f"), tb = document.getElementById("nj-t"), say = document.getElementById("nj-n"), sort = document.getElementById("nj-s"); if (!box || !tb) return;
  var rows = [].slice.call(tb.querySelectorAll("tbody tr")), body = tb.querySelector("tbody"), f = "";
  function draw() {
    var n = 0; rows.forEach(function (r) { var ok = !f || (" " + r.getAttribute("data-q") + " ").indexOf(" " + f + " ") >= 0; r.hidden = !ok; if (ok) n++; });
    say.textContent = f ? W.some.replace("#", n).replace("$", rows.length) : "";
  }
  box.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-f]"); if (!b) return; f = b.getAttribute("data-f");
    [].forEach.call(box.querySelectorAll("button[data-f]"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); draw();
  });
  if (sort) sort.addEventListener("change", function () {
    var k = sort.value, v = function (r) { return k === "v" ? -r.getAttribute("data-v") : k === "p" ? -String(r.getAttribute("data-p")).replace(/-/g, "") : +r.getAttribute("data-i"); };
    rows.slice().sort(function (a, b) { return v(a) - v(b) || a.getAttribute("data-i") - b.getAttribute("data-i"); }).forEach(function (r) { body.appendChild(r); });
  });
}
const KIT_JS = `var NK=(${nearKit})();`;

const read = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return {}; } };
const TWO_STATES = (() => { const m = new Map(); for (const [, n, s] of PLACES.forms()) { if (!m.has(n)) m.set(n, new Set()); m.get(n).add(s); } return new Set([...m].filter(([, s]) => s.size > 1).map(([n]) => n)); })();
/** The finder, opened at this town. */
const findOf = (t) => `/jobs-near-me/#${slug(t.name)}${TWO_STATES.has(t.name) ? "," + t.st : ""}`;
const slugOf = (k) => { const [n, s] = k.split("|"); return slug(n) + (TWO_STATES.has(n) ? "-" + s : ""); };

/** One body under its many spellings: "Indian Institute of Technology Kharagpur", "Indian Institute of Technology (IIT), Kharagpur". */
const TAHSIL = /\b(ta[hs]+il(dar)?|tehsil(dar)?|taluka|taluk)\b/i;
const bodyOf = (name, t) => TAHSIL.test(name) ? "tahsil offices" : name.toLowerCase().replace(/\(.*?\)/g, " ").replace(/&/g, " and ").split(/[,–]| - /)[0].replace(new RegExp(`\\b(the|of|for|and|${t.name.toLowerCase()}|${t.region.toLowerCase()})\\b`, "g"), " ").replace(/[^a-z0-9]+/g, " ").trim();
const often = (m) => [...m].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).map((x) => x[0])[0] || "";
/** What several spellings have in common: "Office of the Tahsildar, Kamptee" and "Office of the Tahsildar, Umred" → "Office of the Tahsildar". */
const shared = (l) => { const h = l.map((f) => f.replace(/\s*\(.*?\)/g, "").split(/[,–]| - /)[0].trim()); return h.every((x) => x.toLowerCase() === h[0].toLowerCase()) ? h[0] : [...h].sort((a, b) => a.length - b.length)[0]; };
/** A name people know: the full one when it is short enough, else the short form. */
const callOf = (full, short, t, max = 75) => {
  const f = full.replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+,/g, ",").replace(new RegExp(`,\\s*(${t.name}|${t.region}|(central |state )?(ministry|government|govt|department)\\b).*$`, "i"), "").trim().replace(/^The /, "");
  return f && f.length <= max ? f : short || cut(f, max);
};
/** Towns of the listings → Map "Nagpur|maharashtra" → { name, st, region, geo, open: [jobs], n: notices in 90 days, orgs }.
    fn: jobPlaces, isOpen, orgKey (build.js). every: all jobs, also those whose page the file budget left out. */
function gather({ jobs, every }, fn, today) {
  const own = geo().own, T = new Map(), PL = new Map(), from = plus(today, -90) > STORE ? plus(today, -90) : STORE;
  const placesOf = (j) => { if (!PL.has(j)) PL.set(j, [...new Set(fn.jobPlaces(j, 40).map((p) => `${GROUP[p.name] || p.name}|${p.slug}`))]); return PL.get(j); };
  const at = (k) => { if (!T.has(k)) { const [name, st] = k.split("|"); T.set(k, { k, name, st, region: PLACES.REGION[st], geo: own.get(k), open: [], n: 0, orgs: new Map() }); } return T.get(k); };
  const org = (t, j, i) => { const o = String(fn.orgKey(j) || "").trim(), f = String(j.organization || "").replace(/\s+/g, " ").trim(), id = bodyOf(f || o, t); if (!id) return;
    const x = t.orgs.get(id) || { n: [0, 0], short: new Map(), full: new Map() }; x.n[i]++; if (o) x.short.set(o, (x.short.get(o) || 0) + 1); if (f) x.full.set(f, (x.full.get(f) || 0) + 1); t.orgs.set(id, x); };
  for (const j of every) if (String(j.published || "") >= from) for (const k of placesOf(j)) { const t = at(k); t.n++; org(t, j, 0); }
  for (const j of jobs) if (fn.isOpen(j)) for (const k of placesOf(j)) { const t = at(k); t.open.push(j); org(t, j, 1); }
  const end = (j) => j.application_end || "9999";
  for (const t of T.values()) t.open.sort((a, b) => end(a).localeCompare(end(b)) || String(b.published).localeCompare(String(a.published)));
  return { T, placesOf, from };
}
/** Which towns have a page: those that had one, and new ones with enough jobs → { slug: [key, since] }. */
function choose(T, saved, { min = 6, notices = 30, today = SINCE } = {}) {
  const out = { ...saved }, have = new Set(Object.values(saved).map((x) => x[0]));
  for (const t of [...T.values()].sort((a, b) => b.open.length - a.open.length || a.name.localeCompare(b.name)))
    if (t.st !== "delhi" && t.geo && !have.has(t.k) && t.open.length >= min && t.n >= (classOf(t.name).c === "Z" ? notices : notices * 2 / 3)) out[slugOf(t.k)] = [t.k, today];
  return out;
}
/** Pay class of a town for central staff: { c: X | Y | Z, ta, as } (orders of 7 July 2017, typed in salary-posts.js). */
function classOf(name) {
  const low = name.toLowerCase(), hit = S.ALL.find((x) => x.n[0].toLowerCase() === low || x.alias.split(" ").includes(low)); if (hit) return hit;
  const part = S.PART.find(([n]) => n === low); if (part) { const big = S.ALL.find((x) => x.n[0] === part[1]); return { ...big, part: part[1] }; }
  return { c: "Z", ta: 0, as: "" };
}
/** The headline without its filler: "NIT Raipur Junior Research Fellow", "CMHO Bijapur" (its posts follow in small print). */
function nameOf(j, short) {
  const s = short(j.title).replace(/\s+recruitment(\s+20\d\d(-\d\d)?)?(\s+(notification|for|short|notice|apply|out|–|-|:)(\s.*)?)?$/i, "").replace(/\s+[–-]\s+apply\b.*$/i, "").replace(/\s+online form(\s+20\d\d)?$/i, "").replace(/\s+(pdf|notice|notification)$/i, "").trim();
  return s.length > 1 ? s : j.title;
}
const postOf = (j, name, n = 100) => { const p = String(j.post_name || (String(j.title).match(/\bfor \d[\d,]* (.+?) posts?\b/i) || [])[1] || "").replace(/\s+/g, " ").trim(); return !p || name.toLowerCase().includes(p.toLowerCase()) ? "" : cut(p, n); };
/** Where in or around the town, when the notice says more than its name. */
function spotOf(j, t) {
  let s = String(j.location || "").replace(/\s+/g, " ").trim().replace(/[,\s]*\bindia\b\.?$/i, "");
  s = s.replace(new RegExp(`[,;\\s(–-]*\\b${t.region.replace(/ and /, " (?:and|&) ")}\\b\\)?\\s*$`, "i"), "").replace(/[\s,;–-]+$/, "");
  return s.length < 4 || s.toLowerCase() === t.name.toLowerCase() || s.toLowerCase() === String(ALSO[t.name] || "").toLowerCase() ? "" : cut(s, 95);
}

function build(ctx, data, opt = {}) {
  const { esc, SITE, IST_DATE, adSlot, ogImage = () => undefined, QUALS, STATES, fn, orgPages = new Set(), have = () => false } = ctx, TD = IST_DATE;
  const X = require("./parts.js")(ctx), { sect, table, chips, facts, inline, tag } = X, year = Number(TD.slice(0, 4));
  const saved = opt.saved || read(FILE), G = gather(data, fn, TD), PG = choose(G.T, saved, { min: Number(SITE.minCityJobs || 6), notices: Number(SITE.minCityNotices || 30), today: TD });
  if (!opt.saved && Object.keys(PG).length > Object.keys(saved).length) fs.writeFileSync(FILE, `{\n${Object.entries(PG).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n}\n`);
  const out = { pages: [], files: [], towns: G.T, count: 0 }, bySlug = Object.entries(PG), page = new Map(bySlug.map(([s, [k]]) => [k, s]));
  const towns = [...G.T.values()].filter((t) => t.open.length).sort((a, b) => b.open.length - a.open.length || a.name.localeCompare(b.name));
  const urlOf = (k) => (page.has(k) ? `/jobs-in/${page.get(k)}/` : /\|delhi$/.test(k) ? "/state/delhi/" : ""), stateName = new Map(STATES.map((s) => [s.slug, s.name]));
  const D = (iso) => `${H.dayOf(iso)} ${H.SHORT.en[H.monOf(iso)]}`, DL = (iso) => `${H.dayOf(iso)} ${H.MONTHS.en[H.monOf(iso)]}`, inDays = (iso) => { const n = days(TD, iso); return n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`; };
  const since = G.from === STORE ? "since 20 October 2026" : "in the last 90 days", openAll = data.jobs.filter(fn.isOpen), placed = openAll.filter((j) => G.placesOf(j).length);
  const dist = (a, b) => nearKit().km(a[0], a[1], b[0], b[1]), R = S.rates(A.load(), TD), bitOf = (j) => fn.qualsOf(j).reduce((n, q) => n | (1 << QUALS.findIndex((x) => x.slug === q.slug)), 0);
  const stamp = openAll.reduce((m, j) => (String(j.published || "").slice(0, 10) > m ? String(j.published).slice(0, 10) : m), SINCE);
  const source = `Compiled from the official notices linked on each job page and updated several times a day. Town positions: <a href="https://www.geonames.org/" rel="nofollow noopener" target="_blank">GeoNames</a> (CC BY 4.0). News-Views.in is not a government website.`;

  /* ---- one town ---- */
  const cell = (j) => { const w = fn.isWalkin(j), e = j.application_end; return e ? `<b>${D(e)}</b><small>${w ? "walk-in, " : ""}${inDays(e)}</small>` : `<b>${w ? "Walk-in" : "Open"}</b><small>${w ? "day in the notice" : "no last date given"}</small>`; };
  const row = (j, i, t) => {
    const name = nameOf(j, fn.shortTitle), post = postOf(j, name), spot = spotOf(j, t), n = Number(j.total_vacancies) || 0, q = fn.qualsOf(j).map((x) => QUALS.findIndex((y) => y.slug === x.slug)), fresh = String(j.published) >= plus(TD, -3);
    return `<tr data-i="${i}" data-v="${n}" data-p="${String(j.published).slice(0, 10)}" data-q="${[...q, fn.isWalkin(j) ? "w" : ""].filter((x) => x !== "").join(" ")}"><td>${cell(j)}</td><td><a href="/jobs/${esc(j.id)}/">${esc(name)}${n ? `: ${many(n, "post")}` : ""}</a>${fresh ? tag("New") : ""}${post ? `<small>${esc(post)}</small>` : ""}${spot ? `<small class="nj-at">${esc(spot)}</small>` : ""}</td></tr>`;
  };
  const line = (j) => `<li><a href="/jobs/${esc(j.id)}/">${esc(nameOf(j, fn.shortTitle))}${j.total_vacancies ? `: ${many(Number(j.total_vacancies), "post")}` : ""}</a>${postOf(j, nameOf(j, fn.shortTitle)) ? ` <span class="jl-meta">${esc(postOf(j, nameOf(j, fn.shortTitle), 90))}${j.application_end ? `; last date ${D(j.application_end)}` : ""}</span>` : j.application_end ? ` <span class="jl-meta">last date ${D(j.application_end)}</span>` : ""}</li>`;
  const LV = [["1", "MTS, peon, railway Group D"], ["2", "Junior clerk (LDC)"], ["4", "Senior clerk (UDC), tax assistant"], ["6", "Junior engineer, sub-inspector"], ["7", "Inspector, assistant section officer, nursing officer"], ["10", "Group A officer at entry (IAS, IRS, assistant commandant)"]];

  const town = (s, [k, first]) => {
    const t = G.T.get(k) || { k, name: k.split("|")[0], st: k.split("|")[1], region: PLACES.REGION[k.split("|")[1]], geo: geo().own.get(k), open: [], n: 0, orgs: new Map() };
    const c = t.name, also = ALSO[c] || "", full = also ? `${c} (${also})` : c, L = t.open, n = L.length, alone = L.filter((j) => G.placesOf(j).length === 1), posts = alone.reduce((x, j) => x + (Number(j.total_vacancies) || 0), 0);
    const dated = L.filter((j) => j.application_end), week = dated.filter((j) => days(TD, j.application_end) <= 7), fresh = L.filter((j) => String(j.published) >= plus(TD, -7)), walk = L.filter(fn.isWalkin), big = [...L].sort((a, b) => fn.strength(b) - fn.strength(a));
    const stUrl = stateName.has(t.st) ? `/state/${t.st}/` : "", rel = `jobs-in/${s}/`, names = [...new Map([...big.filter((j) => alone.includes(j)), ...big].map((j) => [bodyOf(String(j.organization || fn.orgKey(j) || ""), t), fn.orgKey(j)]).filter((x) => x[0] && x[1]).reverse()).values()].reverse();
    const Q = QUALS.map((q, i) => [i, q.name, L.filter((j) => fn.qualsOf(j).some((x) => x.slug === q.slug)).length]).filter((x) => x[2]);
    const btn = (f, l, m, on) => `<button type="button" class="chip" data-f="${f}" aria-pressed="${on ? "true" : "false"}">${esc(l)} <span class="chip-n">${m}</span></button>`;
    const tool = n > 3 ? `<div class="nj-f" id="nj-f" role="group" aria-label="Show"><span class="chips-label">Show</span>${btn("", "All", n, 1)}${Q.map(([i, l, m]) => btn(i, l, m)).join("")}${walk.length ? btn("w", "Walk-in", walk.length) : ""}</div>
      <p class="nj-s"><label>Sort by <select id="nj-s"><option value="e">last date</option><option value="p">newest</option><option value="v">most posts</option></select></label> <span id="nj-n" aria-live="polite"></span></p>` : "";
    const list = n ? `${tool}<div class="table-wrap"><table class="hol nj" id="nj-t"><thead><tr><th>Last date</th><th>Recruitment</th></tr></thead><tbody>${L.map((j, i) => row(j, i, t)).join("")}</tbody></table></div>` : `<p class="empty">No open recruitment names ${esc(c)} as the place of work today. New notices are added several times a day; the towns around it and the state-wide recruitments are below.</p>`;
    const orgs = [...t.orgs].map(([id, x]) => { if (id === "tahsil offices") return ["", "Tahsil and taluka offices", Math.max(...x.n), x.n[1]]; const one = new Set([...x.full.keys()].map((f) => f.toLowerCase().replace(/[^a-z]/g, ""))).size < 2 || x.short.size < 2; return [one || new Set([...x.short.keys()].map((o) => o.split(/[\s-]/)[0])).size < 2 ? often(x.short) : "", one ? often(x.full) : shared([...x.full.keys()]), Math.max(...x.n), x.n[1]]; }).sort((a, b) => b[2] - a[2] || b[3] - a[3] || a[0].localeCompare(b[0])).slice(0, 12).filter((x) => x[2] > 1 || x[3]);
    const orgLink = (o, f) => { const n = callOf(f, o, t), u = orgPages.has(slug(o)) ? `<a href="/organization/${slug(o)}/">${esc(n)}</a>` : esc(n); return u + (o && n !== o && !n.toLowerCase().includes(o.toLowerCase()) ? ` <small>${esc(o)}</small>` : ""); };
    const cls = classOf(c), pct = { X: 30, Y: 20, Z: 10 }[cls.c], pay = (lv) => "₹" + inr(Math.round(S.payOf(lv, cls.c, R.da, { ta: !!cls.ta }).net / 100) * 100);
    const why = cls.part ? `${c} counts as part of ${cls.part}, an ${cls.c} city` : cls.as === "special" ? `${c} gets the rate of a Y city under a special order` : cls.as ? `${c} gets the rate of ${cls.as}, class ${cls.c}` : cls.c === "Z" ? `${c} is a class Z town` : `${c} is ${cls.c === "X" ? "an X" : "a Y"} city`;
    const near = t.geo ? towns.filter((x) => x.k !== k && x.geo).map((x) => [x, Math.round(dist(t.geo, x.geo))]).filter((x) => x[1] <= 150).sort((a, b) => a[1] - b[1]).slice(0, 14) : [];
    const wide = openAll.filter((j) => { const st = fn.statesOf(j); return !G.placesOf(j).length && st.length === 1 && st[0].slug === (stUrl ? t.st : "all-india"); }).map((j) => [fn.strength(j), j]).sort((a, b) => b[0] - a[0]).slice(0, 8).map((x) => x[1]);
    const more = [...bySlug.filter(([x, [y]]) => x !== s && y.endsWith("|" + t.st)), ...bySlug.filter(([x, [y]]) => x !== s && !y.endsWith("|" + t.st))].slice(0, 12).map(([x, [y]]) => [`/jobs-in/${x}/`, y.split("|")[0]]);
    const low = L.filter((j) => fn.qualsOf(j).some((q) => /10th|12th/.test(q.slug))), say = (j) => `${nameOf(j, fn.shortTitle)}${j.total_vacancies ? ` (${many(Number(j.total_vacancies), "post")})` : ""}${j.application_end ? `, ${fn.isWalkin(j) ? "walk-in on" : "last date"} ${DL(j.application_end)}` : ""}`;
    const w2 = walk.filter((j) => j.application_end), most = L.filter((j) => Number(j.total_vacancies) > 1).sort((a, b) => b.total_vacancies - a.total_vacancies), n1 = (x, one, more) => (x === 1 ? `one ${one}` : many(x, one, more));
    const faq = [
      { q: `How many government jobs are open in ${c} now?`, a: n ? `On ${DL(TD)} ${year}, ${many(n, "government recruitment")} with a workplace in ${c} or its district ${n === 1 ? "is" : "are"} open${posts ? `, with ${many(posts, "post")} in ${c} only` : ""}. ${week.length ? `${week.length === 1 ? "One closes" : `${week.length} close`} within a week.` : "None of them closes within a week."}` : `None on ${DL(TD)} ${year}. This page fills again with the next notice that names ${c}.` },
      ...(most.length > 2 ? [{ q: `Which are the biggest government recruitments in ${c} at present?`, a: most.slice(0, 4).map((j) => say(j) + (alone.includes(j) ? "" : " (posts in several towns)")).join("; ") + "." }] : []),
      ...(low.length ? [{ q: `Are there government jobs in ${c} after 10th or 12th?`, a: `Yes, ${n1(low.length, "open recruitment")} here ${low.length === 1 ? "has" : "have"} posts for 10th or 12th pass candidates: ${low.slice(0, 4).map(say).join("; ")}${low.length > 4 ? "; and more in the list" : ""}.` }] : []),
      ...(walk.length ? [{ q: `Which walk-in interviews are there in ${c}?`, a: w2.length ? `${w2.slice(0, 5).map((j) => `${nameOf(j, fn.shortTitle)} on ${DL(j.application_end)}`).join("; ")}${walk.length > w2.length ? `; and ${walk.length - w2.length} more with the day in the notice` : ""}. The venue and the papers to carry are in each notice.` : `${many(walk.length, "recruitment")} here ${walk.length === 1 ? "is a walk-in interview" : "are walk-in interviews"}: ${walk.slice(0, 5).map((j) => nameOf(j, fn.shortTitle)).join("; ")}. The day and the venue are in each notice.` }] : []),
      { q: `How much HRA do central government employees get in ${c}?`, a: `${why}, so house rent allowance is ${pct}% of basic pay. With DA at ${R.da}% a new Level 1 employee takes home about ${pay("1")} a month there and a Level 6 employee about ${pay("6")}, before income tax.` },
    ];
    const rz = `ramzan-time-table/${s}/`, hol = `holidays/${year + (TD.slice(5) >= "11-15" ? 1 : 0)}/${t.st}/`;
    const links = [stUrl ? [stUrl, `All ${t.region} jobs`] : null, [findOf(t), `Jobs by distance from ${c}`], ["/walk-in-interview/", "All walk-in interviews"], have(hol) ? ["/" + hol, `${t.region} holidays ${hol.split("/")[1]}`] : null, have(rz) ? ["/" + rz, `Ramzan timings in ${c}`] : null].filter(Boolean);
    const T1 = `Government Jobs in ${full}: ${n} Open (${H.SHORT.en[Number(TD.slice(5, 7)) - 1]} ${year})`, T2 = `Govt Jobs in ${full}: ${n} Open (${H.SHORT.en[Number(TD.slice(5, 7)) - 1]} ${year})`;
    // the snippet: how many, who recruits, walk-ins
    const uniq = [...new Map(names.map((x) => [x.toLowerCase().replace(/[^a-z0-9]/g, ""), x])).values()].filter((x) => x.length <= 24), tail = walk.length > 1 ? `${walk.length} walk-in interviews, posts, last dates and official links.` : "Posts, last dates and official links.";
    const told = (m) => `${many(n, "government job")} open in ${full} on ${DL(TD)}${m ? `: ${uniq.slice(0, m).join(", ")}${uniq.length > m ? " and more" : ""}` : ""}. ${tail}`;
    const desc = n ? [6, 5, 4, 3, 2, 1, 0].filter((m) => m <= uniq.length).map(told).find((x) => x.length <= 160) || told(0) : `Government jobs in ${full}: open recruitments with last dates and official links, towns nearby and ${t.region} jobs, updated several times a day.`;
    out.pages.push(X.page({ lang: "en", rel, published: first, modified: L.reduce((m, j) => (String(j.published).slice(0, 10) > m ? String(j.published).slice(0, 10) : m), first), image: ogImage("og/near/all.png"), source, noindex: !n,
      ld: n ? [{ "@context": "https://schema.org", "@type": "ItemList", name: `Open government jobs in ${c}`, numberOfItems: n, itemListElement: L.slice(0, 50).map((j, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title })) }] : [],
      trail: [["Home", "/"], ["Government jobs by city", "/jobs-near-me/"], [c, "/" + rel]], title: n ? (T1.length <= 66 ? T1 : T2) : `Government Jobs in ${full}: Open Recruitments`, desc, h1: `Government Jobs in ${full}`,
      lede: n ? `${many(n, "government recruitment")} with a workplace in ${c} or its district ${n === 1 ? "is" : "are"} open today.${fresh.length ? ` ${many(fresh.length, "notice")} came in the last seven days.` : ""}${week.length ? ` ${week.length === 1 ? "One closes" : `${week.length} close`} within a week, so ${week.length === 1 ? "it comes" : "those come"} first.` : ""}` : `No open recruitment names ${c} today. Here are the towns around it and the recruitments for all of ${t.region}.`,
      body: [facts([["Open now", inr(n)], posts ? [`Posts in ${esc(c)} only`, inr(posts)] : null, ["Close within a week", inr(week.length)], ["Walk-in interviews", inr(walk.length)]]),
        sect(`Open recruitments in ${esc(c)}`, list), adSlot("list-inline", { format: "responsive", tag: "div" }),
        sect(`Who recruits in ${esc(c)}`, orgs.length > 2 ? `<p>Notices we have read ${since}.</p>` + table(["Employer", "Notices", "Open now"], orgs.map(([o, f, a, b]) => `<tr><td>${orgLink(o, f)}</td><td>${inr(a)}</td><td>${b ? `<b>${inr(b)}</b>` : "–"}</td></tr>`), " nj-o") : ""),
        sect(`Central government pay in ${esc(c)}`, `<p>${esc(why)}: house rent allowance is ${pct}% of basic pay. This is what a new employee takes home in a month at ${R.da}% DA, after NPS and group insurance and before income tax. State and bank pay follow other scales.</p>` + table(["Level", "Typical posts", "In hand"], LV.map(([lv, p]) => `<tr><td>${lv}</td><td>${esc(p)}</td><td><b>${pay(lv)}</b></td></tr>`), " nj-p") + `<p><a href="/salary/">Salary by post</a> and the <a href="/salary/hra-city-list/">HRA city list</a>.</p>`),
        sect(stUrl ? `Open to all of ${esc(t.region)}` : "Open to candidates from everywhere", wide.length ? `<ul class="joblines nj-w">${wide.map(line).join("")}</ul><p><a href="${stUrl || "/state/all-india/"}">${stUrl ? `All ${esc(t.region)} government jobs` : "All central government jobs"}</a></p>` : ""),
        sect(`Towns near ${esc(c)}`, near.length ? `<p class="chips nj-c">${near.map(([x, d]) => { return `<a class="chip" href="${urlOf(x.k) || findOf(x)}">${esc(x.name)} <span class="chip-n">${x.open.length}</span> <small>${d} km</small></a>`; }).join("")}</p>` : "")],
      faq, nav: chips("Also see", links) + chips("Other cities", more) + (n > 3 ? `<script>(${listUi})(${inline({ some: "Showing # of $" })})</script>` : "") }));
  };
  for (const [s, v] of bySlug) town(s, v);

  /* ---- the finder ---- */
  const used = [...G.T.values()].filter((t) => t.open.length && t.geo), idx = new Map(used.map((t, i) => [t.k, i])), GS = geo().raw, states = GS.states.map((s) => [stateName.has(s) ? s : "", PLACES.REGION[s]]);
  const J = placed.map((j) => { const p = G.placesOf(j).filter((k) => idx.has(k)).map((k) => idx.get(k)), name = nameOf(j, fn.shortTitle); return p.length ? [j.id, name, postOf(j, name, 70), Number(j.total_vacancies) || 0, j.application_end || "", p, bitOf(j), (fn.isWalkin(j) ? 1 : 0) | (String(j.published) >= plus(TD, -3) ? 2 : 0)] : null; }).filter(Boolean);
  out.files.push(["near.json", JSON.stringify({ day: TD, s: states, p: used.map((t) => [t.name, GS.states.indexOf(t.st), t.geo[0], t.geo[1], urlOf(t.k)]), j: J })]);
  { // a place that counts for a bigger town leads there when somebody types it; the ones far enough apart stay places of their own
    const OWN = new Set(["Greater Noida", "Bodh Gaya", "Secunderabad", "Kharghar"]), mine = GS.own.split(";").filter((r) => !GROUP[r.split(",")[0]] || OWN.has(r.split(",")[0]));
    const pos = new Map(mine.map((r, i) => { const [n, s] = r.split(","); return [`${n}|${GS.states[s]}`, i]; })), at = (n, s) => pos.get(`${n}|${s}`) ?? pos.get(`${GROUP[n]}|${s}`);
    const forms = PLACES.forms().filter(([f, n, s]) => at(n, s) !== undefined && !pos.has(`${f.replace(/\b[a-z]/g, (c) => c.toUpperCase())}|${s}`)).map(([f, n, s]) => `${f.replace(/[,;]/g, "")},${at(n, s)}`);
    for (const [k, i] of pos) { const old = ALSO[k.split("|")[0]]; if (old) forms.push(`${old.toLowerCase()},${i}`); }      // Aurangabad in Maharashtra, whose name a town in Bihar has too
    out.files.push(["towns.json", JSON.stringify({ src: GS.source, t: [...mine, ...GS.more.split(";")].join(";"), f: [...new Set(forms)].join(";") })]); }
  const top = bySlug.map(([s, [k]]) => [s, G.T.get(k)]).filter((x) => x[1] && x[1].open.length).sort((a, b) => b[1].open.length - a[1].open.length), dl = G.T.get("Delhi|delhi");
  const W = { fail: "The list could not be loaded. Check the connection and try again.", nodate: "no last date given", walkday: "walk-in, day in the notice", last: "last date", walk: "walk-in", now: "today", tom: "tomorrow", inn: "in # days", m: H.SHORT.en, post: "post", posts: "posts", fresh: "New", found: "# open jobs within % km of $.", one: "One open job within % km of $.", wider: "There was little closer, so the distance is wider.", none: "No open job within % km of $. Try a longer distance or another qualification.",
    here: "here", km: "# km", job1: "1 job", jobs: "# jobs", all: "All # jobs in $", state: 'More: <a href="/state/#/">recruitments for all of $</a>, which name no town.', notown: "This town is not in the list. Try the nearest bigger town.", nogeo: "The phone gave no location. Type your town instead.", wait: "Finding where you are…", far: "This place is outside India. Type a town instead." };
  const tool = `<div class="tool nj-tool">
      <div id="nj-box"><label for="nj-q">Your town or district</label>
        <div class="nj-in"><input id="nj-q" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Nagpur" role="combobox" aria-expanded="false" aria-controls="nj-l" aria-autocomplete="list"><button type="button" class="btn btn-primary" id="nj-g">Use my location</button></div>
        <ul id="nj-l" role="listbox" hidden></ul></div>
      <div class="nj-f" id="nj-r" role="group" aria-label="Distance"><span class="chips-label">Within</span>${[25, 50, 100, 200].map((r) => `<button type="button" class="chip" data-r="${r}" aria-pressed="${r === 50 ? "true" : "false"}">${r} km</button>`).join("")}</div>
      <div class="nj-o2"><label>Qualification <select id="nj-k"><option value="0">All</option>${QUALS.map((q, i) => `<option value="${1 << i}">${esc(q.name)}</option>`).join("")}</select></label><label class="nj-chk"><input type="checkbox" id="nj-w"> Walk-in interviews only</label></div>
      <p id="nj-say" class="nj-say" aria-live="polite">${inr(J.length)} open jobs in ${inr(used.length)} towns and districts.</p>
      <div id="nj-out" class="nj-out"></div>
      <p class="tool-note">Your location stays on your phone. It is not sent to us or stored on our side.</p>
    </div>`;
  const byState = [...new Set(towns.map((t) => t.st))].map((s) => [s, PLACES.REGION[s], towns.filter((t) => t.st === s)]).sort((a, b) => a[1].localeCompare(b[1]));
  const inWeek = (t) => t.open.filter((j) => j.application_end && days(TD, j.application_end) <= 7).length, newIn = (t) => t.open.filter((j) => String(j.published) >= plus(TD, -7)).length;
  const noTown = openAll.length - placed.length;
  const hubFaq = [
    { q: "How do I find government jobs near me?", a: "Type your town or district above, or tap Use my location. The list shows open government recruitments by distance, the nearest town first, with the number of posts and the last date. You can keep only posts for your qualification or only walk-in interviews." },
    { q: "Which city has the most open government jobs today?", a: `${dl && dl.open.length > (top[0] ? top[0][1].open.length : 0) ? `Delhi, with ${dl.open.length} open recruitments. After it come ` : "The most are in "}${and(top.slice(0, 4).map(([, t]) => `${t.name} (${t.open.length})`))}. Counted on ${DL(TD)} ${year} from the notices we have read.` },
    { q: "Why does a big recruitment not show up near me?", a: `${many(noTown, "open recruitment")} ${noTown === 1 ? "names" : "name"} no town: the posts are spread over a state or the whole country, as in SSC, railway and state commission recruitments. They are on the page of your state and under All India.` },
    { q: "Can I apply for a government job in another state?", a: "Central government posts are open to citizens from every state. For posts of a state government, a district or a municipality the notice says whether you need a domicile certificate or the language of the state, so read the eligibility part first." },
    { q: "Is my location stored?", a: "No. The distance is worked out in your browser. Your position is not sent to us; only your phone remembers the town you chose last." },
  ];
  out.pages.unshift(X.page({ lang: "en", rel: "jobs-near-me/", published: SINCE, modified: stamp, image: ogImage("og/near/all.png"), source, trail: [["Home", "/"], ["Government jobs near me", "/jobs-near-me/"]],
    title: `Government Jobs Near Me: ${inr(J.length)} Open Jobs by Distance`, desc: `Open government jobs near you: type your town or use your location and see recruitments by distance, with posts and last dates. ${inr(used.length)} towns and districts.`,
    h1: "Government Jobs Near Me", lede: `${inr(J.length)} open government jobs in ${inr(used.length)} towns and districts, sorted by the distance from you. Type your town or use your location.`,
    body: [tool, adSlot("list-inline", { format: "responsive", tag: "div" }),
      sect("Cities with the most open government jobs", table(["City", "Open", "New this week", "Close within a week"], [...(dl && dl.open.length ? [["", dl]] : []), ...top].map(([, t]) => `<tr><td><a href="${urlOf(t.k)}">${esc(t.name)}</a></td><td><b>${inr(t.open.length)}</b></td><td>${newIn(t) || "–"}</td><td>${inWeek(t) || "–"}</td></tr>`), " nj-t4")),
      sect("Every town with an open job, state by state", byState.map(([s, n, l]) => `<p class="nj-st"><b>${stateName.has(s) ? `<a href="/state/${s}/">${esc(n)}</a>` : esc(n)}</b> ${l.map((t) => `<a href="${urlOf(t.k) || findOf(t).replace("/jobs-near-me/", "")}">${esc(t.name)}</a> ${t.open.length}`).join(", ")}</p>`).join(""))],
    faq: hubFaq, nav: chips("Also see", [["/state/", "Jobs by state"], ["/walk-in-interview/", "Walk-in interviews"], ["/jobs-without-exam/", "Jobs without written exam"], ["/closing-soon/", "Closing soon"], ["/state/all-india/", "Central government jobs"]]) + `<script>${KIT_JS}(${nearUi})(NK,${inline(W)})</script>` }));

  /* ---- links from the other pages ---- */
  out.count = J.length;
  out.foot = () => `\n    <a href="/jobs-near-me/">Government jobs near me</a>`;
  const chip = (t) => `<a class="chip" href="${urlOf(t.k)}">${esc(t.name)} <span class="chip-n">${t.open.length}</span></a>`;
  /** The towns with a page, for the home page (the first 16) and the list of states (all). */
  out.home = (max = 16) => `<section class="state-browse">
    <h2 class="section-h">Government jobs by city</h2>
    <nav class="chips" aria-label="Government jobs by city">${top.slice(0, max).map(([, t]) => chip(t)).join("")}<a class="chip" href="/jobs-near-me/">Jobs near me</a></nav>
  </section>`;
  out.stateLink = (s) => { const L = top.map((x) => x[1]).filter((t) => t.st === s); return L.length ? `<nav class="chips" aria-label="By city"><span class="chips-label">By city</span>${L.map(chip).join("")}<a class="chip" href="/jobs-near-me/">By distance</a></nav>` : ""; };
  /** For a job page: the towns of this job that have a page with open jobs, [{ name, url, open }]. */
  out.townsOf = (j) => G.placesOf(j).filter((k) => page.has(k) && G.T.get(k) && G.T.get(k).open.length).map((k) => ({ name: k.split("|")[0], url: urlOf(k), open: G.T.get(k).open }));
  return out;
}
const images = () => [{ file: "og/near/all.png", kicker: "Government jobs by city", title: "Government Jobs Near Me", facts: ["By distance", "Last dates", "Every state"] }];
/** The pages in the order worth asking Google for: the finder, then the towns with the most jobs. */
const urls = () => ["/jobs-near-me/", ...Object.keys(read(FILE)).map((s) => `/jobs-in/${s}/`)];

module.exports = { build, images, urls, gather, choose, classOf, nearKit, nearUi, listUi, geo, slugOf, spotOf, nameOf, postOf, GROUP, ALSO, FILE };
