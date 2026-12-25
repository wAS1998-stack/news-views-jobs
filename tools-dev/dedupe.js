#!/usr/bin/env node
/**
 * dedupe.js — find job pages that are the same recruitment twice and merge them, by the STRICT rule only:
 *   the same official notification PDF (identical URL) AND the same total_vacancies,
 * and, as a safety net, organisations that plainly belong together and post names that overlap (one PDF can be a
 * district's combined notice for unrelated single posts; one wrong extraction can attach another body's PDF);
 * or L.strongTwin (lib.js): the same count of 30+ and the same last date, related bodies, overlapping posts.
 *
 *   node tools-dev/dedupe.js           list the pairs (nothing is written)
 *   node tools-dev/dedupe.js --write   merge them: keep the OLDER id, copy fields it lacks from the newer one, drop the
 *                                      newer record and add [newer -> older] 301s to data/redirects.json (English and
 *                                      Hindi pages), the format the build already reads. No page is removed without a
 *                                      redirect; a retired id is never re-added (fetch-jobs.js / watch.js read the file).
 * Check every printed pair by eye before committing the result.
 */
const fs = require("fs");
const path = require("path");
const L = require("../lib.js");

const ROOT = path.join(__dirname, "..");
const write = process.argv.includes("--write");

// Fields never copied across: identity, the page's own wording and per-record bookkeeping.
const KEEP_OWN = new Set(["id", "title", "published", "hi", "summary", "summary_hindi", "overview", "faq", "via", "state_hint",
  "apply_checked", "apply_tries", "apply_link_prev", "apply_src", "links_checked", "faq_search_at", "faq_search"]);
const ORG_GENERIC = new Set("india indian national state central government govt department office institute institution university college school limited board commission council corporation authority society research district centre center ministry public service services bank pune delhi mumbai".split(" "));
const orgWords = (j) => new Set(`${j.organization || ""} ${j.org_short || ""}`.toLowerCase().replace(/\(.*?\)/g, " ").split(/[^a-z]+/).filter((w) => w.length >= 4 && !ORG_GENERIC.has(w)));
const orgsRelated = (a, b) => L.sameOrg(a, b) || [...orgWords(a)].some((w) => orgWords(b).has(w));
const SEEN = (() => { try { return new Set((JSON.parse(fs.readFileSync(path.join(ROOT, "data", "gsc.json"), "utf8")).searchPages || []).map((p) => (/^\/jobs\/([^/]+)\//.exec(typeof p === "string" ? p : p.page || p[0] || "") || [])[1]).filter(Boolean)); } catch { return new Set(); } })();
const isPdf = (u) => /\.pdf(\?|#|$)/i.test(String(u || ""));
const empty = (v) => v == null || v === "" || (Array.isArray(v) && !v.length);

function findPairs(jobs) {
  const groups = new Map();
  jobs.forEach((j, i) => {
    if (!isPdf(j.official_notification) || !(Number(j.total_vacancies) > 0)) return;
    const k = `${String(j.official_notification).trim()}|${Number(j.total_vacancies)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ j, i });
  });
  const pairs = [], doubtful = [];
  for (const [key, g] of groups) {
    if (g.length < 2) continue;
    // older first: earlier published date; on the same date the record further down jobs.json (newest-first) is older
    // (a page Google already shows is kept before one it does not)
    g.sort((a, b) => SEEN.has(b.j.id) - SEEN.has(a.j.id) || ((a, b) => String(a.j.published || "").localeCompare(String(b.j.published || "")) || b.i - a.i));
    const keep = g[0].j;
    for (const { j: newer } of g.slice(1)) {
      const why = !orgsRelated(keep, newer) ? "different organisations" : !(Number(newer.total_vacancies) >= 100) && !L.postsOverlap(keep.post_name, newer.post_name, { any: true }) ? "different posts" : "";
      (why ? doubtful : pairs).push({ key, older: keep, newer, why });
    }
  }
  // the same recruitment without the same PDF address: lib.js strongTwin (count + dates + body + posts, or one file name)
  const listed = new Set(pairs.map((p) => p.newer.id)), byKey = new Map();
  jobs.forEach((j, i) => { for (const k of [Number(j.total_vacancies) >= 30 ? `n${j.total_vacancies}` : "", L.noticeFile(j.official_notification)]) if (k) { if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push({ j, i }); } });
  for (const [key, g] of byKey) {
    if (g.length < 2) continue;
    g.sort((a, b) => SEEN.has(b.j.id) - SEEN.has(a.j.id) || (String(a.j.published || "").localeCompare(String(b.j.published || "")) || b.i - a.i));
    for (let n = 1; n < g.length; n++) {
      if (listed.has(g[n].j.id)) continue;
      const older = g.slice(0, n).find((x) => !listed.has(x.j.id) && L.strongTwin(x.j, g[n].j));
      if (older) { pairs.push({ key, older: older.j, newer: g[n].j, why: "" }); listed.add(g[n].j.id); }
    }
  }
  return { pairs, doubtful };
}

function main() {
  const jobs = L.loadJobs();
  const { pairs, doubtful } = findPairs(jobs);
  for (const p of pairs) {
    const conflicts = ["application_end", "application_start", "total_vacancies"].filter((k) => !empty(p.older[k]) && !empty(p.newer[k]) && String(p.older[k]) !== String(p.newer[k]));
    console.log(`TWIN  ${p.newer.id} -> ${p.older.id}\n      newer: ${p.newer.title} (${p.newer.published}, last date ${p.newer.application_end || "?"})\n      older: ${p.older.title} (${p.older.published}, last date ${p.older.application_end || "?"})` +
      (conflicts.length ? `\n      differs: ${conflicts.map((k) => `${k} ${p.older[k]} (kept) vs ${p.newer[k]}`).join("; ")}` : ""));
  }
  for (const p of doubtful) console.log(`SKIP  ${p.newer.id} / ${p.older.id}: same PDF and count but ${p.why} — not merged\n      ${p.newer.title}\n      ${p.older.title}`);
  console.log(`${pairs.length} twin pair(s), ${doubtful.length} skipped as not clearly the same recruitment.`);
  if (!write || !pairs.length) { if (pairs.length) console.log("Dry run: add --write to merge."); return; }

  const drop = new Set();
  const rules = [];
  for (const { older, newer } of pairs) {
    if (drop.has(older.id)) continue;   // never merge into a record that is itself being retired
    for (const [k, v] of Object.entries(newer)) if (!KEEP_OWN.has(k) && empty(older[k]) && !empty(v)) older[k] = v;
    // a notice that says "deadline extended" gives the date; two readings of one notice keep the older record's
    if (/\bextend(ed|s)?\b|\bextension\b/i.test(newer.title) && String(newer.application_end || "") > String(older.application_end || "")) older.application_end = newer.application_end;
    drop.add(newer.id);
    rules.push([`/jobs/${newer.id}/`, `/jobs/${older.id}/`], [`/hi/jobs/${newer.id}/`, `/hi/jobs/${older.id}/`]);
  }
  const kept = jobs.filter((j) => !drop.has(j.id));
  L.saveJobs(kept);
  L.addRedirects(rules);
  console.log(`Merged ${drop.size} newer record(s) into their older twin; ${kept.length} jobs left; redirects added.`);
}

module.exports = { findPairs, orgsRelated };
if (require.main === module) main();
