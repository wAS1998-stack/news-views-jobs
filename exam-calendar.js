"use strict";
/* Exam calendar (/exam-calendar/ and one page per exam body, Hindi under /hi/): on which day each government exam is held.
   data/exam-calendar.json holds the dates typed from the official calendars; exam-dates.js adds the exams our own notices
   and jobs give a date for, and moves a listed exam when a later notice names another day; watch-calendars.js adds the
   calendars that come out later (SSC 2027-28 …). Everything else (order, days left, weekday, same-day exams, questions,
   calendar files) is computed at each build. */
const fs = require("fs"), path = require("path"), H = require("./holidays.js"), E = require("./exam-dates.js"), LATER = require("./watch-calendars.js");
const { add } = E, FILE = path.join(__dirname, "data", "exam-calendar.json"), BORN = "2026-12-26";
const load = () => JSON.parse(fs.readFileSync(FILE, "utf8"));
const fit = (L) => L.reduce((s, x) => s && (s + " " + x).length > 158 ? s : s ? s + " " + x : x, "");                // as many whole sentences as a search result shows
const lean = (n) => n.replace(/ Exam(ination)?(?= \(|$| 2027$)/, "").replace(/ 2027(?=$| \()/, "");               // "Civil Services (Preliminary) Examination 2027" → "Civil Services (Preliminary)"
const uniq = (a) => [...new Set(a)], kebab = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), day = 864e5;
const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / day), inr = (n) => Number(n).toLocaleString("en-IN");
const KIND = { pet: ["Physical test", "शारीरिक परीक्षा"], skill: ["Skill test", "स्किल टेस्ट"], interview: ["Interview", "साक्षात्कार"], written: ["Written test", "लिखित परीक्षा"] };
const GROUPS = [["central", "Central and banks", "केंद्र और बैंक"], ["state", "State exams", "राज्यों की परीक्षाएं"], ["entrance", "Entrance tests", "प्रवेश परीक्षाएं"]];

/** One exam as the pages use it: days [[first, last]…] or months m [first, last]; `a` sorts, `z` = the last day. */
function shape(slug, b, r) {
  const x = { ...r, b: slug, days: [], h: r.h || "", key0: r.key ? 1 : 0 };
  if (r.d) x.days = r.d.split(",").map((p) => { const [a, z] = p.split(".."); return [a, z || a]; });
  if (x.days.length === 1 && r.len > 1 && r.len <= 3) x.days = [[x.days[0][0], add(x.days[0][0], r.len - 1)]];       // "3 days" from Friday = Friday to Sunday
  x.days = x.days.reduce((L, [a, z]) => { const p = L[L.length - 1]; if (p && add(p[1], 1) === a) p[1] = z; else L.push([a, z]); return L; }, []);
  if (r.m) { const [a, z] = r.m.split(".."); x.m = [a, z || a]; }
  x.a = x.days.length ? x.days[0][0] : x.m[0] + (/^\d/.test(r.wk || "") ? `-${String(Number(r.wk[0]) * 7).padStart(2, "0")}` : r.wk === "last" ? "-30" : "-32");
  x.z = x.days.length ? (r.len > 3 ? add(x.a, r.len * 2) : x.days[x.days.length - 1][1]) : x.m[1] + "-31";
  x.id = `${slug}:${kebab(r.n).slice(0, 60)}`; x.short = !r.from && x.days.length > 0 && !r.len ? x.days.reduce((n, [a, z]) => n + gap(a, z) + 1, 0) <= 3 : x.days.length > 0 && r.len <= 3;   // short: everybody sits on these days
  return x;
}
const over = (x, T) => x.z < T;
const STOP = new Set("recruitment exam examination main mains prelims preliminary cbt post posts various the and for of level services service test paper phase tier".split(" "));
const words = (s) => uniq(String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w.length > 1 && !STOP.has(w) && !/^20\d\d$/.test(w)));
const alike = (a, b) => { const A = words(a), B = words(b), n = A.filter((w) => B.includes(w)).length; return n / Math.max(1, Math.min(A.length, B.length)) >= 0.6; };
const meet = (p, q) => p.some(([a, z]) => q.some(([c, d]) => a <= d && c <= z));
const stage = (s) => /\bmains?\b|मुख्य/i.test(s) ? "main" : /\bpre(?:lims?|liminary)?\b|प्रारंभिक/i.test(s) ? "pre" : "";
const yearIn = (s) => (String(s).match(/\b20\d\d\b/) || [""])[0], step = (s) => { const m = String(s).match(/\b(?:tier|paper|phase|cbt)[\s-]*(1|2|i|ii)\b/i); return m ? (/^(1|i)$/i.test(m[1]) ? 1 : 2) : 0; };
/** Could this headline mean this row? Not when it names another year, tier or stage. */
const sameStep = (t, n) => (!stage(t) || !stage(n) || stage(t) === stage(n)) && (!step(t) || !step(n) || step(t) === step(n)) && (!yearIn(t) || !yearIn(n) || yearIn(t) === yearIn(n));
/** The name a notice gives an exam, without "Recruitment 2026 Notification Out". */
const tidy = (n) => { let t = String(n).replace(/\s*[-–—:|,(]*\s*\b(?:Recruitment|Notification|Short Notification|Online (?:Application|Correction)? ?Form|Vacancy Increased|Application Status|Various Posts?|Exam on)\b.*$/i, "").replace(/\s+20\d\d(?:-\d\d)?$/, "").replace(/^Railway RRB\b/, "RRB").replace(/^IIT GATE$/, "GATE").replace(/^India Seeds\b/, "NSC").trim(); return t.replace(/\bNDA\/ NA\b/, "NDA/NA"); };

/** Does a notice belong to this body? org = short and full name of the organisation; o / ot = what to look for there / at the start of the headline. */
const RX = {}, rx = (s) => RX[s] || (RX[s] = new RegExp(s, "i")), ofBody = (b, org, title) => rx(b.o).test(org) || rx(`^(?:${b.ot || b.o})`).test(title);

/** Official rows with later notices applied, plus the exams only a notice names. now: { today, updates, jobs }. */
function gather(D, now) {
  const T = now.today, rows = [], own = [], moved = [], N = E.noticeRows(now.updates, now.jobs, T), used = new Set();
  const bodyOf = (n) => Object.keys(D.bodies).find((k) => ofBody(D.bodies[k], n.org, n.t));
  for (const n of N) n.b = bodyOf(n) || "";
  for (const [slug, b] of Object.entries(D.bodies)) for (const r of b.rows) {
    let x = shape(slug, b, r); const mine = N.filter((n) => n.b === slug), on = (b.docs[r.doc || 0] || b.docs[0]).d || D.read;
    if (r.job) { const re = new RegExp(r.job, "i"), j = now.jobs.filter((v) => re.test(v.title) && String(v.published || "") > on).sort((p, q) => String(q.published).localeCompare(String(p.published)))[0]; if (j) { x.jobs = [j]; x.c = null; } }
    // a later notice names another day for this exam
    if (x.days.length && r.re && !r.k) {
      const re = new RegExp(r.re, "i"), late = mine.filter((n) => n.src === "updates" && n.on > on && re.test(n.t) && sameStep(n.t, r.n) && !meet(n.days, x.days) && Math.abs(gap(x.a, n.days[0][0])) <= 150).sort((p, q) => q.on.localeCompare(p.on))[0];
      const newest = mine.filter((n) => re.test(n.t) && n.on >= (late || {}).on && meet(n.days, x.days))[0];
      if (late && !newest && !b.rows.some((q) => q !== r && q.d && meet(shape(slug, b, q).days, late.days) && alike(q.n, late.t))) { const from = x.a; x = { ...shape(slug, b, { ...r, d: late.days.map(([a, z]) => a === z ? a : `${a}..${z}`).join(","), len: 0 }), was: from, up: late.id, byOn: late.on }; moved.push(`${slug}: ${r.n}: ${from} -> ${x.a} (${late.id})`); }
    }
    // the calendar gave only the month, a later notice gives the days
    if (!x.days.length && r.re && !r.k) {
      const re = new RegExp(r.re, "i"), mid = `${x.m[0]}-15`, late = mine.filter((n) => n.src === "updates" && n.on > on && re.test(n.t) && sameStep(n.t, r.n) && (!n.y || !yearIn(r.n) || n.y === yearIn(r.n)) && n.days[0][0] > n.on && gap(mid, n.days[0][0]) >= -75 && gap(mid, n.days[0][0]) <= 300).sort((p, q) => q.on.localeCompare(p.on))[0];
      if (late) { x = { ...shape(slug, b, { ...r, m: "", wk: "", d: late.days.map(([a, z]) => a === z ? a : `${a}..${z}`).join(",") }), plan: x.m, up: late.id, byOn: late.on, c: null }; used.add(late); for (const n of mine) if (re.test(n.t) && sameStep(n.t, r.n) && n.on <= late.on) used.add(n); }
    }
    const twin = b.rows.some((q) => q !== r && q.d && !q.k && meet(shape(slug, b, q).days, x.days));
    if (x.days.length && !r.k) for (const n of mine) if (meet(n.days, x.days)) { used.add(n); const fits = alike(n.t, r.n) || (r.re && new RegExp(r.re, "i").test(n.t)); if (n.src === "updates" && (fits || !twin) && (!x.up || (!r.up && !x.byOn && fits && n.on > (x.upOn || "")))) { x.up = n.id; x.upOn = n.on; } }
    if (x.days.length && r.re) for (const n of mine) if (new RegExp(r.re, "i").test(n.t) && (n.on <= on || meet(n.days, [[x.was || x.a, x.was || x.a]]))) used.add(n);                       // what the calendar or a later notice replaced
    x.on = [on, x.byOn, x.upOn].filter(Boolean).sort().pop();
    if (x.up && !now.updates.some((u) => u.id === x.up)) { const u = now.updates.find((v) => v.id.startsWith(x.up)); x.up = u ? u.id : ""; }
    if (x.days.length && x.short) x.jobs = now.jobs.filter((j) => j.exam_date === x.a && !j.notice_status && rx(b.o).test([j.org_short, j.organization].filter(Boolean).join(" "))).sort((p, q) => (Number(q.total_vacancies) || 0) - (Number(p.total_vacancies) || 0));
    rows.push(x);
  }
  // two rows of one body on the same day share the jobs of that day: keep those whose name fits
  for (const x of rows) if (x.jobs && x.jobs.length) { const twins = rows.filter((y) => y !== x && y.b === x.b && y.a === x.a && !y.k); x.jobs = (twins.length ? x.jobs.filter((j) => alike(j.title, x.n) && !twins.some((y) => alike(j.title, y.n))) : x.jobs).filter((j, i, A) => A.findIndex((q) => alike(q.title, j.title)) === i).slice(0, 3); }
  // exams no official calendar here lists
  for (const n of N.filter((v) => !v.over && !used.has(v) && !(v.b && v.src === "updates" && words(tidy(v.t)).length < 2)).sort((p, q) => (p.src === "jobs") - (q.src === "jobs") || q.on.localeCompare(p.on))) {
    const src = (n.src === "jobs" ? now.jobs : now.updates).find((v) => v.id === n.id) || {}; let t = tidy(n.t);
    if (words(t).length < 2) { const two = String(n.src === "jobs" ? src.post_name || "" : src.exam_name || "").split(/[,;(]/).map((v) => v.trim()), alt = two.length === 2 && two.every((v) => v.length > 3 && v.length < 26 && !/\)/.test(v)) ? two.join(" and ") : two[0]; if (alt.length < 4) continue; t = alike(alt, t) && alt.length > t.length ? tidy(alt) : `${t} ${tidy(alt)}`; }
    if (words(t).length < 2) continue;
    const org = String(src.organization || n.org || "").replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+,/g, ",").replace(/^(.{40,}?),.*$/, "$1").trim(), long = (d) => d.length > 1 || d[0][0] !== d[0][1];
    const twin = own.find((o) => meet(o.days, n.days) && (o.b === n.b || !o.b) && (alike(o.n, t) || (alike(o.org, org) && ((o.p && o.p === n.p) || (long(o.days) && JSON.stringify(o.days) === JSON.stringify(n.days))))));
    if (twin) { if (n.src === "jobs") { twin.jobs = [...(twin.jobs || []), src].slice(0, 2); twin.p = twin.p || n.p; } continue; }
    // the same exam under two dates: the newest notice wins
    if (own.some((o) => alike(o.n, t) && stage(o.n) === stage(t) && o.on >= n.on && (o.b === n.b))) continue;
    if (n.b && n.src === "jobs" && rows.some((r) => r.b === n.b && r.days.length && (alike(r.n, t) || (r.re && new RegExp(r.re, "i").test(t))))) continue;      // the official calendar knows better
    const x = shape(n.b || "", null, { n: t, d: n.days.map(([a, z]) => a === z ? a : `${a}..${z}`).join(","), ...(n.p ? { p: n.p } : {}), ...(n.from ? { from: 1 } : {}) });
    own.push({ ...x, own: 1, on: n.on, org, up: n.src === "updates" ? n.id : "", jobs: n.src === "jobs" ? [src] : [] });
  }
  return { rows: [...rows, ...own].sort((p, q) => p.a.localeCompare(q.a) || q.key0 - p.key0 || (q.p || 0) - (p.p || 0) || p.n.localeCompare(q.n)), moved };
}

