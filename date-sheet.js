"use strict";
/* Board exam date sheets (/date-sheet/ and one page per board and class; Hindi under /hi/ for the boards that have a Hindi
   name in the data). data/date-sheets.json holds only what the boards' own papers print; everything else (weekday, gap
   before a paper, days left, next paper, holidays between the papers, questions) is computed. dsKit() runs in the build and
   in the visitor's browser, where it makes a personal date sheet: subjects, gaps, picture, PDF, phone calendar.
   watch-datesheets.js notices a revised date sheet and the boards that are still missing. No AI. */
const fs = require("fs"), path = require("path"), H = require("./holidays.js"), W0 = require("./watch-datesheets.js");
const FILE = path.join(__dirname, "data", "date-sheets.json"), BORN = "2026-12-26", DAY = 864e5;
const load = () => JSON.parse(fs.readFileSync(FILE, "utf8"));
const slug = (s) => s.toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), keyOf = (s) => s.toLowerCase().replace(/\//g, "-");
const uniq = (a) => [...new Set(a)], gapOf = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const fit = (L) => L.filter(Boolean).reduce((s, x) => (s && (s + " " + x).length > 158 ? s : s ? s + " " + x : x), "");   // whole sentences, as many as a search result shows

/** "2027-02-17 L | 041=Mathematics Standard | Physics Paper I @physics" → papers { d date, z sitting, c code, n name, k key }.
    Papers with the same key (two parts of one subject) belong to one subject. */
const papers = (rows) => rows.flatMap((r) => { const [h, ...L] = r.split(" | "), [d, z] = h.split(" ");
  return L.map((x) => { const g = (x.match(/ @(\S+)$/) || [])[1], y = x.replace(/ @\S+$/, ""), m = y.match(/^([^=]*\d[^=]*|[A-Z]{1,2}\d?)=(.*)$/), c = m ? m[1] : "", n = m ? m[2] : y; return { d, z, c, n, k: g ? keyOf(g) : c && !/[ .,–]/.test(c) ? keyOf(c) : slug(n) }; }); });
/** "13:30" → "1:30 PM" / "दोपहर 1:30". */
const clock = (s, hi) => { const [h, m] = s.split(":").map(Number), t = `${h % 12 || 12}:${String(m).padStart(2, "0")}`; return hi ? `${h < 12 ? "सुबह" : h < 16 ? "दोपहर" : "शाम"} ${t}` : `${t} ${h < 12 ? "AM" : "PM"}`; };
const spanT = (s, hi) => { const [a, z] = s.split("-").map((x) => clock(x, hi)); return `${a} – ${hi && a.split(" ")[0] === z.split(" ")[0] ? z.split(" ")[1] : z}`; };
/** A subject's name inside a sentence: "English (Language and Literature)" → "English". */
const lean = (n) => n.replace(/ \([^)]*\)/g, "").replace(/ (Standard|Core|Course-[AB]|स्टैंडर्ड|कोर|कोर्स-(?:ए|बी))$/, "").replace(/,? Paper-?\s?I+[AB]?$|, (First|Second|Third) Language$/, "").replace(/^Part I+: /, "");

/* ---- runs in the build and in the browser ------------------------------ */
/** D: { p: [[date, time no., key, name, code]…], t: [[label, start, end, start 2, end 2, label 1, label 2]…], g: { key: name of a subject with several papers } }.
    s = 0 or 1 when the visitor knows the sitting (Bihar Matric holds every paper twice a day). */
