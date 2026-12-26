#!/usr/bin/env node
"use strict";
/* Keeps the photo and signature size pages (formspecs.js) true without anyone's work and without AI:
     new bulletins   once a day it looks at the exam's own website (`site` in formspecs.js) for a newer information bulletin,
                     reads it and compares every size limit in it with the bulletin our page was written from. Same limits, or a
                     changed one that is clear: the page moves to the new bulletin by itself. Anything unclear: the page says
                     that a new bulletin is out, links it and asks to compare.
     old sources     once a week it opens every official document a page names. A document that is gone (404 three weeks in a
                     row) is no longer linked; one whose limits changed is reported.
   Everything it knows is in data/form-watch.json; formspecs.js `applyWatch` puts it on the pages. A finding stays until
   someone types the new document into formspecs.js (then it is dropped). Runs in update-jobs.yml. */
const fs = require("fs"), path = require("path");
const L = require("./lib.js"), { SPECS, keyOf } = require("./formspecs.js");
const FILE = path.join(__dirname, "data", "form-watch.json");
const SITE = (L.CONFIG.url || "https://news-views.in").replace(/\/$/, "");

/* ---- reading ---- */
let pdfParse = null;
try { pdfParse = require("pdf-parse/lib/pdf-parse.js"); } catch { /* installed by the workflow */ }
async function get(url) {
  const errs = [];
  for (const [u, h, ms] of [[url, L.HDRS, 20000], [`${SITE}/api/relay?url=${encodeURIComponent(url)}`, { ...L.HDRS, ...L.relayKeyFor(`${SITE}/api/relay`) }, 25000]]) {
    try {
      const r = await fetch(u, { headers: h, signal: AbortSignal.timeout(ms), redirect: "follow" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const b = Buffer.from(await r.arrayBuffer());
      if (b.length < 300) throw new Error("empty");
      return b;
    } catch (e) { errs.push(String((e.cause && e.cause.code) || e.message).slice(0, 60)); }
  }
  const err = new Error(errs.join(" | ")); err.gone = /^HTTP (404|410)/.test(errs[0]);          // the site itself says so, not the relay
  throw err;
}
async function read(url) {
  const b = await get(url);
  if (b.subarray(0, 5).toString("latin1") !== "%PDF-") { if (/\.pdf(\?|$)/i.test(url)) throw new Error("a page instead of the PDF"); return L.stripTags(b.toString("utf8")); }
  if (!pdfParse) throw new Error("no PDF reader");
  return (await pdfParse(b)).text;
}

/* ---- size limits in a text ---- */
const KEYS = [["cert", /certificate|marks[- ]?sheet|\bpdf\b/g], ["id", /id[- ]proof|identity proof|photo identity|identity document/g], ["thumb", /thumb|finger/g], ["sign", /signature/g], ["photo", /photo(?:graph)?/g], ["decl", /declaration/g]];
const NEAR = /photo|sign|thumb|finger|image|scan|upload|certificate|jpe?g|document|declaration/;
const norm = (t) => String(t).toLowerCase().replace(/ /g, " ").replace(/k\.\s?b\.?|kilo\s?bytes?|kbs\b/g, "kb").replace(/[‐-―−]/g, "-").replace(/\s+/g, " ");
/** [{ v: "10-200", k: "photo" }, …]: KB ranges and maxima with the file they belong to (the last one named before them), and sizes in cm and pixels. */
function limits(text) {
  const t = norm(text), out = [];
  const put = (v, i) => {
    if (!NEAR.test(t.slice(Math.max(0, i - 260), i + 200))) return;
    const before = t.slice(Math.max(0, i - 260), i); let k = "", at = -1;
    for (const [key, re] of KEYS) for (const m of before.matchAll(re)) if (m.index > at) { at = m.index; k = key; }
    if (!out.some((o) => o.v === v && o.k === k)) out.push({ v, k });
  };
  for (const m of t.matchAll(/(\d{1,3}) ?(?:kb)? ?(?:to|-|and|upto|up to|&|kb) ?(?:maximum|max\.?|upto|up to)? ?(\d{2,4}) ?kb/g)) if (+m[1] < +m[2]) put(`${+m[1]}-${+m[2]}`, m.index);
  for (const m of t.matchAll(/(?:max(?:imum)?|exceed(?:ing)?|more than|less than|upto|up to|within|below|under)[^0-9]{0,40}(\d{2,4}) ?kb/g)) put(`-${+m[1]}`, m.index);
  for (const m of t.matchAll(/(\d{1,2}(?:\.\d{1,2})?) ?(?:cms?)?\.? ?(?:\([^)]{1,12}\))? ?(?:x|×|\*|by) ?(\d{1,2}(?:\.\d{1,2})?) ?cm/g)) put(`${+m[1]}x${+m[2]}cm`, m.index);
  for (const m of t.matchAll(/(\d{2,4}) ?(?:px|pixels?)? ?(?:\([^)]{1,12}\))? ?(?:x|×|\*|by) ?(\d{2,4}) ?(?:\([^)]{1,12}\))? ?(?:px|pixel)/g)) put(`${+m[1]}x${+m[2]}px`, m.index);
  return out;
}
const values = (L) => [...new Set(L.map((o) => o.v))].sort();
const range = (f) => `${f.min || ""}-${f.max}`;
/** What a newer document means for a form. { same } or { set: { sign: [10, 50] } } or { unsure: ["sign"] }. */
function compare(files, was, now) {
  const all = (q) => values(q).join(), of = (q, k) => values(q.filter((o) => o.k === k && /^\d*-\d+$/.test(o.v))), sizes = (q) => values(q).filter((v) => /cm|px/.test(v)).join();
  if (!now.length) return { unsure: ["all"] };
  if (all(was) === all(now)) return { same: true };
  const set = {}, unsure = [], mine = files.filter((q) => q.max && !q.live), keys = [...new Set(mine.map(keyOf))];
  for (const f of mine) {
    const k = keyOf(f), before = of(was, k), after = of(now, k), full = after.filter((v) => /^\d+-/.test(v));
    const added = after.filter((v) => v !== range(f) && !before.includes(v) && !keys.some((q) => q !== k && of(now, q).includes(v)));   // a limit of the next file named close by is no news
    if (after.includes(range(f)) && !added.length) continue;                                       // still there, and nothing new beside it
    if (!after.includes(range(f)) && full.length === 1) set[k] = full[0].split("-").map(Number); else unsure.push(k);
  }
  if (sizes(was) !== sizes(now)) unsure.push("pixels or cm");
  return unsure.length ? { unsure } : Object.keys(set).length ? { set } : { same: true };
}

