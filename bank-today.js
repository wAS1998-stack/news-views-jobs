"use strict";
/* "Is the bank open today?" (/bank-holiday-today/, Hindi under /hi/). The days come from the year files in data/holidays/
   with RBI's later changes (holiday-pages.js prepare), and for a year without a file from RBI's own list alone.
   bankSay() writes everything that depends on the date. The build runs it for the day of the build; the page carries it as
   text and runs it again when the visitor's date in India is another one, so it is right just after midnight too. */
const H = require("./holidays.js");
const DAYS_AHEAD = 100, FAR = 330;                                          // every state's days, and the next all-India one

/** D: { a: [[name, link, { iso: name index }, { iso: [name index, "Nagpur"] }, "2026 2027"]…], n: [names] }; W: words; T: the
    date. Runs on its own in a browser. */
function bankSay(D, W, T) {
  var add = function (d, n) { return new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10); },
    dow = function (d) { return new Date(d + "T00:00:00Z").getUTCDay(); }, nth = function (d) { return Math.ceil(+d.slice(8) / 7); },
    e = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); },
    f = function (s, a) { return s.replace(/\{(\d)\}/g, function (m, i) { return a[+i]; }); },
    and = function (L) { return L.length < 2 ? L.join("") : L.slice(0, -1).join(", ") + " " + W.and + " " + L[L.length - 1]; },
    dn = function (d) { return +d.slice(8) + " " + W.months[+d.slice(5, 7) - 1]; }, dl = function (d) { return W.days[dow(d)] + ", " + dn(d); },
    off = function (d) { var w = dow(d); return w === 0 ? 1 : w === 6 && nth(d) % 2 === 0 ? nth(d) : 0; },                 // 1 Sunday, 2 or 4 that Saturday
    has = function (d) { return D.a.filter(function (a) { return a[4].indexOf(d.slice(0, 4)) >= 0; }); },
    shut = function (d) { return has(d).filter(function (a) { return a[2][d] !== undefined; }); },
    name = function (a) { return a[0]; }, many = function (L) { return L.length > 8 ? f(W.many, [L.length]) : and(L.map(name)); },
    why = function (L, d) { var n = {}, k; L.forEach(function (a) { n[D.n[a[2][d]].split(" / ")[0]] = 1; }); k = Object.keys(n); return k.length === 1 ? k[0] : ""; },
    line = function (d, i) {
      var o = off(d), A = has(d), C = shut(d), w = f(W.lead[i], [dl(d) + (i ? "" : " " + d.slice(0, 4))]), v = [w, W.shut[i], W.open[i]], r;
      if (o === 1) return f(W.sun, v); if (o) return f(W.sat, v.concat(W.nth[o]));
      if (!A.length) return f(W.noLine, v); if (!C.length) return f(W.none, v); r = why(C, d);
      if (C.length === A.length) return f(W.all, v.concat("", r ? f(W.why, [r]) : ""));
      if (C.length > A.length / 2) return f(W.most, v.concat(many(A.filter(function (a) { return C.indexOf(a) < 0; })), r ? f(W.why, [r]) : ""));
      return f(W.some, v.concat(many(C), r ? f(W.why2, [r]) : ""));
    },
    whole = function (d) { var A = has(d); return off(d) || (A.length > 0 && shut(d).length === A.length); }, most = function (d) { return shut(d).length > has(d).length / 2; },
    reopen = function (d) { var C; do d = add(d, 1); while (whole(d)); C = shut(d); return C.length ? f(W.back2, [dl(d), many(C)]) : f(W.back, [dl(d)]); },
    one = function (a, d) { var o = off(d), n = a[2][d]; return n !== undefined ? [1, D.n[n]] : o ? [1, W.nth[o], o] : a[4].indexOf(d.slice(0, 4)) < 0 ? [2, W.unknown] : a[3][d] ? [0, f(W.part, [a[3][d][1], D.n[a[3][d][0]]])] : [0, ""]; },
    next = function (a, d) { return Object.keys(a[2]).sort().filter(function (x) { return x >= d && !off(x); })[0]; },
    big = function (n, t, s) { return "<b class=\"" + ["ok", "no", ""][n] + "\">" + t + "</b>" + (s ? small(e(s)) : ""); }, cell = function (r) { return big(r[0], [W.o, W.c, "?"][r[0]], r[2] ? "" : r[1]); },
    ds = function (d) { return +d.slice(8) + " " + W.short[+d.slice(5, 7) - 1]; },
    small = function (s) { return "<small>" + s + "</small>"; },
    where = function (d) {                                                                        // who has the day off, and why
      var g = {}, C = shut(d), A = has(d), out;
      if (most(d)) { out = A.filter(function (a) { return C.indexOf(a) < 0; }); return small(e(why(C, d) || D.n[C[0][2][d]].split(" / ")[0])) + small(out.length ? f(W.except, [e(and(out.map(name)))]) : W.every); }
      C.forEach(function (a) { var n = D.n[a[2][d]]; (g[n] = g[n] || []).push(a[0]); });
      A.forEach(function (a) { var p = a[3][d]; if (p) (g[D.n[p[0]]] = g[D.n[p[0]]] || []).push(a[0] + " (" + f(W.only, [p[1]]) + ")"); });
      return Object.keys(g).map(function (n) { return small(e(g[n].join(", ")) + ": " + e(n)); }).join("");
    },
    day = function (d) {
      if (off(d)) return '<b class="no">' + W.closedAll + "</b>" + small(W.nth[off(d)]); if (!has(d).length) return small(W.nolist);
      return shut(d).length || has(d).some(function (a) { return a[3][d]; }) ? '<b class="' + (most(d) ? "no" : "ok") + '">' + (whole(d) ? W.c : most(d) ? W.mostly : W.mixed) + "</b>" + where(d) : '<b class="ok">' + W.o + "</b>" + small(W.normal);
    },
    U = add(T, 1), week = "", states = "", soon = "", n = 0, i, d, s, far, sat = T;
  for (i = 0; i < 7; i++) { d = add(T, i); week += '<tr class="' + (off(d) ? "off" : "") + '"><td>' + dn(d) + "<small>" + W.days[dow(d)] + "</small></td><td>" + day(d) + "</td></tr>"; }
  D.a.forEach(function (a) { var x = next(a, add(T, 2)); if (a[4].indexOf(T.slice(0, 4)) < 0 && !off(T)) return; states += "<tr><td>" + (a[1] ? '<a href="' + a[1] + '">' + e(a[0]) + "</a>" : e(a[0])) + "</td><td>" + cell(one(a, T)) + "</td><td>" + cell(one(a, U)) + "</td><td>" + (x ? ds(x) + small(e(D.n[a[2][x]])) : "–") + "</td></tr>"; });
  for (i = 0; i < 90 && n < 12; i++) { d = add(T, i); if (!off(d) && shut(d).length) { n++; soon += "<tr><td>" + dn(d) + "<small>" + W.days[dow(d)] + "</small></td><td>" + where(d) + "</td></tr>"; } }
  while (dow(sat) !== 6) sat = add(sat, 1);
  for (i = 1, far = s = ""; i <= 330 && !far; i++) { d = add(T, i); if (off(d) || !shut(d).length) continue; if (whole(d)) far = d; else if (!s) s = d; }
  far = (s ? f(W.nextSome, [dl(s), many(shut(s))]) + " " : "") + (far ? f(W.nextAll, [dl(far) + " " + far.slice(0, 4), why(shut(far), far) || D.n[shut(far)[0][2][far]].split(" / ")[0]]) : W.nextNone);
  s = shut(sat); i = off(sat);
  return { lede: line(T, 0) + " " + line(U, 1) + (whole(T) && whole(U) ? " " + reopen(U) : ""), today: line(T, 0) + (whole(T) ? " " + reopen(T) : ""), tomorrow: line(U, 1) + (whole(U) ? " " + reopen(U) : ""),
    sat: f(i ? W.satShut : !has(sat).length ? W.nolist : s.length === has(sat).length ? W.satAll : s.length ? W.satSome : W.satOpen, [dl(sat), W.nth[nth(sat)] || W.nth[3], many(s)]), next: far, week: week, states: states, soon: soon,
    state: function (k) {                                                                         // k: the place in D.a, or -1 for all of India
      var a = D.a[k], box = function (d, j, x) { return "<div><p>" + W.head[j] + "<small>" + dl(d) + '</small></p><p class="big ' + ["ok", "no", ""][x[0]] + '">' + [W.o, W.c, "?"][x[0]] + "</p>" + (x[1] ? "<p>" + e(x[1]) + "</p>" : "") + "</div>"; }, r, d = add(T, 1), x;
      if (!a) return [T, U].map(function (d, j) { var C = shut(d), o = off(d); return box(d, j, o ? [1, o === 1 ? "" : W.nth[o]] : !has(d).length ? [2, W.nolist] : !C.length ? [0, W.normal] : whole(d) ? [1, why(C, d)] : most(d) ? [1, W.mostly] : [0, f(W.butNot, [C.length > 4 ? f(W.count, [C.length]) : and(C.map(name))])]); }).join("") + '<p class="full">' + e(far) + "</p>";
      r = [T, U].map(function (d, j) { var x = one(a, d); return box(d, j, [x[0], x[2] === 1 ? "" : x[1]]); }).join(""); x = next(a, add(T, 2));
      while (one(a, d)[0] === 1) d = add(d, 1);
      return r + '<p class="full">' + (one(a, T)[0] === 1 ? f(W.again, [dl(d)]) + " " : "") + (x ? f(W.nextIn, [e(a[0]), dl(x), e(D.n[a[2][x]])]) : "") + "</p>";
    } };
}