function dsKit(D, W, s) {
  var num = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }, f = function (s, a) { return s.replace(/\{(\d)\}/g, function (m, i) { return a[+i]; }); },
    e = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); },
    dn = function (d) { return +d.slice(8) + " " + W.months[+d.slice(5, 7) - 1]; }, wd = function (d) { return W.days[new Date(d + "T00:00:00Z").getUTCDay()]; }, sp = function (a, b) { return a.slice(0, 7) === b.slice(0, 7) ? +a.slice(8) + "–" + dn(b) : dn(a) + " – " + dn(b); },
    left = function (d, T) { var n = num(T, d); return n < 0 ? W.over : !n ? W.today : n === 1 ? W.tomorrow : f(W.inN, [n]); },
    name = function (k) { return D.g[k] || (D.p.filter(function (p) { return p[2] === k; })[0] || [])[3] || k; },
    short = function (n) { return n.replace(/ \([^)]*\)/g, ""); },
    rows = function (K) { return D.p.filter(function (p) { return K.indexOf(p[2]) >= 0; }); },
    time = function (p) { var t = D.t[p[1]]; return (t[3] && t[5 + s]) || t[0]; },
    free = function (a, b) { return num(a[0], b[0]) - 1; },                                  /* full days between two papers, -1 = the same day */
    rest = function (n) { return n < 0 ? W.same : !n ? W.none : n === 1 ? W.one : f(W.many, [n]); },
    table = function (K, T) {
      var R = rows(K), done = 0;
      return '<div class="table-wrap"><table class="hol dsh"><thead><tr><th>' + W.head.join("</th><th>") + "</th></tr></thead><tbody>" + R.map(function (p, i) {
        var n = i ? free(R[i - 1], p) : 1, now = !done && p[0] >= T; if (now) done = 1;
        return "<tr" + (p[0] < T ? ' class="old"' : now ? ' class="next"' : "") + "><td><b>" + dn(p[0]) + "</b><small>" + wd(p[0]) + "</small></td><td><b>" + e(p[3]) + (p[4] ? " <i>" + e(p[4]) + "</i>" : "") + "</b><small>" + time(p) + "</small></td><td>" +
          (i ? "<b" + (n < 1 ? ' class="no"' : "") + ">" + rest(n) + "</b><small>" + left(p[0], T) + "</small>" : "<b>" + left(p[0], T) + "</b>") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    },
    /* "5 papers in 20 days. The longest gap is 4 days, before Science. No gap before English." */
    say = function (K) {
      var R = rows(K), top = 0, at = "", tight = []; if (R.length < 2) return R.length ? f(W.sole, [dn(R[0][0])]) : "";
      R.forEach(function (p, i) { var n = i ? free(R[i - 1], p) : 0; if (n > top) { top = n; at = short(p[3]); } if (i && n < 1) tight.push(short(p[3])); });
      return f(W.sum, [R.length, num(R[0][0], R[R.length - 1][0]) + 1]) + (top ? " " + f(top === 1 ? W.long1 : W.long, [top, at]) : "") + (tight.length ? " " + f(W.tight, [tight.join(", ")]) : "");
    },
    /* the next day with a paper: [date, names] or null */
    next = function (T, M) { var p = D.p.filter(function (q) { return q[0] >= T && (!M || M.indexOf(q[2]) >= 0); })[0], L; if (!p) return null; L = D.p.filter(function (q) { return q[0] === p[0] && (!M || M.indexOf(q[2]) >= 0); }).map(function (q) { return q[3]; }); return [p[0], L]; },
    tile = function (T) { var n = next(T), A; if (!n) return "<dt>" + W.next + "</dt><dd>" + W.done + "</dd>"; A = next(n[0], D.m); if (A && A[0] === n[0]) n = [n[0], A[1].concat(n[1].filter(function (x) { return A[1].indexOf(x) < 0; }))];
      return "<dt>" + W.next + "</dt><dd>" + left(n[0], T) + "<small>" + dn(n[0]) + ": " + e(n[1].slice(0, 2).map(short).join(", ")) + (n[1].length > 2 ? " " + f(W.more, [n[1].length - 2]) : "") + "</small></dd>"; };
  return { f: f, e: e, dn: dn, wd: wd, sp: sp, left: left, name: name, short: short, rows: rows, time: time, free: free, rest: rest, table: table, say: say, next: next, tile: tile, num: num };
}
/** The hub: one line per date sheet, [name, link, first day, last day, [[date, names]…]]. */
function dsHub(L, W, T) {
  var X = dsKit({ p: [], t: [], g: {} }, W), today = L.filter(function (x) { return x[4].some(function (p) { return p[0] === T; }); });
  return { rows: L.map(function (x) {
      var n = x[4].filter(function (p) { return p[0] >= T; })[0];
      return "<tr" + (n ? "" : ' class="old"') + '><td><a href="' + x[1] + '"><b>' + X.e(x[0]) + "</b></a><small>" + X.sp(x[2], x[3]) + "</small></td><td>" + (n ? X.dn(n[0]) + ": " + X.e(n[1]) + "<small>" + X.left(n[0], T) + "</small>" : W.done) + "</td></tr>";
    }).join(""),
    today: today.length ? "<strong>" + W.papers + " (" + X.dn(T) + "):</strong> " + today.map(function (x) { return '<a href="' + x[1] + '">' + X.e(x[0]) + "</a>: " + X.e(x[4].filter(function (p) { return p[0] === T; })[0][1]); }).join("; ") + "." : "" };
}
/** The visitor's own date sheet. Browser only. */
function dsUi(D, W) {
  var $ = function (i) { return document.getElementById(i); }, all = function (q) { return [].slice.call(document.querySelectorAll(q)); }, box = $("dc"), sel = $("da"), sit = $("dz"), S = [], T = "", X,
    known = D.p.map(function (p) { return p[2]; }), KEY = "nv_ds_" + D.k,
    store = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (x) { return null; } },
    clean = function (s) { return String(s || "").split(",").filter(function (k, i, L) { return known.indexOf(k) >= 0 && L.indexOf(k) === i; }); },
    tick = function (k) { var i = all("#dc input").filter(function (x) { return x.value === k; })[0], l, s; if (i) return i; l = document.createElement("label"); i = document.createElement("input"); s = document.createElement("span"); l.className = "ds-c"; i.type = "checkbox"; i.value = k; s.textContent = X.name(k); l.appendChild(i); l.appendChild(s); box.appendChild(l); return i; },
    link = function () { return location.origin + D.u + "#s=" + S.join(","); };
  function paint(mine) {
    X = dsKit(D, W, sit && sit.value !== "" ? +sit.value : undefined); S.forEach(tick); all("#dc input").forEach(function (i) { i.checked = S.indexOf(i.value) >= 0; });
    all("[data-set]").forEach(function (b) { var K = b.getAttribute("data-set").split(","); b.setAttribute("aria-pressed", K.length === S.length && K.every(function (k) { return S.indexOf(k) >= 0; })); });
    $("dt").innerHTML = S.length ? X.table(S, T) : ""; $("dq").textContent = S.length ? X.say(S) : W.empty; all("#dd button").forEach(function (b) { b.disabled = !S.length; });
    if (mine) { store(KEY, S.join(",")); try { history.replaceState(null, "", "#s=" + S.join(",")); } catch (x) {} }
  }
  function clock() {                                                                          /* after midnight in India: days left, next paper, papers that are over */
    var t = new Date(Date.now() + 198e5).toISOString().slice(0, 10), next; if (t === T) return; T = t; paint(); $("dw").innerHTML = X.tile(T);
    all("[data-s]").forEach(function (b) { b.innerHTML = X.table(b.getAttribute("data-s").split(","), T); }); next = (X.next(T) || [])[0];
    all("tr[data-d]").forEach(function (r) { var d = r.getAttribute("data-d"); r.className = d < T ? "old" : d === next ? "next" : ""; });
  }
  function draw(a4) {
    var R = X.rows(S), w = 1240, rh = Math.max(62, Math.min(116, 1290 / R.length)), top = 226, h = top + 66 + R.length * rh + 156, c = document.createElement("canvas"), x = c.getContext("2d"), who = $("dn").value.trim(), y,
      font = function (n, b) { x.font = (b || 500) + " " + n + 'px "Public Sans", "Noto Sans Devanagari", system-ui, sans-serif'; },
      text = function (s, at, y, max, side) { var m = x.measureText(s).width, k = m > max ? max / m : 1; x.save(); x.textAlign = side || "left"; x.translate(at, y); x.scale(k, 1); x.fillText(s, 0, 0); x.restore(); };
    if (a4 && h < 1754) h = 1754; c.width = w; c.height = h; x.textBaseline = "middle"; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.fillStyle = "#14213D"; x.fillRect(0, 0, w, top); x.fillStyle = "#E8772E"; x.fillRect(0, top, w, 6);
    x.fillStyle = "#fff"; font(58, 800); text(D.h, w / 2, 86, w - 110, "center"); x.fillStyle = "#F6D9C4"; font(38, 600); text(who || W.mine, w / 2, 166, w - 110, "center");
    y = top + 6; x.fillStyle = "#EEF1F6"; x.fillRect(0, y, w, 60); x.fillStyle = "#14213D"; font(27, 700); text(W.head[0], 56, y + 31, 260); text(W.head[1], 330, y + 31, 600); text(W.head[2], w - 56, y + 31, 260, "right"); y += 60;
    R.forEach(function (p, i) {
      var n = i ? X.free(R[i - 1], p) : 1, big = Math.min(37, rh * .36), small = Math.min(26, rh * .27), a = y + rh * .36, b = y + rh * .72; x.fillStyle = i % 2 ? "#F7F8FA" : "#fff"; x.fillRect(0, y, w, rh);
      x.fillStyle = "#14213D"; font(big, 700); text(X.dn(p[0]), 56, a, 256); text(p[3], 330, a, 600); x.fillStyle = "#4A5368"; font(small, 500); text(X.wd(p[0]), 56, b, 256); text((p[4] ? p[4] + " · " : "") + X.time(p), 330, b, 600);
      if (i) { x.fillStyle = n < 1 ? "#B3261E" : "#14213D"; font(big * .9, 700); text(X.rest(n), w - 56, y + rh / 2, 250, "right"); } y += rh;
    });
    x.fillStyle = "#14213D"; x.fillRect(0, y, w, 3); x.fillStyle = "#3B4256"; font(24, 500); text(W.care[0], w / 2, y + 38, w - 90, "center"); text(W.care[1], w / 2, y + 72, w - 90, "center"); x.fillStyle = "#1F5FAE"; font(29, 700); text("news-views.in" + D.u.replace(/\/$/, ""), w / 2, y + 118, w - 90, "center");
    return c;
  }
  function blob(kind, done) {
    var c = draw(kind === "pdf"), name = D.k + "-date-sheet-" + D.y;
    c.toBlob(function (b) {
      if (kind !== "pdf") return done(b, name + ".jpg");
      var go = function () { b.arrayBuffer().then(function (a) { done(new Blob([ImgKit.pdf([{ jpg: new Uint8Array(a), w: c.width, h: c.height }], { margin: 0 })], { type: "application/pdf" }), name + ".pdf"); }); }, s;
      if (window.ImgKit) return go(); s = document.createElement("script"); s.src = "/imgkit.js"; s.onload = go; document.head.appendChild(s);
    }, "image/jpeg", .92);
  }
  function give(b, name) { var a = document.createElement("a"), u = URL.createObjectURL(b); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 6e4); $("dm").textContent = ""; }
  function save(kind) { return function () { $("dm").textContent = W.busy; blob(kind, give); }; }
  function calendar() {
    var z = function (d, t) { return new Date(Date.parse(d + "T" + t + ":00Z") - 198e5).toISOString().replace(/[-:]|\.\d+/g, ""); }, q = function (s) { return String(s).replace(/[\\;,]/g, "\\$&"); }, two = sit && sit.value === "1",
      o = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//News-Views.in//Date sheet//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    X.rows(S).forEach(function (p) { var t = D.t[p[1]], b = two && t[3] ? 3 : 1;
      o.push("BEGIN:VEVENT", "UID:" + D.k + "-" + p[2].replace(/[^a-z0-9]+/g, "-") + "-" + p[0] + "@news-views.in", "DTSTAMP:" + z(T, "05:30"), "DTSTART:" + z(p[0], t[b]), "DTEND:" + z(p[0], t[b + 1]), "SUMMARY:" + q(D.n + ": " + p[3]), "DESCRIPTION:" + q((p[4] ? p[4] + " · " : "") + X.time(p) + ". " + W.care[1]), "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + q(D.n + ": " + p[3]), "TRIGGER:-PT15H", "END:VALARM", "END:VEVENT"); });
    give(new Blob([o.concat("END:VCALENDAR", "").map(function (l) { return l.replace(/(.{24})(?=.)/g, "$1\r\n "); }).join("\r\n")], { type: "text/calendar" }), D.k + "-date-sheet.ics");
  }
  function share() {
    var s = D.h + "\n" + X.rows(S).map(function (p) { return X.dn(p[0]) + " (" + X.wd(p[0]) + "): " + p[3]; }).join("\n") + "\n" + W.yours + " " + link();
    blob("jpg", function (b, name) { var F = window.File && new File([b], name, { type: "image/jpeg" }); if (F && navigator.canShare && navigator.canShare({ files: [F] })) navigator.share({ files: [F], text: s }).catch(function () {}); else window.open("https://wa.me/?text=" + encodeURIComponent(s), "_blank", "noopener"); });
  }
  X = dsKit(D, W); S = clean((decodeURIComponent(location.hash).match(/s=([^&]*)/) || [])[1]); if (!S.length) S = clean(store(KEY)); if (!S.length) S = D.d.slice();
  if (sit) { sit.value = store("nv_ds_sit") || ""; if (sit.selectedIndex < 0) sit.value = ""; sit.onchange = function () { store("nv_ds_sit", sit.value); paint(); }; }
  $("dn").value = store("nv_ds_name") || ""; $("dn").onchange = function () { store("nv_ds_name", this.value.trim()); };
  box.addEventListener("change", function (ev) { var k = ev.target.value, i = S.indexOf(k); if (i >= 0) S.splice(i, 1); else S.push(k); paint(1); });
  sel.onchange = function () { if (sel.value && S.indexOf(sel.value) < 0) S.push(sel.value); sel.value = ""; paint(1); };
  all("[data-set]").forEach(function (b) { b.onclick = function () { S = b.getAttribute("data-set").split(","); paint(1); }; });
  window.addEventListener("hashchange", function () { var K = clean((decodeURIComponent(location.hash).match(/s=([^&]*)/) || [])[1]); if (K.length) { S = K; paint(); } });
  $("dj").onclick = save("jpg"); $("dp").onclick = save("pdf"); $("di").onclick = calendar; $("ds").onclick = share;
  clock(); setInterval(clock, 3e4); document.addEventListener("visibilitychange", function () { if (!document.hidden) clock(); });
}

