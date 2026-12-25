#!/usr/bin/env node
/**
 * later-stage.js — jobs that are really a list, panel, answer sheet or interview call of a recruitment that is over
 * ("GPSC Opt-Out Provisional List 2026 Out"): move each to the updates, with a redirect from its job page.
 * The rule is classify() in fetch-jobs.js, so what this finds is also what the fetchers no longer file as a job.
 *
 *   node tools-dev/later-stage.js           list them (nothing is written)
 *   node tools-dev/later-stage.js --write   move them (updates.json, the jobs store, data/redirects.json)
 */
const fs = require("fs"), path = require("path");
const L = require("../lib.js"), F = require("../fetch-jobs.js");
const ROOT = path.join(__dirname, ".."), UPDATES = path.join(ROOT, "data", "updates.json");

/** The update made from a job record: only what the record already says. */
function asUpdate(j, type) {
  const official = [j.official_notification, j.apply_link, j.official_website].find((u) => u && !L.isAggregator(new URL(u).hostname)) || "";
  const u = { id: j.id, type, title: j.title, organization: j.organization || "", org_short: j.org_short || "", date: String(j.published || "").slice(0, 10), link: official || j.source || "", summary: j.summary || "" };
  if (Array.isArray(j.how_to_apply) && j.how_to_apply.length && !L.isGenericSteps(j.how_to_apply)) u.steps = j.how_to_apply.filter((x) => !/\bapply|application form\b/i.test(x));
  if (Array.isArray(j.overview) && j.overview.length) u.details = j.overview;
  if (official) u.official_link = official;
  if (j.official_website) u.official_website = j.official_website;
  if (j.source) u.source = j.source;
  for (const k of ["steps", "details"]) if (u[k] && !u[k].length) delete u[k];
  return u;
}
function find(jobs) { return jobs.map((j) => ({ j, type: F.classify(j.title) })).filter((x) => x.type !== "job" || L.OFF_TOPIC.test(x.j.title)); }

function main() {
  const write = process.argv.includes("--write"), jobs = L.loadJobs();
  const raw = JSON.parse(fs.readFileSync(UPDATES, "utf8")), updates = Array.isArray(raw) ? raw : raw.updates;
  let off = 0;
  const hits = find(jobs), pairs = [], fresh = [], ids = new Set([...updates.map((u) => u.id), ...L.retiredUpdateIds()]);
  for (const { j, type } of hits) {
    // university routines, seating plans and admission allotments are not our subject: the page goes to the updates hub
    if (L.OFF_TOPIC.test(j.title)) { pairs.push([`/jobs/${j.id}/`, "/updates/"], [`/hi/jobs/${j.id}/`, "/updates/"]); off++; console.log(`off-topic      ${j.title.slice(0, 120)}`); continue; }
    const u = asUpdate(j, type), twin = updates.find((x) => L.isDupUpdate(u, [x], 21));
    let to = twin ? twin.id : u.id;
    if (!twin) { if (ids.has(u.id)) { console.log(`  ! ${u.id}: the id is taken by another update, left alone`); continue; } ids.add(u.id); fresh.push(u); }
    pairs.push([`/jobs/${j.id}/`, `/updates/${to}/`], [`/hi/jobs/${j.id}/`, `/updates/${to}/`]);
    console.log(`${type.padEnd(10)} ${twin ? "-> " + to : "new"}  ${j.title.slice(0, 120)}`);
  }
  console.log(`${hits.length} job(s) are later-stage notices: ${fresh.length} become updates, ${hits.length - fresh.length - off} already have one, ${off} are off-topic.`);
  if (!write) return console.log("Dry run: add --write to move them.");
  const moved = new Set(pairs.map((p) => p[0]));
  L.saveUpdates([...fresh, ...updates].sort((a, b) => String(b.date).localeCompare(String(a.date))));
  L.addRedirects(pairs);
  L.saveJobs(jobs.filter((j) => !moved.has(`/jobs/${j.id}/`)));
}
if (require.main === module) main();
module.exports = { asUpdate, find };
