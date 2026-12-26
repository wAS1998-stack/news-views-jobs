"use strict";
/* "Is today a holiday? And tomorrow?" (/holiday-today/, Hindi under /hi/): government offices by state, with the banks.
   Everything comes from the signed state orders in data/holidays/<year>.json and, for banks, from the same days as
   /bank-holiday-today/ (bank-today.js areas). daySay() writes all that depends on the date: the build runs it for its own
   day, and the page runs it again when the visitor's date in India is another one. No AI, no network, nothing guessed:
   a date an order prints with the wrong weekday is "not certain", a year without lists says so. */
const H = require("./holidays.js"), B = require("./bank-today.js");
const AHEAD = 100;                                                          // days of every list the page carries; bank-today.js carries the banks just as far

/** D: { e: { iso: general name of the day }, a: [[name, link, weekly off, { iso: name | [name, note] }, { iso: [code, name, note] }, { iso: [names] }, { iso: name }
    (banks), { iso: [name, office] }, years of the list, years of the bank list, slug, [Saturdays worked]]…], n: names, m: notes }.
    Weekly off: "all" every Saturday, "24" and "2" those Saturdays, "mix" five-day and six-day offices side by side, "" no list.
    Codes: 1 closed, 0 open, 2 not certain, 3 depends on the office. Runs on its own in a browser. */