const words = (lang) => { const hi = lang === "hi"; return { months: H.MONTHS[lang], days: H.DAYS[lang], ...(hi ? {
  head: ["तारीख", "पेपर", "पहले गैप"], over: "हो चुका", today: "आज", tomorrow: "कल", inN: "{0} दिन बाद", same: "उसी दिन", none: "गैप नहीं", one: "1 दिन", many: "{0} दिन",
  sum: "{0} पेपर, {1} दिन में।", sole: "1 पेपर, {0} को।", long: "सबसे लंबा गैप {0} दिन का है, {1} से पहले।", long1: "सबसे लंबा गैप 1 दिन का है, {1} से पहले।", tight: "इनसे पहले कोई खाली दिन नहीं: {0}।", empty: "ऊपर अपने विषय चुनें।",
  next: "अगला पेपर", done: "सभी पेपर हो चुके", more: "और {0} विषय", papers: "आज के पेपर", mine: "मेरी डेट शीट", busy: "बन रही है…", yours: "अपनी डेट शीट बनाएं:",
  care: ["गैप = दो पेपर के बीच के पूरे खाली दिन। तारीखें बोर्ड के कार्यक्रम से।", "परीक्षा से पहले अपना प्रवेश पत्र ज़रूर देखें।"] } : {
  head: ["Date", "Paper", "Gap before"], over: "over", today: "today", tomorrow: "tomorrow", inN: "in {0} days", same: "same day", none: "no gap", one: "1 day", many: "{0} days",
  sum: "{0} papers in {1} days.", sole: "1 paper, on {0}.", long: "The longest gap is {0} days, before {1}.", long1: "The longest gap is 1 day, before {1}.", tight: "No free day before {0}.", empty: "Tick your subjects above.",
  next: "Next paper", done: "all papers are over", more: "and {0} more", papers: "Papers today", mine: "My date sheet", busy: "Working…", yours: "Make yours:",
  care: ["Gap = full free days between two papers. Dates from the board's programme.", "Check your admit card before the exam."] }) }; };

