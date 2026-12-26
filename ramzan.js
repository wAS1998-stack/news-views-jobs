"use strict";
/* Ramzan timetable: /ramzan-time-table/ (every town of cities.js, or the visitor's own place) and one page for each big city,
   Hindi under /hi/. Nothing is typed and nothing is bought: the times are computed from the Sun, the first fast from the new
   moon. After Eid the pages turn to the next Ramzan by themselves.
     Sehri ends when the Sun stands 18 degrees below the horizon, iftar is at sunset; both rounded to the safe side (sehri
     down, iftar up). Compared with tables printed by newspapers for 24 and 26 February and 10 March 2026 (Delhi, Lucknow,
     Hyderabad): never more than a minute apart.
     The first fast is "expected" until data/ramzan.json has the day the newspapers report (fetch-ramzan.js).
   rzSay() writes everything that depends on the date, the town or the visitor's choices; it runs in the build and in the page. */
const fs = require("fs"), path = require("path");
const A = require("./astro.js"), H = require("./holidays.js"), CITIES = require("./cities.js"), F = require("./festivals.js");
const SINCE = "2026-12-26", FILE = path.join(__dirname, "data", "ramzan.json");
const BIG = ["Delhi", "Mumbai", "Hyderabad", "Lucknow", "Kolkata", "Bengaluru", "Patna", "Srinagar", "Chennai", "Bhopal", "Ahmedabad", "Kanpur"];
const plus = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * A.DAY).toISOString().slice(0, 10);
const slug = (n) => n.toLowerCase().replace(/[^a-z]+/g, "-");

/** Ramzan of the Islamic year h: when the crescent can be seen, the first fast each evening gives, and Eid. */
function season(h, known = {}) {
  const near = plus("2026-02-19", Math.round((h - 1447) * 354.36707)), m = F.crescent(near, 1), set = (known[h] || {}).first || "", first = set || m.easy.then;
  const e = F.crescent(plus(first, 30), 1), clamp = (d) => d < plus(first, 29) ? plus(first, 29) : d > plus(first, 30) ? plus(first, 30) : d;
  return { h, year: Number(first.slice(0, 4)), nm: m.nm, rows: m.rows, late: m.easy.then, early: m.hard ? m.hard.then : "", set, first, eid: clamp(e.easy.then), eidHard: e.hard ? clamp(e.hard.then) : "" };
}
/** The Ramzan that is running or comes next; a season is over three days after its last possible Eid. */
function current(T, known) { let h = 1447 + Math.max(0, Math.floor((Date.parse(T) - Date.UTC(2026, 1, 19)) / A.DAY / 354.36707) - 1), s = season(h, known); while (plus(s.first, 33) < T) s = season(++h, known); return s; }
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } };

