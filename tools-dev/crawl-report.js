#!/usr/bin/env node
/* crawl-report.js — is Google reading the site at all? (inspect.yml, mode "crawl"; writes data/crawl-report.json)
   1. Search Console: every submitted sitemap with the day Google last downloaded it, errors, warnings, URL counts.
   2. URL Inspection of the hubs: last crawl, and through which pages or sitemaps Google knows a few job pages.
   3. Cloudflare (only if the saved token may read analytics): visits a day, and what Googlebot and Bingbot fetched.
   Counts only: no visitor addresses, no keys. */
const fs = require("fs"), path = require("path"), G = require("../google.js"), L = require("../lib.js");
const SITE = (L.CONFIG.url || "https://news-views.in").replace(/\/$/, "");
const out = { at: new Date().toISOString() };
const iso = (d) => d.toISOString().slice(0, 10);

async function google() {
  const token = await G.getToken("https://www.googleapis.com/auth/webmasters");
  const H = { Authorization: `Bearer ${token}`, "content-type": "application/json" };
  const get = async (u) => { const r = await fetch(u, { headers: H }); return r.ok ? r.json() : { error: `HTTP ${r.status} ${(await r.text()).slice(0, 200)}` }; };
  const sites = await get("https://www.googleapis.com/webmasters/v3/sites");
  out.sites = (sites.siteEntry || []).map((s) => `${s.siteUrl} (${s.permissionLevel})`);
  let prop = `${SITE}/`; try { prop = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "gsc.json"), "utf8")).property || prop; } catch {}
  out.property = prop;
  const P = encodeURIComponent(prop);
  out.sitemaps = {};
  for (const s of (out.sites.length ? sites.siteEntry : [{ siteUrl: prop }])) {
    const r = await get(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(s.siteUrl)}/sitemaps`);
    out.sitemaps[s.siteUrl] = r.error || (r.sitemap || []).map((m) => ({ path: m.path.replace(SITE, ""), type: m.type, submitted: m.lastSubmitted, downloaded: m.lastDownloaded, pending: m.isPending, errors: m.errors, warnings: m.warnings, contents: m.contents }));
  }
  const jobs = L.loadJobs(), big = jobs.filter((j) => Number(j.total_vacancies) >= 500 && !L.factless(j)).slice(0, 8);
  const urls = ["/", "/jobs/", "/latest/", "/updates/", "/tools/", "/guides/", "/news/", "/closing-soon/", "/state/uttar-pradesh/", "/state/gujarat/", "/sitemap.xml", ...big.map((j) => `/jobs/${j.id}/`)];
  out.inspected = [];
  for (const u of urls) {
    const r = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { method: "POST", headers: H, body: JSON.stringify({ inspectionUrl: SITE + u, siteUrl: prop, languageCode: "en-IN" }) });
    const j = await r.json(), s = (j.inspectionResult && j.inspectionResult.indexStatusResult) || {};
    out.inspected.push({ u, state: s.coverageState || (j.error && j.error.message), crawl: s.lastCrawlTime, as: s.crawledAs, fetch: s.pageFetchState, canonical: s.googleCanonical && s.googleCanonical !== SITE + u ? s.googleCanonical : undefined, sitemaps: s.sitemap, from: (s.referringUrls || []).slice(0, 4) });
  }
}

async function cloudflare() {
  const T = process.env.CLOUDFLARE_API_TOKEN, Z = process.env.CLOUDFLARE_ZONE_ID;
  if (!T || !Z) { out.cloudflare = "no token"; return; }
  const q = async (query) => {
    const r = await fetch("https://api.cloudflare.com/client/v4/graphql", { method: "POST", headers: { Authorization: `Bearer ${T}`, "content-type": "application/json" }, body: JSON.stringify({ query }) });
    const j = await r.json().catch(() => ({}));
    if (j.errors && j.errors.length) return { error: j.errors.map((e) => String(e.message).replaceAll(Z, "zone")).join(" | ").slice(0, 300) };
    return j.data ? j.data.viewer.zones[0] : { error: "HTTP " + r.status };
  };
  const now = new Date(), from = (d) => new Date(now - d * 864e5);
  out.cloudflare = {};
  out.cloudflare.daily = await q(`{viewer{zones(filter:{zoneTag:"${Z}"}){httpRequests1dGroups(limit:40,filter:{date_geq:"${iso(from(30))}"},orderBy:[date_ASC]){dimensions{date} sum{requests pageViews} uniq{uniques}}}}}`);
  for (const [name, like] of [["googlebot", "%Googlebot%"], ["bingbot", "%bingbot%"]]) {
    const days = [];
    for (let d = 1; d <= 3; d++) days.push(await q(`{viewer{zones(filter:{zoneTag:"${Z}"}){httpRequestsAdaptiveGroups(limit:400,filter:{datetime_geq:"${from(d).toISOString()}",datetime_leq:"${from(d - 1).toISOString()}",userAgent_like:"${like}"},orderBy:[count_DESC]){count dimensions{clientRequestPath edgeResponseStatus}}}}}`));
    out.cloudflare[name] = days;
  }
  out.cloudflare.referrers = await q(`{viewer{zones(filter:{zoneTag:"${Z}"}){httpRequestsAdaptiveGroups(limit:40,filter:{datetime_geq:"${from(1).toISOString()}",datetime_leq:"${now.toISOString()}",requestSource:"eyeball"},orderBy:[sum_visits_DESC]){sum{visits} dimensions{clientRefererHost}}}}}`);
}

(async () => {
  for (const [k, f] of [["google", google], ["cloudflare", cloudflare]]) try { await f(); } catch (e) { out[k + "Error"] = e.message.slice(0, 300); }
  fs.writeFileSync(path.join(__dirname, "..", "data", "crawl-report.json"), JSON.stringify(out, null, 1) + "\n");
  console.log(JSON.stringify(out).slice(0, 3000));
})();
