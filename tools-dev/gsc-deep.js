#!/usr/bin/env node
/**
 * gsc-deep.js — on demand (inspect.yml, mode "deep"): where do our impressions and clicks really come from, and which
 * KINDS of page does Google accept into its index? Writes data/gsc-deep.json. Read-only: nothing is submitted.
 *  1. Search Console, last 120 days: by search appearance (Google for Jobs listing/details vs normal results), by page,
 *     by query, by page+query, by date, by device — plus Discover and Google News totals.
 *  2. URL Inspection of a spread of pages per section (tools, guides, states, organisations, exams, big/small jobs,
 *     updates), so decisions rest on what Google indexes, not on guesses.
 */
const fs = require("fs");
const path = require("path");
const G = require("../google.js");
const L = require("../lib.js");
const ROOT = path.join(__dirname, "..");
const SITE = "https://news-views.in";
const PROP = SITE + "/";
const DAYS = 120;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const day = (d) => d.toISOString().slice(0, 10);

(async () => {
  if (!G.loadKey()) { console.log("no key"); return; }
  const token = await G.getToken("https://www.googleapis.com/auth/webmasters.readonly");
  const end = new Date(Date.now() - 1 * 86400000), start = new Date(end.getTime() - (DAYS - 1) * 86400000);
  const H = { Authorization: `Bearer ${token}`, "content-type": "application/json" };
  const query = async (dimensions, extra = {}) => {
    const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(PROP)}/searchAnalytics/query`,
      { method: "POST", headers: H, body: JSON.stringify({ startDate: day(start), endDate: day(end), dimensions, rowLimit: 5000, dataState: "all", ...extra }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { error: `HTTP ${r.status} ${(j.error && j.error.message || "").slice(0, 160)}` };
    return (j.rows || []).map((x) => ({ k: (x.keys || []).map((s) => String(s).replace(SITE, "")), c: x.clicks, i: x.impressions, p: +Number(x.position || 0).toFixed(1) }));
  };
  const out = { at: new Date().toISOString(), range: [day(start), day(end)] };
  out.appearance = await query(["searchAppearance"]);
  out.byDate = await query(["date"]);
  out.byDevice = await query(["device"]);
  out.byCountry = await query(["country"]);
  out.byPage = await query(["page"]);
  out.byQuery = await query(["query"]);
  out.byPageQuery = await query(["page", "query"]);
  for (const type of ["discover", "googleNews", "image"]) out[type] = await query(["date"], { type });
  // one appearance at a time (the API does not combine this dimension with others)
  out.appearancePages = {};
  if (Array.isArray(out.appearance)) for (const a of out.appearance) {
    const f = { dimensionFilterGroups: [{ filters: [{ dimension: "searchAppearance", operator: "equals", expression: a.k[0] }] }] };
    out.appearancePages[a.k[0]] = { pages: await query(["page"], f), queries: await query(["query"], f), dates: await query(["date"], f) };
  }

  // 2) what Google indexes, by section
  const jobs = L.loadJobs().filter((j) => j && j.id && !L.factless(j));
  const today = L.todayIST();
  const open = jobs.filter((j) => !j.application_end || j.application_end >= today);
  const old = (j, a, b) => { const n = Math.round((Date.parse(today) - Date.parse(String(j.published).slice(0, 10))) / 86400000); return n >= a && n <= b; };
  const V = (j) => Number(j.total_vacancies) || 0;
  const pick = (list, n) => { const step = Math.max(1, Math.floor(list.length / n)); return list.filter((_, i) => i % step === 0).slice(0, n); };
  const updates = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "updates.json"), "utf8"));
  const U = (Array.isArray(updates) ? updates : updates.updates || []).filter((u) => u && u.id);
  const extra = String(process.env.URLS || "").split(/[\s,]+/).filter((u) => u.startsWith(SITE + "/"));
  const list = (sec, paths) => paths.map((p) => ({ sec, url: p.startsWith("http") ? p : SITE + p }));
  const K = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "known-urls.json"), "utf8")); // every path the site has published
  const sect = (re, n) => pick(K.filter((u) => re.test(u)).sort(), n);
  const targets = [
    ...list("tools", sect(/^\/tools\/[^/]+\/$/, 40)),
    ...list("tools-hi", sect(/^\/hi\/tools\/[^/]+\/$/, 8)),
    ...list("guides", sect(/^\/guides\/[^/]+\/$/, 30)),
    ...list("state", sect(/^\/state\/[^/]+\/$/, 20)),
    ...list("organization", sect(/^\/organization\/[^/]+\/$/, 20)),
    ...list("exam", sect(/^\/exam\/[^/]+\/$/, 15)),
    ...list("qualification", sect(/^\/qualification\/[^/]+\/$/, 10)),
    ...list("salary", sect(/^\/salary\/.+/, 10)),
    ...list("job 100+ posts, 15-60 days", pick(open.filter((j) => V(j) >= 100 && old(j, 15, 60)), 15).map((j) => `/jobs/${j.id}/`)),
    ...list("job 5-99 posts, 15-60 days", pick(jobs.filter((j) => V(j) >= 5 && V(j) < 100 && old(j, 15, 60)), 15).map((j) => `/jobs/${j.id}/`)),
    ...list("job 1-2 posts, 15-60 days", pick(jobs.filter((j) => V(j) >= 1 && V(j) <= 2 && old(j, 15, 60)), 15).map((j) => `/jobs/${j.id}/`)),
    ...list("updates", pick(U, 12).map((u) => `/updates/${u.id}/`)),
    ...list("asked", extra),
  ];
  const rows = [], summary = {};
  for (const t of targets) {
    const row = { s: t.sec, u: t.url.replace(SITE, "") };
    try {
      const r = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { method: "POST", headers: H, body: JSON.stringify({ inspectionUrl: t.url, siteUrl: PROP, languageCode: "en-IN" }) });
      const j = await r.json();
      if (!r.ok) row.err = `HTTP ${r.status} ${(j.error && j.error.message || "").slice(0, 120)}`;
      else {
        const s = (j.inspectionResult || {}).indexStatusResult || {}, rr = (j.inspectionResult || {}).richResultsResult;
        Object.assign(row, { c: s.coverageState, crawl: (s.lastCrawlTime || "").slice(0, 10) || undefined, canon: s.googleCanonical && s.googleCanonical !== t.url ? s.googleCanonical.replace(SITE, "") : undefined,
          rich: rr ? (rr.detectedItems || []).map((d) => d.richResultType + (((d.items || [])[0] || {}).issues || []).map((x) => ` [${x.severity}: ${x.issueMessage}]`).join("")).join("; ") : undefined });
      }
    } catch (e) { row.err = e.message; }
    (summary[t.sec] ||= {})[row.err ? "ERROR" : row.c || "?"] = ((summary[t.sec] || {})[row.err ? "ERROR" : row.c || "?"] || 0) + 1;
    rows.push(row); await sleep(150);
  }
  out.index = { inspected: rows.length, summary, rows };
  fs.writeFileSync(path.join(ROOT, "data", "gsc-deep.json"), JSON.stringify(out) + "\n");
  console.log(JSON.stringify(summary, null, 1));
})().catch((e) => { console.log("gsc-deep error: " + e.message); process.exit(0); });
