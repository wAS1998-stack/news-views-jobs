"use strict";
/* The holiday section, built from data/holidays/<year>.json (see holidays.js): no AI, no network, nothing guessed.
     /holidays/<year>/                 central government list, and the way into everything else
     /holidays/<year>/<state>/         one page per state order: list, calendar, long weekends, restricted and bank days
     /holidays/<year>/bank/            banks: "is it open on this date?", state lists, Saturdays
     /holidays/<year>/<month>/         one page per month: bank and government holidays by date and by state
     /holidays/<year>/long-weekends/   planner for every list (English only)
     /holidays/<year>/<festival>/      Holi, Eid, Diwali…: which government gives which day (festivals.js)
     /hi/holidays/<year>/…             Hindi, for the lists that have Hindi rules ("rulesHi"), the bank and month pages
   Every list also gets a one-page PDF, a phone calendar (.ics) and, in the Cloudflare build, a picture (og.js). */
const H = require("./holidays.js");
const { byDate, dow, dayOf, monOf, MONTHS, DAYS, SHORT, DSHORT, nm, nth, isOff, bankOff } = H;

const ABBR = { en: { "uttar-pradesh": "UP", "madhya-pradesh": "MP", "andhra-pradesh": "AP", chhattisgarh: "CG", "himachal-pradesh": "HP", "jammu-kashmir": "J&K" }, hi: { "uttar-pradesh": "यूपी", "madhya-pradesh": "एमपी" } };
const uniq = (a) => [...new Set(a)];
const plain = (n) => String(n).split(" / ").map((x) => x.replace(/ \([^)]*\)/g, "")).join(" / ");   // "Holi (second day)" inside brackets
// local: only for some districts, a region or some of the staff ("… only"); half: offices close early, so it is listed but is not a day off
const bankOnly = (h) => h.note === "banks", local = (h) => / only$/i.test(h.note), sixDay = (h) => /five-day/i.test(h.note), half = (h) => /^half-day/i.test(h.note);
const hiOf = (l) => !!l.rulesHi;
const UT = new Set(["delhi", "jammu-kashmir", "puducherry"]), an = (s) => (/^[AEIOU]/.test(s) ? "an " : "a ") + s;
const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const isoOf = (y, m, d) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const MSLUG = MONTHS.en.map((m) => m.toLowerCase());

/** Holidays of the whole state on which its offices close, for the planner: { iso: [names] }. */
const planDays = (l, sat, lang) => byDate(l.public.filter((h) => !bankOnly(h) && !local(h) && !half(h) && !(sat === "all" && sixDay(h))).map((h) => ({ d: h.d, n: nm(h.n, lang) })));
/** What the pages count, worked out once per year. rbi: RBI's list as it stands today; what it changed is applied to the bank days. */
function prepare(o, rbi) {
  if (!rbi || !rbi.now) rbi = H.loadRBI();                                       // also when called as years.map(prepare)
  const nameOf = (d) => o.events[d] || (o.events[d] = H.rbiName(rbi, d)), has = new Set();
  /** Applies RBI's changes to [[date, name]…]; keeps what changed in x.rbi for the pages to say so. */
  const follow = (x, days) => { has.add(x.slug); const c = H.rbiDiff(rbi, o.year, x.slug, days.map(([d]) => d)); if (!c.add.length && !c.drop.length && !c.part.length) return days;
    x.rbi = c; for (const [d] of c.part) nameOf(d); return [...days.filter(([d]) => !c.drop.includes(d)), ...c.add.map((d) => [d, nameOf(d)])].sort((a, b) => a[0].localeCompare(b[0])); };
  o.modified = [o.checked, (rbi.changed || {})[o.year] || ""].sort()[1];
  o.rbiRead = rbi.read ? new Date(Date.parse(rbi.read) + 198e5).toISOString().slice(0, 10) : o.banks.asOf;
  for (const l of o.lists) if (l.bank) { const was = new Set(l.bank), now = follow(l, l.bank.map((d) => [d, ""])); l.bank = now.map(([d]) => d); l.bankNames = { ...l.bankNames, ...Object.fromEntries(now.filter(([d]) => !was.has(d))) }; }
  for (const r of o.banks.regions) r.days = follow(r, r.days);
  // an RBI office none of our lists covers (Chandigarh, once RBI has filled it in)
  for (const [slug, [name, hi, office]] of Object.entries(H.AREAS)) { const days = (((rbi.now || {})[String(o.year)] || {})[office] || "").split(" ").filter(Boolean); if (!has.has(slug) && days.length >= 10) o.banks.regions.push({ slug, name, hi, office, days: days.map((d) => [`${o.year}-${d}`, nameOf(`${o.year}-${d}`)]) }); }
  for (const l of o.lists) {
    l.year = o.year;
    l.named = l.public.filter((h) => !bankOnly(h) && !half(h));
    l.whole = l.named.filter((h) => !local(h));                                 // what every office of the state gets
    l.optional = l.restrictedCount || l.restricted.length;                      // an order that counts a two-day festival once
    l.dates = uniq(l.whole.map((h) => h.d));
    l.week = l.dates.filter((d) => dow(d) > 0 && dow(d) < 6);
    l.sat = l.dates.filter((d) => dow(d) === 6 && !isOff(d, l.off));
    l.plan = H.hdPlan(o.year, planDays(l, l.off), l.off);
    l.free = l.plan.filter((b) => !b.leave.length);
    l.bankDays = (l.bank || []).map((d) => ({ d, n: (l.bankNames || {})[d] || l.public.filter((h) => h.d === d && !local(h)).map((h) => h.n).join(" / ") || o.events[d] }));
  }
  o.areas = [...o.lists.filter((l) => l.bank).map((l) => ({ slug: l.slug, name: l.name, hi: l.hi, office: l.office, days: l.bankDays, note: l.bankNote, list: l, rbi: l.rbi })),
    ...o.banks.regions.map((r) => ({ slug: r.slug, name: r.name, hi: r.hi, office: r.office, days: r.days.map(([d, n]) => ({ d, n })), rbi: r.rbi }))].sort((a, b) => a.name.localeCompare(b.name));
  for (const a of o.areas) a.extra = a.days.filter((x) => !bankOff(x.d));       // days closed besides the weekly off
  o.central = o.lists.find((l) => l.slug === "central");
  o.states = o.lists.filter((l) => l !== o.central);
  o.closedOn = (d) => o.areas.filter((a) => a.days.some((x) => x.d === d));
  return o;
}

