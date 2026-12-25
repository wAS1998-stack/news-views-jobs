#!/usr/bin/env node
/**
 * IndexNow pinger — instantly notifies Bing, Yandex and other IndexNow engines
 * about new/updated URLs. Unlike Google's Indexing API this needs NO service
 * account and NO Search Console owner — just a key file hosted on the site.
 *
 * Submits the newly-added job URLs (data/new-urls.txt) when present,
 * otherwise all job URLs from jobs.json.
 */
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const KEY = "761d3fa6bfbb9013f7da584d6b8b4eaa";
const CFG = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8")); } catch { return {}; } })();
const SITE = (CFG.url || "https://news-views.in").replace(/\/$/, "");
const HOST = SITE.replace(/^https?:\/\//, "");

function collectUrls() {
  let urls = process.argv.slice(2).filter((a) => /^https?:\/\//.test(a));
  if (!urls.length) {
    try {
      const txt = fs.readFileSync(path.join(ROOT, "data", "new-urls.txt"), "utf8");
      urls = txt.split("\n").map((s) => s.trim()).filter(Boolean);
    } catch { /* ignore */ }
  }
  // No new page in this build: only the hub pages below. (Resubmitting every job URL on such builds — about 2,800
  // unchanged URLs, 8 times in 5 days — is what IndexNow engines throttle.) "--all" still sends every job page.
  if (!urls.length && process.argv.includes("--all")) {
    try {
      const jobs = require("./lib.js").loadJobs();
      urls = jobs.filter((j) => j && j.id).map((j) => `${SITE}/jobs/${j.id}/`);
    } catch { urls = []; }
  }
  // Always include the hub pages so their "referring page" signal refreshes.
  const hubs = ["/", "/tools/", "/salary/", "/quiz/", "/tools/photo-resizer/", "/tools/income-tax-calculator/", "/tools/age-calculator/", "/tools/7th-pay-commission-salary-calculator/", "/tools/8th-pay-commission-salary-calculator/", "/updates/", "/updates/result/", "/updates/admit-card/", "/updates/answer-key/", "/latest/", "/closing-soon/", "/guides/",
    "/qualification/10th-pass/", "/qualification/12th-pass/", "/qualification/graduate/",
    "/qualification/engineering-diploma/", "/qualification/post-graduate/"].map((p) => SITE + p);
  return [...new Set([...hubs, ...urls])].slice(0, 9000);
}

/* Pages other than jobs and updates (tools, holiday calendars, state and organisation pages): each is sent when it first
   appears in the sitemap and again when its date moved and the last submission is a week old. data/indexnow-sent.json
   remembers { path: day it was sent }. */
const SENT = path.join(ROOT, "data", "indexnow-sent.json");
function evergreen(xml, sent, today) {
  const due = [];
  for (const [, u, mod] of String(xml).matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>(\d{4}-\d{2}-\d{2})[^<]*<\/lastmod>)?/g)) {
    const p = u.replace(/^https?:\/\/[^/]+/, "");
    if (/^\/(hi\/)?(jobs|updates|news|quiz)\/[^/]+\/$/.test(p) && !/^\/updates\/(result|admit-card|answer-key)\/$/.test(p)) continue;
    const last = sent[p];
    if (!last || (mod && mod > last && Date.parse(today) - Date.parse(last) >= 7 * 86400000)) due.push(p);
  }
  return due;
}

async function main() {
  const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
  const sent = (() => { try { return JSON.parse(read(SENT)); } catch { return {}; } })(), today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const due = process.argv.some((a) => /^https?:/.test(a)) ? [] : evergreen(read(path.join(ROOT, "dist", "sitemap.xml")), sent, today).slice(0, 900);
  const urlList = [...new Set([...collectUrls(), ...due.map((p) => SITE + p)])];
  if (!urlList.length) { console.log("IndexNow: no URLs to submit."); return; }
  const body = { host: HOST, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList };
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(body),
    });
    // 200 or 202 = accepted
    if (res.status === 200 || res.status === 202) {
      console.log(`IndexNow: submitted ${urlList.length} URL(s), ${due.length} of them new or changed pages — accepted (${res.status}).`);
      if (due.length) { for (const p of due) sent[p] = today; fs.writeFileSync(SENT, "{\n" + Object.keys(sent).sort().map((k) => `${JSON.stringify(k)}: "${sent[k]}"`).join(",\n") + "\n}\n"); }
    } else {
      console.log(`IndexNow: response ${res.status} (non-fatal).`);
    }
  } catch (e) {
    console.log("IndexNow error (non-fatal): " + e.message);
  }
}
if (require.main === module) main();
module.exports = { evergreen };