/** W: words, S: first fast, C: [sehri earlier, iftar later] in minutes. Runs on its own in a browser. */
function rzSay(W, S, C) {
  var R = Math.PI / 180, si = function (x) { return Math.sin(x * R); }, co = function (x) { return Math.cos(x * R); },
    add = function (d, n) { return new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10); },
    dow = function (d) { return new Date(d + "T00:00:00Z").getUTCDay(); }, two = function (n) { return (n < 10 ? "0" : "") + n; },
    f = function (s, a) { return s.replace(/\{(\d)\}/g, function (m, i) { return a[+i]; }); },
    e = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); },
    // minutes after midnight (Indian time) at which the Sun stands deg below the horizon, before sunrise or after sunset
    sun = function (d, la, lo, deg, eve) {
      var day = Date.parse(d + "T00:00:00Z") / 864e5 - 10957.5, t = eve ? 18 : 5.5, i, n, T, M, L, o, dec, c, x;
      for (i = 0; i < 6; i++) {
        n = day + (t - 5.5) / 24; T = (n + .00081) / 36525; M = 357.5291092 + 35999.0502909 * T;
        L = 280.46077 + 36000.76983 * T + (1.914602 - .004817 * T) * si(M) + .019993 * si(2 * M) + .000289 * si(3 * M); o = 23.439291 - .0130042 * T;
        dec = Math.asin(si(o) * si(L)) / R; c = (-si(deg) - si(la) * si(dec)) / (co(la) * co(dec)); if (c > 1 || c < -1) return NaN;
        x = (eve ? 1 : -1) * Math.acos(c) / R - (280.46061837 + 360.98564736629 * n + lo - Math.atan2(si(L) * co(o), co(L)) / R);
        x = ((x % 360) + 540) % 360 - 180; t += x / 15.0410686;
      }
      return t * 60;
    },
    sehri = function (d, p) { return Math.floor(sun(d, p[1], p[2], 18, 0)) - C[0]; }, iftar = function (d, p) { return Math.ceil(sun(d, p[1], p[2], .8333, 1)) + C[1]; },
    hm = function (m) { return (Math.floor(m / 60) % 12 || 12) + ":" + two(m % 60); }, at = function (m) { return f(m < 720 ? W.am : W.pm, [hm(m)]); },
    dn = function (d) { return +d.slice(8) + " " + W.months[+d.slice(5, 7) - 1]; }, dl = function (d) { return W.days[dow(d)] + ", " + dn(d); },
    nth = function (d) { return Math.round((Date.parse(d) - Date.parse(S)) / 864e5) + 1; }, ord = function (n) { return W.ord[n] || n + W.th; },
    long = function (m) { var h = Math.floor(m / 60); return (h ? f(W.h, [h]) + " " : "") + f(W.m, [m % 60]); };
  var api = { sun: sun, sehri: sehri, iftar: iftar, hm: hm, at: at, dn: dn, dl: dl, nth: nth, add: add, dow: dow, long: long, f: f,
    rows: function (p, T) { var s = "", i, d; for (i = 0; i < 30; i++) { d = add(S, i); s += "<tr" + (d === T ? ' class="now"' : dow(d) === 5 ? ' class="fri"' : "") + "><td>" + (i + 1) + "</td><td>" + dn(d) + "<small>" + W.days[dow(d)] + "</small></td><td>" + hm(sehri(d, p)) + "</td><td>" + hm(iftar(d, p)) + "</td></tr>"; } return s; },
    towns: function (L, d) { return L.map(function (p) { return "<li><b>" + hm(sehri(d, p)) + " – " + hm(iftar(d, p)) + "</b> " + (p[3] ? '<a href="' + p[3] + '">' + e(p[0]) + "</a>" : e(p[0])) + "</li>"; }).join(""); },
    // T: the date in India, now: the minute of the day there (none in the build). The box speaks of the first fast before Ramzan
    // and of tomorrow once today's iftar is over.
    day: function (p, T, now) { var n = nth(T); return n < 1 ? S : n > 30 ? add(S, 29) : now > iftar(T, p) && n < 30 ? add(T, 1) : T; },
    box: function (p, T, now) {
      var n = nth(T), d = api.day(p, T, now), a = sehri(d, p), b = iftar(d, p), k = nth(d), say;
      say = n < 1 ? f(n === 0 ? W.eve : W.wait, [dl(S), 1 - n]) : n > 30 ? W.over : f(d === T ? W.today : W.tomorrow, [ord(k), dl(d)]);
      if (now !== undefined && n >= 1 && n <= 30 && d === T) say += " <b>" + (now < a ? f(W.leftS, [long(a - now)]) : now < b ? f(W.leftI, [long(b - now)]) : "") + "</b>";
      return "<div><p>" + W.sehri + '</p><p class="big">' + at(a) + "</p></div><div><p>" + W.iftar + '</p><p class="big">' + at(b) + '</p></div><p class="full">' + say + "</p>";
    } };
  return api;
}
const WORDS = {
  en: { months: H.MONTHS.en, days: H.DAYS.en, am: "{0} am", pm: "{0} pm", h: "{0} h", m: "{0} min", ord: { 1: "1st", 2: "2nd", 3: "3rd", 21: "21st", 22: "22nd", 23: "23rd" }, th: "th", sehri: "Sehri ends", iftar: "Iftar",
    wait: "First fast: {0}, in {1} days.", eve: "The first fast is tomorrow, {0}.", today: "Today is the {0} fast, {1}.", tomorrow: "Times for tomorrow, the {0} fast, {1}.", leftS: "Sehri ends in {0}.", leftI: "Iftar in {0}.", over: "The month of Ramzan is over.",
    here: "Your location", nearby: "Near {0}", pic: "Ramzan {0} Time Table", sub: "Sehri and iftar in {0}", heads: ["Fast", "Date", "Day", "Sehri ends (am)", "Iftar (pm)"], foot: ["Sehri ends at dawn (Sun 18° below the horizon), iftar is at sunset.", "The first fast depends on the moon. Follow your mosque where it differs."], care: "Sehri ends {0} min before dawn (Sun 18° below the horizon), iftar is {1} min after sunset.", sent: "Ramzan {0} time table for {1}: sehri and iftar for all 30 days", find: "Finding your place…", no: "Your phone did not give a location. Choose the nearest town.", far: "This timetable is for India. Choose a town.", busy: "Making the file…" },
  hi: { months: H.MONTHS.hi, days: H.DAYS.hi, am: "सुबह {0}", pm: "शाम {0}", h: "{0} घंटे", m: "{0} मिनट", ord: { 1: "पहला", 2: "दूसरा", 3: "तीसरा", 4: "चौथा", 6: "छठा" }, th: "वां", sehri: "सेहरी ख़त्म", iftar: "इफ़्तार",
    wait: "पहला रोज़ा: {0}, {1} दिन बाद।", eve: "पहला रोज़ा कल है, {0}।", today: "आज {0} रोज़ा है, {1}।", tomorrow: "कल का समय: {0} रोज़ा, {1}।", leftS: "सेहरी ख़त्म होने में {0} बाकी।", leftI: "इफ़्तार में {0} बाकी।", over: "रमज़ान का महीना पूरा हो गया।",
    here: "आपकी जगह", nearby: "{0} के पास", pic: "रमज़ान {0} टाइम टेबल", sub: "{0}: सेहरी और इफ़्तार का समय", heads: ["रोज़ा", "तारीख", "दिन", "सेहरी ख़त्म (सुबह)", "इफ़्तार (शाम)"], foot: ["सेहरी सुबह सादिक पर ख़त्म होती है (सूर्य क्षितिज से 18° नीचे), इफ़्तार सूर्यास्त पर।", "पहला रोज़ा चांद पर निर्भर है। समय अलग हो तो अपनी मस्जिद का मानें।"], care: "सेहरी सुबह सादिक (सूर्य क्षितिज से 18° नीचे) से {0} मिनट पहले ख़त्म, इफ़्तार सूर्यास्त के {1} मिनट बाद।", sent: "रमज़ान {0} टाइम टेबल, {1}: पूरे 30 दिन की सेहरी और इफ़्तार", find: "जगह देखी जा रही है…", no: "फ़ोन से जगह नहीं मिली। सबसे पास का शहर चुनें।", far: "यह टाइम टेबल भारत के लिए है। शहर चुनें।", busy: "फ़ाइल बन रही है…" },
};