/* ---- the build ---------------------------------------------------------- */
/** Everything the pages need of one date sheet, in one language. */
function shape(D, k, lang) {
  const v = D.sheets[k], b = D.boards[v.b], hi = lang === "hi", N = (n) => (hi ? D.hi[n] || n : n), P = papers(v.rows), Z = uniq(P.map((p) => p.z)), T = Z.map((z) => { const S = v.t[z].split("/"); return S.length > 1 ? [S.map((q) => clock(q.split("-")[0], hi)).join(hi ? " या " : " or "), ...S[0].split("-"), ...S[1].split("-"), spanT(S[0], hi), spanT(S[1], hi)] : [spanT(S[0], hi), ...S[0].split("-")]; });
  const g = Object.fromEntries(Object.entries(v.groups || {}).map(([q, n]) => [keyOf(q), n[hi ? 1 : 0] || n[0]])), keys = (s) => (s || "").split(" ").filter(Boolean).map(keyOf), sets = (v.sets || []).map(([e, h, s]) => [hi ? h : e, keys(s)]);
  const name = v.n[hi ? 1 : 0] || v.n[0], w = b.w[hi ? 1 : 0] || b.w[0], C12 = v.c > 10;
  return { k, v, b, lang, N, P, name, w, sets, c: v.c, first: P[0].d, last: P[P.length - 1].d, u: `${hi ? "/hi" : ""}/date-sheet/${k}/`, days: uniq(P.map((p) => p.d)), subjects: uniq(P.map((p) => p.k)),
    site: (C12 && b.site12) || b.site, doc: ((C12 && b.doc12) || b.doc)[hi ? 1 : 0] || b.doc[0], pdf: C12 && b.u12 !== undefined ? b.u12 : b.u, on: (C12 && b.on12) || b.on, copy: /careerindia|indiatv/.test(C12 && b.u12 !== undefined ? b.u12 : b.u), list: C12 && b.list12,
    D: { k, n: name, h: `${name} ${w} ${D.year}`, u: `${hi ? "/hi" : ""}/date-sheet/${k}/`, y: D.year, p: P.map((p) => [p.d, Z.indexOf(p.z), p.k, N(p.n), hi ? p.c.replace(/^Voc\./, "Voc.") : p.c]), t: T, g, m: keys(v.main), d: sets.length ? sets[0][1] : keys(v.pick) } };
}
/** Days off that fall on or between the papers: [[date, name, link slug]…]. For an all-India board the days on which at least half of the states close. */
function daysOff(x, Y, lang) {
  const o = H.load().find((y) => y.year === Y); if (!o) return []; const F = require("./festivals.js"), n = {}, L = o.lists.filter((l) => l.slug !== "central" && (x.b.st === "all" || l.slug === x.b.st));
  for (const l of L) for (const h of l.public) if (h.d >= x.first && h.d <= x.last && H.dow(h.d) && !/^banks$| only$|^half-day|^the order prints/i.test(h.note)) { const { d, n: name } = h; const s = F.slugOf(name); (n[d] = n[d] || { c: 0, by: {} }).c++; const q = n[d].by[s || name] = n[d].by[s || name] || { n: 0, s, name }; q.n++; }
  return Object.entries(n).filter(([, v]) => v.c >= L.length / 2).sort(([a], [b]) => a.localeCompare(b)).map(([d, v]) => { const q = Object.values(v.by).sort((a, b) => b.n - a.n)[0], f = q.s && F.BY[q.s]; return [d, f ? (lang === "hi" ? f.n[1] : f.n[0]) : H.nm(q.name, lang).split(" / ")[0], q.s]; });
}

