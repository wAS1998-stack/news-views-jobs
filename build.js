/* ==================================================================
   build.js  —  news-views.in · Government Jobs
   Reads the jobs (data/jobs/<month>.json, via lib.js loadJobs) and generates a complete static site to dist/.
   No framework, zero runtime dependencies.  Cloudflare runs: node build.js
   ================================================================== */

const fs = require("fs");
const path = require("path");

/* ---- Site config ------------------------------------------------ */
const SITE = {
  url: "https://news-views.in",          // your live domain, no trailing slash
  name: "News-Views",
  brand: "News-Views.in",
  section: "Government Jobs",
  tagline:
    "Latest Sarkari Naukri notifications — vacancies, eligibility and last dates, explained simply.",
  locale: "en_IN",
  email: "contact@news-views.in",        // shown on Contact/Privacy pages — change to yours
  publisher: "News-Views.in Editorial Team",
  adsenseId: "",                         // e.g. "ca-pub-1234567890123456" — paste after AdSense approval
  adsenseSlot: "",                       // optional in-article ad unit ID ("1234567890"); without it Auto ads place the ads
  admob: {},                             // Android app ads: { appId, banner, inline, interstitial } — also read by android/app/build.gradle.kts
  appAds: {},                            // app ad switches sent in the feed: { on, banner, inline, interstitial, every, gap }
};

const ROOT = __dirname;
const DIST = path.join(ROOT, "dist");
const BUILT = new Date();
// Content fingerprints for static assets: a changed file gets a new URL, so no browser or CDN keeps an old copy.
const ASSET_V = Object.fromEntries(["styles.css", "site.js"].map((f) => {
  try { return [f, require("crypto").createHash("md5").update(require("fs").readFileSync(require("path").join(__dirname, "src", f))).digest("hex").slice(0, 8)]; }
  catch { return [f, "1"]; }
}));
// Visitors are in India: show the build date/time in IST, not UTC (a build at 02:00 IST used to show yesterday's date).
const IST_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(BUILT);   // YYYY-MM-DD
const IST_TIME = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(BUILT).replace(/\s?(am|pm)$/i, (m) => " " + m.trim().toUpperCase());
const BUILD_ID = `${(process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || "local").slice(0, 7)} ${BUILT.toISOString().slice(0, 16)}Z`;

// Load the single user config file (config.json) and apply it.
try {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));
  for (const k of ["url", "email", "adsenseId", "adsenseSlot", "admob", "appAds", "brand", "name", "tagline", "staleDays",
    "adsTxtExtra", "webAdsHead", "crawlHindiDetail", "minOrgIndex", "minComboJobs", "androidCertSha256", "trackingSince", "sitemapHindi", "payRates", "sitemapClosedDays", "minSitemapPosts", "homeMax", "hubMaxLines", "playUrl", "adsenseSlots", "appMinVersion",
    "ogMaxJobs", "ogMaxUpdates", "hiClosedDays", "maxFiles"]) {
    if (cfg[k] !== undefined && cfg[k] !== "") SITE[k] = cfg[k];
  }
  if (SITE.url) SITE.url = SITE.url.replace(/\/$/, "");
} catch (e) { /* fall back to defaults in SITE */ }
// The DA rate everywhere on the site is the last one announced in data/da.json; config.json payRates is the fallback.
try { SITE.payRates = require("./da.js").payRates(SITE.payRates); } catch (e) { console.log("DA rate from config.json: " + e.message); }

/* ---- Helpers ---------------------------------------------------- */
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const slug = (s) =>
  String(s || "").toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const LIB = require("./lib.js");
const DISTRICTS = require("./districts.js");
const PLACES = require("./places.js");
/* ---- Organisation key: a clean short name, never a headline ---- */
const ORG_JUNK = /recruitment|apply|vacanc|notification|\bjobs?\b|walk-?in|careers?|\[|\]|\||admit|result|\d{3,}|online|offline|interview/i;
function orgKey(job) {
  const clean = (x) => String(x || "").replace(/\s+/g, " ").trim();
  const a = clean(job.org_short);
  if (a && a.length <= 22 && !ORG_JUNK.test(a)) return a;
  const b = clean(job.organization).replace(/\s*\(.*?\)\s*/g, " ").trim();
  if (b && b.length <= 45 && !ORG_JUNK.test(b)) return b;
  const c = clean(LIB.orgFromTitle(job.title));
  if (c && c.length <= 30 && !ORG_JUNK.test(c)) return c;
  return "";
}
function hostOf(u) { try { return new URL(u).host.replace(/^www\./, ""); } catch { return ""; } }
/** Provenance: the official host the facts come from (the notice, else the organisation's website; never an aggregator). */
function srcHostOf(r) {
  for (const u of [r.official_notification, r.official_link, r.official_website]) { const h = hostOf(u || ""); if (h && !LIB.isAggregator(h)) return h; }
  return "";
}
/** The record's last real update (a deadline extension, a cancellation notice), YYYY-MM-DD, or "" when it has none. */
function updatedOf(r) {
  const u = (String(r.updated || "").match(/^\d{4}-\d{2}-\d{2}/) || [])[0] || "";
  const pub = String(r.published || r.date || "").slice(0, 10);
  return u && u > pub ? u : "";
}
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
/* ---- SEO title: short, specific, no empty placeholders (Google shows ~60 chars) ---- */
function seoTitle(job) {
  const year = (String(job.title).match(/\b20\d{2}\b/) || [String(BUILT.getFullYear())])[0];
  const org = String(job.org_short || "").trim() && String(job.org_short).length <= 18 ? job.org_short.trim() : "";
  let base = String(job.title)
    .replace(/\s*[–—:|-]\s*(apply|notification|last date|walk[- ]?in|online form|download|check|out\b).*$/i, "")
    .replace(/\s+(apply online|apply offline|notification out|vacancy|vacancies)\b.*$/i, "")
    .replace(/\s+(online|offline|application) form\b/i, (m, k, i, str) => /\brecruitment\b/i.test(str) ? "" : " Recruitment")
    .replace(/\s*\(\s*[\d,]+\s+posts?\s*\)\s*$/i, "")
    .replace(/\s+/g, " ").trim();
  if (base.length > 48 || base.length < 12) {
    // "<organisation> <post> Recruitment <year>": the words people search for ("anganwadi worker recruitment 2026") come
    // first; a long organisation name is shortened, never the "Recruitment <year>" end (74 titles had lost it)
    const post = String(job.post_name || "").split(/[,(/]| and | & /i)[0].replace(/\s*[–—-]\s*$/, "").trim();
    const p = post && post.length <= 30 ? post : "";
    const tail = ` Recruitment ${year}`;
    let o = org || String(job.organization || "").split(/[(,:]/)[0].replace(/^(the\s+)?office of (the\s+)?/i, "").replace(/\s+/g, " ").trim();
    if (p && o && !org && (o.length + p.length + 1 + tail.length) > 64) { let cut = ""; for (const w of o.split(" ")) { const n = (cut + " " + w).trim(); if (n.length + p.length + 1 + tail.length > 64) break; cut = n; } o = cut.replace(/(\s+(of|and|&amp;|&|the|for|in|cum))+$/i, ""); }
    if (!p && o.length + tail.length > 64) o = o.slice(0, 64 - tail.length).replace(/\s+\S*$/, "");
    base = [o, p].filter(Boolean).join(" ") + tail;
  }
  if (!/\b20\d{2}\b/.test(base)) base += " " + year;
  // The place people search for ("barauni refinery vacancy"): a specific unit or town from the location goes into the
  // title when neither the headline nor the organisation's name carries it ("IOCL Barauni Refinery Recruitment 2026").
  const place = placeOf(job);
  if (place && /^(.+?) Recruitment\b/i.test(base) && (base.length + place.length + 1) <= 52) base = base.replace(/^(.+?) Recruitment\b/i, `$1 ${place} Recruitment`);
  const v = Number(job.total_vacancies);
  const bits = [];
  if (v > 0 && !new RegExp("\\b" + v.toLocaleString("en-IN").replace(/,/g, ",?") + "\\b").test(base) && !new RegExp("\\b" + v + "\\b").test(base)) bits.push(`${inr(v)} Post${v === 1 ? "" : "s"}`);
  const dl = daysLeft(job.application_end);
  if (job.application_end && dl !== null && dl >= 0) { const d = new Date(job.application_end + "T00:00:00"); bits.push(`${isWalkin(job) ? "Walk-in" : "Last Date"} ${d.getDate()} ${MONTHS[d.getMonth()]}`); }
  else if (dl !== null && dl < 0) bits.push("Closed");
  let t = base + (bits.length ? ` – ${bits.join(", ")}` : "");
  if (t.length > 70) t = base + (bits[0] ? ` – ${bits[0]}` : "");
  if (t.length > 70) {
    const end = (base.match(/ Recruitment 20\d{2}$/) || [""])[0], head = base.slice(0, base.length - end.length), room = 68 - end.length;
    t = (head.length <= room ? head : head.slice(0, room + 1).replace(/\s+\S*$/, "")) + end;
  }
  return (t + ` | ${SITE.name}`).length <= 72 ? `${t} | ${SITE.name}` : t;
}
/** A specific place from the job's location ("Barauni Refinery" from "Barauni Refinery, Bihar"), or "" when the
    location is broad ("All India", "Various Railway Zones"), long, or already named in the headline or organisation. */
const PLACE_BROAD = /\b(railways?|india|indian|various|across|all|zones?|units?|multiple|pan|states?|anywhere|centres?|centers?|offices?|branch(es)?|divisions?|districts?|locations?|nation\w*|abroad|overseas|remote|government|govt|schools?|colleges?|hospitals?|regions?|circles?|posting|depending|any|other|wise|headquarters|hq|online|offline|notified|tbd|na)\b/i;
const PLACE_NOT = /\b(department|dept|station|research|hostel|campus|ghar|building|institute|hospital|college|university|laboratory|lab|block|floor|road|wing|cell|section|unit|project|centre|center|bhawan|bhavan|complex|sector|headquarter|division|school|faculty|chair|ward|hostels?|operations?|home|teaching|vertical|court|services?|collectorate|academy|mandir|cluster|village|sadan|prison|ground|municipality|mandapam|observatory|fields?|balashram|factory|office)\b/i;
function placeOf(job) {
  const p = String(job.location || "").split(/[,;(/|]/)[0].replace(/\s+/g, " ").trim();
  if (!p || p.length < 3 || p.length > 26 || PLACE_BROAD.test(p) || PLACE_NOT.test(p) || /\d|[^\x20-\x7e]/.test(p)) return "";
  // a place name: one to three capitalised words, not an acronym ("SBTF")
  if (!/^[A-Z][a-z]+( [A-Z][a-z]+){0,2}$/.test(p)) return "";
  const known = `${job.title || ""} ${job.organization || ""} ${job.org_short || ""}`.toLowerCase();
  const words = p.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3);
  if (!words.length || words.some((w) => known.includes(w))) return "";
  return p;
}
// States where many people search in Hindi ("राजस्थान सफाई कर्मचारी भर्ती 2026" found the English page at position 5)
const HINDI_BELT = /\b(rajasthan|uttar pradesh|madhya pradesh|bihar|jharkhand|chhattisgarh|haryana|himachal|uttarakhand|delhi)\b/i, HINDI_BELT_ABBR = /\b(UP|MP)\b/;
function seoDesc(job) {
  const parts = [];
  const v = Number(job.total_vacancies);
  const place = placeOf(job);
  const year = (String(job.title).match(/\b20\d{2}\b/) || [String(BUILT.getFullYear())])[0];
  // "<org> <place> vacancy <year>: <N> <post> posts." — the words of the searches that reach job pages ("barauni
  // refinery vacancy 2026"), then the last date before anything that may be cut at 160 characters
  const full = String(job.organization || "").replace(/^(the\s+)?office of (the\s+)?/i, "").split(/[(,]/)[0].replace(/\s+/g, " ").trim();
  const org = full && full.length <= 45 ? full : (String(job.org_short || "").trim() || full.slice(0, 45).replace(/\s+\S*$/, ""));
  const post = String(job.post_name || "").trim();
  parts.push(v > 0 || post ? `${org}${place ? " " + place : ""} vacancy ${year}: ${v > 0 ? inr(v) + " " : ""}${post ? post + " " : ""}post${v === 1 ? "" : "s"}.` : `${org}${place ? " " + place : ""} recruitment ${year}.`);
  if (job.application_end) parts.push(`${isWalkin(job) ? "Walk-in on" : "Last date"} ${fmtDate(job.application_end)}.`);
  const hiPost = job.hi && typeof job.hi.post_name === "string" ? job.hi.post_name.replace(/\s*\(.*?\)\s*/g, " ").trim() : "";
  if (hiPost && hiPost.length <= 40 && /[\u0900-\u097F]/.test(hiPost) && [HINDI_BELT, HINDI_BELT_ABBR].some((re) => re.test(`${job.location || ""} ${job.state_hint || ""} ${job.organization || ""} ${job.title || ""}`))) parts.push(`${hiPost} भर्ती ${year}.`);
  if (job.qualification) parts.push(`Qualification: ${String(job.qualification).slice(0, 60)}.`);
  if (job.salary && !/[{}[\]]/.test(String(job.salary)) && String(job.salary).length <= 60) parts.push(`Pay: ${String(job.salary).replace(/\.$/, "")}.`);
  parts.push(isWalkin(job) ? "Venue, documents & official notice." : "Eligibility, how to apply & official link.");
  let d = parts.join(" ");
  if (d.length > 160) d = d.slice(0, 157).replace(/\s+\S*$/, "") + "…";
  return d;
}
function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return esc(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
// Deadlines are Indian dates: count whole calendar days from today in IST (0 = last day today, -1 = closed yesterday).
// (The old "ceil of hours left in server time" kept a job "live" until 05:30 IST the next day and showed "Last day"
// for a whole day after it had closed.)
const TODAY_IST_MS = Date.parse(IST_DATE + "T00:00:00Z");
const BUILT_IST_DAY = new Date(TODAY_IST_MS);   // the IST calendar day of this build (read with getUTC*)
function daysLeft(endIso) {
  if (!endIso) return null;
  const end = Date.parse(String(endIso).slice(0, 10) + "T00:00:00Z");
  if (isNaN(end)) return null;
  return Math.round((end - TODAY_IST_MS) / 86400000);
}
function ageDays(iso) { if (!iso) return null; const t = new Date(String(iso).slice(0, 10) + "T00:00:00+05:30"); return isNaN(t) ? null : (BUILT - t) / 86400000; }
const WALK_MEMO = new WeakMap();
/** A walk-in: there is no "last date to apply", people come on the day the notice prints. */
function isWalkin(job) { if (!job || typeof job !== "object") return false; if (!WALK_MEMO.has(job)) WALK_MEMO.set(job, LIB.applyMode(job) === "walkin"); return WALK_MEMO.get(job); }
const STATUS_MEMO = new WeakMap();   // one answer per record per build (it depends only on the record and the build date)
function statusOf(job) {
  if (job && typeof job === "object" && STATUS_MEMO.has(job)) return STATUS_MEMO.get(job);
  const st = statusOfUncached(job);
  if (job && typeof job === "object") STATUS_MEMO.set(job, st);
  return st;
}
function statusOfUncached(job) {
  // a cancellation / postponement notice of this recruitment (lib.js matchNoticeStatus): not accepting applications
  if (job.notice_status === "cancelled") return { cls: "closed", label: "Cancelled", live: false };
  if (job.notice_status === "postponed") return { cls: "closed", label: "Postponed", live: false };
  // the last date, or a walk-in's interview day (lib.js closesOn): 820 walk-ins had stayed "Open" after their day passed
  const d = daysLeft(LIB.closesOn(job)), walk = isWalkin(job);
  // No last date known: treat as open only while the notice is recent; an undated 2025 notice is not "open" forever.
  if (d === null) { const a = ageDays(job.published); return a !== null && a > STALE_DAYS ? { cls: "closed", label: "Closed", live: false } : { cls: "open", label: "Open", live: true }; }
  if (d < 0) return { cls: "closed", label: "Closed", live: false };
  if (d <= 7) return { cls: "soon", label: walk ? (d === 0 ? "Walk-in today" : d === 1 ? "Walk-in tomorrow" : `Walk-in in ${d} days`) : d === 0 ? "Last day today" : d === 1 ? "Closes tomorrow" : `${d} days left`, live: true };
  return { cls: "open", label: "Open", live: true };
}
// A job is "stale" once its deadline passed more than STALE_DAYS ago.
// Stale jobs keep their own page (SEO) but drop out of active listings/counts.
const STALE_DAYS = Number(SITE.staleDays || 45);
function isStale(job) {
  const d = daysLeft(job.application_end);
  if (d === null) { const a = ageDays(job.published); return a !== null && a > STALE_DAYS * 2; }
  return d < -STALE_DAYS;
}
/* Cloudflare Pages deploys at most 20,000 files, and every job costs up to four (page, Hindi page, app feed file,
   share image) — at 100 new jobs a day the site would stop deploying within weeks. So the optional files exist only
   while they are useful. The Hindi detail page (not crawlable: robots.txt) is written for open jobs and for
   HI_CLOSED_DAYS after the last date; later its URL is answered by /hi/jobs/404.html, which forwards to the English page. */
const HI_CLOSED_DAYS = Number(SITE.hiClosedDays ?? 7);
function hasHiPage(job) {
  if (!(job && job.hi && job.hi.title)) return false;
  const d = daysLeft(job.application_end);
  return d === null ? !isStale(job) : d >= -HI_CLOSED_DAYS;
}
// Listing order: jobs still accepting applications first (newest first), recently closed ones after them.
const liveFirst = (a, b) => (statusOf(a).cls === "closed") - (statusOf(b).cls === "closed") || (b.published || "").localeCompare(a.published || "");
function windowPct(job) {
  if (!job.application_start || !job.application_end) return null;
  const s = new Date(job.application_start + "T00:00:00+05:30");
  const e = new Date(job.application_end + "T23:59:59+05:30");
  if (isNaN(s) || isNaN(e) || e <= s) return null;
  const p = ((BUILT - s) / (e - s)) * 100;
  return Math.max(0, Math.min(100, p));
}
const inr = (n) => (n === 0 || n) ? Number(n).toLocaleString("en-IN") : "—";
function isNew(iso) {
  if (!iso) return false;
  const d = new Date(String(iso).slice(0, 10) + "T00:00:00+05:30");
  if (isNaN(d)) return false;
  const days = (BUILT - d) / 86400000;
  return days >= 0 && days <= 3;
}

/* qualification level(s) for category pages */
const LEVELS = [
  [/post.?grad|master|\bpg\b|m\.?(a|sc|com|tech|e)\b/i, "Post Graduate"],
  [/grad|bachelor|degree|b\.?(a|sc|com|tech|e|ed)\b/i, "Graduate"],
  [/diploma|polytechnic/i, "Diploma"],
  [/\biti\b|industrial training/i, "ITI"],
  [/12th|inter|higher secondary|10\+2|hsc/i, "12th Pass"],
  [/10th|matric|sslc|secondary/i, "10th Pass"],
];
/* ---- Fixed education categories (canonical landing pages) ------- */
const QUALS = [
  { slug: "10th-pass", name: "10th Pass", h1: "Government Jobs for 10th Pass",
    re: /\b10th\b|matric|sslc/i,
    desc: "Latest government job notifications for 10th pass candidates in India — railways, defence, police and state posts, with eligibility, dates and how to apply.",
    intro: [
      "Passing 10th class is a genuine entry point into government service. The railways, defence and paramilitary forces, state police and various state boards all recruit at the matriculation level for posts that offer real security, allowances and a career that can grow through promotions and further study.",
      "Most 10th-level exams test a common core — basic mathematics, reasoning, general awareness and a language — so one steady preparation effort keeps several doors open. Uniformed posts add physical standards, so start fitness work early. Every listing below links to the official notification; always verify the details there before applying." ],
    guideSlugs: ["government-jobs-after-10th", "railway-ntpc-vs-group-d", "government-job-eligibility-india"] },
  { slug: "12th-pass", name: "12th Pass", h1: "Government Jobs for 12th Pass",
    re: /\b12th\b|intermediate|higher secondary|hsc|\+2/i,
    desc: "Latest government job notifications for 12th pass candidates — SSC CHSL, railways, defence, police and state recruitment, with eligibility, dates and how to apply.",
    intro: [
      "Completing 12th opens some of the most popular doors in government recruitment: SSC CHSL for central clerical posts, railway NTPC undergraduate categories, defence entries designed for school-leavers, police constable posts and a wide range of state jobs. These are secure careers you can begin right away — many candidates also complete a degree alongside and step up to graduate-level exams later.",
      "The exams at this level share a familiar core of reasoning, quantitative aptitude, English and general awareness, with skill tests such as typing for some posts. Check each notification's exact eligibility and cut-off dates below, and confirm everything on the official website before you apply." ],
    guideSlugs: ["government-jobs-after-12th", "how-to-join-defence-forces-after-12th", "ssc-cgl-vs-chsl-difference"] },
  { slug: "graduate", name: "Graduate", h1: "Government Jobs for Graduates",
    re: /graduat|bachelor|\bdegree\b|b\.?\s?a\b|b\.?sc|b\.?com/i,
    desc: "Latest government job notifications for graduates — SSC CGL, banking (IBPS/SBI), UPSC, railways, state PSC and PSU recruitment, with eligibility, dates and how to apply.",
    intro: [
      "A graduate degree in any discipline unlocks the widest and best-paying range of government jobs in India: SSC CGL for central ministries, Probationary Officer and Clerk posts in public sector banks, graduate-level railway categories, state PSC services and, for the most ambitious, the UPSC Civil Services. Responsibility, pay and long-term growth are all a step above the school-level entries.",
      "Because most graduate exams test the same core subjects, a single foundation of preparation lets you attempt several of them from one effort. Browse the live notifications below — each page summarises vacancies, eligibility, dates and fees, and links to the official notification for verification." ],
    guideSlugs: ["government-jobs-after-graduation", "ssc-vs-banking-vs-railway-jobs", "how-to-prepare-ssc-cgl"] },
  { slug: "engineering-diploma", name: "Engineering / Diploma", h1: "Government Jobs for Engineers & Diploma Holders",
    // "B.E." / "BE" as a degree, not the word "be" ("Candidates must be residents…" was tagged Engineering on 22 open jobs);
    // the capital "BE" is checked separately, case-sensitively, in qualsOf
    re: /engineer|\bb\.\s?e\b|\bb\.?\s?tech\b|diploma|\biti\b|polytechnic/i,
    desc: "Latest government job notifications for engineering graduates, diploma and ITI holders — technical posts in railways, PSUs, defence research and state departments.",
    intro: [
      "Technical qualifications open a distinct, well-paid track in government recruitment. Engineering graduates are sought by PSUs, railway technical cadres, defence research organisations and junior-engineer posts across departments, while diploma and ITI holders qualify for a large base of technician, apprentice and skilled trade positions.",
      "Technical exams typically combine your discipline's core subjects with general aptitude, so keep both sharp. Eligibility clauses are stricter here — the exact branch, and whether a diploma is accepted where a degree is specified, matter — so read each notification's qualification clause carefully and verify on the official site before applying." ],
    guideSlugs: ["government-jobs-after-graduation", "government-job-eligibility-india", "how-to-read-government-job-notification"] },
  { slug: "post-graduate", name: "Post Graduate", h1: "Government Jobs for Post Graduates",
    // "Master" is a degree only in the qualification text (qualsOf checks MASTER_DEGREE there): in a headline it is a
    // post — "Branch Postmaster" (India Post GDS, 10th pass), "Headmaster", "Station Master"
    re: /post\s?-?graduat|\bm\.?\s?sc\b|\bm\.?\s?tech\b|\bmba\b|\bph\.?\s?d\b|\bpg\b/i,
    desc: "Latest government job notifications for post graduates — specialist officer, research, teaching and senior administrative recruitment across central and state government.",
    intro: [
      "A master's degree qualifies you for the specialist end of government recruitment: specialist officer posts in banks, research and scientific positions, assistant professor and teaching roles, and senior administrative services where a post-graduate qualification is required or gives an edge in the selection.",
      "Post-graduate recruitment is less frequent but more targeted, so track the bodies relevant to your subject closely and keep your documents ready to move quickly when notifications appear. Every listing below carries the key facts and a link to the official notification — always confirm the final eligibility there." ],
    guideSlugs: ["state-psc-vs-upsc-differences", "government-jobs-after-graduation", "interview-tips-government-job-selection"] },
];
// "Post Graduate", "Post-Graduation", "PG", "Master's degree", "M.Sc", "MBA", "Ph.D" (and "Undergraduate") are not a
// graduate qualification: they are removed before the graduate pattern is tried.
const NOT_GRADUATE = /\b(post|under)[\s-]?graduat\w*(\s+degree)?|\bpostgraduat\w*(\s+degree)?|\bp\.?\s?g\.?(?![a-z])(\s+degree)?|\bmaster'?s?(\s+degree)?|\bm\.?\s?(a|sc|com|tech|e|phil|ed|pharm|ca|ba|lib|lisc|sw)\b\.?(\s+degree)?|\bmba\b|\bmca\b|\bph\.?\s?d\b\.?(\s+degree)?/gi;
/** The qualification categories a job's notice names; [] when nothing matches (unknown = open to any qualification:
    no qualification page claims it, the app shows it to everyone, JobPosting leaves educationRequirements out). */
const MASTER_DEGREE = /(?<!\b(post|station|head|quarter|branch|band|drawing|craft|dock|yard|ship|game|web|scrum)[\s-]?)\bmaster(?!['’]?s?\s*(certificate|mariner|trainer|craftsman|card|data|plan))['’]?s?\b/i;
function qualsOf(job) {
  const t = `${job.qualification || ""} ${job.title || ""}`;
  const noPg = t.replace(NOT_GRADUATE, " ");
  return QUALS.filter((q) => (q.slug === "graduate" ? q.re.test(noPg)
    : q.re.test(t) || (q.slug === "engineering-diploma" && /\bBE\b/.test(t)) || (q.slug === "post-graduate" && MASTER_DEGREE.test(job.qualification || ""))));
}
function levelsOf(job) { return qualsOf(job).map((q) => q.name); }

/* ---- States: landing pages + location matcher ------------------- */
// name, slug, and keywords (state name + major cities/abbr) to match location text.
const STATES = [
  { slug: "all-india", name: "All India / Central", kw: ["all india", "central", "pan india", "nationwide", "anywhere in india"] },
  { slug: "andhra-pradesh", name: "Andhra Pradesh", kw: ["andhra", "vijayawada", "visakhapatnam", "guntur", "tirupati", "amaravati", "nellore"] },
  { slug: "arunachal-pradesh", name: "Arunachal Pradesh", kw: ["arunachal", "itanagar"] },
  { slug: "assam", name: "Assam", kw: ["assam", "guwahati", "dispur", "namrup", "dibrugarh", "silchar"] },
  { slug: "bihar", name: "Bihar", kw: ["bihar", "patna", "gaya", "muzaffarpur", "bhagalpur"] },
  { slug: "chhattisgarh", name: "Chhattisgarh", kw: ["chhattisgarh", "raipur", "bhilai", "bilaspur"] },
  { slug: "delhi", name: "Delhi (NCR)", kw: ["delhi", "new delhi", "ncr", "nct"] },
  { slug: "goa", name: "Goa", kw: ["goa", "panaji", "vasco", "margao"] },
  { slug: "gujarat", name: "Gujarat", kw: ["gujarat", "ahmedabad", "surat", "vadodara", "gandhinagar", "rajkot"] },
  { slug: "haryana", name: "Haryana", kw: ["haryana", "gurugram", "gurgaon", "faridabad", "panchkula", "hisar", "rohtak"] },
  { slug: "himachal-pradesh", name: "Himachal Pradesh", kw: ["himachal", "shimla", "dharamshala", "mandi", "solan"] },
  { slug: "jharkhand", name: "Jharkhand", kw: ["jharkhand", "ranchi", "dhanbad", "jamshedpur", "bokaro"] },
  { slug: "karnataka", name: "Karnataka", kw: ["karnataka", "bengaluru", "bangalore", "mysuru", "mysore", "hubli", "mangalore", "belgaum"] },
  { slug: "kerala", name: "Kerala", kw: ["kerala", "thiruvananthapuram", "kochi", "cochin", "kozhikode", "thrissur"] },
  { slug: "madhya-pradesh", name: "Madhya Pradesh", kw: ["madhya pradesh", "bhopal", "indore", "jabalpur", "gwalior", "ujjain"] },
  { slug: "maharashtra", name: "Maharashtra", kw: ["maharashtra", "mumbai", "pune", "nagpur", "nashik", "aurangabad", "thane", "navi mumbai"] },
  { slug: "manipur", name: "Manipur", kw: ["manipur", "imphal"] },
  { slug: "meghalaya", name: "Meghalaya", kw: ["meghalaya", "shillong"] },
  { slug: "mizoram", name: "Mizoram", kw: ["mizoram", "aizawl"] },
  { slug: "nagaland", name: "Nagaland", kw: ["nagaland", "kohima", "dimapur"] },
  { slug: "odisha", name: "Odisha", kw: ["odisha", "orissa", "bhubaneswar", "cuttack", "rourkela"] },
  { slug: "punjab", name: "Punjab", kw: ["punjab", "ludhiana", "amritsar", "jalandhar", "patiala", "mohali", "bathinda"] },
  { slug: "rajasthan", name: "Rajasthan", kw: ["rajasthan", "jaipur", "jodhpur", "udaipur", "kota", "ajmer", "bikaner"] },
  { slug: "sikkim", name: "Sikkim", kw: ["sikkim", "gangtok"] },
  { slug: "tamil-nadu", name: "Tamil Nadu", kw: ["tamil nadu", "chennai", "coimbatore", "madurai", "tiruchirappalli", "trichy", "salem"] },
  { slug: "telangana", name: "Telangana", kw: ["telangana", "hyderabad", "warangal", "nizamabad", "secunderabad"] },
  { slug: "tripura", name: "Tripura", kw: ["tripura", "agartala"] },
  { slug: "uttar-pradesh", name: "Uttar Pradesh", kw: ["uttar pradesh", "lucknow", "kanpur", "noida", "greater noida", "ghaziabad", "varanasi", "agra", "prayagraj", "allahabad", "meerut"] },
  { slug: "uttarakhand", name: "Uttarakhand", kw: ["uttarakhand", "dehradun", "haridwar", "roorkee", "nainital", "haldwani"] },
  { slug: "west-bengal", name: "West Bengal", kw: ["west bengal", "kolkata", "calcutta", "howrah", "durgapur", "siliguri", "asansol"] },
  { slug: "jammu-kashmir", name: "Jammu & Kashmir", kw: ["jammu", "kashmir", "srinagar"] },
];
/* ---- Gulf / overseas: country landing pages ---------------------- */
const GULF = [
  { slug: "uae", name: "UAE", kw: ["uae", "united arab emirates", "dubai", "abu dhabi", "sharjah", "ajman", "ras al khaimah", "fujairah"] },
  { slug: "saudi-arabia", name: "Saudi Arabia", kw: ["saudi", "ksa", "riyadh", "jeddah", "dammam", "jubail", "mecca", "medina", "yanbu"] },
  { slug: "qatar", name: "Qatar", kw: ["qatar", "doha"] },
  { slug: "kuwait", name: "Kuwait", kw: ["kuwait"] },
  { slug: "oman", name: "Oman", kw: ["oman", "muscat", "sohar", "salalah"] },
  { slug: "bahrain", name: "Bahrain", kw: ["bahrain", "manama"] },
];
function gulfOf(job) {
  const t = `${job.location || ""} ${job.title || ""} ${job.organization || ""}`.toLowerCase();
  return GULF.find((g) => g.kw.some((k) => new RegExp(`\\b${k}\\b`).test(t))) || null;
}
function isGulf(job) { return !!gulfOf(job); }
// State recruiting bodies, for notices that carry no location ("RPSC", "UPESSC", "OUSSSC" …).
const STATE_BODIES = {
  "uttar-pradesh": /\b(UPSSSC|UPPSC|UPESSC|UPPRPB|UPPCL|UPRVUNL|UPSRTC|UPHESC|UPSESSB|UPBEB|UPNHM)\b/,
  "bihar": /\b(BPSC|BSSC|CSBC|BPSSC|BCECEB|BSPHCL|BTSC|BSEB|SHSB)\b/,
  "jharkhand": /\b(JSSC|JPSC|JUVNL)\b/,
  "rajasthan": /\b(RPSC|RSMSSB|RSSB|RVUNL|RRVUNL|JVVNL|AVVNL|RAJUVAS)\b/,
  "madhya-pradesh": /\b(MPPSC|MPESB|MPPEB|MPPKVVCL|MPSOS)\b/,
  "haryana": /\b(HPSC|HSSC|HVPNL|DHBVN|UHBVN)\b/,
  "punjab": /\b(PPSC|PSSSB|PSPCL|PSTCL)\b/,
  "himachal-pradesh": /\b(HPPSC|HPRCA|HPSSC|HPSEBL)\b/,
  "uttarakhand": /\b(UKPSC|UKSSSC|UKMSSB|UJVNL)\b/,
  "gujarat": /\b(GPSC|GSSSB|GPRB|GSECL|GUVNL|OJAS|GSRTC)\b/,
  "maharashtra": /\b(MPSC|MAHAGENCO|MAHATRANSCO|MSRTC|MHADA)\b/,
  "karnataka": /\b(KPSC|KEA|KPTCL|BESCOM)\b/,
  "tamil-nadu": /\b(TNPSC|TNUSRB|TNMRB|TANGEDCO|TNSTC)\b/,
  "andhra-pradesh": /\b(APPSC|APSLPRB|APTRANSCO)\b/,
  "telangana": /\b(TSPSC|TGPSC|TSLPRB|TGLPRB|TSGENCO|TSNPDCL|TSSPDCL)\b/,
  "odisha": /\b(OPSC|OSSC|OSSSC|OUSSSC|OSEPA|OPTCL|OHPC|OPRB)\b/,
  "west-bengal": /\b(WBPSC|WBSSC|WBPRB|WBSEDCL|WBHRB)\b/,
  "assam": /\b(ADRE|APDCL|SEBA)\b|\bAPSC\b(?!.*andhra)/,
  "chhattisgarh": /\b(CGPSC|CSPDCL|VYAPAM)\b/i,
  "jammu-kashmir": /\b(JKSSB|JKPSC)\b/,
  "delhi": /\b(DSSSB|DSEU|DMRC|DJB|NDMC)\b/,
  "tripura": /\b(TPSC|JRBT)\b/,
};
// Central bodies that sit in a district (AIIMS Gorakhpur, IIT Dharwad, ECHS…) recruit for all of India: no district rule.
const CENTRAL_BODY = /\b(AIIMS|IITs?|IIMs?|NITs?|IISER|IIITs?|IISc|NISER|ICAR|CSIR|DRDO|ISRO|BARC|ICMR|ESIC|EPFO|KVS|Kendriya Vidyalaya|NVS|Navodaya|JIPMER|PGIMER|Central University|ECHS|Cantonment|Army|Air Force|Navy|Coast Guard|BSF|CRPF|CISF|ITBP|SSB|Assam Rifles|Railways?|RRC|RRB|NHAI|AAI|ONGC|NTPC|BHEL|GAIL|IOCL|HPCL|BPCL|Coal India|SAIL|NMDC|BEL|HAL|Ordnance|Port Authority|Sainik School|Indian Institute|National Institute)\b/i;
// National banks named after a state still recruit for all of India.
const NATIONAL_NAMES = /punjab (national|& sind|and sind) bank|bank of maharashtra|bank of baroda|central bank|indian (overseas )?bank|state bank|bank of india|canara bank|union bank|uco bank|idbi bank/i;
function inferState(job) {
  const text = `${job.organization || ""} ${job.org_short || ""} ${job.title || ""}`;
  if (NATIONAL_NAMES.test(text)) return [];
  const byBody = STATES.filter((s) => STATE_BODIES[s.slug] && STATE_BODIES[s.slug].test(text));
  if (byBody.length === 1) return byBody;
  const low = text.toLowerCase();
  const byName = STATES.filter((s) => s.slug !== "all-india" && new RegExp(`\\b${s.kw[0]}\\b`).test(low));
  if (byName.length === 1) return byName;
  if (byName.length > 1) return [];
  // A district names its state ("Zilla Panchayat, Dharwad"), except for central bodies located there (AIIMS, IITs…).
  if (!CENTRAL_BODY.test(text)) { const d = DISTRICTS.districtState(text); if (d) return STATES.filter((s) => s.slug === d); }
  const byCity = statesNamed(low, low, (s) => s.kw.slice(1));
  return byCity.length === 1 ? byCity : [];
}
const STATES_MEMO = new WeakMap();
function statesOf(job) {
  if (job && typeof job === "object") { if (!STATES_MEMO.has(job)) STATES_MEMO.set(job, statesOfUncached(job)); return STATES_MEMO.get(job); }
  return statesOfUncached(job);
}
// A state keyword counts only as a whole word: "Lakhisarai" (Bihar) holds "hisar", "Sriharikota" holds "kota", and
// a substring test filed 25 jobs under the wrong state (their alerts went to that state's phones).
const KW_RE = new Map();
function hasKw(text, k) {
  let re = KW_RE.get(k);
  if (!re) { re = new RegExp(`(^|[^a-z])${k}([^a-z]|$)`); KW_RE.set(k, re); }
  return re.test(text);
}
// Towns two states have, and a word that is also a market: [keyword, whose it is, what says it is not that state, whose it is then]
const SHARED_TOWNS = [["bilaspur", "chhattisgarh", /himachal|\bh\.? ?p\b|\baiims\b/, "himachal-pradesh"], ["aurangabad", "maharashtra", /\bbihar\b/, "bihar"], ["udaipur", "rajasthan", /\btripura\b/, "tripura"], ["mandi", "himachal-pradesh", /\b(krishi|upaj|samit[iy]|parishad|board)\b/, ""]];
/** The states whose keywords a text holds. `all` = everything known about the job, to tell two towns of one name apart. */
function statesNamed(text, all, kws = (s) => s.kw) {
  const other = SHARED_TOWNS.filter(([town, , not]) => hasKw(text, town) && not.test(all));
  return STATES.filter((s) => s.slug !== "all-india" && (kws(s).some((k) => hasKw(text, k) && !other.some(([town, slug]) => town === k && slug === s.slug)) || other.some((x) => x[3] === s.slug)));
}
function statesOfUncached(job) {
  // Overseas roles must never fall into the Indian state buckets.
  if (isGulf(job)) return [];
  const loc = String(job.location || "").toLowerCase();
  // All-India jobs go under the central bucket (anyone can apply regardless of state).
  if (loc && STATES[0].kw.some((k) => hasKw(loc, k))) return [STATES[0]];
  const matched = loc ? statesNamed(loc, `${loc} ${job.organization || ""} ${job.title || ""}`.toLowerCase()) : [];
  if (matched.length) return matched;
  // Union territories without a page of their own stay in the central bucket (a Kochi employer hiring in Andaman is not a Kerala job).
  if (/andaman|nicobar|lakshadweep|puducherry|pondicherry|ladakh|chandigarh|dadra|daman|\bdiu\b/.test(loc)) return [STATES[0]];
  const body = `${job.organization || ""} ${job.org_short || ""} ${job.title || ""}`;
  const central = CENTRAL_BODY.test(body) || NATIONAL_NAMES.test(body);
  const dLoc = central ? "" : DISTRICTS.districtState(loc);
  if (dLoc) return STATES.filter((s) => s.slug === dLoc);
  // No location, or one that names no state: the recruiting body usually tells us (a state PSC, a state department).
  const inferred = inferState(job);
  if (inferred.length) return inferred;
  // Last: a state-government or district web address (bhadrak.odisha.gov.in, vijayapura.dcourts.gov.in).
  if (!central) for (const u of [job.official_website, job.apply_link, job.official_notification]) {
    const d = DISTRICTS.domainState(u);
    if (d) return STATES.filter((s) => s.slug === d);
  }
  return [STATES[0]];
}


/* parse "Rs 25,500 - 1,51,100 per month" -> {min,max,unit} for structured salary */
function parseSalary(s) {
  if (s == null) return null;
  // Accept numbers or objects the AI may return, not just strings.
  if (typeof s === "number") return s > 99 ? { min: s, max: s, unit: "MONTH" } : null;
  if (typeof s !== "string") { try { s = String(s); } catch { return null; } }
  if (/\bper\s+(lecture|class|session|visit|period|case|sitting|assignment)\b/i.test(s)) return null;   // not a pay period Google has a unit for
  // Lakh / crore / CTC amounts, foreign currencies, pay bands and pre-revised scales, and texts that give two pay periods
  // ("Rs.16,140 per month (@ Rs.538 per day)") cannot be one min–max per unit: "₹90 Lakhs to ₹160 Lakhs" became ₹160 a year.
  if (/\b(lakhs?|lacs?|crores?|ctc|lpa)\b|\bpay\s*band\b|\bpb-?\s?[1-4]\b|pre-?revised|\b6th\s+cpc\b|\b(usd|eur|gbp|aed|sar|qar|kwd|omr)\b|[$€£]/i.test(s)) return null;
  if ([/\bper\s+(month|mensem)\b|\bp\.?\s?m\.?(?![a-z])|\bmonthly\b|\/-?\s*month\b/i, /\bper\s+day\b|\bdaily\b|\/\s*day\b/i, /\bper\s+(hour|hr)\b|\bhourly\b/i, /\bper\s+(year|annum)\b|\bannual(ly)?\b|\byearly\b/i].filter((re) => re.test(s)).length > 1) return null;
  // Grade pay ("Rs.36900-135100 with Grade Pay 4800") and years are not salary amounts; an unbounded mix is left out.
  const clean = s.replace(/grade\s*pay\D{0,8}[\d,]+/gi, " ").replace(/\b(19|20)\d{2}\b(?!,)/g, " ");
  let nums = (clean.match(/\d[\d,]*/g) || []).map((x) => Number(x.replace(/,/g, ""))).filter((n) => n > 99);
  if (nums.length > 1 && Math.max(...nums) >= 5000) nums = nums.filter((n) => n >= 1000);
  if (!nums.length) return null;
  // whole words only: "Pay Matrix" must not read as "p.a." (43 live jobs showed a monthly scale as a yearly salary)
  const unit = /\bper\s+(year|annum)\b|\bp\.\s?a\.?(?![a-z])|\bpa\b|\blpa\b|\bannual(ly)?\b|\byearly\b|\/-?\s*(year|annum)\b/i.test(s) ? "YEAR"
    : /\bper\s+(hour|hr)\b|\bhourly\b|\/\s*(hour|hr)\b/i.test(s) ? "HOUR"
    : /\bper\s+day\b|\bdaily\b|\bper\s+diem\b|\/\s*day\b|\bdaily\s+wages?\b/i.test(s) ? "DAY" : "MONTH";
  return { min: Math.min(...nums), max: Math.max(...nums), unit };
}

/* ---- Shared chrome ---------------------------------------------- */
const FONTS =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,700;12..96,800&family=Public+Sans:wght@400;500;600;700&family=Spline+Sans+Mono:wght@400;500;600&display=swap';

function head(o) {
  const ldJson = (x) =>
    JSON.stringify(x)
      .replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  const ldBlocks = (o.ld || [])
    .map((x) => `<script type="application/ld+json">${ldJson(x)}</script>`)
    .join("");
  // AdSense goes on every page that has content of its own. Google forbids ads on screens without it, so error pages
  // (noAds) and pages we keep out of search because they are thin (noindex: headline-only jobs, empty lists) have none.
  const ads = SITE.adsenseId && !o.noAds && !o.noindex;
  const adsense = ads
    ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${SITE.adsenseId}" crossorigin="anonymous"></script>`
    : "";
  // App bar for Android visitors: rendered in every page but hidden unless a tiny inline script (run before the first
  // paint, so nothing shifts) sees an Android browser that hasn't closed it in the last 14 days. Not on /app/ itself.
  const appBar = String(o.canonical || "").endsWith("/app/") ? "" : appBarHtml(o.lang === "hi", (String(o.canonical || "").match(/\/jobs\/([^/]+)\/$/) || [])[1]);
  return `<!doctype html>
<html lang="${o.lang || "en"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="nv-build" content="${BUILD_ID}">
${SITE.adsenseId ? `<meta name="google-adsense-account" content="${esc(SITE.adsenseId)}">\n` : ""}<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.desc)}">
<link rel="canonical" href="${esc(o.canonical)}">
${(o.alternates || []).map((a) => `<link rel="alternate" hreflang="${a.hreflang}" href="${esc(a.href)}">`).join("\n")}
<meta name="theme-color" content="#14213D">
<meta name="robots" content="${o.noindex ? "noindex, follow" : "index, follow, max-image-preview:large"}">
<meta property="og:type" content="${o.ogType || "website"}">
${o.published ? `<meta property="article:published_time" content="${o.published}">` : ""}
${o.modified || o.published ? `<meta property="article:modified_time" content="${o.modified || o.published}">` : ""}
<meta property="og:site_name" content="${esc(SITE.brand)}">
<meta property="og:locale" content="${SITE.locale}">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.desc)}">
<meta property="og:url" content="${esc(o.canonical)}">
<meta property="og:image" content="${o.image || SITE.url + "/og.png"}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(o.title)}">
<meta name="twitter:description" content="${esc(o.desc)}">
<meta name="twitter:image" content="${o.image || SITE.url + "/og.png"}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="alternate" type="application/rss+xml" title="${esc(SITE.brand)} Jobs" href="/feed.xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="${FONTS}"></noscript>
${o.lang === "hi" ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700&display=swap" media="print" onload="this.media='all'">` : ""}
<link rel="stylesheet" href="/styles.css?v=${ASSET_V["styles.css"]}">
${appBar ? `<script>try{var u=navigator.userAgent;if(/Android/i.test(u)&&u.indexOf("; wv)")<0&&!(+localStorage.getItem("nv_appbar_x")>Date.now()))document.documentElement.classList.add("show-app")}catch(e){}</script>` : ""}
${adsense}
${SITE.webAdsHead || ""}
${ldBlocks}
</head>
<body${SITE.adsenseId && !ads ? ' class="no-ads"' : ""}>
<a class="skip" href="#main">Skip to content</a>
<header class="site-head"><div class="wrap">
  <a class="brand" href="/" aria-label="${esc(SITE.brand)} home">
    <span class="mark" aria-hidden="true">N<span class="dot">.</span></span>
    <span class="word">News-Views<span class="dot">.</span>in</span>
  </a>
  <button class="nav-toggle" type="button" aria-label="Open menu" aria-expanded="false"><span></span><span></span><span></span></button>
  <nav class="nav" aria-label="Primary">
${o.lang === "hi" ? `    <a href="/hi/">नौकरी</a>
    <a href="/hi/updates/result/">रिजल्ट</a>
    <a href="/hi/updates/admit-card/">एडमिट कार्ड</a>
    <a href="/hi/updates/answer-key/">आंसर की</a>
    <a href="/hi/exam/">परीक्षाएँ</a>
    <a href="/hi/tools/photo-resizer/">फोटो रिसाइज़</a>
    <a href="/quiz/">क्विज़</a>` : `    <a href="/">Jobs</a>
    <a href="/latest/">Latest</a>
    <a href="/updates/result/">Results</a>
    <a href="/updates/admit-card/">Admit Card</a>
    <a href="/tools/">Tools</a>
    <a href="/news/">Current Affairs</a>
    <a href="/exam/">Exams</a>
    <a href="/state/">States</a>`}
    <a class="lang-switch" href="${esc(o.langSwitch || (o.lang === "hi" ? "/" : "/hi/"))}" lang="${o.lang === "hi" ? "en" : "hi"}">${o.lang === "hi" ? "English" : "हिंदी"}</a>
  </nav>
</div></header>${appBar}`;
}

/* "Get the app" strip for Android visitors (see head()). Goes to the Play listing once config.json playUrl is set — with
   an install referrer, so Play Console shows how many installs the site brings — and to /app/ until then. */
// on a job page the Play referrer names the job (utm_content=job:<id>): the app opens it after the install (play/Referrer.kt)
function appBarHtml(hindi, jobId) {
  const play = SITE.playUrl || "";
  const ref = `utm_source=news-views.in&utm_medium=app_bar${jobId ? `&utm_content=job:${jobId}` : ""}`;
  const href = play ? `${play}${play.includes("?") ? "&" : "?"}referrer=${encodeURIComponent(ref)}` : "/app/";
  const text = hindi ? `<b>सरकारी रडार ऐप</b> — आपके राज्य और योग्यता की नई सरकारी नौकरी का अलर्ट, मुफ़्त` : `<b>Sarkari Radar app</b> — free alerts for new govt jobs in your state &amp; qualification`;
  return `\n<div class="app-bar" role="region" aria-label="${hindi ? "एंड्रॉइड ऐप" : "Android app"}"><div class="wrap"><span class="app-bar-text">${text}</span><a class="app-bar-go" href="${esc(href)}"${play ? ` rel="noopener"` : ""}>${hindi ? "ऐप लें" : "Get app"}</a><button class="app-bar-x" type="button" aria-label="${hindi ? "बंद करें" : "Close"}">&times;</button></div></div>`;
}

/* Share images (og.js): rendered only in the Cloudflare Pages build (CF_PAGES) or with OG=1, never in GitHub Actions.
   Pages point at their own image only if it was actually produced; otherwise the generic /og.png. */
let OG_SET = new Set();
const ogImage = (file) => OG_SET.has(file) ? `${SITE.url}/${file}` : undefined;
function makeShareImages(jobs, updates) {
  if (process.env.GITHUB_ACTIONS || !(process.env.CF_PAGES || process.env.OG === "1")) return;
  const fact = (n, w) => n ? `${inr(n)} ${w}` : "";
  // Optional files (see hasHiPage): only what is being shared now gets its own image — open jobs, newest first, and
  // the newest updates; every other page uses /og.png. Also keeps the Cloudflare build short.
  const newest = (a, b) => String(b.published || b.date || "").localeCompare(String(a.published || a.date || ""));
  const items = [
    ...jobs.filter((j) => statusOf(j).live).sort(newest).slice(0, OG_MAX_JOBS).map((j) => ({ file: `og/jobs/${j.id}.png`, kicker: `${orgKey(j) || "Govt job"} · Recruitment`, title: j.title,
      facts: [fact(Number(j.total_vacancies), Number(j.total_vacancies) === 1 ? "post" : "posts"), j.application_end ? `${isWalkin(j) ? "Walk-in" : "Last date"} ${fmtDate(j.application_end)}` : "", levelsOf(j)[0] || ""] })),
    ...updates.filter((u) => UPDATE_TYPES[u.type]).slice(0, OG_MAX_UPDATES).map((u) => ({ file: `og/updates/${u.id}.png`, kicker: `${u.org_short || "Update"} · ${UPDATE_TYPES[u.type].label}`,
      title: u.title, facts: [UPDATE_TYPES[u.type].label, u.date ? fmtDate(String(u.date).slice(0, 10)) : ""] })),
  ];
  try { items.unshift(...require("./holiday-pages.js").images(SITE.url)); } catch (e) { console.log("Holiday pictures skipped: " + e.message); }
  try { items.unshift(...require("./da-pages.js").images()); } catch (e) { console.log("DA pictures skipped: " + e.message); }
  try { items.unshift(...require("./salary-posts.js").images()); } catch (e) { console.log("Salary pictures skipped: " + e.message); }
  try { items.unshift(...require("./exam-calendar.js").images()); } catch (e) { console.log("Exam calendar pictures skipped: " + e.message); }
  try { items.unshift(...require("./near.js").images()); } catch (e) { console.log("City pictures skipped: " + e.message); }
  try { items.unshift(...require("./date-sheet.js").images()); } catch (e) { console.log("Date sheet pictures skipped: " + e.message); }
  const manifest = path.join(require("os").tmpdir(), `nv-og-${process.pid}.json`);
  try {
    fs.writeFileSync(manifest, JSON.stringify(items));
    require("child_process").execFileSync(process.execPath, [path.join(ROOT, "og.js"), manifest, DIST], { stdio: "inherit", timeout: 12 * 60 * 1000 });
  } catch (e) { console.log("Share images skipped: " + e.message); }
  OG_SET = new Set(items.map((it) => it.file).filter((f) => fs.existsSync(path.join(DIST, f))));
}
// Telegram channel (data/telegram.json, refreshed by tools-dev/telegram-info.js). The "Join" buttons appear only
// once the channel is really reachable by the bot, so nothing broken is ever shown.
let TG = null;
function readTelegram() { try { const t = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "telegram.json"), "utf8")); return t && t.link ? t : null; } catch { return null; } }
const tgCta = (what) => TG ? `<p class="tg-cta"><a href="${esc(TG.link)}" target="_blank" rel="noopener">📢 Get ${what} first on Telegram — join ${esc(TG.username ? "@" + TG.username : (TG.title || "our channel"))}${TG.members >= 100 ? ` (${inr(TG.members)} members)` : ""} &rarr;</a></p>` : "";
/* Which pages the home page and the footer of every page point at. Search Console, 25 Dec 2026: of the 4,145 jobs listed
   in the last month Google had shown 9, and 8 of those had 200+ posts, while the home page spread its weight over 323 job
   links and the footer named the newest eight, most of them single posts. So both name the strongest pages now. */
function strength(j) {
  const left = j.application_end ? daysLeft(j.application_end) : null, age = Math.max(0, -(daysLeft(j.published) || 0));
  return Math.log10((Number(j.total_vacancies) || 0) + 1) * 10 + (MAJOR_RECRUITER.test(`${j.org_short || ""} ${j.title || ""}`) ? 5 : 0) - age * 0.5 - (left !== null && left < 3 ? 15 : 0);
}
const strongJobs = (jobs, n, days = Infinity) => jobs.filter((j) => statusOf(j).live && !LIB.factless(j) && !j.notice_status && -(daysLeft(j.published) || 0) <= days)
  .map((j) => [strength(j), j]).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]);
/** Results and admit cards of the last week, the big exams and commissions first. */
const strongUpdates = (updates, n, type) => (updates || []).filter((u) => (!type || u.type === type) && -(daysLeft(String(u.date || "").slice(0, 10)) || 0) <= 7)
  .map((u, i) => [MAJOR_RECRUITER.test(`${u.org_short || ""} ${u.title || ""}`) ? 0 : 1, i, u]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, n).map((x) => x[2]);
let FOOT_LATEST = "";
function footLatest(jobs, updates) {
  const J = strongJobs(jobs, 8, 4);
  const U = strongUpdates(updates, 6);
  return `<nav class="foot-latest" aria-label="Latest notifications">
    <div><h2>New recruitments</h2><ul>${J.map((j) => `<li><a href="/jobs/${esc(j.id)}/">${esc(j.title)}</a></li>`).join("")}</ul></div>
    <div><h2>Latest results &amp; admit cards</h2><ul>${U.map((u) => `<li><a href="/updates/${esc(u.id)}/">${esc(u.title)}</a></li>`).join("")}</ul></div>
  </nav>`;
}
function foot() {
  return `<footer class="site-foot"><div class="wrap">
  ${FOOT_LATEST}
  <span>&copy; ${BUILT.getFullYear()} ${esc(SITE.brand)} &middot; Updated <time datetime="${BUILT.toISOString()}">${fmtDate(IST_DATE)}, ${IST_TIME} IST</time></span>
  <span class="links">
    <a href="/about/">About</a>
    <a href="/editorial-policy/">How we verify</a>
    <a href="/contact/">Contact</a>
    <a href="/privacy-policy/">Privacy</a>
    <a href="/app/">Android app</a>
    <a href="/disclaimer/">Disclaimer</a>
    <a href="/terms/">Terms</a>
    <a href="/gulf/">Gulf jobs</a>
    <a href="/guides/">Guides</a>
    <a href="/exam/">All exams</a>
    <a href="/jobs/">All jobs</a>
    <a href="/tools/photo-resizer/">Photo resizer</a>
    <a href="/tools/exam-photo-signature-size/">Photo size by exam</a>
    <a href="/tools/income-tax-calculator/">Income tax calculator</a>
    <a href="/salary/">Salary by post</a>
    <a href="/salary/hra-city-list/">HRA city list</a>
    <a href="/tools/pension-calculator/">Pension calculator</a>
    <a href="/tools/gratuity-calculator/">Gratuity calculator</a>
    <a href="/tools/ups-vs-nps-calculator/">UPS vs NPS</a>
    <a href="/tools/job-eligibility-finder/">Job eligibility finder</a>
    <a href="/tools/age-calculator/">Age calculator</a>
    <a href="/tools/amount-in-words/">Amount in words</a>
    <a href="/tools/date-of-birth-in-words/">Date of birth in words</a>
    <a href="/tools/hindi-numbers-1-to-100/">Hindi numbers 1 to 100</a>
    <a href="/tools/kruti-dev-to-unicode/">Kruti Dev to Unicode</a>
    <a href="/tools/hindi-typing-test/">Hindi typing test</a>${CAL.foot()}${DSH.foot()}${DA.foot()}${HOL.foot()}
    <a href="/quiz/">Daily quiz</a>
    <a href="/latest/">Latest jobs</a>
    <a href="/closing-soon/">Closing soon</a>
    <a href="/walk-in-interview/">Walk-in interviews</a>${NEAR.foot()}
    <a href="/jobs-without-exam/">Jobs without exam</a>
    <a href="/apprentice/">Apprentice jobs</a>
    <a href="/vacancy-tracker/">Vacancy tracker</a>
    <a href="/updates/">Updates</a>
    <a href="/updates/answer-key/">Answer keys</a>
    <a href="/feed.xml">RSS</a>${TG ? `\n    <a href="${esc(TG.link)}" target="_blank" rel="noopener">Telegram</a>` : ""}
  </span>
  <p class="foot-edu">${QUALS.map((q) => `<a href="/qualification/${q.slug}/">${esc(q.name)} jobs</a>`).join(" &middot; ")}</p>
  <p class="foot-note">${esc(SITE.brand)} is an independent information website. It is not a government website and is not affiliated with any government body or recruiting organisation. Always confirm details on the official website before you apply. <span lang="hi">यह एक स्वतंत्र सूचना वेबसाइट है — कोई सरकारी वेबसाइट नहीं है और किसी सरकारी संस्था से संबद्ध नहीं है।</span></p>
</div></footer>
<script src="/site.js?v=${ASSET_V["site.js"]}" defer></script>
</body></html>`;
}

// Who we are, in one place: the homepage and the About page both carry this Organization + WebSite data (linked by
// @id), so Google ties the name "News-Views.in" to this site and to what it actually is. sameAs lists only real profiles.
const orgId = () => SITE.url + "/#organization";
const websiteId = () => SITE.url + "/#website";
// in order of preference; Google suggests the lowercase domain as the last fallback
const brandAlt = () => [...new Set([SITE.name, SITE.name.replace(/-/g, ""), SITE.url.replace(/^https?:\/\/(www\.)?/, "").toLowerCase()])];   // News-Views, NewsViews, news-views.in
function orgLd() {
  return { "@context": "https://schema.org", "@type": "Organization", "@id": orgId(), name: SITE.brand, alternateName: brandAlt(),
    url: SITE.url + "/", logo: { "@type": "ImageObject", url: SITE.url + "/icon-512.png", width: 512, height: 512 },
    description: `${SITE.brand} is an independent Indian website for government jobs: Sarkari Naukri notifications, results, admit cards and answer keys in English and Hindi, each linked to its official source, with exam-preparation guides and free tools. It is not a government body and never charges candidates a fee.`,
    publishingPrinciples: SITE.url + "/editorial-policy/", areaServed: { "@type": "Country", name: "India" }, knowsLanguage: ["en", "hi"],
    ...(TG && TG.username ? { sameAs: [`https://t.me/${TG.username}`] } : {}) };
}
function websiteLd() {
  return { "@context": "https://schema.org", "@type": "WebSite", "@id": websiteId(), name: SITE.brand, alternateName: brandAlt(),
    url: SITE.url + "/", inLanguage: ["en-IN", "hi-IN"], publisher: { "@id": orgId() },
    potentialAction: { "@type": "SearchAction", target: `${SITE.url}/?q={search_term_string}`, "query-input": "required name=search_term_string" } };
}

function breadcrumbLd(trail) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({
      "@type": "ListItem", position: i + 1, name: t.name,
      ...(t.url ? { item: t.url } : {}),
    })),
  };
}

/* ---- Components -------------------------------------------------- */
/* Long listings: rich cards for the first `rich` jobs, then one compact line per job. Every job stays linked from the
   hub (Googlebot re-crawls hubs daily and finds new pages there) while hub pages drop from ~1 MB to ~150 KB, which
   matters on Indian mobile networks and for Core Web Vitals. Search runs on /search.json, not on page markup. */
function jobLine(job) {
  const st = statusOf(job);
  const meta = [job.total_vacancies ? plural(job.total_vacancies, "post") : "", st.cls === "closed" ? "closed" : job.application_end ? `${isWalkin(job) ? "walk-in" : "last date"} ${fmtDate(job.application_end)}` : ""].filter(Boolean).join(" &middot; ");
  return `<li><a href="/jobs/${esc(job.id)}/">${esc(job.title)}</a>${meta ? ` <span class="jl-meta${st.cls === "soon" ? " soon" : ""}">${meta}</span>` : ""}</li>`;
}
/** One responsive ad unit after the 6th card of a list (only when the list goes on after it, and only with ad IDs). */
function withListAd(items, label) {
  const ad = label && items.length > 6 ? adSlot(label, { format: "responsive", tag: "div" }) : "";
  return ad ? [...items.slice(0, 6), `<li class="ad-li">${ad}</li>`, ...items.slice(6)] : items;
}
// Hub pages stay under ~250 KB (config hubMaxLines): /jobs/ and the big qualification pages had grown to 440–570 KB
// with 2,000+ one-line links. The rest of a long list is reachable through the state, state × qualification and
// department pages, the homepage search and the sitemap.
function jobList(list, { rich = 40, id = "", moreTitle = "More jobs", ad = "", maxLines = Number(SITE.hubMaxLines || 700) } = {}) {
  const cards = list.slice(0, rich), all = list.slice(rich), rest = all.slice(0, maxLines), cut = all.length - rest.length;
  return `<ul class="jobs"${id ? ` id="${id}"` : ""}>${withListAd(cards.map(jobCard), ad).join("\n")}</ul>` +
    (rest.length ? `<h2 class="section-h more-h">${esc(moreTitle)} <span class="grp-count">${all.length}</span></h2><ul class="joblines">${rest.map(jobLine).join("")}</ul>` : "") +
    (cut > 0 ? `<p class="more-note">${inr(cut)} more listings are not shown here. Find them by <a href="/state/">state</a>, on the <a href="/">homepage search</a>, or among the jobs <a href="/closing-soon/">closing soon</a>.</p>` : "");
}
function jobCard(job) {
  const st = statusOf(job);
  return `<li><a class="job" href="/jobs/${esc(job.id)}/">
    <div class="job-top">
      <span class="org-tag">${esc(orgKey(job) || job.organization)}</span>
      ${qualsOf(job).slice(0,2).map((q)=>`<span class="qual-tag">${esc(q.name)}</span>`).join("")}
      ${st.live && isNew(job.published) ? `<span class="new-badge">NEW</span>` : ""}
      <span class="status ${st.cls}">${esc(st.label)}</span>
    </div>
    <h2>${esc(job.title)}</h2>
    <p class="post">${esc(job.post_name || "")}</p>
    <div class="meta">
      ${job.total_vacancies ? `<span class="stat"><span class="n">${inr(job.total_vacancies)}</span><span class="l">${Number(job.total_vacancies) === 1 ? "Post" : "Posts"}</span></span>` : ""}
      ${job.age_max ? `<span class="stat"><span class="n">${(job.age_min ? job.age_min + "&ndash;" : "up to ") + job.age_max}</span><span class="l">Age</span></span>` : ""}
      <span class="deadline${st.cls === "soon" ? " soon" : ""}">${job.application_end ? `${st.cls === "closed" ? "Closed on" : isWalkin(job) ? "Walk-in" : "Last date"} <b>${fmtDate(job.application_end)}</b>` : `Published <b>${fmtDate(job.published)}</b>`}</span>
    </div>
  </a></li>`;
}

function chips(levels, orgs) {
  const org = orgs.slice(0, 8).map((o) =>
    `<a class="chip chip-org" href="/organization/${slug(o.short)}/">${esc(o.short)}</a>`).join("");
  return `<nav class="chips" aria-label="Browse jobs">
    <span class="chips-label">By department</span>${org}
  </nav>`;
}

function eduSection(qualCounts) {
  const card = (q) => {
    const n = qualCounts.get(q.slug) || 0;
    return `<li><a class="edu-card" href="/qualification/${q.slug}/">
      <span class="edu-count">${n}</span>
      <span class="edu-name">${esc(q.name)}</span>
      <span class="edu-sub">${n === 1 ? "live notification" : "live notifications"}</span>
      <span class="readmore">View jobs &rarr;</span>
    </a></li>`;
  };
  return `<section class="edu-browse">
    <h2 class="section-h">Find jobs by your education</h2>
    <ul class="edu-grid">${QUALS.map(card).join("\n")}</ul>
  </section>`;
}


/* ---- Results / Admit Cards / Answer Keys / Exam Dates ------------ */
const UPDATE_TYPES = {
  "result":     { label: "Result",     plural: "Results" },
  "admit-card": { label: "Admit Card", plural: "Admit Cards" },
  "answer-key": { label: "Answer Key", plural: "Answer Keys" },
  "exam-date":  { label: "Exam Date",  plural: "Exam Dates" },
};
function readUpdates() {
  try {
    const u = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "updates.json"), "utf8"));
    return u.filter((x) => UPDATE_TYPES[x.type]).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  } catch { return []; }
}
/** Updates older than the newest 800 (data/updates-archive.json, written by lib.js saveUpdates): their pages stay
    live and linked from exam hubs and organisation pages; the app feed, search, home and lists use the recent window. */