/* ---- words ------------------------------------------------------------ */
/** "20–24 and 28 January 2027", "March 2027", "1st or 2nd week of February 2027". */
function when(x, K, short) {
  const { t } = K, MN = short ? H.SHORT[K.lang] : H.MONTHS[K.lang], mon = (ym) => MN[Number(ym.slice(5, 7)) - 1], yr = (d) => d.slice(0, 4);
  if (!x.days.length) {
    const [a, z] = x.m, base = a === z ? `${mon(a)} ${yr(a)}` : yr(a) === yr(z) ? `${mon(a)}${gap(a + "-01", z + "-01") > 40 ? t(" to ", " से ") : "–"}${mon(z)} ${yr(z)}` : `${mon(a)} ${yr(a)} – ${mon(z)} ${yr(z)}`, w = x.wk;
    if (!w) return base; const o = (n) => t(["", "1st", "2nd", "3rd", "4th"][n], ["", "पहला", "दूसरा", "तीसरा", "चौथा"][n]);
    return w === "last" ? t(`last week of ${base}`, `${base} का आखिरी सप्ताह`) : /-/.test(w) ? t(`${o(w[0])} or ${o(w[2])} week of ${base}`, `${base} का ${o(w[0])} या ${o(w[2])} सप्ताह`) : t(`${o(w)} week of ${base}`, `${base} का ${o(w)} सप्ताह`);
  }
  if (x.len > 3 || x.from) return t(`from ${H.dayOf(x.a)} ${mon(x.a)} ${yr(x.a)}`, `${H.dayOf(x.a)} ${mon(x.a)} ${yr(x.a)} से`);
  const out = []; let cur = null;
  for (const [a, z] of x.days) { if (a.slice(0, 7) === z.slice(0, 7)) { const s = a === z ? `${H.dayOf(a)}` : `${H.dayOf(a)}–${H.dayOf(z)}`; if (cur && cur.m === a.slice(0, 7)) cur.l.push(s); else out.push(cur = { m: a.slice(0, 7), l: [s] }); } else { out.push({ s: `${H.dayOf(a)} ${mon(a)}${yr(a) !== yr(z) ? " " + yr(a) : ""} – ${H.dayOf(z)} ${mon(z)}`, m: z.slice(0, 7) }); cur = null; } }
  return out.map((o, i) => { const s = o.s || `${K.and(o.l)} ${mon(o.m)}`, nx = out[i + 1]; return nx && yr(nx.m) === yr(o.m) ? s : `${s} ${yr(o.m)}`; }).join(", ");
}
const nameOf = (x, K) => K.t(x.n, x.h || x.n);
/** The name in a sentence or a small box. */
const brief = (x, K) => x.s ? K.t(x.s[0], x.s[1] || x.s[0]) : nameOf(x, K);
const WD = (x, K) => { if (x.days.length !== 1) return ""; const [a, z] = x.days[0], W = (d) => H.DAYS[K.lang][H.dow(d)], S = (d) => H.DSHORT[K.lang][H.dow(d)]; return a === z || x.len > 3 ? W(a) : gap(a, z) > 3 ? "" : K.t(`${S(a)} to ${S(z)}`, `${W(a)} से ${W(z)}`); };
/** "in 15 days" for the exam days d ("2027-01-20..2027-01-24,2027-01-28"); the page's own script writes it again for the
    visitor's date. Runs on its own in a browser. */
function leftSay(d, T, hi) {
  var P = d.split(",").map(function (p) { p = p.split(".."); return [p[0], p[1] || p[0]]; }).filter(function (p) { return p[1] >= T; })[0], n;
  if (!P) return hi ? "हो चुकी" : "over"; n = Math.round((Date.parse(P[0]) - Date.parse(T)) / 864e5);
  if (n < 0) return hi ? "चल रही है" : "going on"; if (!n) return hi ? "आज" : "today"; if (n === 1) return hi ? "कल" : "tomorrow"; return hi ? n + " दिन बाद" : "in " + n + " days";
}