function daySay(D, W, T) {
  var add = function (d, n) { return new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10); },
    dow = function (d) { return new Date(d + "T00:00:00Z").getUTCDay(); }, nth = function (d) { return Math.ceil(+d.slice(8) / 7); },
    e = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); },
    f = function (s, a) { return s.replace(/\{(\d)\}/g, function (m, i) { return a[+i]; }); },
    and = function (L) { return L.length < 2 ? L.join("") : L.slice(0, -1).join(", ") + " " + W.and + " " + L[L.length - 1]; },
    dn = function (d) { return +d.slice(8) + " " + W.months[+d.slice(5, 7) - 1]; }, dl = function (d) { return W.days[dow(d)] + ", " + dn(d); },
    ds = function (d) { return +d.slice(8) + " " + W.short[+d.slice(5, 7) - 1]; },
    small = function (s) { return "<small>" + s + "</small>"; }, name = function (a) { return a[0]; },
    many = function (L) { return L.length > 8 ? f(W.many, [L.length]) : and(L.map(name)); },
    states = D.a.filter(function (a) { return a[2] && a[10] !== "central"; }),
    known = function (d) { return states.filter(function (a) { return a[8].indexOf(d.slice(0, 4)) >= 0; }); },
    hol = function (a, d) { var h = a[3][d]; return h === undefined ? "" : D.n[h.length ? h[0] : h]; },
    named = function (d) { return known(d).filter(function (a) { return a[3][d] !== undefined; }); },
    first = function (s) { return s.split(" / ")[0]; },
    why = function (L, d) { var n = {}, k; L.forEach(function (a) { n[first(hol(a, d))] = 1; }); k = Object.keys(n); return k.length === 1 ? k[0] : D.n[D.e[d]] || k[0]; },   // one name, or the general name of the date
    group = function (L, d) { return L.length === known(d).length ? W.everyState : many(L); },
    /* one list on one day: [code, reason, 1 when it is only the weekly off] */
    st = function (a, d) {
      var w = dow(d), n = nth(d), h = a[3][d], p = a[4][d], work = (a[11] || []).indexOf(d) >= 0;
      if (h !== undefined) return [1, hol(a, d) + (h.length ? " (" + D.m[h[1]] + ")" : "")];
      if (!a[2]) return w ? [2, W.noOffice] : [1, W.days[0], 1];
      if (w === 0) return [1, W.days[0], 1];
      if (w === 6 && !work && a[2] === "all") return [1, W.satOff, 1];
      if (w === 6 && !work && a[2] !== "mix" && (n === 2 || (n === 4 && a[2] === "24"))) return [1, W.nth[n], 1];
      if (p) return [p[0], D.n[p[1]] + ": " + D.m[p[2]]];
      if (w === 6 && a[2] === "mix") return [3, W.mix, 1];
      if (a[8].indexOf(d.slice(0, 4)) < 0) return [2, f(W.noList, [d.slice(0, 4)])];
      return [0, a[5][d] ? f(W.opt, [a[5][d].map(function (i) { return D.n[i]; }).join(", ")]) : work ? W.workSat : ""];
    },
    /* banks: the same days as on the bank page */
    bank = function (a, d) {
      var w = dow(d), b = a[6][d];
      if (b !== undefined) return [1, D.n[b]]; if (w === 0) return [1, W.days[0]]; if (w === 6 && nth(d) % 2 === 0) return [1, W.nth[nth(d)]];
      return a[9].indexOf(d.slice(0, 4)) < 0 ? [2, ""] : a[7][d] ? [0, f(W.onlyIn, [a[7][d][1], D.n[a[7][d][0]]])] : [0, ""];
    },
    allBanks = function (d) { return dow(d) === 0 || (dow(d) === 6 && nth(d) % 2 === 0); },
    line = function (d, i, brief) {
      var t = f(W.lead[i], [dl(d) + (i ? "" : " " + d.slice(0, 4))]), A = known(d), N = named(d), r = N.length ? why(N, d) : "", C, O, M;
      if (A.length && N.length === A.length) return f(W.all, [t, r]);
      if (dow(d) === 0) return f(W.sun[i], [dl(d) + (i ? "" : " " + d.slice(0, 4))]);
      if (N.length > A.length / 2) return f(W.most, [t, f(W.why, [r]), many(A.filter(function (a) { return N.indexOf(a) < 0; }))]);
      if (N.length) return f(W.some, [t, many(N), f(W.why, [r]), dow(d) === 6 ? W.elseSat : W.elseDay]);
      if (dow(d) === 6) {
        C = states.filter(function (a) { return st(a, d)[0] === 1; }); M = states.filter(function (a) { return a[2] === "mix"; }); O = states.filter(function (a) { return C.indexOf(a) < 0 && M.indexOf(a) < 0; });
        return f(W.sat, [t, W.nth[nth(d)] || W.nth[5], f(W.count, [C.length]), O.length ? f(W.openIn, [and(O.map(name))]) : ""]) + (M.length && !brief ? " " + f(W.mixIn, [and(M.map(name))]) : "");
      }
      return A.length ? f(W.none, [t]) : f(W.noYear, [t, d.slice(0, 4)]);
    },
    /* 0 open, 1 closed, 2 closed in most, 3 in some states, 4 not known */
    banks = function (d) { var A = D.a.filter(function (a) { return a[9].indexOf(d.slice(0, 4)) >= 0; }), n = A.filter(function (a) { return a[6][d] !== undefined; }).length; return allBanks(d) ? 1 : !A.length ? 4 : n === A.length ? 1 : n > A.length / 2 ? 2 : n ? 3 : 0; },
    cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); },
    cell = function (r) { return '<b class="' + ["ok", "no", "", ""][r[0]] + '">' + W.st[r[0]] + "</b>" + (r[1] ? small(e(r[1])) : ""); },
    next = function (a, d) { return Object.keys(a[3]).sort().filter(function (x) { return x >= d && dow(x) && !(dow(x) === 6 && a[2] === "all"); }); },
    /* who has the day off by name: "Assam, Odisha: Saraswati Puja" */
    where = function (d) {
      var N = named(d), A = known(d), g = {}, out;
      if (N.length > A.length / 2) { out = A.filter(function (a) { return N.indexOf(a) < 0; }); return small(e(why(N, d))) + small(out.length ? f(W.except, [e(and(out.map(name)))]) : W.every); }
      N.forEach(function (a) { var n = hol(a, d); (g[n] = g[n] || []).push(a[0]); });
      A.forEach(function (a) { var p = a[4][d]; if (p && dow(d)) (g[D.n[p[1]]] = g[D.n[p[1]]] || []).push(a[0] + " (" + D.m[p[2]] + ")"); });
      return Object.keys(g).map(function (n) { return small("<b>" + e(n) + "</b>: " + e(g[n].join(", "))); }).join("");
    },
    U = add(T, 1), week = "", table = "", soon = "", hing, i, d, n = 0, s, far, big = "", x;
  for (i = 0; i < 7; i++) {
    d = add(T, i); x = named(d); s = D.a.filter(function (a) { return a[6][d] !== undefined; }); far = banks(d);
    week += '<tr class="' + (dow(d) ? "" : "off") + '"><td>' + dn(d) + small(W.days[dow(d)]) + "</td><td>" + (dow(d) === 0 ? '<b class="no">' + W.st[1] + "</b>" + small(W.days[0]) : x.length ? '<b class="' + (x.length > known(d).length / 2 ? "no" : "") + '">' + (x.length === known(d).length ? W.st[1] : x.length > known(d).length / 2 ? W.inMost : W.inSome) + "</b>" + where(d) : dow(d) === 6 ? "<b>" + W.satMix + "</b>" + small('<a href="#sat">' + W.satLink + "</a>") : known(d).length ? '<b class="ok">' + W.st[0] + "</b>" + where(d) : small(f(W.noList, [d.slice(0, 4)])))
      + "</td><td>" + (far === 4 ? "?" : '<b class="' + (far === 1 || far === 2 ? "no" : "ok") + '">' + cap(W.bank5[far === 3 && s.length < 6 ? 0 : far]) + "</b>" + (far === 3 && s.length < 6 ? small(f(W.shutIn, [e(and(s.map(name)))])) : "")) + "</td></tr>";
  }
  D.a.forEach(function (a) { if (!a[2]) return; var y = next(a, add(T, 2))[0]; table += "<tr><td>" + (a[1] ? '<a href="' + a[1] + '">' + e(a[0]) + "</a>" : e(a[0])) + "</td><td>" + cell(st(a, T)) + "</td><td>" + cell(st(a, U)) + "</td><td>" + (y ? ds(y) + small(e(hol(a, y))) : "–") + "</td></tr>"; });
  for (i = 0, far = s = ""; i < 110; i++) {
    d = add(T, i); x = named(d); if (!dow(d) || !x.length) continue;
    if (n < 12) { n++; soon += "<tr><td>" + dn(d) + small(W.days[dow(d)]) + "</td><td>" + where(d) + "</td></tr>"; }
    if (i && !s) s = d; if (i && !far && x.length === known(d).length) far = d;
  }
  s = s ? f(far === s ? W.nextAll : W.nextSome, [dl(s), many(named(s)), why(named(s), s)]) + (far && far !== s ? " " + f(W.nextAll, [dl(far), "", why(named(far), far)]) : "") : W.nextNone;
  d = T; while (dow(d) !== 6) d = add(d, 1);
  x = named(U);
  if (W.hing) { i = known(U); hing = dow(U) === 0 ? f(W.hing.sun, [dn(U)]) : i.length && x.length === i.length ? f(W.hing.all, [W.hing.days[dow(U)] + ", " + dn(U), why(x, U)]) : x.length ? f(W.hing.some, [W.hing.days[dow(U)] + ", " + dn(U), x.length > 8 ? x.length + " states" : and(x.map(name)).replace(" and ", " aur "), why(x, U)]) : dow(U) === 6 ? f(W.hing.sat, [dn(U)]) : i.length ? f(W.hing.none, [W.hing.days[dow(U)] + ", " + dn(U)]) : f(W.hing.no, [W.hing.days[dow(U)] + ", " + dn(U)]); }
  i = banks(T); n = banks(U); far = i === 4 || n === 4 ? "" : " " + (i === n ? f(W.bankBoth, [W.bank5[i]]) : f(W.bankTwo, [W.bank5[i], W.bank5[n]]));
  return { lede: (known(T).length || known(U).length || !dow(T) || !dow(U) || dow(T) === 6 ? line(T, 0, 1) + " " + line(U, 1, 1) : f(W.noYear2, [dl(T), dl(U), T.slice(0, 4)])) + far, today: line(T, 0), tomorrow: line(U, 1), next: s, sat: line(d, 2), hing: hing || "", week: week, states: table, soon: soon,
    school: dow(U) === 0 ? f(W.schSun, [dl(U)]) : x.length ? f(W.schSome, [dl(U), group(x, U)]) : f(W.schNone, [dl(U)]),
    one: st, bank: bank,
    state: function (k) {                                                                         // k: the place in D.a, or -1 for all of India
      var a = D.a[k], box = function (d, j) {
          var r, b = "", A = known(d), N = named(d);
          if (a) { r = st(a, d); if (a[9]) { b = bank(a, d); b = f(W.bank, [[W.open, W.closed, W.unknown][b[0]]]) + (b[0] === 1 && b[1] !== r[1] && first(b[1]) !== first(r[1]) ? " (" + b[1] + ")" : b[0] === 0 && b[1] ? " (" + b[1] + ")" : ""); } }
          else { r = dow(d) === 0 ? [1, W.days[0]] : !N.length ? (dow(d) === 6 ? [3, W.satSome] : A.length ? [0, ""] : [2, f(W.noList, [d.slice(0, 4)])]) : N.length === A.length ? [1, why(N, d)] : [N.length > A.length / 2 ? 5 : 4, why(N, d) + ": " + (N.length > 4 ? f(W.count, [N.length]) : and(N.map(name)))]; b = f(W.bank, [W.bank5[banks(d)]]); }
          return "<div><p>" + W.head[j] + small(dl(d)) + '</p><p class="big ' + ["ok", "no", "", "", "", "no"][r[0]] + '">' + (r[0] > 3 ? r[0] > 4 ? W.inMost : W.inSome : r[0] === 3 && !a ? W.satMix : W.st[r[0]]) + "</p>" + (r[1] ? "<p>" + e(r[1]) + "</p>" : "") + (b ? "<p>" + small(e(b)) + "</p>" : "") + "</div>";
        }, L = a ? next(a, add(T, 2)).slice(0, 4) : [], h = box(T, 0) + box(U, 1);
      return h + (L.length ? '<div class="full"><p>' + f(W.nextIn, [e(a[0])]) + "</p><ul>" + L.map(function (d) { var b = a[9] ? bank(a, d)[0] : 2, z = Math.round((Date.parse(d) - Date.parse(T)) / 864e5); return "<li><b>" + dl(d) + "</b>: " + e(st(a, d)[1]) + small(" " + f(W.inDays, [z]) + (b === 1 ? W.bToo : b === 0 ? W.bNot : "")) + "</li>"; }).join("") + "</ul></div>" : a ? "" : '<p class="full">' + e(W.pick) + "</p>");
    } };
}