let ARCHIVED_UPD = new Set();
function readUpdatesArchive(recent) {
  const ids = new Set(recent.map((u) => u.id));
  return LIB.readUpdatesArchive().filter((x) => x && x.id && UPDATE_TYPES[x.type] && !ids.has(x.id))
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}
/* ---- News & Views: current affairs + notification analysis ------- */
const NEWS_TYPES = { "current-affairs": "Current Affairs", analysis: "Analysis" };
function readNews() {
  try {
    const n = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "news.json"), "utf8"));
    return (Array.isArray(n) ? n : [])
      .filter((a) => a && a.id && a.title && Array.isArray(a.body) && a.body.length)
      .map((a) => ({ ...a, id: String(a.id).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") }))
      .filter((a) => a.id.length >= 2)
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  } catch { return []; }
}
function newsCard(a) {
  return `<li><a class="update" href="/news/${esc(a.id)}/">
    <span class="upd-type upd-${a.type === "analysis" ? "answer-key" : "result"}">${esc(NEWS_TYPES[a.type] || "News")}</span>
    <span class="upd-title">${esc(a.title)}${isNew(a.date) ? ` <span class="new-badge">NEW</span>` : ""}</span>
    <span class="upd-meta">${a.date ? fmtDate(a.date) : ""}</span>
  </a></li>`;
}
function newsBody(a) {
  return inArticleAds((a.body || []).map((b) =>
    `${b.h ? `<h2 class="section-h">${esc(b.h)}</h2>` : ""}${(b.p || []).map((p) => `<p>${esc(p)}</p>`).join("")}`).join(""), "news-inline");
}
/** In-article ad units inside long text (guides, news digests): after every 4th paragraph, at most 3, never after the
    last paragraph. Renders nothing without ad IDs. */
function inArticleAds(html, label, { every = 4, max = 3 } = {}) {
  const unit = adSlot(label);
  if (!unit) return html;
  const parts = String(html).split("</p>");
  if (parts.length - 1 <= every) return html;
  let out = "", n = 0;
  for (let i = 0; i < parts.length - 1; i++) {
    out += parts[i] + "</p>";
    const last = i === parts.length - 2;
    if (!last && (i + 1) % every === 0 && n < max) { out += unit; n++; }
  }
  return out + parts[parts.length - 1];
}
/* ---- Daily current-affairs quiz ---------------------------------- */
function readQuiz() { try { const q = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "quiz.json"), "utf8")); return Array.isArray(q) ? q : []; } catch { return []; } }
function buildQuizPage(z, all) {
  const canonical = `${SITE.url}/quiz/${z.id}/`;
  const L = "ABCD";
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Quiz", url: SITE.url + "/quiz/" }, { name: z.title, url: canonical }]),
    { "@context": "https://schema.org", "@type": "Quiz", name: z.title, url: canonical, datePublished: z.date, educationalLevel: "Competitive exams",
      about: { "@type": "Thing", name: "Current affairs" },
      hasPart: z.questions.map((q) => ({ "@type": "Question", eduQuestionType: "Multiple choice", text: q.q,
        acceptedAnswer: { "@type": "Answer", text: q.options[q.answer] },
        suggestedAnswer: q.options.filter((_, i) => i !== q.answer).map((o) => ({ "@type": "Answer", text: o })) })) },
  ];
  const more = all.filter((x) => x.id !== z.id).slice(0, 6);
  return head({ title: `${z.title} – ${z.questions.length} MCQs with Answers | ${SITE.name}`.length <= 72 ? `${z.title} – ${z.questions.length} MCQs with Answers | ${SITE.name}` : `${z.title} – MCQs with Answers`,
    desc: `Daily current affairs quiz for ${fmtDate(z.date)}: ${z.questions.length} MCQs with answers and explanations for SSC, UPSC, Banking, Railway and State PSC exams.`, canonical, ld, ogType: "article", published: z.date }) + `
<main class="wrap article" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; <a href="/quiz/">Quiz</a></p>
  <article>
    <p class="eyebrow">Daily quiz &middot; ${fmtDate(z.date)}</p>
    <h1>${esc(z.title)}</h1>
    <p class="lede">${z.questions.length} questions from today's news, with answers. Tap an option to check it — then read the <a href="/news/${esc(z.digest_id)}/">full current affairs digest</a>.</p>
    <ol class="quiz" id="quiz">${z.questions.map((q, i) => `<li data-a="${q.answer}"><p>${esc(q.q)}</p><div class="opts">${q.options.map((o, j) =>
      `<button class="opt" type="button" data-i="${j}">${L[j]}. ${esc(o)}</button>`).join("")}</div>
      <details class="why"><summary>Show answer</summary>Answer: <b>${L[q.answer]}. ${esc(q.options[q.answer])}</b>${q.why ? ` — ${esc(q.why)}` : ""}</details></li>`).join("")}</ol>
    <p><span class="quiz-score" id="qs" hidden></span></p>
    ${shareRow({ url: canonical, title: z.title, text: `${z.title} — ${z.questions.length} current affairs questions with answers` })}
    ${more.length ? `<section class="related"><h2 class="section-h">Previous quizzes</h2><ul class="updates">${more.map(quizCard).join("")}</ul></section>` : ""}
    ${adSlot("quiz-end")}
  </article>
</main>
<script>
(function(){var done=0,right=0,n=${z.questions.length},s=document.getElementById("qs");
document.querySelectorAll("#quiz > li").forEach(function(li){var a=+li.dataset.a;
  li.querySelectorAll(".opt").forEach(function(b){b.addEventListener("click",function(){if(li.dataset.done)return;li.dataset.done=1;done++;
    var i=+b.dataset.i;if(i===a)right++;else b.classList.add("wrong");li.querySelectorAll(".opt")[a].classList.add("right");
    li.querySelector("details").open=true;s.hidden=false;s.textContent="Score: "+right+" / "+done+(done===n?" — finished!":"");});});});})();
</script>` + foot();
}
function quizCard(z) {
  return `<li><a class="update" href="/quiz/${esc(z.id)}/"><span class="upd-type upd-exam-date">Quiz</span><span class="upd-title">${esc(z.title)}${isNew(z.date) ? ` <span class="new-badge">NEW</span>` : ""}</span><span class="upd-meta">${z.questions.length} MCQs &middot; ${fmtDate(z.date)}</span></a></li>`;
}
function buildQuizIndex(all) {
  const canonical = `${SITE.url}/quiz/`;
  const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Quiz", url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: "Daily Current Affairs Quiz", url: canonical,
      mainEntity: { "@type": "ItemList", itemListElement: all.slice(0, 60).map((z, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/quiz/${z.id}/`, name: z.title })) } }];
  return head({ title: `Daily Current Affairs Quiz ${BUILT.getFullYear()} – MCQs with Answers | ${SITE.name}`,
    desc: "Free daily current affairs quiz with answers and explanations, built from the day's government news — practice for SSC, UPSC, Banking, Railway and State PSC exams.", canonical, ld }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; Quiz</p>
  <section class="cat-head"><p class="eyebrow">New every day</p><h1>Daily current affairs quiz</h1>
  <p class="lede">Ten questions a day from the day's government news, with answers and short explanations. Pair each quiz with its <a href="/news/">current affairs digest</a>.</p></section>
  ${all.length ? `<ul class="updates">${all.map(quizCard).join("")}</ul>` : `<p class="empty">The first quiz will appear with the next daily digest.</p>`}
</main>` + foot();
}
// AI "-explained" analysis pages repeat their job page in other words: they stay live for visitors (linked, "follow")
// but are noindex, point their canonical at the job page and stay out of every sitemap (no new ones: fetch-news.js
// maxAnalysisPerRun is 0).
const isAnalysis = (a) => a && a.type === "analysis";
function buildNewsPage(a, all) {
  const self = `${SITE.url}/news/${a.id}/`;
  const related = all.filter((x) => x.id !== a.id).slice(0, 4);
  const job = a.job_id ? (ALL_JOBS || []).find((j) => j.id === a.job_id) : null;
  // analysis twins are noindex with a self canonical: Google advises against noindex + a cross-page canonical, which can
  // pass the noindex on to the job page itself
  const canonical = self;
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "News", url: SITE.url + "/news/" }, { name: a.title, url: self }]),
    { "@context": "https://schema.org", "@type": "NewsArticle", headline: a.title, url: self,
      datePublished: a.date, dateModified: a.date, description: a.summary || a.title,
      author: { "@type": "Organization", name: SITE.publisher },
      publisher: { "@type": "Organization", name: SITE.brand, logo: { "@type": "ImageObject", url: SITE.url + "/icon-512.png" } },
      mainEntityOfPage: self,
      // Top Stories and Discover need an image of at least 1200px: the related job's share card, else the site card
      image: (job && ogImage(`og/jobs/${job.id}.png`)) || SITE.url + "/og.png" },
  ];
  return head({ title: `${a.title} | ${SITE.name}`, desc: (a.summary || a.title).slice(0, 155), canonical, ld: isAnalysis(a) ? ld.slice(0, 1) : ld, noindex: isAnalysis(a), image: job && ogImage(`og/jobs/${job.id}.png`) }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; <a href="/news/">News</a></p>
  <article class="prose">
    <p class="eyebrow">${esc(NEWS_TYPES[a.type] || "News")}${a.date ? " &middot; " + fmtDate(a.date) : ""}</p>
    <h1>${esc(a.title)}</h1>
    ${a.summary ? `<p class="lede">${esc(a.summary)}</p>` : ""}
    ${newsBody(a)}
    ${(ALL_QUIZ.find((z) => z.digest_id === a.id)) ? `<p class="cta-row"><a class="btn btn-primary" href="/quiz/${esc(ALL_QUIZ.find((z) => z.digest_id === a.id).id)}/">Take today's 10-question quiz &rarr;</a></p>` : ""}
    ${(a.pointers || []).length ? `<h2 class="section-h">Key takeaways for aspirants</h2><ul>${a.pointers.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
    ${job ? `<p class="tagrow">Related notification: <a href="/jobs/${esc(job.id)}/">${esc(job.title)}</a></p>` : ""}
    ${(a.sources || []).length ? `<h2 class="section-h">Sources</h2><ul>${a.sources.map((s) =>
      `<li><a href="${esc(s.link)}" rel="nofollow noopener" target="_blank">${esc(s.title)}</a></li>`).join("")}</ul>` : ""}
  </article>
  ${related.length ? `<section class="related"><h2 class="section-h">More from News &amp; Views</h2><ul class="updates">${related.map(newsCard).join("")}</ul></section>` : ""}
</main>` + foot();
}
function buildNewsIndex(news) {
  const canonical = `${SITE.url}/news/`;
  const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "News", url: canonical }])];
  return head({ title: `Exam News & Current Affairs ${BUILT.getFullYear()} | ${SITE.name}`,
    desc: "Daily current affairs for government exam aspirants, plus plain-English analysis of the latest Sarkari recruitment notifications.", canonical, ld }) + `
<main class="wrap" id="main">
  <section class="cat-head">
    <p class="eyebrow">News &amp; Views</p>
    <h1>Exam News &amp; Current Affairs</h1>
    <p class="lede">Daily current affairs drawn from official government press releases, and plain-English analysis of the recruitment notifications that matter — written for candidates preparing for SSC, UPSC, Banking, Railway and State PSC exams.</p>
  </section>
  ${news.length ? `<ul class="updates">${news.map(newsCard).join("")}</ul>`
    : `<p class="empty">The first articles are being prepared and will appear here shortly. Meanwhile, browse the <a href="/guides/">preparation guides</a> or the <a href="/updates/">latest results and admit cards</a>.</p>`}
</main>` + foot();
}
function updateCard(u) {
  return `<li><a class="update" href="/updates/${esc(u.id)}/">
    <span class="upd-type upd-${u.type}">${UPDATE_TYPES[u.type].label}</span>
    <span class="upd-title">${esc(u.title)}${isNew(u.date) ? ` <span class="new-badge">NEW</span>` : ""}</span>
    <span class="upd-meta">${esc(u.org_short || u.organization)}${u.date ? " &middot; " + fmtDate(u.date) : ""}</span>
  </a></li>`;
}
function updateGenericSteps(u) {
  const site = u.__site || "the official website";
  const what = (UPDATE_TYPES[u.type] || {}).label || "update";
  return [
    `Open the official website (${site}) and go to the Recruitment, Examination or Results section.`,
    `Find the link titled "${u.exam_name || u.org_short || u.organization} ${what}" — it is usually under Latest Updates or What's New.`,
    `Enter your registration number / roll number and date of birth or password exactly as used while applying.`,
    `Download the ${what.toLowerCase()} PDF and check that your name, roll number and other details are correct.`,
    `Save a copy and take a printout; keep it with your ID proof for any exam, document verification or interview.`,
  ];
}
function buildUpdatePage(u, all) {
  const canonical = `${SITE.url}/updates/${u.id}/`;
  const typeLabel = (UPDATE_TYPES[u.type] || {}).label || "Update";
  const rel = all.filter((x) => x.id !== u.id && (x.org_short === u.org_short || x.type === u.type)).slice(0, 4);
  const relJobs = (typeof ALL_JOBS !== "undefined" ? ALL_JOBS : []).filter((j) => (j.org_short || j.organization) === (u.org_short || u.organization)).slice(0, 2);
  const details = Array.isArray(u.details) ? u.details.filter(Boolean) : [];
  const faqs = [...(Array.isArray(u.faq_search) ? u.faq_search : []), ...(Array.isArray(u.faq) ? u.faq : [])].filter((f) => f && f.q && f.a).slice(0, 10);
  const AGG = /(rajsarkariresult|govtjobsblog|govtjobsdiary|sarkarifeed|gulfjobvacancy|gulfwalkin|gccwalkins|sarkariresult|freejobalert)\./i;
  const titleHost = (String(u.title).match(/\b(?:at|on|from|via)\s+((?:[a-z0-9-]+\.)+(?:gov\.in|nic\.in|ac\.in|edu\.in|res\.in|org\.in|co\.in|gov|org|in|com|net))\b/i) || [])[1];
  // Outbound links go to the exam body only — never to the blog/aggregator the item was first seen on.
  const notAgg = (x) => x && !AGG.test(x) && !LIB.isAggregator(hostOf(x));
  const official = notAgg(u.official_link) ? u.official_link
    : notAgg(u.official_website) ? u.official_website
    : titleHost ? `https://${titleHost.toLowerCase()}/`
    : LIB.officialHomeFor(u.title) || (notAgg(u.link) ? u.link : "");
  const officialHost = official ? hostOf(official) : "";
  const steps = Array.isArray(u.steps) && u.steps.length >= 3 ? u.steps : updateGenericSteps({ ...u, __site: officialHost || "the official website" });
  const desc = (u.summary || "").slice(0, 158);
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Updates", url: SITE.url + "/updates/" }, { name: u.title, url: canonical }]),
    { "@context": "https://schema.org", "@type": "NewsArticle", headline: u.title, datePublished: u.date,
      dateModified: u.enriched && /^\d{4}/.test(u.enriched) ? u.enriched : u.date, description: desc,
      author: { "@type": "Organization", name: SITE.publisher },
      publisher: { "@type": "Organization", name: SITE.brand, logo: { "@type": "ImageObject", url: SITE.url + "/icon-512.png" } },
      mainEntityOfPage: canonical, image: ogImage(`og/updates/${u.id}.png`) || SITE.url + "/og.png" },
    { "@context": "https://schema.org", "@type": "HowTo", name: `How to download the ${u.org_short || u.organization} ${typeLabel}`,
      step: steps.map((t, i) => ({ "@type": "HowToStep", position: i + 1, text: t })) },
  ];
  if (faqs.length) ld.push(faqLd(faqs));
  let shortT = String(u.title).replace(/\s*\(?out\)?\s*$/i, "").replace(/[\s–—:|-]+$/, "");
  if (shortT.length > 60) shortT = shortT.split(/\s+[–—:|-]\s+/)[0];
  if (shortT.length > 60) shortT = shortT.slice(0, 58).replace(/\s+\S*$/, "");
  if (!/download|check|out\b/i.test(shortT) && shortT.length < 44) shortT += u.type === "result" ? " – Check Now" : u.type === "admit-card" ? " – Download Link" : u.type === "answer-key" ? " – Download PDF" : "";
  const pageTitle = (shortT + ` | ${SITE.name}`).length <= 72 ? `${shortT} | ${SITE.name}` : shortT;
  const hiAltU = u.hi && u.hi.title ? { ...(SITE.crawlHindiDetail ? { alternates: [{ hreflang: "en", href: canonical }, { hreflang: "hi", href: `${SITE.url}/hi/updates/${u.id}/` }, { hreflang: "x-default", href: canonical }] } : {}), langSwitch: `/hi/updates/${u.id}/` } : {};
  return head({ title: pageTitle, desc, canonical, ld, ogType: "article", published: u.date, modified: u.date, image: ogImage(`og/updates/${u.id}.png`), ...hiAltU }) + `
<main class="wrap article" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; <a href="/updates/">Updates</a> &nbsp;&rsaquo;&nbsp; <a href="/updates/${esc(u.type)}/">${esc((UPDATE_TYPES[u.type] || {}).plural || typeLabel)}</a></p>
  <article>
    <p class="eyebrow"><span class="upd-type upd-${u.type}">${typeLabel}</span> &middot; ${esc(u.org_short || u.organization)} &middot; ${fmtDate(u.date)}${isNew(u.date) ? ` <span class="new-badge">NEW</span>` : ""}</p>
    <h1>${esc(u.title)}</h1>
    ${srcHostOf(u) || updatedOf(u) ? `<p class="provenance">${srcHostOf(u) ? `Source: ${esc(srcHostOf(u))} &middot; ` : ""}Published ${fmtDate(u.date)}${updatedOf(u) ? ` &middot; Updated ${fmtDate(updatedOf(u))}` : ""}</p>` : ""}
    ${u.via === "official" ? `<p class="verified">✓ Verified from the official website — <a href="${esc(u.official_link || u.link)}" rel="nofollow noopener" target="_blank">${esc(hostOf(u.official_link || u.link))}</a></p>` : ""}
    <div class="prose">
      <p class="lede">${esc(u.summary)}</p>
      ${(u.summary_hi || (u.hi && u.hi.summary)) ? `<p class="hindi" lang="hi">${esc(u.summary_hi || u.hi.summary)}</p>` : ""}
    </div>
    <div class="spec"><dl>
      ${row("Organisation", esc(u.organization))}
      ${row("Exam / post", esc(u.exam_name))}
      ${row("Type of update", esc(typeLabel))}
      ${row("Released on", fmtDate(u.date))}
      ${u.event_date && u.event_date !== u.date ? row(u.type === "exam-date" ? "Exam / event date" : "Date in the notice", fmtDate(u.event_date)) : ""}
      ${row("Official website", officialHost ? `<a href="${esc(official)}" rel="nofollow noopener" target="_blank">${esc(officialHost)}</a>` : "")}
    </dl></div>
    <p class="cta-row">${official ? `<a class="btn btn-primary" href="${esc(official)}" rel="nofollow noopener" target="_blank">${{ pdf: "Download the PDF from", home: "Go to the official website,", none: "Go to" }[LIB.linkKind(official, u)] || "Download / check on"} ${esc(officialHost)} &rarr;</a>` : ""}${u.official_website && u.official_link && hostOf(u.official_website) !== officialHost ? ` <a class="btn btn-ghost" href="${esc(u.official_website)}" rel="nofollow noopener" target="_blank">Official website</a>` : ""}</p>
    <h2 class="section-h">How to download the ${esc(u.org_short || u.organization)} ${esc(typeLabel.toLowerCase())}</h2>
    <ol class="steps">${steps.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
    ${adSlot("update-mid")}
    ${details.length ? `<div class="prose"><h2 class="section-h">What candidates should know</h2>${details.map((d) => `<p>${esc(d)}</p>`).join("")}</div>` : ""}
    ${shareRow({ url: canonical, title: u.title, text: u.title + (u.event_date ? `\n${u.type === "exam-date" ? "Exam date" : "Date"}: ${fmtDate(u.event_date)}` : "") })}
    ${examLinks(u.title, "updates", null, u)}
    ${tgCta("results and admit cards")}
    ${faqSection(faqs)}
    <p class="smallprint">Always verify on the official website — ${esc(SITE.brand)} summarises publicly announced updates and is not a government body.</p>
    ${relJobs.length ? `<section class="related"><h2 class="section-h">Related jobs</h2><ul class="jobs">${relJobs.map(jobCard).join("")}</ul></section>` : ""}
    ${rel.length ? `<section class="related"><h2 class="section-h">More updates</h2><ul class="updates">${rel.map(updateCard).join("")}</ul></section>` : ""}
  </article>
</main>` + foot();
}
const UPDATE_TYPE_SEO = {
  "result":     { h1: "Sarkari Result", title: `Sarkari Result ${new Date().getFullYear()} — Latest Government Exam Results, Merit Lists & Cut-offs`,
    intro: "Every newly declared government exam result in one place — SSC, UPSC, Railway, Banking, state PSCs, police and teaching results — with step-by-step instructions to check your score and a link to the official website." },
  "admit-card": { h1: "Admit Cards", title: `Admit Card ${new Date().getFullYear()} — Download Latest Sarkari Exam Hall Tickets`,
    intro: "Newly released admit cards and hall tickets for central and state government exams, with the exact steps and credentials you need to download yours from the official website." },
  "answer-key": { h1: "Answer Keys", title: `Answer Key ${new Date().getFullYear()} — Latest Government Exam Answer Keys & Objections`,
    intro: "Official and provisional answer keys for sarkari exams as they are released, with how to download them, calculate your expected score and raise objections before the deadline." },
  "exam-date":  { h1: "Exam Dates", title: `Exam Dates ${new Date().getFullYear()} — Upcoming Government Exam Schedules`,
    intro: "Announced exam dates and schedules for upcoming government recruitment exams so you can plan your preparation and travel." },
};
function buildUpdateTypeIndex(type, list) {
  const t = UPDATE_TYPES[type], seo = UPDATE_TYPE_SEO[type];
  const canonical = `${SITE.url}/updates/${type}/`;
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Updates", url: SITE.url + "/updates/" }, { name: t.plural, url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: seo.title, url: canonical,
      mainEntity: { "@type": "ItemList", itemListElement: list.slice(0, 50).map((u, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/updates/${u.id}/`, name: u.title })) } },
  ];
  const others = Object.keys(UPDATE_TYPES).filter((k) => k !== type).map((k) => `<a class="chip" href="/updates/${k}/">${UPDATE_TYPES[k].plural}</a>`).join("");
  return head({ title: seo.title.length > 62 ? seo.title.replace(/ — .*$/, ` — Latest ${t.plural} | ${SITE.name}`) : `${seo.title} | ${SITE.name}`, desc: seo.intro.slice(0, 158), canonical, ld }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; <a href="/updates/">Updates</a></p>
  <section class="cat-head">
    <p class="eyebrow">${esc(t.plural)} &middot; ${list.length} recent</p>
    <h1>${esc(seo.h1)} &mdash; latest ${esc(t.plural.toLowerCase())}</h1>
    <p class="lede">${esc(seo.intro)}</p>
    <p class="tagrow">Also see: ${others}</p>
  </section>
  ${list.length ? `<ul class="updates">${withListAd(list.map(updateCard), "list-inline").join("\n")}</ul>` : `<p class="empty">No ${esc(t.plural.toLowerCase())} listed yet — new ones are added automatically several times a day.</p>`}
  <div class="prose">
    <h2 class="section-h">How ${esc(t.plural.toLowerCase())} are handled here</h2>
    <p>Each entry above is written from the official announcement and links straight to the board's own website, so you can download the ${esc(t.label.toLowerCase())} from the source. We never host candidate data, and we never ask for your roll number or password — always enter those only on the official portal.</p>
    <p>New ${esc(t.plural.toLowerCase())} are added automatically through the day. Bookmark this page, or check the <a href="/updates/">all updates</a> page and the <a href="/">latest government jobs</a>.</p>
  </div>
</main>` + foot();
}
function buildLatestPage(jobs) {
  const canonical = `${SITE.url}/latest/`;
  const week = jobs.filter((j) => j.published && (BUILT - new Date(j.published + "T00:00:00+05:30")) / 86400000 <= 7);
  const list = (week.length >= 10 ? week : jobs.slice(0, 30)).filter((j) => statusOf(j).cls !== "closed");
  const todayStr = fmtDate(IST_DATE);
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Latest jobs", url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: `Latest Government Jobs — ${todayStr}`, url: canonical,
      mainEntity: { "@type": "ItemList", itemListElement: list.slice(0, 50).map((j, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title })) } },
  ];
  return head({ title: `Sarkari Naukri Today — New Government Jobs This Week (${todayStr}) | ${SITE.name}`,
    desc: `All new government job notifications released this week, updated ${todayStr}: vacancies, eligibility, last dates and official apply links.`, canonical, ld }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; Latest jobs</p>
  <section class="cat-head">
    <p class="eyebrow">Updated ${todayStr} &middot; ${list.length} new</p>
    <h1>Latest government jobs &mdash; this week's new notifications</h1>
    <p class="lede">Every recruitment notification published in the last few days, newest first. Each page has the vacancies, eligibility, important dates and a link to apply on the official website.</p>
  </section>
  ${list.length ? jobList(list, { moreTitle: "More new jobs this week" }) : `<p class="empty">No new notifications this week yet — check the <a href="/">homepage</a> for all open jobs.</p>`}
  <div class="prose">
    <h2 class="section-h">How to use this page</h2>
    <p>Check it daily or subscribe to the <a href="/feed.xml">RSS feed</a> to catch notifications on day one — many recruitments have short application windows, and early applicants avoid last-day server problems. Jobs that are about to close are listed on the <a href="/closing-soon/">closing soon</a> page.</p>
  </div>
</main>` + foot();
}
function buildAllJobsPage(jobs) {
  const canonical = `${SITE.url}/jobs/`;
  const list = jobs.filter((j) => statusOf(j).cls !== "closed");
  const vac = list.reduce((n, j) => n + (Number(j.total_vacancies) || 0), 0);
  const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "All jobs", url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: "All open government jobs", url: canonical,
      mainEntity: { "@type": "ItemList", itemListElement: list.slice(0, 100).map((j, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title })) } }];
  return head({ title: `All Government Jobs ${BUILT.getFullYear()} — ${list.length} Open Sarkari Naukri Notifications | ${SITE.name}`,
    desc: `Every currently open government job notification in India — ${inr(vac)} vacancies across ${list.length} recruitments, with eligibility, last dates and official apply links.`, canonical, ld }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; All jobs</p>
  <section class="cat-head">
    <p class="eyebrow">${list.length} open recruitments &middot; ${inr(vac)} vacancies</p>
    <h1>All open government jobs</h1>
    <p class="lede">Every recruitment that is still accepting applications, newest first. Narrow it down by <a href="/qualification/graduate/">qualification</a>, <a href="/state/">state</a> or department, or see only <a href="/latest/">this week's new jobs</a> and the ones <a href="/closing-soon/">closing soon</a>.</p>
  </section>
  ${list.length ? jobList(list, { moreTitle: "More open jobs" }) : `<p class="empty">New job notifications are being added automatically and will appear here shortly.</p>`}
</main>` + foot();
}
function buildClosingSoonPage(jobs) {
  const canonical = `${SITE.url}/closing-soon/`;
  const list = jobs.filter((j) => daysLeft(j.application_end) !== null && daysLeft(j.application_end) >= 0 && daysLeft(j.application_end) <= 10)
    .sort((a, b) => daysLeft(a.application_end) - daysLeft(b.application_end));
  const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Closing soon", url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: "Government jobs closing soon", url: canonical,
      mainEntity: { "@type": "ItemList", itemListElement: list.slice(0, 50).map((j, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title })) } }];
  return head({ title: `Government Jobs Closing Soon — Last Date This Week | ${SITE.name}`,
    desc: "Sarkari job notifications whose last date to apply is within the next 10 days, sorted by deadline so you don't miss one.", canonical, ld }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; Closing soon</p>
  <section class="cat-head">
    <p class="eyebrow">Deadline within 10 days &middot; ${list.length} jobs</p>
    <h1>Government jobs closing soon</h1>
    <p class="lede">Recruitments whose last date is in the next ten days, nearest deadline first. Apply early — official portals slow down on the final day.</p>
  </section>
  ${list.length ? jobList(list, { moreTitle: "Also closing soon" }) : `<p class="empty">Nothing is closing in the next ten days. See <a href="/latest/">this week's new jobs</a>.</p>`}
</main>` + foot();
}
/* ---- Topic hubs built from the data: big searches ("walk in interview", "govt job without exam", "apprentice
   vacancy") answered with every matching open job. Matching uses each notice's own title and selection process. */
const selText = (j) => (Array.isArray(j.selection_process) ? j.selection_process.join(" ") : String(j.selection_process || "")).toLowerCase();
const TOPIC_HUBS = [
  { slug: "walk-in-interview", short: "Walk-in interviews", h1: "Walk-in Interview Government Jobs",
    test: (j) => /walk[- ]?in/i.test(`${j.title} ${j.post_name || ""}`) || /walk[- ]?in/.test(selText(j)),
    title: (n, y) => `Walk-in Interview Govt Jobs ${y} — ${n} Openings, Dates & Venues`,
    desc: (n) => `${n} government walk-in interviews open now — hospitals, AIIMS, universities, research institutes and PSUs. Interview dates, venues, eligibility and official notices.`,
    lede: "Recruitments where you attend an interview on the given date instead of applying online first — common at AIIMS and other hospitals, universities, research institutes and PSUs. Each listing links to the official notice with the date, reporting time, venue and documents to carry.",
    faq: [
      ["What is a walk-in interview?", "In a walk-in recruitment you go to the venue on the date and time given in the notification, with your documents and usually a filled application form, and are interviewed the same day. There is normally no online application, although some notices ask you to register or email your details first — always follow the notice."],
      ["What should I carry to a walk-in interview?", "Carry the documents the notification lists — typically your certificates and mark sheets, a photo ID, passport-size photographs, caste or category certificate if applicable, experience certificates and the application form. Take originals and a set of self-attested copies."],
      ["Are walk-in government jobs permanent?", "Many walk-in posts are for a fixed term, project or contract, but not all. The notification states the nature and tenure of the post, so check it before you go."],
    ] },
  { slug: "jobs-without-exam", short: "Jobs without written exam", h1: "Government Jobs Without a Written Exam",
    test: (j) => { const s = selText(j); return !!s && !/written|exam|test|cbt|computer[- ]based|prelim|mains|objective|typing|skill/.test(s) && /interview|merit|shortlist|document|walk/.test(s); },
    title: (n, y) => `Govt Jobs Without Exam ${y} — ${n} Openings (Interview / Merit Based)`,
    desc: (n) => `${n} open government jobs where selection is by interview, merit or document verification — no written exam, as stated in the official notification.`,
    lede: "Open recruitments whose official notification lists no written exam: selection is by interview, by merit in the qualifying examination, or by shortlisting and document verification. Many are fixed-term, project or contract posts; the selection process shown on each page comes from the notice itself.",
    faq: [
      ["How are candidates selected without an exam?", "Depending on the notification, selection is by interview, by merit (marks in the qualifying examination), or by shortlisting followed by document verification. Each job page shows the selection process stated in its official notice."],
      ["Are jobs without exams permanent?", "Some are, but many interview- or merit-based posts are contractual, project-based or for a fixed tenure. The notification states the nature of the post."],
      ["Can the selection process change?", "Yes. If there are many applicants, a recruiting body may add a screening test. Always read the latest notice or corrigendum on the official website."],
    ] },
  { slug: "apprentice", short: "Apprentice jobs", h1: "Apprentice Vacancies in Government & PSUs",
    test: (j) => /apprentice/i.test(`${j.title} ${j.post_name || ""}`),
    title: (n, y) => `Apprentice Vacancy ${y} — ${n} Govt & PSU Apprenticeships`,
    desc: (n) => `${n} open apprenticeships in railways, PSUs, banks and government bodies — trade, technician and graduate apprentices, with stipend, eligibility and how to apply.`,
    lede: "Trade, technician (diploma) and graduate apprenticeships in railways, public-sector companies, banks and government bodies. An apprenticeship is paid training under the Apprentices Act, 1961 — not a permanent job — and usually needs registration on the official apprenticeship portal.",
    faq: [
      ["Is an apprenticeship a permanent government job?", "No. An apprenticeship is training for a fixed period with a monthly stipend, under the Apprentices Act, 1961. It gives valuable experience, and some recruiters give weightage to their own apprentices in later recruitment, as stated in their rules."],
      ["Where do I register for apprenticeships?", "Trade apprentices usually register on the Apprenticeship India portal (apprenticeshipindia.gov.in), and graduate and technician (diploma) apprentices on the NATS portal (nats.education.gov.in). Each notification says which portal to use."],
      ["Who can apply for apprentice posts?", "It depends on the category: ITI holders for trade apprentices, diploma holders for technician apprentices and graduates for graduate apprentices, usually within an age limit and often only for those who passed recently. Check the notification for the exact eligibility."],
    ] },
];
function buildTopicHub(t, jobs) {
  const canonical = `${SITE.url}/${t.slug}/`;
  const list = jobs.filter((j) => statusOf(j).live && t.test(j)).sort(liveFirst);
  const y = BUILT.getFullYear();
  const faqs = t.faq.map(([q, a]) => ({ q, a }));
  const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: t.short, url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: t.h1, url: canonical,
      mainEntity: { "@type": "ItemList", itemListElement: list.slice(0, 50).map((j, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title })) } },
    faqLd(faqs)];
  const others = TOPIC_HUBS.filter((x) => x.slug !== t.slug).map((x) => `<a class="chip" href="/${x.slug}/">${esc(x.short)}</a>`).join("");
  return head({ title: `${t.title(list.length, y)} | ${SITE.name}`, desc: t.desc(list.length), canonical, ld }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; ${esc(t.short)}</p>
  <section class="cat-head">
    <p class="eyebrow">Updated ${fmtDate(IST_DATE)} &middot; ${list.length} open</p>
    <h1>${esc(t.h1)} ${y}</h1>
    <p class="lede">${esc(t.lede)}</p>
    <p class="tagrow">Also see: ${others} <a class="chip" href="/closing-soon/">Closing soon</a> <a class="chip" href="/latest/">This week's new jobs</a>${NEAR.count ? ` <a class="chip" href="/jobs-near-me/">Jobs near me</a>` : ""}</p>
  </section>
  ${list.length ? jobList(list, { moreTitle: "More openings" }) : `<p class="empty">No openings right now — new notifications are added automatically every hour. See <a href="/latest/">this week's new jobs</a>.</p>`}
  ${faqSection(faqs)}
</main>` + foot();
}
/* ---- Vacancy tracker: live statistics compiled from every notification the site tracks — figures nobody else
   publishes, so other sites and journalists have a reason to cite (and link to) news-views.in. */
function buildVacancyTracker(jobs, updates) {
  const canonical = `${SITE.url}/vacancy-tracker/`;
  const month = IST_DATE.slice(0, 7);
  const monthName = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(month + "-01T00:00:00Z"));
  const day = (x) => String(x || "").slice(0, 10);
  const ago = (x) => { const d = daysLeft(day(x)); return d === null ? 9999 : -d; };
  const posts = (j) => (Number(j.total_vacancies) > 0 ? Number(j.total_vacancies) : 0);
  // Only genuine new recruitment notices count: not results or marks lists filed as jobs, not notices whose last date
  // had already passed before the month began, and one entry per recruitment when the same big drive was reported
  // twice with slightly different counts (same body, within 5%, 1,000+ posts).
  const RESULTISH = /\b(result|marks|merit list|admit card|answer key|cut ?off|score ?card|reserve list|selection list)\b/i;
  const genuine = (arr, from) => {
    const ok = arr.filter((j) => !RESULTISH.test(j.title) && !(j.application_end && day(j.application_end) < from));
    const kept = [];
    for (const j of [...ok].sort((a, b) => String(b.published).localeCompare(String(a.published)))) {
      const dup = posts(j) >= 1000 && kept.some((k) => (orgKey(k) || k.organization) === (orgKey(j) || j.organization) && posts(k) >= 1000 &&
        Math.abs(posts(k) - posts(j)) / Math.max(posts(k), posts(j)) <= 0.05);
      if (!dup) kept.push(j);
    }
    return kept;
  };
  // When a notice came out: its application start date if that is earlier than the day the site first saw it (notices
  // already open when tracking began), otherwise the day it was first seen. A September notice still open in October
  // is not counted as an October notification.
  const released = (j) => { const p = day(j.published), s = day(j.application_start); return /^\d{4}-\d{2}-\d{2}$/.test(s) && s < p ? s : p; };
  const weekAgo = new Date(Date.parse(IST_DATE + "T00:00:00Z") - 6 * 86400000).toISOString().slice(0, 10);
  const M = genuine(jobs.filter((j) => released(j).startsWith(month)), month + "-01");
  const W = genuine(jobs.filter((j) => released(j) >= weekAgo && released(j) <= IST_DATE), weekAgo);
  const sum = (arr) => arr.reduce((n, j) => n + posts(j), 0);
  const tally = (arr, keysOf) => {
    const m = new Map();
    for (const j of arr) for (const k of keysOf(j)) { const v = m.get(k) || { n: 0, p: 0 }; v.n++; v.p += posts(j); m.set(k, v); }
    return [...m.entries()].map(([k, v]) => ({ k, ...v })).sort((a, b) => b.p - a.p || b.n - a.n);
  };
  const byState = tally(M, (j) => statesOf(j).map((s) => s.name));
  const byDept = tally(M, (j) => [orgKey(j) || j.organization || "Other"]).slice(0, 15);
  const byQual = tally(M, (j) => qualsOf(j).map((q) => q.name));
  const top = [...M].sort((a, b) => posts(b) - posts(a)).filter((j) => posts(j) > 0).slice(0, 10);
  // last 8 weeks (Monday to Sunday, IST)
  const today = new Date(IST_DATE + "T00:00:00Z"), dow = (today.getUTCDay() + 6) % 7;
  const since = SITE.trackingSince || "2026-10-14";   // the day the site began tracking notifications
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const start = new Date(today.getTime() - (dow + 7 * i) * 86400000), end = new Date(start.getTime() + 6 * 86400000);
    const a = start.toISOString().slice(0, 10), b = end.toISOString().slice(0, 10);
    if (b < since) continue;
    const inW = genuine(jobs.filter((j) => released(j) >= a && released(j) <= b), a);
    weeks.push({ label: `${fmtDate(a).replace(/ \d{4}$/, "")}${a < since ? " (partial)" : ""}`, n: inW.length, p: sum(inW) });
  }
  const updM = updates.filter((u) => day(u.date).startsWith(month));
  const updBy = Object.keys(UPDATE_TYPES).map((k) => ({ k: UPDATE_TYPES[k].plural, n: updM.filter((u) => u.type === k).length }));
  const bars = (rows, val, fmt) => { const max = Math.max(1, ...rows.map(val)); return `<ul class="bars">${rows.map((r) => `<li><span class="bar-l">${esc(r.k || r.label)}</span><span class="bar-t"><span class="bar-f" style="width:${(val(r) / max * 100).toFixed(1)}%"></span></span><span class="bar-v">${fmt(r)}</span></li>`).join("")}</ul>`; };
  const fmtNP = (r) => `${inr(r.p)} posts · ${r.n}`;
  const title = `Govt Job Vacancy Tracker ${monthName}: ${inr(sum(M))} Posts in ${inr(M.length)} Notifications`;
  const desc = `Live statistics of Indian government job notifications in ${monthName}: ${inr(M.length)} notifications and ${inr(sum(M))} posts so far — by state, department and qualification, with the biggest recruitments. Updated hourly.`;
  const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Vacancy tracker", url: canonical }]),
    { "@context": "https://schema.org", "@type": "Dataset", name: `Indian government job vacancy statistics — ${monthName}`, description: desc, url: canonical,
      creator: { "@type": "Organization", name: SITE.brand, url: SITE.url + "/" }, temporalCoverage: `${month}-01/${IST_DATE}`, spatialCoverage: "India",
      variableMeasured: ["Number of recruitment notifications", "Number of posts (vacancies)"], isAccessibleForFree: true, dateModified: BUILT.toISOString() }];
  return head({ title: `${title} | ${SITE.name}`, desc, canonical, ld }) + `
<main class="wrap article" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; Vacancy tracker</p>
  <h1>Government Job Vacancy Tracker — ${esc(monthName)}</h1>
  <p class="lede">Every central and state government recruitment notification tracked by ${esc(SITE.brand)} this month, added up. Updated ${fmtDate(IST_DATE)}, ${IST_TIME} IST.</p>
  <div class="stats" aria-label="This month">
    <div class="stat-box"><span class="n">${inr(M.length)}</span><span class="l">New notifications in ${esc(monthName.split(" ")[0])}</span></div>
    <div class="stat-box"><span class="n">${inr(sum(M))}</span><span class="l">Posts in ${esc(monthName.split(" ")[0])}</span></div>
    <div class="stat-box"><span class="n">${inr(W.length)}</span><span class="l">New notifications, last 7 days</span></div>
    <div class="stat-box"><span class="n">${inr(updM.length)}</span><span class="l">Results, admit cards &amp; keys</span></div>
  </div>
  <h2 class="section-h">Biggest recruitments this month</h2>
  <ol class="top-list">${top.map((j) => `<li><a href="/jobs/${esc(j.id)}/">${esc(j.title)}</a> <span class="jl-meta">${inr(posts(j))} posts${j.application_end ? ` &middot; ${isWalkin(j) ? "walk-in" : "last date"} ${fmtDate(j.application_end)}` : ""}</span></li>`).join("")}</ol>
  <h2 class="section-h">Posts by state</h2>
  ${bars(byState.slice(0, 20), (r) => r.p, fmtNP)}
  <h2 class="section-h">Top recruiting departments</h2>
  ${bars(byDept, (r) => r.p, fmtNP)}
  <h2 class="section-h">By qualification</h2>
  ${bars(byQual, (r) => r.p, fmtNP)}
  <h2 class="section-h">Notifications per week</h2>
  ${bars(weeks, (r) => r.n, (r) => `${r.n} · ${inr(r.p)} posts`)}
  <h2 class="section-h">Results, admit cards and answer keys this month</h2>
  ${bars(updBy, (r) => r.n, (r) => String(r.n))}
  <div class="prose">
    <h2 class="section-h">How these numbers are counted</h2>
    <p>Figures cover the recruitment notifications ${esc(SITE.brand)} tracked from official websites and job-news sources since the start of the month (dates in IST; tracking began on ${fmtDate(since)}). A notice counts in the month (or week) it came out — its application start date when known — so a notification from September that is still open is not counted again in October. Results, marks lists and notices whose last date had already passed are not counted, and a big recruitment reported twice is counted once. Weeks before tracking began are incomplete and marked “partial”. "Posts" is the number of vacancies stated in each notice; notices that do not state a number are counted as notifications but add no posts. A recruitment open to candidates from several states is counted in each of them, so the state rows add up to more than the total. Duplicate reports of the same recruitment are merged. See <a href="/editorial-policy/">how we verify notifications</a>.</p>
    <p>You are welcome to quote these figures — please link to this page as the source.</p>
  </div>
</main>` + foot();
}
function buildUpdatesIndex(updates) {
  const canonical = SITE.url + "/updates/";
  const firstK = Object.keys(UPDATE_TYPES).find((k) => updates.some((u) => u.type === k));   // one list ad per page
  const groups = Object.keys(UPDATE_TYPES).map((k) => {
    const list = updates.filter((u) => u.type === k);
    return list.length ? `<section class="upd-group">
      <h2 class="section-h"><a href="/updates/${k}/">${UPDATE_TYPES[k].plural}</a> <span class="grp-count">${list.length}</span></h2>
      <ul class="updates">${withListAd(list.slice(0, 20).map(updateCard), k === firstK ? "list-inline" : "").join("\n")}</ul>${list.length > 20 ? `<p class="backlink"><a href="/updates/${k}/">All ${list.length} ${UPDATE_TYPES[k].plural.toLowerCase()} &rarr;</a></p>` : ""}</section>` : "";
  }).join("\n");
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Updates", url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: "Sarkari Results, Admit Cards & Answer Keys", url: canonical,
      mainEntity: { "@type": "ItemList", itemListElement: updates.slice(0, 50).map((u, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/updates/${u.id}/`, name: u.title })) } },
  ];
  return head({ title: `Sarkari Result, Admit Card & Answer Key ${BUILT.getFullYear()} — Latest Updates | ${SITE.name}`,
    desc: "Latest sarkari results, admit cards, answer keys and exam dates in one place — updated automatically with links to the official websites.", canonical, ld }) + `
<main class="wrap" id="main">
  <section class="cat-head">
    <p class="eyebrow">Updates &middot; ${updates.length} recent</p>
    <h1>Results, Admit Cards &amp; Answer Keys</h1>
    <p class="lede">The latest sarkari results, admit cards, answer keys and exam dates — each linking straight to the official website so you can verify and download.</p>
  </section>
  ${groups || '<p class="empty">New updates are added automatically and will appear here shortly.</p>'}
</main>` + foot();
}