/* {0} the day with its lead word, {1} "are closed", {2} "are open", {3} names, {4} the reason. */
const WORDS = {
  en: { and: "and", days: H.DAYS.en, months: H.MONTHS.en, short: H.SHORT.en, count: "{0} states and territories", butNot: "except in {0}", lead: ["Today, {0},", "Tomorrow, {0},"], shut: ["are closed", "are closed"], open: ["are open", "are open"], head: ["Today", "Tomorrow"], o: "Open", c: "Closed", mixed: "Open in most states", mostly: "Closed in most states", closedAll: "Closed all over India", nolist: "The bank list for that year is not out yet.",
    nth: { 1: "Sunday", 2: "second Saturday", 4: "fourth Saturday", 3: "third Saturday" }, first: "first", noLine: "{0} banks {2} unless your state has a holiday: the bank list for that year is not out yet.", many: "{0} states and territories listed below",
    sun: "{0} banks {1} all over India, as on every Sunday.", sat: "{0} banks {1} all over India: it is the {3} of the month.", all: "{0} banks {1} in every state on our list{4}.", most: "{0} banks {1} in most states{4}. They {2} in {3}.",
    some: "{0} banks {2}, except in {3}{4}.", none: "{0} banks {2}: no state on our list has a holiday.", why: " for {0}", why2: " ({0})", back: "They open again on {0}.", back2: "They open again on {0}, except in {1}.",
    unknown: "not in RBI's list yet", part: "{0} closed: {1}", only: "{0} only", except: "Open in {0}.", every: "In every state on our list.", normal: "Normal working day",
    nextSome: "On {0}, banks close in {1}.", nextAll: "The next one in every state on our list is {0} ({1}), besides Sundays and the second and fourth Saturdays.", nextNone: "All banks also close on Sundays and on the second and fourth Saturday of each month.",
    satShut: "No. {0}, is the {1} of the month, and all banks are closed.", satAll: "No. {0}, is a holiday in every state on our list.", satSome: "Yes, in most states: {0}, is not a second or fourth Saturday. It is a holiday in {2}.", satOpen: "Yes. {0}, is not a second or fourth Saturday, and no state on our list has a holiday.",
    again: "It opens again on {0}.", nextIn: "Next holiday in {0}: {1} ({2})." },
  hi: { and: "और", days: H.DAYS.hi, months: H.MONTHS.hi, short: H.SHORT.hi, count: "{0} राज्यों", butNot: "{0} को छोड़कर", lead: ["आज, {0} को", "कल, {0} को"], shut: ["बंद हैं", "बंद रहेंगे"], open: ["खुले हैं", "खुले रहेंगे"], head: ["आज", "कल"], o: "खुला", c: "बंद", mixed: "ज़्यादातर राज्यों में खुला", mostly: "ज़्यादातर राज्यों में बंद", closedAll: "पूरे भारत में बंद", nolist: "उस साल की बैंक सूची अभी नहीं आई है।",
    nth: { 1: "रविवार", 2: "दूसरा शनिवार", 4: "चौथा शनिवार", 3: "तीसरा शनिवार" }, noLine: "{0} बैंक {2}, अगर आपके राज्य में छुट्टी न हो। उस साल की बैंक सूची अभी नहीं आई है।", many: "नीचे दिए {0} राज्यों",
    sun: "{0} पूरे भारत में बैंक {1}, क्योंकि रविवार को बैंक नहीं खुलते।", sat: "{0} पूरे भारत में बैंक {1}, क्योंकि यह महीने का {3} है।", all: "{0} सूची के हर राज्य में बैंक {1}{4}।", most: "{0} ज़्यादातर राज्यों में बैंक {1}{4}। {3} में बैंक {2}।",
    some: "{0} बैंक {2}। केवल {3} में {1}{4}।", none: "{0} बैंक {2}। सूची के किसी राज्य में छुट्टी नहीं है।", why: " ({0})", why2: " ({0})", back: "बैंक फिर {0} को खुलेंगे।", back2: "बैंक फिर {0} को खुलेंगे ({1} को छोड़कर)।",
    unknown: "आरबीआई की सूची में अभी नहीं", part: "{0} में बंद: {1}", only: "केवल {0}", except: "{0} में खुला।", every: "सूची के हर राज्य में।", normal: "सामान्य कामकाजी दिन",
    nextSome: "{0} को {1} में बैंक बंद रहेंगे।", nextAll: "सूची के हर राज्य में अगली छुट्टी {0} को है ({1})। इसके अलावा रविवार और दूसरे-चौथे शनिवार को बैंक बंद रहते हैं।", nextNone: "हर रविवार और महीने के दूसरे और चौथे शनिवार को सभी बैंक बंद रहते हैं।",
    satShut: "नहीं। {0} महीने का {1} है और सभी बैंक बंद रहेंगे।", satAll: "नहीं। {0} को सूची के हर राज्य में छुट्टी है।", satSome: "हां, ज़्यादातर राज्यों में। {0} दूसरा या चौथा शनिवार नहीं है। {2} में छुट्टी है।", satOpen: "हां। {0} दूसरा या चौथा शनिवार नहीं है और सूची के किसी राज्य में छुट्टी नहीं है।",
    again: "बैंक फिर {0} को खुलेगा।", nextIn: "{0} में अगली छुट्टी: {1} ({2})।" },
};