const WORDS = {
  en: { and: "and", days: H.DAYS.en, months: H.MONTHS.en, short: H.SHORT.en, many: "{0} states and territories listed below", count: "{0} states and territories",
    lead: ["Today, {0},", "Tomorrow, {0},", "{0},"], head: ["Today", "Tomorrow"], st: ["Working day", "Holiday", "Not certain", "Partly closed"], open: "open", closed: "closed", unknown: "not known",
    nth: { 1: "first Saturday", 2: "second Saturday", 3: "third Saturday", 4: "fourth Saturday", 5: "fifth Saturday" }, satOff: "Saturday, weekly off", mix: "Saturday: only offices with a five-day week are closed", workSat: "Offices work on this Saturday to make up for an extra holiday",
    noList: "no state list for {0} here", noOffice: "we have not found the state's office list", opt: "Optional holiday: {0}", onlyIn: "closed in {0} only: {1}", why: " for {0}",
    all: "{0} is a holiday in every state on our list: {1}.", sun: ["Today is {0}: government offices and banks are closed everywhere.", "Tomorrow is {0}: government offices and banks are closed everywhere.", "{0}: government offices and banks are closed everywhere."], everyState: "every state on our list",
    bank5: ["open", "closed", "closed in most states", "closed in some states", "not known"], bankBoth: "Banks are {0} today and tomorrow.", bankTwo: "Banks are {0} today and {1} tomorrow.", most: "{0} is a government holiday in most states{1}, but not in {2}.",
    some: "{0} is a government holiday in {1}{2}. {3}", elseDay: "Everywhere else it is a working day.", elseSat: "In the other states the usual Saturday rule applies.", none: "{0} is a working day. No state on our list has a government holiday.",
    sat: "{0} is the {1} of the month. State offices are closed in {2}{3}.", openIn: " and open in {0}", mixIn: "In {0}, offices with a five-day week are closed and the others are open.", noYear: "{0} is a weekday. This site has no state holiday lists for {1}, so check your own office's list.", noYear2: "Today, {0}, and tomorrow, {1}, are weekdays. The state lists on this site start with 1 January, so check your office's own list for {2}.",
    except: "Not in {0}.", every: "In every state on our list.", inMost: "Holiday in most states", inSome: "Holiday in some states", satMix: "Depends on the state", satLink: "Which Saturdays are off?", satSome: "Some state offices work on this Saturday. Choose your state.",
    shutIn: "Closed in {0}", bank: "Banks: {0}", nextIn: "Next holidays: {0}", inDays: "in {0} days", bToo: ", banks closed", bNot: ", banks open", pick: "Choose your state to see its own list and its next holidays.",
    nextSome: "The next one is on {0}, in {1} ({2}).", nextAll: "The next holiday in every state on our list is {0} ({2}).", nextNone: "No state on our list has a holiday in the next three months.",
    schSun: "Tomorrow, {0}, is a Sunday, so schools are closed.", schSome: "Tomorrow, {0}, is a government holiday in {1}. Schools there usually close too, but each school board has its own calendar.", schNone: "No state on our list has a government holiday tomorrow, {0}. A school can still be on vacation or closed by a district order.",
    hing: { days: ["Ravivar", "Somvar", "Mangalvar", "Budhvar", "Guruvar", "Shukravar", "Shanivar"], sun: "Haan. Kal Ravivar hai ({0}), isliye sarkari daftar, bank aur school band rahenge.", all: "Haan. Kal {0} ko hamari list ke har state mein chhutti hai: {1}.", some: "Kuch states mein. Kal {0} ko {1} mein sarkari chhutti hai ({2}). Baaki jagah working day hai.", sat: "Kal Shanivar hai ({0}). Kai states mein sarkari daftar har Shanivar band rehte hain, kuch mein nahi. Upar apna state chunkar dekhein.", none: "Nahi. Kal {0} ko hamari list ke kisi state mein sarkari chhutti nahi hai.", no: "Kal {0} hai. Is saal ki state lists is site par nahi hain, isliye apne office ki list dekhein." } },
  hi: { and: "और", days: H.DAYS.hi, months: H.MONTHS.hi, short: H.SHORT.hi, many: "नीचे दिए {0} राज्यों", count: "{0} राज्यों",
    lead: ["आज, {0} को", "कल, {0} को", "{0} को"], head: ["आज", "कल"], st: ["कामकाजी दिन", "छुट्टी", "तय नहीं", "कुछ दफ़्तर बंद"], open: "खुले", closed: "बंद", unknown: "जानकारी नहीं",
    nth: { 1: "पहला शनिवार", 2: "दूसरा शनिवार", 3: "तीसरा शनिवार", 4: "चौथा शनिवार", 5: "पांचवां शनिवार" }, satOff: "शनिवार, साप्ताहिक अवकाश", mix: "शनिवार: केवल पांच दिन के सप्ताह वाले दफ़्तर बंद", workSat: "अतिरिक्त छुट्टी के बदले इस शनिवार दफ़्तर खुलेंगे",
    noList: "{0} की राज्य सूची यहां नहीं है", noOffice: "राज्य के दफ़्तरों की सूची नहीं मिली", opt: "ऐच्छिक अवकाश: {0}", onlyIn: "केवल {0} में बंद: {1}", why: " ({0})",
    all: "{0} सूची के हर राज्य में छुट्टी है: {1}।", sun: ["आज {0} है: सरकारी दफ़्तर और बैंक हर जगह बंद हैं।", "कल {0} है: सरकारी दफ़्तर और बैंक हर जगह बंद रहेंगे।", "{0}: सरकारी दफ़्तर और बैंक हर जगह बंद रहेंगे।"], everyState: "सूची के हर राज्य",
    bank5: ["खुले", "बंद", "ज़्यादातर राज्यों में बंद", "कुछ राज्यों में बंद", "जानकारी नहीं"], bankBoth: "बैंक आज और कल {0} हैं।", bankTwo: "बैंक आज {0} और कल {1} रहेंगे।", most: "{0} ज़्यादातर राज्यों में सरकारी छुट्टी है{1}, लेकिन {2} में नहीं।",
    some: "{0} {1} में सरकारी छुट्टी है{2}। {3}", elseDay: "बाकी जगह कामकाजी दिन है।", elseSat: "बाकी राज्यों में शनिवार का सामान्य नियम लागू है।", none: "{0} कामकाजी दिन है। सूची के किसी राज्य में सरकारी छुट्टी नहीं है।",
    sat: "{0} महीने का {1} है। {2} में राज्य के दफ़्तर बंद हैं{3}।", openIn: " और {0} में खुले हैं", mixIn: "{0} में पांच दिन के सप्ताह वाले दफ़्तर बंद और बाकी खुले रहते हैं।", noYear: "{0} सप्ताह का सामान्य दिन है। {1} की राज्य सूचियां इस साइट पर नहीं हैं, इसलिए अपने दफ़्तर की सूची देखें।", noYear2: "आज ({0}) और कल ({1}) सप्ताह के सामान्य दिन हैं। इस साइट की राज्य सूचियां 1 जनवरी से शुरू होती हैं, इसलिए {2} के लिए अपने दफ़्तर की सूची देखें।",
    except: "{0} में नहीं।", every: "सूची के हर राज्य में।", inMost: "ज़्यादातर राज्यों में छुट्टी", inSome: "कुछ राज्यों में छुट्टी", satMix: "राज्य पर निर्भर", satLink: "कौन-से शनिवार छुट्टी है?", satSome: "कुछ राज्यों के दफ़्तर इस शनिवार खुलते हैं। अपना राज्य चुनें।",
    shutIn: "{0} में बंद", bank: "बैंक: {0}", nextIn: "अगली छुट्टियां: {0}", inDays: "{0} दिन बाद", bToo: ", बैंक भी बंद", bNot: ", बैंक खुले", pick: "अपने राज्य की सूची और अगली छुट्टियां देखने के लिए राज्य चुनें।",
    nextSome: "अगली छुट्टी {0} को {1} में है ({2})।", nextAll: "सूची के हर राज्य में अगली छुट्टी {0} को है ({2})।", nextNone: "अगले तीन महीनों में सूची के किसी राज्य में छुट्टी नहीं है।",
    schSun: "कल {0} है, इसलिए स्कूल बंद रहेंगे।", schSome: "कल, {0} को {1} में सरकारी छुट्टी है। वहां आमतौर पर स्कूल भी बंद रहते हैं, लेकिन हर शिक्षा बोर्ड का अपना कैलेंडर होता है।", schNone: "कल, {0} को सूची के किसी राज्य में सरकारी छुट्टी नहीं है। फिर भी स्कूल में लंबी छुट्टियां चल सकती हैं या ज़िले के आदेश से स्कूल बंद हो सकता है।" },
};
/* How the orders' notes read here: a note that ends in "only" is for some districts or staff; two dates that do not match
   the printed weekday are "not certain" until the government clears it up. */
