#!/usr/bin/env node
/**
 * watch.js — the official-source watcher.
 *
 * Aggregator feeds lag the real sources. This script checks the official
 * websites of central recruiters and every state's PSC / staff selection /
 * police boards (data/sources-official.json) on every run, spots notice links
 * that were not there last time, and publishes them straight from the
 * official document:
 *
 *   new link → keep only recruitment / admit card / answer key / result notices
 *            → read the official page or PDF → AI extracts the facts (grounded)
 *            → de-duplicate against everything already on the site
 *            → new job page or update page, marked "verified from the official website"
 *
 * The first time a source is seen, its current links are recorded as a
 * baseline and nothing is published (no flood of old notices).
 * Per-source health is written to data/last-run.json → watch.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const L = require("./lib.js");
const F = require("./fetch-jobs.js");

const ROOT = __dirname;
const SRC = path.join(ROOT, "data", "sources-official.json");
const STATE = path.join(ROOT, "data", "watch-state.json");
// Job pages retired on purpose (merged duplicates, notices that were not recruitments) must not come back.
const RETIRED = new Set((() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "redirects.json"), "utf8")).map((r) => (/^\/jobs\/([^/]+)\/$/.exec(r[0]) || [])[1]).filter(Boolean); } catch { return []; } })());
const UPDATES = path.join(ROOT, "data", "updates.json");
const NEWURLS = path.join(ROOT, "data", "new-urls.txt");
const SITE_URL = (L.CONFIG.url || "https://news-views.in").replace(/\/$/, "");
const MAX_PUBLISH = Number(process.env.WATCH_MAX || L.CONFIG.maxWatchPerRun || 25);
const CONCURRENCY = 8;
const today = () => L.todayIST();   // Indian date

const KEEP = /recruit|vacanc|advertis|\badvt\b|notification|\bnoti\b|category no|cat\.? ?no|\bposts?\b|engagement|walk[- ]?in|admit card|hall ?ticket|call letter|e-?admit|result|merit list|rank ?list|short ?list|select(ed|ion) list|provisional list|final list|score ?card|marks|cut[- ]?off|answer key|answer sheet|exam(ination)? (date|schedule|notice|calendar|city)|time ?table|interview|document verification|\bdv\b|written (test|exam)|\bcbt\b|online application|apply online|assistant|officer|teacher|lecturer|professor|constable|clerk|engineer|inspector|nurse|technician|driver|steno|typist|peon|guard|accountant|pharmacist|librarian|भर्ती|विज्ञापन|विज्ञप्ति|परिणाम|प्रवेश पत्र|उत्तर कुंजी|परीक्षा|रिक्ति|साक्षात्कार|मेरिट/i;
const LATER_STAGE = /\b(selection panel|panel of selected|select(ed|ion) list|scrutiny list|eligible (and|&) not eligible|provisionally selected|extension of (the )?(last |application |closing )?date|date[^.]{0,40}(has been|is|are) (extended|modified)|limited departmental|departmental (competitive )?exam)/i;
const DROP = /procedure|guideline|instruction|how to|steps to|user manual|\bhelp\b|scheme of exam|syllabus|exam pattern|calendar of|annual (exam )?calendar|citizen charter|organi[sz]ation chart|who.?s who|\bmission\b|\bvision\b|about us|act and rules|service rules|bye-?laws|office order|\bmeetings?\b|\bminutes\b|newsletter|magazine|tender|quotation|auction|e-?procurement|\brti\b|annual report|budget|press release|gallery|photo|video|holiday|transfer|posting order|promotion order|seniority|pension|salary slip|court case|judgment|archive|old (notices|results)|sitemap|log ?in|sign ?in|register here|contact|disclaimer|screen reader|skip to|privacy|copyright|feedback|grievance|faq|help ?desk|home ?page|click here$|^more$|^view all|^read more|^download$|^new$/i;

const hash = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);
const norm = (u) => String(u || "").replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();

/* ---- read a page or PDF (PDF text via pdf-parse when installed) ---- */
let pdfParse = null;
try { pdfParse = require("pdf-parse/lib/pdf-parse.js"); } catch { /* optional */ }
async function readDoc(url) {
  try {
    const r = await fetch(url, { headers: L.HDRS, signal: AbortSignal.timeout(25000), redirect: "follow" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const type = r.headers.get("content-type") || "";
    if (/pdf/i.test(type) || /\.pdf(\?|$)/i.test(url)) {
      const buf = Buffer.from(await r.arrayBuffer());
      if (!pdfParse || buf.length > 15e6) return { text: "", cands: [], pdf: true };
      const d = await pdfParse(buf, { max: 6 }).catch(() => null);
      return { text: d ? String(d.text).replace(/\s+/g, " ").slice(0, 9000) : "", cands: [], pdf: true };
    }
    const html = await r.text();
    return { text: L.stripTags(html).slice(0, 8000), cands: anchors(html, r.url || url).slice(0, 30).map((a) => ({ url: a.url, text: a.text, pdf: /\.pdf(\?|$)/i.test(a.url) })), pdf: false };
  } catch (e) {
    const msg = (e.cause && (e.cause.code || e.cause.message)) || e.message;
    if (L.CHAIN_ERR.test(String(msg))) {   // incomplete certificate chain: fetch the issuer and retry, verified
      try {
        const r = await L.fetchWithAIA(url, 25000);
        if (/pdf/i.test(r.type) || /\.pdf(\?|$)/i.test(url)) {
          const d = pdfParse ? await pdfParse(r.buffer, { max: 6 }).catch(() => null) : null;
          return { text: d ? String(d.text).replace(/\s+/g, " ").slice(0, 9000) : "", cands: [], pdf: true };
        }
        const html = r.buffer.toString("utf8");
        return { text: L.stripTags(html).slice(0, 8000), cands: anchors(html, r.url).slice(0, 30).map((a) => ({ url: a.url, text: a.text, pdf: /\.pdf(\?|$)/i.test(a.url) })), pdf: false };
      } catch { /* fall through */ }
    }
    try { const { text, url: u } = await L.fetchText(url, 20000); return { text: L.stripTags(text).slice(0, 8000), cands: anchors(text, u).slice(0, 30), pdf: false }; }
    catch { return { text: "", cands: [], pdf: false, error: e.message }; }
  }
}

function anchors(html, base) {
  const out = [];
  const re = /<a\b[^>]*href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    let href = L.decodeEntities(m[1]).trim();
    if (/^(javascript|mailto|tel):/i.test(href)) continue;
    try { href = new URL(href, base).href; } catch { continue; }
    let text = L.stripTags(m[2]).replace(/\s+/g, " ").trim();
    if (text.length < 8) { const t = m[0].match(/title\s*=\s*["']([^"']+)["']/i); if (t) text = L.decodeEntities(t[1]).trim(); }
    out.push({ url: href, text: text.slice(0, 250) });
  }
  return out;
}

/* JavaScript-only sites (SSC) list their notices through a JSON API. A source may name it:
   "api": { "url": "...", "items": "data", "text": "headline", "link": "https://host/{attachments.0.path}" }
   The answer is turned into plain <a> links so the normal notice filter applies. In a {placeholder},
   backslashes become "/" and each path segment is URL-encoded. Items whose placeholder is empty are skipped. */
function apiToHtml(raw, spec) {
  let j; try { j = JSON.parse(raw); } catch { return ""; }
  const get = (o, p) => String(p).split(".").reduce((x, k) => (x == null ? x : x[k]), o);
  const items = get(j, spec.items || "data");
  if (!Array.isArray(items)) return "";
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  return items.map((it) => {
    const text = String(get(it, spec.text || "headline") || "").replace(/\s+/g, " ").trim();
    let empty = false;
    const href = String(spec.link).replace(/\{([^}]+)\}/g, (_, p) => {
      const v = get(it, p);
      if (v == null || v === "") { empty = true; return ""; }
      return String(v).replace(/\\/g, "/").split("/").map((seg) => encodeURIComponent(seg)).join("/");
    });
    return text && !empty ? `<a href="${esc(href)}">${esc(text)}</a>` : "";
  }).join("\n");
}