const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
/** Closed days of every state from one date on. years: prepared year files; rbi: RBI's list for the years that have none. */
function areas(years, rbi, from, to = add(from, FAR)) {
  const M = new Map(), at = (slug, name, hi) => M.get(slug) || M.set(slug, { slug, name, hi, days: {}, part: {}, known: [] }).get(slug), put = (o, d, v) => { if (d >= from && d <= to) o[d] = v; };
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    const o = years.find((x) => x.year === y), now = (rbi.now || {})[y] || {};
    if (o) for (const a of o.areas) { const x = at(a.slug, a.name, a.hi); x.list = a.list || x.list; x.known.push(y); for (const { d, n } of a.days) put(x.days, d, n); for (const [d, where] of (a.rbi || { part: [] }).part) put(x.part, d, [o.events[d], where.join(", ")]); }
    else for (const [slug, [name, hi, ...office]] of Object.entries(H.AREAS)) {
      const has = office.filter((f) => now[f]).map((f) => [f, new Set(now[f].split(" ").map((d) => `${y}-${d}`))]); if (!has.length) continue;
      const x = at(slug, name, hi); x.known.push(y);
      for (const d of new Set(has.flatMap(([, s]) => [...s]))) { const L = has.filter(([, s]) => s.has(d)); if (L.length === has.length) put(x.days, d, H.rbiName(rbi, d)); else put(x.part, d, [H.rbiName(rbi, d), L.map(([f]) => f).join(", ")]); }
    }
  }
  const L = [...M.values()].sort((a, b) => a.name.localeCompare(b.name)), near = add(from, DAYS_AHEAD);
  for (const a of L) for (const d of Object.keys(a.days)) if (d > near && !L.every((x) => !x.known.includes(Number(d.slice(0, 4))) || x.days[d])) a.late = [...(a.late || []), d];
  for (const a of L) { for (const d of a.late || []) delete a.days[d]; for (const d of Object.keys(a.part)) if (d > near) delete a.part[d]; }
  return L;
}
/** The page's data in one language. */
function dataFor(L, lang, url) {
  const n = [], at = (x) => { const s = H.nm(x, lang); if (!n.includes(s)) n.push(s); return n.indexOf(s); }, map = (o, f) => Object.fromEntries(Object.keys(o).sort().map((d) => [d, f(o[d])]));
  return { a: L.map((a) => [lang === "hi" ? a.hi : a.name, url(a), map(a.days, at), map(a.part, ([x, w]) => [at(x), w]), a.known.join(" ")]), n };
}