/* Words and dates of one language. */
function kit(lang) {
  const t = (en, hi) => (lang === "hi" ? hi : en);
  const dn = (d) => `${dayOf(d)} ${MONTHS[lang][monOf(d)]}`, ds = (d) => `${dayOf(d)} ${SHORT[lang][monOf(d)]}`;
  const dl = (d) => `${DAYS[lang][dow(d)]}, ${dn(d)}`, dy = (d) => `${dl(d)} ${d.slice(0, 4)}`;
  const span = (a, b) => a === b ? dn(a) : monOf(a) === monOf(b) ? `${dayOf(a)}–${dn(b)}` : `${dn(a)} – ${dn(b)}`;
  const and = (a) => a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} ${t("and", "और")} ${a[a.length - 1]}`;
  const N = (n) => nm(n, lang), P = (x) => t(x.name, x.hi);
  /** "12, 15 and 26 January" for dates of one month, with the month named once. */
  const inMonths = (ds0) => and(Object.values(ds0.reduce((o, d) => { (o[monOf(d)] = o[monOf(d)] || []).push(d); return o; }, {})).map((x) => `${and(x.map(dayOf))} ${MONTHS[lang][monOf(x[0])]}`));
  return { lang, t, dn, ds, dl, dy, span, and, N, P, inMonths, base: lang === "hi" ? "/hi/holidays/" : "/holidays/" };
}
const saturdays = (y, m) => Array.from({ length: daysIn(y, m) }, (_, i) => isoOf(y, m, i + 1)).filter((d) => dow(d) === 6);
const WORKS = (K) => K.t("Yes. UPI, IMPS, NEFT and RTGS run on every day of the year, and so do ATMs, cards, net banking and mobile banking. Only branch work waits for the next working day: cheques, demand drafts, lockers and passbooks.",
  "हां। यूपीआई, आईएमपीएस, एनईएफटी और आरटीजीएस साल के हर दिन चलते हैं। एटीएम, कार्ड, नेट बैंकिंग और मोबाइल बैंकिंग भी चालू रहती है। केवल शाखा के काम अगले कामकाजी दिन होते हैं: चेक, डिमांड ड्राफ्ट, लॉकर और पासबुक।");
/** What RBI changed in a state's bank days after the order: "RBI added 17 June and removed 16 June". "" when nothing. */
const rbiTxt = (c, K) => { if (!c) return ""; const D = (L) => K.and(L.map(K.ds)), t = K.t;
  return [c.add.length && t(`added ${D(c.add)}`, `${D(c.add)} जोड़ा`), c.drop.length && t(`removed ${D(c.drop)}`, `${D(c.drop)} हटाया`), ...c.part.map(([d, o]) => t(`added ${K.ds(d)} for ${K.and(o)} only`, `${K.ds(d)} केवल ${K.and(o)} के लिए जोड़ा`))].filter(Boolean).join(t("; ", "; ")); };
const NOTE_HI = { "Itanagar Capital Complex only": "केवल ईटानगर राजधानी परिसर", "half-day, offices close from 1 pm": "आधा दिन, दफ़्तर दोपहर 1 बजे बंद", "Kashmir province only": "केवल कश्मीर प्रांत", "Kishtwar district only": "केवल किश्तवाड़ ज़िला", "tehsils Bhaderwah and Bhalla only": "केवल भद्रवाह और भल्ला तहसील", "Kishtwar, Doda and Ramban districts only": "केवल किश्तवाड़, डोडा और रामबन ज़िले", "Kodagu district only": "केवल कोडगु ज़िला",
  "Khasi Hills, Jaintia Hills and Ri-Bhoi districts only": "केवल खासी हिल्स, जयंतिया हिल्स और री-भोई ज़िले", "North Bengal districts only": "केवल उत्तर बंगाल के ज़िले", "Darjeeling and Kalimpong districts only": "केवल दार्जिलिंग और कालिम्पोंग ज़िले",
  "not for offices on a five-day week": "पांच दिन के सप्ताह वाले दफ़्तरों के लिए नहीं", "women employees only": "केवल महिला कर्मचारी", "Jammu province only": "केवल जम्मू प्रांत", "Jammu district only": "केवल जम्मू ज़िला",
  "State offices, state undertakings and local bodies; not banks": "राज्य के दफ़्तर, निगम और स्थानीय निकाय; बैंक नहीं", "date as printed in the order": "तारीख आदेश में इसी तरह छपी है", "date as printed in the list": "तारीख सूची में इसी तरह छपी है",
  "not in Mahe": "माहे में नहीं", "not in Mahe or Yanam": "माहे और यनम में नहीं", "Mahe region only": "केवल माहे क्षेत्र", "Yanam region only": "केवल यनम क्षेत्र", "Vishu in Mahe": "माहे में विशु", "not in Yanam": "यनम में नहीं", Mahe: "माहे", Yanam: "यनम", "Mahe and Yanam": "माहे और यनम",
  "Puducherry, Karaikal and Mahe": "पुदुचेरी, कराईकल और माहे", "Puducherry, Karaikal and Yanam": "पुदुचेरी, कराईकल और यनम", "Sikh employees": "सिख कर्मचारी", "followers of Guru Ravidas": "गुरु रविदास के अनुयायी",
  "the order prints 23 March with the weekday Monday; the bank order and the High Court calendar say Monday, 22 March": "आदेश में 23 मार्च के साथ सोमवार छपा है; बैंक आदेश और हाई कोर्ट के कैलेंडर में सोमवार, 22 मार्च है",
  "the order prints 16 June with the weekday Tuesday; the bank order says Tuesday, 15 June": "आदेश में 16 जून के साथ मंगलवार छपा है; बैंक आदेश में मंगलवार, 15 जून है",
  "the order prints 26 August with the weekday Wednesday; the High Court calendar says Wednesday, 25 August": "आदेश में 26 अगस्त के साथ बुधवार छपा है; हाई कोर्ट के कैलेंडर में बुधवार, 25 अगस्त है" };
/* The word each order uses for its optional holidays. */
const OPTIONAL = new Set(["bihar", "rajasthan", "gujarat", "odisha", "andhra-pradesh", "telangana", "madhya-pradesh", "chhattisgarh"]);
const OPTIONAL_HI = { central: "प्रतिबंधित", haryana: "प्रतिबंधित", "himachal-pradesh": "प्रतिबंधित", "uttar-pradesh": "निर्बंधित", uttarakhand: "निर्बंधित" };
/** Holidays that are not for every office, in words: "2 more for women employees only". */
const localTxt = (l, K) => { const L = l.named.filter(local), notes = uniq(L.map((h) => h.note)); if (!L.length) return "";
  if (K.lang === "hi") return `, और ${L.length} ${notes.join() === "women employees only" ? "केवल महिला कर्मचारियों के लिए" : "केवल कुछ जिलों के लिए"}`;
  return ` for all offices and ${L.length} more for ${notes.length === 1 ? (/^[A-Z][^,]*district only$/.test(notes[0]) ? notes[0] : notes[0].replace(/^(Khasi|Itanagar)/, "the $1")) : notes.every((x) => /region/.test(x)) ? "one region only" : notes.every((x) => /districts? only/.test(x)) ? "some districts only" : "some districts or regions only"}`; };
/** What goes on the PDF and into the phone calendar: the days that count everywhere in the state. */
const forAll = (l) => l.public.filter((h) => !bankOnly(h) && !local(h)).map((h) => half(h) ? { ...h, n: `${h.n} (half-day)` } : h);
const pdfFile = (l) => `holidays/${l.year}/${l.slug === "central" ? "central-government" : l.slug + "-government"}-holidays-${l.year}.pdf`;
const pngFile = (l) => pdfFile(l).replace(/\.pdf$/, ".png").replace("-holidays-", "-holiday-calendar-");
const icsFile = (l, lang) => `${lang === "hi" ? "hi/" : ""}holidays/${l.year}/${l.slug}.ics`;
const urlOf = (l, lang) => `${lang === "hi" ? "/hi" : ""}/holidays/${l.year}/${l.slug === "central" ? "" : l.slug + "/"}`;

/** The A4 sheet of a list (PDF and picture). */
function sheetOf(l, site) {
  const K = kit("en"), rows = forAll(l), free = l.free.map((b) => [K.span(b.from, b.to).replace(/(\w{3})\w*/g, (m, a) => /^\d/.test(m) ? m : a), b.names.map((n) => n.split(" / ")[0]).join(", ").slice(0, 40)]);
  return H.sheet({ title: `${l.slug === "central" ? "Central Government" : l.name} Holidays ${l.year}`, sub: `${l.order}, ${H.fmt(l.issued)}`.slice(0, 110), year: l.year, pub: rows,
    breaks: free, breaksTitle: "Long weekends without leave", foot: [`Dates from the order named above. Festivals that depend on the moon can move; a later government order decides.`, `${site}${urlOf(l, "en")}   Restricted holidays, bank holidays and a phone calendar`] });
}

function build(ctx) {
  const { esc, SITE, IST_DATE, adSlot, ogImage = () => undefined, stateCounts = new Map() } = ctx;
  const years = H.load().map((o) => prepare(o));
  const out = { pages: [], files: [], years };
  out.home = out.stateLink = out.foot = () => "";
  if (!years.length) return out;
  const cur = currentOf(years, IST_DATE);
  out.current = cur;
  let FE = { pages: [], files: [], home: () => "", link: (y, n, lang, html) => html };
  try { FE = require("./festivals.js").build(ctx, years, HELP); } catch (e) { console.log("FESTIVAL PAGES SKIPPED: " + (e.stack || e.message)); }

  /* ---- Parts shared by the pages ---- */
  const X = require("./parts.js")(ctx), { facts, sect, table, tag, chips, inline } = X;
  const nav = (o, K, here) => {
    const root = `${K.base}${o.year}/`, S = K.lang === "hi" ? o.lists.filter(hiOf) : o.lists;
    return `<section class="related">${sect(K.t(`All holiday lists for ${o.year}`, `${o.year} की छुट्टियों की सभी सूचियां`),
      chips(K.t("Lists", "सूचियां"), [...S.map((l) => [urlOf(l, K.lang), l.slug === "central" ? K.t("Central government", "केंद्र सरकार") : K.P(l), here === l.slug]), [`${root}bank/`, K.t("Banks", "बैंक"), here === "bank"], [`${K.lang === "hi" ? "/hi" : ""}/holiday-today/`, K.t("Holiday tomorrow?", "कल छुट्टी है?")], ...(FE.pages.length ? [[`${root}festivals/`, K.t("Festivals", "त्योहार")]] : []), [`${K.lang === "hi" ? "/hi" : ""}/bank-holiday-today/`, K.t("Bank open today?", "आज बैंक खुला है?")], ...MK.chips(K.lang).slice(0, 1).map(([u]) => [u, K.t("Stock market", "शेयर बाजार")]),
        ...(K.lang === "hi" ? [[`/holidays/${o.year}/`, "बाकी राज्य (अंग्रेज़ी में)"]] : [[`${root}long-weekends/`, "Long weekends", here === "long-weekends"]])])
      + chips(K.t("Months", "महीने"), MSLUG.map((s, m) => [`${root}${s}/`, MONTHS[K.lang][m], here === s])))}</section>`;
  };
  const page = (o, K, p) => {
    const rel = `${K.lang === "hi" ? "hi/" : ""}holidays/${o.year}/${p.slug ? p.slug + "/" : ""}`;
    out.pages.push(X.page({ ...p, lang: K.lang, rel, twin: p.twin ? (K.lang === "hi" ? rel.slice(3) : "hi/" + rel) : "", nav: nav(o, K, p.slug || "central"), image: ogImage(`og/holidays/${o.year}-${p.slug || "central"}.png`), modified: p.modified || o.checked,
      trail: [[K.t("Home", "होम"), K.lang === "hi" ? "/hi/" : "/"], [K.t(`Holidays ${o.year}`, `छुट्टियां ${o.year}`), `${K.base}${o.year}/`], ...(p.slug ? [[p.crumb, `/${rel}`]] : [])] }));
  };
  const source = (o, K, l) => {
    const host = (l.source.match(/^https?:\/\/(?:www\.)?([^/]+)/) || [])[1] || "", official = /\.(gov|nic)\.in$/.test(host);
    return K.t(`Source: ${esc(l.order)}, ${H.fmt(l.issued)}, ${esc(l.by)}. <a href="${esc(l.source)}" rel="nofollow noopener" target="_blank">${official ? "Read the order" : `Copy of the signed order on ${esc(host)}`}</a>. Checked on ${H.fmt(o.checked)}. If the government changes a date later, its new order counts.`,
      `स्रोत: ${esc(l.byHi || l.by)}, ${esc(l.order)}, ${H.fmt(l.issued, "hi")}। <a href="${esc(l.source)}" rel="nofollow noopener" target="_blank">${official ? "आदेश पढ़ें" : `हस्ताक्षरित आदेश की प्रति (${esc(host)})`}</a>। ${H.fmt(o.checked, "hi")} को जांचा गया। सरकार बाद में तारीख बदले, तो नया आदेश मान्य होगा।`);
  };
  /** A year or a month as small calendars. mark(iso) gives the class of a day and what it is. */
  const grid = (K, y, months, mark, big) => `<div class="cal-year${big ? " cal-big" : ""}" aria-hidden="true">${months.map((m) => {
    const lead = new Date(Date.UTC(y, m, 1)).getUTCDay();
    return `<div class="cal-m"><p>${MONTHS[K.lang][m]}</p><div class="cal-d">${DAYS[K.lang].map((d) => `<b>${K.lang === "hi" ? ({ "गुरुवार": "गु" }[d] || d.slice(0, d.startsWith("सो") || d.startsWith("मं") || d.startsWith("बु") || d.startsWith("शु") ? 2 : 1)) : d[0]}</b>`).join("")}${
      Array.from({ length: daysIn(y, m) }, (_, i) => { const d = isoOf(y, m, i + 1), [c, why] = mark(d) || []; return `<i${i ? "" : lead ? ` style="grid-column-start:${lead + 1}"` : ""}${c ? ` class="${c}"` : dow(d) === 0 ? ` class="s"` : ""}${why ? ` title="${esc(why)}"` : ""}>${i + 1}</i>`; }).join("")}</div></div>`; }).join("")}</div>`;
  let MK = { pages: [], files: [], chips: () => [], home: () => "" };
  try { MK = require("./market.js").build(ctx, { kit, grid, years }); } catch (e) { console.log("STOCK MARKET PAGES SKIPPED: " + (e.stack || e.message)); }
  const SATS = (K) => [["all", K.t("Saturday and Sunday", "शनिवार और रविवार")], ["24", K.t("Sunday, 2nd and 4th Saturday", "रविवार, दूसरा और चौथा शनिवार")], ["2", K.t("Sunday and 2nd Saturday", "रविवार और दूसरा शनिवार")], ["none", K.t("Sunday only", "केवल रविवार")]];
  /** The long-weekend planner. L: the lists the reader can choose (one, or all of them). */
  const planner = (o, K, L) => {
    const W = H.WORDS[K.lang], l0 = L[0], one = L.length === 1;
    const D = Object.fromEntries(L.map((l) => [l.slug, [l.off, planDays(l, "none", K.lang), uniq(l.public.filter(sixDay).map((h) => h.d))]]));
    return `<div class="tool hol-plan"><div class="tool-grid">${one ? "" : `<label>Holiday list<select id="hl">${L.map((l) => `<option value="${l.slug}">${esc(l.slug === "central" ? "Central government" : l.name)}</option>`).join("")}</select></label>`}<label>${K.t("Your weekly off", "आपका साप्ताहिक अवकाश")}<select id="hw">${SATS(K).map(([v, s]) => `<option value="${v}"${v === l0.off ? " selected" : ""}>${s}</option>`).join("")}</select></label></div>
      <div id="hp">${H.hdTable(H.hdPlan(o.year, planDays(l0, l0.off, K.lang), l0.off), W)}</div></div>
    <script>(function(){${H.hdPlan}${H.hdTable}var Y=${o.year},D=${inline(D)},W=${inline(W)},w=document.getElementById("hw"),p=document.getElementById("hp"),h=document.getElementById("hl");
      function go(){var x=D[h?h.value:${inline(l0.slug)}],d={},k;for(k in x[1])if(w.value!=="all"||x[2].indexOf(k)<0)d[k]=x[1][k];p.innerHTML=hdTable(hdPlan(Y,d,w.value),W)}
      w.onchange=go;if(h)h.onchange=function(){w.value=D[h.value][0];go()}})()</script>`;
  };

  /* ---- A government list: central or one state ---- */
  const listPage = (o, l, lang) => {
    const K = kit(lang), { t, N } = K, Y = o.year, central = l.slug === "central", name = central ? t("Central government", "केंद्र सरकार") : K.P(l), ab = (ABBR[lang] || {})[l.slug];
    const n = l.whole.length, r = l.optional, bankSet = new Set(l.bank || []), bankWork = l.bankDays.filter((b) => !bankOff(b.d));
    const next = l.named.find((h) => h.d >= IST_DATE && !local(h)), five = l.off === "all";
    const rowOf = (h) => {
      const off = isOff(h.d, l.off), notes = [];
      if (bankOnly(h)) notes.push(t("banks only", "केवल बैंक")); else if (h.note && h.note !== "closed") notes.push(lang === "hi" ? NOTE_HI[h.note] || h.note : h.note);
      if (off) notes.push(t("weekly off", "साप्ताहिक अवकाश")); else if (l.bank && !bankSet.has(h.d) && !bankOff(h.d) && !bankOnly(h)) notes.push(t("banks open", "बैंक खुले"));
      if (H.MOON.test(h.n) && !/independence/i.test(h.n)) notes.push(t("depends on the moon", "चांद पर निर्भर"));
      return `<tr${off ? ` class="off"` : ""}><td>${K.ds(h.d)}</td><td>${DAYS[lang][dow(h.d)]}</td><td>${FE.link(Y, h.n, lang, esc(N(h.n)))}${notes.map(tag).join("")}</td></tr>`;
    };
    const heads = [t("Date", "तारीख"), t("Day", "दिन"), t("Holiday", "अवकाश")];
    const pubDays = planDays(l, "none"), resDays = byDate(l.restricted), bankOpen = l.bank ? l.week.concat(l.sat).filter((d) => !bankSet.has(d) && !bankOff(d)).sort() : [];
    const picks = H.optionalBreaks(Y, planDays(l, l.off), l.restricted.filter((h) => !h.note || /^date as printed/.test(h.note)), l.off);   // not those for one community or region
    const cw = new Set(o.central.week), sw = new Set(l.week), more = l.week.filter((d) => !cw.has(d)), less = o.central.week.filter((d) => !sw.has(d));
    const nameOn = (L, d) => uniq(L.named.filter((h) => h.d === d && !local(h)).map((h) => N(h.n))).join(" / ");
    const satTxt = l.sat.length ? t(` and ${l.sat.length} on a working Saturday`, ` और ${l.sat.length} काम वाले शनिवार को`) : "";
    const place = UT.has(l.slug) ? "territory" : "state", resWord = t(OPTIONAL.has(l.slug) ? "optional (restricted)" : "restricted", OPTIONAL_HI[l.slug] || "ऐच्छिक");
    const six = new Set(l.whole.filter(sixDay).map((h) => h.d)), five5 = six.size ? t(` (${l.week.length - l.week.filter((d) => six.has(d)).length} in offices with a five-day week)`, ` (पांच दिन के सप्ताह वाले दफ़्तरों में ${l.week.length - l.week.filter((d) => six.has(d)).length} दिन)`) : "";
    const bankTxt = bankWork.length ? t(` Banks in the ${place} close on ${bankWork.length} days besides Sundays and the second and fourth Saturdays.`, ` राज्य में बैंक रविवार और दूसरे-चौथे शनिवार के अलावा ${bankWork.length} दिन बंद रहेंगे।`) : "";
    const lede = central
      ? t(`The central government lists ${n} holidays for its Delhi offices in ${Y}, on ${l.dates.length} dates. ${l.week.length} of those dates fall between Monday and Friday. Every employee can also take any ${l.pick} of the ${r} restricted holidays.`,
        `केंद्र सरकार ने ${Y} में अपने दिल्ली के कार्यालयों के लिए ${n} छुट्टियां तय की हैं, जो ${l.dates.length} तारीखों पर पड़ती हैं। इनमें ${l.week.length} तारीखें सोमवार से शुक्रवार के बीच हैं। हर कर्मचारी ${r} प्रतिबंधित अवकाशों में से कोई भी ${l.pick} ले सकता है।`)
      : l.niOnly ? t(`The Delhi government has notified ${n} public holidays for ${Y}: ${l.week.length} between Monday and Friday, the rest on a Saturday or Sunday. Banks in Delhi close on the same days and on 1 April.`,
        `दिल्ली सरकार ने ${Y} के लिए ${n} सार्वजनिक अवकाश अधिसूचित किए हैं। इनमें ${l.week.length} सोमवार से शुक्रवार के बीच हैं, बाकी शनिवार या रविवार को। दिल्ली में बैंक इन्हीं दिनों और 1 अप्रैल को बंद रहेंगे।`)
      : t(`${l.name}'s order for ${Y} names ${n} holidays${localTxt(l, K)}. They give ${l.week.length} days off between Monday and Friday${five5}${satTxt}; the rest fall on a weekly off or share a date.${r && l.pick ? ` Employees may also take ${l.pick} of the ${r} ${resWord} holidays.` : ""}${bankTxt}`,
        `${l.hi} सरकार के ${Y} के आदेश में ${n} छुट्टियां हैं${localTxt(l, K)}। इनसे सोमवार से शुक्रवार के बीच ${l.week.length} दिन की छुट्टी मिलती है${five5}${satTxt ? "," + satTxt : ""}; बाकी साप्ताहिक अवकाश के दिन या एक ही तारीख पर हैं।${r && l.pick ? ` कर्मचारी ${r} ${resWord} अवकाशों में से ${l.pick} ले सकते हैं।` : ""}${bankTxt}`);
    const big = [[/^(thai )?pongal/i, t("Pongal", "पोंगल")], [/^ugadi/i, t("Ugadi", "उगादी")], [/^gudi/i, t("Gudi Padwa", "गुड़ी पड़वा")], [/^(ganesh|vinaya\w+) (ch|puja)|varasiddhi/i, t("Ganesh Chaturthi", "गणेश चतुर्थी")], [/(^| )onam\b|thiruvonam/i, t("Onam", "ओणम")], [/^holi\b|dhul|holi \(/i, t("Holi", "होली")], [/fitr|ramzan(?! \()/i, t("Eid-ul-Fitr", "ईद-उल-फितर")], [/janmashtami|ashtami \(|krishna (jayant|ashtami)/i, t("Janmashtami", "जन्माष्टमी")], [/dussehra|vijaya ?da/i, t("Dussehra", "दशहरा")], [/diwali|deepa/i, t("Diwali", "दिवाली")], [/chhath/i, t("Chhath Puja", "छठ पूजा")]]
      .map(([re, w]) => { const f = l.named.filter((h) => re.test(h.n) && !/day before|jamat|last friday|second day of diwali|durga ashtami/i.test(h.n)), all = f.filter((h) => !local(h)), only = all.length ? "" : f.length ? ` (${f[0].note})` : "";
        return [w, uniq((all.length ? all : f.slice(0, 1)).map((h) => h.d)), only]; }).filter(([, d]) => d.length).sort((a, b) => a[1][0].localeCompare(b[1][0]));
    const faq = [
      { q: central ? t(`How many holidays do central government employees get in ${Y}?`, `${Y} में केंद्रीय कर्मचारियों को कितनी छुट्टियां मिलेंगी?`) : t(`How many government holidays does ${l.name} have in ${Y}?`, `${l.hi} में ${Y} में कितनी सरकारी छुट्टियां हैं?`), a: lede },
      big.length > 2 && { q: central ? t(`When are the main festival holidays in ${Y}?`, `${Y} में बड़े त्योहारों की छुट्टी कब है?`) : t(`When are ${K.and(big.slice(0, 4).map((x) => x[0]))} holidays in ${l.name} in ${Y}?`, `${l.hi} में ${Y} में ${K.and(big.slice(0, 4).map((x) => x[0]))} की छुट्टी कब है?`),
        a: big.map(([w, d, only]) => `${w}: ${d.length === 1 ? K.dl(d[0]) : K.inMonths(d)}${only}`).join(t(". ", "। ")) + t(".", "।") },
      l.bank && { q: t(`Are banks closed on every ${l.name} government holiday?`, `क्या ${l.hi} की हर सरकारी छुट्टी पर बैंक बंद रहते हैं?`),
        a: bankOpen.length ? t(`No. Banks stay open on ${bankOpen.length === 1 ? "one" : bankOpen.length} of the ${place}'s days off: ${K.inMonths(bankOpen)}.`, `नहीं। राज्य की ${bankOpen.length} छुट्टियों पर बैंक खुले रहते हैं: ${K.inMonths(bankOpen)}।`) + (bankSet.has(`${Y}-04-01`) ? t(" They close on 1 April for the yearly closing of accounts, when offices are open.", " 1 अप्रैल को वार्षिक लेखाबंदी के लिए बैंक बंद रहते हैं, जबकि दफ़्तर खुले रहते हैं।") : "")
          : t("Yes, on all of its working-day holidays.", "हां, कामकाजी दिनों में पड़ने वाली सभी छुट्टियों पर।") },
      r > 0 && l.pick > 0 && { q: central ? t("How many restricted holidays can I take?", "कितने प्रतिबंधित अवकाश ले सकते हैं?") : t(`How many ${resWord} holidays can ${an(l.name)} government employee take?`, `${l.hi} के सरकारी कर्मचारी कितने ${resWord} अवकाश ले सकते हैं?`),
        a: t(`Any ${l.pick} of the ${r} on the list${picks.length ? `. ${K.dl(picks[0].d)} (${plain(picks[0].names[0])}) is one that makes a break of ${picks[0].days} days` : ""}.`, `सूची के ${r} में से कोई भी ${l.pick}${picks.length ? `। जैसे ${K.dl(picks[0].d)} (${plain(N(picks[0].names[0]))}) लेने पर लगातार ${picks[0].days} दिन की छुट्टी बनती है` : ""}।`) },
      { q: t(`Which long weekends does ${Y} have${central ? "" : ` in ${l.name}`}?`, `${Y} में ${central ? "" : l.hi + " में "}कौन से लंबे वीकेंड हैं?`),
        a: l.free.length ? t(`Without any leave: ${K.and(l.free.map((b) => K.span(b.from, b.to)))}. This counts ${five ? "Saturday and Sunday" : l.off === "24" ? "Sundays and the second and fourth Saturdays" : "Sundays and second Saturdays"} as the weekly off.`,
          `बिना छुट्टी लिए: ${K.and(l.free.map((b) => K.span(b.from, b.to)))}। इसमें ${five ? "शनिवार और रविवार" : l.off === "24" ? "रविवार और दूसरा-चौथा शनिवार" : "रविवार और दूसरा शनिवार"} साप्ताहिक अवकाश माना गया है।`) : t("None without taking leave.", "छुट्टी लिए बिना कोई नहीं।") },
    ].filter(Boolean);
    const png = ogImage(pngFile(l));
    page(o, K, { slug: central ? "" : l.slug, crumb: name, twin: hiOf(l), basedOn: l.source, faq, lede, modified: l.rbi ? o.modified : o.checked,
      h1: central ? t(`Central Government Holidays ${Y}`, `केंद्र सरकार की छुट्टियां ${Y}`) : t(`${l.name}${ab ? ` (${ab})` : ""} Government Holidays ${Y}`, `${l.hi}${ab ? ` (${ab})` : ""} सरकारी छुट्टियां ${Y}`),
      title: central ? t(`Central Government Holidays ${Y}: List, PDF, Restricted Holidays`, `केंद्र सरकार की छुट्टियां ${Y}: सूची, PDF, प्रतिबंधित अवकाश`) : t(ab ? `${ab} Government Calendar ${Y} (${l.name}): Holiday List, PDF` : `${l.name} Government Calendar ${Y}: Holiday List and PDF`, `${ab || l.hi} सरकारी कैलेंडर ${Y}: छुट्टियों की सूची और PDF`),
      desc: central ? t(`All ${n} central government holidays of ${Y} with dates and days, the ${r} restricted holidays, ${l.free.length} long weekends, and the list as a PDF or phone calendar.`, `${Y} की सभी ${n} केंद्रीय छुट्टियां तारीख और दिन के साथ, ${r} प्रतिबंधित अवकाश, ${l.free.length} लंबे वीकेंड और PDF।`)
        : t(`${l.name} government holidays ${Y} with dates and days: ${n} public${r ? `, ${r} restricted` : ""}${l.bank ? ", bank holidays" : ""} and long weekends. PDF and phone calendar.`, `${l.hi} की ${Y} की ${n} सरकारी छुट्टियां तारीख और दिन के साथ${r ? `, ${r} ${resWord} अवकाश` : ""}, बैंक की छुट्टियां, लंबे वीकेंड और PDF।`),
      body: [
        facts([next && [t("Next holiday", "अगली छुट्टी"), `${esc(N(next.n))}<small>${K.dl(next.d)}</small>`], [t("Days off, Monday to Friday", "सोमवार–शुक्रवार के बीच"), `${l.week.length}`],
          [t("Long weekends", "लंबे वीकेंड"), `${l.free.length}<small>${t("without taking leave", "बिना छुट्टी लिए")}</small>`], r && l.pick > 0 && [t("Restricted holidays", `${resWord} अवकाश`), `${l.pick}<small>${t(`of ${r} to choose from`, `${r} में से चुनें`)}</small>`],
          l.bank && [t("Bank holidays", "बैंक की छुट्टियां"), `${bankWork.length}<small>${t("besides the weekly off", "साप्ताहिक अवकाश के अलावा")}</small>`]]),
        `<p class="cta-row"><a class="btn btn-primary" href="/${pdfFile(l)}" download>${t("Download PDF", "PDF डाउनलोड करें")}</a> <a class="btn btn-ghost" href="/${icsFile(l, lang)}">${t("Add to phone calendar", "फ़ोन कैलेंडर में जोड़ें")}</a></p>`,
        sect(t(`Holiday list ${Y}`, `छुट्टियों की सूची ${Y}`), table(heads, l.public.map(rowOf)), "list"),
        sect(t(`${Y} calendar with holidays`, `${Y} का कैलेंडर`), grid(K, Y, [...Array(12).keys()], (d) => pubDays[d] ? ["h", pubDays[d].map(N).join(", ")] : resDays[d] ? ["r", resDays[d].map(N).join(", ")] : null)
          + `<p class="tool-note"><i class="key h"></i> ${t("holiday", "अवकाश")}${r ? ` &nbsp; <i class="key r"></i> ${t("restricted holiday", `${resWord} अवकाश`)}` : ""}</p>`),
        adSlot(lang === "hi" ? "hi-guide-inline" : "guide-inline"),
        sect(t("Long weekends and where to take leave", "लंबे वीकेंड और छुट्टी कब लें"), planner(o, K, [l]), "long-weekends"),
        r ? sect(t(`Restricted holidays ${Y}`, `${resWord} अवकाश ${Y}`), (picks.length ? `<p>${t(`These give a break of three days or more when you take only the restricted day: ${K.and(picks.slice(0, 6).map((p) => `${K.dl(p.d)} (${esc(plain(p.names[0]))}, ${p.days} days)`))}.`,
          `केवल यह एक अवकाश लेने पर तीन या ज़्यादा दिन की छुट्टी बनती है: ${K.and(picks.slice(0, 6).map((p) => `${K.dl(p.d)} (${esc(plain(N(p.names[0])))}, ${p.days} दिन)`))}।`)}</p>` : "") + table(heads, l.restricted.map((h) => `<tr${isOff(h.d, l.off) ? ` class="off"` : ""}><td>${K.ds(h.d)}</td><td>${DAYS[lang][dow(h.d)]}</td><td>${esc(N(h.n))}${h.note ? tag(h.note) : ""}</td></tr>`)), "restricted") : "",
        l.bank ? sect(t(`Bank holidays in ${l.name} ${Y}`, `${l.hi} में बैंक की छुट्टियां ${Y}`), `<p>${t(`Banks close on these ${l.bankDays.length} days, on every Sunday, and on the second and fourth Saturday of each month.`, `इन ${l.bankDays.length} दिनों के अलावा बैंक हर रविवार और महीने के दूसरे और चौथे शनिवार को बंद रहते हैं।`)} <a href="${K.base}${Y}/bank/">${t("Check any date or state", "कोई भी तारीख या राज्य देखें")}</a>.</p>
          <ul class="hol-cols">${l.bankDays.map((b) => `<li><b>${K.ds(b.d)}</b> ${DSHORT[lang][dow(b.d)]}, ${esc(N(b.n))}</li>`).join("")}</ul>${l.rbi ? `<p class="tool-note">${t(`Changed by RBI after the state's order: ${esc(rbiTxt(l.rbi, K))}.`, `राज्य के आदेश के बाद आरबीआई का बदलाव: ${esc(rbiTxt(l.rbi, K))}।`)}</p>` : ""}${t(l.bankNote, l.bankNoteHi) ? `<p class="tool-note">${esc(t(l.bankNote, l.bankNoteHi))}</p>` : ""}${l.bankOrder && lang === "en" ? `<p class="tool-note">Bank order: ${esc(l.bankOrder)}.</p>` : ""}`, "banks") : "",
        central ? sect(t(`State holiday lists ${Y}`, `राज्यों की सूची ${Y}`), `<p>${t("State offices follow their own orders. The number of days off between Monday and Friday is the fairest way to compare them, because some orders also count festivals on Sundays.", "राज्यों के दफ़्तर अपने आदेश मानते हैं। तुलना के लिए सोमवार से शुक्रवार के बीच मिलने वाले दिन देखें, क्योंकि कुछ आदेश रविवार के त्योहार भी गिनते हैं।")}</p>`
          + table([t("State", "राज्य"), t("Named in the order", "आदेश में दर्ज"), t("Days off, Mon–Fri", "सोम–शुक्र"), t("Restricted", "ऐच्छिक")], o.states.map((s) => `<tr><td><a href="${urlOf(s, lang === "hi" && hiOf(s) ? "hi" : "en")}">${esc(K.P(s))}</a></td><td>${s.whole.length}</td><td>${s.week.length}</td><td>${s.optional ? (s.pick ? t(`${s.pick} of ${s.optional}`, `${s.optional} में से ${s.pick}`) : t(`${s.optional} listed`, `सूची में ${s.optional}`)) : "–"}</td></tr>`)), "states")
          : l.niOnly ? "" : sect(t("Compared with central government offices", "केंद्रीय कार्यालयों से अंतर"), `<p>${more.length ? t(`${l.name} closes on ${more.length} weekdays when central offices in Delhi work: `, `${l.hi} में ${more.length} ऐसे कामकाजी दिन छुट्टी है जब दिल्ली के केंद्रीय कार्यालय खुले रहते हैं: `) + more.map((d) => `${K.ds(d)} (${esc(plain(nameOn(l, d)))})`).join(", ") + t(".", "।") : ""}</p>
            ${less.length ? `<p>${t(`Central offices in Delhi close on these weekdays when the ${place}'s offices work: `, "दिल्ली के केंद्रीय कार्यालय इन दिनों बंद रहते हैं जब राज्य के दफ़्तर खुले हैं: ")}${less.map((d) => `${K.ds(d)} (${esc(plain(nameOn(o.central, d)))})`).join(", ")}${t(".", "।")}</p>` : ""}
            <p><a href="${urlOf(o.central, lang)}">${t(`Central government holidays ${Y}`, `केंद्र सरकार की छुट्टियां ${Y}`)}</a></p>`),
        sect(t("Rules in the order", "आदेश के नियम"), `<ul>${(lang === "hi" ? l.rulesHi : l.rules || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`),
        png ? `<figure class="hol-pic"><img src="${png}?v=${o.checked.replace(/-/g, "")}" width="1190" height="1684" loading="lazy" alt="${esc(`${central ? "Central" : l.name} government holiday calendar ${Y} with all holidays`)}"><figcaption>${t("Press and hold the picture to save or share it.", "तस्वीर सेव या शेयर करने के लिए उसे दबाकर रखें।")}</figcaption></figure>` : "",
        !central && stateCounts.get(l.slug) ? `<p class="hol-jobs"><a href="${lang === "hi" ? "/hi" : ""}/state/${l.slug}/">${t(`${stateCounts.get(l.slug)} open government jobs in ${l.name}`, `${l.hi} में ${stateCounts.get(l.slug)} सरकारी भर्तियां खुली हैं`)} &rarr;</a></p>` : "",
      ], source: source(o, K, l) });
  };

  /* ---- Banks ---- */
  const allBut = (o, K, A) => { const n = o.areas.length; if (A.length === n) return K.t("all states listed here", "यहां दिए गए सभी राज्य");
    if (n - A.length < A.length / 2) { const s = new Set(A); return K.t("all except ", "इन्हें छोड़कर सभी: ") + K.and(o.areas.filter((a) => !s.has(a)).map(K.P)); } return A.map(K.P).join(", "); };
  const bankPage = (o, lang) => {
    const K = kit(lang), { t, N } = K, Y = o.year, A = o.areas, by = [...A].sort((a, b) => a.extra.length - b.extra.length), lo = by[0], hi = by[by.length - 1];
    const all = Object.keys(o.events).filter((d) => o.closedOn(d).length >= A.length * 0.85), full = all.filter((d) => bankOff(d) || o.closedOn(d).length === A.length), apr = `${Y}-04-01`, aprOpen = A.filter((a) => !a.days.some((x) => x.d === apr));
    const names = uniq(A.flatMap((a) => a.days.map((x) => N(x.n)))), data = Object.fromEntries(A.map((a) => [a.slug, Object.fromEntries(a.days.map((x) => [x.d.slice(5), names.indexOf(N(x.n))]))]));
    const start = IST_DATE.startsWith(String(Y)) ? IST_DATE : `${Y}-01-01`;
    const changed = A.filter((a) => a.rbi), changes = () => changed.length ? `${t("Changes so far:", "अब तक के बदलाव:")} ${esc(changed.map((a) => `${K.P(a)}: ${rbiTxt(a.rbi, K)}`).join(". "))}${t(".", "।")}` : t("No change so far.", "अब तक कोई बदलाव नहीं।");
    const lede = t(`Banks close on every Sunday, on the second and fourth Saturday of each month, and on their state's own holidays. In ${Y} the state holidays add between ${lo.extra.length} days (${lo.name}) and ${hi.extra.length} days (${hi.name}).`,
      `बैंक हर रविवार, महीने के दूसरे और चौथे शनिवार और अपने राज्य की छुट्टियों पर बंद रहते हैं। ${Y} में राज्य की छुट्टियों से ${lo.extra.length} दिन (${lo.hi}) से लेकर ${hi.extra.length} दिन (${hi.hi}) तक और जुड़ते हैं।`);
    const faq = [
      { q: t(`How many bank holidays are there in ${Y}?`, `${Y} में बैंक कितने दिन बंद रहेंगे?`), a: lede },
      { q: t(`On which days are banks closed all over India in ${Y}?`, `${Y} में पूरे भारत में बैंक किन दिनों बंद रहेंगे?`), a: t(`In every state on this page: ${K.and(full.map((d) => `${K.dl(d)} (${N(o.events[d]).split(" / ")[0]})`))}, and on all Sundays and second and fourth Saturdays.`, `इस पेज के हर राज्य में: ${K.and(full.map((d) => `${K.dl(d)} (${N(o.events[d]).split(" / ")[0]})`))}, और सभी रविवार और दूसरे-चौथे शनिवार।`) },
      { q: t(`Are banks closed on all Saturdays in ${Y}?`, `क्या ${Y} में हर शनिवार बैंक बंद रहेंगे?`), a: t("No. Only the second and fourth Saturdays are holidays. Banks work on the first, third and fifth Saturday unless the state has a holiday that day. A five-day week for banks has been proposed but is not in force.", "नहीं। केवल दूसरा और चौथा शनिवार छुट्टी है। पहले, तीसरे और पांचवें शनिवार को बैंक खुलते हैं, जब तक राज्य में उस दिन छुट्टी न हो। बैंकों में पांच दिन के सप्ताह का प्रस्ताव है, पर वह लागू नहीं हुआ है।") },
      { q: t(`Is 1 April ${Y} a bank holiday?`, `क्या 1 अप्रैल ${Y} को बैंक बंद रहेंगे?`), a: t(`Yes, for customers, in most states: banks close their yearly accounts. They stay open in ${K.and(aprOpen.map(K.P))}.`, `हां, ज़्यादातर राज्यों में ग्राहकों के लिए बैंक बंद रहते हैं, क्योंकि वार्षिक लेखाबंदी होती है। ${K.and(aprOpen.map(K.P))} में बैंक खुले रहेंगे।`) },
      { q: t("Do UPI, NEFT and ATMs work on a bank holiday?", "बैंक की छुट्टी के दिन यूपीआई, एनईएफटी और एटीएम चलते हैं?"), a: WORKS(K) }];
    page(o, K, { slug: "bank", crumb: t("Bank holidays", "बैंक की छुट्टियां"), twin: true, modified: o.modified, basedOn: o.banks.source, faq, lede,
      h1: t(`Bank Holidays ${Y}: State-Wise List`, `बैंक की छुट्टियां ${Y}: राज्यवार सूची`), title: t(`Bank Holidays ${Y}: State-Wise List, Saturdays, Every Month`, `बैंक हॉलिडे ${Y}: राज्यवार सूची, शनिवार और हर महीने की छुट्टियां`),
      desc: t(`Bank holidays ${Y} for ${A.length} states and territories: check if your bank is open on any date, second and fourth Saturdays, 1 April closing and month-wise lists.`, `${A.length} राज्यों में ${Y} की बैंक छुट्टियां: किसी भी तारीख पर बैंक खुला है या बंद, दूसरा-चौथा शनिवार, 1 अप्रैल की बंदी और हर महीने की सूची।`),
      body: [
        `<div class="tool"><h2 class="tool-h">${t("Is the bank open that day?", "उस दिन बैंक खुला है या बंद?")}</h2><div class="tool-grid"><label>${t("State", "राज्य")}<select id="ba">${A.map((a) => `<option value="${a.slug}">${esc(K.P(a))}</option>`).join("")}</select></label><label>${t("Date", "तारीख")}<input type="date" id="bd" value="${start}"></label></div><div class="result" id="br" aria-live="polite"></div></div>
    <script>(function(){var D=${inline(data)},N=${inline(names)},DN=${inline(DAYS[lang])},Y="${Y}",a=document.getElementById("ba"),d=document.getElementById("bd"),r=document.getElementById("br"),T=new Date(Date.now()+198e5).toISOString().slice(0,10);
      if(T.slice(0,4)===Y)d.value=T;try{var s=localStorage.getItem("nv_bank");if(s&&D[s])a.value=s}catch(e){}
      function p(c,b,x){r.innerHTML='<p class="big '+c+'">'+b+"</p><p>"+x+"</p>"}
      function go(){var v=d.value;if(!v){r.innerHTML="";return}var w=new Date(v+"T00:00:00Z").getUTCDay(),n=Math.ceil(+v.slice(8)/7),h=v.slice(0,4)===Y?D[a.value][v.slice(5)]:undefined;try{localStorage.setItem("nv_bank",a.value)}catch(e){}
        if(h!==undefined)p("no",${inline(t("Closed", "बंद"))},DN[w]+": "+N[h].replace(/&/g,"&amp;")+".");else if(w===0)p("no",${inline(t("Closed", "बंद"))},${inline(t("Banks close on every Sunday.", "रविवार को सभी बैंक बंद रहते हैं।"))});
        else if(w===6&&n%2===0)p("no",${inline(t("Closed", "बंद"))},n===2?${inline(t("It is the second Saturday of the month.", "यह महीने का दूसरा शनिवार है।"))}:${inline(t("It is the fourth Saturday of the month.", "यह महीने का चौथा शनिवार है।"))});
        else if(v.slice(0,4)!==Y)p("",${inline(t("Not in this list", "इस सूची में नहीं"))},${inline(t(`This page covers ${Y}. It is not a Sunday or a second or fourth Saturday, but check the state's holidays for that year.`, `इस पेज पर ${Y} की सूची है। यह रविवार या दूसरा-चौथा शनिवार नहीं है, पर उस साल की राज्य की छुट्टियां देख लें।`))});
        else p("ok",${inline(t("Open", "खुला"))},DN[w]+${inline(t(": no bank holiday in this state.", ": इस राज्य में बैंक की छुट्टी नहीं है।"))})}
      a.onchange=d.onchange=go;go()})()</script>`,
        sect(t("Days when banks close almost everywhere", "जिन दिनों लगभग हर राज्य में बैंक बंद रहेंगे"), table([t("Date", "तारीख"), t("Day", "दिन"), t("Holiday", "अवकाश"), t("Closed in", "कहां बंद")], all.map((d) => `<tr><td>${K.ds(d)}</td><td>${DAYS[lang][dow(d)]}</td><td>${FE.link(Y, o.events[d], lang, esc(N(o.events[d]).split(" / ")[0]))}</td><td>${bankOff(d) ? t(`everywhere: it is also the ${nth(d) === 2 ? "second" : "fourth"} Saturday`, `हर जगह: यह ${nth(d) === 2 ? "दूसरा" : "चौथा"} शनिवार भी है`) : esc(allBut(o, K, o.closedOn(d)))}</td></tr>`))),
        sect(t("Month by month", "महीने के हिसाब से"), table([t("Month", "महीना"), t("State holidays on", "राज्यों की छुट्टियां"), t("Second and fourth Saturday", "दूसरा और चौथा शनिवार")], MSLUG.map((s, m) => { const ds = Object.keys(o.events).filter((d) => monOf(d) === m && !bankOff(d) && o.closedOn(d).length);
          return `<tr><td><a href="${K.base}${Y}/${s}/">${MONTHS[lang][m]}</a></td><td>${ds.map(dayOf).join(", ") || "–"}</td><td>${saturdays(Y, m).filter((d) => nth(d) % 2 === 0).map(dayOf).join(t(" and ", " और "))}</td></tr>`; })) + `<p>${t("A date in this table is a holiday in at least one state, not in all. Open the month to see which.", "इस तालिका की तारीख कम से कम एक राज्य में छुट्टी है, हर राज्य में नहीं। कौन से राज्य में है, यह महीने के पेज पर देखें।")}</p>`),
        adSlot(lang === "hi" ? "hi-guide-inline" : "guide-inline"),
        sect(t("Bank holidays by state", "राज्यवार बैंक की छुट्टियां"), `<p>${t("The number is the days closed besides Sundays and the second and fourth Saturdays.", "संख्या रविवार और दूसरे-चौथे शनिवार के अलावा बंद रहने वाले दिनों की है।")}</p><div class="faq">${A.map((a) => `<details class="faq-item" id="${a.slug}"><summary>${esc(K.P(a))} (${a.extra.length})</summary><div class="faq-a">${a.list ? `<p><a href="${urlOf(a.list, lang === "hi" && hiOf(a.list) ? "hi" : "en")}">${t(`All ${esc(a.name)} government holidays`, `${esc(a.hi)} की सभी सरकारी छुट्टियां`)}</a></p>` : ""}<ul class="hol-cols">${a.days.map((x) => `<li><b>${K.ds(x.d)}</b> ${DSHORT[lang][dow(x.d)]}, ${esc(N(x.n))}</li>`).join("")}</ul></div></details>`).join("")}</div>`, "states"),
        sect(t("What works on a bank holiday", "बैंक की छुट्टी के दिन क्या चलता है"), `<p>${esc(WORKS(K).replace(/^(Yes\.|हां।) /, ""))}</p>`),
        sect(t("How we checked this list", "यह सूची कैसे जांची गई"), `<p>${t(`State lists come from the orders each government signs under the Negotiable Instruments Act. For Arunachal Pradesh, Mizoram, Sikkim and Tripura we used RBI's own list. ${o.banks.compared} states and territories are in both, and on ${H.fmt(o.banks.asOf)} we compared them date by date. On working days they differ in five of them. In Rajasthan (30 October) and Himachal Pradesh (18 October) we follow RBI, which has the extra day. The orders of Chhattisgarh, Jharkhand and Nagaland close banks on 1 April, which RBI's list does not show. Haryana, Madhya Pradesh and Puducherry come from the government's order alone. Punjab is missing because we have not found its signed bank order.</p><p>States add or move holidays during the year. This site reads RBI's list again several times a day and takes over what changed. Last read on ${H.fmt(o.rbiRead)}. ${changes("en")}`,
          `राज्यों की सूची उनके परक्राम्य लिखत अधिनियम (NI Act) के हस्ताक्षरित आदेशों से ली गई है। अरुणाचल प्रदेश, मिज़ोरम, सिक्किम और त्रिपुरा के लिए आरबीआई की सूची ली गई है। ${o.banks.compared} राज्य और केंद्र शासित प्रदेश दोनों में हैं और ${H.fmt(o.banks.asOf, "hi")} को उनका हर तारीख पर मिलान किया गया। कामकाजी दिनों में पांच जगह अंतर है। राजस्थान (30 अक्टूबर) और हिमाचल प्रदेश (18 अक्टूबर) में हमने आरबीआई की सूची मानी है, जिसमें एक दिन ज़्यादा है। छत्तीसगढ़, झारखंड और नागालैंड के आदेश 1 अप्रैल को बैंक बंद रखते हैं, जो आरबीआई की सूची में नहीं है। हरियाणा, मध्य प्रदेश और पुदुचेरी की सूची केवल सरकार के आदेश से है। पंजाब का हस्ताक्षरित बैंक आदेश नहीं मिला, इसलिए वह यहां नहीं है।</p><p>राज्य साल के बीच में भी छुट्टी जोड़ते या बदलते हैं। यह साइट दिन में कई बार आरबीआई की सूची पढ़ती है और बदलाव अपने आप ले लेती है। आखिरी बार ${H.fmt(o.rbiRead, "hi")} को पढ़ी गई। ${changes("hi")}`)}</p>`),
      ], source: t(`Source: <a href="${esc(o.banks.source)}" rel="nofollow noopener" target="_blank">RBI holiday list</a> and state orders. Checked on ${H.fmt(o.checked)}. States can still add or move a holiday; RBI updates its list when they do.`,
        `स्रोत: <a href="${esc(o.banks.source)}" rel="nofollow noopener" target="_blank">आरबीआई की छुट्टियों की सूची</a> और राज्यों के आदेश। ${H.fmt(o.checked, "hi")} को जांचा गया। राज्य बाद में भी छुट्टी जोड़ या बदल सकते हैं।`) });
  };

  /* ---- One month ---- */
  const monthPage = (o, m, lang) => {
    const K = kit(lang), { t, N } = K, Y = o.year, M = MONTHS[lang][m], A = o.areas, days = Array.from({ length: daysIn(Y, m) }, (_, i) => isoOf(Y, m, i + 1));
    const offices = (d) => o.lists.filter((l) => l.named.some((h) => h.d === d && !local(h))), sats = saturdays(Y, m), offSat = sats.filter((d) => nth(d) % 2 === 0), suns = days.filter((d) => dow(d) === 0);
    const rows = days.filter((d) => o.closedOn(d).length || offices(d).length), bank = rows.filter((d) => !bankOff(d) && o.closedOn(d).length);
    const total = (a) => days.filter((d) => bankOff(d) || a.days.some((x) => x.d === d)), by = [...A].sort((a, b) => total(b).length - total(a).length), top = by[0], low = by[by.length - 1];
    const first = (d) => N(o.events[d] || (offices(d)[0].named.find((h) => h.d === d) || {}).n || "").split(" / ").slice(0, 2).join(" / ");
    const offs = (d) => { const L = offices(d); if (!L.length) return t("none", "कहीं नहीं"); if (L.length === o.lists.length) return t("central and all listed states", "केंद्र और सूची के सभी राज्य");
      if (o.lists.length - L.length < L.length / 2) return t("all except ", "इन्हें छोड़कर सभी: ") + K.and(o.lists.filter((l) => !L.includes(l)).map((l) => l.slug === "central" ? t("central offices", "केंद्रीय कार्यालय") : K.P(l))); return L.map((l) => l.slug === "central" ? t("Central (Delhi)", "केंद्र (दिल्ली)") : K.P(l)).join(", "); };
    const lede = bank.length ? t(`In ${M} ${Y} banks close on ${suns.length} Sundays, on the second and fourth Saturday (${K.and(offSat.map(dayOf))} ${M}), and on state holidays that fall on ${bank.length} other date${bank.length === 1 ? "" : "s"}. ${top.name} has the most closed days, ${total(top).length} in all; ${low.name} has ${total(low).length}.`,
      `${M} ${Y} में बैंक ${suns.length} रविवार, दूसरे और चौथे शनिवार (${K.and(offSat.map(dayOf))} ${M}) और राज्यों की छुट्टियों पर बंद रहेंगे, जो ${bank.length} और तारीखों पर हैं। सबसे ज़्यादा ${total(top).length} दिन ${top.hi} में और सबसे कम ${total(low).length} दिन ${low.hi} में बैंक बंद रहेंगे।`)
      : t(`In ${M} ${Y} banks close only on ${suns.length} Sundays and on the second and fourth Saturday (${K.and(offSat.map(dayOf))} ${M}). No state on our list has a bank holiday on another day.`, `${M} ${Y} में बैंक केवल ${suns.length} रविवार और दूसरे-चौथे शनिवार (${K.and(offSat.map(dayOf))} ${M}) को बंद रहेंगे। सूची के किसी राज्य में किसी और दिन बैंक की छुट्टी नहीं है।`);
    const ask = uniq([...(m === 0 ? [`${Y}-01-01`] : []), ...[...bank].sort((a, b) => o.closedOn(b).length - o.closedOn(a).length).slice(0, 2)]).sort();
    const openSat = sats.filter((d) => nth(d) % 2 === 1);
    const faq = [
      { q: t(`How many days are banks closed in ${M} ${Y}?`, `${M} ${Y} में बैंक कितने दिन बंद रहेंगे?`), a: lede },
      ...ask.map((d) => { const C = o.closedOn(d), everywhere = C.length === A.length; return { q: t(`Is ${K.dn(d)} ${Y} a bank holiday?`, `क्या ${K.dn(d)} ${Y} को बैंक बंद रहेंगे?`),
        a: everywhere ? t(`Yes, in every state on our list, for ${first(d)}.`, `हां, सूची के हर राज्य में, ${first(d)} के कारण।`) : C.length > A.length / 2 ? t(`Yes, in most states, for ${first(d)}. Banks stay open in ${K.and(A.filter((a) => !C.includes(a)).map(K.P))}.`, `हां, ज़्यादातर राज्यों में, ${first(d)} के कारण। ${K.and(A.filter((a) => !C.includes(a)).map(K.P))} में बैंक खुले रहेंगे।`)
          : t(`Only in ${K.and(C.map(K.P))}. Banks in the other states on our list are open.`, `केवल ${K.and(C.map(K.P))} में। सूची के बाकी राज्यों में बैंक खुले रहेंगे।`) }; }),
      { q: t(`Which Saturdays are bank working days in ${M} ${Y}?`, `${M} ${Y} में किन शनिवारों को बैंक खुलेंगे?`), a: (() => { const ex = openSat.map((d) => [d, o.closedOn(d)]).filter(([, c]) => c.length);
        return t(`Saturday ${K.and(openSat.map(dayOf))} ${M} are working days${ex.length ? `, except in states with a holiday: ${ex.map(([d, c]) => `${K.dn(d)} in ${c.length > 8 ? `${c.length} states` : K.and(c.map(K.P))}`).join("; ")}` : ""}. Banks close on ${K.and(offSat.map(dayOf))} ${M}.`,
          `${K.and(openSat.map(dayOf))} ${M} को शनिवार के दिन बैंक खुले रहेंगे${ex.length ? `, सिवाय उन राज्यों के जहां छुट्टी है: ${ex.map(([d, c]) => `${K.dn(d)} को ${c.length > 8 ? `${c.length} राज्यों` : K.and(c.map(K.P))} में`).join("; ")}` : ""}। ${K.and(offSat.map(dayOf))} ${M} को बैंक बंद रहेंगे।`); })() },
      { q: t("Do UPI, NEFT and ATMs work on a bank holiday?", "बैंक की छुट्टी के दिन यूपीआई, एनईएफटी और एटीएम चलते हैं?"), a: WORKS(K) }];
    const gov = o.central.named.filter((h) => monOf(h.d) === m), free = o.central.free.filter((b) => monOf(b.from) === m || monOf(b.to) === m);
    page(o, K, { slug: MSLUG[m], crumb: M, twin: true, modified: o.modified, faq, lede, basedOn: o.banks.source,
      h1: t(`Bank and Government Holidays in ${M} ${Y}`, `${M} ${Y} में बैंक और सरकारी छुट्टियां`), title: t(`Bank Holidays in ${M} ${Y}: State-Wise Dates, Saturdays`, `${M} ${Y} में बैंक कब बंद रहेंगे: राज्यवार छुट्टियां`),
      desc: t(`${M} ${Y} bank holidays by state and date${bank.length ? `: ${bank.slice(0, 4).map((d) => `${dayOf(d)} ${SHORT.en[m]}`).join(", ")}${bank.length > 4 ? " and more" : ""}` : ""}. Closed Saturdays: ${offSat.map(dayOf).join(" and ")}. Government office holidays too.`,
        `${M} ${Y} में बैंक की छुट्टियां राज्य और तारीख के हिसाब से। बंद शनिवार: ${offSat.map(dayOf).join(" और ")}। केंद्र और राज्यों की सरकारी छुट्टियां भी।`),
      body: [
        grid(K, Y, [m], (d) => { const c = o.closedOn(d).length; return bankOff(d) ? [c > A.length / 2 ? "h" : "s", c ? first(d) : t("weekly off", "साप्ताहिक अवकाश")] : c > A.length / 2 ? ["h", first(d)] : c ? ["r", first(d)] : null; }, true)
          + `<p class="tool-note"><i class="key h"></i> ${t("holiday in most states", "ज़्यादातर राज्यों में छुट्टी")} &nbsp; <i class="key r"></i> ${t("holiday in some states", "कुछ राज्यों में छुट्टी")} &nbsp; <i class="key s"></i> ${t("banks closed everywhere (weekly off)", "हर जगह बैंक बंद (साप्ताहिक अवकाश)")}</p>`,
        rows.length ? sect(t(`Holidays in ${M} by date`, `${M} की छुट्टियां, तारीख के हिसाब से`), table([t("Date", "तारीख"), t("Holiday", "अवकाश"), t("Banks closed in", "बैंक कहां बंद"), t("Government offices closed in", "सरकारी दफ़्तर कहां बंद")], rows.map((d) => { const C = o.closedOn(d);
          return `<tr><td>${K.ds(d)}<small>${DSHORT[lang][dow(d)]}</small></td><td><b>${FE.link(Y, o.events[d] || (offices(d)[0].named.find((h) => h.d === d) || {}).n || "", lang, esc(first(d)))}</b></td><td data-l="${t("Banks closed", "बैंक बंद")}">${bankOff(d) ? t("all (weekly off)", "सभी (साप्ताहिक अवकाश)") : C.length ? esc(allBut(o, K, C)) : t("none", "कहीं नहीं")}</td><td data-l="${t("Offices closed", "दफ़्तर बंद")}">${esc(offs(d))}</td></tr>`; }), " stack"), "dates") : "",
        adSlot(lang === "hi" ? "hi-guide-inline" : "guide-inline"),
        sect(t(`Bank holidays in ${M} by state`, `${M} में बैंक की छुट्टियां, राज्य के हिसाब से`), table([t("State", "राज्य"), t("Closed on", "किन तारीखों को बंद"), t("Days closed in all", "कुल बंद दिन")], A.map((a) => { const x = a.extra.filter((b) => monOf(b.d) === m);
          return `<tr><td>${a.list ? `<a href="${urlOf(a.list, lang === "hi" && hiOf(a.list) ? "hi" : "en")}">${esc(K.P(a))}</a>` : `<a href="${K.base}${Y}/bank/#${a.slug}">${esc(K.P(a))}</a>`}</td><td>${x.length ? x.map((b) => `${dayOf(b.d)} (${esc(plain(N(b.n)).split(" / ")[0])})`).join(", ") : t("weekly off only", "केवल साप्ताहिक अवकाश")}</td><td>${total(a).length}</td></tr>`; }), " lv")
          + `<p>${t(`The total counts ${suns.length} Sundays and ${offSat.length} Saturdays as well.`, `कुल में ${suns.length} रविवार और ${offSat.length} शनिवार भी गिने गए हैं।`)} <a href="${K.base}${Y}/bank/">${t("Check if a bank is open on a date", "किसी तारीख पर बैंक खुला है या नहीं, देखें")}</a>.</p>`, "states"),
        sect(t(`Central government holidays in ${M}`, `${M} में केंद्र सरकार की छुट्टियां`), `<p>${gov.length ? t(`Central offices in Delhi close on ${K.and(gov.map((h) => `${K.dl(h.d)} (${esc(plain(h.n))})`))}.`, `दिल्ली के केंद्रीय कार्यालय इन दिनों बंद रहेंगे: ${K.and(gov.map((h) => `${K.dl(h.d)} (${esc(plain(N(h.n)))})`))}।`) : t("Central offices in Delhi have no holiday this month.", "इस महीने दिल्ली के केंद्रीय कार्यालयों में कोई छुट्टी नहीं है।")}${
          free.length ? t(` That gives a long weekend on ${K.and(free.map((b) => K.span(b.from, b.to)))}.`, ` इससे ${K.and(free.map((b) => K.span(b.from, b.to)))} का लंबा वीकेंड बनता है।`) : ""} <a href="${urlOf(o.central, lang)}">${t(`All central holidays ${Y}`, `${Y} की सभी केंद्रीय छुट्टियां`)}</a>.</p>`),
        `<p class="cta-row">${m ? `<a class="btn btn-ghost" href="${K.base}${Y}/${MSLUG[m - 1]}/">&larr; ${MONTHS[lang][m - 1]}</a>` : ""} ${m < 11 ? `<a class="btn btn-ghost" href="${K.base}${Y}/${MSLUG[m + 1]}/">${MONTHS[lang][m + 1]} &rarr;</a>` : ""}</p>`,
      ], source: t(`Source: <a href="${esc(o.banks.source)}" rel="nofollow noopener" target="_blank">RBI holiday list</a> and the signed state orders, checked on ${H.fmt(o.checked)}. Festivals that depend on the moon can move. Punjab is not in the bank columns.`,
        `स्रोत: <a href="${esc(o.banks.source)}" rel="nofollow noopener" target="_blank">आरबीआई की सूची</a> और राज्यों के हस्ताक्षरित आदेश, ${H.fmt(o.checked, "hi")} को जांचे गए। चांद पर निर्भर त्योहारों की तारीख बदल सकती है। बैंक वाले कॉलम में पंजाब शामिल नहीं है।`) });
  };

  /* ---- Long weekends for every list (English) ---- */
  const weekendsPage = (o) => {
    const K = kit("en"), Y = o.year, c = o.central, paid = c.plan.filter((b) => b.leave.length), best = [...paid].sort((a, b) => b.days / b.leave.length - a.days / a.leave.length || b.days - a.days), long = [...paid].sort((a, b) => b.days - a.days || a.leave.length - b.leave.length)[0];
    const lv = (b) => K.and(b.leave.map((d) => K.dl(d))), of = (l) => { const p = [...l.plan].filter((b) => b.leave.length === 1).sort((a, b) => b.days - a.days)[0]; return p; };
    const most = [...o.lists].sort((a, b) => b.free.length - a.free.length)[0];
    const lede = `With Saturday and Sunday off, the central government calendar gives ${c.free.length} long weekends in ${Y} without any leave: ${K.and(c.free.map((b) => K.span(b.from, b.to)))}. The longest break is ${K.span(long.from, long.to)}: ${long.days} days off for ${long.leave.length} days of leave.`;
    page(o, K, { slug: "long-weekends", crumb: "Long weekends", twin: false, lede, h1: `Long Weekends in ${Y}`, title: `Long Weekends ${Y} in India: Dates and Best Days to Take Leave`,
      desc: `Long weekends in ${Y} for central and state government holidays: ${c.free.map((b) => K.span(b.from, b.to)).slice(0, 3).join(", ")} and more. Choose your state and weekly off.`,
      faq: [{ q: `How many long weekends are there in ${Y}?`, a: `${c.free.length} on the central government calendar with Saturdays and Sundays off, without taking leave. State calendars give more: ${most.name} has ${most.free.length}.` },
        { q: `Which day of leave gives the longest break in ${Y}?`, a: `${lv(best[0])}: one day of leave gives ${best[0].days} days off, ${K.span(best[0].from, best[0].to)}.` },
        { q: `When is the longest break in ${Y}?`, a: `${K.span(long.from, long.to)} on the central calendar. Take leave on ${lv(long)} and you are off for ${long.days} days.` },
        { q: "Do these dates work for private companies?", a: "Only if your company follows the same holidays. Choose your state and weekly off, then compare the dates with your own holiday list before you book." }],
      body: [planner(o, K, o.lists), `<p class="tool-note">The holidays come from each government's signed order. Your office may follow a shorter list.</p>`,
        sect("Long weekends by state", `<p>Each row uses the weekly off of that state's offices: every Saturday in some states, only the second or the second and fourth in others.</p>` + table(["List", "Without leave", "Best single day of leave"], o.lists.map((l) => { const b = of(l);
          return `<tr><td><a href="${urlOf(l, "en")}">${esc(l.slug === "central" ? "Central government" : l.name)}</a></td><td>${l.free.length ? `<b>${l.free.length}</b>: ${l.free.map((x) => K.span(x.from, x.to).replace(/([A-Z][a-z]{2})[a-z]+/g, "$1")).join(", ")}` : "none"}</td><td>${b ? `${K.ds(b.leave[0])}: ${b.days} days, ${K.span(b.from, b.to).replace(/([A-Z][a-z]{2})[a-z]+/g, "$1")}` : "–"}</td></tr>`; }), " lv")),
        adSlot("guide-inline")],
      source: `Computed from the holiday orders linked on each list, checked on ${H.fmt(o.checked)}. Eid, Muharram and Id-e-Milad can move by a day with the moon.` });
  };

  for (const o of years) {
    for (const l of o.lists) {
      listPage(o, l, "en"); if (hiOf(l)) listPage(o, l, "hi");
      const rows = forAll(l);
      out.files.push([pdfFile(l), H.pdf(sheetOf(l, SITE.url.replace(/^https?:\/\//, "")), { title: `${l.slug === "central" ? "Central Government" : l.name} Holidays ${l.year}` })]);
      for (const lang of hiOf(l) ? ["en", "hi"] : ["en"]) { const K = kit(lang); out.files.push([icsFile(l, lang), H.ics(K.t(`${l.slug === "central" ? "Central government" : l.name} holidays ${l.year}`, `${l.hi} की छुट्टियां ${l.year}`), SITE.url + urlOf(l, lang), rows.map((h) => ({ d: h.d, n: K.N(h.n), id: h.n })), o.checked)]); }
    }
    for (const lang of ["en", "hi"]) { bankPage(o, lang); for (let m = 0; m < 12; m++) monthPage(o, m, lang); }
    weekendsPage(o);
  }
  out.pages.push(...require("./bank-today.js").build(ctx, years, { kit, urlOf, saturdays, WORKS, more: MK.chips }));
  out.pages.push(...require("./holiday-today.js").build(ctx, years, { kit, urlOf, local, half, sixDay, more: MK.chips, noteHi: (s) => NOTE_HI[s] || s }));
  try { out.pages.push(...require("./ramzan.js").build(ctx, years, { kit, urlOf }).pages); } catch (e) { console.log("RAMZAN PAGES SKIPPED: " + (e.stack || e.message)); }
  out.pages.push(...FE.pages, ...MK.pages); out.files.push(...FE.files, ...MK.files);

  /* ---- Links into the section from the rest of the site ---- */
  const today = String(cur.year) === IST_DATE.slice(0, 4) ? Number(IST_DATE.slice(5, 7)) - 1 : 0;
  const near = [today, today + 1].filter((m) => m < 12);
  out.home = (lang = "en") => { const K = kit(lang), Y = cur.year, root = `${K.base}${Y}/`, S = lang === "hi" ? cur.states.filter(hiOf) : cur.states;
    return `${FE.home(lang)}
  <section class="home-tools">
    <div class="hu-head"><h2 class="section-h">${K.t(`Holiday calendar ${Y}`, `छुट्टियों का कैलेंडर ${Y}`)}</h2><a class="backlink" href="${root}">${K.t("All lists", "सभी सूचियां")} &rarr;</a></div>
    <ul class="link-grid"><li><a href="${lang === "hi" ? "/hi" : ""}/holiday-today/">${K.t("Is tomorrow a holiday?", "कल छुट्टी है या नहीं?")}</a></li><li><a href="${lang === "hi" ? "/hi" : ""}/bank-holiday-today/">${K.t("Is the bank open today?", "आज बैंक खुला है या बंद?")}</a></li>${MK.chips(lang).map(([u, s]) => `<li><a href="${u}">${s}</a></li>`).join("")}<li><a href="${root}">${K.t("Central government holidays", "केंद्र सरकार की छुट्टियां")}</a></li><li><a href="${root}bank/">${K.t("Bank holidays, state-wise", "बैंक की छुट्टियां, राज्यवार")}</a></li>${near.map((m) => `<li><a href="${root}${MSLUG[m]}/">${K.t(`Bank holidays in ${MONTHS.en[m]}`, `${MONTHS.hi[m]} में बैंक की छुट्टियां`)}</a></li>`).join("")}${lang === "en" ? `<li><a href="${root}long-weekends/">Long weekends ${Y}</a></li>` : ""}${S.map((l) => `<li><a href="${urlOf(l, lang)}">${K.t(`${esc(ABBR.en[l.slug] || l.name)} holidays`, `${l.hi} की छुट्टियां`)}</a></li>`).join("")}</ul>
  </section>`; };
  out.stateLink = (slug, lang = "en") => { const K = kit(lang), l = cur.states.find((x) => x.slug === slug), a = cur.areas.find((x) => x.slug === slug), Y = cur.year;
    if (l && (lang === "en" || hiOf(l))) return `<p class="hol-jobs"><a href="${urlOf(l, lang)}">${K.t(`${l.name} government holidays ${Y}: list and PDF`, `${l.hi} की सरकारी छुट्टियां ${Y}: सूची और PDF`)} &rarr;</a></p>`;
    if (slug === "all-india") return `<p class="hol-jobs"><a href="${urlOf(cur.central, lang)}">${K.t(`Central government holidays ${Y}: list and PDF`, `केंद्र सरकार की छुट्टियां ${Y}: सूची और PDF`)} &rarr;</a></p>`;
    return a ? `<p class="hol-jobs"><a href="${K.base}${Y}/bank/#${slug}">${K.t(`Bank holidays in ${a.name} ${Y}`, `${a.hi} में बैंक की छुट्टियां ${Y}`)} &rarr;</a></p>` : ""; };
  const links = footLinks(IST_DATE);
  out.foot = () => links;
  return out;
}

const currentOf = (years, iso) => years.find((o) => String(o.year) === iso.slice(0, 4)) || years[0];
/** Footer links; the site's footer is written before the pages themselves are built. */
function footLinks(iso) {
  const o = currentOf(H.load(), iso), rz = require("./ramzan.js").linkFor(iso), mk = require("./market.js").links(iso);
  return o ? `${rz ? `
    <a href="${rz.url}">${rz.name}</a>` : ""}
    <a href="/holidays/${o.year}/">Government holidays ${o.year}</a>
    <a href="/holidays/${o.year}/bank/">Bank holidays ${o.year}</a>
    <a href="/holiday-today/">Is tomorrow a holiday?</a>
    <a href="/bank-holiday-today/">Is the bank open today?</a>${mk.map(([u, n]) => `
    <a href="${u}">${n}</a>`).join("")}
    <a href="/holidays/${o.year}/festivals/">Festival dates ${o.year}</a>
    <a href="/holidays/${o.year}/long-weekends/">Long weekends ${o.year}</a>` : "";
}

/** Pictures for og.js: the calendar sheet of every list, and a share image for every page. */
function images(site) {
  const L = [], years = H.load().map((o) => prepare(o));
  for (const o of years) {
    const card = (slug, title, facts, kicker = `Holiday calendar ${o.year}`) => L.push({ file: `og/holidays/${o.year}-${slug}.png`, kicker, title, facts });
    for (const l of o.lists) {
      L.push({ file: pngFile(l), svg: H.svg(sheetOf(l, site.replace(/^https?:\/\//, ""))) });
      card(l.slug, `${l.slug === "central" ? "Central" : l.name} Government Holidays ${o.year}`, [`${l.whole.length} holidays`, `${l.free.length} long weekends`, "PDF and calendar"]);
    }
    card("bank", `Bank Holidays ${o.year}: State-Wise List`, [`${o.areas.length} states and UTs`, "Check any date"], "Banks");
    if (o === years[0]) L.push({ file: "og/holidays/holiday-today.png", kicker: "Holidays", title: "Is Tomorrow a Holiday?", facts: ["Today and tomorrow", "Every state", "Offices and banks"] });
    if (o === years[0]) L.push({ file: "og/holidays/bank-today.png", kicker: "Banks", title: "Is the Bank Open Today?", facts: ["Today and tomorrow", "Every state", "RBI list"] });
    card("long-weekends", `Long Weekends ${o.year}`, ["Every state", "Best days to take leave"]);
    MONTHS.en.forEach((M, m) => { const n = Object.keys(o.events).filter((d) => monOf(d) === m && !bankOff(d) && o.closedOn(d).length).length; card(MSLUG[m], `Bank Holidays in ${M} ${o.year}`, [`State holidays on ${n} date${n === 1 ? "" : "s"}`, "State-wise list"], "Banks"); });
  }
  L.push(...require("./festivals.js").images(years, HELP), ...require("./ramzan.js").images(), ...require("./market.js").images(site));
  return L;
}
/* What festivals.js needs from here. */
const HELP = { kit, urlOf, hiOf, local, half, bankOnly, noteHi: NOTE_HI };
module.exports = { HELP, build, footLinks, images, prepare, kit, planDays, bankOff, isOff, pdfFile, pngFile, icsFile, urlOf };