/** The page's own script. D: { t: [[name, lat, lon, link]…], s, early, late, y, u: address, lang }. */
function rzPage(D, W) {
  var $ = function (i) { return document.getElementById(i); }, P = D.t[0], S = D.s, C = [0, 0], X, last = "", now = function () { var x = new Date(Date.now() + 198e5); return [x.toISOString().slice(0, 10), x.getUTCHours() * 60 + x.getUTCMinutes()]; },
    store = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } },
    names = D.en || D.t.map(function (p) { return p[0]; }), slug = function (n) { return n.toLowerCase().replace(/[^a-z]+/g, "-"); },
    km = function (a, b) { var x = (a[2] - b[2]) * Math.cos(a[1] * Math.PI / 180), y = a[1] - b[1]; return Math.sqrt(x * x + y * y) * 111.2; };
  function paint(all) {
    var n = now(), d; X = rzSay(W, S, C); $("rb").innerHTML = X.box(P, n[0], n[1]); d = X.day(P, n[0], n[1]);
    if (!all && last === d) return; last = d;
    $("rr").innerHTML = X.rows(P, n[0]); $("rn").textContent = P[0]; if ($("rl")) { $("rl").innerHTML = X.towns(D.t, d); $("rd").textContent = X.dl(d); }
  }
  function pick(p) { P = p; paint(1); }
  function text(x, s, at, y, max) { var w = x.measureText(s).width, k = max && w > max ? max / w : 1; x.save(); x.translate(at, y); x.scale(k, 1); x.fillText(s, 0, 0); x.restore(); }
  function draw() {
    var c = document.createElement("canvas"), x = c.getContext("2d"), w = 1240, h = 1754, own = $("ro").value.trim(), top = own ? 270 : 202, y, i, d, r, font = function (n, b) { x.font = (b || 500) + " " + n + 'px "Public Sans", "Noto Sans Devanagari", system-ui, sans-serif'; }, X0 = [92, 250, 470, 830, 1100], rh = (h - top - 62 - 142) / 30;
    c.width = w; c.height = h; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.fillStyle = "#14213D"; x.fillRect(0, 0, w, top); x.fillStyle = "#E8772E"; x.fillRect(0, top, w, 6); x.fillStyle = "#fff"; x.textBaseline = "middle"; x.textAlign = "center"; y = 74;
    if (own) { font(42, 700); text(x, own, w / 2, 62, w - 120); y = 138; }
    font(64, 800); text(x, W.f(W.pic, [D.y]), w / 2, y, w - 120); font(36, 600); x.fillStyle = "#F6D9C4"; text(x, W.f(W.sub, [P[0]]), w / 2, y + 74, w - 120);
    y = top + 6; x.fillStyle = "#EEF1F6"; x.fillRect(0, y, w, 56); x.fillStyle = "#14213D"; font(25, 700); W.heads.forEach(function (s, i) { text(x, s, X0[i], y + 29, [130, 190, 220, 330, 240][i]); }); y += 56;
    for (i = 0; i < 30; i++) {
      d = X.add(S, i); r = [i + 1, X.dn(d), W.days[X.dow(d)], X.hm(X.sehri(d, P)), X.hm(X.iftar(d, P))]; x.fillStyle = X.dow(d) === 5 ? "#FBEBDD" : i % 2 ? "#F7F8FA" : "#fff"; x.fillRect(0, y, w, rh);
      r.forEach(function (s, k) { x.fillStyle = k > 2 || !k ? "#14213D" : "#3B4256"; font(k > 2 ? 33 : 28, k > 2 || !k ? 700 : 500); text(x, String(s), X0[k], y + rh / 2 + 1, [130, 190, 220, 260, 220][k]); }); y += rh;
    }
    x.fillStyle = "#14213D"; x.fillRect(0, y, w, 3); x.fillStyle = "#3B4256"; font(23, 500); text(x, C[0] || C[1] ? W.f(W.care, C) : W.foot[0], w / 2, y + 32, w - 80); text(x, W.foot[1], w / 2, y + 64, w - 80); x.fillStyle = "#1F5FAE"; font(27, 700); text(x, "news-views.in/" + (D.lang === "hi" ? "hi/" : "") + "ramzan-time-table", w / 2, y + 108, w - 80);
    return c;
  }
  function blob(kind, done) {
    var c = draw(), name = "ramzan-" + D.y + "-" + slug(names[D.t.indexOf(P)] || "timetable");
    c.toBlob(function (b) {
      if (kind !== "pdf") return done(b, name + ".jpg");
      var go = function () { b.arrayBuffer().then(function (a) { done(new Blob([ImgKit.pdf([{ jpg: new Uint8Array(a), w: c.width, h: c.height }], { margin: 0 })], { type: "application/pdf" }), name + ".pdf"); }); }, s;
      if (window.ImgKit) return go(); s = document.createElement("script"); s.src = "/imgkit.js"; s.onload = go; document.head.appendChild(s);
    }, "image/jpeg", .92);
  }
  function save(kind) { return function () { $("rm").textContent = W.busy; blob(kind, function (b, name) { var a = document.createElement("a"), u = URL.createObjectURL(b); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 6e4); $("rm").textContent = ""; }); }; }
  function link() { var i = D.t.indexOf(P); return D.u + (i >= 0 && D.t.length > 1 ? "#" + slug(names[i]) : ""); }
  function share() {
    var s = W.f(W.sent, [D.y, P[0]]), u = link();
    blob("jpg", function (b, name) {
      var F = window.File && new File([b], name, { type: "image/jpeg" });
      if (F && navigator.canShare && navigator.canShare({ files: [F] })) navigator.share({ files: [F], text: s + "\n" + u }).catch(function () {});
      else window.open("https://wa.me/?text=" + encodeURIComponent(s + "\n" + u), "_blank", "noopener");
    });
  }
  W.f = rzSay(W, S, C).f;
  var sel = $("rt"), set = document.querySelectorAll('[name="rs"]'), h = location.hash.slice(1), i, k = store("nv_town");
  if (sel) {
    for (i = 0; i < D.t.length; i++) if (slug(names[i]) === h) k = names[i];
    i = names.indexOf(k); if (i >= 0) { P = D.t[i]; sel.value = String(i); }
    sel.onchange = function () { $("rm").textContent = ""; if (sel.value === "") return; store("nv_town", names[+sel.value]); pick(D.t[+sel.value]); };
  }
  if ($("rg")) { if (!navigator.geolocation) $("rg").hidden = true; $("rg").onclick = function () {
    $("rm").textContent = W.find; navigator.geolocation.getCurrentPosition(function (g) {
      var a = ["", g.coords.latitude, g.coords.longitude], b = D.t.slice().sort(function (x, y) { return km(a, x) - km(a, y); })[0]; $("rm").textContent = "";
      if (km(a, b) > 400) { $("rm").textContent = W.far; return; } a[0] = W.f(W.nearby, [b[0]]); sel.value = ""; pick(a);
    }, function () { $("rm").textContent = W.no; }, { timeout: 15000, maximumAge: 6e5 }); }; }
  // the visitor's own first fast is remembered only once the month has begun: before that it is a guess
  [].forEach.call(set, function (r) { if (D.set && store("nv_roza1") === r.value) { r.checked = true; S = r.value; } r.onchange = function () { S = r.value; if (D.set) store("nv_roza1", S); paint(1); }; });
  $("rc").onchange = $("rf").onchange = function () { C = [+$("rc").value, +$("rf").value]; paint(1); };
  $("ri").onclick = save("jpg"); $("rp").onclick = save("pdf"); $("rw").onclick = share;
  paint(1); setInterval(paint, 2e4); document.addEventListener("visibilitychange", function () { if (!document.hidden) paint(); });
}