/* ---- the exam's own list of documents ---- */
/** Newest information bulletin on a page: { u, n, d: "2027-02-09" } or null. The date is in the address (…/uploads/2027/02/20270209…). */
function newest(html, base, re = /information bulletin/i) {
  const out = [];
  for (const m of String(html).matchAll(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const n = L.stripTags(m[2]).replace(/\s+/g, " ").trim(); let u; try { u = new URL(L.decodeEntities(m[1]), base).href; } catch { continue; }
    if (!re.test(n) || !/\.pdf(\?|$)/i.test(u) || !/^https:\/\/[^/]+\.(gov|nic|ac)\.in\//.test(u)) continue;
    const s = /\/uploads\/(20\d\d)\/(\d\d)\/(\d{8})?/.exec(u) || /_(20\d\d)(\d\d)(\d\d)/.exec(u); if (!s) continue;
    const full = s[3] && s[3].length === 8 && s[3].startsWith(s[1] + s[2]) ? `${s[1]}-${s[2]}-${s[3].slice(6)}` : `${s[1]}-${s[2]}-01`;
    out.push({ u, n: n.slice(0, 120), d: full });
  }
  return out.sort((a, b) => (a.d < b.d ? 1 : -1))[0] || null;
}

const load = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } };
const each = async (list, fn) => { const q = [...list]; await Promise.all(Array.from({ length: 8 }, async () => { for (let x; (x = q.shift()); ) await fn(x); })); };
async function main({ exams = SPECS, today = L.todayIST(), readDoc = read, readPage = async (u) => (await get(u)).toString("utf8"), state = load(), force = process.argv.includes("--all"), save = true } = {}) {
  const S = { pages: "", docs: "", src: {}, new: {}, log: [], ...state }, log = [], hits = [], write = () => save && fs.writeFileSync(FILE, JSON.stringify(S, null, 1) + "\n");
  const weekly = force || !S.docs || (Date.parse(today) - Date.parse(S.docs)) / 864e5 >= 7, daily = force || S.pages !== today;
  for (const [id, n] of Object.entries(S.new)) { const e = exams.find((x) => x.id === id); if (!e || (n.changed ? n.d <= e.on : n.u === e.src.u || n.d <= (e.src.d || ""))) delete S.new[id]; }   // typed in since
  for (const id of Object.keys(S.src)) { const e = exams.find((x) => x.id === id); if (!e || S.src[id].u !== e.src.u) delete S.src[id]; }
  if (weekly) S.docs = today;
  if (daily) S.pages = today;
  write();                                                                                        // a run that is cut off is not repeated every half hour
  const found = (e, n) => { S.new[e.id] = n; hits.push(e.slug); log.push(`${e.id}: ${n.changed ? "document changed" : "new bulletin of " + n.d}: ${JSON.stringify({ same: n.same, set: n.set, unsure: n.unsure })}`); };
  if (weekly) await each(exams, async (e) => {
    const r = S.src[e.id] || (S.src[e.id] = { u: e.src.u, gone: 0 });
    try {
      const has = limits(await readDoc(e.src.u)), was = r.has;
      Object.assign(r, { has, ok: today, gone: 0 }); delete r.err;
      if (was && values(was).join() !== values(has).join()) found(e, { u: e.src.u, n: "", d: today, seen: today, changed: true, ...compare(e.files, was, has) });
    } catch (x) { r.err = x.message.slice(0, 120); r.gone = x.gone ? (r.gone || 0) + 1 : 0; if (r.gone >= 3) log.push(`${e.id}: the official document is gone (${r.gone} weeks)`); }
  });
  if (daily) await each(exams.filter((e) => e.site), async (e) => {
    const known = S.new[e.id];
    try {
      const n = newest(await readPage(e.site), e.site, e.siteRe);
      if (!n || n.u === e.src.u || n.d <= (e.src.d || "") || (known && known.u === n.u && !(known.tries < 5))) return;
      const r = S.src[e.id] || (S.src[e.id] = { u: e.src.u, gone: 0 });
      let res;
      try { r.has = r.has || limits(await readDoc(e.src.u)); res = compare(e.files, r.has, limits(await readDoc(n.u))); }
      catch (x) { res = { unsure: ["all"], tries: ((known && known.u === n.u && known.tries) || 0) + 1, err: x.message.slice(0, 120) }; }      // asked again tomorrow
      found(e, { ...n, seen: (known && known.u === n.u && known.seen) || today, ...res });
    } catch (x) { log.push(`${e.id}: ${e.site} not read (${x.message.slice(0, 80)})`); }
  });
  if (log.length) S.log = [...log.map((s) => `${today} ${s}`), ...S.log].slice(0, 40);
  write();
  if (save) {
    if (hits.length) { const site = (L.CONFIG.url || "https://news-views.in").replace(/\/$/, ""); fs.appendFileSync(path.join(L.ROOT, "data", "new-urls.txt"), [...new Set([...hits, "exam-photo-signature-size"])].flatMap((s) => [`${site}/tools/${s}/`, `${site}/hi/tools/${s}/`]).join("\n") + "\n"); }   // published and announced with the next build
    console.log(`forms: ${log.length ? log.join("; ") : "nothing new"} (${Object.values(S.src).filter((r) => r.ok).length} of ${exams.length} documents read)`);
  }
  return S;
}
module.exports = { limits, values, compare, newest, main };
if (require.main === module) main().catch((e) => { console.log("forms: " + (e.stack || e.message)); });      // never stops the workflow