/* A notice link points at ONE document: a file, or text that names something specific
   (a number, a year, an advertisement no., or a descriptive phrase). Section pages such as
   "Notifications", "Interviews", "Answer Keys" are navigation, never publish them. */
function isSpecific(a) {
  const text = a.text.trim(), words = text.split(/\s+/).length;
  const file = /\.(pdf|docx?|xlsx?|jpe?g|png)(\?|$)/i.test(a.url);
  let pathDigits = false; try { pathDigits = /\d/.test(new URL(a.url).pathname + new URL(a.url).search); } catch {}
  const textSpecific = /\d/.test(text) || words >= 6;
  if (file) return words >= 3 || /\d/.test(text);
  return textSpecific && (pathDigits || words >= 6);
}
function noticeLinks(html, base) {
  const seen = new Set(), out = [];
  for (const a of anchors(html, base)) {
    const blob = `${a.text} ${decodeURIComponent(a.url).replace(/[_\-/.]+/g, " ")}`;
    if (a.text.length < 8 || !KEEP.test(blob) || DROP.test(a.text) || L.OFF_TOPIC.test(a.text) || L.NON_GOVT.test(a.text)) continue;
    if (!isSpecific(a)) continue;   // menu / section links ("Notifications", "Results") are not notices
    const k = hash(norm(a.url) + "|" + a.text.toLowerCase().slice(0, 80));
    if (seen.has(k)) continue; seen.add(k);
    out.push({ ...a, key: k });
  }
  return out;
}