function build(ctx, now = {}) {
  const T = ctx.IST_DATE, D = W0.apply(load(), now.watch || W0.load(), T), Y = D.year, { SITE, esc, adSlot, ogImage = () => undefined } = ctx, X = require("./parts.js")(ctx), HP = require("./holiday-pages.js"), pages = [];
  const langs = (k) => (D.boards[D.sheets[k].b].n[1] ? ["en", "hi"] : ["en"]), slugs = Object.keys(D.sheets), all = { en: slugs.map((k) => shape(D, k, "en")), hi: slugs.filter((k) => langs(k)[1]).map((k) => shape(D, k, "hi")) };
  const lastDay = all.en.map((x) => x.last).sort().pop(), live = T <= lastDay, festUrl = (s, lang) => `${lang === "hi" ? "/hi" : ""}/holidays/${Y}/${s}/`, hasFest = new Set((now.festivals || []).filter((r) => r.includes(`holidays/${Y}/`)).map((r) => `/${r}`));
  for (const lang of ["en", "hi"]) {
    const K = HP.kit(lang), { t } = K, hi = lang === "hi", W = words(lang), hubUrl = `${hi ? "/hi" : ""}/date-sheet/`, home = [t("Home", "होम"), hi ? "/hi/" : "/"], hubT = t(`Board date sheets ${Y}`, `बोर्ड डेट शीट ${Y}`), full = (d) => t(`${K.dl(d)} ${d.slice(0, 4)}`, `${K.dn(d)} ${d.slice(0, 4)} (${H.DAYS.hi[H.dow(d)]})`), ad = adSlot(hi ? "hi-guide-inline" : "guide-inline");
    const others = (x) => { const L = all[lang].filter((y) => y !== x), G = (c, h) => { const S = L.filter((y) => (y.c === 10) === c); return S.length ? X.chips(h, S.map((y) => [y.u, y.name.replace(/ \((?:Class|Class 12).*\)$/, "")])) : ""; }; return `<section class="related">${G(true, t("Class 10", "कक्षा 10"))}${G(false, t("Class 12", "कक्षा 12"))}${X.chips(t("More", "और देखें"), [...(x ? [[hubUrl, hubT]] : []), [`${hi ? "/hi" : ""}/holidays/${Y}/`, t(`Holidays ${Y}`, `छुट्टियां ${Y}`)], [`${hi ? "/hi" : ""}/qualification/${x && x.c > 10 ? "12th" : "10th"}-pass/`, x && x.c > 10 ? t("Government jobs after Class 12", "12वीं के बाद सरकारी नौकरी") : t("Government jobs after Class 10", "10वीं के बाद सरकारी नौकरी")], ...(x && x.c === 10 ? [] : [[`${hi ? "/hi" : ""}/exam-calendar/nta/`, t(`JEE Main, NEET, CUET dates ${Y}`, `JEE Main, NEET, CUET की तारीखें ${Y}`)]]), [`${hi ? "/hi" : ""}/exam-calendar/`, t("All entrance and job exams", "सभी प्रवेश और भर्ती परीक्षाएं")]])}</section>`; };
    for (const x of all[lang]) {
      const kit = dsKit(x.D, W), info = x.v.info || [], say = (r) => r[hi ? 1 : 0] || r[0], of = (key) => x.D.p.filter((p) => p[2] === key), gone = T > x.last, nm = (n) => lean(n),
        apart = (p) => x.D.p.filter((r) => r[2] !== p[2] && r[0] !== p[0] && nm(r[3]) === nm(p[3]));       // the same subject on another day for another stream or course: Bihar's English for I.Sc and for I.A.
      // the big subjects in the order of their dates, one entry per name
      const big = uniq(x.D.m).map((q) => of(q)[0]).filter(Boolean).filter((p, i, L) => L.findIndex((r) => nm(x.D.g[r[2]] || r[3]) === nm(x.D.g[p[2]] || p[3])) === i).slice(0, 7).sort((a, b) => a[0].localeCompare(b[0])), nameP = (p) => nm(x.D.g[p[2]] && of(p[2]).length > 1 ? x.D.g[p[2]].replace(/ \(.*/, "").replace(/ I+A and I+B$/, "") : apart(p).length ? "" : p[3]) || p[3], when = (p) => of(p[2]).length > 1 ? K.and(of(p[2]).map((q) => K.dn(q[0]))) : K.dn(p[0]);
      const run = t(`${x.name} exams ${Y}: ${K.dn(x.first)} to ${K.dn(x.last)}.`, `${x.name} परीक्षा ${Y}: ${K.dn(x.first)} से ${K.dn(x.last)} तक।`), times = uniq(x.D.t.map((r) => r[0])), extra = Object.keys(Object.fromEntries(x.D.p.map((p) => [p[2], 1]))).filter((q) => !x.D.m.includes(q)).map((q) => [q, kit.name(q)]).sort((a, b) => a[1].localeCompare(b[1], lang));
      const titles = [t(`${x.name} ${x.w} ${Y}: Subject-wise Dates, Gaps, PDF`, `${x.name} ${x.w} ${Y}: सभी विषयों की तारीख, गैप, PDF`), t(`${x.name} ${x.w} ${Y}: Dates, Gaps, PDF`, `${x.name} ${x.w} ${Y}: तारीख, गैप, PDF`), t(`${x.name} ${x.w} ${Y} PDF`, `${x.name} ${x.w} ${Y}: PDF`), `${x.name} ${x.w} ${Y}`], title = titles.find((s) => s.length <= 66) || titles[3];
      const off = daysOff(x, Y, lang).map(([d, n, s]) => { const on = x.D.p.filter((p) => p[0] === d); return `<tr><td><b>${K.dn(d)}</b><small>${H.DAYS[lang][H.dow(d)]}</small></td><td>${s && hasFest.has(festUrl(s, lang)) ? `<a href="${festUrl(s, lang)}">${esc(n)}</a>` : esc(n)}</td><td>${on.length ? `${t("Paper:", "पेपर:")} ${esc(on.slice(0, 3).map((p) => p[3]).join(", "))}${on.length > 3 ? ` ${kit.f(W.more, [on.length - 3])}` : ""}` : t("no paper", "कोई पेपर नहीं")}</td></tr>`; });
      const two = x.D.t.some((r) => r[3]), cn = (q) => { const n = kit.short(kit.name(q)); return [...x.D.m, ...x.D.d].filter((r) => r !== q && kit.short(kit.name(r)) === n).length ? kit.name(q) : n; }, chip = (q) => `<label class="ds-c"><input type="checkbox" value="${q}"${x.D.d.includes(q) ? " checked" : ""}><span>${esc(cn(q))}</span></label>`;
      const ask = big.slice(0, 5).map((p) => { const L = of(p[2]).length > 1 ? of(p[2]) : [...of(p[2]), ...apart(p)].slice(0, 5), i = kit.rows(x.D.d), at = i.findIndex((q) => q === p), before = at > 0 ? kit.free(i[at - 1], p) : -1; return { q: t(`When is the ${x.name} ${apart(p).length ? nm(p[3]) : nameP(p)} exam in ${Y}?`, `${x.name} का ${apart(p).length ? nm(p[3]) : nameP(p)} का पेपर कब है?`),
        a: L.length > 1 ? t(`${L.map((q) => `${q[3]}: ${full(q[0])}, ${kit.time(q)}`).join(". ")}.`, `${L.map((q) => `${q[3]}: ${full(q[0])}, ${kit.time(q)}`).join("। ")}।`)
          : t(`${full(p[0]).replace(/^/, "On ")}, ${kit.time(p)}.${before > 0 ? ` There ${before === 1 ? "is 1 free day" : `are ${before} free days`} before it, after ${nm(i[at - 1][3])} on ${K.dn(i[at - 1][0])}.` : ""}`, `${full(p[0])} को, ${kit.time(p)}।${before > 0 ? ` इससे पहले ${before} दिन का गैप है (${nm(i[at - 1][3])} ${K.dn(i[at - 1][0])} को है)।` : ""}`) }; });
      const mv = info.find((r) => r[0] === "moved"), firstN = x.D.p.filter((p) => p[0] === x.first).map((p) => p[3]), lastN = x.D.p.filter((p) => p[0] === x.last).map((p) => p[3]), listed = (() => { const G = []; for (const p of big.slice(0, 7)) { const n = nameP(p), w = when(p), g = G.find((r) => r[0] === w); if (!g) G.push([w, [n]]); else if (!g[1].some((r) => r.split(" ")[0] === n.split(" ")[0])) g[1].push(n); } return G.slice(0, 6); })(), few = (L) => L.length > 2 ? `${L.slice(0, 2).join(", ")} ${kit.f(W.more, [L.length - 2])}` : K.and(L), pr = info.find((r) => r[0] === "prac");
      const faq = [
        { q: t(`When do the ${x.name} exams ${Y} start and end?`, `${x.name} की परीक्षा ${Y} कब से कब तक है?`), a: t(`They ${gone ? "started" : "start"} on ${full(x.first)} (${few(firstN)}) and ${gone ? "ended" : "end"} on ${full(x.last)} (${few(lastN)}).`, `परीक्षा ${full(x.first)} से शुरू (${few(firstN)}) और ${full(x.last)} को ख़त्म (${few(lastN)})।`) },
        mv ? { q: t(`Has the ${x.name} ${x.w.toLowerCase()} ${Y} changed?`, `क्या ${x.name} का ${x.w} ${Y} बदला है?`), a: `${t("Yes.", "हां।")} ${mv[hi ? 2 : 1] || mv[1]}` } : null,
        ...ask,
        x.sets.length ? null : { q: t(`How many gap days are there between the ${x.name} papers?`, `${x.name} के पेपर के बीच कितने दिन का गैप है?`), a: `${kit.rows(x.D.d).map((p, i, L) => i ? t(`${nm(p[3])}: ${kit.rest(kit.free(L[i - 1], p))}`, `${nm(p[3])} से पहले ${kit.rest(kit.free(L[i - 1], p))}`) : "").filter(Boolean).join("; ")}. ${t("Counted from the paper before it; other subjects change the gaps, so tick your own above.", "पिछले पेपर से गिना गया है; आपके विषय अलग हों तो ऊपर अपने विषय चुनकर देखें।")}` },
        { q: t(`At what time do the ${x.name} papers start?`, `${x.name} के पेपर कितने बजे से हैं?`), a: uniq([...x.b.rules.slice(0, 1).map(say), ...(x.b.rules.length ? [] : [t(`Sittings: ${times.join("; ")}.`, `समय: ${times.join("; ")}।`)])]).join(" ") },
        pr ? { q: t(`When are the ${x.name} practical exams?`, `${x.name} की प्रैक्टिकल परीक्षा कब है?`), a: pr[hi ? 2 : 1] || pr[1] } : null,
        { q: t(`Can the ${x.name} exam dates change?`, `क्या ${x.name} की तारीखें बदल सकती हैं?`), a: t(`Yes, a board can move a paper. This page follows the ${x.doc}. The website of the board and your admit card decide.`, `हां, बोर्ड किसी पेपर की तारीख बदल सकता है। यह पेज ${x.doc} पर आधारित है। बोर्ड की वेबसाइट और आपका प्रवेश पत्र ही अंतिम है।`) }].filter(Boolean);
      const rest = [
        x.sets.length ? X.sect(t(`${x.name} ${x.w} ${Y} by stream`, `स्ट्रीम के हिसाब से ${x.name} ${x.w} ${Y}`), x.sets.map(([n, q]) => `<h3>${esc(n)}</h3><p>${esc(kit.say(q))}</p><div data-s="${q.join(",")}">${kit.table(q, T)}</div>`).join(""), "streams") : "",
        X.sect(t(`${x.name} exam dates ${Y}: all subjects`, `${x.name} परीक्षा ${Y}: सभी विषयों की तारीख`), `<p>${t(`${x.subjects.length} subjects on ${x.days.length} days${times.length < 2 ? `, all from ${times[0].replace(" – ", " to ")}` : ""}.`, `${x.days.length} दिनों में ${x.subjects.length} विषय${times.length < 2 ? `, सभी ${times[0]}` : ""}।`)}</p>` + X.table([t("Date", "तारीख"), t("Subjects", "विषय")], x.v.rows.map((r) => { const [d, z] = r.split(" "), S = x.D.p.filter((p, i) => x.P[i].d === d && x.P[i].z === z), next = (kit.next(T) || [])[0]; return `<tr data-d="${d}"${d < T ? ' class="old"' : d === next ? ' class="next"' : ""}><td><b>${K.dn(d)}</b><small>${H.DAYS[lang][H.dow(d)]}</small></td><td>${times.length > 1 ? `<small class="tm">${esc(kit.time(S[0]))}</small>` : ""}${S.map((p) => `${esc(p[3])}${p[4] ? `&nbsp;<i>${esc(p[4])}</i>` : ""}`).join("; ")}</td></tr>`; }), " dsa"), "all"),
        `<p class="cta-row">${x.pdf ? `<a class="btn btn-ghost" href="${esc(x.pdf)}" target="_blank" rel="noopener nofollow">${x.list ? t("Routine on the board's website", "बोर्ड का रूटीन") : x.copy ? t("Copy of the board's paper", "बोर्ड के कार्यक्रम की कॉपी") : t("Official PDF of the board", "बोर्ड की आधिकारिक PDF")}</a> ` : ""}<a class="btn btn-ghost" href="${esc(x.site)}" target="_blank" rel="noopener nofollow">${t("Website of the board", "बोर्ड की वेबसाइट")}</a></p>`,
        info.length > (mv ? 1 : 0) || x.b.rules.length ? X.sect(t("Practicals, admit card and rules", "प्रैक्टिकल, प्रवेश पत्र और नियम"), `<ul>${[...info.filter((r) => r !== mv).map((r) => r[hi ? 2 : 1] || r[1]), ...x.b.rules.map(say)].map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`, "rules") : "",
        x.v.second ? X.sect(esc(say(x.v.second.t)), `<p>${esc(say(x.v.second.p))}</p>` + X.table([t("Date", "तारीख"), t("Subjects", "विषय")], x.v.second.rows.map((r) => { const [h, ...L] = r.split(" | "), d = h.slice(0, 10); return `<tr data-d="${d}"><td><b>${K.dn(d)}</b><small>${H.DAYS[lang][H.dow(d)]}</small></td><td>${esc(L.map((n) => (hi ? D.hi[n] || n : n)).join("; "))}</td></tr>`; }), " dsa"), "second") : "",
        off.length ? X.sect(t("Holidays during the exams", "परीक्षा के बीच की छुट्टियां"), `<p>${x.b.st === "all" ? t("Days on which most states close their offices, and what the date sheet has on them.", "जिन दिनों ज़्यादातर राज्यों में सरकारी छुट्टी है, और उस दिन कौन सा पेपर है।") : t("Public holidays of the state between the first and the last paper.", "पहले और आखिरी पेपर के बीच राज्य की सरकारी छुट्टियां।")}</p>` + X.table([t("Date", "तारीख"), t("Holiday", "छुट्टी"), t("Exam", "परीक्षा")], off, " dsa"), "holidays") : ""];
      const news = x.v.news ? `<div class="closed-notice ec-wait"><strong>${t("Changed date sheet:", "बदली हुई डेट शीट:")}</strong> ${esc(t(`${x.v.news.by ? `the board has put up a newer document (${K.dn(x.v.news.on)})` : `newspapers report a change of the ${x.b.n[0]} dates (${K.dn(x.v.news.on)})`}. The tables below follow the paper of ${x.on ? K.dn(x.on) : "the first announcement"}. Check the website of the board first.`, `${x.v.news.by ? `बोर्ड ने नया दस्तावेज़ जारी किया है (${K.dn(x.v.news.on)})` : `अख़बारों के अनुसार ${x.b.n[1]} की तारीखें बदली हैं (${K.dn(x.v.news.on)})`}। नीचे की तालिकाएं ${x.on ? K.dn(x.on) : "पहले"} के कार्यक्रम से हैं। पहले बोर्ड की वेबसाइट देखें।`))} <a href="${esc(x.v.news.u || x.site)}" target="_blank" rel="noopener nofollow">${t("Open", "खोलें")}</a></div>` : "";
      const jump = [["streams", t("By stream", "स्ट्रीम के हिसाब से"), x.sets.length], ["all", t("All subjects", "सभी विषय"), 1], ["rules", t("Practicals, admit card", "प्रैक्टिकल, प्रवेश पत्र"), info.length > (mv ? 1 : 0)], ["second", t("Second exam", "दूसरी परीक्षा"), x.v.second], ["holidays", t("Holidays", "छुट्टियां"), off.length]].filter((r) => r[2]).map(([i, n]) => `<a class="chip" href="#${i}">${n}</a>`).join("");
      const js = `<script>(function(){${dsKit}(${dsUi})(${X.inline(x.D)},${X.inline(W)})})()</script>`, twin = langs(x.k)[1] ? (hi ? `date-sheet/${x.k}/` : `hi/date-sheet/${x.k}/`) : undefined;
      pages.push({ k: x.k, ...X.page({ lang, rel: `${hi ? "hi/" : ""}date-sheet/${x.k}/`, twin, published: BORN, modified: [BORN, (x.v.news || {}).on || "", x.v.typed || ""].sort().pop(), image: ogImage(`og/date-sheet/${x.k}.png`), basedOn: x.pdf || x.site, faq,
        trail: [home, [hubT, hubUrl], [x.name, x.u]], h1: `${x.name} ${x.w} ${Y}`, title,
        desc: (() => { const end = t("Make your own date sheet with gaps.", "अपनी डेट शीट बनाएं, गैप के साथ।"), L = []; for (const p of big.filter((p, i, A) => A.findIndex((r) => r[0] === p[0]) === i)) { const q = [...L, `${nameP(p)} ${when(p)}`]; if (`${run} ${q.join(", ")}. ${end}`.length > 158) break; L.push(q.pop()); } return L.length > 1 ? `${run} ${L.join(", ")}${t(".", "।")} ${end}` : fit([run, end, t("All subjects, times and holidays.", "सभी विषय और समय।")]); })(),
        lede: t(`The ${x.name} exams ${gone ? "were held" : "run"} from ${full(x.first)} to ${full(x.last)}. ${K.and(listed.map(([w, n]) => `${K.and(n)} on ${w}`))}.`, `${x.name} की परीक्षा ${full(x.first)} से ${full(x.last)} तक है। ${listed.map(([w, n]) => `${K.and(n)} ${w}`).join(", ")}।`),
        body: [news, mv ? `<div class="closed-notice ec-wait"><strong>${t("Dates changed:", "तारीखें बदली हैं:")}</strong> ${esc(mv[hi ? 2 : 1] || mv[1])}</div>` : "",
          `<dl class="hol-facts"><div><dt>${t("First paper", "पहला पेपर")}</dt><dd>${K.dn(x.first)}<small>${H.DAYS[lang][H.dow(x.first)]}</small></dd></div><div><dt>${t("Last paper", "आखिरी पेपर")}</dt><dd>${K.dn(x.last)}<small>${H.DAYS[lang][H.dow(x.last)]}</small></dd></div><div id="dw">${kit.tile(T)}</div></dl>`, `<nav class="chips hol-chips ds-jump" aria-label="${t("On this page", "इस पेज पर")}"><span class="chips-label">${t("On this page", "इस पेज पर")}</span>${jump}</nav>`,
          `<div class="tool ds" id="make"><h2 class="tool-h">${t("Make your own date sheet", "अपनी डेट शीट बनाएं")}</h2>${x.sets.length ? `<div class="ds-sets">${x.sets.map(([n, q], i) => `<button type="button" class="chip" data-set="${q.join(",")}" aria-pressed="${!i}">${esc(n)}</button>`).join("")}</div>` : ""}<fieldset class="ds-pick"><legend>${t("Your subjects", "आपके विषय")}</legend><div id="dc">${x.D.m.map(chip).join("")}${x.D.d.filter((q) => !x.D.m.includes(q)).map(chip).join("")}</div></fieldset><div class="tool-grid"><label${extra.length ? "" : " hidden"}>${t("Add another subject", "दूसरा विषय जोड़ें")}<select id="da"><option value="">${t("Choose", "चुनें")}</option>${extra.map(([q, n]) => `<option value="${q}">${esc(n)}</option>`).join("")}</select></label>${two ? `<label>${t("Your sitting", "आपकी पाली")}<select id="dz"><option value="">${t("Not known yet", "अभी पता नहीं")}</option><option value="0">${t("First, 9:30 AM", "पहली, सुबह 9:30")}</option><option value="1">${t("Second, 2:00 PM", "दूसरी, दोपहर 2:00")}</option></select></label>` : ""}<label>${t("Your name (for the picture)", "आपका नाम (फोटो पर)")}<input id="dn" type="text" maxlength="40" autocomplete="name"></label></div><p id="dq" class="ds-say" aria-live="polite">${esc(kit.say(x.D.d))}</p><div id="dt">${kit.table(x.D.d, T)}</div><p class="cta-row" id="dd"><button type="button" class="btn btn-primary" id="dj">${t("Save picture", "फोटो सेव करें")}</button> <button type="button" class="btn btn-ghost" id="dp">PDF</button> <button type="button" class="btn btn-ghost" id="di">${t("Add to calendar", "कैलेंडर में जोड़ें")}</button> <button type="button" class="btn btn-ghost" id="ds">${t("Share", "शेयर करें")}</button></p><p id="dm" class="tool-note" aria-live="polite"></p><p class="tool-note">${t("Gap = full free days between two papers. The calendar reminds you 15 hours before each paper. Your choice stays on this phone.", "गैप = दो पेपर के बीच के पूरे खाली दिन। कैलेंडर हर पेपर से 15 घंटे पहले याद दिलाता है। आपकी पसंद इसी फ़ोन में रहती है।")}</p></div>`,
          rest[0] || rest[1], ad, ...(rest[0] ? rest.slice(1) : rest.slice(2))],
        nav: `${others(x)}${js}`,
        source: `${t("Source:", "स्रोत:")} ${esc(x.doc)}, ${esc(x.b.full[hi ? 1 : 0] || x.b.full[0])}. ${t(`Read on ${K.dn(D.read)} ${D.read.slice(0, 4)}. ${SITE.brand} is not a government website and not part of any board.`, `${K.dn(D.read)} ${D.read.slice(0, 4)} को पढ़ा गया। ${SITE.brand} सरकारी वेबसाइट नहीं है और किसी बोर्ड का हिस्सा नहीं है।`)}` }) });
    }

    /* the hub */
    const line = (x) => { const M = x.D.m.slice(0, 12), G = {}; for (const p of x.D.p) if (M.includes(p[2])) (G[p[0]] = G[p[0]] || []).push(lean(p[3])); G[x.first] = G[x.first] || x.D.p.filter((p) => p[0] === x.first).slice(0, 2).map((p) => lean(p[3])); G[x.last] = G[x.last] || x.D.p.filter((p) => p[0] === x.last).slice(0, 2).map((p) => lean(p[3])); return [x.name, x.u, x.first, x.last, Object.keys(G).sort().map((d) => [d, uniq(G[d]).slice(0, 3).join(", ")])]; };
    const L10 = all[lang].filter((x) => x.c === 10).sort((a, b) => a.first.localeCompare(b.first)).map(line), L12 = all[lang].filter((x) => x.c > 10).sort((a, b) => a.first.localeCompare(b.first)).map(line), h10 = dsHub(L10, W, T), h12 = dsHub(L12, W, T), order = [...L10, ...L12].sort((a, b) => a[2].localeCompare(b[2])), tday = dsHub([...L10, ...L12], W, T).today, heads = [t("Board and exam dates", "बोर्ड और परीक्षा की तारीख"), t("Next main paper", "अगला मुख्य पेपर")], cb = all[lang].filter((x) => x.v.b === "cbse");
    const O = D.others.filter((o) => !hi || o.n[1]), rng = (s) => { const [a, z] = s.split(".."); return z ? dsKit({ p: [], t: [], g: {} }, W).sp(a, z) : t(`from ${K.dn(a)}`, `${K.dn(a)} से`); }, wait = O.filter((o) => o.wait && !o.out);
    const faq = [
      { q: t(`Which board exam starts first in ${Y}?`, `${Y} में सबसे पहले किस बोर्ड की परीक्षा है?`), a: t(`${order.slice(0, 3).map((x) => `${x[0]} on ${K.dn(x[2])}`).join(", then ")}.`, `${order.slice(0, 3).map((x) => `${x[0]}: ${K.dn(x[2])}`).join(", फिर ")}।`) },
      ...cb.map((x) => ({ q: t(`When are the ${x.name} exams ${Y}?`, `${x.name} की परीक्षा ${Y} कब है?`), a: t(`From ${full(x.first)} to ${full(x.last)}.`, `${full(x.first)} से ${full(x.last)} तक।`) })),
      ...["up-board-class-10", "bihar-board-class-12"].map((k) => all[lang].find((x) => x.k === k)).filter(Boolean).map((x) => ({ q: t(`When are the ${x.name} exams ${Y}?`, `${x.name} की परीक्षा ${Y} कब है?`), a: t(`From ${full(x.first)} to ${full(x.last)}.`, `${full(x.first)} से ${full(x.last)} तक।`) })),
      { q: t("How do I make my own date sheet?", "अपनी डेट शीट कैसे बनाएं?"), a: t("Open your board and class, tick your subjects, and save the picture or the PDF. It shows only your papers, with the gap before each one.", "अपना बोर्ड और कक्षा खोलें, अपने विषय चुनें और फोटो या PDF सेव करें। उसमें सिर्फ आपके पेपर होंगे, हर पेपर से पहले के गैप के साथ।") },
      wait.length ? { q: t(`Which boards have no date sheet for ${Y} yet?`, `किन बोर्डों की डेट शीट ${Y} अभी नहीं आई?`), a: t(`${K.and(wait.map((o) => o.n[0]))}, as of ${K.dn(T)}. This page is checked every day.`, `${K.and(wait.map((o) => o.n[1]))}, ${K.dn(T)} तक। यह पेज हर दिन जांचा जाता है।`) } : null].filter(Boolean);
    const js = `<script>(function(){${dsKit}${dsHub}var W=${X.inline(W)},A=${X.inline(L10)},B=${X.inline(L12)},T="${T}";function go(){var t=new Date(Date.now()+198e5).toISOString().slice(0,10),h;if(t===T)return;T=t;document.querySelector("#h10 tbody").innerHTML=dsHub(A,W,T).rows;document.querySelector("#h12 tbody").innerHTML=dsHub(B,W,T).rows;h=dsHub(A.concat(B),W,T).today;var b=document.getElementById("ht");b.innerHTML=h;b.hidden=!h}go();setInterval(go,3e4)})()</script>`;
    const minis = (L) => L.map((x) => `${x[0]} (${K.dn(x[2])})`);
    pages.push(X.page({ lang, rel: `${hi ? "hi/" : ""}date-sheet/`, twin: hi ? "date-sheet/" : "hi/date-sheet/", published: BORN, modified: [BORN, ...D.others.map((o) => (o.out || {}).on || "")].sort().pop(), image: ogImage("og/date-sheet/all.png"), faq,
      trail: [home, [hubT, hubUrl]], h1: t(`Board Exam Date Sheets ${Y}`, `बोर्ड परीक्षा डेट शीट ${Y}`), title: t(`Board Exam Date Sheet ${Y}: Class 10 and 12, All Boards`, `बोर्ड परीक्षा डेट शीट ${Y}: कक्षा 10 और 12`),
      desc: fit([t(`Class 10 and 12 exam dates ${Y} of ${new Set(all[lang].map((x) => x.v.b)).size} boards.`, `कक्षा 10 और 12 की परीक्षा ${Y} की तारीखें।`), t("CBSE, ICSE, UP, Bihar, MP, Maharashtra and more: next paper, days left, and your own date sheet with gaps.", "CBSE, यूपी, बिहार, एमपी और छत्तीसगढ़ बोर्ड: अगला पेपर, बचे हुए दिन और अपनी डेट शीट।")]),
      lede: t(`${all[lang].length} date sheets from the boards' own papers. First to start: ${K.and(minis(order.slice(0, 3)))}. Open yours, tick your subjects and save your own timetable with the gap before each paper.`, `बोर्डों के आधिकारिक कार्यक्रम से ${all[lang].length} डेट शीट। सबसे पहले: ${K.and(minis(order.slice(0, 3)))}। अपना बोर्ड खोलें, विषय चुनें और हर पेपर से पहले के गैप के साथ अपनी डेट शीट सेव करें।`),
      body: [`<div class="closed-notice ec-wait" id="ht"${tday ? "" : " hidden"}>${tday}</div>`,
        `<div id="h12">${X.sect(t("Class 12 and Inter", "कक्षा 12 और इंटर"), X.table(heads, [h12.rows], " dsb"), "class-12")}</div>`, ad, `<div id="h10">${X.sect(t("Class 10", "कक्षा 10"), X.table(heads, [h10.rows], " dsb"), "class-10")}</div>`,
        O.length ? X.sect(t("Other boards", "दूसरे बोर्ड"), X.table([t("Board", "बोर्ड"), t("Dates", "तारीख")], O.map((o) => `<tr><td><a href="${esc(o.u || o.site)}" target="_blank" rel="noopener nofollow"><b>${esc(o.n[hi ? 1 : 0])}</b></a></td><td>${[o.d10 && `${t("Class 10:", "कक्षा 10:")} ${rng(o.d10)}`, o.d12 && `${t("Class 12:", "कक्षा 12:")} ${rng(o.d12)}`].filter(Boolean).map((r) => `<b>${r}</b>`).join("")}${o.out ? t(`Date sheet out, reported on ${K.dn(o.out.on)}. Open the board's website.`, `डेट शीट आ गई है (${K.dn(o.out.on)} की खबर)। बोर्ड की वेबसाइट देखें।`) : o.wait ? t("Not published yet.", "अभी जारी नहीं हुई।") : `<small>${esc(o.s[hi ? 1 : 0])}</small>`}</td></tr>`), " dsb"), "others") : ""],
      nav: others(null) + js,
      source: t(`Sources: the boards' own date sheets, linked on each page, read on ${K.dn(D.read)} ${D.read.slice(0, 4)}. A board can change a date; its website and your admit card decide. ${SITE.brand} is not a government website and not part of any board.`, `स्रोत: बोर्डों के आधिकारिक कार्यक्रम, हर पेज पर लिंक दिया है, ${K.dn(D.read)} ${D.read.slice(0, 4)} को पढ़े गए। बोर्ड तारीख बदल सकता है; उसकी वेबसाइट और आपका प्रवेश पत्र ही अंतिम है। ${SITE.brand} सरकारी वेबसाइट नहीं है।`) }));
  }
  const link = (lang) => `<a href="${lang === "hi" ? "/hi" : ""}/date-sheet/">${lang === "hi" ? `बोर्ड डेट शीट ${Y}` : `Board date sheets ${Y}`}</a>`;
  D.notes = Object.entries(D.sheets).filter(([, v]) => v.news).map(([k, v]) => `${k}: change reported on ${v.news.on}`).concat(D.others.filter((o) => o.out).map((o) => `${o.id}: out`));
  return { pages, D, all, live, files: [],
    foot: (lang = "en") => (live ? link(lang) : ""),
    /** state pages: the board of the state. */
    stateLink: (st) => { const S = live ? all.en.filter((x) => x.b.st === st) : []; return S.length ? `<p class="hol-jobs">${S.map((x) => `<a href="${x.u}">${esc(x.D.h)}</a>`).join(" · ")}</p>` : ""; },
    home: (lang = "en") => { const t = X.T(lang), K = HP.kit(lang), S = (lang === "hi" ? all.hi : all.en).filter((x) => x.last >= T), top = ["cbse-class-10", "cbse-class-12", "up-board-class-10", "up-board-class-12", "bihar-board-class-10", "bihar-board-class-12", "maharashtra-hsc", "icse-class-10", "west-bengal-madhyamik", "mp-board-class-10"].map((k) => S.find((x) => x.k === k)).filter(Boolean).slice(0, 8).sort((a, b) => a.first.localeCompare(b.first)); return top.length < 3 ? "" : `<section class="home-tools">
    <div class="hu-head"><h2 class="section-h">${t(`Board exams ${Y}: make your date sheet`, `बोर्ड परीक्षा ${Y}: अपनी डेट शीट बनाएं`)}</h2><a class="backlink" href="${lang === "hi" ? "/hi" : ""}/date-sheet/">${t("All boards", "सभी बोर्ड")} &rarr;</a></div>
    <ul class="link-grid ec-next">${top.map((x) => `<li><a href="${x.u}"><b>${x.first > T ? t(`from ${K.dn(x.first)}`, `${K.dn(x.first)} से`) : t(`until ${K.dn(x.last)}`, `${K.dn(x.last)} तक`)}</b> ${esc(x.name)}</a></li>`).join("")}</ul>
  </section>`; } };
}

/** The pictures shown when a page is shared (og.js). */
function images() {
  const D = load(), Y = D.year, S = (d) => `${H.dayOf(d)} ${H.SHORT.en[H.monOf(d)]}`;
  return [{ file: "og/date-sheet/all.png", kicker: `Board exams ${Y}`, title: `Board Exam Date Sheets ${Y}`, facts: ["Class 10 and 12", `${Object.keys(D.boards).length} boards`, "Make your own"] },
    ...Object.keys(D.sheets).map((k) => { const x = shape(D, k, "en"); return { file: `og/date-sheet/${k}.png`, kicker: `Board exams ${Y}`, title: x.D.h, facts: [`${S(x.first)} – ${S(x.last)}`, "Gap before each paper", "Make your own"] }; })];
}
module.exports = { build, images, load, papers, shape, daysOff, dsKit, dsHub, dsUi, words, lean, keyOf, clock };