/* ---- pages ------------------------------------------------------------ */
/** The ad stands after the first section below the download button, never next to the button; no section, no ad. */
const adAfter = (ad, list) => { const L = list.filter(Boolean); return L.length ? [L[0], ad, ...L.slice(1)] : []; };
function build(ctx, now) {
  const T = ctx.IST_DATE, D = LATER.apply(load(), now.watch || LATER.load(), { today: T, updates: now.updates, belongs: (b, u) => ofBody(b, [u.org_short, u.organization].filter(Boolean).join(" "), u.title) }), { esc, SITE, adSlot, ogImage = () => undefined } = ctx, X = require("./parts.js")(ctx), HP = require("./holiday-pages.js"), G = gather(D, { ...now, today: T });
  const Y = D.year, pages = [], files = [], B = D.bodies, slugs = Object.keys(B).filter((k) => !B[k].hub);
  const live = G.rows.filter((x) => !over(x, T)), written = (x) => !x.k || x.k === "written", of = (k) => G.rows.filter((x) => x.b === k), hiOf = (k) => !!B[k].hi;
  const url = (k, lang) => `${lang === "hi" && (!k || hiOf(k)) ? "/hi" : ""}/exam-calendar/${k ? k + "/" : ""}`, jobUrl = (j) => `/jobs/${j.id}/`;
  // everybody's exam days: date -> rows (only exams that everybody sits on that day)
  const at = {}; for (const x of live) if (x.short && written(x)) for (const [a, z] of x.days) for (let d = a; d <= z; d = add(d, 1)) (at[d] = at[d] || []).push(x);
  const inDays = (d, K) => `<small class="ec-in" data-d="${d}">${leftSay(d, T, K.lang === "hi")}</small>`, daysStr = (x) => x.len > 3 ? `${x.a}..${x.z}` : x.days.map(([a, z]) => a === z ? a : `${a}..${z}`).join(",");
  const left = (x, K) => x.days.length ? inDays(daysStr(x), K) : "";
  const label = (k, K) => K.t(...B[k].n), site = SITE.url.replace(/^https?:\/\//, "");
  const readOn = (k) => B[k].read || D.read, lastOn = (k) => [readOn(k), (B[k].newer || {}).on, ...D.pending.filter((p) => p.b === k && p.out).map((p) => p.out.on), ...of(k).filter((x) => x.byOn || x.own).map((x) => x.on), ...of(k).filter((x) => x.days.length && over(x, T)).map((x) => x.z)].filter((d) => d && d <= T).sort().pop();

  /** What stands under an exam's name. */
  const under = (x, K, hub) => {
    const { t } = K, L = [], S = [];
    if (hub) L.push(x.b && !B[x.b].hub ? `<a href="${url(x.b, K.lang)}">${esc(label(x.b, K))}</a>` : x.b || alike(x.org, x.n) ? "" : esc(x.org));
    if (x.p) L.push(t(`${inr(x.p)} post${x.p === 1 ? "" : "s"}`, `${inr(x.p)} पद`));
    if (x.tm) L.push(esc(t(...x.tm) || x.tm[0])); if (x.len > 3) L.push(t(`${x.len} days`, `${x.len} दिन`));
    if (L.filter(Boolean).length) S.push(L.filter(Boolean).join(" · "));
    if (x.c && !hub) S.push(esc(t(...x.c)));
    if (x.plan) S.push(t(`Planned for ${when({ days: [], m: x.plan }, K)}`, `कैलेंडर में ${when({ days: [], m: x.plan }, K)}`));
    if (x.was) S.push(`<b class="ec-new">${t("New date", "नई तारीख")}</b> ${t(`(was ${K.dn(x.was)})`, `(पहले ${K.dn(x.was)})`)}`);
    if (x.ad && !hub && x.a >= T) S.push(t(`Admission ticket from ${K.dn(x.ad)}`, `प्रवेश पत्र ${K.dn(x.ad)} से`));
    const A = [], own = x.jobs && x.jobs[0];
    if (own) A.push(...x.jobs.slice(0, hub ? 1 : 3).map((j) => `<a href="${jobUrl(j)}">${x.jobs.length === 1 || hub ? (Number(j.total_vacancies) || x.p ? t("Vacancy details", "भर्ती की जानकारी") : t("Details", "जानकारी")) : esc(tidy(j.title))}${Number(j.total_vacancies) && !x.p ? ` (${inr(j.total_vacancies)} ${t("posts", "पद")})` : ""}</a>`));
    if (x.up) A.push(`<a href="/updates/${x.up}/">${x.upOn || x.own ? t(`Notice of ${K.dn(x.upOn || x.on)}`, `${K.dn(x.upOn || x.on)} की सूचना`) : t("Exam notice", "परीक्षा की सूचना")}</a>`);
    if (x.ph && !hub) A.push(`<a href="${K.lang === "hi" ? "/hi" : ""}/tools/${x.ph}-photo-signature-size/">${t("Photo and signature size", "फ़ोटो और सिग्नेचर साइज़")}</a>`);
    if (x.x && !hub) A.push(`<a href="${K.lang === "hi" ? "/hi" : ""}/exam/${x.x}/">${t("Notification, admit card, result", "अधिसूचना, प्रवेश पत्र, परिणाम")}</a>`);
    if (A.length) S.push(A.join(" · "));
    return S.map((s) => `<small>${s}</small>`).join("");
  };
  const dateCell = (x, K, y = Y) => `<b>${esc(when(x, K, true).replace(new RegExp(` ${y}(?= का|$)`), ""))}</b>${WD(x, K) ? `<small>${WD(x, K)}</small>` : ""}${left(x, K)}`;
  const applyCell = (x, K) => { const { t } = K, S = []; if (x.nm) return t(`Notification: ${when({ days: [], m: [x.nm, x.nm] }, K)}`, `अधिसूचना: ${when({ days: [], m: [x.nm, x.nm] }, K)}`); if (!x.no) return "–";
    if (!x.last) return x.no >= T ? t(`Notification: ${K.dn(x.no)}`, `अधिसूचना: ${K.dn(x.no)}`) : t(`Notified ${K.dn(x.no)}`, `अधिसूचना ${K.dn(x.no)}`);
    S.push(`${K.ds(x.no)} – ${K.ds(x.last)}${x.last.slice(0, 4) !== String(Y) ? " " + x.last.slice(0, 4) : ""}`); S.push(x.last < T ? `<small>${t("closed", "बंद")}</small>` : x.no <= T ? `<small><b class="ok">${t("open now", "अभी खुला")}</b></small>` : inDays(`${x.no}..${x.last}`, K)); return S.join(""); };

  for (const lang of ["en", "hi"]) {
    const K = HP.kit(lang), { t } = K, hi = lang === "hi", home = [t("Home", "होम"), hi ? "/hi/" : "/"], hubT = t("Exam calendar", "परीक्षा कैलेंडर");
    const full = (x) => `${esc(nameOf(x, K))}`, on = (x) => `${when(x, K)}${x.days.length === 1 && x.days[0][0] === x.days[0][1] ? ` (${H.DAYS[lang][H.dow(x.a)]})` : ""}`, onE = (x) => `${!x.days.length ? "planned for " : x.len > 3 || x.from ? "" : "on "}${on(x)}`, stageT = (x) => x.k && x.k !== "written" ? t(` ${KIND[x.k][0].toLowerCase()}`, `, ${KIND[x.k][1]}`) : "", said = (x) => brief(x, K) + stageT(x);
    const cards = (skip) => X.chips(t("More exam calendars", "दूसरे परीक्षा कैलेंडर"), [[url("", lang), t(`All exams ${Y}`, `सभी परीक्षाएं ${Y}`)], ...slugs.filter((k) => k !== skip).map((k) => [url(k, lang), label(k, K)])]);
    const dl = (d) => K.dy(d).split(", ")[1];
    const pend = (P) => P.out ? t(`The ${P.who[0]} calendar ${P.y} is out (reported on ${dl(P.out.on)}).`, `${P.who[1]} का ${P.y} कैलेंडर आ गया है (${dl(P.out.on)} की सूचना)।`) : t(`${P.who[0]} has not published its ${P.y} calendar yet (checked on ${dl(P.asked)}).`, `${P.who[1]} ने ${P.y} का कैलेंडर अभी जारी नहीं किया है (${dl(P.asked)} को जांचा गया)।`);
    const open = (P) => { const L = [P.out.u && `<a href="${esc(P.out.u)}" rel="nofollow noopener" target="_blank">${t("Open the official calendar", "आधिकारिक कैलेंडर खोलें")}</a>`, P.out.id && `<a href="/updates/${P.out.id}/">${t("Read the notice", "सूचना पढ़ें")}</a>`].filter(Boolean), site = P.site || (P.b && B[P.b].site); return L.length ? L.join(" · ") : `<a href="${esc(site)}" rel="nofollow noopener" target="_blank">${esc(site.replace(/^https?:\/\/(www\.)?|\/$/g, ""))}</a>`; };
    const isOut = (P) => ({ q: t(`Is the ${P.who[0]} exam calendar ${P.y} out?`, `क्या ${P.who[1]} का ${P.y} परीक्षा कैलेंडर आ गया है?`), a: P.out ? t(`Yes. ${P.who[0]} published it; we saw the notice on ${dl(P.out.on)}. The official document is linked on this page.`, `हां। ${P.who[1]} ने इसे जारी कर दिया है; सूचना ${dl(P.out.on)} को मिली। आधिकारिक दस्तावेज़ का लिंक इस पेज पर है।`) : `${pend(P)} ${t(`Earlier ones came out like this: ${past(P)}.`, `पिछले कैलेंडर: ${past(P)}।`)}` });
    const past = (P) => K.and(P.was.map(([y, d, by]) => t(`the ${y} calendar ${by ? "by" : "on"} ${K.dn(d)} ${d.slice(0, 4)}`, `${y} का कैलेंडर ${K.dn(d)} ${d.slice(0, 4)} ${by ? "तक" : "को"}`)));

    for (const k of slugs) {
      if (hi && !hiOf(k)) continue;
      const b = B[k], R = of(k), up = R.filter((x) => !over(x, T)), N = t(...(b.w || b.n)), N1 = N[0].toUpperCase() + N.slice(1), name = t(...b.full), W = R.filter(written), run = up.filter((x) => x.days.length && written(x) && x.a < T && leftSay(daysStr(x), T) === "going on"), next = up.find((x) => x.days.length && written(x) && (x.a >= T || !run.includes(x))) || up.find((x) => written(x) && !run.includes(x)) || up.find((x) => !run.includes(x)) || up[0], list = W.filter((x) => !x.own), year = W.filter((x) => (x.days.length ? x.a : x.m[1]).startsWith(String(Y)));
      const inY = (x, sh, z) => { const S = (sh ? H.SHORT : H.MONTHS)[lang], D2 = x.days.length ? (z && !(x.len > 3) ? x.days[x.days.length - 1][1] : x.a) : "", M2 = D2 || x.m[z ? 1 : 0]; return `${D2 ? H.dayOf(D2) + " " : ""}${S[Number(M2.slice(5, 7)) - 1]}${M2.startsWith(String(Y)) ? "" : " " + M2.slice(0, 4)}`; }, cal = list.filter((x) => year.includes(x)), first = cal[0] || year[0], lastOf = (A) => [...A].sort((p, q) => q.a.localeCompare(p.a))[0], last = lastOf(cal.length ? cal : year), keys = up.filter((x) => x.key), P = D.pending.filter((p) => p.b === k), doc = b.docs[0], rel = `${hi ? "hi/" : ""}exam-calendar/${k}/`, mod = lastOn(k), apply = R.some((x) => x.no || x.nm);
      const h1 = b.h1 ? t(...b.h1) : t(`${N} Exam Calendar ${Y}`, `${N} परीक्षा कैलेंडर ${Y}`), title = b.title ? t(...b.title) : t(`${N} Exam Calendar ${Y}: All Exam Dates`, `${N} परीक्षा कैलेंडर ${Y}: सभी तारीखें`);
      const exam = said, lead = keys.filter((x) => x !== next).slice(0, 2).map((x) => t(`${exam(x)}: ${when(x, K)}.`, `${exam(x)}: ${when(x, K)}।`)).join(" ");
      const lede = [P.length ? pend(P[0]) : cal.length > 1 ? t(`The calendar of the ${name} lists ${cal.length} exams for ${Y}, from ${inY(first)} to ${inY(last, false, true)}.`, `${name} के कैलेंडर में ${Y} की ${cal.length} परीक्षाएं हैं, ${inY(first)} से ${inY(last, false, true)} तक।`) : "",
        run.length ? t(`Going on now: ${exam(run[0])}, ${when(run[0], K)}.`, `अभी चल रही है: ${exam(run[0])}, ${when(run[0], K)}।`) : "", next && next !== run[0] ? t(`Next: ${exam(next)} ${onE(next)}.`, `अगली परीक्षा: ${exam(next)}, ${on(next)}।`) : "", lead].filter(Boolean).join(" ");
      // the same day, other bodies
      const clash = up.filter((x) => x.short && written(x)).map((x) => [x, uniq(x.days.flatMap(([a, z]) => { const L = []; for (let d = a; d <= z; d = add(d, 1)) L.push(...(at[d] || [])); return L; })).filter((y) => y.b !== k || (!y.b && !k))]).filter(([, L]) => L.length);
      const clashRows = Object.values(clash.reduce((o, [x, L]) => { const g = o[x.a] = o[x.a] || { x, mine: [], L: new Set() }; g.mine.push(x); L.forEach((y) => g.L.add(y)); return o; }, {})).slice(0, 14);
      const other = (y) => `${esc(brief(y, K))}${y.b && !brief(y, K).startsWith(label(y.b, K).split(",")[0]) ? ` (${B[y.b].hub ? esc(label(y.b, K)) : `<a href="${url(y.b, lang)}">${esc(label(y.b, K))}</a>`})` : ""}`;
      const forms = up.filter((x) => x.no && (x.last || x.no) >= T).sort((p, q) => p.no.localeCompare(q.no)), form = forms.find((x) => x.key) || forms[0], soon = forms.find((x) => x.no > T), chg = R.filter((x) => x.was);
      const ics = `${hi ? "hi/" : ""}exam-calendar/${k}-exam-calendar-${Y}.ics`, evs = R.filter((x) => x.days.length && written(x)).flatMap((x) => x.days.map(([a, z]) => ({ d: a, z, n: `${b.w ? "" : N + ": "}${nameOf(x, K)}`, id: x.id + a })));
      files.push([ics, H.ics(h1, SITE.url + url(k, lang), evs, mod)]);
      const faq = [
        ...keys.slice(0, 4).map((x) => ({ q: x.k && x.k !== "written" ? t(`When is the ${KIND[x.k][0].toLowerCase()} for ${brief(x, K)}?`, `${brief(x, K)} ${x.k === "pet" ? "की" : "का"} ${KIND[x.k][1]} कब है?`) : t(`When is ${!/exam|test|prelim|mains?\b|\b(group|phase|tier|cbt|services?|set|neet|jee|cuet|cmat|gate)\b/i.test(brief(x, K)) ? `the ${N} exam for ` : /\bexam(ination)?\b/i.test(brief(x, K)) ? "the " : ""}${brief(x, K)}?`, `${brief(x, K)} कब है?`), a: t(`${x.days.length ? `On ${on(x)}`.replace("On from", "From") : `Planned for ${when(x, K)}; the exact day is not announced yet`}${x.len > 1 ? `, for ${x.len} days` : ""}.${x.no ? ` Notification ${K.dn(x.no)} ${x.no.slice(0, 4)}${x.last ? `, last date to apply ${K.dn(x.last)} ${x.last.slice(0, 4)}` : ""}.` : x.nm ? ` The notification is planned for ${when({ days: [], m: [x.nm, x.nm] }, K)}.` : ""}${x.was ? ` It was first planned for ${K.dn(x.was)}.` : ""}`,
          `${x.days.length ? on(x) : `${when(x, K)} में प्रस्तावित; सही तारीख अभी घोषित नहीं हुई है`}${x.len > 1 ? `, ${x.len} दिन` : ""}।${x.no ? ` अधिसूचना ${K.dn(x.no)} ${x.no.slice(0, 4)}${x.last ? `, आवेदन की अंतिम तारीख ${K.dn(x.last)} ${x.last.slice(0, 4)}` : ""}।` : x.nm ? ` अधिसूचना ${when({ days: [], m: [x.nm, x.nm] }, K)} में आनी है।` : ""}${x.was ? ` पहले यह ${K.dn(x.was)} को थी।` : ""}`) })),
        ...P.map(isOut), b.season && { q: t(`Is the ${LATER.RIGHT[k]} exam calendar ${b.season} out?`, `क्या ${LATER.RIGHT[k]} का ${b.season} परीक्षा कैलेंडर आ गया है?`), a: t(`Yes, since ${dl(doc.d)}. All its exams are in the table on this page.`, `हां, ${dl(doc.d)} से। उसकी सभी परीक्षाएं इस पेज की तालिका में हैं।`) },
        next && !keys.slice(0, 4).includes(next) && { q: t(`Which ${N} exam is next?`, `${N} की अगली परीक्षा कौन सी है?`), a: t(`${said(next)[0].toUpperCase() + said(next).slice(1)} ${onE(next)}.`, `${said(next)}: ${on(next)}।`) },
        ...(b.ask || []).map(([n, p]) => ({ q: t(`When is ${n[0]}?`, `${n[1]} कब है?`), a: t(...p) })),
        soon && { q: t(`Which ${N} form opens next?`, `${N} का अगला फ़ॉर्म कब आएगा?`), a: t(`${brief(soon, K)}: notification on ${K.dn(soon.no)} ${soon.no.slice(0, 4)}${soon.last ? `, apply until ${K.dn(soon.last)}` : ""}.`, `${brief(soon, K)}: अधिसूचना ${K.dn(soon.no)} ${soon.no.slice(0, 4)}${soon.last ? `, आवेदन ${K.dn(soon.last)} तक` : ""}।`) },
        { q: t(`Can the ${N} exam dates change?`, `क्या ${N} परीक्षा की तारीखें बदल सकती हैं?`), a: `${t("Yes.", "हां।")} ${b.note ? t(...b.note) || b.note[0] : t("The calendar gives planned dates; the notification and the admit card have the final word.", "कैलेंडर में प्रस्तावित तारीखें होती हैं; अंतिम तारीख अधिसूचना और प्रवेश पत्र से तय होती है।")} ${t("We add changed dates here when a new notice names them.", "नई सूचना आने पर बदली हुई तारीख यहां जुड़ जाती है।")}` },
      ].filter(Boolean);
      const src = b.docs.map((d) => `<a href="${esc(hi && d.uh || d.u)}" rel="nofollow noopener" target="_blank">${esc(t(...d.t) || d.t[0])}</a>${d.d ? t(` of ${K.dn(d.d)} ${d.d.slice(0, 4)}`, ` (${K.dn(d.d)} ${d.d.slice(0, 4)})`) : ""}`);
      const cell = (c) => Array.isArray(c) ? esc(t(...c)) : /^20\d\d-\d\d(\.\.|$)/.test(c) ? when({ days: [], m: [c.split("..")[0], c.split("..")[1] || c] }, K) : /^20\d\d-\d\d-\d\d/.test(c) ? when(shape("", null, { n: "", d: c }), K) : c ? esc(c) : "–";
      pages.push(X.page({ lang, rel, twin: hiOf(k) ? (hi ? `exam-calendar/${k}/` : `hi/exam-calendar/${k}/`) : "", published: BORN, modified: mod, image: ogImage(`og/exam-calendar/${k}.png`), basedOn: b.docs.map((d) => d.u), faq, lede, h1, title,
        trail: [home, [hubT, url("", lang)], [h1, `/${rel}`]],
        desc: fit([P.length ? P[0].out ? t(`The ${P[0].who[0]} calendar ${P[0].y} is out: official link and all ${N} exam dates known so far.`, `${P[0].who[1]} का ${P[0].y} कैलेंडर आ गया है: आधिकारिक लिंक और ${N} की अब तक की परीक्षा तारीखें।`) : t(`${N1} exam dates for ${Y} announced so far, and whether the ${P[0].y} calendar is out.`, `${N} की ${Y} की अब तक घोषित परीक्षा तारीखें, और ${P[0].y} का कैलेंडर आया या नहीं।`) : t(`All ${N} exam dates ${Y} from the official calendar.`, `${N} के आधिकारिक कैलेंडर से ${Y} की सभी परीक्षा तारीखें।`),
          ...uniq([...(run.length ? [run[0]] : [next]), ...keys]).filter(Boolean).slice(0, 3).map((x) => `${lean(said(x))}: ${when(x, K, true)}.`), t("Same-day exams and phone calendar.", "एक ही दिन की परीक्षाएं और मोबाइल कैलेंडर।")]),
        body: [
          X.facts([next && [t("Next exam", "अगली परीक्षा"), `${esc(when(next, K, true))}<small>${esc(said(next))}</small>${left(next, K)}`],
            [t(`Exams in ${Y}`, `${Y} की परीक्षाएं`), `${year.length}<small>${year.length > 1 ? esc(t(`${inY(year[0], true)} to ${inY(lastOf(year), true, true)}`, `${inY(year[0], true)} से ${inY(lastOf(year), true, true)}`)) : year.length ? esc(inY(year[0], true)) : ""}</small>`],
            form ? [form.no <= T && form.last ? t("Apply until", "आवेदन की अंतिम तारीख") : t("Notification", "अधिसूचना"), `${K.ds(form.no <= T && form.last || form.no)} ${(form.no <= T && form.last || form.no).slice(0, 4)}<small>${esc(brief(form, K))}</small>`] : null,
            doc.d ? [t("Calendar issued", "कैलेंडर जारी"), `${K.ds(doc.d)} ${doc.d.slice(0, 4)}<small>${P.length ? esc(t(...doc.t)) : t("dates are tentative", "तारीखें संभावित हैं")}</small>`] : null]),
          ...P.map((p) => `<div class="closed-notice ec-wait"><strong>${t(`${p.who[0]} calendar ${p.y}:`, `${p.who[1]} कैलेंडर ${p.y}:`)}</strong> ${p.out ? `${t(`out, reported on ${dl(p.out.on)}.`, `आ गया है, ${dl(p.out.on)} की सूचना।`)} ${open(p)}. ${t("The table below has the dates announced before it.", "नीचे की तालिका में उससे पहले घोषित तारीखें हैं।")}` : esc(t(`not published yet, checked on ${dl(p.asked)}. Earlier: ${past(p)}.`, `अभी जारी नहीं हुआ, ${dl(p.asked)} को जांचा गया। पहले: ${past(p)}।`))}</div>`),
          b.newer ? `<div class="closed-notice ec-wait"><strong>${t("Newer calendar:", "नया कैलेंडर:")}</strong> ${t(`a notice of ${dl(b.newer.on)} brings a newer version.`, `${dl(b.newer.on)} की सूचना में नया कैलेंडर आया है।`)} <a href="/updates/${b.newer.id}/">${t("Read the notice", "सूचना पढ़ें")}</a>. ${doc.d ? t(`The table below follows the calendar of ${dl(doc.d)}.`, `नीचे की तालिका ${dl(doc.d)} के कैलेंडर से है।`) : ""}</div>` : "",
          X.sect(P.length ? t(`${N1} exam dates announced so far`, `${N}: अब तक घोषित परीक्षा तारीखें`) : t(`${N1} exam dates ${Y}`, `${N} परीक्षा की तारीखें ${Y}`), X.table([t("Date", "तारीख"), t("Exam", "परीक्षा"), ...(apply ? [t("Form", "आवेदन")] : [])], R.map((x) => `<tr${over(x, T) ? ' class="ec-old"' : ""}><td>${dateCell(x, K)}</td><td><b>${full(x)}</b>${x.k ? X.tag(t(...KIND[x.k])) : x.adm ? X.tag(t("Entrance", "प्रवेश")) : ""}${under(x, K)}</td>${apply ? ((c) => `<td${c === "–" ? ' class="nil"' : /^(?:Notifi|अधिसूचना)/.test(c) ? "" : ` data-l="${t("Form", "आवेदन")}: "`}>${c}</td>`)(applyCell(x, K)) : ""}</tr>`), apply ? " ec ec-f" : " ec"), "dates"),
          `<p class="cta-row"><a class="btn btn-ghost" href="/${ics}" download>${t("Add to phone calendar", "मोबाइल कैलेंडर में जोड़ें")}</a> <a class="btn btn-ghost" href="${url("", lang)}#my">${t("Make my exam list", "मेरी परीक्षा सूची बनाएं")}</a></p>`,
          ...adAfter(adSlot(hi ? "hi-guide-inline" : "guide-inline"), [
          clashRows.length ? X.sect(t(`Other exams on the same day`, `उसी दिन होने वाली दूसरी परीक्षाएं`), `<p>${t(`Look here before you fill in the forms of two exams.`, `दो परीक्षाओं के फ़ॉर्म भरने से पहले यहां देख लें।`)}</p>` + X.table([t("Date", "तारीख"), esc(label(k, K)), t("Also on that day", "उसी दिन")], clashRows.map((g) => `<tr><td><b>${esc(when(g.x, K, true).replace(` ${Y}`, ""))}</b><small>${WD(g.x, K)}</small></td><td>${g.mine.map((x) => esc(brief(x, K))).join("<br>")}</td><td>${[...g.L].slice(0, 6).map(other).join("<br>")}${g.L.size > 6 ? `<br>${t(`and ${g.L.size - 6} more`, `और ${g.L.size - 6}`)}` : ""}</td></tr>`), " ec"), "same-day") : "",
          b.tbd ? X.sect(t("Exams without a date", "जिन परीक्षाओं की तारीख तय नहीं"), `<p>${t("The calendar lists these exams with a remark in place of a date.", "कैलेंडर में इन परीक्षाओं के आगे तारीख की जगह टिप्पणी है।")}</p>` + X.table([t("Exam", "परीक्षा"), t("Posts", "पद"), t("Status", "स्थिति")], b.tbd.map(([n, p, s]) => `<tr><td>${esc(t(...n))}</td><td>${inr(p)}</td><td>${esc(t(...s))}</td></tr>`), " ec"), "no-date") : "",
          b.plan ? X.sect(esc(t(...b.plan.t)), `<p>${esc(t(...b.plan.p))}</p>` + X.table(b.plan.heads.map((h) => esc(t(...h))), b.plan.rows.map((r) => `<tr>${r.map((c) => `<td>${cell(c)}</td>`).join("")}</tr>`), " ec"), "plan") : "",
          b.reserved ? X.sect(t("Reserved days", "आरक्षित दिन"), `<p>${t(`${N} keeps these days free for exams it still has to place: ${K.and(b.reserved.map((d) => K.dn(d)))}.`, `${N} ने ये दिन आरक्षित रखे हैं: ${K.and(b.reserved.map((d) => K.dn(d)))}।`)}</p>`) : "",
          chg.length ? X.sect(t("Changed dates", "बदली हुई तारीखें"), `<ul>${chg.map((x) => `<li>${esc(nameOf(x, K))}: ${t(`moved from ${K.dn(x.was)} to ${when(x, K)}`, `${K.dn(x.was)} की जगह अब ${when(x, K)}`)}${x.by ? ` (${esc(t(...x.by))})` : x.byOn ? ` (<a href="/updates/${x.up}/">${t(`notice of ${K.dn(x.byOn)}`, `${K.dn(x.byOn)} की सूचना`)}</a>)` : ""}</li>`).join("")}</ul>`) : "",
          ]),
          b.note ? `<p class="tool-note">${esc(t(...b.note) || b.note[0])}</p>` : "",
        ],
        nav: `<section class="related">${cards(k)}</section>${clockJs(lang)}`,
        source: `${t("Source:", "स्रोत:")} ${src.join("; ")}. ${t(`Read on ${dl(readOn(k))}. Later changes come from the notices linked in the table. ${SITE.brand} is not a government website.`, `${dl(readOn(k))} को पढ़ा गया। बाद के बदलाव तालिका में दी गई सूचनाओं से हैं। ${SITE.brand} सरकारी वेबसाइट नहीं है।`)}` }));
    }

    /* the hub: every exam, month by month */
    const L = live.filter(written), months = uniq(L.map((x) => x.a.slice(0, 7) < T.slice(0, 7) ? T.slice(0, 7) : x.a.slice(0, 7))).sort(), inM = (m) => L.filter((x) => (x.a.slice(0, 7) < T.slice(0, 7) ? T.slice(0, 7) : x.a.slice(0, 7)) === m), mn = (m) => `${H.MONTHS[lang][Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
    const next = L.filter((x) => x.days.length && x.a >= T), big = L.filter((x) => x.top && x.a > T && x !== next[0]), busy = Object.entries(at).map(([d, R]) => [d, R, uniq(R.map((x) => x.b || x.org)).length]).filter(([d, , n]) => d >= T && n >= 3).sort((p, q) => q[2] - p[2] || p[0].localeCompare(q[0])).slice(0, 12).sort((p, q) => p[0].localeCompare(q[0]));
    const rel = `${hi ? "hi/" : ""}exam-calendar/`, row = (x) => `<tr data-k="${esc(x.id)}" data-g="${x.b ? B[x.b].g : "state"}" data-b="${x.b}"${hi && x.h ? ` data-n="${esc(x.n)}"` : ""}${x.days.length && x.short ? " data-s" : ""}><td>${dateCell(x, K, (x.a < T ? T : x.a).slice(0, 4))}</td><td><b>${esc(nameOf(x, K))}</b>${under(x, K, true)}</td><td class="ec-s"><button type="button" aria-label="${esc(t("Save", "सहेजें"))}: ${esc(nameOf(x, K))}" aria-pressed="false">☆</button></td></tr>`;
    const modified = slugs.map(lastOn).concat(L.filter((x) => x.own).map((x) => x.on)).filter((d) => d <= T).sort().pop(), keyList = K.and(big.slice(0, 4).map((x) => `${brief(x, K)} (${when(x, K, true)})`));
    const waiting = D.pending.filter((p) => !p.out), fresh = [...D.pending.filter((p) => p.out).map((p) => [t(...p.who), p.y, p.out.on, open(p)]), ...slugs.filter((k) => B[k].season || B[k].newer).map((k) => { const b = B[k]; return b.newer ? [t(...b.n), Y, b.newer.on, `<a href="/updates/${b.newer.id}/">${t("Read the notice", "सूचना पढ़ें")}</a> · <a href="${url(k, lang)}">${t("Exam dates", "परीक्षा की तारीखें")}</a>`] : [LATER.RIGHT[k], b.season, b.docs[0].d, `<a href="${url(k, lang)}">${t("All exam dates", "सभी परीक्षा तारीखें")}</a>`]; })].sort((p, q) => q[2].localeCompare(p[2]));
    const none = t(`No exam with a date is left in the ${Y} calendars.`, `${Y} के कैलेंडरों में तारीख वाली कोई परीक्षा बाकी नहीं है।`);
    const faq = [
      { q: t("Which government exam is next?", "अगली सरकारी परीक्षा कौन सी है?"), a: !next.length ? none : t(`${next.slice(0, 3).map((x) => `${brief(x, K)} ${onE(x)}`).join("; ")}.`, `${next.slice(0, 3).map((x) => `${brief(x, K)}, ${when(x, K)}`).join("; ")}।`) },
      ...["upsc-cse", "gate"].map((s) => L.find((x) => x.x === s)).filter(Boolean).concat(L.filter((x) => /^NEET|^JEE \(Main\) Session 1/.test(x.n))).map((x) => ({ q: t(`When is ${/^(GATE|NEET|JEE)/.test(x.n) ? "" : "the "}${x.n}?`, `${nameOf(x, K)} कब है?`), a: t(`${x.days.length === 1 && x.days[0][0] === x.days[0][1] ? "On " : ""}${on(x)}.`, `${on(x)}।`) })),
      { q: t("Which exams have the same date?", "कौन सी परीक्षाएं एक ही दिन हैं?"), a: busy.length ? t(`${busy.slice(0, 3).map(([d, R]) => `${K.dn(d)} ${d.slice(0, 4)}: ${uniq(R.map((x) => brief(x, K))).slice(0, 4).join(", ")}`).join(". ")}.`, `${busy.slice(0, 3).map(([d, R]) => `${K.dn(d)} ${d.slice(0, 4)}: ${uniq(R.map((x) => brief(x, K))).slice(0, 4).join(", ")}`).join("। ")}।`) : t("None of the listed exams share a day at the moment.", "अभी सूची की कोई दो परीक्षाएं एक ही दिन नहीं हैं।") },
      ...D.pending.filter((p) => p.out).slice(0, 2).map((p) => { const f = isOut(p); return { q: f.q, a: f.a.replace("on this page", "under “New calendars” on this page").replace("इस पेज पर है", "इस पेज पर “नए कैलेंडर” में है") }; }),
      ...waiting.slice(0, 3).map((p) => ({ q: t(`When will the ${p.who[0]} exam calendar ${p.y} come out?`, `${p.who[1]} का ${p.y} परीक्षा कैलेंडर कब आएगा?`), a: `${pend(p)} ${t(`Earlier ones: ${past(p)}.`, `पिछले कैलेंडर: ${past(p)}।`)}` })),
      { q: t("Are these exam dates final?", "क्या ये तारीखें अंतिम हैं?"), a: t("No. Almost every calendar calls its dates tentative. The notification and your admit card decide; check them before you book a ticket.", "नहीं। लगभग हर कैलेंडर अपनी तारीखों को संभावित बताता है। अंतिम तारीख अधिसूचना और आपके प्रवेश पत्र पर होती है; टिकट बुक करने से पहले उन्हें देखें।") }];
    pages.push(X.page({ lang, rel, twin: hi ? "exam-calendar/" : "hi/exam-calendar/", published: BORN, modified, image: ogImage("og/exam-calendar/all.png"), faq, basedOn: slugs.map((k) => B[k].docs[0].u),
      trail: [home, [hubT, `/${rel}`]], h1: t(`Government Exam Calendar ${Y}`, `सरकारी परीक्षा कैलेंडर ${Y}`), title: t(`Government Exam Calendar ${Y}: All Exam Dates by Month`, `सरकारी परीक्षा कैलेंडर ${Y}: सभी परीक्षाओं की तारीखें`),
      desc: t(`Exam dates ${Y} from the official calendars: UPSC, SSC, RRB, IBPS, RBI, NTA and state commissions, month by month. Find same-day exams and save your own list.`, `आधिकारिक कैलेंडरों से ${Y} की परीक्षा तारीखें: UPSC, SSC, RRB, IBPS, NTA और राज्य आयोग, महीने के हिसाब से। एक ही दिन की परीक्षाएं देखें, अपनी सूची बनाएं।`).slice(0, 160),
      lede: t(`${L.length} exams with a date or month, from ${slugs.length} official calendars and the exam notices we read every day. ${next[0] ? `Next: ${brief(next[0], K)} ${onE(next[0])}.` : none}${keyList ? ` Coming up: ${keyList}.` : ""}`, `${slugs.length} आधिकारिक कैलेंडरों और रोज़ पढ़ी जाने वाली सूचनाओं से ${L.length} परीक्षाएं, तारीख या महीने के साथ। ${next[0] ? `अगली परीक्षा: ${brief(next[0], K)}, ${on(next[0])}।` : none}${keyList ? ` आगे: ${keyList}।` : ""}`),
      body: [
        `<div class="tool ec-tool" id="my"><h2 class="tool-h">${t("Find an exam, make your list", "परीक्षा खोजें, अपनी सूची बनाएं")}</h2><div class="tool-grid"><label>${t("Exam or body", "परीक्षा या आयोग")}<input id="eq" type="search" placeholder="${t("e.g. constable, JE, UPSC", "जैसे constable, JE, UPSC")}" autocomplete="off"></label><label>${t("Type", "प्रकार")}<select id="eg"><option value="">${t("All", "सभी")}</option>${GROUPS.map(([g, e, h]) => `<option value="${g}">${t(e, h)}</option>`).join("")}</select></label></div><p id="en" class="tool-note" aria-live="polite">${t("Tap ☆ next to an exam to save it here, with the days left. The list stays on this phone.", "परीक्षा के आगे ☆ दबाएं, वह यहां बचे हुए दिनों के साथ सहेजी जाएगी। सूची इसी फ़ोन में रहती है।")}</p><div id="em" hidden></div></div>`,
        X.chips(t("Month", "महीना"), months.map((m, i) => [`#m-${m}`, `${H.SHORT[lang][Number(m.slice(5)) - 1]}${!i || m.endsWith("-01") ? " " + m.slice(0, 4) : ""}`])),
        ...months.map((m, i) => `<section class="ec-m">${X.sect(t(`Exams in ${mn(m)}`, `${mn(m)} की परीक्षाएं`), X.table([t("Date", "तारीख"), t("Exam", "परीक्षा"), ""], inM(m).map(row), " ec"), `m-${m}`)}</section>${i === 0 ? adSlot(hi ? "hi-guide-inline" : "guide-inline") : ""}`),
        busy.length ? X.sect(t("Days with several exams", "एक ही दिन कई परीक्षाएं"), `<p>${t("Exams of three or more bodies fall on these days.", "इन दिनों तीन या अधिक आयोगों की परीक्षाएं हैं।")}</p>` + X.table([t("Date", "तारीख"), t("Exams", "परीक्षाएं")], busy.map(([d, R]) => `<tr><td><b>${K.ds(d)}${d.startsWith(String(Y)) ? "" : " " + d.slice(0, 4)}</b><small>${H.DAYS[lang][H.dow(d)]}</small></td><td>${uniq(R).map((x) => esc(brief(x, K))).join("<br>")}</td></tr>`), " ec"), "same-day") : "",
        X.sect(t("Calendars by exam body", "आयोग के हिसाब से कैलेंडर"), X.table([t("Calendar", "कैलेंडर"), t("Next exam", "अगली परीक्षा"), t("Left", "बाकी")], slugs.map((k) => { const R = L.filter((x) => x.b === k), n = R.find((x) => x.days.length && x.a >= T) || R[0]; return `<tr><td><a href="${url(k, lang)}"><b>${esc(label(k, K))}</b></a><small>${esc(t(...B[k].full))}</small></td><td>${n ? `${esc(brief(n, K))}<small>${esc(when(n, K))}</small>` : "–"}</td><td>${R.length}</td></tr>`; }), " ec"), "bodies"),
        fresh.length ? X.sect(t("New calendars", "नए कैलेंडर"), X.table([t("Body", "आयोग"), t("Calendar", "कैलेंडर"), t("Out since", "कब आया"), ""], fresh.map(([n, y, d, a]) => `<tr><td><b>${esc(n)}</b></td><td>${esc(y).replace("-", "&#8209;")}</td><td>${K.dn(d)} ${d.slice(0, 4)}</td><td>${a}</td></tr>`), " ec"), "new") : "",
        !waiting.length ? "" : X.sect(t("Calendars not published yet", "जो कैलेंडर अभी नहीं आए"), X.table([t("Body", "आयोग"), t("Waiting for", "इंतज़ार"), t("Earlier ones came on", "पिछले कब आए")], waiting.map((p) => `<tr><td><b>${esc(t(...p.who))}</b></td><td>${esc(p.y)}</td><td>${esc(p.was.map(([y, d, by]) => `${y}: ${by ? t("by ", "") : ""}${K.dn(d)} ${d.slice(0, 4)}${by ? t("", " तक") : ""}`).join("; "))}</td></tr>`), " ec") + `<p>${t(`Checked on ${dl(waiting[0].asked)}.`, `${dl(waiting[0].asked)} को जांचा गया।`)}</p>`, "waiting"),
      ],
      nav: `<section class="related">${X.chips(t("Related", "और देखें"), [[`${hi ? "/hi" : ""}/date-sheet/`, t("Board exam date sheets", "बोर्ड परीक्षा डेट शीट")], [`${hi ? "/hi" : ""}/exam/`, t("All exams: notification, admit card, result", "सभी परीक्षाएं: अधिसूचना, प्रवेश पत्र, परिणाम")], [`${hi ? "/hi" : ""}/tools/exam-photo-signature-size/`, t("Photo and signature size", "फ़ोटो और सिग्नेचर साइज़")], [`${hi ? "/hi" : ""}/salary/`, t("Salary by post", "पद के हिसाब से वेतन")], ["/updates/admit-card/", t("Admit cards", "प्रवेश पत्र")]])}</section>
    ${clockJs(lang)}<script>(${listUi})(${X.inline(uiWords(lang))})</script>`,
      source: t(`Sources: the official calendars linked on each page above, read on ${K.dn(D.read)} ${D.read.slice(0, 4)}; exams without a calendar link come from the notice or vacancy linked in their row. ${SITE.brand} is not a government website.`, `स्रोत: ऊपर हर आयोग के पेज पर दिए आधिकारिक कैलेंडर, ${K.dn(D.read)} ${D.read.slice(0, 4)} को पढ़े गए; बाकी परीक्षाएं उनकी पंक्ति में दी गई सूचना या भर्ती से हैं। ${SITE.brand} सरकारी वेबसाइट नहीं है।`) }));
  }
  const K0 = HP.kit("en"), nextOf = (s) => live.find((x) => x.x === s && written(x)), links = (lang) => { const t = X.T(lang); return `<a href="${url("", lang)}">${t(`Exam calendar ${Y}`, `परीक्षा कैलेंडर ${Y}`)}</a>`; };
  return { pages, files, G, D, year: Y,
    /** exam pages: the next date of an exam and the calendar it stands in. */
    forExam: (s, lang = "en") => { const x = nextOf(s), k = x ? x.b : { "ssc": "ssc", "rrb": "railway", "rpf": "railway", "ibps": "bank", "sbi": "bank", "rbi": "bank", "upsc": "upsc" }[s.split("-")[0]]; if (!k || B[k].hub) return x ? { url: url("", lang), label: X.T(lang)(`Exam calendar ${Y}`, `परीक्षा कैलेंडर ${Y}`), next: x } : null; const K = HP.kit(lang); return { url: url(k, lang), label: K.t(`${B[k].n[0]} exam calendar ${Y}`, `${B[k].n[1]} परीक्षा कैलेंडर ${Y}`), next: x, date: x && when(x, K), name: x && brief(x, K) + (x.k && x.k !== "written" ? K.t(` ${KIND[x.k][0].toLowerCase()}`, `, ${KIND[x.k][1]}`) : "") }; },
    /** job and update pages: the calendar of the body named in a headline or organisation. */
    forOrg: (org, title = "") => { const k = slugs.find((s) => ofBody(B[s], org, title)); return k ? { url: url(k, "en"), label: `${B[k].n[0]} exam calendar ${Y}` } : null; },
    stateLink: (st) => { const S = slugs.filter((k) => B[k].st === st); return S.length ? `<p class="hol-jobs">${S.map((k) => { const n = L0(k); return `<a href="${url(k, "en")}">${esc(B[k].n[0])} exam calendar ${Y}</a>${n ? `: next ${esc(n.n)}, ${when(n, K0)}` : ""}`; }).join("<br>")}</p>` : ""; },
    foot: (lang = "en") => links(lang),
    home: (lang = "en") => { const K = HP.kit(lang), { t } = K, S = live.filter((x) => written(x) && x.days.length && x.a >= T && (x.key || (x.p || 0) >= 1000 || (x.jobs && x.jobs[0] && Number(x.jobs[0].total_vacancies) >= 1000))).slice(0, 8); if (S.length < 3) return "";
      const to = (x) => x.own ? (x.up ? `/updates/${x.up}/` : jobUrl(x.jobs[0])) : B[x.b].hub ? url("", lang) : url(x.b, lang), nm = (x) => lean(brief(x, K));
      return `<section class="home-tools">
    <div class="hu-head"><h2 class="section-h">${t(`Exam dates ${Y}`, `परीक्षा की तारीखें ${Y}`)}</h2><a class="backlink" href="${url("", lang)}">${t("All exams", "सभी परीक्षाएं")} &rarr;</a></div>
    <ul class="link-grid ec-next">${S.map((x) => `<li><a href="${to(x)}"><b>${esc(when(x, K, true).replace(` ${Y}`, ""))}</b> ${esc(nm(x))}</a></li>`).join("")}</ul>
    <nav class="tagrow" aria-label="${t("Exam calendars", "परीक्षा कैलेंडर")}">${slugs.filter((k) => lang === "en" || hiOf(k)).map((k) => `<a class="chip" href="${url(k, lang)}">${esc(t(`${B[k].n[0]} calendar`, `${B[k].n[1]} कैलेंडर`))}</a>`).join(" ")}</nav>
  </section>`; } };
  function L0(k) { return live.find((x) => x.b === k && written(x) && x.days.length && x.a >= T); }
}
/** Days left for the visitor's own date. */
const clockJs = (lang) => `<script>(function(){${leftSay}var T=new Date(Date.now()+198e5).toISOString().slice(0,10);[].forEach.call(document.querySelectorAll(".ec-in"),function(e){e.textContent=leftSay(e.getAttribute("data-d"),T,${lang === "hi"})})})()</script>`;
const uiWords = (lang) => lang === "hi" ? { my: "मेरी परीक्षाएं", clash: "एक ही दिन:", near: "तारीखें आपस में मिलती हैं, अपनी शिफ्ट देखें:", none: "कोई परीक्षा नहीं मिली। छोटा शब्द लिखकर देखें।", one: "1 परीक्षा मिली", n: "{0} परीक्षाएं मिलीं", ics: "मोबाइल कैलेंडर में जोड़ें", del: "हटाएं" }
  : { my: "My exams", clash: "Same day:", near: "Dates overlap, check your shift:", none: "No exam found. Try a shorter word.", one: "1 exam found", n: "{0} exams found", ics: "Add to phone calendar", del: "Remove" };