/** ctx: what holiday-pages.js got; P: its helpers. */
function build(ctx, years, P) {
  const { esc, SITE, IST_DATE, adSlot, ogImage = () => undefined } = ctx, X = require("./parts.js")(ctx), rbi = H.loadRBI(), L = areas(years, rbi, IST_DATE), pages = [];
  const cur = years.find((o) => String(o.year) === IST_DATE.slice(0, 4)) || years[0];
  for (const lang of ["en", "hi"]) {
    const K = P.kit(lang), { t } = K, W = WORDS[lang], D = dataFor(L, lang, (a) => a.list ? P.urlOf(a.list, lang === "hi" && a.list.rulesHi ? "hi" : "en") : ""), S = bankSay(D, W, IST_DATE), rel = `${lang === "hi" ? "hi/" : ""}bank-holiday-today/`;
    const y = Number(IST_DATE.slice(0, 4)), m = Number(IST_DATE.slice(5, 7)) - 1, M = H.MONTHS[lang][m], sats = (n) => { const a = new Date(Date.UTC(y, m + n, 1)); return P.saturdays(a.getUTCFullYear(), a.getUTCMonth()); };
    const month = (n) => { const s = sats(n); return [K.and(s.filter((d) => H.nth(d) % 2).map(H.dayOf)), K.and(s.filter((d) => H.nth(d) % 2 === 0).map(H.dayOf)), H.MONTHS[lang][H.monOf(s[0])]]; }, [o1, c1, m1] = month(0), [o2, c2, m2] = month(1);
    const faq = [
      { q: t("Is today a bank holiday?", "क्या आज बैंक की छुट्टी है?"), a: S.today },
      { q: t("Is the bank open tomorrow?", "क्या कल बैंक खुला रहेगा?"), a: S.tomorrow },
      { q: t("Is the bank open this Saturday?", "क्या इस शनिवार बैंक खुला है?"), a: S.sat },
      { q: t("When is the next bank holiday?", "बैंक की अगली छुट्टी कब है?"), a: S.next },
      { q: t(`Which Saturdays are banks open in ${m1} and ${m2}?`, `${m1} और ${m2} में किन शनिवारों को बैंक खुलेंगे?`), a: t(`In ${m1} on ${o1}; closed on ${c1}. In ${m2} on ${o2}; closed on ${c2}. A state holiday can still fall on a working Saturday.`, `${m1} में ${o1} तारीख को खुले और ${c1} को बंद। ${m2} में ${o2} तारीख को खुले और ${c2} को बंद। काम वाले शनिवार को भी राज्य की छुट्टी हो सकती है।`) },
      { q: t("Are banks closed on every Saturday now?", "क्या अब हर शनिवार बैंक बंद रहते हैं?"), a: t("No. Only the second and fourth Saturdays are holidays. A notice that declared every Saturday a holiday was shared online in October 2026; the government's PIB Fact Check called it fake.", "नहीं। केवल दूसरा और चौथा शनिवार छुट्टी है। अक्टूबर 2026 में हर शनिवार की छुट्टी का एक आदेश ऑनलाइन फैला था, जिसे सरकार के PIB Fact Check ने फ़र्ज़ी बताया।") },
      { q: t("Is this the same for SBI, PNB, HDFC, ICICI and cooperative banks?", "क्या यह एसबीआई, पीएनबी, एचडीएफसी, आईसीआईसीआई और सहकारी बैंकों पर भी लागू है?"), a: t("Yes. State bank holidays and the Saturday rule apply to public, private, foreign, cooperative, regional rural and local area banks. Opening hours differ by bank and branch.", "हां। राज्य की बैंक छुट्टियां और शनिवार का नियम सरकारी, निजी, विदेशी, सहकारी, क्षेत्रीय ग्रामीण और स्थानीय क्षेत्र के बैंकों पर लागू है। खुलने का समय बैंक और शाखा के हिसाब से अलग होता है।") },
      { q: t("Do UPI, NEFT and ATMs work when banks are closed?", "बैंक बंद हो तो यूपीआई, एनईएफटी और एटीएम चलते हैं?"), a: P.WORKS(K) }];
    const bank = `${K.base}${cur.year}/bank/`, mon = years.find((o) => o.year === y) ? [[`${K.base}${y}/${H.MONTHS.en[m].toLowerCase()}/`, t(`Bank holidays in ${M}`, `${M} में बैंक की छुट्टियां`)]] : [[`${K.base}${cur.year}/january/`, t(`Bank holidays in January ${cur.year}`, `जनवरी ${cur.year} में बैंक की छुट्टियां`)]];
    pages.push(X.page({ lang, rel, twin: lang === "hi" ? "bank-holiday-today/" : "hi/bank-holiday-today/", published: "2026-12-26", modified: IST_DATE, image: ogImage("og/holidays/bank-today.png"), faq, lede: S.lede, basedOn: cur.banks.source,
      trail: [[t("Home", "होम"), lang === "hi" ? "/hi/" : "/"], [t("Holidays", "छुट्टियां"), `${K.base}${cur.year}/`], [t("Bank open today?", "आज बैंक खुला है?"), `/${rel}`]],
      h1: t("Is the Bank Open Today?", "आज बैंक खुला है या बंद?"), title: t(`Is the Bank Open Today? Bank Holidays, ${M} ${y}`, `आज बैंक खुला है या बंद? बैंक की छुट्टी, ${M} ${y}`),
      desc: t("Check if banks are open or closed today and tomorrow in your state, which Saturdays they work, and the next bank holidays. Follows RBI's list.", "देखें कि आपके राज्य में आज और कल बैंक खुला है या बंद, किस शनिवार बैंक खुलते हैं और अगली छुट्टियां कब हैं। आरबीआई की सूची के अनुसार।"),
      body: [
        `<div class="tool bank-now"><label>${t("Your state", "आपका राज्य")}<select id="bs"><option value="">${t("All India", "पूरा भारत")}</option>${D.a.map((a, i) => `<option value="${L[i].slug}">${esc(a[0])}</option>`).join("")}</select></label><div class="result" id="br" aria-live="polite">${S.state(-1)}</div></div>`,
        X.sect(t("The next seven days", "अगले सात दिन"), `<div class="table-wrap"><table class="hol now"><thead><tr><th>${t("Date", "तारीख")}</th><th>${t("Banks", "बैंक")}</th></tr></thead><tbody id="bw">${S.week}</tbody></table></div>`, "week"),
        adSlot(lang === "hi" ? "hi-guide-inline" : "guide-inline"),
        X.sect(t("Today and tomorrow by state", "राज्यवार: आज और कल"), `<div class="table-wrap"><table class="hol now st"><thead><tr><th>${t("State", "राज्य")}</th><th>${t("Today", "आज")}</th><th>${t("Tomorrow", "कल")}</th><th>${t("Next holiday", "अगली छुट्टी")}</th></tr></thead><tbody id="bt">${S.states}</tbody></table></div>`, "states"),
        X.sect(t("Next bank holidays", "बैंक की अगली छुट्टियां"), `<div class="table-wrap"><table class="hol now"><thead><tr><th>${t("Date", "तारीख")}</th><th>${t("Holiday and states", "अवकाश और राज्य")}</th></tr></thead><tbody id="bn">${S.soon}</tbody></table></div><p>${t("Sundays and the second and fourth Saturdays are not repeated here.", "रविवार और दूसरे-चौथे शनिवार यहां नहीं दोहराए गए हैं।")}</p>`, "next"),
        X.sect(t("What works when banks are closed", "बैंक बंद होने पर क्या चलता है"), `<p>${esc(P.WORKS(K).replace(/^(Yes\.|हां।) /, ""))}</p>`),
      ],
      nav: `<section class="related">${X.chips(t("More", "और देखें"), [[`${lang === "hi" ? "/hi" : ""}/holiday-today/`, t("Is tomorrow a government holiday?", "कल सरकारी छुट्टी है या नहीं?")], ...mon, [bank, t(`Bank holidays ${cur.year}, state-wise`, `बैंक की छुट्टियां ${cur.year}, राज्यवार`)], [`${K.base}${cur.year}/`, t(`Government holidays ${cur.year}`, `सरकारी छुट्टियां ${cur.year}`)], ...(P.more ? P.more(lang) : []), ...(lang === "en" ? [[`/holidays/${cur.year}/long-weekends/`, `Long weekends ${cur.year}`]] : [])])}</section>
    <script>(function(){${bankSay}var D=${X.inline(D)},W=${X.inline(W)},B="${IST_DATE}",T=new Date(Date.now()+198e5).toISOString().slice(0,10),S=bankSay(D,W,T<B?B:T),$=function(i){return document.getElementById(i)},s=$("bs");
      if(T>B){document.querySelector(".lede").textContent=S.lede;$("bw").innerHTML=S.week;$("bt").innerHTML=S.states;$("bn").innerHTML=S.soon;[].slice.call(document.querySelectorAll(".faq-a"),0,4).forEach(function(x,i){x.textContent=[S.today,S.tomorrow,S.sat,S.next][i]})}
      try{var v=localStorage.getItem("nv_bank");if(v){s.value=v;if(s.selectedIndex<0)s.selectedIndex=0}}catch(e){}
      s.onchange=function(){$("br").innerHTML=S.state(s.selectedIndex-1);try{s.value&&localStorage.setItem("nv_bank",s.value)}catch(e){}};$("br").innerHTML=S.state(s.selectedIndex-1)})()</script>`,
      source: t(`Source: <a href="${esc(cur.banks.source)}" rel="nofollow noopener" target="_blank">RBI holiday list</a>, read on ${H.fmt(cur.rbiRead)}, and state orders. The Saturday rule: <a href="https://www.rbi.org.in/SCRIPTS/BS_PressReleaseDisplay.aspx?prid=34844" rel="nofollow noopener" target="_blank">RBI press release</a>. Punjab is missing because we have not found its signed bank order.`,
        `स्रोत: <a href="${esc(cur.banks.source)}" rel="nofollow noopener" target="_blank">आरबीआई की छुट्टियों की सूची</a> (${H.fmt(cur.rbiRead, "hi")} को पढ़ी गई) और राज्यों के आदेश। शनिवार का नियम: <a href="https://www.rbi.org.in/SCRIPTS/BS_PressReleaseDisplay.aspx?prid=34844" rel="nofollow noopener" target="_blank">आरबीआई की प्रेस विज्ञप्ति</a>। पंजाब का हस्ताक्षरित बैंक आदेश नहीं मिला, इसलिए वह यहां नहीं है।`) }));
  }
  return pages;
}
module.exports = { build, areas, dataFor, bankSay, WORDS };