async function pool(items, n, fn) {
  const res = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k], k); } }));
  return res;
}

/* ---- AI: turn one official notice into a job or an update ---- */
function candList(c) { return c.length ? c.map((x, i) => `${i + 1}. ${x.url}${x.text ? "  (" + x.text + ")" : ""}`).join("\n") : "(none)"; }
async function extractJob(src, link, doc) {
  // facts only, within the daily AI budget (lib.js); see fetch-jobs.js aiExtract
  const prompt = `This is an official recruitment notice on the website of ${src.name} (${src.state}). Extract its facts. Return ONLY a JSON object, null where the notice does not say — never invent numbers, dates or fees. Keys: ` +
    `headline (a clear English headline like "UPPSC Lecturer Recruitment 2026 – 120 Posts": organisation short name, post, year, number of posts if stated), ` +
    `is_recruitment (true only if it invites applications for posts from the public; false for results, selection panels / select lists, eligible or scrutiny lists, date-extension notices, departmental exams for serving staff, admit cards, corrigenda, schedules, tenders), ` +
    `is_specific_notice (true only if the text is ONE specific notice; false for a listing, index or section page), ` +
    `advt_no, organization (full name), org_short, post_name, total_vacancies (number), qualification (short), age_min (number), age_max (number), ` +
    `application_start, application_end, exam_date (YYYY-MM-DD), fee (short), salary (short), location, ` +
    `apply_link (the official online application page, copied ONLY from CANDIDATE LINKS, or null), ` +
    `summary (2 factual sentences), selection_process (array), how_to_apply (array of 3-5 short steps in the way the notice says to apply).\n\n` +
    `LINK TEXT: ${link.text}\nNOTICE URL: ${link.url}\n\nCANDIDATE LINKS:\n${candList((doc.cands || []).slice(0, 10))}\n\nNOTICE TEXT:\n${doc.text ? String(doc.text).slice(0, 4000) : "(text not readable — use the link text only and leave unknown fields null)"}`;
  return L.parseJson(await L.askAI(prompt, { maxTokens: 900, essential: true, purpose: "watch-job" }));
}
async function extractUpdate(src, link, doc, kind) {
  const label = { "admit-card": "admit card / hall ticket", result: "result / merit or selection list / cut-off", "answer-key": "answer key", "exam-date": "exam date / schedule / interview" }[kind];
  const prompt = `This is an official ${label} notice on the website of ${src.name} (${src.state}). Use ONLY the notice text; never invent dates or numbers. ` +
    `Return ONLY a JSON object: is_specific_notice (true only if the text is ONE specific ${label} notice for a named exam or post; false for listing, index or section pages and general instructions), ` +
    `headline (clear English headline like "UPSSSC Junior Assistant Result 2026 Out": organisation short name, exam/post, type, year), ` +
    `organization, org_short, exam_name, event_date (YYYY-MM-DD or null), summary (2-3 factual sentences: what was released, for which exam/post, where to check), ` +
    `steps (array of 3-5 short steps to download/check it on ${new URL(link.url).host}), details (array of 1-2 short paragraphs on what happens next).\n\n` +
    `LINK TEXT: ${link.text}\nNOTICE URL: ${link.url}\n\nNOTICE TEXT:\n${doc.text ? String(doc.text).slice(0, 2500) : "(text not readable — use the link text only)"}`;
  return L.parseJson(await L.askAI(prompt, { maxTokens: 700, essential: true, purpose: "watch-update" }));
}