/** ctx: what holiday-pages.js got; years: prepared year files; P: { kit, urlOf }. */
function build(ctx, years, P, known = load()) {
  const { esc, SITE, IST_DATE, adSlot, ogImage = () => undefined } = ctx, X = require("./parts.js")(ctx), s = current(IST_DATE, known), out = { pages: [], season: s };
  const NAMES = Object.keys(CITIES), Y = s.year, o = years.find((x) => x.year === Y);
  for (const lang of ["en", "hi"]) {
    const hi = lang === "hi", K = P.kit(lang), { t, dn, dl, and } = K, W = WORDS[lang], S = rzSay(W, s.first, [0, 0]), base = `${hi ? "/hi" : ""}/ramzan-time-table/`, nameOf = (c) => (hi ? CITIES[c][0] : c), T = IST_DATE, unsure = !s.set && s.early && s.early !== s.late;
    const place = (c) => [nameOf(c), CITIES[c][1], CITIES[c][2], BIG.includes(c) ? base + slug(c) + "/" : ""], all = NAMES.map(place), byName = [...NAMES].sort((a, b) => nameOf(a).localeCompare(nameOf(b), lang));
    const past = !s.set && T >= s.first, D1 = dl(s.first);                       // the day has come and no newspaper count: say so
    const began = s.set ? t(`Ramzan ${Y} began in India on ${D1}.`, `भारत में रमज़ान ${Y} का पहला रोज़ा ${D1} को हुआ।`)
      : past ? t(`By our calculation the first fast of Ramzan ${Y} in most of India was on ${D1}. If it was another day where you live, choose that day below.`, `हमारी गणना से भारत के ज़्यादातर हिस्सों में रमज़ान ${Y} का पहला रोज़ा ${D1} को था। आपके यहां कोई और दिन था, तो नीचे वही चुनें।`) : t(`The first fast of Ramzan ${Y} in India is expected on ${dl(s.first)}, if the crescent is seen on the evening before.`, `भारत में रमज़ान ${Y} का पहला रोज़ा ${dl(s.first)} को होने की उम्मीद है, अगर एक शाम पहले चांद दिखे।`);
    const that = s.set || past ? began : t(`That day is expected to be ${D1}, if the crescent is seen on the evening before.`, `यह दिन ${D1} होने की उम्मीद है, अगर एक शाम पहले चांद दिखे।`);
    const first = (p) => [S.at(S.sehri(s.first, p)), S.at(S.iftar(s.first, p))], end = plus(s.eid, -1), endOf = (p) => [S.at(S.sehri(end, p)), S.at(S.iftar(end, p))], lengthOf = (d, p) => S.long(S.iftar(d, p) - S.sehri(d, p));
    const eidList = o && o.central.public.find((h) => /id-ul-fitr/i.test(h.n)), eidTxt = eidList ? t(`The central government's list has Eid-ul-Fitr on ${dl(eidList.d)}.`, `केंद्र सरकार की सूची में ईद-उल-फितर ${dl(eidList.d)} को है।`) : t(`By our calculation Eid-ul-Fitr is likely on ${dl(s.eid)}.`, `हमारी गणना से ईद-उल-फितर ${dl(s.eid)} को हो सकती है।`);
    /* ---- The timetable with its controls, for one town or for all ---- */
    const minutes = (id, label) => `<label>${label}<select id="${id}">${[0, 1, 2, 3, 4, 5, 7, 10, 12, 15].map((n) => `<option value="${n}">${n ? t(`${n} minute${n > 1 ? "s" : ""}`, `${n} मिनट`) : t("none", "कुछ नहीं")}</option>`).join("")}</select></label>`;
    const states = [...new Set(NAMES.map((c) => CITIES[c][3]))].map((g) => [g, H.AREAS[g] ? t(H.AREAS[g][0], H.AREAS[g][1]) : g]).sort((a, b) => a[1].localeCompare(b[1], lang));
    const select = `<label>${t("Town", "शहर")}<select id="rt"><option value="">${W.here}</option>${states.map(([g, n]) => `<optgroup label="${esc(n)}">${byName.filter((c) => CITIES[c][3] === g).map((c) => `<option value="${NAMES.indexOf(c)}"${c === "Delhi" ? " selected" : ""}>${esc(nameOf(c))}</option>`).join("")}</optgroup>`).join("")}</select></label>`;
    const toggle = unsure || s.set ? `<fieldset class="rz-set"><legend>${t("First fast where you live", "आपके यहां पहला रोज़ा")}</legend>${[...new Set([s.early, s.first, s.late].filter(Boolean))].sort().map((d) => `<label><input type="radio" name="rs" value="${d}"${d === s.first ? " checked" : ""}> ${dl(d)}${d === s.first ? ` <small>${s.set ? t("most of India", "ज़्यादातर भारत") : t("expected", "उम्मीद")}</small>` : ""}</label>`).join("")}</fieldset>` : "";
    const sheet = (c, one) => { const start = place(c), D = { t: one ? [start.slice(0, 3)] : all, ...(hi || one ? { en: one ? [c] : NAMES } : {}), s: s.first, ...(s.set ? { set: 1 } : {}), y: Y, u: SITE.url + (one ? start[3] : base), lang };
      return [`<div class="tool bank-now rz">${one ? "" : `<div class="tool-grid">${select}</div><p class="rz-loc"><button type="button" class="btn btn-ghost" id="rg">${t("Use my location", "मेरी जगह का समय")}</button></p>`}
        <div class="result" id="rb">${S.box(start, T)}</div>${toggle}
        <div class="cta-row"><button type="button" class="btn btn-primary" id="rw">${t("Share", "शेयर करें")}</button> <button type="button" class="btn btn-ghost" id="ri">${t("Save picture", "फ़ोटो सेव करें")}</button> <button type="button" class="btn btn-ghost" id="rp">${t("Save PDF", "PDF सेव करें")}</button></div><p class="tool-note" id="rm" role="status"></p>
        <details class="rz-own"><summary>${t("Make it for your mosque, shop or school", "अपनी मस्जिद, दुकान या स्कूल के नाम से बनाएं")}</summary><div class="tool-grid"><label>${t("Name on the timetable", "टाइम टेबल पर नाम")}<input type="text" id="ro" maxlength="70" autocomplete="off"></label>${minutes("rc", t("Stop sehri earlier by", "सेहरी इतना पहले बंद"))}${minutes("rf", t("Iftar later by", "इफ़्तार इतना बाद में"))}</div><p class="tool-note">${t("The picture and the PDF show the name at the top and the times with these minutes. Nothing is uploaded.", "फ़ोटो और PDF में ऊपर नाम और इन मिनटों के साथ समय आएगा। कुछ भी अपलोड नहीं होता।")}</p></details></div>`,
        X.sect(t(`Ramzan ${Y} sehri and iftar time: <span id="rn">${esc(start[0])}</span>`, `रमज़ान ${Y}: <span id="rn">${esc(start[0])}</span> में सेहरी और इफ़्तार का समय`), `<div class="table-wrap"><table class="hol rz-t"><thead><tr><th>${W.heads[0]}</th><th>${W.heads[1]}</th><th>${W.heads[3]}</th><th>${W.heads[4]}</th></tr></thead><tbody id="rr">${S.rows(start, T)}</tbody></table></div><p class="tool-note">${t("Fridays are shaded. The month has 29 or 30 fasts: the last row counts only if the Eid moon is not seen the evening before.", "जुमा रंगीन है। महीने में 29 या 30 रोज़े होते हैं: आखिरी पंक्ति तभी गिनी जाएगी जब एक शाम पहले ईद का चांद न दिखे।")}</p>`, "table"),
        `<script>(function(){${rzSay}${rzPage}rzPage(${X.inline(D)},${X.inline(W)})})()</script>`]; };
    const how = `<p>${t("Sehri ends at dawn (subh sadiq), taken here as the moment the Sun stands 18 degrees below the horizon. Iftar is at sunset. Both are rounded to the safe side: sehri down and iftar up to the full minute. With this rule our times for February and March 2026 are within a minute of the tables newspapers printed for Delhi, Lucknow and Hyderabad.", "सेहरी सुबह सादिक पर ख़त्म होती है। यहां इसका मतलब वह समय है जब सूर्य क्षितिज से 18 डिग्री नीचे होता है। इफ़्तार सूर्यास्त पर है। दोनों को एहतियात से पूरे मिनट में रखा गया है: सेहरी पहले, इफ़्तार बाद में। इस नियम से फ़रवरी और मार्च 2026 का समय दिल्ली, लखनऊ और हैदराबाद की अख़बारों में छपी सूचियों से एक मिनट के भीतर मिलता है।")}</p>
      <p>${t("Many mosques add a few minutes of caution. Shia timetables differ more: iftar comes when the redness has left the eastern sky, about 10 to 15 minutes after sunset, and sehri often ends earlier. Set the minutes above to match your own timetable.", "कई मस्जिदें एहतियात के कुछ मिनट जोड़ती हैं। शिया टाइम टेबल में फ़र्क ज़्यादा है: इफ़्तार पूरब की लाली जाने पर होता है, यानी सूर्यास्त के लगभग 10 से 15 मिनट बाद, और सेहरी अक्सर पहले ख़त्म होती है। ऊपर मिनट चुनकर इसे अपने टाइम टेबल जैसा बना लें।")}</p>`;
    const cityLinks = (here) => X.chips(t("Time tables", "टाइम टेबल"), [[base, t("All towns", "सभी शहर"), !here], ...BIG.map((c) => [place(c)[3], nameOf(c), c === here])]);
    const eidUrl = o ? `${K.base}${Y}/eid-ul-fitr/` : "", more = X.chips(t("More", "और देखें"), [...(o ? [[eidUrl, t(`Eid-ul-Fitr ${Y}`, `ईद-उल-फितर ${Y}`)], [`${K.base}${Y}/festivals/`, t(`Festival dates ${Y}`, `${Y} के त्योहार`)], [`${K.base}${Y}/`, t(`Government holidays ${Y}`, `सरकारी छुट्टियां ${Y}`)]] : []), [`${hi ? "/hi" : ""}/bank-holiday-today/`, t("Is the bank open today?", "आज बैंक खुला है?")]]);
    const add = (p) => out.pages.push(X.page({ lang, published: SINCE, modified: IST_DATE, image: ogImage("og/holidays/ramzan.png"), source: t(`Times and the age of the Moon are our own calculation in Indian Standard Time, for the middle of the town and a level horizon. Town positions: <a href="https://www.geonames.org/" rel="nofollow noopener" target="_blank">GeoNames</a> (CC BY 4.0).${s.set ? " The first fast is the day newspapers reported after the moon was sighted." : ""}`, `समय और चांद की उम्र हमारी अपनी गणना है (भारतीय समय), शहर के बीच और समतल क्षितिज के लिए। शहरों की स्थिति: <a href="https://www.geonames.org/" rel="nofollow noopener" target="_blank">GeoNames</a> (CC BY 4.0)।${s.set ? " पहले रोज़े की तारीख वह है जो चांद दिखने के बाद अख़बारों ने बताई।" : ""}`), ...p }));
    const startAsk = { q: t(`When is the first roza of Ramzan ${Y}?`, `रमज़ान ${Y} का पहला रोज़ा कब है?`), a: `${began}${unsure && !past ? t(` If it is already seen a day earlier, the first fast is ${dl(s.early)}.`, ` एक दिन पहले ही दिख जाए, तो पहला रोज़ा ${dl(s.early)} को होगा।`) : ""}` };
    const eidAsk = { q: t(`When is Eid after Ramzan ${Y}?`, `रमज़ान ${Y} के बाद ईद कब है?`), a: `${eidTxt} ${t("The crescent on the evening before decides.", "फ़ैसला एक शाम पहले चांद दिखने से होता है।")}` };
    const lastQ = { q: t("Why does my mosque print another time?", "मेरी मस्जिद का समय अलग क्यों है?"), a: t("Mosques add minutes of caution, use another angle for dawn or a table made for a bigger town nearby. Follow your mosque; the difference is usually a few minutes.", "मस्जिदें एहतियात के मिनट जोड़ती हैं, सुबह सादिक का दूसरा हिसाब लेती हैं या पास के बड़े शहर की सूची छापती हैं। अपनी मस्जिद का समय मानें; फ़र्क आम तौर पर कुछ मिनट का होता है।") };

    /* ---- All towns ---- */
    const D0 = place("Delhi"), [tool, table, script] = sheet("Delhi"), show = S.day(D0, T), sorted = NAMES.map((c) => [c, S.sun(s.first, CITIES[c][1], CITIES[c][2], .8333, 1)]).sort((a, b) => a[1] - b[1]), [lo, hiest] = [sorted[0], sorted[sorted.length - 1]];
    const moonRows = s.rows.map((r) => `<tr><td>${K.ds(r.d)}<small>${H.DAYS[lang][H.dow(r.d)]}</small></td><td>${t(`${r.age} hours old, ${["too young to be seen", "hard to see", "easy to see in a clear sky"][r.see]}`, `${r.age} घंटे का, ${["दिखना मुमकिन नहीं", "मुश्किल से दिखेगा", "साफ़ आसमान में आसानी से दिखेगा"][r.see]}`)}</td><td>${dl(r.then)}</td></tr>`);
    const daysIn = () => { if (!o) return ""; const pick = (re) => { const g = {}; for (const l of o.lists) for (const k of ["public", "restricted"]) for (const h of l[k]) if (re.test(h.n) && h.d >= s.first && h.d <= s.eid) { const e = (g[h.d] = g[h.d] || { public: [], restricted: [] }); if (!e.public.includes(l) && !e.restricted.includes(l)) e[k].push(l); } return g; };
      const who = (L) => and(L.map((l) => l.slug === "central" ? t("central offices", "केंद्रीय दफ़्तर") : K.P(l))), row = (n, re) => Object.entries(pick(re)).map(([d, g]) => [d, `<tr><td>${K.ds(d)}<small>${H.DAYS[lang][H.dow(d)]}</small></td><td><b>${n}</b></td><td data-l="${t("Offices closed", "दफ़्तर बंद")}">${esc(who(g.public)) || t("none", "कहीं नहीं")}</td><td data-l="${t("Optional holiday", "ऐच्छिक छुट्टी")}">${esc(who(g.restricted)) || "–"}</td></tr>`]);
      const rows = [...row(t("Jamat-ul-Vida (last Friday)", "जमात-उल-विदा (अलविदा जुमा)"), /jam[ua]t|last friday/i), ...row(t("Shab-e-Qadr", "शब-ए-क़द्र"), /qadr/i)].sort((a, b) => a[0].localeCompare(b[0])).map((r) => r[1]); if (!rows.length) return "";
      return X.sect(t(`Holidays in Ramzan ${Y}`, `रमज़ान ${Y} में छुट्टियां`), X.table([t("Date", "तारीख"), t("Day", "अवसर"), t("Offices closed", "दफ़्तर बंद"), t("Optional holiday", "ऐच्छिक छुट्टी")], rows, " stack") + `<p>${t("As printed in the government holiday orders.", "सरकारी अवकाश आदेशों के अनुसार।")} ${eidUrl ? `<a href="${eidUrl}">${t(`Eid-ul-Fitr ${Y}: which states and banks close`, `ईद-उल-फितर ${Y}: किस राज्य में कब छुट्टी, बैंक कहां बंद`)} &rarr;</a>` : ""}</p>`, "days"); };
    add({ rel: base.slice(1), twin: hi ? "ramzan-time-table/" : "hi/ramzan-time-table/", trail: [[t("Home", "होम"), hi ? "/hi/" : "/"], [t("Holidays", "छुट्टियां"), `${K.base}${(o || years[0]).year}/`], [t(`Ramzan ${Y}`, `रमज़ान ${Y}`), base]],
      h1: t(`Ramzan ${Y} Time Table: Sehri and Iftar`, `रमज़ान ${Y} टाइम टेबल: सेहरी और इफ़्तार का समय`), title: t(`Ramzan ${Y} Time Table: Sehri and Iftar Time by City`, `रमज़ान ${Y} टाइम टेबल: सेहरी और इफ़्तार का समय, शहर के हिसाब से`),
      desc: t(`Ramzan ${Y} sehri and iftar time for ${NAMES.length} Indian towns or your own location, all 30 days from ${dn(s.first)}. Save the timetable as a picture or PDF.`, `रमज़ान ${Y} में सेहरी और इफ़्तार का समय: ${NAMES.length} शहर या आपकी अपनी जगह, ${dn(s.first)} से पूरे 30 दिन। टाइम टेबल फ़ोटो या PDF में सेव करें।`),
      lede: `${began} ${t(`In Delhi sehri ends at ${first(D0)[0]} and iftar is at ${first(D0)[1]} that day. Choose your town for all 30 days.`, `दिल्ली में उस दिन सेहरी ${first(D0)[0]} बजे ख़त्म होगी और इफ़्तार ${first(D0)[1]} बजे होगा। पूरे 30 दिन के लिए अपना शहर चुनें।`)}`,
      faq: [startAsk, { q: t(`What is the sehri and iftar time on the first day in Delhi, Mumbai and Hyderabad?`, "पहले दिन दिल्ली, मुंबई और हैदराबाद में सेहरी और इफ़्तार का समय क्या है?"), a: `${["Delhi", "Mumbai", "Hyderabad"].map((c) => t(`${c}: sehri ends ${first(place(c))[0]}, iftar ${first(place(c))[1]}`, `${nameOf(c)}: सेहरी ${first(place(c))[0]} तक, इफ़्तार ${first(place(c))[1]}`)).join("; ")}${t(".", "।")}` }, eidAsk,
        { q: t("How long is the fast?", "रोज़ा कितना लंबा है?"), a: t(`In Delhi ${lengthOf(s.first, D0)} on the first day and ${lengthOf(end, D0)} on the last, because the days grow longer.`, `दिल्ली में पहले दिन ${lengthOf(s.first, D0)} और आखिरी दिन ${lengthOf(end, D0)}, क्योंकि दिन बड़े होते जाते हैं।`) },
        { q: t("My town is not in the list. How do I find the time?", "मेरा शहर सूची में नहीं है। समय कैसे देखें?"), a: t("Press “Use my location”: the times are then computed for the place where your phone is, and the position is not sent anywhere. Or take the nearest town: 25 km further west everything is about a minute later, 25 km further east a minute earlier.", "“मेरी जगह का समय” दबाएं: समय उसी जगह के लिए निकलेगा जहां आपका फ़ोन है, और यह जगह कहीं भेजी नहीं जाती। या सबसे पास का शहर लें: 25 किमी पश्चिम जाने पर समय लगभग एक मिनट बाद और 25 किमी पूरब जाने पर एक मिनट पहले होता है।") },
        { q: t("Where in India is iftar first and last?", "भारत में इफ़्तार सबसे पहले और सबसे बाद में कहां होता है?"), a: t(`Of the ${NAMES.length} towns in this list, ${lo[0]} is first (${first(place(lo[0]))[1]}) and ${hiest[0]} last (${first(place(hiest[0]))[1]}) on the first day.`, `सूची के ${NAMES.length} शहरों में पहले दिन सबसे पहले ${nameOf(lo[0])} में (${first(place(lo[0]))[1]}) और सबसे बाद में ${nameOf(hiest[0])} में (${first(place(hiest[0]))[1]})।`) }, lastQ],
      body: [tool, table, adSlot(hi ? "hi-guide-inline" : "guide-inline"),
        X.sect(t(`${NAMES.length} towns: sehri ends and iftar on <span id="rd">${dl(show)}</span>`, `${NAMES.length} शहर: <span id="rd">${dl(show)}</span> को सेहरी ख़त्म और इफ़्तार`), `<p>${t("First the end of sehri (am), then iftar (pm).", "पहले सेहरी ख़त्म होने का समय (सुबह), फिर इफ़्तार (शाम)।")} ${t(`Kolkata, for example: ${first(place("Kolkata")).join(" and ")} on the first day.`, `जैसे कोलकाता: पहले दिन ${first(place("Kolkata")).join(" और ")}।`)}</p><details class="rz-all"><summary>${t(`Show all ${NAMES.length} towns`, `सभी ${NAMES.length} शहर दिखाएं`)}</summary><ul class="hol-cols towns rz-l" id="rl">${S.towns(all, show)}</ul></details>`, "towns"),
        X.sect(t(`When does Ramzan ${Y} begin in India?`, `भारत में रमज़ान ${Y} कब शुरू होगा?`), `<p>${esc(began)} ${s.set || past ? "" : t("The month begins on the evening the new crescent is seen, so the date is certain only that evening. Kerala and coastal Karnataka sometimes begin a day before the rest of India.", "महीना उस शाम शुरू होता है जब नया चांद दिखे, इसलिए तारीख उसी शाम पक्की होती है। केरल और तटीय कर्नाटक में कभी-कभी बाकी भारत से एक दिन पहले रोज़ा शुरू होता है।")}</p>${X.table([t("Evening", "शाम"), t("The Moon at sunset in Delhi", "दिल्ली में सूर्यास्त के समय चांद"), t("First fast if seen", "दिखे तो पहला रोज़ा")], moonRows)}`, "start"),
        daysIn(), X.sect(t("How the times are calculated", "समय कैसे निकाला गया है"), how, "how"), script],
      nav: `<section class="related">${cityLinks("")}${more}</section>` });

    /* ---- One page per big city ---- */
    for (const c of BIG) {
      const p = place(c), [tool1, table1, script1] = sheet(c, true), n = p[0], [a, b] = first(p), [a2, b2] = endOf(p), dist = (x) => Math.hypot((CITIES[x][2] - p[2]) * Math.cos(p[1] * Math.PI / 180), CITIES[x][1] - p[1]) * 111.2;
      const near = NAMES.filter((x) => x !== c).sort((x, y) => dist(x) - dist(y)).slice(0, 8), diff = (v) => v === 0 ? t("same", "वही") : v < 0 ? t(`${-v} min earlier`, `${-v} मिनट पहले`) : t(`${v} min later`, `${v} मिनट बाद`);
      const rel = `${base.slice(1)}${slug(c)}/`;
      add({ rel, twin: hi ? rel.slice(3) : "hi/" + rel, trail: [[t("Home", "होम"), hi ? "/hi/" : "/"], [t(`Ramzan ${Y}`, `रमज़ान ${Y}`), base], [n, p[3]]],
        h1: t(`${n} Ramzan Time Table ${Y}`, `${n} रमज़ान टाइम टेबल ${Y}`), title: t(`${n} Ramzan Time Table ${Y}: Sehri and Iftar Time`, `${n} रमज़ान टाइम टेबल ${Y}: सेहरी और इफ़्तार का समय`),
        desc: t(`Sehri and iftar time in ${n} for all 30 days of Ramzan ${Y}. First fast ${dn(s.first)}: sehri ends ${a}, iftar ${b}. Save it as a picture or PDF.`, `${n} में रमज़ान ${Y} के पूरे 30 दिन की सेहरी और इफ़्तार। पहला रोज़ा ${dn(s.first)}: सेहरी ${a} तक, इफ़्तार ${b}। फ़ोटो या PDF में सेव करें।`),
        lede: `${t(`In ${n}, sehri ends at ${a} and iftar is at ${b} on the first day of Ramzan ${Y}.`, `${n} में रमज़ान ${Y} के पहले दिन सेहरी ${a} बजे ख़त्म होगी और इफ़्तार ${b} बजे होगा।`)} ${that}`,
        faq: [{ q: t(`What is the sehri time in ${n} on the first day of Ramzan ${Y}?`, `रमज़ान ${Y} के पहले दिन ${n} में सेहरी का समय क्या है?`), a: t(`Sehri ends at ${a} on ${dl(s.first)}. By the last fast it is ${a2}.`, `${dl(s.first)} को सेहरी ${a} बजे ख़त्म होगी। आखिरी रोज़े तक यह ${a2} हो जाएगी।`) },
          { q: t(`What is the iftar time in ${n}?`, `${n} में इफ़्तार का समय क्या है?`), a: t(`${b} on the first day and ${b2} on the last.`, `पहले दिन ${b} और आखिरी दिन ${b2}।`) },
          { q: t(`How long is the fast in ${n}?`, `${n} में रोज़ा कितना लंबा है?`), a: t(`${lengthOf(s.first, p)} on the first day, ${lengthOf(end, p)} on the last.`, `पहले दिन ${lengthOf(s.first, p)}, आखिरी दिन ${lengthOf(end, p)}।`) }, startAsk, eidAsk, lastQ],
        body: [tool1, table1, adSlot(hi ? "hi-guide-inline" : "guide-inline"),
          X.sect(t(`Towns near ${n} on ${dn(s.first)}`, `${n} के पास के शहर, ${dn(s.first)}`), X.table([t("Town", "शहर"), t("Sehri ends", "सेहरी ख़त्म"), t("Iftar", "इफ़्तार")], near.map((x) => { const q = place(x), A1 = S.sehri(s.first, q), B1 = S.iftar(s.first, q); return `<tr><td><a href="${q[3] || `${base}#${slug(x)}`}">${esc(q[0])}</a></td><td>${S.hm(A1)}<small>${diff(A1 - S.sehri(s.first, p))}</small></td><td>${S.hm(B1)}<small>${diff(B1 - S.iftar(s.first, p))}</small></td></tr>`; }), " rz-n") + `<p><a href="${base}">${t(`All ${NAMES.length} towns, or your own location`, `सभी ${NAMES.length} शहर, या आपकी अपनी जगह`)} &rarr;</a></p>`, "near"),
          X.sect(t("How the times are calculated", "समय कैसे निकाला गया है"), how, "how"), script1],
        nav: `<section class="related">${cityLinks(c)}${more}</section>` });
    }
  }
  return out;
}
/** The link other pages show from 75 days before the first fast until Eid (footer, home page, festival pages), or null. */
function linkFor(T, lang = "en") {
  const s = current(T, load()); if (T < plus(s.first, -75) || T > s.eid) return null;
  return { url: `${lang === "hi" ? "/hi" : ""}/ramzan-time-table/`, name: lang === "hi" ? `रमज़ान ${s.year} टाइम टेबल` : `Ramzan time table ${s.year}`, first: s.first, year: s.year, set: !!s.set };
}
const images = (T = new Date(Date.now() + 198e5).toISOString().slice(0, 10)) => { const s = current(T, load()); return [{ file: "og/holidays/ramzan.png", kicker: "Sehri and iftar", title: `Ramzan ${s.year} Time Table`, facts: [`${Object.keys(CITIES).length} towns`, "All 30 days", "Picture and PDF"] }]; };
module.exports = { build, images, linkFor, season, current, load, rzSay, rzPage, WORDS, BIG, FILE, slug };