const PRINTS = /^the order prints .*?, (\d{1,2}) (\w+)$/;
/** One row per list (31 orders and the states only RBI's list knows), with the days from one date on. */
function rowsOf(years, rbi, from, P) {
  const to = new Date(Date.parse(from + "T00:00:00Z") + AHEAD * 864e5).toISOString().slice(0, 10), inside = (d) => d >= from && d <= to, banks = new Map(B.areas(years, rbi, from).map((a) => [a.slug, a])), M = new Map();
  for (const o of years) for (const l of o.lists) {
    const x = M.get(l.slug) || M.set(l.slug, { slug: l.slug, name: l.name, hi: l.hi, off: l.mix ? "mix" : l.off, days: {}, part: {}, opt: {}, sat: [], known: [] }).get(l.slug); x.list = l; x.known.push(o.year); x.sat.push(...(l.workSat || []).filter(inside));
    const add = (d, n, note) => { const h = x.days[d]; x.days[d] = h ? [[...h[0], n], h[1] || note] : [[n], note]; };
    for (const h of l.public) {
      if (h.note === "banks") continue;
      const m = PRINTS.exec(h.note), other = m && `${o.year}-${String(H.MONTHS.en.indexOf(m[2]) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      if (m) { for (const d of [h.d, other]) if (inside(d)) x.part[d] = [2, h.n, h.note]; continue; }
      if (!inside(h.d)) continue;
      if (P.local(h)) x.part[h.d] = [0, h.n, h.note]; else if (P.sixDay(h)) x.part[h.d] = [3, h.n, h.note]; else if (P.half(h)) x.part[h.d] = [3, h.n, h.note];
      else add(h.d, h.n, /^(not in|Vishu)/.test(h.note) ? h.note : "");
    }
    for (const h of l.restricted) if (inside(h.d) && !/ only$|employees|followers|province|district|region/.test(h.note || "")) (x.opt[h.d] = x.opt[h.d] || []).push(h.n);
  }
  for (const a of banks.values()) if (!M.has(a.slug)) M.set(a.slug, { slug: a.slug, name: a.name, hi: a.hi, off: "", days: {}, part: {}, opt: {}, sat: [], known: [] });
  for (const x of M.values()) x.bank = banks.get(x.slug);
  return [...M.values()].sort((a, b) => (b.slug === "central") - (a.slug === "central") || a.name.localeCompare(b.name));
}
/** The page's data in one language. */
function dataFor(rows, lang, url, note, events = {}) {
  const n = [], m = [], put = (L, s) => { if (!L.includes(s)) L.push(s); return L.indexOf(s); }, nm = (s) => put(n, H.nm(s, lang)), map = (o, f) => Object.fromEntries(Object.keys(o).sort().map((d) => [d, f(o[d])])), uniq = (L) => [...new Set(L)];
  const a = rows.map((r) => { const b = r.bank, far = Object.fromEntries(Object.entries(b ? b.days : {}).filter(([d]) => d <= new Date(Date.parse(rows.from + "T00:00:00Z") + AHEAD * 864e5).toISOString().slice(0, 10)));
    return [r.slug === "central" ? (lang === "hi" ? "केंद्र सरकार (दिल्ली)" : "Central government (Delhi)") : lang === "hi" ? r.hi : r.name, url(r), r.off, map(r.days, ([L, w]) => { const s = put(n, uniq(L.map((x) => H.nm(x, lang))).join(" / ")); return w ? [s, put(m, note(w))] : s; }), map(r.part, ([c, x, w]) => [c, nm(x), put(m, note(w))]), Object.fromEntries(Object.entries(map(r.opt, (L) => uniq(L.filter((x) => lang !== "hi" || !/[A-Za-z]/.test(H.nm(x, lang))).map(nm)))).filter(([, L]) => L.length)),
      map(far, nm), map(b ? b.part : {}, ([x, w]) => [nm(x), w]), r.known.join(" "), b ? b.known.join(" ") : "", r.slug, r.sat]; });
  return { a, e: Object.fromEntries(uniq(rows.flatMap((r) => Object.keys(r.days))).filter((d) => events[d]).sort().map((d) => [d, nm(events[d])])), n, m };
}

/** Which Saturdays the offices of each list have off, as the orders say it. */
function saturdays(rows, t, and, link) {
  const names = (k) => and(rows.filter((r) => r.off === k).map(link)), R = [["all", t("Every Saturday", "हर शनिवार")], ["24", t("Second and fourth Saturday", "दूसरा और चौथा शनिवार")], ["2", t("Second Saturday only", "केवल दूसरा शनिवार")], ["mix", t("Every Saturday for offices with a five-day week, none for the others", "पांच दिन के सप्ताह वाले दफ़्तरों में हर शनिवार, बाकी में नहीं")]];
  return `<ul>${R.filter(([k]) => rows.some((r) => r.off === k)).map(([k, s]) => `<li><b>${s}:</b> ${names(k)}</li>`).join("")}</ul>`;
}

/** ctx: what holiday-pages.js got; years: its prepared years; P: its helpers. */
function build(ctx, years, P) {
  const { esc, IST_DATE, adSlot, ogImage = () => undefined } = ctx, X = require("./parts.js")(ctx), rbi = H.loadRBI(), rows = rowsOf(years, rbi, IST_DATE, P), pages = [], events = Object.assign({}, ...years.map((o) => o.events)); rows.from = IST_DATE;
  const cur = years.find((o) => String(o.year) === IST_DATE.slice(0, 4)) || years[0], Y = cur.year;
  for (const lang of ["en", "hi"]) {
    const K = P.kit(lang), { t } = K, W = WORDS[lang], url = (r) => r.list ? P.urlOf(r.list, lang === "hi" && r.list.rulesHi ? "hi" : "en") : "", D = dataFor(rows, lang, url, (s) => t(s, P.noteHi(s)), events), S = daySay(D, W, IST_DATE), rel = `${lang === "hi" ? "hi/" : ""}holiday-today/`;
    const DB = { a: D.a.filter((a) => a[9]).map((a) => [a[0], "", a[6], a[7], a[9]]), n: D.n }, WB = B.WORDS[lang], SB = B.bankSay(DB, WB, IST_DATE), M = H.MONTHS[lang][Number(IST_DATE.slice(5, 7)) - 1], y = IST_DATE.slice(0, 4);
    const faq = [
      { q: t("Is today a holiday?", "आज छुट्टी है क्या?"), a: S.today },
      { q: t("Is tomorrow a holiday?", "कल किस चीज़ की छुट्टी है?"), a: S.tomorrow },
      { q: t("Is there school tomorrow?", "कल स्कूल की छुट्टी है या नहीं?"), a: S.school },
      { q: t("Are banks open tomorrow?", "कल बैंक खुला है या बंद?"), a: SB.tomorrow },
      { q: t("When is the next government holiday?", "अगली सरकारी छुट्टी कब है?"), a: S.next },
      { q: t("Is this Saturday a holiday for government offices?", "क्या इस शनिवार सरकारी दफ़्तर बंद हैं?"), a: S.sat },
      ...(lang === "en" ? [{ q: "Kal chhutti hai kya?", a: S.hing }] : []),
      { q: t("What is an optional or restricted holiday?", "ऐच्छिक या निर्बंधित अवकाश क्या होता है?"), a: t("The office stays open, but an employee may take the day off from a list, usually two or three days a year. Schools and banks do not close on it.", "इस दिन दफ़्तर खुला रहता है, लेकिन कर्मचारी सूची में से चुनकर छुट्टी ले सकता है, आमतौर पर साल में दो या तीन दिन। इस दिन स्कूल और बैंक बंद नहीं होते।") },
      { q: t("Why is it a holiday in one state and not in another?", "एक राज्य में छुट्टी है और दूसरे में नहीं, ऐसा क्यों?"), a: t("Each state government issues its own list every year. Only 26 January, 15 August and 2 October are national holidays; the rest differ, and for some festivals even the date differs.", "हर राज्य सरकार हर साल अपनी सूची जारी करती है। केवल 26 जनवरी, 15 अगस्त और 2 अक्टूबर राष्ट्रीय अवकाश हैं। बाकी छुट्टियां अलग-अलग होती हैं, और कुछ त्योहारों की तारीख भी अलग होती है।") }];
    const label = (a) => (a[10] === "central" ? a[0] : a[0]), root = `${K.base}${Y}/`;
    pages.push(X.page({ lang, rel, twin: lang === "hi" ? "holiday-today/" : "hi/holiday-today/", published: "2026-12-26", modified: IST_DATE, image: ogImage("og/holidays/holiday-today.png"), faq, lede: S.lede,
      trail: [[t("Home", "होम"), lang === "hi" ? "/hi/" : "/"], [t("Holidays", "छुट्टियां"), root], [t("Holiday today?", "आज छुट्टी है?"), `/${rel}`]],
      h1: t("Is Today a Holiday? And Tomorrow?", "आज और कल छुट्टी है या नहीं?"), title: t(`Is Tomorrow a Holiday? Today and Tomorrow, State-wise, ${M} ${y}`, `कल छुट्टी है या नहीं? आज और कल की छुट्टी, राज्यवार, ${M} ${y}`),
      desc: t("Is today or tomorrow a government holiday in your state? Offices, banks and schools for all states, which Saturdays are off, and the next holidays.", "आज या कल आपके राज्य में सरकारी छुट्टी है या नहीं? सभी राज्यों के दफ़्तर, बैंक और स्कूल, कौन-से शनिवार छुट्टी है और अगली छुट्टियां कब हैं।"),
      body: [
        `<div class="tool bank-now"><label>${t("Your state", "आपका राज्य")}<select id="hs"><option value="">${t("All India", "पूरा भारत")}</option>${D.a.map((a) => `<option value="${a[10]}">${esc(label(a))}</option>`).join("")}</select></label><div class="result" id="hr" aria-live="polite">${S.state(-1)}</div></div>`,
        X.sect(t("The next seven days", "अगले सात दिन"), `<div class="table-wrap"><table class="hol now"><thead><tr><th>${t("Date", "तारीख")}</th><th>${t("Government offices", "सरकारी दफ़्तर")}</th><th>${t("Banks", "बैंक")}</th></tr></thead><tbody id="hw">${S.week}</tbody></table></div>`, "week"),
        adSlot(lang === "hi" ? "hi-guide-inline" : "guide-inline"),
        X.sect(t("Today and tomorrow by state", "राज्यवार: आज और कल"), `<p>${t("State government offices. Banks follow their own list:", "राज्य सरकार के दफ़्तर। बैंकों की सूची अलग है:")} <a href="${lang === "hi" ? "/hi" : ""}/bank-holiday-today/">${t("is the bank open today?", "आज बैंक खुला है या बंद?")}</a></p><div class="table-wrap"><table class="hol now st"><thead><tr><th>${t("State", "राज्य")}</th><th>${t("Today", "आज")}</th><th>${t("Tomorrow", "कल")}</th><th>${t("Next holiday", "अगली छुट्टी")}</th></tr></thead><tbody id="ht">${S.states}</tbody></table></div>`, "states"),
        X.sect(t("Next holidays in India", "भारत में अगली छुट्टियां"), `<div class="table-wrap"><table class="hol now"><thead><tr><th>${t("Date", "तारीख")}</th><th>${t("Holiday and states", "अवकाश और राज्य")}</th></tr></thead><tbody id="hn">${S.soon}</tbody></table></div>`, "next"),
        X.sect(t("Which Saturdays are government offices closed?", "सरकारी दफ़्तर किन शनिवारों को बंद रहते हैं?"), saturdays(rows, t, K.and, (r) => `<a href="${url(r)}">${esc(r.slug === "central" ? t("central government", "केंद्र सरकार") : t(r.name, r.hi))}</a>`)
          + `<p>${t("Banks are closed on the second and fourth Saturday in every state. The orders of Himachal Pradesh, Nagaland and Puducherry do not name the Saturdays; there we follow the usual practice.", "बैंक हर राज्य में दूसरे और चौथे शनिवार को बंद रहते हैं। हिमाचल प्रदेश, नागालैंड और पुदुचेरी के आदेश में शनिवार का उल्लेख नहीं है; वहां हमने प्रचलित नियम लिया है।")}</p>`, "sat"),
        X.sect(t("Schools", "स्कूल"), `<p>${t("Schools close on Sundays and, as a rule, on the state's public holidays. Vacations and optional days come from the education department. A district magistrate can also close schools at short notice, for example in a cold wave, a heat wave or heavy rain. Such orders are in no yearly list, so ask the school or look at the district's website.", "स्कूल रविवार को और आमतौर पर राज्य के सार्वजनिक अवकाश पर बंद रहते हैं। लंबी छुट्टियां शिक्षा विभाग तय करता है। शीतलहर, लू या भारी बारिश में ज़िलाधिकारी अचानक भी स्कूल बंद कर सकते हैं। ऐसे आदेश किसी सालाना सूची में नहीं होते, इसलिए स्कूल से पूछें या ज़िले की वेबसाइट देखें।")}</p>`, "school"),
      ],
      nav: `<section class="related">${X.chips(t("More", "और देखें"), [[root, t(`Government holidays ${Y}`, `सरकारी छुट्टियां ${Y}`)], [`${root}bank/`, t(`Bank holidays ${Y}`, `बैंक की छुट्टियां ${Y}`)], [`${root}festivals/`, t(`Festival dates ${Y}`, `त्योहारों की तारीखें ${Y}`)], ...(P.more ? P.more(lang) : []), ...(lang === "en" ? [[`/holidays/${Y}/long-weekends/`, `Long weekends ${Y}`]] : []), [`${lang === "hi" ? "/hi" : ""}/exam-calendar/`, t("Exam calendar", "परीक्षा कैलेंडर")]])}</section>
    <script>(function(){${daySay}${B.bankSay}var D=${X.inline(D)},W=${X.inline(W)},V=${X.inline(WB)},B="${IST_DATE}",T=new Date(Date.now()+198e5).toISOString().slice(0,10),S=daySay(D,W,T<B?B:T),$=function(i){return document.getElementById(i)},s=$("hs"),h;
      if(T>B){var b=bankSay({a:D.a.filter(function(a){return a[9]}).map(function(a){return[a[0],"",a[6],a[7],a[9]]}),n:D.n},V,T);document.querySelector(".lede").textContent=S.lede;$("hw").innerHTML=S.week;$("ht").innerHTML=S.states;$("hn").innerHTML=S.soon;[].slice.call(document.querySelectorAll(".faq-a"),0,${lang === "en" ? 7 : 6}).forEach(function(x,i){x.textContent=[S.today,S.tomorrow,S.school,b.tomorrow,S.next,S.sat,S.hing][i]})}
      try{h=decodeURIComponent(location.hash.slice(1));if(h&&$(h))h="";h=h||localStorage.getItem("nv_hol");if(h){s.value=h;if(s.selectedIndex<0)s.selectedIndex=0}}catch(e){}
      s.onchange=function(){$("hr").innerHTML=S.state(s.selectedIndex-1);try{localStorage.setItem("nv_hol",s.value)}catch(e){}};$("hr").innerHTML=S.state(s.selectedIndex-1)})()</script>`,
      source: t(`Source: the signed holiday orders of ${rows.filter((r) => r.off && r.slug !== "central").length} state and union territory governments and of the central government; each is linked on the page of its list. Bank days follow RBI's list, read on ${H.fmt(cur.rbiRead)}. A government can still change a day at short notice.`,
        `स्रोत: केंद्र और ${rows.filter((r) => r.off && r.slug !== "central").length} राज्य व केंद्र शासित प्रदेशों की सरकारों के अवकाश आदेश। हर आदेश का लिंक उसकी सूची के पेज पर है। बैंक की छुट्टियां आरबीआई की सूची के अनुसार हैं (${H.fmt(cur.rbiRead, "hi")} को पढ़ी गई)। सरकार किसी दिन को अचानक बदल भी सकती है।`) }));
  }
  return pages;
}

module.exports = { daySay, WORDS, AHEAD, rowsOf, dataFor, build };