let HI_BROWSE = new Set();   // English browse paths with an indexable Hindi twin (set by the Hindi build)
const hiAltFor = (en) => HI_BROWSE.has(en) ? { alternates: [{ hreflang: "en", href: SITE.url + en }, { hreflang: "hi", href: SITE.url + "/hi" + en }, { hreflang: "x-default", href: SITE.url + en }], langSwitch: "/hi" + en } : {};
function buildQualPage(q, list) {
  const canonical = `${SITE.url}/qualification/${q.slug}/`;
  const live = list.filter((j) => statusOf(j).cls !== "closed");
  const sorted = [...list].sort(liveFirst);
  const guides = (ALL_GUIDES || []).filter((g) => q.guideSlugs.includes(g.slug));
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: q.name, url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: q.h1, url: canonical, description: q.desc,
      mainEntity: { "@type": "ItemList", itemListElement: sorted.slice(0, 50).map((j, i) => ({
        "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title })) } },
  ];
  return head({ title: `${q.h1} ${BUILT.getFullYear()} — Latest Notifications | ${SITE.name}`, desc: q.desc, canonical, ld, ...hiAltFor(`/qualification/${q.slug}/`) }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; ${esc(q.name)}</p>
  <section class="cat-head">
    <p class="eyebrow">Browse by education &middot; ${live.length} live</p>
    <h1>${esc(q.h1)}</h1>
    <div class="prose qual-intro">${q.intro.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
  </section>
  ${sorted.length ? jobList(sorted, { ad: "list-inline" })
    : `<p class="empty">No live notifications in this category right now — new jobs are added automatically several times a day, so check back soon or <a href="/">browse all current jobs</a>.</p>`}
  ${guides.length ? `<section class="related">
    <h2 class="section-h">Guides for ${esc(q.name)} candidates</h2>
    <ul class="guides">${guides.map((g) => `<li><a class="guide-card" href="/guides/${g.slug}/"><h3>${esc(g.meta.title)}</h3><p>${esc(g.meta.description || "")}</p><span class="readmore">Read guide &rarr;</span></a></li>`).join("")}</ul>
  </section>` : ""}
</main>` + foot();
}

/* ---- State snapshot: the numbers people search a state for ("jharkhand government jobs vacancy 2026"), counted from
   the listings on the page at build time — open notifications, posts, new this week, closing within 7 days, the bodies
   recruiting most, by qualification — plus an FAQ that only restates those counts. Rebuilt with every build. ---- */
const MONTH_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
function stateSnapshot(st, list) {
  const live = list.filter((j) => statusOf(j).cls !== "closed");
  const nm = st.slug === "all-india" ? "all-India / central" : st.name;
  const posts = live.reduce((n, j) => n + (Number(j.total_vacancies) > 0 ? Number(j.total_vacancies) : 0), 0);
  const counted = live.filter((j) => Number(j.total_vacancies) > 0).length;
  const fresh = live.filter((j) => { const a = ageDays(j.published); return a !== null && a < 7; });
  const closing = live.filter((j) => { const d = daysLeft(j.application_end); return d !== null && d >= 0 && d <= 7; })
    .sort((a, b) => String(a.application_end).localeCompare(String(b.application_end)));
  const orgN = new Map();
  for (const j of live) { const k = orgKey(j); if (k) orgN.set(k, (orgN.get(k) || 0) + 1); }
  const topOrgs = [...orgN].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6);
  const byQual = QUALS.map((q) => ({ q, n: live.filter((j) => qualsOf(j).some((x) => x.slug === q.slug)).length })).filter((x) => x.n > 0);
  const walkins = live.filter((j) => /walk[- ]?in/i.test(`${j.title} ${j.apply_mode || ""}`)).length;
  const asOf = `${BUILT_IST_DAY.getUTCDate()} ${MONTHS[BUILT_IST_DAY.getUTCMonth()]} ${BUILT_IST_DAY.getUTCFullYear()}`;
  const month = MONTH_FULL[BUILT_IST_DAY.getUTCMonth()];
  const hiName = st.slug === "all-india" ? "" : (require("./hindi.js").HI_STATES[st.slug] || "");
  const hindiBelt = hiName && HINDI_BELT.test(st.name);
  const descParts = live.length
    ? [`${live.length} open ${nm} government job notification${live.length === 1 ? "" : "s"}${posts ? ` (${inr(posts)}+ posts)` : ""} as of ${asOf}`,
       fresh.length ? `${fresh.length} new this week` : "", closing.length ? `${closing.length} closing in 7 days` : ""].filter(Boolean).join(", ") + "."
    : `${nm} government job notifications, updated several times a day.`;
  const hiTag = hindiBelt ? ` ${hiName} सरकारी नौकरी ${BUILT_IST_DAY.getUTCFullYear()}.` : "";
  let desc = `${descParts}${hiTag} Eligibility, last dates and official links.`;
  if (desc.length > 160) desc = `${descParts}${hiTag}`;
  if (desc.length > 160) desc = desc.slice(0, 157).replace(/\s+\S*$/, "") + "…";
  const facts = [];
  if (live.length) {
    facts.push(`<li><strong>${inr(live.length)}</strong> open notification${live.length === 1 ? "" : "s"}${posts ? ` for at least <strong>${inr(posts)}</strong> posts (post count stated in ${counted} of them)` : ""}</li>`);
    facts.push(`<li><strong>${fresh.length}</strong> added in the last 7 days</li>`);
    facts.push(`<li><strong>${closing.length}</strong> closing within 7 days${walkins ? ` &middot; <strong>${walkins}</strong> walk-in interview${walkins === 1 ? "" : "s"}` : ""}</li>`);
  }
  const closingHtml = closing.length ? `<h3>Last dates this week</h3><ul class="snap-list">${closing.slice(0, 8).map((j) =>
    `<li><a href="/jobs/${j.id}/">${esc(j.title)}</a> &mdash; ${esc(fmtDate(j.application_end))}</li>`).join("")}</ul>` : "";
  const orgHtml = topOrgs.length ? `<h3>Recruiting most right now</h3><p class="chips">${topOrgs.map(([k, n]) =>
    ORG_PAGES.has(slug(k)) ? `<a class="chip" href="/organization/${slug(k)}/">${esc(k)} <span class="chip-n">${n}</span></a>` : `<span class="chip">${esc(k)} <span class="chip-n">${n}</span></span>`).join("")}</p>` : "";
  const html = live.length ? `<section class="snapshot" aria-label="${esc(nm)} jobs at a glance">
    <h2 class="section-h">${esc(st.slug === "all-india" ? "Central government jobs" : st.name + " vacancies")} at a glance (${esc(asOf)})</h2>
    <ul class="snap-facts">${facts.join("")}</ul>${closingHtml}${orgHtml}
  </section>` : "";
  const faqs = [];
  if (live.length) {
    faqs.push({ q: `How many government jobs are open ${st.slug === "all-india" ? "at the all-India / central level" : "in " + st.name} right now?`,
      a: `As of ${asOf}, this page lists ${live.length} open ${nm} government job notification${live.length === 1 ? "" : "s"}${posts ? `, together for at least ${inr(posts)} posts` : ""}. ${fresh.length} of them were added in the last 7 days. The list is updated automatically several times a day from official notices.` });
    if (closing.length) faqs.push({ q: `Which ${nm} government job applications close this week?`,
      a: closing.slice(0, 5).map((j) => `${j.title} (last date ${fmtDate(j.application_end)})`).join("; ") + (closing.length > 5 ? `; and ${closing.length - 5} more listed on this page.` : ".") });
    const lowQ = byQual.filter((x) => /10th|12th|8th/i.test(x.q.name));
    if (lowQ.length) faqs.push({ q: `Are there ${nm} government jobs for 10th or 12th pass candidates?`,
      a: `Yes — right now ${lowQ.map((x) => `${x.n} open notification${x.n === 1 ? "" : "s"} accept ${x.q.name}`).join(" and ")}. Check the qualification in each notice before applying.` });
    if (topOrgs.length) faqs.push({ q: `Which departments are recruiting most ${st.slug === "all-india" ? "centrally" : "in " + st.name} at the moment?`,
      a: `By number of open notifications on this page: ${topOrgs.map(([k, n]) => `${k} (${n})`).join(", ")}.` });
  }
  let title = `${st.slug === "all-india" ? "All India & Central Government Jobs" : st.name + " Government Jobs"} ${BUILT_IST_DAY.getUTCFullYear()}${live.length ? `: ${live.length} Jobs Open (${month.slice(0, 3)})` : " — Latest Notifications"}`;
  title = (title + ` | ${SITE.name}`).length <= 72 ? `${title} | ${SITE.name}` : title;
  return { title, desc, html, faqs };
}
/* ---- Home ------------------------------------------------------- */
function buildStatePage(st, list) {
  const canonical = `${SITE.url}/state/${st.slug}/`;
  const sorted = [...list].sort(liveFirst);
  const live = list.filter((j) => statusOf(j).cls !== "closed");
  const h1 = st.slug === "all-india" ? "All India & Central Government Jobs" : `${st.name} Government Jobs`;
  const snap = stateSnapshot(st, list);
  const desc = snap.desc;
  const intro = st.slug === "all-india"
    ? `These are central government and all-India recruitments that anyone across the country can apply for, regardless of home state. Each listing links to the official notification so you can verify the details before applying.`
    : `This page brings together government job notifications relevant to ${st.name} — both state-level recruitments and all-India posts open to candidates from ${st.name}. Every listing shows the key facts and links to the official notification. New jobs are added automatically several times a day.`;
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: st.name, url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: h1, url: canonical, description: desc,
      mainEntity: { "@type": "ItemList", itemListElement: sorted.slice(0, 50).map((j, i) => ({
        "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title })) } },
    ...(snap.faqs.length ? [faqLd(snap.faqs)] : []),
  ];
  return head({ title: snap.title, desc, canonical, ld, ...hiAltFor(`/state/${st.slug}/`) }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; <a href="/state/">States</a> &nbsp;&rsaquo;&nbsp; ${esc(st.name)}</p>
  <section class="cat-head">
    <p class="eyebrow">Browse by state &middot; ${live.length} live</p>
    <h1>${esc(h1)}</h1>
    <p class="lede">${esc(intro)}</p>
    ${HOL.stateLink(st.slug)}
    ${CAL.stateLink(st.slug)}
    ${DSH.stateLink(st.slug)}
    ${NEAR.stateLink(st.slug)}
  </section>
  ${(() => {
    const min = Number(SITE.minComboJobs || 3);
    const avail = QUALS.filter((q) => list.filter((j) => qualsOf(j).some((x) => x.slug === q.slug) && statusOf(j).cls !== "closed").length >= min);
    return avail.length ? `<nav class="chips" aria-label="By qualification">${avail.map((q) =>
      `<a class="chip" href="/state/${st.slug}/${q.slug}/">${esc(st.name)} jobs for ${esc(q.name)}</a>`).join("")}</nav>` : "";
  })()}
  ${snap.html}
  ${sorted.length ? jobList(sorted, { ad: "list-inline" })
    : `<p class="empty">No live notifications for ${esc(st.name)} right now — new jobs are added automatically several times a day. Meanwhile, <a href="/state/all-india/">browse all-India jobs</a> open to everyone, or <a href="/">see all current jobs</a>.</p>`}
  ${faqSection(snap.faqs)}
</main>` + foot();
}
/* Long-tail landing pages: "<State> government jobs for <qualification>".
   Generated only where enough live jobs exist, so no page is thin. */
function buildStateQualPage(st, q, list) {
  const canonical = `${SITE.url}/state/${st.slug}/${q.slug}/`;
  const sorted = [...list].sort(liveFirst);
  const live = list.filter((j) => statusOf(j).cls !== "closed");
  const place = st.slug === "all-india" ? "All India" : st.name;
  const h1 = `${place} Government Jobs for ${q.name}`;
  const desc = `Latest ${place} government job notifications for ${q.name} candidates — ${live.length} live vacancies with eligibility, last dates, salary and how to apply.`;
  const intro = st.slug === "all-india"
    ? `This page lists central and all-India government recruitments open to ${q.name} candidates from anywhere in the country. Each notification below shows the vacancies, eligibility and last date, and links to the official source.`
    : `This page brings together government job notifications open to ${q.name} candidates in ${st.name} — both ${st.name} state recruitments and all-India posts that ${st.name} candidates can apply for. New notifications are added automatically several times a day.`;
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: st.name, url: `${SITE.url}/state/${st.slug}/` }, { name: q.name, url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: h1, url: canonical, description: desc,
      mainEntity: { "@type": "ItemList", itemListElement: sorted.slice(0, 50).map((j, i) => ({
        "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title })) } },
  ];
  return head({ title: `${h1} ${BUILT.getFullYear()} — ${live.length} Live Vacancies | ${SITE.name}`, desc, canonical, ld }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; <a href="/state/${st.slug}/">${esc(st.name)}</a> &nbsp;&rsaquo;&nbsp; ${esc(q.name)}</p>
  <section class="cat-head">
    <p class="eyebrow">${esc(place)} &middot; ${esc(q.name)} &middot; ${live.length} live</p>
    <h1>${esc(h1)}</h1>
    <p class="lede">${esc(intro)}</p>
  </section>
  ${jobList(sorted, { ad: "list-inline" })}
  <p class="tagrow">Also see: <a href="/state/${st.slug}/">all ${esc(st.name)} jobs</a> &middot; <a href="/qualification/${q.slug}/">all ${esc(q.name)} jobs</a></p>
</main>` + foot();
}
function buildGulfPage(g, list) {
  const canonical = `${SITE.url}/gulf/${g.slug}/`;
  const sorted = [...list].sort(liveFirst);
  const live = list.filter((j) => statusOf(j).cls !== "closed");
  const h1 = `${g.name} Jobs for Indians`;
  const desc = `Latest ${g.name} job vacancies for Indian candidates — ${live.length} openings with salary, requirements and how to apply. Updated daily.`;
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Gulf Jobs", url: SITE.url + "/gulf/" }, { name: g.name, url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: h1, url: canonical, description: desc,
      mainEntity: { "@type": "ItemList", itemListElement: sorted.slice(0, 50).map((j, i) => ({
        "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title })) } },
  ];
  return head({ title: `${h1} ${BUILT.getFullYear()} — ${live.length} Live Vacancies | ${SITE.name}`, desc, canonical, ld, noindex: !live.length }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; <a href="/gulf/">Gulf Jobs</a> &nbsp;&rsaquo;&nbsp; ${esc(g.name)}</p>
  <section class="cat-head">
    <p class="eyebrow">Overseas &middot; ${live.length} live</p>
    <h1>${esc(h1)}</h1>
    <p class="lede">Current job vacancies in ${esc(g.name)} open to Indian candidates, including walk-in interviews and direct recruitment. These are private overseas jobs, not Indian government jobs. Each listing shows the role, requirements and how to apply, and links to the original source so you can verify the details before applying.</p>
  </section>
  ${sorted.length ? jobList(sorted)
    : `<p class="empty">No ${esc(g.name)} vacancies listed right now — new overseas jobs are added automatically several times a day. Meanwhile, <a href="/gulf/">browse all Gulf jobs</a>.</p>`}
  <div class="prose"><h2 class="section-h">Before you apply for a job in ${esc(g.name)}</h2>
    <p>Always verify the recruiting agency and the employer before paying any fee. Registered recruitment agents in India are licensed by the Ministry of External Affairs, and genuine employers do not ask candidates for large upfront payments. Check the offer letter, the contract terms and the visa type carefully, and keep copies of everything you sign.</p>
    <p>Listings on this page are collected from public recruitment sources and are provided for information only. ${esc(SITE.brand)} is not a recruitment agency and does not process applications or charge candidates.</p>
  </div>
</main>` + foot();
}
function buildGulfIndex(counts) {
  const canonical = `${SITE.url}/gulf/`;
  const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Gulf Jobs", url: canonical }])];
  const card = (g) => {
    const n = counts.get(g.slug) || 0;
    return `<li><a class="edu-card" href="/gulf/${g.slug}/"><span class="edu-count">${n}</span><span class="edu-name">${esc(g.name)}</span><span class="edu-sub">${n === 1 ? "live job" : "live jobs"}</span></a></li>`;
  };
  return head({ title: `Gulf Jobs for Indians ${BUILT.getFullYear()} — UAE, Saudi, Qatar, Kuwait, Oman | ${SITE.name}`,
    desc: "Latest Gulf job vacancies for Indian candidates in UAE, Saudi Arabia, Qatar, Kuwait, Oman and Bahrain — walk-in interviews and direct recruitment, updated daily.", canonical, ld,
    noindex: ![...counts.values()].some((n) => n > 0) }) + `
<main class="wrap" id="main">
  <section class="cat-head">
    <p class="eyebrow">Overseas jobs</p>
    <h1>Gulf Jobs for Indians</h1>
    <p class="lede">Job vacancies across the Gulf — UAE, Saudi Arabia, Qatar, Kuwait, Oman and Bahrain — open to Indian candidates, including walk-in interviews and direct company recruitment. These are private overseas jobs, not Indian government jobs: check that any recruiting agent is licensed by the Ministry of External Affairs before you pay anything. New openings are added automatically every day.</p>
  </section>
  <ul class="edu-grid states-grid">${GULF.map(card).join("")}</ul>
</main>` + foot();
}
function buildStatesIndex(stateCounts) {
  const canonical = `${SITE.url}/state/`;
  const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "States", url: canonical }])];
  const card = (s) => {
    const n = stateCounts.get(s.slug) || 0;
    return `<li><a class="edu-card" href="/state/${s.slug}/">
      <span class="edu-count">${n}</span>
      <span class="edu-name">${esc(s.name)}</span>
      <span class="edu-sub">${n === 1 ? "live job" : "live jobs"}</span>
    </a></li>`;
  };
  return head({ title: `Government Jobs by State ${BUILT.getFullYear()} — Statewise Sarkari Naukri | ${SITE.name}`,
    desc: "Browse the latest government job notifications by state — Uttar Pradesh, Bihar, Maharashtra, Rajasthan and every other state, plus all-India central jobs.", canonical, ld, ...hiAltFor("/state/") }) + `
<main class="wrap" id="main">
  <section class="cat-head">
    <p class="eyebrow">Browse by state</p>
    <h1>Government Jobs by State</h1>
    <p class="lede">Find the latest Sarkari Naukri notifications for your state, plus all-India central government jobs open to everyone.</p>
  </section>
  <ul class="edu-grid states-grid">${STATES.map(card).join("\n")}</ul>
  ${NEAR.home(60)}
</main>` + foot();
}
function stateSection(stateCounts) {
  // central government (all-India) jobs first, then the states with the most live jobs, then a link to every state
  const ranked = STATES.filter((s) => s.slug !== "all-india" && (stateCounts.get(s.slug) || 0) > 0)
    .sort((a, b) => (stateCounts.get(b.slug) || 0) - (stateCounts.get(a.slug) || 0));
  const central = (stateCounts.get("all-india") || 0) > 0 ? [{ ...STATES.find((s) => s.slug === "all-india"), name: "Central Government" }] : [];
  const show = [...central, ...ranked].slice(0, 11);
  if (!show.length) return "";
  return `<section class="state-browse">
    <div class="hu-head"><h2 class="section-h">Jobs by state</h2><a class="backlink" href="/state/">All states &rarr;</a></div>
    <nav class="chips" aria-label="Browse jobs by state">
      ${show.map((s) => `<a class="chip" href="/state/${s.slug}/">${esc(s.name)} <span class="chip-n">${stateCounts.get(s.slug)}</span></a>`).join("")}
    </nav>
  </section>`;
}
/* The evergreen pages, straight from the home page: Google had never opened the /tools/ hub two months after launch. */
const HOME_TOOLS = [
  ["Photo and signature size for your form", ["neet-photo-signature-size", "jee-main-photo-signature-size", "cuet-photo-signature-size", "cuet-pg-photo-signature-size", "upsc-photo-signature-size", "ssc-photo-signature-size", "rrb-photo-signature-size", "ibps-photo-signature-size", "sbi-photo-signature-size", "gate-photo-signature-size", "ctet-photo-signature-size", "ugc-net-photo-signature-size", "gds-photo-signature-size", "pan-card-photo-signature-size", "passport-photo-size"], [["/tools/exam-photo-signature-size/", "All forms side by side"]]],
  ["Free tools for your form and exam", ["photo-resizer", "signature-resizer", "passport-size-photo-maker", "resize-image-to-50kb", "resize-image-to-20kb", "jpg-to-pdf", "photo-signature-joiner", "add-name-date-on-photo", "increase-image-size-in-kb", "signature-background-cleaner", "amount-in-words", "date-of-birth-in-words", "hindi-numbers-1-to-100", "hindi-typing-test", "english-typing-test", "kruti-dev-to-unicode", "unicode-to-kruti-dev", "age-calculator", "job-eligibility-finder", "percentage-calculator", "cgpa-to-percentage-calculator"], [["/quiz/", "Daily quiz"]]],
  ["Salary, tax and pension calculators", ["7th-pay-commission-salary-calculator", "8th-pay-commission-salary-calculator", "da-arrears-calculator", "income-tax-calculator", "pension-calculator", "commutation-of-pension-calculator", "gratuity-calculator", "leave-encashment-calculator", "ups-vs-nps-calculator", "8th-pay-commission-pension-calculator"], [["/salary/", "Salary by pay level"]]],
];
function homeTools() {
  if (!TOOL_DEFS.length) return "";
  return `<section class="home-tools">${HOME_TOOLS.map(([h, slugs, more], i) => `
    <div class="hu-head"><h2 class="section-h">${h}</h2>${i ? "" : `<a class="backlink" href="/tools/">All tools &rarr;</a>`}</div>
    <ul class="link-grid">${[...slugs.map((sl) => TOOL_DEFS.find((d) => d.slug === sl)).filter(Boolean).map((d) => [`/tools/${d.slug}/`, d.short || d.h1]), ...more].map(([u, s]) => `<li><a href="${u}">${esc(s)}</a></li>`).join("")}</ul>`).join("")}
  </section>`;
}
function buildHome(jobs, levels, orgs, guides, qualCounts, updates, stateCounts, news) {
  const sorted = [...jobs].sort(liveFirst);
  // Brand first, and the same name everywhere Google reads it on the homepage (title, header, og:site_name, WebSite
  // and Organization data): a search for the site's own name has to find this page, not old pages with a similar name.
  const title = `${SITE.brand}: Latest Govt Jobs ${BUILT.getFullYear()}, Sarkari Naukri & Results`;
  const ld = [orgLd(), websiteLd(),
    { "@context": "https://schema.org", "@type": "CollectionPage",
      name: title, url: SITE.url + "/",
      mainEntity: {
        "@type": "ItemList",
        itemListElement: strongJobs(jobs, 20).map((j, i) => ({
          "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title,
        })),
      } },
    breadcrumbLd([{ name: "Jobs", url: SITE.url + "/" }]),
  ];
  const live = sorted.filter((j) => statusOf(j).cls !== "closed");
  const totalPosts = live.reduce((s, j) => s + (Number(j.total_vacancies) || 0), 0);   // open jobs only, like /jobs/
  const homeDesc = `${SITE.brand}: ${live.length} live government job notifications (Sarkari Naukri ${BUILT.getFullYear()}), ${totalPosts ? inr(totalPosts) + "+ vacancies" : "all vacancies"}, results, admit cards & answer keys — in English and Hindi.`;
  const glanceCol = (t, href, items) => `<section class="glance-col"><h2><a href="${href}">${t}</a></h2><ul>${items.join("")}</ul><a class="glance-more" href="${href}">View all &rarr;</a></section>`;
  const byType = (t) => strongUpdates(updates, 10, t).map((u) => `<li><a href="/updates/${esc(u.id)}/">${esc(u.title)}</a>${isNew(u.date) ? ` <span class="new-badge">NEW</span>` : ""}</li>`);
  // ~50 job links instead of 323 (see strength()): the biggest open ones, then the strongest of the last three days
  const big = strongJobs(jobs, 10), shown = new Set(big.map((j) => j.id));
  const fresh = strongJobs(jobs, 60, 3).filter((j) => !shown.has(j.id)).slice(0, Number(SITE.homeMax || 36));
  for (const j of fresh) shown.add(j.id);
  const soon = live.filter((j) => { const d = daysLeft(j.application_end); return d !== null && d >= 0 && d <= 7 && !shown.has(j.id) && !LIB.factless(j); })
    .sort((a, b) => (Number(b.total_vacancies) || 0) - (Number(a.total_vacancies) || 0)).slice(0, 8);
  const glance = `<div class="glance" aria-label="Latest at a glance">
    ${glanceCol("Biggest open jobs", "/jobs/", big.map((j) => `<li><a href="/jobs/${esc(j.id)}/">${esc(j.title)}</a>${isNew(j.published) ? ` <span class="new-badge">NEW</span>` : ""}</li>`))}
    ${glanceCol("Results", "/updates/result/", byType("result"))}
    ${glanceCol("Admit Cards", "/updates/admit-card/", byType("admit-card"))}
  </div>`;
  return head({ title, desc: homeDesc, canonical: SITE.url + "/", ld,
    alternates: jobs.filter((j) => j.hi && j.hi.title).length < 5 ? [] : [{ hreflang: "en", href: SITE.url + "/" }, { hreflang: "hi", href: SITE.url + "/hi/" }, { hreflang: "x-default", href: SITE.url + "/" }] }) + `
<main class="wrap" id="main">
  <section class="hero">
    <p class="eyebrow">Updated <time datetime="${BUILT.toISOString()}">${fmtDate(IST_DATE)}, ${IST_TIME}</time></p>
    <h1>Government jobs, without the clutter.</h1>
    <p>${esc(SITE.tagline)}</p>
    <div class="search-row">
      <input class="search" id="q" type="search" placeholder="Search all jobs, results &amp; admit cards — post, department, exam…" aria-label="Search jobs, results and admit cards" autocomplete="off">
    </div>
    <p class="count" id="count" data-total="${live.length}">${live.length} open jobs</p>
    <nav class="hero-quick" aria-label="Browse by education">
      <span class="hq-label">Browse:</span>
      ${QUALS.map((q) => `<a class="hq-pill" href="/qualification/${q.slug}/">${esc(q.name)}</a>`).join("")}
      ${TOPIC_HUBS.map((t) => `<a class="hq-pill" href="/${t.slug}/">${esc(t.short)}</a>`).join("")}
    </nav>
    ${tgCta("every new notification")}
  </section>

  <div class="stats" aria-label="At a glance">
    <div class="stat-box"><span class="n">${live.length}</span><span class="l">Live notifications</span></div>
    <a class="stat-box" href="/vacancy-tracker/"><span class="n">${totalPosts ? inr(totalPosts) + "+" : "—"}</span><span class="l">Total vacancies &rarr;</span></a>
    <div class="stat-box"><span class="n">${orgs.length}</span><span class="l">Departments</span></div>
    <div class="stat-box"><span class="n">Daily</span><span class="l">Updated &amp; free</span></div>
  </div>

  ${glance}
  <nav class="tagrow" aria-label="Popular exams"><b>Popular exams:</b> ${require("./exams.js").EXAMS.slice(0, 22).map((e) => `<a class="chip" href="/exam/${e.slug}/">${esc(e.name)}</a>`).join("")} <a class="chip" href="/exam/">All exams &rarr;</a></nav>

  <div id="results" hidden></div>
  ${DSH.home()}
  ${CAL.home()}
  ${DA.home()}
  ${SAL.home()}
  ${HOL.home()}
  ${homeTools()}

  ${live.length ? `<div id="home-list"><h2 class="section-h list-h" id="list-h">New government jobs</h2>
    ${jobList(fresh, { id: "list", moreTitle: "More new jobs", ad: "list-inline", rich: 8 })}
    <p class="cta-row"><a class="btn btn-ghost" href="/latest/">All new jobs &rarr;</a> <a class="btn btn-ghost" href="/jobs/">All ${inr(live.length)} open jobs &rarr;</a></p>
  </div>
  <p class="empty" id="empty" hidden>No jobs match your search — try a department (SSC, RRB), a post, or a qualification.</p>` :
  `<p class="empty">New job notifications are being added automatically and will appear here shortly.</p>`}

  ${soon.length ? `<section class="closing" id="closing-sec">
    <h2 class="section-h">Closing this week</h2>
    <ul class="joblines">${soon.map(jobLine).join("")}</ul>
    <p class="backlink"><a href="/closing-soon/">All jobs closing soon &rarr;</a></p>
  </section>` : ""}

  ${eduSection(qualCounts)}

  ${stateSection(stateCounts)}

  ${NEAR.home()}

  ${chips(levels, orgs)}

  ${(updates && updates.length) ? `<section class="home-updates">
    <div class="hu-head"><h2 class="section-h">Exam dates &amp; answer keys</h2><a class="backlink" href="/updates/">All updates &rarr;</a></div>
    <ul class="updates">${[...strongUpdates(updates, 3, "exam-date"), ...strongUpdates(updates, 3, "answer-key")].map(updateCard).join("")}</ul>
  </section>` : ""}

  ${(news && news.length) ? `<section class="home-news">
    <div class="hu-head"><h2 class="section-h">News &amp; Views</h2><a class="backlink" href="/news/">All news &rarr;</a></div>
    <ul class="updates">${news.slice(0,4).map(newsCard).join("")}</ul>
  </section>` : ""}

  ${(guides && guides.length) ? `<section class="home-guides">
    <h2 class="section-h">Preparation guides</h2>
    <ul class="guides">${guides.slice(0,2).map((g)=>`<li><a class="guide-card" href="/guides/${g.slug}/"><h2>${esc(g.meta.title)}</h2><p>${esc(g.meta.description||"")}</p><span class="readmore">Read guide &rarr;</span></a></li>`).join("")}</ul>
    <p class="backlink"><a href="/guides/">All guides &rarr;</a></p>
  </section>` : ""}

  <section class="home-about prose">
    <h2 class="section-h">About ${esc(SITE.brand)}</h2>
    <p>${esc(SITE.brand)} brings together the latest central and state government job notifications in India in one clean, simple place. For every recruitment we list the number of vacancies, who is eligible, the important dates, the application fee and a clear step-by-step guide to applying — and we link straight to the official notification so you can verify every detail and apply with confidence.</p>
    <p>Our goal is to save you time. Government notifications are long and hard to read; we turn them into pages you can scan in seconds. We also publish in-depth <a href="/guides/">preparation guides</a> to help you crack Sarkari exams. We are an independent platform, not a government body, and we never charge candidates any fee. Always confirm the final details on the official website before applying.</p>
  </section>
</main>` + foot();
}

/* ---- Category pages (qualification / organization) -------------- */
function buildCategory(kind, label, slugVal, jobs, opts = {}) {
  const sorted = [...jobs].sort(liveFirst);
  const isQ = kind === "qualification";
  const title = isQ
    ? `${label} Government Jobs ${BUILT.getFullYear()} — Sarkari Naukri for ${label} | ${SITE.name}`
    : (`${label} Recruitment ${BUILT.getFullYear()} — Latest ${label} Vacancies`.length <= 58 ? `${label} Recruitment ${BUILT.getFullYear()} — Latest ${label} Vacancies | ${SITE.name}` : `${label} Recruitment ${BUILT.getFullYear()} — Latest Vacancies | ${SITE.name}`);
  const desc = isQ
    ? `All latest government job notifications for ${label} candidates — vacancies, eligibility and last dates, updated regularly.`
    : `Latest ${label} recruitment notifications — vacancies, eligibility and application dates in one place.`;
  const canonical = `${SITE.url}/${kind}/${slugVal}/`;
  const ld = [
    breadcrumbLd([
      { name: "Jobs", url: SITE.url + "/" },
      { name: isQ ? "Qualification" : "Department", url: canonical },
      { name: label, url: canonical },
    ]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: title, url: canonical,
      mainEntity: { "@type": "ItemList",
        itemListElement: sorted.slice(0, 50).map((j, i) => ({
          "@type": "ListItem", position: i + 1, url: `${SITE.url}/jobs/${j.id}/`, name: j.title })) } },
  ];
  return head({ title, desc, canonical, ld, noindex: !!opts.noindex }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Jobs</a> &nbsp;&rsaquo;&nbsp; ${esc(isQ ? "Qualification" : "Department")}</p>
  <section class="cat-head">
    <p class="eyebrow">${esc(isQ ? "Eligibility" : "Department")}</p>
    <h1>${esc(label)} ${isQ ? "government jobs" : "recruitment"}</h1>
    <p class="lede">${esc(desc)}</p>
  </section>
  <p class="count static">${sorted.length} ${sorted.length === 1 ? "job" : "jobs"}</p>
  ${jobList(sorted, { ad: "list-inline" })}
  ${(opts.updates || []).length ? `<section class="related"><h2 class="section-h">${esc(label)} results, admit cards &amp; answer keys</h2><ul class="updates">${opts.updates.slice(0, 12).map(updateCard).join("")}</ul></section>` : ""}
  <p class="backlink"><a href="/">&larr; All government jobs</a></p>
</main>` + foot();
}

/* ---- Job detail ------------------------------------------------- */
function row(dt, dd, mono) {
  if (dd === undefined || dd === null || dd === "") return "";
  return `<dt>${esc(dt)}</dt><dd${mono ? ' class="mono"' : ""}>${dd}</dd>`;
}
// Google for Jobs fields: employment type from the post, and the state when the job is in one state.
function employmentTypeOf(job) {
  const t = `${job.title} ${job.post_name || ""}`.toLowerCase();
  // apprentices, interns and student/project-type trainees only: a PSU "Engineer Trainee" or "Management Trainee" is a
  // regular post (Google Jobs showed Powergrid's 319 Engineer Trainee posts as internships)
  if (/\bapprentice|\binternship\b|\bintern\b|\b(student|industrial|research|project|proficiency|summer|graduate apprentice) trainee\b/.test(t)) return "INTERN";
  if (/\bpart[- ]time\b/.test(t)) return "PART_TIME";
  // the headline rarely says it ("DHS Thiruvarur Recruitment 2026"); the notice does ("temporary contract posts under the
  // NHM"): 1,395 such jobs were announced to Google as permanent full-time work until 25 Dec 2026
  const body = `${job.summary || ""} ${job.salary || ""}`.toLowerCase();
  if (/\bcontract(ual)?\b|\boutsourc\w+/.test(t) || /\b(on|under) (a |an |purely |temporary |full[- ]time )*(\w+[- ](year|month)s? )?contract(ual)?\b|\bcontract(ual)? (basis|post|position|vacanc|staff|engagement|appointment|role|faculty|job)|\bcontractual\b|\boutsourc\w+/.test(body)) return "CONTRACTOR";
  if (/\bwalk-?in\b|\bproject\b|\bconsultant\b|\bresearch (fellow|associate|assistant)\b|\bjrf\b|\bsrf\b|\bguest\b|\bad[- ]?hoc\b|\btemporary\b/.test(t) ||
      /\btemporary\b|\bad[- ]?hoc\b|\bco-?terminus\b|\bhonorari\w+|\bproject (post|position|staff|associate|assistant)/.test(body)) return "TEMPORARY";
  return "FULL_TIME";
}
/** The job's town/district for JobPosting, or "" when the location is only the country ("India", "All India", "Pan India"). */
function localityOf(job) {
  const l = String(job.location || "").replace(/\s+/g, " ").trim().replace(/^anywhere in\s+/i, "").replace(/,\s*any (place|bench|location)\b.*$/i, "");
  // a sentence about postings ("Selected candidates are liable to be posted anywhere in India") is not a place
  if (/\b(candidates?|liable|posted|posting|transferable)\b|\bas per\b/i.test(l)) return "";
  if (!l || /^(india|all india|pan[- ]india|across india|anywhere in india|all over india|various (places|locations)( in india)?|bharat)\.?$/i.test(l)) return "";
  return l.length > 120 ? l.slice(0, 117).replace(/[,;\s]+\S*$/, "") + "…" : l;
}
/* Where the job is, as Google for Jobs wants it: real towns with their state, one Place per town. The workplace comes from
   the notice's location; only when that is missing or names just the state, an institution named after its town ("NIT
   Jamshedpur", "Zilla Parishad, Akola") says it — never a recruiting commission, whose office is not where people work. */
const WORKPLACE = /\b(institute|university|vidyapeeth|vishwavidyalaya|college|hospital|school|vidyalaya|laborator\w+|AIIMS|IITs?|NITs?|IIITs?|IIMs?|IISERs?|NIPERs?|zil+a|zila|district|municipal\w*|nagar (nigam|parishad|palika|panchayat)|collector\w*|cantonment|port|refinery|steel plant|railway|division)\b/i;
const RECRUITER = /\b(commission|aayog|ayog|board|authority|recruit\w+|selection|corporation|bank|directorate|department|ministry|mission|secretariat)\b/i;
/* Offices that serve one district and works named after their town are the place of work whatever their name says besides:
   "District Selection Committee, Akola", "Civil Surgeon, Dharashiv", "New Mangalore Port Authority". */
const LOCAL_OFFICE = /\b(ta[hs]+il(dar)?|tehsil(dar)?|taluka|district|zill?a|zila|sub-?divisional|civil surgeon|chief medical (and health )?officer|chief district|cmho|cmoh|collector(ate)?|magistrate|krishi vigyan kendra|gram panchayat|nagar (nigam|parishad|palika|panchayat)|refinery|steel plant|port (authority|trust)|locomotive works|(coach|wheel|ordnance) factory|(thermal|atomic) power (station|plant|project))\b/i;
function jobPlaces(job, max = 5) {
  const slugs = statesOf(job).map((s) => s.slug);
  let p = PLACES.placesIn(job.location, slugs, max);
  if (p.length || /\b(any|various|different|across|multiple|all)\b/i.test(String(job.location || ""))) return p;
  const org = String(job.organization || ""), own = org.replace(/\(.*?\)/g, " ").replace(/,\s*(department|dept\.?|school|centre) of\b.*$/i, "");      // "IIT Kanpur, Department of …", "PRL, Ahmedabad (Department of Space)"
  if (WORKPLACE.test(own) && !RECRUITER.test(own)) p = PLACES.placesIn(org, slugs, 1);
  if (!p.length && LOCAL_OFFICE.test(org) && !/\b(state|commission|aayog|recruitment board|services? selection|high court)\b/i.test(own)) p = PLACES.placesIn(org, slugs, 1);
  return p;
}
function jobLocationLd(job) {
  const loc = String(job.location || "").replace(/\s+/g, " ").trim(), away = PLACES.abroad(loc);
  if (away) return { "@type": "Place", address: { "@type": "PostalAddress", ...(away.town ? { addressLocality: away.town } : {}), addressCountry: away.country } };
  const places = jobPlaces(job);
  if (places.length) {
    const pin = (loc.replace(/\s/g, "").match(/(?<!\d)[1-9]\d{5}(?!\d)/) || [""])[0];
    // the full address as the notice gives it ("Department of Nephrology, AIIMS, New Delhi"), when it is one place
    const street = places.length === 1 && loc.includes(",") && loc.length > 25 && loc.length <= 160 ? { streetAddress: loc } : {};
    const all = places.map((p) => ({ "@type": "Place", address: { "@type": "PostalAddress", ...street, addressLocality: p.name, addressRegion: p.region, ...(pin && places.length === 1 ? { postalCode: pin } : {}), addressCountry: "IN" } }));
    return all.length === 1 ? all[0] : all;
  }
  const st = statesOf(job).filter((x) => x.slug !== "all-india"), town = localityOf(job);
  const ut = Object.values(PLACES.REGION).find((r) => loc.toLowerCase().includes(r.toLowerCase())) || (/andaman|nicobar/i.test(loc) ? PLACES.REGION.andaman : "");
  const region = st.length === 1 ? PLACES.REGION[st[0].slug] : ut;
  // a short place name the town list does not know ("Porvorim") is still the notice's own place; a sentence or a state is not
  const named = town && town.length <= 40 && !/\d/.test(town) ? town.split(",")[0].trim() : "";
  const place = named && !Object.values(PLACES.REGION).some((r) => r.toLowerCase() === named.toLowerCase()) && !STATES.some((s) => s.name.toLowerCase() === named.toLowerCase()) && !WORKPLACE.test(named) && !RECRUITER.test(named) && !PLACE_BROAD.test(named) && region && !/\b(limited|operations?|complex|cadre|bureau|observatory|campus|mahavidyalaya|specified|islands?|taluka|mauja|and|kashmir|karnataka|project|plant|unit)\b/i.test(named) &&
    /^[A-Z][a-z]{2,}(?:[ -][A-Z]?[a-z]+){0,2}$/.test(named) ? { addressLocality: named } : {};
  return { "@type": "Place", address: { "@type": "PostalAddress", ...place, ...(region ? { addressRegion: region } : {}), addressCountry: "IN" } };
}
function jobLd(job) {
  const sal = parseSalary(job.salary);
  const li = (k, v) => (v ? `<li>${k}: ${esc(String(v))}</li>` : "");
  const list = (h, x) => { const y = (Array.isArray(x) ? x : []).filter(Boolean); return y.length ? `<p><b>${h}</b></p><ul>${y.map((v) => `<li>${esc(String(v))}</li>`).join("")}</ul>` : ""; };
  const descHtml =
    `<p>${esc(job.summary || job.title)}</p>` +
    (Array.isArray(job.overview) ? job.overview.map((x) => `<p>${esc(String(x))}</p>`).join("") : "") +
    `<ul>${li("Employer", job.organization)}${li("Post", job.post_name)}${li("Number of posts", job.total_vacancies ? inr(job.total_vacancies) : "")}${li("Qualification", job.qualification)}${
      li("Age limit", job.age_max ? `${job.age_min ? `${job.age_min} to ` : "up to "}${job.age_max} years` : "")}${li("Pay", job.salary)}${li("Place of work", job.location)}${li("Application fee", job.fee)}${
      li(isWalkin(job) ? "Walk-in date" : "Last date to apply", job.application_end ? fmtDate(job.application_end) : "")}</ul>` +
    (job.eligibility_notes ? `<p><b>Who can apply</b></p><p>${esc(String(job.eligibility_notes))}</p>` : "") +
    list("Selection process", job.selection_process) + list("How to apply", job.how_to_apply);
  const ld = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: ldJobTitle(job),
    description: descHtml,
    datePosted: job.published,
    employmentType: employmentTypeOf(job),
    directApply: false,
    identifier: { "@type": "PropertyValue", name: job.organization, value: job.id },
    // sameAs is the organisation's own website only (an application portal or a PDF is not the organisation)
    hiringOrganization: { "@type": "Organization", name: job.organization, ...(/^https?:\/\//i.test(job.official_website || "") ? { sameAs: job.official_website } : {}) },
    // (applicantLocationRequirements is Google's field for work-from-home jobs only: an on-site job must not carry it)
    jobLocation: jobLocationLd(job),
  };
  // without a printed last date the listing is treated as closed STALE_DAYS after publication — tell Google the same
  ld.validThrough = (job.application_end || addDays(job.published, Number(SITE.staleDays || 45))) + "T23:59:59+05:30";
  // Google accepts only these credential categories; the lowest level the job asks for is what a candidate needs.
  // Unknown qualification: no educationRequirements at all (never a guessed "bachelor degree").
  const cred = { "10th-pass": "high school", "12th-pass": "high school", "iti": "professional certificate", "engineering-diploma": "professional certificate",
    "diploma": "professional certificate", "graduate": "bachelor degree", "post-graduate": "postgraduate degree" };
  const rank = { "high school": 1, "professional certificate": 2, "bachelor degree": 3, "postgraduate degree": 4 };
  // "Post Graduate Degree/Diploma" names a postgraduate qualification, not an entry-level diploma
  const lvlJob = { ...job, qualification: String(job.qualification || "").replace(/\b(post[\s-]?graduate|p\.?\s?g\.?)(\s+degree\s*\/?\s*(or\s+)?)?\s*diploma\b/gi, "Post Graduate") };
  const lvl = qualsOf(lvlJob).map((q) => cred[q.slug]).filter(Boolean).sort((a, b) => rank[a] - rank[b])[0];
  if (lvl) ld.educationRequirements = { "@type": "EducationalOccupationalCredential", credentialCategory: lvl };
  if (sal) ld.baseSalary = { "@type": "MonetaryAmount", currency: "INR",
    value: { "@type": "QuantitativeValue", minValue: sal.min, maxValue: sal.max, unitText: sal.unit } };
  return ld;
}
/* The open jobs, indexed once per build (a search through 8,000 jobs for each of 8,000 pages took minutes). */
const NEXT_POOL = new WeakMap();
const groupBy = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
function nextPool(all) {
  if (NEXT_POOL.has(all)) return NEXT_POOL.get(all);
  const sorted = [...all].sort(liveFirst), open = sorted.filter((j) => statusOf(j).live && !LIB.factless(j));
  // the bigger recruitments first: more people can use them
  const big = [...open].sort((a, b) => (Number(b.total_vacancies) || 0) - (Number(a.total_vacancies) || 0));
  const pool = { org: groupBy(sorted, (j) => slug(orgKey(j))), open: big, state: groupBy(big, (j) => (oneStateOf(j) || {}).slug || ""), levels: new Map(open.map((j) => [j, new Set(levelsOf(j))])) };
  NEXT_POOL.set(all, pool);
  return pool;
}
/** Where to look next: other open jobs of this state and qualification, then this employer's other notices (open first). */
function relatedList(job, all) {
  const P = nextPool(all), ok = slug(orgKey(job)), st = oneStateOf(job), lvls = levelsOf(job);
  const orgJobs = (ok && P.org.get(ok)) || [], sameOrg = [];
  for (const j of orgJobs) { if (!statusOf(j).live) break; if (j.id !== job.id && !LIB.factless(j)) sameOrg.push(j); if (sameOrg.length === 4) break; }   // open ones come first in the list
  const inState = (st && P.state.get(st.slug)) || [];
  const fits = (j) => !lvls.length || lvls.some((l) => P.levels.get(j).has(l));
  const pick = (list, ok2) => { const out = []; for (const j of list) { if (j.id !== job.id && !sameOrg.includes(j) && ok2(j)) out.push(j); if (out.length === 6) break; } return out; };
  // a job in one town with its own page: that town's other jobs first
  const towns = NEAR.townsOf ? NEAR.townsOf(job) : [], near = towns.length === 1 && jobPlaces(job).length === 1 ? pick([...towns[0].open].sort((a, b) => (Number(b.total_vacancies) || 0) - (Number(a.total_vacancies) || 0)), fits) : [];
  let picks = near.length >= 3 ? near : pick(inState, fits);
  if (picks.length < 3) picks = pick(inState, () => true);
  const where = !picks.length ? "" : near.length >= 3 ? towns[0].name : st.name;
  if (!picks.length) picks = pick(P.open, fits);
  const q = qualsOf(job)[0];
  return (picks.length ? `<section class="related"><h2 class="section-h">${esc(where ? `More open jobs in ${where}` : "More open government jobs")}</h2><ul class="joblines">${picks.map(jobLine).join("")}</ul>
    <p class="more-links">${towns.slice(0, 3).map((t) => `<a href="${t.url}">Government jobs in ${esc(t.name)} (${t.open.length})</a> &middot; `).join("")}${st && inState.length > 1 ? `<a href="/state/${st.slug}/">All ${inState.length > 6 ? inr(inState.length) + " " : ""}open jobs in ${esc(st.name)}</a> &middot; ` : ""}${q ? `<a href="/qualification/${q.slug}/">Jobs for ${esc(q.name)}</a> &middot; ` : ""}<a href="/closing-soon/">Closing this week</a></p></section>` : "") +
    (sameOrg.length ? `<section class="related"><h2 class="section-h">Other open jobs at ${esc(orgKey(job) || job.organization)}</h2><ul class="joblines">${sameOrg.map(jobLine).join("")}</ul></section>` : "") +
    (ORG_PAGES.has(ok) && orgJobs.length > 3 ? `<p class="more-links"><a href="/organization/${ok}/">All ${inr(orgJobs.length)} notices from ${esc(orgKey(job) || job.organization)}</a></p>` : "");
}
function helpfulGuidesForJob(job) {
  if (!ALL_GUIDES || !ALL_GUIDES.length) return "";
  const stop = new Set("a an the to of for in on and or how what which your you guide government job jobs exam exams india 2026 vacancy notification recruitment".split(" "));
  const toks = (s) => new Set(String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !stop.has(w)));
  const jt = toks(`${job.title} ${job.organization} ${job.org_short || ""} ${job.qualification || ""} ${job.post_name || ""}`);
  const scored = ALL_GUIDES.map((g) => {
    const gt = toks(`${g.meta.title} ${g.slug.replace(/-/g, " ")}`);
    let s = 0; gt.forEach((w) => { if (jt.has(w)) s++; });
    return { g, s };
  }).sort((a, b) => b.s - a.s);
  // always-useful application guides as a baseline/fallback
  const universal = ["how-to-read-government-job-notification", "documents-required-government-job-application",
    "fill-online-government-job-form-without-mistakes", "government-job-eligibility-india"];
  let picks = scored.filter((x) => x.s > 0).slice(0, 3).map((x) => x.g);
  for (const u of universal) {
    if (picks.length >= 4) break;
    const g = ALL_GUIDES.find((x) => x.slug === u);
    if (g && !picks.includes(g)) picks.push(g);
  }
  picks = picks.slice(0, 3);
  if (!picks.length) return "";
  return `<p class="more-links"><b>Guides:</b> ${picks.map((g) => `<a href="/guides/${g.slug}/">${esc(String(g.meta.title).split(/\s+[—–]\s+/)[0])}</a>`).join(" &middot; ")}</p>`;
}
/** Preparation tips: the ones written from this notice, or — for a recruitment that has a written exam and is one of the
    big exams — what that exam rewards. Nothing for the rest: an interview post has no "previous years' papers". */
const EXAM_TIPS = [
  [/\b(NDA|CDS|AFCAT|INET)\b/, [`Prepare for the SSB interview along with the written paper: both decide selection.`, `Revise mathematics and general science from NCERT books first, then solve past papers with a timer.`, `Read a newspaper daily: current affairs count in the general ability paper and in the interview.`]],
  [/\bSSC\b|\bCGL\b|\bCHSL\b/, [`Practise quantitative aptitude and reasoning every day; add short, regular sessions for general awareness and English.`, `Solve SSC's own previous papers with a timer to learn the question types and the pace.`, `Practise typing early if the post has a skill test: it is a qualifying stage.`]],
  [/\bIBPS\b|\bSBI\b|\bRBI\b|\bNABARD\b|\bbank\b/i, [`Banking exams have sectional time limits: practise quantitative and reasoning sets against the clock.`, `Read banking and economic news daily for the general / financial awareness section.`, `Take full-length mock tests and review every wrong answer the same day.`]],
  [/\bRRBs?\b|\bRRC\b|\brailway\b/i, [`Railway exams test mathematics, reasoning and general awareness, and general science for technical and Level 1 posts: revise NCERT science of classes 9–10.`, `Practise arithmetic without a calculator until your speed is steady.`, `Check the medical standard of each post before you give your preferences: you must meet it to be appointed.`]],
  [/\b(police (constable|si|sub.?inspector)|constable|sub.?inspector|agniveer|CRPF|BSF|CISF|ITBP|assam rifles)\b/i, [`Train for the physical test along with the written exam: it is qualifying.`, `Practise previous papers of this force or state, and revise the state's own general knowledge.`, `Check the height, chest and vision standards in the notice before you apply.`]],
  [/\b(UPSC|[A-Z]{1,4}PSC|civil services?)\b/, [`Build the static subjects from standard books first, then add daily current affairs.`, `Practise writing full answers to time if the exam has a mains paper, not only objective questions.`, `Read the last five years' papers before choosing what to study in depth.`]],
];
function prepTipList(job) {
  const own = (Array.isArray(job.preparation_tips) ? job.preparation_tips : []).map((x) => String(x || "").trim()).filter(Boolean);
  if (own.length >= 3) return own.slice(0, 5);
  if (isWalkin(job) || !(hasWrittenExam(job) || require("./exams.js").examOf(job.title))) return [];
  const t = `${job.title} ${job.organization || ""}`, hit = EXAM_TIPS.find(([re]) => re.test(job.title)) || EXAM_TIPS.find(([re]) => re.test(t));
  return hit ? hit[1] : [];
}
function prepTips(job) {
  const own = (Array.isArray(job.preparation_tips) ? job.preparation_tips : []).filter(Boolean).length >= 3, all = prepTipList(job);
  if (!all.length) return "";
  return `<div class="prose"><h2 class="section-h">${own && !hasWrittenExam(job) ? "Prepare for the selection" : "How to prepare"}</h2>
    <ul>${all.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${hasWrittenExam(job) ? `
    <p class="tagrow"><a class="chip" href="/quiz/">Daily quiz</a><a class="chip" href="/tools/exam-score-calculator/">Score calculator</a></p>` : ""}
  </div>`;
}
/* In-content ad unit. Renders only when adsenseId is set, so the site stays
   clean (and policy-safe) until AdSense is approved. In-article placements
   earn far more than relying on Auto Ads alone. */
/* Share buttons (job, update and quiz pages): WhatsApp with the key facts and a tagged link, plus the phone's own share
   sheet (navigator.share, wired in site.js; shown only where the browser supports it). Placed after the details,
   never beside an Apply / Download button. */
/** Buttons under a job or an update: the exam's own page, and what its posts pay. Not on walk-ins and single-school KVS
    contracts, which pay a fixed amount. */
function examLinks(title, what, job, of = {}) {
  const c = CAL.forOrg && CAL.forOrg([of.org_short, of.organization].filter(Boolean).join(" "), title), cal = c ? ` <a class="btn btn-ghost" href="${c.url}">${esc(c.label)}</a>` : "";
  const ex = require("./exams.js").examOf(title); if (!ex) return cal ? `<p class="cta-row">${cal.trim()}</p>` : "";
  const own = SAL.pages.length && !(job && (isWalkin(job) || (ex.slug === "kvs" && !(Number(job.total_vacancies) >= 100)))) && !/apprentice/i.test(title), s = own && require("./salary-posts.js").forExam(ex.slug);
  return `<p class="cta-row"><a class="btn btn-ghost" href="/exam/${ex.slug}/">All ${esc(ex.name)} ${what} &rarr;</a>${s ? ` <a class="btn btn-ghost" href="/salary/${s.slug}/">Salary in hand</a>` : ""}${cal}</p>`;
}
function shareRow({ url, title, text, lang = "en" }) {
  const hi = lang === "hi";
  const tagged = `${url}${url.includes("?") ? "&" : "?"}utm_source=whatsapp&utm_medium=share`;
  const wa = "https://wa.me/?text=" + encodeURIComponent(`${text}\n${tagged}`);
  return `<div class="share-row"><span class="share-l">${hi ? "दोस्तों को भेजें:" : "Share with a friend:"}</span><a class="btn btn-ghost btn-wa" href="${esc(wa)}" target="_blank" rel="noopener nofollow">WhatsApp</a><button class="btn btn-ghost btn-share" type="button" hidden data-share-url="${esc(url)}" data-share-title="${esc(title)}" data-share-text="${esc(text)}" data-done="${hi ? "लिंक कॉपी हो गया" : "Link copied"}">${hi ? "शेयर करें" : "Share"}</button></div>`;
}
function jobShareText(job, lang = "en") {
  const hi = lang === "hi";
  const t = hi && job.hi && job.hi.title ? job.hi.title : job.title;
  return [t, job.total_vacancies ? `${hi ? "कुल पद" : "Posts"}: ${inr(job.total_vacancies)}` : "",
    job.application_end ? `${isWalkin(job) ? (hi ? "वॉक-इन तिथि" : "Walk-in") : hi ? "अंतिम तिथि" : "Last date"}: ${hi ? hiDateKF(job.application_end) : fmtDate(job.application_end)}` : ""].filter(Boolean).join("\n");
}
/** The job's one real state (not "All India", not overseas), or null when it lists none or several. */
function oneStateOf(job) {
  if (isGulf(job)) return null;
  const s = statesOf(job).filter((x) => x.slug !== "all-india");
  return s.length === 1 ? s[0] : null;
}
let COMBO_PAGES = new Set();   // "state/qual" pairs that get a page (set before job pages are rendered)
function adSlot(label, { format = "in-article", tag = "aside" } = {}) {
  // A manual unit needs its ad-unit ID: config.json "adsenseSlots" per placement ({"job-top", "job-mid", "job-end",
  // "update-mid", "quiz-end", "guide-inline", "news-inline", "list-inline", "tool-result"}, so AdSense reports each
  // placement), else the one "adsenseSlot". Without either, Auto ads (switched on in AdSense) place them.
  // Rules: labelled "Advertisement", never beside an Apply / Download / Start / Calculate button.
  const unit = (SITE.adsenseSlots || {})[String(label || "").replace(/^hi-/, "")] || SITE.adsenseSlot;
  if (!SITE.adsenseId || !unit) return "";
  if (format === "responsive") return `<${tag} class="ad-slot ad-responsive" aria-label="Advertisement" data-slot="${esc(label || "")}">
    <span class="ad-label">Advertisement</span>
    <ins class="adsbygoogle" style="display:block" data-ad-client="${esc(SITE.adsenseId)}" data-ad-slot="${esc(unit)}" data-ad-format="auto" data-full-width-responsive="true"></ins>
    <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
  </${tag}>`;
  const hi = /^hi-/.test(label || "");
  const promo = `<b>${hi ? "सरकारी नौकरी का अलर्ट सबसे पहले" : "Get new govt job alerts first"}</b><span>${hi ? "सरकारी रडार ऐप — आपके राज्य और योग्यता की भर्तियाँ" : "Sarkari Radar app — jobs for your state and qualification"}</span><a href="/app/">${hi ? "ऐप लें" : "Get the app"}</a>`;
  return `<aside class="ad-slot" aria-label="Advertisement" data-slot="${esc(label || "")}">
    <span class="ad-label">Advertisement</span>
    <ins class="adsbygoogle" style="display:block;text-align:center" data-ad-client="${esc(SITE.adsenseId)}" data-ad-slot="${esc(unit)}" data-ad-format="fluid" data-ad-layout="in-article"></ins>
    <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
    <div class="ad-fallback">${promo}</div>
  </aside>`;
}
/* The ad networks that may serve ads in the Android app through AdMob mediation (config.json "admob.mediation"). */
const AD_NETWORKS = {
  meta: "Meta Audience Network",
  applovin: "AppLovin",
  inmobi: "InMobi",
  liftoff: "Liftoff Monetize (Vungle)",
  unity: "Unity Ads",
  mintegral: "Mintegral",
  ironsource: "ironSource",
  dtexchange: "Digital Turbine DT Exchange",
  moloco: "Moloco",
  pangle: "Pangle",
  pubmatic: "PubMatic",
  bigo: "Bigo Ads",
  chartboost: "Chartboost",
};
function mediationPolicy() {
  const list = [].concat((SITE.admob || {}).mediation || []).map((k) => AD_NETWORKS[String(k).toLowerCase()]).filter(Boolean);
  if (!list.length) return "";
  return `\n\nGoogle AdMob may also fill ad spaces with ads from these partner networks, chosen by an automatic auction: ${list.join(", ")}. They may collect the same kinds of information described above, under their own privacy policies.`;
}
/* The job page's call to action, labelled for what the link really is (lib.js applyInfo): never "Apply" for a
   homepage. Also used by the Hindi pages (lang "hi") and, as cta/cta_url, by the app. */
const CTA_TEXT = {
  en: { apply: "Apply online", page: "Recruitment page", form: "Download notice &amp; form", walkin: "Walk-in notice", email: "Notice (apply by email)", notice: "Read official notification", website: "Official website",
    hintPage: "Opens this recruitment’s page on the official site — the notice and application details are there.",
    hintEmail: "Apply by email: the address, format and documents are given in the notice.",
    careers: "Official recruitment page", hintCareers: "Opens the organisation’s official Recruitment / Careers page, where this notice and its application link are listed.",
    hintApply: "Opens the official application page.",
    hintForm: "Offline application: download the notice and form, fill it in and send it as the notice says.",
    hintWalkin: "Walk-in interview: go to the venue on the date in the notice, with the documents it lists.",
    hintNotice: "The official notification explains how to apply.",
    hintWebsite: "The official notice gives no direct application page — open the official website’s Recruitment / Careers section. The steps are below.",
    notif: "Notification PDF", site: "Official website", modes: { online: "Online", offline: "Offline (by post / in person)", walkin: "Walk-in interview", email: "By email", unknown: "" } },
  hi: { apply: "ऑनलाइन आवेदन करें", page: "भर्ती पेज", form: "नोटिस और फ़ॉर्म डाउनलोड करें", walkin: "वॉक-इन नोटिस", email: "नोटिस (ईमेल से आवेदन)", notice: "ऑफिशियल नोटिफिकेशन पढ़ें", website: "ऑफिशियल वेबसाइट",
    hintPage: "ऑफिशियल साइट पर इस भर्ती का पेज खुलेगा — नोटिस और आवेदन की जानकारी वहीं है।",
    hintEmail: "ईमेल से आवेदन: पता, फ़ॉर्मेट और दस्तावेज़ नोटिस में दिए हैं।",
    careers: "ऑफिशियल भर्ती पेज", hintCareers: "संस्था का ऑफिशियल Recruitment / Careers पेज खुलेगा — यह नोटिस और उसका आवेदन लिंक वहीं मिलेगा।",
    hintApply: "ऑफिशियल आवेदन पेज खुलेगा।",
    hintForm: "ऑफलाइन आवेदन: नोटिस और फ़ॉर्म डाउनलोड करें, भरें और नोटिस में दिए तरीके से भेजें।",
    hintWalkin: "वॉक-इन इंटरव्यू: नोटिस में दी गई तारीख पर, बताए गए दस्तावेज़ों के साथ पहुँचें।",
    hintNotice: "आवेदन का तरीका ऑफिशियल नोटिफिकेशन में दिया है।",
    hintWebsite: "नोटिस में सीधा आवेदन पेज नहीं है — ऑफिशियल वेबसाइट के Recruitment / Careers सेक्शन में देखें। तरीका नीचे दिया है।",
    notif: "नोटिफिकेशन PDF", site: "ऑफिशियल वेबसाइट", modes: { online: "ऑनलाइन", offline: "ऑफलाइन (डाक / स्वयं)", walkin: "वॉक-इन इंटरव्यू", email: "ईमेल से", unknown: "" } },
};
/* The official website the same organisation's other notices gave (exact organisation name, most frequent host):
   the button of a job whose own notice gave no official link at all. Never guessed from a name. */
let ORG_HOME = null;
const orgNameKey = (s) => String(s || "").toLowerCase().replace(/\(.*?\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
function orgHomeOf(job) {
  if (!ALL_JOBS.length) return "";   // before the build has loaded its data (tests, helpers)
  if (!ORG_HOME) {
    const votes = new Map();
    for (const j of ALL_JOBS) {
      const k = orgNameKey(j.organization), h = j.official_website ? hostOf(j.official_website) : "";
      if (k.length < 8 || !h || LIB.isAggregator(h)) continue;
      if (!votes.has(k)) votes.set(k, new Map());
      votes.get(k).set(h, (votes.get(k).get(h) || 0) + 1);
    }
    ORG_HOME = new Map([...votes].map(([k, m]) => [k, [...m].sort((x, y) => y[1] - x[1])[0][0]]));
  }
  const h = ORG_HOME.get(orgNameKey(job.organization));
  return h ? `https://${h}/` : "";
}
function ctaOf(job) {
  const a = LIB.applyInfo(job);
  if (a.cta) return a;
  // no official link stored: the body's homepage from its name, or the non-aggregator source page
  const home = LIB.hostFromTitle(job.title) ? `https://${LIB.hostFromTitle(job.title)}/` : LIB.officialHomeFor(job.title);
  if (home) return { ...a, cta: "website", url: home };
  if (job.source && !LIB.isAggregator(hostOf(job.source))) return { ...a, cta: "notice", url: job.source };
  const sibling = orgHomeOf(job);
  if (sibling) return { ...a, cta: "website", url: sibling };
  return a;
}
function ctaHtml(job, lang = "en", { hint = true } = {}) {
  const T = CTA_TEXT[lang], c = ctaOf(job);
  if (!c.cta) return "";
  const ext = `target="_blank" rel="noopener nofollow"`;
  const same = (u) => u && c.url && u.replace(/\/+$/, "") === c.url.replace(/\/+$/, "");
  const notif = job.official_notification && !same(job.official_notification) ? `<a class="btn btn-ghost" href="${esc(job.official_notification)}" ${ext}>${T.notif}</a>` : "";
  const site = job.official_website && c.cta !== "website" && hostOf(job.official_website) !== hostOf(c.url) ? `<a class="btn btn-ghost" href="${esc(job.official_website)}" ${ext}>${T.site}</a>` : "";
  const hintText = { apply: T.hintApply, page: T.hintPage, form: T.hintForm, walkin: T.hintWalkin, email: T.hintEmail, careers: T.hintCareers, notice: T.hintNotice, website: T.hintWebsite }[c.cta];
  return `<div class="cta-row"><a class="btn btn-primary btn-cta" href="${esc(c.url)}" ${ext}>${T[c.cta]} &#8599;</a>${notif}${site}</div>${hint && hintText ? `<p class="cta-hint">${hintText}</p>` : ""}`;
}
function keyFacts(job, lang = "en", { cta = true } = {}) {
  const hi = lang === "hi", T = CTA_TEXT[lang];
  const d = daysLeft(job.application_end);
  const left = d === null ? "" : d < 0 ? (hi ? "बंद" : "closed") : d === 0 ? (isWalkin(job) ? (hi ? "आज" : "today") : hi ? "आज अंतिम दिन" : "last day today") : (hi ? `${d} दिन बाकी` : `${d} day${d === 1 ? "" : "s"} left`);
  const date = (x) => (hi ? hiDateKF(x) : fmtDate(x));
  const facts = [
    job.total_vacancies ? [hi ? "कुल पद" : "Posts", inr(job.total_vacancies)] : null,
    job.application_end ? [isWalkin(job) ? (hi ? "वॉक-इन तिथि" : "Walk-in date") : hi ? "अंतिम तिथि" : "Last date", `${date(job.application_end)}${left ? `<small class="kf-left ${d !== null && d <= 7 ? "soon" : ""}">${left}</small>` : ""}`] : null,
    job.age_max ? [hi ? "आयु सीमा" : "Age limit", `${job.age_min ? job.age_min + "–" : (hi ? "" : "Up to ")}${job.age_max}${hi ? " वर्ष" : " years"}`] : null,
    qualsOf(job).length ? [hi ? "योग्यता" : "Qualification", esc(qualsOf(job).map((q) => (hi ? QUAL_HI_KF[q.slug] : "") || q.name).slice(0, 2).join(" / "))] : null,
    T.modes[LIB.applyMode(job)] ? [hi ? "आवेदन का तरीका" : "How to apply", T.modes[LIB.applyMode(job)]] : null,
  ].filter(Boolean);
  if (!facts.length && !(cta && ctaOf(job).cta)) return "";
  return `<section class="keyfacts" aria-label="${hi ? "मुख्य जानकारी" : "Key facts"}">
    ${facts.length ? `<dl class="kf-grid">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>` : ""}
    ${cta ? ctaHtml(job, lang) : ""}
  </section>`;
}
const QUAL_HI_KF = { "10th-pass": "10वीं पास", "12th-pass": "12वीं पास", graduate: "स्नातक", "engineering-diploma": "इंजीनियरिंग / डिप्लोमा", "post-graduate": "स्नातकोत्तर" };
const HI_MONTHS_KF = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
function hiDateKF(iso) { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${Number(m[3])} ${HI_MONTHS_KF[Number(m[2]) - 1]} ${m[1]}` : ""; }

/* JobPosting "title" is the job (the post), not the headline: Google asks for the role without company or "Apply Online". */
function ldJobTitle(job) {
  const p = String(job.post_name || "").replace(/\s+/g, " ").trim();
  if (p && p.length <= 110 && !/^(various|more|other|multiple|different)( posts?)?$/i.test(p)) return p;
  return shortTitle(job.title).replace(/\s*\b(recruitment|notification|vacancy|bharti)\s*20\d\d\s*$/i, "").trim() || job.title;
}
function addDays(iso, n) { const t = Date.parse(String(iso || "").slice(0, 10)); return isNaN(t) ? new Date(BUILT.getTime() + n * 86400000).toISOString().slice(0, 10) : new Date(t + n * 86400000).toISOString().slice(0, 10); }

function buildJob(job, all) {
  const st = statusOf(job);
  const canonical = `${SITE.url}/jobs/${job.id}/`;
  const title = seoTitle(job);
  const desc = seoDesc(job);
  const steps = (job.how_to_apply || []).map((s) => `<li>${esc(s)}</li>`).join("\n");
  const pct = windowPct(job);
  const faqs = faqsFor(job);
  const st1 = oneStateOf(job);
  // a cancelled / postponed recruitment is not a job opening: no JobPosting markup (the page stays, with the notice)
  // no JobPosting for a cancelled / postponed recruitment, nor for a record that has no fact from the notice yet (its
  // employer name is a guess from the headline — LIB.factless; enrich-jobs.js reads the notice again)
  const ld = [...(job.notice_status || LIB.factless(job) ? [] : [jobLd(job)]), breadcrumbLd([
    { name: "Jobs", url: SITE.url + "/" },
    ...(st1 ? [{ name: `${st1.name} govt jobs`, url: `${SITE.url}/state/${st1.slug}/` }] : []),
    ...(ORG_PAGES.has(slug(orgKey(job))) ? [{ name: orgKey(job), url: `${SITE.url}/organization/${slug(orgKey(job))}/` }] : []),
    { name: job.title, url: canonical },
  ])];
  const src = srcHostOf(job), upd = updatedOf(job);
  if (faqs.length) ld.push(faqLd(faqs));
  const selection = Array.isArray(job.selection_process) && job.selection_process.length
    ? `<h2 class="section-h">Selection process</h2><ol class="steps">${job.selection_process.map((s)=>`<li>${esc(s)}</li>`).join("")}</ol>`
    : "";
  const elig = eligibilityProse(job);
  const pay = salaryProse(job), overview = overviewProse(job);
  const between = !!(selection || pay || steps);   // a content block between job-mid and the Apply bar

  const hiAlt = hasHiPage(job) ? { ...(SITE.crawlHindiDetail ? { alternates: [{ hreflang: "en", href: canonical }, { hreflang: "hi", href: `${SITE.url}/hi/jobs/${job.id}/` }, { hreflang: "x-default", href: canonical }] } : {}), langSwitch: `/hi/jobs/${job.id}/` } : {};
  // headline-only (its notice is read again within the daily AI budget): noindex until it has its facts
  return head({ title, desc, canonical, ld, ogType: "article", image: ogImage(`og/jobs/${job.id}.png`), ...hiAlt, ...(LIB.factless(job) ? { noindex: true } : {}) }) + `
<main class="wrap" id="main">
  ${hasHiPage(job) ? `<p class="lang-note" lang="hi"><a href="/hi/jobs/${esc(job.id)}/">यह जानकारी हिंदी में पढ़ें &rarr;</a></p>` : ""}
  <p class="crumb"><a href="/">Jobs</a> &nbsp;&rsaquo;&nbsp; ${st1 ? `<a href="/state/${st1.slug}/">${esc(st1.name)} govt jobs</a> &nbsp;&rsaquo;&nbsp; ` : ""}${ORG_PAGES.has(slug(orgKey(job)))
    ? `<a href="/organization/${slug(orgKey(job))}/">${esc(orgKey(job))}</a>`
    : esc(orgKey(job) || job.organization)}</p>
  <div class="detail-head">
    <div class="headline-row">
      <span class="org-tag">${esc(job.organization)}</span>
      <span class="status ${st.cls}">${esc(st.label)}</span>
    </div>
    <h1>${esc(job.title)}</h1>
    <p class="provenance">${src ? `Source: ${esc(src)} &middot; ` : ""}Published ${fmtDate(job.published)}${upd ? ` &middot; Updated ${fmtDate(upd)}` : ""}</p>
    ${job.via === "official" ? `<p class="verified">✓ Verified from the official website${job.official_website ? ` — <a href="${esc(job.official_website)}" rel="nofollow noopener" target="_blank">${esc(hostOf(job.official_website))}</a>` : ""}</p>` : ""}
    ${job.notice_status ? statusBanner(job, "en") : ""}
    ${!job.notice_status && isStale(job) ? `<div class="closed-notice"><strong>This recruitment has closed.</strong> ${job.application_end ? (isWalkin(job) ? `The walk-in was on ${fmtDate(job.application_end)}.` : `The last date to apply was ${fmtDate(job.application_end)}.`) : `Its notice is more than ${Number(SITE.staleDays || 45)} days old.`} This page is kept for reference — <a href="/">browse current open jobs</a> or check the <a href="/updates/">latest results &amp; admit cards</a>.</div>` : ""}
    ${keyFacts(job, "en", { cta: statusOf(job).live })}
    <p class="lede">${esc(job.summary || "")}</p>
    ${(job.summary_hindi || (job.hi && job.hi.summary)) ? `<p class="hindi" lang="hi">${esc(job.summary_hindi || job.hi.summary)}</p>` : ""}
    ${pct !== null ? `<div class="window" role="img" aria-label="Application window from ${fmtDate(job.application_start)} to ${fmtDate(job.application_end)}">
      <div class="bar"><span class="fill ${st.cls}" style="width:${pct.toFixed(0)}%"></span></div>
      <div class="window-ends"><span>${fmtDate(job.application_start)}</span><span>${fmtDate(job.application_end)}</span></div>
    </div>` : ""}
  </div>
  ${String(job.summary || "").length >= 100 ? adSlot("job-top") : ""}

  <h2 class="section-h">Recruitment details</h2>
  <div class="spec"><dl>
    ${row("Organisation", esc(job.organization))}
    ${row("Post name", esc(job.post_name))}
    ${row("Total vacancies", job.total_vacancies ? `<span class="mono">${inr(job.total_vacancies)}</span>` : "")}
    ${row("Qualification", esc(job.qualification))}
    ${row("Age limit", job.age_max ? `${job.age_min ? job.age_min + "&ndash;" : "Up to "}${job.age_max} years` : "")}
    ${row("Salary", esc(job.salary))}
    ${row("Application fee", esc(job.fee))}
    ${row("Job location", esc(job.location))}
    ${row("Advertisement no.", esc(job.advt_no && String(job.advt_no).length <= 80 ? job.advt_no : ""))}
    ${row("Application starts", job.application_start ? fmtDate(job.application_start) : "", true)}
    ${row(isWalkin(job) ? "Walk-in date" : "Last date to apply", job.application_end ? `<b>${fmtDate(job.application_end)}</b>` : "")}
    ${row(examDateLabel(job), job.exam_date && !(isWalkin(job) && (!job.application_end || job.exam_date <= job.application_end)) ? fmtDate(job.exam_date) : "", true)}
  </dl></div>
  ${shareRow({ url: canonical, title: job.title, text: jobShareText(job) })}

  ${elig ? `<div class="prose"><h2 class="section-h">Who can apply</h2>${elig}</div>` : ""}

  ${elig && between ? adSlot("job-mid") : ""}

  ${selection}

  ${pay ? `<div class="prose"><h2 class="section-h">Salary in hand</h2>${pay}</div>` : ""}

  ${steps ? `<h2 class="section-h">How to apply</h2><ol class="steps">${steps}</ol>` : ""}
  ${steps && LIB.applyMode(job) === "online" && statusOf(job).live ? `<p class="more-links"><b>For the form:</b> ${((fm) => fm ? `<a href="/tools/${fm.slug}/">${esc(fm.short[0])} photo and signature size</a> &middot; ` : "")(require("./formspecs.js").forOrg(orgKey(job) || job.organization, job.title))}<a href="/tools/photo-resizer/">photo resizer</a> &middot; <a href="/tools/signature-resizer/">signature</a> &middot; <a href="/tools/jpg-to-pdf/">certificates as PDF</a></p>` : ""}

  ${statusOf(job).live
    ? (ctaHtml(job, "en", { hint: false }) ? `<div class="apply-bar">${ctaHtml(job, "en", { hint: false })}</div>` : "")
    : (job.official_notification ? `<div class="apply-bar"><a class="btn btn-ghost" href="${esc(job.official_notification)}" target="_blank" rel="noopener nofollow">Official notification (for reference)</a></div>` : "")}

  ${overview ? `<div class="prose">
    <h2 class="section-h">About this recruitment</h2>
    ${overview}
  </div>` : ""}
  <p class="note">Check dates and eligibility in the official notice before you apply. ${esc(SITE.brand)} is not a government website.</p>
  ${tgCta("new government jobs")}

  ${examLinks(job.title, "updates — admit card, answer key, result", job, job)}
  ${prepTips(job)}

  ${adSlot("job-end")}

  ${faqSection(faqs)}

  ${relatedList(job, all)}
  ${helpfulGuidesForJob(job)}
</main>` + foot();
}
/** Red banner on a cancelled / postponed recruitment, with the official notice (EN + HI). */
function statusBanner(job, lang = "en") {
  const hi = lang === "hi", c = job.notice_status === "cancelled";
  const head = hi ? (c ? "यह भर्ती रद्द कर दी गई है।" : "यह भर्ती स्थगित कर दी गई है।") : (c ? "This recruitment has been cancelled." : "This recruitment has been postponed.");
  const date = job.status_date ? (hi ? ` (${hiDateKF(job.status_date)})` : ` (${fmtDate(job.status_date)})`) : "";
  const link = job.status_link ? ` <a href="${esc(job.status_link)}" target="_blank" rel="noopener nofollow">${hi ? "ऑफिशियल नोटिस देखें" : "Read the official notice"} &#8599;</a>` : "";
  const upd = job.status_update ? ALL_UPDATES.find((u) => u.id === job.status_update) : null;
  const hiPage = hi && upd && upd.hi && upd.hi.title;        // Hindi update pages exist only for updates with a Hindi version
  const ours = job.status_update ? ` <a href="${hiPage ? "/hi" : ""}/updates/${esc(job.status_update)}/">${hi ? "पूरी जानकारी" : "Details"}</a>` : "";
  return `<div class="status-banner ${c ? "cancelled" : "postponed"}" role="alert"><strong>${head}</strong> ${esc(job.status_note || "")}${date}.${link}${ours} ${hi ? "यह पेज संदर्भ के लिए रखा गया है।" : "This page is kept for reference."}</div>`;
}

/* ---- 404 -------------------------------------------------------- */
function build404() {
  return head({ title: "Page not found | " + SITE.name, desc: "The page you were looking for doesn't exist.",
    canonical: SITE.url + "/404", ld: [], noAds: true }) + `
<main class="wrap" id="main">
  <section class="hero">
    <p class="eyebrow">404</p>
    <h1>That page isn't here.</h1>
    <p>The notification may have expired or the link is wrong. Browse the latest jobs instead.</p>
    <div class="apply-bar"><a class="btn btn-primary" href="/">See latest jobs</a></div>
  </section>
</main>` + foot();
}

/* ---- Feeds ------------------------------------------------------ */
/* Which pages the sitemaps offer Google (25 Dec 2026). Google downloads our sitemaps within seconds of every update and
   then opens almost nothing: it had never seen the address of UPSRTC Conductor or of 8 of 15 recruitments with 100+
   posts, and of 4,145 jobs listed in a month it showed 9 (8 of them 200+ posts). So they carry only what is worth its few
   visits: recruitments with 10+ posts (config minSitemapPosts), a major recruiter's notice, and every page Google already
   shows (SEARCH_PAGES). The rest stays live and linked. ping-google.js also announces new jobs through the Indexing API,
   but Google keeps no record of those pings (0 of 84 looked up): do not count on it for anything left out here. */
const MAJOR_RECRUITER = /\b(SSC|UPSC|RRBs?|RRC|IBPS|SBI|RBI|NABARD|SEBI|LIC|NIACL|EPFO|ESIC|FCI|DSSSB|[A-Z]{1,4}PSC|[A-Z]{1,4}SSC|[A-Z]{1,4}SSSC|HSSC|BPSC|JSSC|OSSSC|PSSSB|KVS|NVS|AIIMS|DRDO|ISRO|BARC|BEL|BHEL|NTPC|ONGC|IOCL|HPCL|BPCL|GAIL|SAIL|Coal India|Indian Army|Army|Navy|Air Force|Agniveer|CRPF|BSF|CISF|ITBP|SSB|Assam Rifles|Police|High Court|Supreme Court|India Post|Railway)\b/;
const MIN_SITEMAP_POSTS = Number(SITE.minSitemapPosts ?? 10);
function sitemapWorthy(j) {
  if (SEARCH_PAGES.has(`/jobs/${j.id}/`)) return true;
  const v = Number(j.total_vacancies) || 0;
  if (v >= MIN_SITEMAP_POSTS) return true;
  return (v === 0 || v >= 4) && MAJOR_RECRUITER.test(`${j.org_short || ""} ${j.title || ""}`);   // not the one-post notices of AIIMS or ESIC
}
/** An update page: the last two weeks, or what Google already shows. Nobody searches for a result months later here. */
const updateWorthy = (u) => SEARCH_PAGES.has(`/updates/${u.id}/`) || -(daysLeft(String(u.date || "").slice(0, 10)) ?? -999) <= 14;
function buildSitemap(jobs, cats, extra = [], mods = new Map()) {
  // lastmod must be honest: a page's own date, not "today" on every build (Google stops trusting a
  // sitemap whose dates are all today). Hubs genuinely change daily and keep today's date.
  // Jobs closed for 60+ days stay live and linked but leave the sitemap, so crawl slots go to new pages.
  const today = IST_DATE;
  // Google crawls a young site only ~100-200 pages a day, so the sitemap lists what is worth that budget:
  // jobs leave it 2 days after closing (config sitemapClosedDays); their pages stay live and linked. (At 15 days a
  // quarter of the sitemap was closed jobs while Search Console showed 70% of open ones "Discovered – not indexed".)
  const cutoff = new Date(BUILT.getTime() - Number(SITE.sitemapClosedDays ?? 2) * 86400000).toISOString().slice(0, 10);
  const mapJobs = jobs.filter((j) => !(j.application_end && j.application_end < cutoff) && !LIB.factless(j) && sitemapWorthy(j));
  const urls = [
    { loc: SITE.url + "/", mod: today },
    ...extra.map((u) => ({ loc: `${SITE.url}/${u}`, mod: mods.get(u) || today })),
    ...cats.filter((c) => !c.noindex).map((c) => ({ loc: `${SITE.url}/${c.kind}/${c.slug ? c.slug + "/" : ""}`, mod: mods.get(`${c.kind}/${c.slug ? c.slug + "/" : ""}`) || c.mod || today })),
    ...mapJobs.map((j) => ({ loc: `${SITE.url}/jobs/${j.id}/`, mod: j.published || today })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
    urls.map((u) => `<url><loc>${u.loc}</loc><lastmod>${u.mod}</lastmod></url>`).join("") +
    `</urlset>`;
}
/* Fresh-URL sitemap: only pages published today and the two days before (IST), plus the hubs that list them.
   It stays small and is re-submitted to Search Console after every deploy (notify-search.js), so Google
   can find brand-new pages without wading through the full sitemap. Dates are the pages' own dates. */
function buildLatestSitemap({ jobs, updates, news }) {
  const day = (x) => (String(x || "").match(/^\d{4}-\d{2}-\d{2}/) || [])[0];
  const fresh = (x) => { const d = day(x) && daysLeft(day(x)); return d !== null && d !== undefined && d <= 0 && d >= -2; };
  const urls = [];
  const add = (p, mod) => urls.push(`<url><loc>${SITE.url}/${p}</loc><lastmod>${mod}</lastmod></url>`);
  for (const h of ["", "latest/", "jobs/", "closing-soon/", ...TOPIC_HUBS.map((t) => `${t.slug}/`), "vacancy-tracker/", "updates/", ...Object.keys(UPDATE_TYPES).map((k) => `updates/${k}/`), "news/"]) add(h, IST_DATE);
  // English pages only: while Google's crawl budget for the site is small, the fresh list points it at the
  // primary job/result pages first (the Hindi twins stay in sitemap.xml and are linked via hreflang).
  // Headline-only jobs are noindex until their notice is read: listing them would spend crawls on pages Google must drop.
  for (const j of jobs) if (fresh(j.published) && !LIB.factless(j) && sitemapWorthy(j)) add(`jobs/${j.id}/`, day(j.published));
  for (const u of updates) if (fresh(u.date)) add(`updates/${u.id}/`, day(u.date));
  for (const a of news) if (fresh(a.date) && !isAnalysis(a)) add(`news/${a.id}/`, day(a.date));
  for (const p of [...NEAR.pages.filter((p) => !p.noindex), ...DSH.pages, ...DA.pages, ...HOL.pages, ...SAL.pages, ...CAL.pages, ...TOOL_NEW]) if ((daysLeft(p.date) ?? -99) >= -10) add(p.rel, p.date);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>\n`;
}
/* Google News sitemap: results, admit cards, answer keys, exam dates and current-affairs articles from today and
   yesterday (Google reads news sitemaps far more often than ordinary ones). Job pages use JobPosting instead. */
function buildNewsSitemap({ updates, news }) {
  const day = (x) => (String(x || "").match(/^\d{4}-\d{2}-\d{2}/) || [])[0];
  const recent = (x) => { const d = day(x) ? daysLeft(day(x)) : null; return d !== null && d <= 0 && d >= -1; };
  const items = [
    ...updates.filter((u) => recent(u.date)).map((u) => ({ loc: `${SITE.url}/updates/${u.id}/`, date: day(u.date), title: u.title })),
    ...news.filter((a) => recent(a.date) && !isAnalysis(a)).map((a) => ({ loc: `${SITE.url}/news/${a.id}/`, date: day(a.date), title: a.title })),
  ].slice(0, 1000);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">` +
    items.map((x) => `<url><loc>${x.loc}</loc><news:news><news:publication><news:name>${esc(SITE.brand)}</news:name><news:language>en</news:language></news:publication><news:publication_date>${x.date}</news:publication_date><news:title>${esc(x.title)}</news:title></news:news></url>`).join("") +
    `</urlset>\n`;
}
/* /search.json — loaded by the homepage only when someone starts typing: every open (and recently closed) job plus
   the last 60 days of results/admit cards/answer keys, so search covers the whole site without heavy page markup. */
/* ---- Android app data: /app/v1/ (static JSON on Cloudflare — the app's whole backend) ----
   index.json  open jobs + those closed in the last 15 days, results/admit cards of the last 60 days, filter lists
   j/<id>.json one job in full, u/<id>.json one update in full. Field names are short in the index (it is fetched on
   every app refresh) and long in the detail files. Bump APP_API when a field changes meaning. */
const APP_API = 1;
const appDay = (x) => (String(x || "").match(/^\d{4}-\d{2}-\d{2}/) || [])[0] || "";
const appArr = (x) => (Array.isArray(x) ? x.filter(Boolean).map(String) : x ? [String(x)] : []);
const appStr = (x) => (x == null || typeof x === "object" ? "" : String(x));
const appFaq = (x) => (Array.isArray(x) ? x.filter((f) => f && f.q && f.a).map((f) => ({ q: String(f.q), a: String(f.a) })) : []);
function appStates(job) { return isGulf(job) ? ["gulf"] : statesOf(job).map((st) => st.slug); }
const inAppFeed = (j) => { if (isStale(j) || isGulf(j)) return false; const d = daysLeft(j.application_end); return statusOf(j).live || (d !== null && d >= -15); };
const appFeedCutoff = () => new Date(BUILT.getTime() - 60 * 86400000).toISOString().slice(0, 10);
function appJobsInFeed(jobs) {
  // the app is "Govt Job Alerts": overseas (Gulf) jobs are private, so they stay on the website's labelled Gulf section only
  // ...and a job whose notice gave no official link of any kind waits until one is found (apply-links.js): the app
  // and its alerts only carry jobs a candidate can check at the source
  return jobs.filter((j) => inAppFeed(j) && ctaOf(j).url).sort(liveFirst);
}
function appUpdatesInFeed(updates) {
  const cutoff = appFeedCutoff();
  return updates.filter((u) => UPDATE_TYPES[u.type] && appDay(u.date) >= cutoff).sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

/* ---- The file budget -------------------------------------------------------------------------------------------
   Cloudflare Pages deploys at most 20,000 files (free plan; 100,000 on a paid plan — then set "maxFiles": 100000 in
   config.json). Every job costs up to four files (page, Hindi page, app feed file, share image) and every update up
   to four, and the site adds about 100 jobs and 40 updates a day, so without a budget a deployment would one day be
   refused and the site would stop updating. fitToBudget() estimates the files of this build; when the estimate
   passes the limit, the longest-closed jobs and the oldest updates leave the BUILD, oldest first (never an open
   job): their records stay in data/, their addresses get the "archived" page (/jobs/404.html, /updates/404.html).
   So the site always keeps as much history as fits, and a build never fails for size. */
const MAX_FILES = Math.max(2000, Number(SITE.maxFiles) || 20000);
const FILES_RESERVE = 3500;   // hubs, organisation/state/exam/news/tool/quiz pages and assets (about 1,400 today) + headroom
const OG_MAX_JOBS = Number(SITE.ogMaxJobs ?? 700), OG_MAX_UPDATES = Number(SITE.ogMaxUpdates ?? 200);
// the app's per-record data lives in 2 × APP_SHARDS bundle files (counted in FILES_RESERVE), not one file per record
const APP_SHARDS = 64;
function appShard(id) { let h = 5381; for (const c of String(id)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h % APP_SHARDS; }
function fileCost(kind, x) {
  if (kind === "job") return 1 + (hasHiPage(x) ? 1 : 0);
  return 1 + (x.hi && x.hi.title ? 1 : 0);
}
/* Pages Google shows in search (data/gsc.json searchPages: every page with impressions in the last 90 days, written by
   gsc.js) leave the build LAST. Archiving the longest-closed pages first had, by 21 Dec 2026, turned the pages behind
   39% of the site's search impressions into 404s (the closed job pages Google had indexed were the oldest ones). */
const SEARCH_PAGES = (() => {
  try {
    const g = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "gsc.json"), "utf8"));
    const list = [...(g.searchPages || []), ...(g.topPages || []).map((p) => p.page), ...(g.opportunities || []).map((p) => p.page)];
    return new Set(list.map((p) => String(p || "").split(/[?#]/)[0]).filter((p) => p.startsWith("/")));
  } catch { return new Set(); }
})();
function fitToBudget(jobs, updates, maxFiles = MAX_FILES) {
  const cut = appFeedCutoff(), day = (v) => String(v || "").slice(0, 10);
  const og = Math.min(jobs.filter((j) => statusOf(j).live).length, OG_MAX_JOBS) + Math.min(updates.length, OG_MAX_UPDATES);
  let total = FILES_RESERVE + og + jobs.reduce((n, j) => n + fileCost("job", j), 0) + updates.reduce((n, u) => n + fileCost("update", u, cut), 0);
  const out = { jobs: new Set(), updates: new Set(), estimate: total, limit: maxFiles, newest: "" };
  if (total <= maxFiles) return out;
  const cand = [
    ...jobs.filter((j) => !statusOf(j).live).map((j) => ({ job: true, id: j.id, at: day(j.application_end) || day(j.published) || "0000", cost: fileCost("job", j) })),
    ...updates.map((u) => ({ job: false, id: u.id, at: day(u.date) || "0000", cost: fileCost("update", u, cut) })),
  ].sort((a, b) => (SEARCH_PAGES.has(`/${a.job ? "jobs" : "updates"}/${a.id}/`) - SEARCH_PAGES.has(`/${b.job ? "jobs" : "updates"}/${b.id}/`)) || a.at.localeCompare(b.at));
  for (const c of cand) {
    if (total <= maxFiles) break;
    (c.job ? out.jobs : out.updates).add(c.id); total -= c.cost; out.newest = c.at;
  }
  out.estimate = total;
  return out;
}
let ARCHIVED_PAGES = { jobs: new Set(), updates: new Set() };   // what this build left out to fit the budget
/** The page shown for an address that is no longer built: a closed recruitment whose page was archived, a retired page
    beyond the redirect limit, or a mistyped link. Cloudflare Pages serves the nearest 404.html, with status 404 — which
    is also what Google asks for when a job posting has expired. The Hindi ones forward to the English address. */
function buildArchived(kind) {
  const job = kind === "jobs";
  return head({ title: `${job ? "This recruitment page is no longer available" : "This update is no longer available"} | ${SITE.name}`,
    desc: job ? "The recruitment has closed and its page was archived, or the link is wrong." : "The update was archived, or the link is wrong.",
    canonical: `${SITE.url}/${kind}/`, ld: [], noAds: true, noindex: true }) + `
<main class="wrap" id="main">
  <section class="hero">
    <p class="eyebrow">${job ? "Recruitment closed" : "Update archived"}</p>
    <h1>${job ? "This recruitment page is no longer available" : "This update is no longer available"}</h1>
    <p>${job ? "The recruitment has closed and its page was archived, or the link is wrong. Open government jobs are listed here, newest first."
      : "This result, admit card or exam notice is an old one and its page was archived, or the link is wrong. The latest ones are listed here."}</p>
    <div class="apply-bar"><a class="btn btn-primary" href="${job ? "/jobs/" : "/updates/"}">${job ? "See all open jobs" : "See the latest updates"}</a> <a class="btn btn-ghost" href="/latest/">New this week</a></div>
  </section>
</main>` + foot();
}
function buildArchivedHi(kind) {
  const job = kind === "jobs";
  return head({ lang: "hi", title: `${job ? "यह भर्ती पेज अब उपलब्ध नहीं है" : "यह अपडेट अब उपलब्ध नहीं है"} | ${SITE.name}`,
    desc: "यह हिंदी पेज हटा दिया गया है; जानकारी अंग्रेज़ी पेज पर देखें।", canonical: `${SITE.url}/hi/`, ld: [], noAds: true, noindex: true }) + `
<main class="wrap" id="main">
  <section class="hero">
    <p class="eyebrow">${job ? "सरकारी नौकरी" : "अपडेट"}</p>
    <h1>${job ? "यह हिंदी पेज अब उपलब्ध नहीं है" : "यह अपडेट अब हिंदी में उपलब्ध नहीं है"}</h1>
    <p>${job ? "आवेदन की अंतिम तिथि निकल जाने के बाद भर्ती का हिंदी पेज हटा दिया जाता है। पूरी जानकारी अंग्रेज़ी पेज पर है।" : "पुराने अपडेट का हिंदी पेज हटा दिया गया है। जानकारी अंग्रेज़ी पेज पर है।"}</p>
    <div class="apply-bar"><a class="btn btn-primary" id="en-link" href="/${kind}/">अंग्रेज़ी पेज खोलें</a> <a class="btn btn-ghost" href="/hi/">नई सरकारी नौकरियाँ</a></div>
  </section>
</main>
<script>(function(){var m=location.pathname.match(/^\\/hi\\/(jobs|updates)\\/([a-z0-9-]+)\\/?$/);if(!m)return;var u="/"+m[1]+"/"+m[2]+"/";var a=document.getElementById("en-link");if(a)a.href=u;location.replace(u);})();</script>` + foot();
}
/* Categories the app lets people browse and filter by (sent in the feed, so they can change without an app update).
   A job can be in more than one (BPSC teacher recruitment = PSC + Teaching). */
const APP_CATS = [
  ["railway", "Railway", "रेलवे", /\b(rrb|rrc|railways?|ircon|rites|irctc|dfccil|metro rail|rvnl|konkan railway)\b/i],
  ["bank", "Bank & insurance", "बैंक व बीमा", /\b(banks?|banking|ibps|sbi|rbi|nabard|sidbi|exim|dccb|lic|insurance|niacl|uiic|sebi|irdai)\b/i],
  ["ssc", "SSC & selection boards", "SSC व चयन बोर्ड", /\b(ssc|staff selection commission|sssc|sssb|osssc|dsssb|hssc|jssc|wbssc|rsmssb|rssb|upsssc|uksssc|psssb|gsssb|hpssc|hprca|jkssb|tnusrb|kea|selection board|subordinate services?)\b/i],
  ["post", "Post office", "डाक विभाग", /\b(india post|postal|post office|gds|dak sevak)\b/i],
  ["psc", "UPSC & State PSC", "UPSC व राज्य PSC", /psc\b|public service commission/i],
  ["police", "Police", "पुलिस", /\b(police|constables?|sub[- ]inspectors?|home guards?|jail warders?|prisons?)\b/i],
  ["defence", "Defence & forces", "रक्षा व सशस्त्र बल", /\b(army|navy|naval|air force|iaf|agniveer|agnipath|bsf|crpf|cisf|itbp|ssb|assam rifles|coast guard|nda|cds|afcat|echs|military|defence|territorial army)\b/i],
  ["teaching", "Teaching", "शिक्षक", /\b(teachers?|tgt|pgt|prt|lecturers?|professors?|faculty|principal|kvs|nvs|tet|ctet|tre|schools?)\b/i],
  ["medical", "Medical & nursing", "मेडिकल व नर्सिंग", /\b(nurs(e|es|ing)|aiims|esic|jipmer|medical|doctors?|anm|gnm|pharmacists?|hospitals?|health|nhm|cho|residents?|lab technicians?|paramedical)\b/i],
  ["psu", "PSU", "PSU", /\b(ntpc|bhel|ongc|iocl|indian oil|oil india|gail|sail|coal india|bel|hal|power ?grid|nhpc|nlc|npcil|hpcl|bpcl|ecil|becil|cwc|rinl|nmdc|mecon|engineers india|psu)\b/i],
  ["research", "University & research", "विश्वविद्यालय व रिसर्च", /\b(universit(y|ies)|iit|nit|iiit|iim|iiser|iisc|aiish|isro|drdo|barc|csir|icar|icmr|institute|research|fellow(ship)?|jrf|srf|project (assistant|associate|scientist|fellow))\b/i],
  ["court", "Courts", "कोर्ट", /\b(high court|district court|supreme court|courts?|judicial|judiciary)\b/i],
  ["local", "District & local bodies", "जिला व स्थानीय निकाय", /\b(district|zilla|zila|collector(ate)?|municipal|nagar (nigam|palika)|panchayat|cantonment)\b/i],
];
const appCats = (text) => APP_CATS.filter(([, , , re]) => re.test(text)).map(([slug]) => slug);
/* Short title for app lists: the headline up to "…Recruitment 2026" / "…Admit Card 2026", without the SEO tail
   ("Notification Out – Apply Online for 78 Posts"). The full title stays on the job page. */
function shortTitle(t) {
  t = String(t || "").trim();
  const m = t.match(/(recruitment|vacancy|notification(?=\s+20\d\d)|admit card|hall ticket|result|answer key|exam date|exam city|cut ?off|merit list|syllabus|typing test|skill test|interview schedule|भर्ती|रिजल्ट|परिणाम|प्रवेश पत्र|एडमिट कार्ड|उत्तर कुंजी|आंसर की|टेस्ट|लिस्ट|तारीख|तिथि|कट ऑफ)(\s+20\d\d)?/i);
  if (!m) return t;
  const end = m.index + m[0].length;
  const rest = t.slice(end);
  const sep = rest.search(/\s[–—-]\s|:\s|\s\|\s|,\s(?=apply|download|check)/i);
  let head = sep >= 0 ? t.slice(0, end + sep) : t;
  head = head.replace(/\s+(notification|notice|advertisement)?\s*(out|released|declared|issued)(\s+today|\s+now)?$/i, "").replace(/\s+notification$/i, "")
    .replace(/\s+(आज\s+)?(जारी|घोषित|सूचना|अधिसूचना)(\s+हुआ|\s+हुई|\s+किया गया)?$/, "").trim();
  return head.length >= 12 ? head : t;
}
function appQuizzes() {
  return readQuiz().filter((z) => z && z.id && z.date && Array.isArray(z.questions) && z.questions.length &&
    z.questions.every((q) => q && q.q && Array.isArray(q.options) && q.options.length >= 2 && Number(q.answer) >= 0 && Number(q.answer) < q.options.length))
    .sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 14);
}
function buildAppIndex(jobs, updates) {
  const J = appJobsInFeed(jobs).map((j) => ({
    id: j.id, t: j.title, th: (j.hi && j.hi.title) || "", o: orgKey(j) || "", p: j.post_name || "",
    v: Math.round(Number(j.total_vacancies)) || 0, q: qualsOf(j).map((x) => x.slug), s: appStates(j),
    a0: Number(j.age_min) || 0, a1: Number(j.age_max) || 0, st: appDay(j.application_start), en: appEnd(j),
    pub: appDay(j.published), x: appDay(j.exam_date), ok: j.via === "official" ? 1 : 0,
    tc: shortTitle(j.title), thc: shortTitle((j.hi && j.hi.title) || ""), w: /walk[- ]?in/i.test(`${j.title} ${j.post_name || ""}`) ? 1 : 0,
    ph: appStr(j.hi && j.hi.post_name),
    c: appCats(`${orgKey(j)} ${j.organization || ""} ${j.title} ${j.post_name || ""}`),
    m: appCta(j).cta || "",                                  // what the main button opens (apply / form / notice / website …)
    ...(j.notice_status ? { ns: j.notice_status } : {}),     // "cancelled" | "postponed"
  }));
  const U = appUpdatesInFeed(updates).map((u) => ({
    id: u.id, t: u.title, th: (u.hi && u.hi.title) || "", o: u.org_short || "", ty: u.type, d: appDay(u.date), ev: appDay(u.event_date),
    big: /\b(ssc|rrb|railway|ibps|sbi|upsc|ctet|police|constable|army|navy|agniveer|nvs|kvs|bpsc|uppsc|upsssc|rpsc|rssb|mppsc|tnpsc|kpsc|kea|hssc|dsssb|ntpc|lic)\b/i.test(u.title) ? 1 : 0,
    tc: shortTitle(u.title), thc: shortTitle((u.hi && u.hi.title) || ""),
    c: appCats(`${u.org_short || ""} ${u.organization || ""} ${u.title} ${u.exam_name || ""}`),
  }));
  return JSON.stringify({
    api: APP_API, built: BUILD_ID, at: BUILT.toISOString(), site: SITE.url,
    contact: SITE.email || "", minVersion: Math.max(0, Math.round(Number(SITE.appMinVersion) || 0)),
    states: STATES.map((x) => ({ slug: x.slug, name: x.name })),
    quals: QUALS.map((x) => ({ slug: x.slug, name: x.name })),
    types: Object.entries(UPDATE_TYPES).map(([k, v]) => ({ slug: k, name: v.plural })),
    cats: APP_CATS.map(([slug, name, hi]) => ({ slug, name, hi })),
    quizzes: appQuizzes().map((z) => ({ id: z.id, date: appDay(z.date), title: z.title, n: z.questions.length })),
    jobs: J, updates: U,
    ads: (() => { // whole numbers only: the app reads every/gap as integers
      const a = Object.assign({ on: true, banner: true, bannerSize: "standard", inline: true, interstitial: true, every: 4, gap: 240, rewarded: true, rewardHours: 6,
        native: true, nativeEvery: 8, bannerOnPages: true, pro: false, proProduct: "pro_lifetime", appOpen: true, appOpenGap: 14400, appOpenAway: 900 }, SITE.appAds || {});
      for (const [k, d] of [["every", 4], ["gap", 240], ["rewardHours", 6], ["nativeEvery", 8], ["appOpenGap", 14400], ["appOpenAway", 900]]) a[k] = Math.max(1, Math.round(Number(a[k]) || d));
      return a;
    })(),
  });
}
/* A cancelled / postponed recruitment in the app: the button opens the official notice that says so (apps that predate
   "ns" show it as "Read official notification"), and the list's end date is the notice date, so those apps show it as
   closed and send no "last date" reminders. The detail keeps the notice's own application_end. */
function appCta(j) {
  if (!j.notice_status) return ctaOf(j);
  if (j.status_link) return { cta: "notice", url: j.status_link };
  if (j.official_notification) return { cta: "notice", url: j.official_notification };
  return { cta: "page", url: `${SITE.url}/jobs/${j.id}/` };   // our page, which shows the cancellation banner — never the old Apply link
}
function appEnd(j) {
  const end = appDay(j.application_end), st = appDay(j.status_date);
  return j.notice_status && st && (!end || st < end) ? st : end;
}
function appJobDetail(j) {
  const h = j.hi || {};
  return JSON.stringify({
    id: j.id, url: `${SITE.url}/jobs/${j.id}/`, title: j.title, organization: j.organization || "", org_short: orgKey(j) || "",
    post_name: j.post_name || "", total_vacancies: Math.round(Number(j.total_vacancies)) || 0, qualification: j.qualification ? String(j.qualification) : "",
    quals: levelsOf(j), states: statesOf(j).map((x) => x.name), age_min: Number(j.age_min) || 0, age_max: Number(j.age_max) || 0,
    salary: j.salary ? String(j.salary) : "", fee: j.fee ? (typeof j.fee === "string" ? j.fee : JSON.stringify(j.fee)) : "",
    application_start: appDay(j.application_start), application_end: appDay(j.application_end), exam_date: appDay(j.exam_date),
    location: j.location ? String(j.location) : "", published: appDay(j.published), verified: j.via === "official",
    summary: j.summary || "", overview: appArr(j.overview), eligibility_notes: j.eligibility_notes ? String(j.eligibility_notes) : "",
    selection_process: appArr(j.selection_process), how_to_apply: appArr(j.how_to_apply), faq: appFaq(faqsBase(j)),
    preparation_tips: appArr(prepTipList(j)),
    official_notification: j.official_notification || "", apply_link: j.apply_link || "", official_website: j.official_website || "",
    cta: appCta(j).cta || "", cta_url: appCta(j).url || "", apply_mode: LIB.applyMode(j),
    src_host: srcHostOf(j), upd: updatedOf(j) || appDay(j.published),
    notice_status: j.notice_status || "", status_note: j.status_note || "", status_link: j.status_link || "",
    hi: h.title ? { title: h.title, summary: h.summary || j.summary_hindi || "", overview: appArr(h.overview), eligibility_notes: h.eligibility_notes ? String(h.eligibility_notes) : "",
      selection_process: appArr(h.selection_process), how_to_apply: appArr(h.how_to_apply), faq: appFaq(h.faq),
      // the notice's facts in Hindi too (the app used to show these in English on a Hindi page)
      organization: appStr(h.organization), post_name: appStr(h.post_name), qualification: appStr(h.qualification), location: appStr(h.location),
      salary: appStr(h.salary), fee: h.fee ? (typeof h.fee === "string" ? h.fee : JSON.stringify(h.fee)) : "",
      preparation_tips: appArr(h.preparation_tips) } : null,
  });
}
function appUpdateDetail(u) {
  const h = u.hi || {};
  return JSON.stringify({
    id: u.id, url: `${SITE.url}/updates/${u.id}/`, type: u.type, type_name: (UPDATE_TYPES[u.type] || {}).label || "Update", title: u.title,
    organization: u.organization || "", org_short: u.org_short || "", exam_name: u.exam_name || "", date: appDay(u.date), event_date: appDay(u.event_date),
    summary: u.summary || "", steps: appArr(u.steps), details: appArr(u.details), faq: appFaq(u.faq),
    official_link: u.official_link || "", official_website: u.official_website || "", link: u.link && !LIB.isAggregator(hostOf(u.link)) ? u.link : "",
    src_host: srcHostOf(u), upd: updatedOf(u) || appDay(u.date),
    hi: h.title ? { title: h.title, summary: h.summary || u.summary_hi || "", steps: appArr(h.steps), details: appArr(h.details), faq: appFaq(h.faq) } : null,
  });
}
// Android App Links: news-views.in/jobs/... and /updates/... open in the app. Add the Play "app signing key" SHA-256
// (Play Console → Test and release → App integrity) to config.json "androidCertSha256" after the first upload.
const ANDROID_CERTS = [
  "6B:C4:D6:A1:F4:10:6B:4B:56:4A:69:C1:BD:18:47:48:DE:DF:30:D0:A5:4A:F2:3F:64:EC:F2:54:9C:10:5D:DE",   // the owner's upload key (SARKARI_KEYSTORE_BASE64; signs the release APK/AAB since build 36)
  "86:97:1F:B4:DB:E0:05:19:9D:F2:6D:1A:6C:0E:59:1C:15:9B:7F:50:DC:AC:02:2F:9F:3B:0F:E5:CA:9E:0C:AE",   // an earlier key
  // (android/test-signing.jks, which signs debug builds, is public: an APK signed with it must not get verified links)
  ...[].concat(SITE.androidCertSha256 || []),
];
function writeAppFeed(jobs, updates) {
  write(".well-known/assetlinks.json", JSON.stringify([{ relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: "in.newsviews.app", sha256_cert_fingerprints: [...new Set(ANDROID_CERTS)] } }], null, 2) + "\n");
  write("app/v1/index.json", buildAppIndex(jobs, updates));
  const J = appJobsInFeed(jobs), U = appUpdatesInFeed(updates);
  // one bundle per hash shard instead of one file per record (functions/_lib/appshard.js serves /app/v1/j/<id>.json from
  // them): the per-record files had used 5,474 of Cloudflare's 20,000 files and forced old job pages out of the build
  const bundles = { j: {}, u: {} };
  for (const j of J) ((bundles.j[appShard(j.id)] ||= {})[j.id] = JSON.parse(appJobDetail(j)));
  for (const u of U) ((bundles.u[appShard(u.id)] ||= {})[u.id] = JSON.parse(appUpdateDetail(u)));
  for (const k of ["j", "u"]) for (let n = 0; n < APP_SHARDS; n++) write(`app/v1/${k}d/${n}.json`, JSON.stringify(bundles[k][n] || {}));
  // the daily current-affairs quiz (the same one as /quiz/ on the site): the last 14 days, newest first
  const Q = appQuizzes();
  for (const z of Q) write(`app/v1/q/${z.id}.json`, JSON.stringify({ id: z.id, date: z.date, title: z.title,
    questions: z.questions.map((q) => ({ q: String(q.q), options: q.options.map(String), answer: Number(q.answer) || 0, why: q.why ? String(q.why) : "" })) }));
  console.log(`App feed: ${J.length} jobs, ${U.length} updates, ${Q.length} quizzes -> app/v1/`);
}
function buildSearchIndex(jobs, updates) {
  const J = [...jobs].filter((j) => !isStale(j)).sort(liveFirst).map((j) => {
    const st = statusOf(j);
    return { i: j.id, t: j.title, o: orgKey(j) || j.organization || "", p: j.post_name || "", q: levelsOf(j).slice(0, 2),
      v: Number(j.total_vacancies) || 0, a: j.age_max ? `${j.age_min ? j.age_min + "–" : "up to "}${j.age_max}` : "",
      d: j.application_end ? fmtDate(j.application_end) : "", s: st.cls, l: st.label, n: st.live && isNew(j.published) ? 1 : 0 };
  });
  const cutoff = new Date(BUILT.getTime() - 60 * 86400000).toISOString().slice(0, 10);
  const U = updates.filter((u) => String(u.date || "") >= cutoff).map((u) => ({ i: u.id, t: u.title, o: u.org_short || "",
    y: (UPDATE_TYPES[u.type] || {}).label || "Update", c: u.type, d: u.date ? fmtDate(String(u.date).slice(0, 10)) : "" }));
  return JSON.stringify({ built: BUILD_ID, jobs: J, updates: U });
}
/* /eligibility.json — every open job with what the Job Eligibility Finder filters on (loaded only by that tool). */
function buildEligibilityIndex(jobs) {
  const J = jobs.filter((j) => !isStale(j) && !isGulf(j) && statusOf(j).live).sort(liveFirst).map((j) => ({
    i: j.id, t: j.title, o: orgKey(j) || j.organization || "", q: levelsOf(j), v: Number(j.total_vacancies) || 0,
    mi: Number(j.age_min) || 0, ma: Number(j.age_max) || 0, e: j.application_end || "", d: j.application_end ? fmtDate(j.application_end) : "",
    z: statesOf(j).map((s) => s.slug) }));
  return JSON.stringify({ built: BUILD_ID, states: STATES.map((s) => [s.slug, s.name]), jobs: J });
}
/* Queue for the owner's daily manual "Request indexing" in Search Console (10 a day): the newest pages most
   worth Google's attention first — the biggest open recruitments interleaved with results/admit cards of
   major exams, then the hubs. The daily task skips anything already on Google or requested in 14 days. */
/* Cloudflare Pages reads _redirects top to bottom and, from the first rule with a wildcard ("*" or ":name") on, counts
   EVERY following rule as "dynamic" — and stops reading after 100 of those. Two legacy wildcard rules in the middle
   of the file ("/author/* ...") made it ignore the 380 rules below them: retired and merged pages answered 404 on the
   live site while the file looked complete. So: plain rules first (at most 1,900 of the 2,000 allowed; past that the
   fallbacks to a section page go first, the specific merged-page rules stay), wildcard rules last (at most 100). */
const isDynamicRedirect = (line) => /\*|:[A-Za-z]/.test(String(line).trim().split(/\s+/)[0]);
function orderRedirects(lines) {
  const generic = (l) => /\s\/(jobs|updates|hi\/jobs|hi\/updates|organization|hi)?\/?\s301$/.test(l);
  const plain = lines.filter((l) => !isDynamicRedirect(l));
  const kept = plain.length > 1900 ? [...plain.filter((l) => !generic(l)), ...plain.filter(generic)].slice(0, 1900) : plain;
  return [...kept, ...lines.filter(isDynamicRedirect).slice(0, 100)];
}

function buildIndexQueue({ jobs, updates }) {
  const day = (x) => (String(x || "").match(/^\d{4}-\d{2}-\d{2}/) || [])[0];
  const ago = (x) => { const d = day(x) ? daysLeft(day(x)) : null; return d === null ? 99 : -d; };
  const BIG = /\b(ssc|rrb|railway|ibps|sbi|upsc|nvs|jnvst?|ctet|tet|police|constable|army|navy|air ?force|agniveer|bpsc|uppsc|upsssc|mppsc|mpesb|rpsc|rssb|rsmssb|hpsc|hssc|kpsc|kea|tnpsc|tspsc|tgpsc|appsc|opsc|osssc|wbpsc|wbssc|gpsc|gsssb|mpsc|jkssb|bssc|dsssb|kvs|aiims|drdo|isro|bel|bhel|ntpc|ongc|iocl|lic|gds|post office|high court)\b/i;
  const J = jobs.filter((j) => ago(j.published) <= 3 && statusOf(j).live && !LIB.factless(j))
    .sort((a, b) => (Number(b.total_vacancies) || 0) - (Number(a.total_vacancies) || 0) || String(b.published).localeCompare(String(a.published)))
    .slice(0, 24).map((j) => `${SITE.url}/jobs/${j.id}/`);
  const U = updates.filter((u) => ago(u.date) <= 2)
    .sort((a, b) => (BIG.test(b.title) - BIG.test(a.title)) || String(b.date).localeCompare(String(a.date)))
    .slice(0, 12).map((u) => `${SITE.url}/updates/${u.id}/`);
  // Vacancies in one named town that stay open for another week: few other sites carry them, and these are the pages that
  // brought most clicks from Google's job box so far. One per organisation, so one body does not fill the list.
  const big = new Set(J), seen = new Set(), L = jobs.filter((j) => { const u = `${SITE.url}/jobs/${j.id}/`, end = LIB.closesOn(j); if (big.has(u) || ago(j.published) > 4 || !statusOf(j).live || LIB.factless(j) || isGulf(j) || !end || daysLeft(end) < 7 || (Number(j.total_vacancies) || 0) < 3) return false; const P = [].concat(jobLd(j).jobLocation || []); return P.length === 1 && P[0].address && P[0].address.addressLocality; })
    .sort((a, b) => (Number(b.total_vacancies) || 0) - (Number(a.total_vacancies) || 0)).filter((j) => !seen.has(j.organization) && seen.add(j.organization)).slice(0, 24).map((j) => `${SITE.url}/jobs/${j.id}/`);
  // Evergreen pages in the order of their season, each from the day it is worth asking for until the season ends. The
  // task that sends the requests takes about ten a day from the top and skips what it requested in the last 14 days.
  // What works (26 Dec 2026): all 18 job pages requested by hand were indexed, 6 of 12 update pages, and next to none of
  // the pages nobody asked for. So: two evergreen pages, then one job, and an update now and then.
  const next = new Date(Date.parse(IST_DATE + "T00:00:00Z") + 9 * 864e5), my = `holidays/${next.getUTCFullYear()}/${["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"][next.getUTCMonth()]}/`;
  const SEASONS = [
    ["2027-01-08", "2027-03-01", "ramzan-time-table/ hi/ramzan-time-table/ ramzan-time-table/hyderabad/ ramzan-time-table/lucknow/ ramzan-time-table/delhi/ hi/ramzan-time-table/patna/ ramzan-time-table/mumbai/ ramzan-time-table/kolkata/ ramzan-time-table/bengaluru/ ramzan-time-table/srinagar/ hi/ramzan-time-table/lucknow/ hi/ramzan-time-table/delhi/"],
    ["2027-01-22", "2027-03-20", "holidays/2027/basant-panchami/ hi/holidays/2027/basant-panchami/ holidays/2027/maha-shivratri/ hi/holidays/2027/maha-shivratri/ holidays/2027/eid-ul-fitr/ holidays/2027/holi/ hi/holidays/2027/holi/ hi/holidays/2027/eid-ul-fitr/"],
    ["2026-12-26", "2027-01-14", "holidays/2027/stock-market/ share-market-open-today/ holidays/2027/bank/ holiday-today/ hi/share-market-open-today/ nifty-sensex-expiry-dates/ date-sheet/cbse-class-10/ date-sheet/cbse-class-12/ exam-calendar/ holidays/2027/ hi/date-sheet/bihar-board-class-12/ hi/date-sheet/up-board-class-10/ hi/holiday-today/ bank-holiday-today/ hi/date-sheet/up-board-class-12/ date-sheet/ holidays/2027/makar-sankranti/ hi/holidays/2027/bihar/ hi/date-sheet/bihar-board-class-10/ exam-calendar/ssc/ hi/exam-calendar/ holidays/2027/uttar-pradesh/ exam-calendar/hssc/ hi/holidays/2027/makar-sankranti/ da/ hi/bank-holiday-today/ exam-calendar/railway/ exam-calendar/upsc/ hi/holidays/2027/bank/ da/cpi-iw-index/ exam-calendar/bank/ holidays/2027/festivals/ hi/da/ hi/exam-calendar/hssc/ holidays/2027/long-weekends/ hi/exam-calendar/bpsc/ hi/exam-calendar/upsssc/ hi/exam-calendar/mppsc/ hi/holidays/2027/jharkhand/ holidays/2027/uttarakhand/ holidays/2027/delhi/ hi/holidays/2027/chhattisgarh/ hi/exam-calendar/rajasthan/ exam-calendar/tnpsc/ exam-calendar/jkssb/ holidays/2027/jammu-kashmir/ holidays/2027/assam/ holidays/2027/guru-gobind-singh-jayanti/"],
    ["2026-12-26", "2027-03-31", "date-sheet/cbse-class-12/ date-sheet/cbse-class-10/ hi/date-sheet/bihar-board-class-12/ hi/date-sheet/up-board-class-10/ hi/date-sheet/up-board-class-12/ hi/date-sheet/bihar-board-class-10/ date-sheet/ date-sheet/maharashtra-hsc/ hi/date-sheet/cbse-class-10/ date-sheet/icse-class-10/ hi/date-sheet/mp-board-class-10/ hi/date-sheet/cg-board-class-12/ date-sheet/maharashtra-ssc/ date-sheet/west-bengal-madhyamik/ hi/date-sheet/mp-board-class-12/ date-sheet/isc-class-12/ date-sheet/karnataka-sslc/ date-sheet/gujarat-ssc/ date-sheet/ts-inter-1st-year/ date-sheet/ap-inter-1st-year/ date-sheet/tamil-nadu-plus-two/ date-sheet/west-bengal-hs/ hi/date-sheet/cbse-class-12/ hi/date-sheet/cg-board-class-10/ date-sheet/karnataka-2nd-puc/ hi/date-sheet/ date-sheet/gujarat-hsc-science/ date-sheet/ts-inter-2nd-year/ date-sheet/ap-inter-2nd-year/ date-sheet/tamil-nadu-sslc/ date-sheet/gujarat-hsc-general/"],
    ["2026-12-26", "2027-02-15", "tools/exam-photo-signature-size/ salary/gramin-dak-sevak/ tools/pension-calculator/ salary/ssc-gd/ tools/hindi-numbers-1-to-100/ tools/neet-photo-signature-size/ salary/ tools/ups-vs-nps-calculator/ hi/salary/gramin-dak-sevak/ salary/ssc-cgl/ tools/date-of-birth-in-words/ hi/tools/hindi-numbers-1-to-100/ salary/hra-city-list/ tools/8th-pay-commission-pension-calculator/ hi/salary/ssc-gd/ salary/bank-po/ tools/cuet-photo-signature-size/ tools/ssc-photo-signature-size/ tools/gratuity-calculator/ salary/rrb-ntpc/ tools/amount-in-words/ da/bank/ da/rates/ hi/salary/railway-group-d/ tools/commutation-of-pension-calculator/ hi/tools/pension-calculator/ hi/tools/kruti-dev-to-unicode/ tools/leave-encashment-calculator/ hi/tools/date-of-birth-in-words/ hi/tools/exam-photo-signature-size/ hi/exam-calendar/ssc/ hi/exam-calendar/railway/ hi/exam-calendar/mpesb/ hi/exam-calendar/cg-vyapam/ hi/exam-calendar/ukpsc/ exam-calendar/kerala-psc/ exam-calendar/opsc/ exam-calendar/gpsc/ exam-calendar/nta/ hi/exam-calendar/upsc/ salary/ssc-chsl/ salary/bank-clerk/ salary/kvs-teacher/ salary/ias/ salary/agniveer/ tools/cuet-pg-photo-signature-size/ tools/jee-main-photo-signature-size/ tools/upsc-photo-signature-size/ da/ida/ hi/salary/hra-city-list/ hi/tools/amount-in-words/ hi/tools/"],
    ["2027-08-01", "2027-11-05", "holidays/2027/raksha-bandhan/ holidays/2027/karwa-chauth/ holidays/2027/diwali/ hi/holidays/2027/diwali/ holidays/2027/chhath-puja/ hi/holidays/2027/chhath-puja/"]];
  const E = [...new Set([...(fs.existsSync(path.join(DIST, my, "index.html")) ? [my, `hi/${my}`] : []), ...SEASONS.filter(([a, b]) => IST_DATE >= a && IST_DATE <= b).flatMap(([, , p]) => p.split(" "))])].filter((p) => fs.existsSync(path.join(DIST, p, "index.html"))).map((p) => `${SITE.url}/${p}`);
  // the finder "jobs near me" and the city pages, one after every four of those: a new kind of page for searches that name a place
  NEAR.pages.filter((p) => !p.noindex).forEach((p, n) => E.splice(Math.min(2 + 5 * n, E.length), 0, p.url));
  const out = [], jobsFirst = []; while (J.length || L.length) jobsFirst.push(...L.splice(0, 1), ...J.splice(0, 1));
  for (let n = 1; E.length || jobsFirst.length || U.length; n++) { out.push(...E.splice(0, 2), ...jobsFirst.splice(0, E.length ? 1 : 2)); if (n % 3 === 0 || !jobsFirst.length) out.push(...U.splice(0, 1)); }
  out.push(...["latest/", "closing-soon/", ...TOPIC_HUBS.map((t) => `${t.slug}/`), "updates/result/", "updates/admit-card/", "updates/answer-key/", "jobs/", "news/"].map((p) => `${SITE.url}/${p}`));
  return `# news-views.in — pages to request indexing for, most important first (built ${IST_DATE} ${IST_TIME} IST)\n` + [...new Set(out)].join("\n") + "\n";
}
// RSS feed of the newest jobs AND results/admit cards. Google accepts RSS as a sitemap and re-reads feeds often;
// the WebSub hub link lets notify-search.js announce each update the moment a deploy is live.
/* The open vacancies for job search engines, which take them over by themselves once they know the address:
   /feeds/jobs.xml in the general format most of them read, /feeds/jooble.xml in Jooble's own. Same facts as the JobPosting
   on the page. Only jobs one can still apply for, in India, whose notice has been read. */
function jobFeeds(jobs, max = Number(SITE.jobFeedMax || 3000)) {
  const cd = (v) => `<![CDATA[${String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, " ").replace(/]]>/g, "]] >")}]]>`, tag = (k, v) => (v ? `<${k}>${cd(v)}</${k}>` : "");
  const TYPE = { FULL_TIME: "Full-time", PART_TIME: "Part-time", CONTRACTOR: "Contract", TEMPORARY: "Temporary", INTERN: "Apprenticeship" };
  const list = jobs.filter((j) => statusOf(j).live && !LIB.factless(j) && !isGulf(j) && j.organization && /^\d{4}-\d\d-\d\d/.test(String(j.published || "")) && ctaOf(j))
    .sort((a, b) => String(b.published).localeCompare(String(a.published)) || String(a.id).localeCompare(String(b.id))).slice(0, max);
  const general = [], jooble = [], dmy = (iso) => iso.slice(0, 10).split("-").reverse().join(".");
  for (const j of list) {
    const ld = jobLd(j), P = [].concat(ld.jobLocation).map((x) => x.address), a = P[0], url = `${SITE.url}/jobs/${j.id}/`;
    if (a.addressCountry !== "IN") continue;
    const one = P.length === 1, city = one ? a.addressLocality : "", state = P.every((x) => x.addressRegion === a.addressRegion) ? a.addressRegion : "";
    const where = [city || (one ? "" : P.map((x) => x.addressLocality).filter(Boolean).slice(0, 5).join(", ")), state].filter(Boolean).join(", ") || "India", end = ld.validThrough.slice(0, 10);
    general.push(`<job>${tag("title", ld.title)}<date>${new Date(Math.min(Date.parse(j.published.slice(0, 10) + "T09:00:00+05:30"), BUILT.getTime())).toUTCString()}</date><referencenumber>${esc(j.id)}</referencenumber><url>${url}</url>${tag("company", j.organization)}${tag("city", city)}${tag("state", state)}<country>IN</country>${tag("location", where)}${tag("description", ld.description)}${tag("salary", j.salary)}<jobtype>${TYPE[ld.employmentType]}</jobtype><category>Government</category>${tag("education", j.qualification)}<expirationdate>${end}</expirationdate></job>`);
    jooble.push(`<job id="${esc(j.id)}"><link>${url}</link>${tag("name", ld.title)}${tag("region", where)}${tag("salary", j.salary)}${tag("description", ld.description)}${tag("company", j.organization)}<pubdate>${dmy(j.published)}</pubdate><updated>${dmy(String(j.updated || j.published))}</updated><expire>${dmy(end)}</expire><jobtype>${TYPE[ld.employmentType]}</jobtype></job>`);
  }
  const top = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  return { count: general.length, general: `${top}<source>\n<publisher>${esc(SITE.brand)}</publisher>\n<publisherurl>${SITE.url}/</publisherurl>\n<lastBuildDate>${BUILT.toUTCString()}</lastBuildDate>\n${general.join("\n")}\n</source>\n`, jooble: `${top}<jobs>\n${jooble.join("\n")}\n</jobs>\n` };
}
function buildFeed(jobs, updates = []) {
  const items = [
    ...jobs.filter((j) => !LIB.factless(j)).map((j) => ({ title: j.title, url: `${SITE.url}/jobs/${j.id}/`, date: j.published, desc: j.summary || j.post_name || j.title })),
    ...updates.map((u) => ({ title: u.title, url: `${SITE.url}/updates/${u.id}/`, date: u.date, desc: u.summary || u.title })),
  ].filter((x) => /^\d{4}-\d{2}-\d{2}/.test(String(x.date || ""))).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 60);
  const when = (d) => new Date(Math.min(Date.parse(String(d).slice(0, 10) + "T09:00:00+05:30"), BUILT.getTime())).toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
  <title>${esc(SITE.brand)} — Government Jobs, Results &amp; Admit Cards</title>
  <link>${SITE.url}/</link>
  <atom:link href="${SITE.url}/feed.xml" rel="self" type="application/rss+xml"/>
  <atom:link href="https://pubsubhubbub.appspot.com/" rel="hub"/>
  <description>${esc(SITE.tagline)}</description>
  <language>en-in</language>
  <lastBuildDate>${BUILT.toUTCString()}</lastBuildDate>${items.map((x) => `
  <item>
    <title>${esc(x.title)}</title>
    <link>${x.url}</link>
    <guid isPermaLink="true">${x.url}</guid>
    <pubDate>${when(x.date)}</pubDate>
    <description>${esc(x.desc)}</description>
  </item>`).join("")}
</channel></rss>`;
}

/* ---- Mini markdown (for guide articles; zero deps) -------------- */
function md(src) {
  const lines = String(src).replace(/\r/g, "").split("\n");
  let html = "", i = 0;
  const inline = (t) => esc(t)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  while (i < lines.length) {
    const l = lines[i];
    if (/^#{1,3}\s/.test(l)) {
      const n = l.match(/^#+/)[0].length;
      const txt = l.replace(/^#+\s/, "");
      const id = slug(txt);
      html += `<h${n} id="${id}">${inline(txt)}</h${n}>`; i++;
    } else if (/^\s*[-*]\s/.test(l)) {
      html += "<ul>"; while (i < lines.length && /^\s*[-*]\s/.test(lines[i])) { html += `<li>${inline(lines[i].replace(/^\s*[-*]\s/, ""))}</li>`; i++; } html += "</ul>";
    } else if (/^\s*\d+\.\s/.test(l)) {
      html += "<ol>"; while (i < lines.length && /^\s*\d+\.\s/.test(lines[i])) { html += `<li>${inline(lines[i].replace(/^\s*\d+\.\s/, ""))}</li>`; i++; } html += "</ol>";
    } else if (/^>\s?/.test(l)) {
      html += `<blockquote>${inline(l.replace(/^>\s?/, ""))}</blockquote>`; i++;
    } else if (l.trim() === "") { i++; }
    else { let p = l; i++; while (i < lines.length && lines[i].trim() !== "" && !/^[#>\-*]|^\d+\./.test(lines[i])) { p += " " + lines[i]; i++; } html += `<p>${inline(p)}</p>`; }
  }
  return html;
}
function frontmatter(raw) {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  for (const line of m[1].split("\n")) {
    const mm = line.match(/^(\w+):\s*(.*)$/);
    if (mm) meta[mm[1]] = mm[2].replace(/^["']|["']$/g, "");
  }
  return { meta, body: m[2] };
}

/* ---- Job article prose + FAQ ------------------------------------ */
/* ---- what a job page says ----
   (25 Dec 2026) Every page carried the same ~300 words of template text, and much of it was untrue for the job on it: a
   walk-in on a fixed ₹20,000 "invited online applications", promised DA and HRA, scheduled an "examination" and told
   accounts assistants to "start physical preparation early" (4,833 pages). Rule since then: a sentence is on the page
   only if THIS notice says it, or it is computed from this notice. No filler; a section without facts is not printed. */
const plural = (n, one, many) => `${inr(n)} ${Number(n) === 1 ? one : many || one + "s"}`;
const cleanEnd = (t) => String(t || "").trim().replace(/[\s.;,]+$/, "");
const WRITTEN = /\b(written|cbt|computer[- ]based|omr|prelim\w*|mains?|tier[- ]?(i+|[1-4])|objective|competitive exam\w*|online (exam\w*|test)|screening test|entrance)\b/i;
/** Does this recruitment have a written / computer exam, by its own selection process? */
const hasWrittenExam = (job) => !isWalkin(job) && WRITTEN.test(selText(job));
/** What exam_date is: the notice's exam, or (no exam in the selection) its interview. */
const examDateLabel = (job) => (/\binterview|counsell?ing|selection (day|drive)/.test(selText(job)) && !WRITTEN.test(selText(job)) && !/\b(exam|test)\b/.test(selText(job)) ? "Interview date" : "Exam date");

function overviewProse(job) {
  // Overview paragraphs written from the notice. (The page's opening summary and the details table say the rest.)
  const ai = Array.isArray(job.overview) ? job.overview : (typeof job.overview === "string" && job.overview.trim() ? [job.overview] : []);
  return ai.map((p) => `<p>${esc(String(p))}</p>`).join("") + (ai.length && job.about_organization ? `<p>${esc(String(job.about_organization))}</p>` : "");
}

/* The date the age is counted on, when the notice states it ("as on 01.01.2027", "as on the last date"). */
const AGE_ON = /\b(?:as on|as of|as at|reckoned (?:on|as on|from)|calculated (?:on|as on)|on or before)\b/i;
function ageCutoff(job) {
  const t = [job.eligibility_notes, job.summary, ...(Array.isArray(job.overview) ? job.overview : [])].map((x) => String(x || ""));
  for (const text of t) for (const sent of text.split(/(?<=[a-z)\]]{2}\.)\s+/)) {
    const m = sent.match(AGE_ON); if (!m || !/\bage|years|born\b/i.test(sent)) continue;
    const tail = sent.slice(m.index), d = LIB.datesIn(tail)[0];
    if (d && d.at <= 40 && Math.abs((Date.parse(d.iso) - Date.parse(String(job.published || IST_DATE).slice(0, 10))) / 86400000) <= 400) return d.iso;
    if (job.application_end && /^[^.]{0,30}\b(last|closing) date\b/i.test(tail)) return job.application_end;
    if (job.application_end && isWalkin(job) && /^[^.]{0,30}\b(interview|walk)/i.test(tail)) return job.application_end;
  }
  return "";
}
const shiftYears = (iso, y, d = 0) => { const t = new Date(iso + "T00:00:00Z"); t.setUTCFullYear(t.getUTCFullYear() - y); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); };
/** Extra eligibility facts beyond the details table: the notice's notes, and the date-of-birth window its age limit means. */
function eligibilityProse(job) {
  const p = [];
  // "No age limit is mentioned; check the official notification" tells nobody anything
  const notes = String(job.eligibility_notes || "").split(/(?<=[a-z0-9)\]]{2}\.)\s+(?=[A-Z])/)
    .filter((x) => x.trim() && !/\b(check|refer to|see|consult|review|visit)\b[^.]{0,40}\b(official|full|detailed)\b[^.]{0,20}\b(notification|notice|website|advertisement)\b/i.test(x) && !/\b(not|no|nor)\b[^.]{0,60}\b(mentioned|specified|stated|provided|indicated|listed)\b/i.test(x)).join(" ").trim();
  if (notes) p.push(`<p>${esc(notes)}</p>`);
  if (job.age_max) {
    const on = ageCutoff(job);
    if (on) {
      const from = shiftYears(on, Number(job.age_max), 1), to = job.age_min ? shiftYears(on, Number(job.age_min)) : "";
      p.push(`<p><strong>Date of birth:</strong> an age limit of ${job.age_min ? `${job.age_min}–${job.age_max}` : `${job.age_max}`} years counted on ${fmtDate(on)} means born ${to ? `between ${fmtDate(from)} and ${fmtDate(to)}` : `on or after ${fmtDate(from)}`}, before any relaxation the notice allows for your category.</p>`);
    } else p.push(`<p>Check your exact age on the notice's cut-off date, with SC/ST, OBC and PwBD relaxation, in the <a href="/tools/age-calculator/">age calculator</a>.</p>`);
  }
  return p.join("");
}

/* Pay in hand for a central pay level: basic + DA + HRA + transport allowance − NPS, from the official 7th CPC rules
   (tools.js nvSalary, the same function as the salary calculator). Only when the notice names one level of the central
   matrix and its own figures agree with it: states use the same words for other scales. */
const FIXED_PAY = /consolidated|fixed|lump|honorari|stipend|per (day|hour|lecture|visit|class|session|case|month for)|daily|contract|outsourc|remuneration|retainer/i;
const CENTRAL_PAY = /\bN\.?\s?C\.?\s?T\.?\b|\bgovt\.? of delhi\b|\bgovernment of delhi\b/i;      // Delhi's own staff are paid by the central rules
function payLevelOf(job) {
  const t = String(job.salary || ""), org = `${job.organization || ""} ${job.org_short || ""}`;
  // "Level 4 to 13", "Level 10-11": several posts; "Academic Level 14" is another matrix
  if (/\blevels?\s*[-–:]?\s*\d{1,2}[A-Z]?\s*(?:to|and|&|\/|,|-|–)\s*(?:levels?\s*[-–:]?\s*)?\d{1,2}[A-Z]?\b(?![\d,])|academic|\bAL\b/i.test(t)) return null;
  if (!t || FIXED_PAY.test(t) || FIXED_PAY.test(job.title || "") || !(CENTRAL_BODY.test(org) || CENTRAL_PAY.test(org))) return null;
  const { LEVELS } = require("./tools.js");
  const named = [...t.matchAll(/\blevels?\s*[-–:]?\s*0?(\d{1,2}[A-Z]?\d?)\b/gi)].map((m) => m[1].toUpperCase());
  const nums = [...t.replace(/,/g, "").matchAll(/\d{5,6}/g)].map((m) => Number(m[0]));
  if (new Set(named).size > 1 || nums.length > 2 || (!named.length && nums.length !== 2)) return null;      // several posts, or one bare figure (often a fixed pay)
  const row = named.length ? LEVELS.find((x) => x[0] === named[0]) : LEVELS.find((x) => x[1] === nums[0] && x[2] === nums[1]);
  if (!row || (nums.length && nums[0] !== row[1]) || (nums.length === 2 && nums[1] !== row[2])) return null;      // "Level 11 (68,900…)" is the academic matrix
  return { level: row[0], start: row[1], max: row[2] };
}
function salaryProse(job) {
  const lv = payLevelOf(job);
  if (!lv) return "";
  const { nvSalary } = require("./tools.js"), da = Number((SITE.payRates || {}).daPercent) || 0;
  if (!da) return "";
  const x = nvSalary(lv.start, lv.level, "X", true, da, true), z = nvSalary(lv.start, lv.level, "Z", false, da, true);
  const r = (n) => "₹" + inr(Math.round(n / 100) * 100);
  return `<p>Pay Level ${lv.level} starts at a basic of <strong>₹${inr(lv.start)}</strong>. With ${da}% dearness allowance, house rent and transport allowance, and after the 10% NPS deduction, that is about <strong>${r(x.net)} a month in hand</strong> in a big (X) city and ${r(z.net)} in a small (Z) town, before income tax. This is our estimate from the central pay rules, not a figure from the notice.</p>
    <p class="tagrow"><a class="chip" href="/salary/pay-level-${lv.level.toLowerCase()}/">Pay Level ${lv.level}: full salary chart</a><a class="chip" href="/tools/7th-pay-commission-salary-calculator/">Salary calculator</a></p>`;
}

/* FAQ: answers the notice gives to questions the page has not already answered. The last date, number of posts, pay… are in
   the tables above; repeating them as questions was a quarter of every page. An answer whose words are nearly all on the
   page already is a repeat too, and so is one that only says "see the notification". */
const FAQ_REPEAT = /^(what|when|how|is|are|can|where|who)\b.*\b(last date|closing date|deadline|how many|vacanc\w*|number of posts|age limit|application fee|salary|pay scale)\b|^how many\b|^(how|where) (can|do|does|to|should|must) (i|we|you|one|(interested |eligible )?(candidates?|applicants?))? ?(apply|submit)\b/i;
const FAQ_EMPTY = /\b(not|no|nor|does not|doesn't)\b[^.]{0,60}\b(mention|specif|stat|provid|indicat)\w*|\bwill be (mentioned|outlined|specified|provided|given|detailed|announced|communicated|available|notified)\b|\b(check|refer to|see|consult|visit)\b[^.]{0,40}\b(official|detailed|full)\b[^.]{0,20}\b(notification|notice|website|advertisement)\b/i;
const STOP = new Set("the and for are you your with must have has this that from will can any all may not who what when how is was were been being its their they them his her our out into upon per via post posts position candidate candidates applicant applicants should need needs required requirement requirements apply application applications recruitment notice official".split(" "));
const words = (x) => (String(x || "").toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((w) => !STOP.has(w));
function faqsFor(job) {
  const own = (Array.isArray(job.faq_search) ? job.faq_search : []).filter((x) => x && x.q && x.a);
  const read = (Array.isArray(job.faq) ? job.faq : Array.isArray(job.faqs) ? job.faqs : [])
    .map((x) => ({ q: String(x && (x.q || x.question) || "").trim(), a: String(x && (x.a || x.answer) || "").trim() }))
    .filter((x) => x.q && x.a && !FAQ_REPEAT.test(x.q) && !FAQ_EMPTY.test(x.a));
  const page = new Set(words([job.title, job.summary, job.organization, job.post_name, job.qualification, job.salary, job.fee, job.location, job.eligibility_notes, job.total_vacancies,
    fmtDate(job.application_end), fmtDate(job.application_start), ...[job.how_to_apply, job.selection_process, job.overview].flatMap((x) => (Array.isArray(x) ? x : x ? [x] : []))].join(" ")));
  const fresh = (x) => { const w = [...new Set(words(x.a))]; return w.length && w.filter((k) => !page.has(k)).length / w.length > 0.3; };
  const seen = new Set(own.map((x) => x.q.toLowerCase()));
  return [...own, ...read.filter((x) => !seen.has(x.q.toLowerCase()) && fresh(x))].slice(0, 6);
}
/** Question-and-answer facts for the app (its job screen has no tables of its own beyond the key facts). */
function faqsBase(job) {
  const aiFaq = Array.isArray(job.faq) ? job.faq : (Array.isArray(job.faqs) ? job.faqs : null);
  if (aiFaq && aiFaq.length) {
    const cleaned = aiFaq
      .map((x) => ({ q: String(x && (x.q || x.question) || "").trim(), a: String(x && (x.a || x.answer) || "").trim() }))
      .filter((x) => x.q && x.a);
    if (cleaned.length) return cleaned;
  }
  const f = [];
  const mode = LIB.applyMode(job);
  if (job.application_end) f.push(mode === "walkin"
    ? { q: `When is the walk-in for ${job.title}?`, a: `The walk-in date given in the notice is ${fmtDate(job.application_end)}. Check the official notification for the time and venue.` }
    : { q: `What is the last date to apply for ${job.title}?`, a: `The last date to apply is ${fmtDate(job.application_end)}.` });
  if (job.total_vacancies) f.push({ q: `How many vacancies are there in ${job.title}?`, a: `The notice lists ${plural(job.total_vacancies, "post")}.` });
  if (job.qualification) f.push({ q: `What is the educational qualification required?`, a: `The notice asks for: ${cleanEnd(job.qualification)}.` });
  if (job.age_max) f.push({ q: `What is the age limit for this recruitment?`, a: `${job.age_min ? `${job.age_min}–${job.age_max}` : `Up to ${job.age_max}`} years. The notice gives any relaxation by category.` });
  if (job.fee) f.push({ q: `What is the application fee?`, a: `${cleanEnd(job.fee)}.` });
  if (job.salary) f.push({ q: `What is the salary for ${job.post_name || job.title}?`, a: `${cleanEnd(job.salary)}.` });
  const how = { online: "Applications are made online on the official website.", offline: "Applications are sent offline: download the notice and the form, fill it in and send it as the notice says.",
    email: "Applications are sent by e-mail, to the address given in the official notice.", walkin: "This is a walk-in: candidates attend on the date and at the venue given in the official notice, with the documents it lists." }[mode]
    || "Apply in the way the official notification describes.";
  f.push({ q: `How can I apply for ${job.title}?`, a: `${how} The steps are listed in the "How to apply" section above.` });
  return f;
}
function faqSection(faqs) {
  if (!faqs.length) return "";
  const items = faqs.map((x) =>
    `<details class="faq-item"><summary>${esc(x.q)}</summary><div class="faq-a">${esc(x.a)}</div></details>`).join("\n");
  return `<h2 class="section-h">Frequently asked questions</h2><div class="faq">${items}</div>`;
}
function faqLd(faqs) {
  return {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: faqs.map((x) => ({
      "@type": "Question", name: x.q,
      acceptedAnswer: { "@type": "Answer", text: x.a },
    })),
  };
}

/* ---- Static pages (About / Contact / Privacy / Disclaimer / Terms) */
function pageShell(o) {
  // o: {slug, title, desc, h1, body, ld?, fullTitle?}
  const canonical = `${SITE.url}/${o.slug}/`;
  return head({ title: o.fullTitle || `${o.title} | ${SITE.name}`, desc: o.desc, canonical, ld: o.ld || [] }) + `
<main class="wrap article" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; ${esc(o.title)}</p>
  <h1>${esc(o.h1 || o.title)}</h1>
  ${o.body}
</main>` + foot();
}
function policyPages() {
  const updated = fmtDate(IST_DATE);
  const out = {};
  // The page Google and readers use to learn what "News-Views.in" is: say it plainly in the first sentence.
  const channels = [`this website, **news-views.in**`, ...(TG ? [`our Telegram channel [${TG.username ? "@" + TG.username : "News-Views.in"}](${TG.link})`] : [])];
  out["about"] = pageShell({
    slug: "about", title: "About Us", h1: `About ${SITE.brand}`,
    fullTitle: `About ${SITE.brand} — Independent Government Jobs Website`,
    desc: `${SITE.brand} (News-Views) is an independent Indian website for government jobs — Sarkari Naukri notifications, results and admit cards in English and Hindi. Who we are and how we work.`,
    ld: [orgLd(), { "@context": "https://schema.org", "@type": "AboutPage", url: SITE.url + "/about/", name: `About ${SITE.brand}`,
      isPartOf: { "@id": websiteId() }, about: { "@id": orgId() } }],
    body: md(
`**${SITE.brand}** (also written ${SITE.name}) is an independent Indian website for government jobs. We publish Sarkari Naukri notifications, results, admit cards and answer keys in English and Hindi, in a clear, simple format. For every recruitment we summarise the vacancies, eligibility, important dates, application fee and a step-by-step application process, and we link to the official source so you can verify and apply.

## Official channels
${SITE.brand} is published only on ${channels.join(" and ")}. Any other page, profile or group that uses the name "${SITE.name}" or "News - Views" is not run by us unless this website links to it. We never ask candidates for money, passwords or documents, and we never promise anyone a job.

## What we cover
- Central and state government job notifications
- Eligibility, age limit and qualification details
- Application start and last dates, and exam dates where available
- Direct links to official notifications and apply pages

## Our approach
We aim to save you time. Government notifications are often long and hard to read; we condense the essentials and present them consistently. We are not a recruitment agency and we do not charge candidates any fee.

## Our editorial standards
Our preparation guides are written by the ${SITE.brand} editorial team; job and result listings are compiled from official sources by an automated process with strict rules (see [how we verify](/editorial-policy/)). We follow a few firm principles: we base information on official notifications and authoritative sources; we write in plain, practical language that genuinely helps candidates; we keep our preparation guides factual and free of false promises or guaranteed-selection claims; and we review and update our content as exam patterns, eligibility rules and dates change. Where a detail can vary or change, we say so and point you to the official source.

## Why you can trust us
We are independent and candidate-first. We never charge for information, we clearly separate official facts from general guidance, and we always link to the original notification so you can verify everything yourself. Our goal is to be a reliable, honest starting point for your government-job journey — not the final authority, which is always the official recruiting body.

## Accuracy
We work to keep information correct and up to date, but details can change. Always confirm the final details on the official website before applying. If you spot an error, please [contact us](/contact/) and we will fix it quickly.`)
  });
  out["editorial-policy"] = pageShell({
    slug: "editorial-policy", title: "How We Verify Notifications",
    desc: `How ${SITE.brand} finds, checks and updates government job notifications, results and admit cards.`,
    body: md(
`${SITE.brand} publishes government job notifications, results, admit cards and answer keys quickly — but speed is worthless if the facts are wrong. This page explains exactly how a notification reaches the site and how we keep it accurate.

## Where notifications come from
- **Official websites.** We monitor the notice boards of central and state recruitment bodies directly — commissions, selection boards, police recruitment boards, railway and banking recruiters and other departments. New notices are read from the official page or PDF itself.
- **Established job-news feeds.** We also watch well-known notification feeds to catch announcements early. For each item we look for the official notice and the recruiter's own website among the links on the source page and link to those — never to the feed. When no official link can be found, the page links to the organisation's official homepage and says so on the button.

## What we check before publishing
- **Official links only.** The "Apply" and "Official notification" buttons point only to government or recruiting-organisation websites — never to another job portal.
- **Facts come from the notice.** Vacancies, dates, age limits, fees and eligibility are extracted from the official notice — or, for feed items, from the source article that reports it — with the instruction to leave out anything that is not stated rather than guess.
- **Verified badge.** Pages marked "✓ Verified from the official website" were read directly from the recruiter's own website.
- **No duplicates or filler.** When the same recruitment is reported twice, we merge the pages and redirect the old address. We do not publish generic "latest jobs" round-ups or work-from-home schemes.
- **Indian dates.** Deadlines are calculated in Indian Standard Time, so a recruitment shows as closed as soon as its last date has passed in India.

## How the pages are written
Facts, summaries, frequently asked questions, step-by-step application instructions and Hindi translations are drafted with the help of AI tools from that text. Automated rules then check every record before it is published: links must be real web addresses chosen from the links found on the source page, on official (non-aggregator) sites; dates must be real calendar dates, and a last date that falls before the notice was published is treated as an extraction error and dropped; numbers must be numbers; private employers, admission and board-exam notices and closed notices are filtered out; and the same recruitment reported twice is merged. These rules check the shape and the source of the information — they do not compare every figure with the notice, so always confirm vacancies, dates and fees in the official notification linked on each page. Each job page shows the official site the facts come from and when the page was published or last updated. Preparation guides are written by our editorial team.

## Updates and corrections
Recruiting bodies often publish corrigenda, extend last dates or change exam dates. When that happens we update the page; for example, when a corrigendum changed the number of posts in a railway recruitment, the page was corrected and duplicate listings with the old figure were merged into it. If you spot an error, please [contact us](/contact/) with the link to the official notice and we will correct it.

## Independence
${SITE.brand} is not a government body, is not affiliated with any recruiting organisation and never charges candidates a fee. Always confirm the final details on the official website before you apply or pay any fee.

*Last updated: ${updated}*`),
  });
  out["contact"] = pageShell({
    slug: "contact", title: "Contact Us", desc: `Get in touch with the ${SITE.brand} team.`,
    body: md(
`We would love to hear from you. For corrections, suggestions, partnership or any other query, reach us at:

**Email:** ${SITE.email}

We usually respond within 2–3 working days. If you are reporting an error in a job listing, please include the link to the page and the correct detail so we can update it quickly.

## For job search engines
All open vacancies on this site are available as XML, updated several times a day and free to use with a link to our pages: [general format](/feeds/jobs.xml) and [Jooble format](/feeds/jooble.xml).`)
  });
  out["privacy-policy"] = pageShell({
    slug: "privacy-policy", title: "Privacy Policy", desc: `How ${SITE.brand} handles data, cookies and advertising.`,
    body: md(
`*Last updated: ${updated}*

This Privacy Policy explains how ${SITE.brand} ("we", "us") handles information when you visit our website.

## Information we collect
We do not ask you to create an account or submit personal information to read our content. Like most websites, our servers and analytics may automatically record standard log data such as your browser type, approximate location, and the pages you visit.

## Cookies
We use cookies to understand how visitors use the site and to improve it.

## Third-party advertising (Google AdSense)
Third-party vendors, including Google, use cookies to serve ads based on your prior visits to this website or other websites. Google's use of advertising cookies enables it and its partners to serve ads to you based on your visit to this site and other sites on the internet. You may opt out of personalised advertising in [Google's Ads Settings](https://www.google.com/settings/ads). You can also opt out of some other vendors' use of cookies for personalised advertising at [www.aboutads.info](https://www.aboutads.info/choices/). Google explains [how it uses information from sites and apps that use its services](https://policies.google.com/technologies/partner-sites).

## Analytics
We may use analytics tools to measure traffic and usage patterns in aggregate. This data is not used to personally identify you.

## Android app
Our Android app, **Sarkari Radar** (published by ${SITE.brand}, package in.newsviews.app), has no accounts: it never asks for your name, phone number, email address, contacts or documents. Your saved jobs, followed departments and the optional date of birth and category you enter for the age check are stored only on your phone and are never sent to us. Two settings, your app language and the qualification level you choose, are also sent to Google Firebase Analytics as anonymous user properties (the language also with crash reports), so we can see in aggregate how many people use the app in Hindi or at each level; your alert choices reach Firebase Cloud Messaging as alert topics (below).

### What is collected, by whom and why
- **Job alerts (Google Firebase Cloud Messaging):** an app-instance token and the alert topics you choose, so alerts can be delivered.
- **Ads (Google AdMob and its partner networks):** your device's advertising ID (or app set ID), your IP address and the approximate location derived from it, device and app information, how you interact with ads, and diagnostics — to show and measure ads, cap how often they appear and prevent fraud. In regions where the law requires it (such as the EEA and the UK), the app asks for your consent first, and you can change your choice at any time under Alerts › About › Ad privacy choices. ${mediationPolicy().trim()}
- **Usage statistics (Google Firebase Analytics):** an app-instance identifier, device model, Android and app version, approximate location (region and city, from the IP address), your app language, qualification level and whether alerts are on, and which screens are opened and which buttons are used (for example how many people open an official notice) — to understand, in aggregate, what is useful and to measure ad revenue.
- **Crash reports (Google Firebase Crashlytics):** crash traces, device state and an app-instance identifier, so crashes can be fixed.
- **Purchases (Google Play Billing):** the optional "Pro" purchase is handled entirely by Google Play. We receive only confirmation that it was bought — never your payment details.
- **Install source (Google Play Install Referrer):** once, on first launch, the app reads the campaign details of the link it was installed from (for example "installed from a job page on news-views.in"), so it can open that job; it contains no personal information.
- **Report a mistake / Send feedback:** opens your own email app with the page link and app version filled in; we receive only the email you choose to send, and use it only to answer you and correct the listing.

This information may count as personal data in some countries. It is not linked to your name or used to identify you, it is not sold, and it is shared only with the Google services and ad partners named above, which process it under their own privacy policies (for Google: [policies.google.com/technologies/partner-sites](https://policies.google.com/technologies/partner-sites)).

### Security
All data is sent over encrypted connections (HTTPS/TLS).

### How long it is kept, and how to delete it
- Everything the app stores on your phone is deleted when you clear the app's data or uninstall it.
- Firebase Analytics keeps event data for no more than 14 months; Crashlytics keeps crash reports for 90 days; Google keeps advertising data under its own retention policies.
- You can reset or delete your advertising ID at any time in your phone's settings (Settings › Privacy › Ads, or Settings › Google › Ads); after that, ads can no longer be linked to your earlier activity.
- To ask us to delete analytics data linked to your phone, email ${SITE.email}; we will use Google's deletion tools to remove it.

## Your choices
You can disable cookies in your browser settings at any time. Doing so may affect how some parts of the site function.

## Children
This website is intended for a general audience and is not directed at children under 13.

## Changes
We may update this policy from time to time. Continued use of the site means you accept the current version.

## Contact
Questions about this policy? Email ${SITE.email}.`)
  });
  out["disclaimer"] = pageShell({
    slug: "disclaimer", title: "Disclaimer", desc: `Important disclaimer about the information on ${SITE.brand}.`,
    body: md(
`*Last updated: ${updated}*

${SITE.brand} is an independent information website. We are **not** a government body and have no affiliation with any government department, recruitment board or official organisation.

All job information is compiled from publicly available notifications and is provided for general guidance only. While we make every effort to keep it accurate and current, we do not guarantee completeness or accuracy. Dates, vacancies, fees and eligibility can change.

**Before applying to any job, you must verify all details on the official website** linked on each page. We are not responsible for any loss, inconvenience or damage caused by reliance on information published here. We never charge candidates any fee and we do not guarantee employment.`)
  });
  const play = SITE.playUrl || "";
  const APK = "https://github.com/wAS1998-stack/news-views-jobs/releases/download/app-latest/sarkari-radar.apk";
  out["app"] = pageShell({
    slug: "app", title: "Sarkari Radar — Android app", h1: "Sarkari Radar: government job alerts on your phone",
    desc: `Free Android app by ${SITE.brand}: new government jobs for your state and qualification, results and admit cards, reminders, in English and Hindi.`,
    body: md(
`**Sarkari Radar** is the free Android app of ${SITE.brand}. Pick your state and highest qualification once, and every matching government job notification reaches your phone — with the number of posts, the last date and the official notice. सरकारी रडार — आपके राज्य और योग्यता की सरकारी नौकरियों के अलर्ट, हिंदी और English में।

${play ? `## [Get it on Google Play](${play})` : `## Coming soon on Google Play\n\nEarly access: [download the app (APK)](${APK}) — signed by ${SITE.brand}. Android will ask you to allow installs from this source. When the Play Store version is out, uninstall this copy first and install from Play.`}

## What you get
- New government jobs from central departments, every state, PSUs, universities and courts — updated around the clock
- Alerts only for jobs that fit your state and qualification; follow a department (SSC, RRB, UPSC, your state PSC…) for everything it announces
- Clear job pages: posts, last date, age limit, qualification, fee, salary, selection process, how to apply — with the official notification and website linked on every job
- Results, admit cards, answer keys and upcoming exam dates
- "Fits my age" check with OBC / SC / ST relaxation, saved jobs with last-date reminders
- A daily current-affairs quiz (10 questions with explanations) and an evening summary of the day's biggest new jobs
- Hindi and English, works offline, small and fast

Sarkari Radar is an independent app by ${SITE.brand}. It is not affiliated with any government body; always confirm details on the official website before applying. [Privacy policy](/privacy-policy/).`)
  });
  out["terms"] = pageShell({
    slug: "terms", title: "Terms of Use", desc: `Terms of use for ${SITE.brand}.`,
    body: md(
`*Last updated: ${updated}*

By using ${SITE.brand} you agree to these terms.

## Use of content
Content is provided for personal, non-commercial information. You may not republish our compiled content at scale without permission. Official notifications and government content belong to their respective owners.

## No warranty
The site is provided "as is" without warranties of any kind. We do not guarantee that the information is accurate, complete or up to date.

## External links
We link to official and third-party websites for your convenience. We are not responsible for the content or practices of those sites.

## Limitation of liability
We are not liable for any damages arising from the use of this site. Always verify information on official sources.

## Contact
For questions about these terms, email ${SITE.email}.`)
  });
  return out;
}

/* ---- Guides (markdown articles) --------------------------------- */
function readGuides() {
  const dir = path.join(ROOT, "content", "guides");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => {
    const { meta, body } = frontmatter(fs.readFileSync(path.join(dir, f), "utf8"));
    return { slug: meta.slug || slug(f.replace(/\.md$/, "")), meta, body };
  }).sort((a, b) => (b.meta.date || "").localeCompare(a.meta.date || ""));
}
function guideFaqs(body) {
  const i = body.indexOf("## Frequently asked questions");
  if (i < 0) return [];
  let sec = body.slice(i);
  const next = sec.indexOf("\n## ", 3);
  if (next > 0) sec = sec.slice(0, next);
  const out = [];
  const re = /\*\*(.+?)\*\*\s*\n([^\n]+)/g;
  let m;
  while ((m = re.exec(sec))) out.push({ q: m[1].trim(), a: m[2].trim() });
  return out;
}
function buildGuide(g) {
  const canonical = `${SITE.url}/guides/${g.slug}/`;
  const title = `${g.meta.title} | ${SITE.name}`;
  const desc = g.meta.description || g.meta.title;
  const faqs = guideFaqs(g.body);
  const ld = [
    { "@context": "https://schema.org", "@type": "Article",
      headline: g.meta.title, description: desc, datePublished: g.meta.date,
      dateModified: g.meta.updated || g.meta.date,
      author: { "@type": "Organization", name: g.meta.author || SITE.publisher },
      publisher: { "@type": "Organization", name: SITE.brand, logo: { "@type": "ImageObject", url: SITE.url + "/icon-512.png" } },
      mainEntityOfPage: canonical },
    breadcrumbLd([
      { name: "Home", url: SITE.url + "/" },
      { name: "Guides", url: SITE.url + "/guides/" },
      { name: g.meta.title, url: canonical },
    ]),
  ];
  if (faqs.length) ld.push(faqLd(faqs));
  const wordCount = (g.body.match(/\b\w+\b/g) || []).length;
  const readMins = Math.max(1, Math.round(wordCount / 200));
  const heads = [];
  g.body.replace(/^##\s+(.+)$/gm, (m, t) => { heads.push(t.trim()); return ""; });
  const toc = heads.length >= 4
    ? `<nav class="toc" aria-label="Table of contents"><p class="toc-title">In this guide</p><ol>${heads.map((h) => `<li><a href="#${slug(h)}">${esc(h)}</a></li>`).join("")}</ol></nav>`
    : "";
  return head({ title, desc, canonical, ld, ogType: "article", published: g.meta.date, modified: g.meta.updated || g.meta.date }) + `
<main class="wrap article" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; <a href="/guides/">Guides</a></p>
  <article>
    <p class="eyebrow">${g.meta.category ? esc(g.meta.category) : "Guide"}${g.meta.date ? ` &middot; ${fmtDate(g.meta.date)}` : ""} &middot; ${readMins} min read</p>
    <h1>${esc(g.meta.title)}</h1>
    ${g.meta.description ? `<p class="lede">${esc(g.meta.description)}</p>` : ""}
    ${toc}
    <div class="prose">${inArticleAds(md(g.body), "guide-inline")}</div>
    <div class="author-box">
      <div class="author-avatar" aria-hidden="true">N.</div>
      <div class="author-meta">
        <p class="author-name">${esc(g.meta.author || SITE.publisher)}</p>
        <p class="author-bio">Researched and written by the ${esc(SITE.brand)} editorial team. We produce practical, fact-checked guides on government jobs and exam preparation in India, and update them as rules and patterns change. ${esc(SITE.brand)} is an independent platform with no government affiliation; always verify final details on the official notification.</p>
        <p class="author-dates">${g.meta.date ? `Published ${fmtDate(g.meta.date)}` : ""}${g.meta.updated && g.meta.updated !== g.meta.date ? ` &middot; Updated ${fmtDate(g.meta.updated)}` : ""}</p>
      </div>
    </div>
    ${relatedGuidesHtml(g)}
  </article>
</main>` + foot();
}
let ALL_GUIDES = [];
let TOOL_DEFS = [], TOOL_NEW = [];   // TOOL_NEW: tool pages with a date of their own (the recently added ones)
/* The addresses that Cloudflare hands to functions/ instead of looking for a file. Each file under functions/ needs its line
   here (test/near.test.js checks): without it the app's /app/v1/j/<id> answered 404 although the function was there. */
const ROUTES = ["/api/*", "/app/v1/j/*", "/app/v1/u/*"];
const NO_HOL = () => ({ pages: [], files: [], years: [], home: () => "", stateLink: () => "", foot: () => "" });
let HOL = NO_HOL();   // holiday-pages.js
let DA = NO_HOL();    // da-pages.js
let SAL = NO_HOL();   // salary-posts.js
let CAL = NO_HOL();   // exam-calendar.js
let DSH = NO_HOL();   // date-sheet.js
let NEAR = NO_HOL();  // near.js
let ALL_QUIZ = [];
let ALL_JOBS = [];
let ALL_UPDATES = [];   // recent + archived updates (set in main before any page is rendered)
let ORG_PAGES = new Set();   // org slugs that actually get a page (active jobs only)
let ORG_UPDATES = new Map(); // org slug -> updates of that body (recent + archived)
const TOOLS_DATE = "2026-12-25";   // the day the tool pages without a date of their own were last changed
const SITEMAP_CUTOFF = new Date(BUILT.getTime() - Number(SITE.sitemapClosedDays || 15) * 86400000).toISOString().slice(0, 10);
function relatedGuidesHtml(current) {
  const others = ALL_GUIDES.filter((x) => x.slug !== current.slug);
  if (!others.length) return "";
  // simple relevance: shared significant words in the title
  const stop = new Set("a an the to of for in on and or how what which your you guide government job jobs exam exams india 2026".split(" "));
  const words = (s) => new Set(String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !stop.has(w)));
  const cw = words(current.meta.title + " " + (current.meta.description || ""));
  const scored = others.map((o) => {
    const ow = words(o.meta.title);
    let score = 0; ow.forEach((w) => { if (cw.has(w)) score++; });
    return { o, score };
  }).sort((a, b) => b.score - a.score || (b.o.meta.date || "").localeCompare(a.o.meta.date || ""));
  const picks = scored.slice(0, 3).map((s) => s.o);
  return `<section class="related"><h2 class="section-h">Related guides</h2>
    <ul class="guides">${picks.map((g) => `<li><a class="guide-card" href="/guides/${g.slug}/"><h2>${esc(g.meta.title)}</h2><p>${esc(g.meta.description || "")}</p><span class="readmore">Read guide &rarr;</span></a></li>`).join("")}</ul>
  </section>`;
}
function buildGuidesIndex(guides) {
  const canonical = SITE.url + "/guides/";
  const CAT_ORDER = ["Exam Preparation & Strategy", "Subject Guides", "Choosing Your Career", "Applying & Eligibility"];
  const card = (g) =>
    `<li><a class="guide-card" href="/guides/${g.slug}/">
      <h3>${esc(g.meta.title)}</h3>
      <p>${esc(g.meta.description || "")}</p>
      <span class="readmore">Read guide &rarr;</span>
    </a></li>`;
  const groups = new Map();
  for (const g of guides) {
    const c = g.meta.category || "More Guides";
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c).push(g);
  }
  const orderedCats = [...CAT_ORDER.filter((c) => groups.has(c)), ...[...groups.keys()].filter((c) => !CAT_ORDER.includes(c))];
  const sections = orderedCats.map((c) =>
    `<section class="guide-group">
      <h2 class="section-h">${esc(c)} <span class="grp-count">${groups.get(c).length}</span></h2>
      <ul class="guides">${groups.get(c).map(card).join("\n")}</ul>
    </section>`).join("\n");
  const ld = [
    breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Guides", url: canonical }]),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: "Government Job Guides", url: canonical,
      mainEntity: { "@type": "ItemList", itemListElement: guides.map((g, i) => ({
        "@type": "ListItem", position: i + 1, url: `${SITE.url}/guides/${g.slug}/`, name: g.meta.title })) } },
  ];
  return head({ title: `Government Job Guides & Preparation Tips (${guides.length}+ Articles) | ${SITE.name}`,
    desc: "In-depth guides on government exam preparation, subject strategies, choosing a career, eligibility and how to apply — practical, free and updated regularly.",
    canonical, ld }) + `
<main class="wrap" id="main">
  <section class="cat-head">
    <p class="eyebrow">Guides &middot; ${guides.length} articles</p>
    <h1>Guides &amp; preparation tips</h1>
    <p class="lede">In-depth, practical articles on exam preparation, subject strategies, choosing the right government job, and the application process — written to be genuinely useful, and completely free.</p>
  </section>
  ${guides.length ? sections : `<p class="empty">New guides are on the way.</p>`}
</main>` + foot();
}

/* ---- Run -------------------------------------------------------- */
function write(rel, content) {
  const full = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function main() {
  const rawJobs = LIB.loadJobs();   // data/jobs/<month>.json
  // Defensive sanitiser: the automation's AI can occasionally return a field as a
  // number/object/array. Coerce text fields to strings so the build never crashes.
  const TEXT = ["id", "title", "organization", "org_short", "post_name", "qualification",
    "summary", "summary_hindi", "location", "fee", "salary", "apply_link",
    "application_start", "application_end", "exam_date", "published"];
  const jobs = (Array.isArray(rawJobs) ? rawJobs : []).map((j) => {
    // same hygiene as the automation: objects become "Key: value" text (never "[object Object]"), numbers numbers,
    // dates YYYY-MM-DD, links http(s), list fields arrays of strings
    const o = LIB.sanitizeJob(j);
    for (const k of TEXT) {
      if (o[k] != null && typeof o[k] !== "string") o[k] = LIB.toText(o[k], k);
    }
    if (o.total_vacancies != null && typeof o.total_vacancies !== "number") {
      const n = parseInt(String(o.total_vacancies).replace(/[^\d]/g, ""), 10);
      o.total_vacancies = Number.isFinite(n) ? n : null;
    }
    if (o.how_to_apply != null && !Array.isArray(o.how_to_apply)) o.how_to_apply = [String(o.how_to_apply)];
    // Source headlines say "Apply Online" for email and postal applications too; the notice decides (lib.js applyMode).
    if (o.title && /apply online/i.test(o.title)) {
      const m = LIB.applyMode(o);
      if (m === "email") o.title = o.title.replace(/apply online/i, "Apply by Email");
      else if (m === "offline") o.title = o.title.replace(/apply online/i, "Apply Offline");
    }
    if (o.hi && o.hi.title && /ऑनलाइन आवेदन/.test(o.hi.title)) {
      const m = LIB.applyMode(o);
      if (m === "email") o.hi = { ...o.hi, title: o.hi.title.replace(/ऑनलाइन आवेदन/, "ईमेल से आवेदन") };
      else if (m === "offline") o.hi = { ...o.hi, title: o.hi.title.replace(/ऑनलाइन आवेदन/, "ऑफलाइन आवेदन") };
    }
    // A walk-in's interview day is its closing day (lib.js closesOn): lists, alerts and Google see one date, and no "exam".
    if (!o.application_end) { const day = LIB.closesOn(o); if (day) o.application_end = day; }
    if (o.exam_date && o.application_end && LIB.applyMode(o) === "walkin" && o.exam_date <= o.application_end) delete o.exam_date;
    // Guarantee a URL-safe id no matter what's in the data (spaces/unicode/empty).
    const safeId = String(o.id || o.title || "")
      .toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/-{2,}/g, "-").slice(0, 70).replace(/-+$/g, "");
    o.id = safeId;
    return o;
  }).filter((j) => j.id && j.id.length >= 2 && j.title && !LIB.isNonGovt(j));   // government employers only (lib.js NON_GOVT)
  // Drop duplicate ids that could collide into the same URL (keep first/newest).
  { const seen = new Set(); for (let i = jobs.length - 1; i >= 0; i--) {
      if (seen.has(jobs[i].id)) jobs.splice(i, 1); else seen.add(jobs[i].id);
  } }
  const everyJob = jobs.slice();   // also those whose page the file budget leaves out (near.js counts a town's notices)
  // The file budget (fitToBudget): what does not fit Cloudflare's limit leaves this build, oldest closed first.
  { const upd0 = readUpdates(); const updAll = [...upd0, ...readUpdatesArchive(upd0)];
    const fit = fitToBudget(jobs, updAll);
    ARCHIVED_PAGES = { jobs: fit.jobs, updates: fit.updates };
    if (fit.jobs.size || fit.updates.size) {
      for (let i = jobs.length - 1; i >= 0; i--) if (fit.jobs.has(jobs[i].id)) jobs.splice(i, 1);
      console.log(`File budget: ${fit.jobs.size} closed job page(s) and ${fit.updates.size} update page(s) archived (everything up to ${fit.newest}) to fit ${fit.limit} files; estimate now ${fit.estimate}.`);
    } else console.log(`File budget: about ${fit.estimate} of ${fit.limit} files.`);
  }
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  for (const f of ["styles.css", "site.js", "imgkit.js", "sw.js", "favicon.svg", "og.png", "icon-512.png", "icon-192.png", "icon-180.png", "site.webmanifest", "_headers", "761d3fa6bfbb9013f7da584d6b8b4eaa.txt", "googledb93c44ec31e6b4b.html"]) {
    const src = path.join(ROOT, "src", f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(DIST, f));
  }
  if (SITE.playUrl) try {          // the Play app, not the website, is what Android's install prompt should offer
    const man = JSON.parse(fs.readFileSync(path.join(DIST, "site.webmanifest"), "utf8"));
    man.related_applications = [{ platform: "play", id: "in.newsviews.app", url: SITE.playUrl }];
    man.prefer_related_applications = true;
    fs.writeFileSync(path.join(DIST, "site.webmanifest"), JSON.stringify(man, null, 2) + "\n");
  } catch (e) { console.log("manifest: " + e.message); }

  // Split: `jobs` = ALL (each gets its own page — SEO preserved, no 404s).
  // `activeJobs` = not stale (drives homepage, category listings, counts, sitemap priority).
  const activeJobs = jobs.filter((j) => !isStale(j));
  const staleCount = jobs.length - activeJobs.length;
  if (staleCount) console.log(`Lifecycle: ${staleCount} stale job(s) hidden from listings (pages kept live).`);

  const levelMap = new Map();   // qual slug -> ACTIVE jobs (for listings)
  const orgMap = new Map();
  const stateMap = new Map();    // state slug -> ACTIVE jobs
  const gulfMap = new Map();     // gulf country slug -> ACTIVE jobs
  for (const job of activeJobs) {
    for (const q of qualsOf(job)) {
      if (!levelMap.has(q.slug)) levelMap.set(q.slug, []);
      levelMap.get(q.slug).push(job);
    }
    const g = gulfOf(job);
    if (g) {
      if (!gulfMap.has(g.slug)) gulfMap.set(g.slug, []);
      gulfMap.get(g.slug).push(job);
    }
    for (const st of statesOf(job)) {
      if (!stateMap.has(st.slug)) stateMap.set(st.slug, []);
      stateMap.get(st.slug).push(job);
    }
  }
  // Organisation pages: built from ALL jobs (stable URLs), only when an organisation has 2+ jobs —
  // a one-job "organisation page" is a thin duplicate of the job page.
  { const tmp = new Map();
    for (const job of jobs) {
      const short = orgKey(job); if (!short) continue;
      const k = slug(short); if (!k) continue;
      if (!tmp.has(k)) tmp.set(k, { short, jobs: [] });
      tmp.get(k).jobs.push(job);
    }
    for (const [k, o] of tmp) if (o.jobs.length >= 2) {
      o.jobs.sort((x, y) => (statusOf(x).cls === "closed") - (statusOf(y).cls === "closed") || String(y.published || "").localeCompare(String(x.published || "")));
      orgMap.set(o.short, o);
    }
  }
  const qualCounts = new Map(QUALS.map((q) =>
    [q.slug, (levelMap.get(q.slug) || []).filter((j) => statusOf(j).cls !== "closed").length]));
  const gulfCounts = new Map(GULF.map((g) =>
    [g.slug, (gulfMap.get(g.slug) || []).filter((j) => statusOf(j).cls !== "closed").length]));
  const stateCounts = new Map(STATES.map((s) =>
    [s.slug, (stateMap.get(s.slug) || []).filter((j) => statusOf(j).cls !== "closed").length]));
  const levels = QUALS.map((q) => q.name);
  const orgs = [...orgMap.values()].sort((a, b) => b.jobs.length - a.jobs.length);
  ORG_PAGES = new Set(orgs.map((o) => slug(o.short)));   // set BEFORE any page is rendered

  const guides = readGuides();
  ALL_GUIDES = guides;
  ALL_JOBS = jobs;
  const updates = readUpdates().filter((u) => !ARCHIVED_PAGES.updates.has(u.id));
  const archivedUpdates = readUpdatesArchive(updates).filter((u) => !ARCHIVED_PAGES.updates.has(u.id));
  const allUpdates = [...updates, ...archivedUpdates].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  ARCHIVED_UPD = new Set(archivedUpdates.map((u) => u.id));
  ALL_UPDATES = allUpdates;
  if (archivedUpdates.length) console.log(`Updates: ${updates.length} recent + ${archivedUpdates.length} archived (pages kept).`);
  ORG_UPDATES = new Map();   // organisation page slug -> its updates (recent and archived), newest first
  for (const u of allUpdates) { const k = slug(orgKey(u)); if (k) { if (!ORG_UPDATES.has(k)) ORG_UPDATES.set(k, []); ORG_UPDATES.get(k).push(u); } }
  const news = readNews();
  TG = readTelegram();
  FOOT_LATEST = footLatest(activeJobs, updates);   // before any page is rendered
  makeShareImages(jobs, updates);                  // before job/update pages, which link their own image

  // Holiday calendars, before the other pages: their footer links here. A mistake in a data/holidays file leaves this
  // section out of one build; it never stops the site.
  try {
    const HP = require("./holiday-pages.js"), links = HP.footLinks(IST_DATE); HOL.foot = () => links;
    HOL = HP.build({ head, foot, esc, SITE, IST_DATE, breadcrumbLd, faqLd, adSlot, ogImage, stateCounts });
    for (const p of HOL.pages) write(p.path, p.html);
    for (const [f, data] of HOL.files) write(f, data);
    console.log(`Holidays: ${HOL.pages.length} pages, ${HOL.files.length} PDF and calendar files.`);
  } catch (e) { HOL = NO_HOL(); console.log("HOLIDAY SECTION SKIPPED: " + (e.stack || e.message)); }

  // Dearness Allowance pages, computed from data/da.json; the same safety as above.
  try {
    const DP = require("./da-pages.js"), link = DP.footLink(IST_DATE); DA.foot = () => link;
    DA = { ...DP.build({ head, foot, esc, SITE, IST_DATE, breadcrumbLd, faqLd, adSlot, ogImage, matrix: require("./tools.js").MATRIX }), foot: () => link };
    for (const p of DA.pages) write(p.path, p.html);
    console.log(`DA: ${DA.pages.length} pages, index to ${DA.facts.last}, next rate ${DA.facts.w.da}% from ${DA.facts.nx}.`);
  } catch (e) { DA = NO_HOL(); console.log("DA SECTION SKIPPED: " + (e.stack || e.message)); }

  // In-hand salary by post, HRA city list and the /salary/ hub, computed from the pay matrix and data/da.json.
  try {
    SAL = require("./salary-posts.js").build({ head, foot, esc, SITE, IST_DATE, breadcrumbLd, faqLd, adSlot, ogImage });
    for (const p of SAL.pages) write(p.path, p.html);
    console.log(`Salary: ${SAL.pages.length} pages at ${SAL.rates.da}% DA, banks ${SAL.rates.bda}%.`);
  } catch (e) { SAL = NO_HOL(); console.log("SALARY SECTION SKIPPED: " + (e.stack || e.message)); }

  // Exam calendar: dates typed from the official calendars, and the exam dates of our own notices.
  try {
    const link = `\n    <a href="/exam-calendar/">Exam calendar ${require("./exam-calendar.js").load().year}</a>`; CAL.foot = () => link;
    CAL = { ...require("./exam-calendar.js").build({ head, foot, esc, SITE, IST_DATE, breadcrumbLd, faqLd, adSlot, ogImage }, { jobs, updates: allUpdates }), foot: () => link };
    for (const p of CAL.pages) write(p.path, p.html);
    for (const [f, data] of CAL.files) write(f, data);
    console.log(`Exam calendar: ${CAL.pages.length} pages, ${CAL.G.rows.length} exams (${CAL.G.rows.filter((x) => x.own).length} from our own notices)${CAL.G.moved.length ? "; moved: " + CAL.G.moved.join("; ") : ""}.`);
  } catch (e) { CAL = NO_HOL(); console.log("EXAM CALENDAR SKIPPED: " + (e.stack || e.message)); }

  // Board exam date sheets: dates typed from the boards' papers, with the visitor's own date sheet.
  try {
    const link = `\n    <a href="/date-sheet/">Board date sheets ${require("./date-sheet.js").load().year}</a>`; DSH.foot = () => link;
    DSH = require("./date-sheet.js").build({ head, foot, esc, SITE, IST_DATE, breadcrumbLd, faqLd, adSlot, ogImage }, { festivals: HOL.pages.map((p) => p.rel) }); DSH.foot = DSH.live ? () => link : () => "";
    for (const p of DSH.pages) write(p.path, p.html);
    console.log(`Date sheets: ${DSH.pages.length} pages, ${DSH.all.en.length} sheets${DSH.D.notes.length ? "; " + DSH.D.notes.join("; ") : ""}.`);
  } catch (e) { DSH = NO_HOL(); console.log("DATE SHEETS SKIPPED: " + (e.stack || e.message)); }

  // Government jobs by town, with the finder "jobs near me": our own listings by the place their notice names.
  try {
    const link = `\n    <a href="/jobs-near-me/">Government jobs near me</a>`; NEAR.foot = () => link;
    const made = new Set([...HOL.pages, ...DSH.pages].map((p) => p.rel));
    NEAR = require("./near.js").build({ head, foot, esc, SITE, IST_DATE, breadcrumbLd, faqLd, adSlot, ogImage, QUALS, STATES, orgPages: ORG_PAGES, have: (rel) => made.has(rel),
      fn: { jobPlaces, orgKey, statesOf, qualsOf, isWalkin, shortTitle, strength, isOpen: (j) => statusOf(j).live && !LIB.factless(j) && !isGulf(j) && !j.notice_status } }, { jobs, every: everyJob });
    for (const p of NEAR.pages) write(p.path, p.html);
    for (const [f, data] of NEAR.files) write(f, data);
    console.log(`Jobs by place: ${NEAR.pages.length - 1} town pages, ${NEAR.count} open jobs in the finder.`);
  } catch (e) { NEAR = NO_HOL(); console.log("JOBS BY PLACE SKIPPED: " + (e.stack || e.message)); }

  // Tools, salary pages (calculators that work in the browser)
  const TOOLS = require("./tools.js").buildToolPages({ head, foot, esc, SITE, BUILT, breadcrumbLd, faqLd, faqSection, adSlot,
    rates: SITE.payRates || {} });
  for (const tp of TOOLS.pages) write(tp.path, tp.html);
  { const W = require("./wordtools.js"); fs.copyFileSync(path.join(ROOT, "src", W.PDF), path.join(DIST, "tools/hindi-numbers-1-to-100", W.PDF)); }
  const HI_TOOL_PAGES = require("./tools.js").buildHindiTools({ head, foot, esc, SITE, breadcrumbLd, faqLd, adSlot,
    rates: SITE.payRates || {} });
  for (const tp of HI_TOOL_PAGES) write(tp.path, tp.html);
  TOOLS.pages.push(...HI_TOOL_PAGES);
  TOOL_DEFS = TOOLS.defs;
  TOOL_NEW = TOOLS.pages.filter((p) => p.date).map((p) => ({ rel: p.path.replace(/index\.html$/, ""), date: p.date }));
  console.log(`Tools: ${TOOLS.defs.length} tools + ${TOOLS.levels.length} pay-level pages.`);

  // state x qualification pages that will be built (job pages link to them, so this is known before they are rendered)
  const MIN_COMBO = Number(SITE.minComboJobs || 3);   // don't publish thin combo pages
  COMBO_PAGES = new Set();
  for (const st of STATES) for (const q of QUALS) {
    const liveN = (stateMap.get(st.slug) || []).filter((j) => qualsOf(j).some((x) => x.slug === q.slug) && statusOf(j).cls !== "closed").length;
    if (liveN >= MIN_COMBO) COMBO_PAGES.add(`${st.slug}/${q.slug}`);
  }
  write("index.html", buildHome(activeJobs, levels, orgs, guides, qualCounts, updates, stateCounts, news));
  for (const job of jobs) write(`jobs/${job.id}/index.html`, buildJob(job, jobs));

  ALL_QUIZ = readQuiz();
  write("quiz/index.html", buildQuizIndex(ALL_QUIZ));
  for (const z of ALL_QUIZ) write(`quiz/${z.id}/index.html`, buildQuizPage(z, ALL_QUIZ));
  write("news/index.html", buildNewsIndex(news));
  for (const a of news) write(`news/${a.id}/index.html`, buildNewsPage(a, news));

  write("updates/index.html", buildUpdatesIndex(updates));
  for (const u of allUpdates) write(`updates/${u.id}/index.html`, buildUpdatePage(u, updates));
  for (const k of Object.keys(UPDATE_TYPES)) write(`updates/${k}/index.html`, buildUpdateTypeIndex(k, updates.filter((u) => u.type === k)));
  const HINDI = require("./hindi.js").buildHindi({ hiPageOk: hasHiPage, isWalkin, head, foot, esc, SITE, BUILT, breadcrumbLd, faqLd, statusOf, daysLeft, isStale, adSlot, jobs, updates: allUpdates, archivedUpdateIds: ARCHIVED_UPD, STATES, QUALS, statesOf, qualsOf, keyFacts, ctaHtml, HOL, DA, SAL, CAL, DSH,
    shareRow, jobShareText, oneStateOf, statusBanner, srcHostOf, updatedOf });
  HI_BROWSE = HINDI.hiBrowse;
  for (const hp of HINDI.pages) write(hp.path, hp.html);
  console.log(`Hindi: ${HINDI.hiJobIds.size} job + ${HINDI.hiUpdIds.size} update page(s) + hubs.`);
  const EXAMP = require("./exams.js").buildExamPages({ hiPageOk: hasHiPage, head, foot, esc, SITE, BUILT, breadcrumbLd, faqLd, faqSection, fmtDate, statusOf, adSlot, jobs, updates: allUpdates, hiDate: require("./hindi.js").hiDate, forCal: CAL.forExam });
  for (const ep of EXAMP.pages) write(ep.path, ep.html);
  console.log(`Exams: ${EXAMP.pages.filter((p) => !p.path.startsWith("hi/")).length - 1} exam hub(s) + ${EXAMP.pages.filter((p) => p.path.startsWith("hi/")).length - 1} Hindi.`);
  write("latest/index.html", buildLatestPage(activeJobs));
  write("jobs/index.html", buildAllJobsPage(activeJobs));
  write("closing-soon/index.html", buildClosingSoonPage(activeJobs));
  for (const t of TOPIC_HUBS) write(`${t.slug}/index.html`, buildTopicHub(t, activeJobs));
  write("vacancy-tracker/index.html", buildVacancyTracker(jobs, updates));

  const cats = [];
  const newestDay = (list) => list.reduce((m, j) => (String(j.published || "") > m ? String(j.published).slice(0, 10) : m), "") || undefined;   // a list page changed when its newest job came
  cats.push({ kind: "news", slug: "" });
  for (const a of news) cats.push({ kind: "news", slug: a.id, noindex: isAnalysis(a) });   // analysis pages: out of the sitemap
  for (const q of QUALS) {
    write(`qualification/${q.slug}/index.html`, buildQualPage(q, levelMap.get(q.slug) || []));
    cats.push({ kind: "qualification", slug: q.slug });
  }
  // Gulf / overseas country pages
  write("gulf/index.html", buildGulfIndex(gulfCounts));
  cats.push({ kind: "gulf", slug: "" });
  for (const g of GULF) {
    write(`gulf/${g.slug}/index.html`, buildGulfPage(g, gulfMap.get(g.slug) || []));
    cats.push({ kind: "gulf", slug: g.slug });
  }

  // State landing pages (statewise browsing)
  write("state/index.html", buildStatesIndex(stateCounts));
  cats.push({ kind: "state", slug: "" });
  let comboCount = 0;
  for (const st of STATES) {
    const stJobs = stateMap.get(st.slug) || [];
    write(`state/${st.slug}/index.html`, buildStatePage(st, stJobs));
    cats.push({ kind: "state", slug: st.slug, mod: newestDay(stJobs) });
    // Long-tail: "<State> government jobs for <qualification>"
    for (const q of QUALS) {
      const list = stJobs.filter((j) => qualsOf(j).some((x) => x.slug === q.slug));
      if (!COMBO_PAGES.has(`${st.slug}/${q.slug}`)) continue;
      write(`state/${st.slug}/${q.slug}/index.html`, buildStateQualPage(st, q, list));
      cats.push({ kind: "state", slug: `${st.slug}/${q.slug}`, mod: newestDay(list) });
      comboCount++;
    }
  }
  if (comboCount) console.log(`Long-tail: ${comboCount} state x qualification page(s) (min ${MIN_COMBO} live jobs each).`);
  // A body with fewer than 3 listings makes a thin page (~80 words, 1-2 links): visitors still get it, but it stays
  // out of Google's index and the sitemap until it has 3, so crawling goes to pages with substance.
  const MIN_ORG_INDEX = Number(SITE.minOrgIndex || 3), MIN_ORG_SITEMAP = 8;
  let thinOrgs = 0;
  for (const { short, jobs: list } of orgMap.values()) {
    const s = slug(short), thin = list.length < MIN_ORG_INDEX;
    if (thin) thinOrgs++;
    write(`organization/${s}/index.html`, buildCategory("organization", short, s, list, { noindex: thin, updates: ORG_UPDATES.get(s) || [] }));
    cats.push({ kind: "organization", slug: s, noindex: thin || (list.length < MIN_ORG_SITEMAP && !SEARCH_PAGES.has(`/organization/${s}/`)), mod: newestDay(list) });
  }
  if (thinOrgs) console.log(`Organisation pages: ${thinOrgs} with fewer than ${MIN_ORG_INDEX} listings kept out of the index.`);

  write("404.html", build404());
  write("archived.json", JSON.stringify({ jobs: [...ARCHIVED_PAGES.jobs], updates: [...ARCHIVED_PAGES.updates] }) + "\n");   // read by tools-dev/live-check.js
  // Cloudflare Pages answers a missing address with the nearest 404.html: closed recruitments and old updates whose
  // pages are no longer built get a page that says so; missing Hindi detail pages forward to the English page.
  write("jobs/404.html", buildArchived("jobs"));
  write("updates/404.html", buildArchived("updates"));
  write("hi/jobs/404.html", buildArchivedHi("jobs"));
  write("hi/updates/404.html", buildArchivedHi("updates"));

  // Guides (markdown articles)
  write("guides/index.html", buildGuidesIndex(guides));
  for (const g of guides) write(`guides/${g.slug}/index.html`, buildGuide(g));

  // Policy / about pages (required for AdSense)
  const pages = policyPages();
  for (const [s, htmlOut] of Object.entries(pages)) write(`${s}/index.html`, htmlOut);

  // extra URLs for sitemap
  const extra = [
    "guides/",
    "updates/",
    "latest/",
    "jobs/",
    "quiz/",
    ...HINDI.pages.filter((p) => !p.noindex).map((p) => p.path.replace(/index\.html$/, "")),
    ...EXAMP.pages.map((p) => p.path.replace(/index\.html$/, "")),
    ...ALL_QUIZ.slice(0, 14).map((z) => `quiz/${z.id}/`),
    ...TOOLS.pages.map((p) => p.path.replace(/index\.html$/, "")),
    ...[...NEAR.pages.filter((p) => !p.noindex), ...DSH.pages, ...DA.pages, ...HOL.pages, ...SAL.pages, ...CAL.pages].map((p) => p.rel),
    "closing-soon/",
    ...TOPIC_HUBS.map((t) => `${t.slug}/`),
    "vacancy-tracker/",
    ...Object.keys(UPDATE_TYPES).map((k) => `updates/${k}/`),
    // archived updates leave the sitemap like closed jobs (sitemapClosedDays after their date); pages stay live
    ...allUpdates.filter((u) => updateWorthy(u) && (!ARCHIVED_UPD.has(u.id) || String(u.date || "") >= SITEMAP_CUTOFF)).map((u) => `updates/${u.id}/`),
    ...guides.map((g) => `guides/${g.slug}/`),
    ...Object.keys(pages).map((s) => `${s}/`),
  ];

  // Real modification dates for dated pages (everything else is a hub that changes with each build).
  const mods = new Map();
  const d = (x) => (String(x || "").match(/^\d{4}-\d{2}-\d{2}/) || [])[0];
  for (const u of allUpdates) if (d(u.date)) { mods.set(`updates/${u.id}/`, d(u.date)); mods.set(`hi/updates/${u.id}/`, d(u.date)); }
  for (const j of jobs) if (d(j.published)) mods.set(`hi/jobs/${j.id}/`, d(j.published));
  for (const a of news) if (d(a.date)) mods.set(`news/${a.id}/`, d(a.date));
  for (const z of ALL_QUIZ) if (d(z.date)) mods.set(`quiz/${z.id}/`, d(z.date));
  for (const g of guides) if (d(g.meta && g.meta.date)) mods.set(`guides/${g.slug}/`, d(g.meta.date));
  for (const p of TOOLS.pages) mods.set(p.path.replace(/index\.html$/, ""), p.date || TOOLS_DATE);
  for (const p of [...NEAR.pages, ...DSH.pages, ...DA.pages, ...HOL.pages, ...SAL.pages, ...CAL.pages]) mods.set(p.rel, p.date);
  const cutoff60 = new Date(BUILT.getTime() - 60 * 86400000).toISOString().slice(0, 10);
  const oldClosed = new Set(jobs.filter((j) => j.application_end && j.application_end < cutoff60).map((j) => `hi/jobs/${j.id}/`));
  for (const u of archivedUpdates) if (String(u.date || "") < SITEMAP_CUTOFF) oldClosed.add(`hi/updates/${u.id}/`);
  // Hindi twins stay out of the sitemap while Google's crawl budget for the site is small (they were 45% of it
  // and earn almost no impressions yet); they stay live and Google still finds them via hreflang links.
  // Set config.json "sitemapHindi": true to list them again. Hindi tools are pages of their own (Hindi searches such as
  // "कृतिदेव से यूनिकोड"), not twins, and stay listed; so do the Hindi holiday, DA, bank-day and salary pages.
  // Gulf pages are noindex while they list no live job, so they stay out of the sitemap until they do
  const anyGulf = [...gulfCounts.values()].some((n) => n > 0);
  const mapCats = cats.filter((c) => c.kind !== "gulf" || (c.slug ? gulfCounts.get(c.slug) > 0 : anyGulf));
  write("sitemap.xml", buildSitemap(jobs, mapCats, extra.filter((u) => !oldClosed.has(u) && (SITE.sitemapHindi || !u.startsWith("hi/") || /^hi\/(tools|holidays|da|salary|bank-holiday-today|holiday-today|exam-calendar|date-sheet|ramzan-time-table)\//.test(u))), mods));

  // Human-readable master list of every URL — handy for checking/indexing.
  const allUrls = [
    SITE.url + "/",
    ...jobs.map((j) => `${SITE.url}/jobs/${j.id}/`),
    ...cats.map((c) => `${SITE.url}/${c.kind}/${c.slug ? c.slug + "/" : ""}`),
    ...allUpdates.map((u) => `${SITE.url}/updates/${u.id}/`),
    SITE.url + "/updates/",
    ...Object.keys(UPDATE_TYPES).map((k) => `${SITE.url}/updates/${k}/`),
    SITE.url + "/latest/", SITE.url + "/jobs/", SITE.url + "/closing-soon/", SITE.url + "/quiz/",
    ...HINDI.pages.filter((p) => !p.noindex).map((p) => p.url),
    ...EXAMP.pages.map((p) => p.url),
    ...ALL_QUIZ.map((z) => `${SITE.url}/quiz/${z.id}/`),
    ...TOOLS.pages.map((p) => p.url),
    ...[...NEAR.pages.filter((p) => !p.noindex), ...DSH.pages, ...DA.pages, ...HOL.pages, ...SAL.pages, ...CAL.pages].map((p) => p.url),
    ...news.filter((a) => !isAnalysis(a)).map((a) => `${SITE.url}/news/${a.id}/`),
    SITE.url + "/news/",
    // Gulf pages are noindex while they have no live job — keep them out of the sitemap too
    ...([...gulfCounts.values()].some((n) => n > 0) ? [SITE.url + "/gulf/"] : []),
    ...GULF.filter((g) => gulfCounts.get(g.slug) > 0).map((g) => `${SITE.url}/gulf/${g.slug}/`),
    ...guides.map((g) => `${SITE.url}/guides/${g.slug}/`),
    SITE.url + "/guides/",
    ...Object.keys(pages).map((s) => `${SITE.url}/${s}/`),
  ];
  write("all-urls.txt", [...new Set(allUrls)].join("\n") + "\n");
  write("feed.xml", buildFeed(jobs, updates));
  { const f = jobFeeds(jobs); write("feeds/jobs.xml", f.general); write("feeds/jooble.xml", f.jooble); console.log(`Job search engines: ${f.count} open vacancies in /feeds/jobs.xml and /feeds/jooble.xml.`); }
  write("sitemap-latest.xml", buildLatestSitemap({ jobs, updates, news }));
  write("index-queue.txt", buildIndexQueue({ jobs, updates }));
  write("search.json", buildSearchIndex(jobs, updates));
  write("eligibility.json", buildEligibilityIndex(jobs));
  writeAppFeed(jobs, updates);
  write("news-sitemap.xml", buildNewsSitemap({ updates, news }));
  write("version.json", JSON.stringify({ build: BUILD_ID, at: BUILT.toISOString(), ist: `${IST_DATE} ${IST_TIME}` }) + "\n");

  // 301s for pages that were removed or merged (off-topic, duplicates, re-classified),
  // so old URLs that Google already saw keep their value instead of 404ing.
  try {
    const reds = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "redirects.json"), "utf8"));
    // Every URL ever published is remembered in data/known-urls.json. If one is no longer generated
    // (a thin page dropped, a job removed), 301 it to the nearest parent page that still exists.
    try {
      const KNOWN = path.join(ROOT, "data", "known-urls.json");
      let known = []; try { known = JSON.parse(fs.readFileSync(KNOWN, "utf8")); } catch {}
      const current = [...new Set(allUrls.map((u) => u.replace(SITE.url, "")).filter((u) => u.endsWith("/")))];
      const have = new Set(reds.map((r) => r[0]));
      let auto = 0;
      // Not for pages left out on purpose: a Hindi detail page outside its window (its English page is there, and
      // /hi/jobs/404.html forwards to it) or a page archived by the file budget — thousands of such rules would
      // use up Cloudflare's 2,000 and push out the real redirects of merged and retired pages.
      const leftOut = (u) => {
        const m = u.match(/^\/(hi\/)?(jobs|updates)\/([^/]+)\/$/); if (!m) return false;
        if ((m[2] === "jobs" ? ARCHIVED_PAGES.jobs : ARCHIVED_PAGES.updates).has(m[3])) return true;
        return !!m[1] && fs.existsSync(path.join(DIST, m[2], m[3], "index.html"));
      };
      for (const u of known) {
        if (fs.existsSync(path.join(DIST, u, "index.html")) || have.has(u) || leftOut(u)) continue;
        let parent = u.replace(/[^/]+\/$/, "");
        while (parent.length > 1 && !fs.existsSync(path.join(DIST, parent, "index.html"))) parent = parent.replace(/[^/]+\/$/, "");
        reds.push([u, parent || "/"]); have.add(u); auto++;
      }
      if (auto) console.log(`Redirects: ${auto} vanished URL(s) auto-redirected to their parent page.`);
      fs.writeFileSync(KNOWN, JSON.stringify([...new Set([...known, ...current])].sort(), null, 0) + "\n");
    } catch (e) { console.log("known-urls: " + e.message); }
    // A redirect whose target has itself gone (a merged update, an organisation page that fell below 2 listings) follows
    // the chain of redirects, else falls back to the target's nearest existing parent — a retired URL never 404s.
    const exists = (p) => p === "/" || fs.existsSync(path.join(DIST, p.replace(/^\//, ""), "index.html"));
    const redirTo = new Map(reds.map(([f, t]) => [f, t]));
    const parentOf = (p) => { let q = p.replace(/[^/]+\/$/, ""); while (q.length > 1 && !exists(q)) q = q.replace(/[^/]+\/$/, ""); return q || "/"; };
    const resolve = (t) => { const hops = new Set(); while (!exists(t) && redirTo.has(t) && !hops.has(t)) { hops.add(t); t = redirTo.get(t); } return exists(t) ? t : parentOf(t); };
    const lines = [], seen = new Set();
    for (const [from, to] of reds) {
      if (!from || !to || seen.has(from)) continue;
      if (fs.existsSync(path.join(DIST, from, "index.html"))) continue;
      const dst = /^https?:/.test(to) || to.includes("*") ? to : resolve(to);
      if (dst === from) continue;
      seen.add(from); lines.push(`${from} ${dst} 301`);
    }
    if (HOL.current) for (const h of ["", "/hi"]) lines.push(`${h}/holidays/ ${h}/holidays/${HOL.current.year}/ 302`);
    const ordered = orderRedirects(lines);
    if (ordered.length < lines.length) console.log(`Redirects: ${lines.length} rules, ${lines.length - ordered.length} dropped at Cloudflare's limits (fallbacks to section pages first)`);
    if (ordered.length) { write("_redirects", ordered.join("\n") + "\n"); console.log(`Redirects: ${ordered.length} retired URL(s) -> 301 (${ordered.filter(isDynamicRedirect).length} wildcard rule(s), written last).`); }
  } catch { /* no redirects file */ }
  write("offline/index.html", head({ title: `Offline | ${SITE.name}`, desc: "You are offline.", canonical: SITE.url + "/offline/", noAds: true }) + `
<main class="wrap" id="main"><section class="cat-head">
  <p class="eyebrow">Offline</p><h1>You're offline right now</h1>
  <p class="lede">This page isn't cached yet. Reconnect to the internet and try again — previously visited pages remain available offline.</p>
  <p class="cta-row"><a class="btn btn-primary" href="/">Go to homepage</a></p>
</section></main>` + foot());

  write("offline/index.html", head({ title: `Offline | ${SITE.name}`, desc: "You are offline.", canonical: SITE.url + "/offline/", noAds: true }) + `
<main class="wrap" id="main">
  <section class="cat-head">
    <p class="eyebrow">Offline</p>
    <h1>You're offline right now</h1>
    <p class="lede">This page isn't available without an internet connection. Pages you've visited before may still open. Once you're back online, the latest jobs and updates will load automatically.</p>
    <p class="cta-row"><a class="btn btn-primary" href="/">Try the homepage &rarr;</a></p>
  </section>
</main>` + foot());

  // Google crawls this young site only ~100-240 times a day, so the ~1,650 machine-translated Hindi job and update
  // pages (2 impressions in a month) are kept out of its crawl until the English pages are indexed; visitors still
  // get them and the Hindi hub pages stay crawlable. Set config.json "crawlHindiDetail": true to open them again.
  const hiBlock = SITE.crawlHindiDetail ? "" : "Disallow: /hi/jobs/\nDisallow: /hi/updates/\n";
  write("robots.txt", `User-agent: Mediapartners-Google\nAllow: /\n\nUser-agent: *\nAllow: /\nDisallow: /api/\n${hiBlock}Sitemap: ${SITE.url}/sitemap.xml\nSitemap: ${SITE.url}/sitemap-latest.xml\nSitemap: ${SITE.url}/news-sitemap.xml\n`);
  // Only /api/* runs as a Cloudflare Pages Function (functions/); every page and file stays a free static asset.
  write("_routes.json", JSON.stringify({ version: 1, include: ROUTES, exclude: [] }) + "\n");
  if (SITE.adsenseId) {
    const pub = SITE.adsenseId.replace(/^ca-/, "");
    write("ads.txt", `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`);
  }
  // Other web ad partners (a header-bidding / Ad Manager partner, another network) give their own ads.txt lines.
  const adsExtra = [].concat(SITE.adsTxtExtra || []).map(String).filter(Boolean);
  if (adsExtra.length) {
    const prev = SITE.adsenseId ? fs.readFileSync(path.join(DIST, "ads.txt"), "utf8") : "";
    write("ads.txt", prev + adsExtra.join("\n") + "\n");
  }
  // app-ads.txt: AdMob checks this file on the developer website named in the Play listing (news-views.in).
  // The publisher ID is the part of the AdMob app ID between "ca-app-" and "~".
  const appPub = String((SITE.admob || {}).appId || "").match(/^ca-app-(pub-\d+)~/);
  // Mediation networks (Meta Audience Network etc.) ask for their own lines too: config.json "admob.appAdsTxt".
  const appExtra = [].concat((SITE.admob || {}).appAdsTxt || []).map(String).filter(Boolean);
  if (appPub || appExtra.length) write("app-ads.txt", (appPub ? `google.com, ${appPub[1]}, DIRECT, f08c47fec0942fa0\n` : "") + appExtra.map((l) => l + "\n").join(""));

  // What Cloudflare will be asked to deploy. The estimate keeps this well under the limit; if it was ever wrong, the
  // optional share images go (their pages fall back to /og.png in the next build) rather than the deployment failing.
  const countFiles = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? countFiles(path.join(d, e.name)) : 1), 0);
  let files = countFiles(DIST);
  if (files > MAX_FILES - 100 && fs.existsSync(path.join(DIST, "og"))) {
    fs.rmSync(path.join(DIST, "og"), { recursive: true, force: true }); files = countFiles(DIST);
    console.log("Files: over the limit — share images removed from this deployment.");
  }
  try {
    const v = JSON.parse(fs.readFileSync(path.join(DIST, "version.json"), "utf8"));
    write("version.json", JSON.stringify({ ...v, files, maxFiles: MAX_FILES, archivedJobs: ARCHIVED_PAGES.jobs.size, archivedUpdates: ARCHIVED_PAGES.updates.size }) + "\n");
  } catch { /* version.json is informational */ }
  console.log(`Files: ${files} of ${MAX_FILES} allowed by Cloudflare Pages${files > MAX_FILES * 0.9 ? " — near the limit" : ""}${process.env.CF_PAGES ? "" : " (share images are added only in the Cloudflare build)"}.`);
  console.log(`Built: home + ${jobs.length} jobs + ${cats.length} categories + ${guides.length} guides + ${Object.keys(pages).length} pages + 404/sitemap/feed -> dist/`);
}

// `node build.js` builds the site; tests require() the pure helpers without building anything.
if (require.main === module) main();
module.exports = {ROUTES, QUALS, STATES, orgKey, strength, isGulf, parseSalary, qualsOf, shortTitle, jobLd, localityOf, ctaOf, statusOf, statesOf, orderRedirects, isDynamicRedirect, fitToBudget, hasHiPage, seoTitle, placeOf, faqsBase, prepTipList, faqsFor, eligibilityProse, salaryProse, payLevelOf, ageCutoff, employmentTypeOf, jobLocationLd, jobPlaces, isWalkin, buildJob, jobFeeds };