/** Does the text name only years from two or more years ago ("Cut-off Marks (01/2018)", "Advt. No. 05/2024")? */
// every year named is before this year (and none is this year or next): the notice belongs to an earlier advertisement
function prevYearOnly(text, thisYear = Number(today().slice(0, 4))) {
  const years = (String(text || "").match(/\b(20\d{2})\b/g) || []).map(Number);
  return years.length > 0 && Math.max(...years) < thisYear;
}

function oldYear(text, thisYear = Number(today().slice(0, 4))) {
  const t = String(text || "");
  const years = (t.match(/\b(20\d{2})\b/g) || []).map(Number)
    .concat((t.match(/\/(\d{2})\b(?!\/)/g) || []).map((x) => 2000 + Number(x.slice(1))).filter((y) => y >= 2010 && y <= thisYear + 1));
  return years.length > 0 && Math.max(...years) < thisYear - 1;
}

async function main() {
  const sources = JSON.parse(fs.readFileSync(SRC, "utf8")).sources || [];
  let state = {}; try { state = JSON.parse(fs.readFileSync(STATE, "utf8")); } catch {}
  let jobs = [], updates = [];
  // without the stored jobs there is nothing to compare new notices with (and saving would be refused): stop here
  try { jobs = L.loadJobs(); } catch (e) { console.log("Watch: cannot read the jobs: " + e.message); return; }
  try { updates = JSON.parse(fs.readFileSync(UPDATES, "utf8")); } catch {}
  const archived = L.readUpdatesArchive();               // older updates (pages still live): never published twice
  const retiredUpd = L.retiredUpdateIds();
  console.log(`Watch: ${sources.length} official sources | AI ${L.AI_LABEL} | pdf ${pdfParse ? "on" : "off"} | max publish ${MAX_PUBLISH}`);

  // 1) scan every source
  const health = {}, fresh = [];
  const runNo = (state._run = (state._run || 0) + 1);
  await pool(sources, CONCURRENCY, async (s) => {
    const st = state[s.id] || (state[s.id] = { seen: [], fails: 0 });
    // Sources failing for a long time are retried every 6th run only, so blocked sites don't slow every run.
    if ((st.fails || 0) >= 6 && runNo % 6) { health[s.id] = `paused (fails ${st.fails}${st.blocked ? ", geo-blocked" : ""}${st.lastErr ? "; last: " + st.lastErr.slice(0, 90) : ""})`; return; }
    try {
      const { text, url, via } = await L.fetchText(s.api ? s.api.url : s.url, 12000, { skipDirect: !!st.blocked, proxyMs: 30000 });
      const prevVia = st.via; st.via = via;
      const links = noticeLinks(s.api ? apiToHtml(text, s.api) : text, url);
      if (!links.length) { st.fails = (st.fails || 0) + 1; st.lastErr = `${today()} 0 notice links via ${via}`; health[s.id] = `0 notice links (fails ${st.fails})`; return; }
      const seen = new Set(st.seen);
      let baseline = !st.seen.length;
      const nu = links.filter((l) => !seen.has(l.key));
      // A burst of "new" links means the page changed shape (redesign, different fetch route), not 15 new notices.
      // Record silently instead of publishing a flood of old items.
      const reason = !baseline && (nu.length > 10 || (prevVia && prevVia !== via && nu.length > 2) || (st.seen.length && nu.length > Math.max(4, st.seen.length * 0.6)))
        ? `re-baselined (${nu.length} new after ${prevVia && prevVia !== via ? "route change " + prevVia + "→" + via : "page change"})` : "";
      if (reason) baseline = true;
      st.seen = [...links.map((l) => l.key), ...st.seen.filter((k) => !links.some((l) => l.key === k))].slice(0, Math.max(600, links.length + 200));   // long notice boards (BSSC ~800 links) must fit whole
      st.fails = 0; st.lastOk = today(); delete st.lastErr;
      health[s.id] = (reason || (baseline ? `baseline ${links.length} links` : `${links.length} links, ${nu.length} new`)) + ` via ${via}`;
      if (!baseline) for (const l of nu) fresh.push({ src: s, link: l });
    } catch (e) {
      st.fails = (st.fails || 0) + 1;
      if (/^direct: .*(UND_ERR_CONNECT_TIMEOUT|ETIMEDOUT|ECONNRESET|timeout)/i.test(String(e.message))) st.blocked = true;   // drops non-Indian networks
      st.lastErr = `${today()} ${String(e.message).slice(0, 160)}`;   // why a paused source keeps failing (the weekly check reads it)
      health[s.id] = `error: ${String(e.message).slice(0, 120)} (fails ${st.fails})`;
    }
  });
  // links found earlier but not handled then (over the publish cap, or the AI / the notice was unreachable) go first
  const bySrc = Object.fromEntries(sources.map((x) => [x.id, x]));
  const retry = (state._retry || []).filter((r) => bySrc[r.src] && (r.tries || 0) < 3).map((r) => ({ src: bySrc[r.src], link: r.link, tries: r.tries || 0 }));
  fresh.unshift(...retry.filter((r) => !fresh.some((f) => f.link.key === r.link.key)));
  fs.writeFileSync(STATE, JSON.stringify(state) + "\n");
  console.log(`Watch: ${fresh.length} new official notice link(s) (${retry.length} retried).`);

  // 2) publish the new ones
  const existingUrls = new Set([...jobs.flatMap((j) => [j.official_notification, j.apply_link, j.source]), ...updates.concat(archived).flatMap((u) => [u.official_link, u.link, u.source])].filter(Boolean).map(norm));
  const fps = new Set([...jobs.map((j) => F.fingerprint(j.title)), ...updates.concat(archived).map((u) => F.fingerprint(u.title))]);
  const added = { jobs: [], updates: [] }, skipped = [];
  let upgraded = 0;   // feed updates given their official notice link
  let marked = 0;     // listed jobs marked cancelled / postponed by an official notice
  if (!L.AI) console.log("Watch: no AI key — new links recorded but not published.");
  const thisYear = new Date().getFullYear();
  const again = [];   // handled later: AI or fetch failed this time
  // A reading that failed because the AI refused the call (no credit, an outage) is not a try: the notice waits in the
  // queue until the AI answers again (three failed tries used to drop official notices after two hours of an outage).
  let aiFailed = L.aiHealth().failed;
  const tryCost = () => { const fault = L.aiHealth().failed > aiFailed || !!L.aiDown(); aiFailed = L.aiHealth().failed; return fault ? 0 : 1; };
  for (const item of (L.AI ? fresh : []).slice(0, MAX_PUBLISH)) {
    const { src, link } = item;
    if (existingUrls.has(norm(link.url))) { skipped.push("known url"); continue; }
    // Old notices re-surfacing on a homepage ("Cut-off Marks (01/2018)") are not news.
    if (oldYear(link.text, thisYear)) { skipped.push("old notice: " + link.text.slice(0, 50)); continue; }
    // a debarment list ("debare_notice_annexure.pdf": candidates barred from exams) is not a recruitment
    if (/\bdebar|debare_/i.test(`${link.text} ${link.url}`)) { skipped.push("debarment notice: " + link.text.slice(0, 50)); continue; }
    const kind = F.classify(link.text);
    const doc = await readDoc(link.url);
    if (kind === "job") {
      const o = await extractJob(src, link, doc);
      if (!o) { again.push({ src: src.id, link, tries: (item.tries || 0) + tryCost() }); skipped.push("AI unavailable, retry later: " + link.text.slice(0, 50)); continue; }
      // an extraction with "null"/"undefined" in the headline ("… – Null Posts") is cleaned, never published as is
      if (o.headline) o.headline = String(o.headline).replace(/\s*[–—-]?\s*\b(null|undefined|nan)\b(\s+posts?)?/gi, "").replace(/\s*[–—-]\s*0+\s+(posts?|vacanc(y|ies))\b/gi, "").replace(/\s{2,}/g, " ").replace(/\s*[–—-]\s*$/, "").trim();
      if (o.is_recruitment === false || o.is_specific_notice === false || !o.headline || !o.organization || !(o.summary && o.summary.length > 40)) { skipped.push("not a specific recruitment: " + link.text.slice(0, 50)); continue; }
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(o.application_end || "")) && o.application_end < today()) { skipped.push("already closed: " + o.headline); continue; }
      // a later-stage notice the model still called a recruitment (KVS "selection panel" and date-extension notices of
      // Dec 2026 became four thin job pages): no last date and no post count, and the text says what it really is
      if (!o.application_end && !(Number(o.total_vacancies) > 0) && LATER_STAGE.test(`${o.headline} ${o.summary}`)) { skipped.push("later-stage notice: " + link.text.slice(0, 50)); continue; }
      // a notice under an earlier year's advertisement ("Advt 01/2025" published in Dec 2026) with no last date and no
      // post count is a later stage of that recruitment (allotment, panel, schedule), not a new job
      if (!o.application_end && !(Number(o.total_vacancies) > 0) && prevYearOnly(`${o.headline} ${o.advt_no || ""}`)) { skipped.push("later stage of an earlier advertisement: " + link.text.slice(0, 50)); continue; }
      // A job page needs real substance: a post name AND (vacancies, a last date or an advertisement number).
      if (!o.post_name || !(Number(o.total_vacancies) > 0 || /^\d{4}-\d{2}-\d{2}$/.test(String(o.application_end || "")) || o.advt_no)) { skipped.push("too thin: " + link.text.slice(0, 50)); continue; }
      const title = L.cleanTitle(o.headline);
      if (L.OFF_TOPIC.test(title) || L.JUNK_TITLE.test(title) || L.OFF_TOPIC.test(`${o.post_name || ""} | ${o.organization || ""}`)) { skipped.push("off-topic: " + title); continue; }
      // the headline written after reading the notice says it is a list, panel or result of a recruitment that is over
      if (F.classify(title) !== "job") { skipped.push("later-stage notice: " + title); continue; }
      // an old notice re-surfacing (headline or advertisement number from two or more years ago) is not news, unless
      // its application window is still open
      if (oldYear(`${o.headline} ${o.advt_no || ""}`) && !(String(o.application_end || "") >= today())) { skipped.push("old notice: " + title); continue; }
      const fp = F.fingerprint(title);
      if (fps.has(fp)) { skipped.push("duplicate: " + title); continue; }
      // only the fields an extraction may set, in the right shapes (never via / careers_link / ids from the model)
      const job = L.aiJobFields(o);
      { const h = L.ibpsHosted(link.url, link.text, doc.text, job.application_end, jobs);   // a page IBPS hosts for another employer, whom it shows only as a logo
        if (h) {
          if (h.twin && /^(home|none)$/.test(L.linkKind(h.twin.apply_link, h.twin))) { h.twin.apply_link = link.url; h.twin.updated = today(); marked++; }   // its application form at last
          skipped.push(h.twin ? `registration page of ${h.twin.id}: ${title}` : `registration page whose employer is not named: ${title}`); continue;
        } }
      if (L.isNonGovt({ ...job, title })) { skipped.push("not a government employer: " + title); continue; }
      // Ids: the same rules as fetch-jobs.js — a retired id stays retired, the same recruitment again is skipped, a
      // DIFFERENT recruitment whose headline gives a taken id gets a distinguisher ("…-advt-11-2026").
      let id = F.cleanSlug(title);
      if (!id || RETIRED.has(id)) { skipped.push("id retired: " + id); continue; }
      const legacy = F.legacySlug(title);
      if (legacy !== id && RETIRED.has(legacy)) { skipped.push("old-style id retired: " + legacy); continue; }
      const oldHolder = legacy !== id && jobs.find((j) => j.id === legacy);
      if (oldHolder && (F.fingerprint(oldHolder.title) === fp || oldHolder.title.toLowerCase() === title.toLowerCase())) { skipped.push("already listed: " + legacy); continue; }
      const holder = jobs.find((j) => j.id === id);
      if (holder) {
        if (holder.title.toLowerCase() === title.toLowerCase() || F.sameRecruitment({ ...job, title }, holder)) { skipped.push("same recruitment as " + id); continue; }
        const nid = F.distinctId(id, job, new Set([...jobs.map((j) => j.id), ...RETIRED]));
        if (!nid) { skipped.push("id taken, no free variant: " + id); continue; }
        console.log(`   ~ id ${id} belongs to another recruitment (${holder.title}); saved as ${nid}`);
        id = nid;
      }
      const twin = L.isDuplicate({ ...job, title, published: today(), official_notification: doc.pdf ? link.url : (job.official_notification || link.url) }, jobs);
      if (twin) { skipped.push(`duplicate of ${twin.id}: ${title}`); continue; }
      const sameHostCands = doc.cands.filter((c) => c.url);
      Object.assign(job, {
        id, title, published: today(), via: "official", source: link.url, state_hint: src.state,
        official_notification: doc.pdf ? link.url : (job.official_notification || link.url),
        official_website: `${new URL(src.url).origin}/`,
        apply_link: (job.apply_link && sameHostCands.some((c) => norm(c.url) === norm(job.apply_link))) ? job.apply_link : `${new URL(src.url).origin}/`,
      });
      if (!job.location && src.state !== "Central") job.location = src.state;
      jobs.unshift(job); fps.add(fp); existingUrls.add(norm(link.url)); added.jobs.push(job);
      console.log(`   + [${src.name}] ${title}`);
    } else {
      const o = await extractUpdate(src, link, doc, kind);
      if (!o) { again.push({ src: src.id, link, tries: (item.tries || 0) + tryCost() }); skipped.push("AI unavailable, retry later: " + link.text.slice(0, 50)); continue; }
      if (o.is_specific_notice === false || !o.headline || !(o.exam_name && String(o.exam_name).trim()) || !(o.summary && o.summary.length > 40)) { skipped.push("not a specific notice: " + link.text.slice(0, 50)); continue; }
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(o.event_date || "")) && (Date.now() - new Date(o.event_date).getTime()) > 45 * 86400000) { skipped.push("old update: " + o.headline); continue; }
      const title = L.cleanTitle(o.headline);
      if (L.OFF_TOPIC.test(title) || L.JUNK_TITLE.test(title) || L.OFF_TOPIC.test(`${o.exam_name || ""} | ${o.organization || ""}`)) { skipped.push("off-topic: " + title); continue; }
      if (oldYear(`${o.headline} ${o.exam_name || ""}`) && !(String(o.event_date || "") >= today())) { skipped.push("old notice: " + title); continue; }
      const fp = F.fingerprint(title);
      if (fps.has(fp)) { skipped.push("duplicate: " + title); continue; }
      const twin = updates.find((x) => L.isDupUpdate({ title, type: kind, date: today(), official_link: link.url }, [x]));
      if (twin) {   // already on the site from a feed: give it the official link instead of a second page
        if (!twin.official_link || L.isBadOfficial(twin.link || "")) { twin.official_link = link.url; twin.link = link.url; upgraded++; }
        skipped.push("duplicate (same notice): " + title); continue;
      }
      const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
      if (!id || updates.some((u) => u.id === id) || archived.some((u) => u.id === id) || retiredUpd.has(id)) { skipped.push("id taken or retired: " + id); continue; }
      const u = {
        id, type: kind, title, organization: String(o.organization || src.name).trim(), org_short: String(o.org_short || src.name).trim().slice(0, 30),
        exam_name: o.exam_name || undefined, event_date: /^\d{4}-\d{2}-\d{2}$/.test(String(o.event_date || "")) ? o.event_date : undefined,
        date: today(), link: link.url, official_link: link.url, official_website: `${new URL(src.url).origin}/`, source: link.url, via: "official",
        summary: String(o.summary).trim(), summary_hi: o.summary_hi ? String(o.summary_hi).trim() : undefined,
        steps: L.strArr(o.steps, 7), details: L.strArr(o.details, 4), faq: L.faqArr(o.faq, 5), enriched: today(),
      };
      for (const k of Object.keys(u)) if (u[k] === undefined || (Array.isArray(u[k]) && !u[k].length)) delete u[k];
      updates.unshift(u); fps.add(fp); existingUrls.add(norm(link.url)); added.updates.push(u);
      // a cancellation / postponement of a listed recruitment marks that job too (red banner, no Apply button)
      { const m = L.matchNoticeStatus({ title, date: today() }, jobs); if (m && L.applyNoticeStatus(m.job, m.status, { title, date: today(), link: link.url, id })) { marked++; console.log(`   ! ${m.job.id} marked ${m.status}`); } }
      console.log(`   * [${src.name}] ${title}`);
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  // over the cap this run, or failed: keep for the next runs (at most 3 tries, 60 links)
  const over = (L.AI ? fresh.slice(MAX_PUBLISH) : []).map((f) => ({ src: f.src.id, link: f.link, tries: f.tries || 0 }));
  state._retry = [...again, ...over].slice(0, 60);
  fs.writeFileSync(STATE, JSON.stringify(state) + "\n");
  if (added.jobs.length || marked) L.saveJobs(jobs);
  // the newest 800 stay in updates.json, older ones move to data/updates-archive.json (pages kept, never dropped)
  if (added.updates.length || upgraded) { const r = L.saveUpdates(updates); if (r.archived) console.log(`Watch: moved ${r.archived} older update(s) to the archive.`); }
  if (added.jobs.length || added.updates.length) {
    fs.appendFileSync(NEWURLS, [...added.jobs.map((j) => `${SITE_URL}/jobs/${j.id}/`), ...added.updates.map((u) => `${SITE_URL}/updates/${u.id}/`)].join("\n") + "\n");
  }
  const ok = Object.values(health).filter((h) => !/^error|^0 notice|^paused/.test(h)).length;
  L.logRun("watch", { aiStatus: L.aiStatus(), sources: sources.length, healthy: ok, newLinks: fresh.length, publishedJobs: added.jobs.length, publishedUpdates: added.updates.length,
    skipped: skipped.slice(0, 30), sources_health: health, logLines: 40 });
  console.log(`Watch: ${ok}/${sources.length} sources healthy | published ${added.jobs.length} job(s), ${added.updates.length} update(s) | skipped ${skipped.length}`);
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { noticeLinks, anchors, apiToHtml, oldYear };