/** Search, filter and the visitor's own list on the hub. Runs in the browser only. */
function listUi(W) {
  var $ = function (i) { return document.getElementById(i); }, R = [].slice.call(document.querySelectorAll("tr[data-k]")), KEY = "nv_exams", note = $("en").textContent, box = $("em"), mine = [],
    e = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); }, by = function (k) { return R.filter(function (r) { return r.getAttribute("data-k") === k; })[0]; },
    name = function (r) { return r.cells[1].querySelector("b").textContent; },
    days = function (r) { var i = r.querySelector(".ec-in"); return i ? i.getAttribute("data-d").split(",").map(function (p) { p = p.split(".."); return [p[0], p[1] || p[0]]; }) : []; };
  try { mine = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (x) {}
  if (!Array.isArray(mine)) mine = [];
  var save = function () { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch (x) {} },
    list = function () {
      var L = mine.map(by).filter(Boolean), h = "", same = [], near = [], line = function (w, A) { return A.length ? "<p class=\"no\"><b>" + w + "</b> " + A.map(e).join("; ") + "</p>" : ""; };
      R.forEach(function (r) { var b = r.querySelector("button"), on = mine.indexOf(r.getAttribute("data-k")) >= 0; b.textContent = on ? "★" : "☆"; b.setAttribute("aria-pressed", on); });
      box.hidden = !L.length; if (!L.length) { box.innerHTML = ""; return; }
      L.sort(function (a, b) { return R.indexOf(a) - R.indexOf(b); });
      L.forEach(function (r) { h += "<li><span>" + r.cells[0].innerHTML.replace(/<small>[^<]*<\/small>/, "") + "</span><span>" + e(name(r)) + "</span><button type=\"button\" data-d=\"" + e(r.getAttribute("data-k")) + "\" aria-label=\"" + W.del + ": " + e(name(r)) + "\">✕</button></li>"; });
      L.forEach(function (a, i) { L.slice(i + 1).forEach(function (b) { if (days(a).some(function (p) { return days(b).some(function (q) { return p[0] <= q[1] && q[0] <= p[1]; }); })) (a.hasAttribute("data-s") && b.hasAttribute("data-s") ? same : near).push(name(a) + " + " + name(b)); }); });
      box.innerHTML = "<h3>" + W.my + "</h3><ul class=\"ec-my\">" + h + "</ul>" + line(W.clash, same) + line(W.near, near) + "<button type=\"button\" class=\"btn btn-ghost\" id=\"ei\">" + W.ics + "</button>";
    },
    ics = function () {
      var next = function (d) { return new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10).replace(/-/g, ""); }, q = function (s) { return s.replace(/[\\;,]/g, "\\$&"); }, o = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//News-Views.in//My exams//EN"];
      mine.map(by).filter(Boolean).forEach(function (r) { days(r).forEach(function (p, i) { o.push("BEGIN:VEVENT", "UID:" + r.getAttribute("data-k").replace(/[^a-z0-9]+/g, "-") + "-" + i + "@news-views.in", "DTSTAMP:" + p[0].replace(/-/g, "") + "T000000Z", "DTSTART;VALUE=DATE:" + p[0].replace(/-/g, ""), "DTEND;VALUE=DATE:" + next(p[1]), "SUMMARY:" + q(name(r)), "END:VEVENT"); }); });
      var u = URL.createObjectURL(new Blob([o.concat("END:VCALENDAR", "").join("\r\n")], { type: "text/calendar" })), l = document.createElement("a"); l.href = u; l.download = "my-exams.ics"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000);
    },
    find = function () {
      var q = $("eq").value.toLowerCase().split(/\s+/).filter(Boolean), g = $("eg").value, n = 0;
      R.forEach(function (r) { var s = (r.cells[1].textContent + " " + r.getAttribute("data-b") + " " + (r.getAttribute("data-n") || "")).toLowerCase(), ok = (!g || r.getAttribute("data-g") === g) && q.every(function (w) { return s.indexOf(w) >= 0; }); r.hidden = !ok; if (ok) n++; });
      [].forEach.call(document.querySelectorAll(".ec-m"), function (m) { m.hidden = !m.querySelector("tr[data-k]:not([hidden])"); });
      $("en").textContent = q.length || g ? (n ? (n === 1 ? W.one : W.n.replace("{0}", n)) : W.none) : note;
    };
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest ? ev.target.closest("button") : null, k, i; if (!b) return; if (b.id === "ei") return ics();
    k = b.getAttribute("data-d") || (b.parentNode.className === "ec-s" && b.closest("tr").getAttribute("data-k")); if (!k) return; i = mine.indexOf(k); if (i >= 0) mine.splice(i, 1); else mine.push(k); save(); list();
  });
  $("eq").addEventListener("input", find); $("eg").addEventListener("change", find); list();
}

/** The pictures shown when a page is shared (og.js). */
function images() {
  const D = LATER.apply(load(), LATER.load(), { today: new Date(Date.now() + 198e5).toISOString().slice(0, 10), updates: [], belongs: () => false }), Y = D.year, card = (slug, title, facts) => ({ file: `og/exam-calendar/${slug}.png`, kicker: `Exam calendar ${Y}`, title, facts });
  return [card("all", `Government Exam Calendar ${Y}`, ["UPSC, SSC, RRB, banks, states", "Month by month", "Same-day exams"]), ...Object.entries(D.bodies).filter(([, b]) => !b.hub).map(([k, b]) => card(k, b.h1 ? b.h1[0] : `${b.n[0]} Exam Calendar ${Y}`, [b.rows.length > 1 ? `${b.rows.length} dates` : "Exam dates", "Official calendar", "Same-day exams"]))];
}
module.exports = { build, images, load, ofBody, gather, shape, when, leftSay, listUi, uiWords, alike, tidy };
