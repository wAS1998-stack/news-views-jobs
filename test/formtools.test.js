"use strict";
/* Exam form pages and picture tools: formspecs.js (the official limits) and formtools.js (the pages made from them). */
const test = require("node:test"), assert = require("node:assert");
const S = require("../formspecs.js"), F = require("../formtools.js"), K = require("../src/imgkit.js"), T = require("../tools.js");
const EN = F.tools("en"), HI = F.tools("hi"), DAY = /^20\d\d-\d\d-\d\d$/;
const text = (d) => [d.h1, d.title, d.desc, d.intro, d.body, ...(d.article || []).flat(), ...(d.faq || []).flatMap((q) => [q.q, q.a])].join("\n");
const kit = (d) => { const m = /data-kit="([^"]*)"/.exec(d.body || ""); return m ? JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")) : null; };

test("every form names its official source, the day it was read, and both languages", () => {
  assert.ok(S.EXAMS.length >= 34); assert.strictEqual(new Set(S.EXAMS.map((e) => e.id)).size, S.EXAMS.length); assert.strictEqual(new Set(S.EXAMS.map((e) => e.slug)).size, S.EXAMS.length);
  for (const e of S.EXAMS) {
    assert.match(e.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/); assert.ok(S.GROUPS[e.g], `${e.id}: group`);
    assert.match(e.src.u, /^https?:\/\/\S+$/, `${e.id}: source`); assert.ok(e.src.n[0] && e.src.n[1], `${e.id}: source name`); assert.match(e.on, DAY); assert.ok(e.on <= new Date(Date.now() + 864e5).toISOString().slice(0, 10), `${e.id}: read in the future`);
    for (const k of ["name", "short", "title", "h1"]) assert.ok(e[k][0] && /[\u0900-\u097f]/.test(e[k][1]) || k === "short" || k === "name", `${e.id}: ${k}`);
    for (const [q, a, qh, ah] of e.faq || []) assert.ok(q && a && /[\u0900-\u097f]/.test(qh) && /[\u0900-\u097f]/.test(ah), `${e.id}: faq "${q}"`);
    for (const [r, rh] of e.rules || []) assert.ok(r && /[\u0900-\u097f]/.test(rh), `${e.id}: rule "${r}"`);
    if (e.nextTill) { assert.match(e.nextTill, DAY); assert.ok(e.later && e.later[1], `${e.id}: a dated note needs the text that follows it`); }
    if (e.open) assert.match(e.open.till, DAY);
    for (const n of [e.next, e.notes]) if (n && !e.nextTill) assert.doesNotMatch(n[0], /\b(will (be|come|open)|expects?)\b.*20\d\d/, `${e.id}: a note about the future needs nextTill`);
  }
});

test("limits make sense, and the file the tool makes is inside them", () => {
  for (const e of S.EXAMS) for (const f of e.files) {
    const id = `${e.id} ${f.t[0]}`; assert.ok(!f.max || f.min < f.max, id); assert.ok(f.max <= 1024 && f.min >= 0, id);
    if (f.pdf || (f.k === "photo" && e.livePhoto)) continue;
    const m = F.made(f), px = Array.isArray(m) ? m : m && m.px || f.px || f.out;
    if (px) { assert.ok(px[0] >= 60 && px[1] >= 40 && px[0] <= 3000 && px[1] <= 3000, `${id}: ${px}`); if (f.lo) assert.ok(px[0] >= f.lo[0] && px[1] >= f.lo[1], `${id}: under the smallest size`); if (f.hi) assert.ok(px[0] <= f.hi[0] && px[1] <= f.hi[1], `${id}: over the largest size`); }
    if (px && f.cm) assert.ok(Math.abs(px[0] / px[1] / (f.cm[0] / f.cm[1]) - 1) < 0.13, `${id}: ${px} does not have the shape of ${f.cm} cm`);
    const L = K.limits(f); assert.ok(L.lo < L.hi, `${id}: 1,024-byte minimum above the 1,000-byte maximum`);
  }
});

test("SSC and the Railway boards take the photo live: no page offers a photo file for them", () => {
  for (const id of ["ssc", "rrb", "bpsc", "jkssb"]) { const e = S.EXAMS.find((x) => x.id === id); assert.ok(e.livePhoto && !e.files.some((f) => f.k === "photo"), id); }
  for (const d of [...EN, ...HI]) {
    assert.doesNotMatch(text(d), /\b(SSC|RRB|Railway)\b[^.<|]{0,24}\bphoto\b[^.<|]{0,12}\b20\s*(–|-|to)\s*50 KB/i, `${d.slug}: an SSC or Railway photo in KB`);
    const k = kit(d); for (const p of (k && k.presets) || []) assert.ok(!(p.k === "photo" && /\/(ssc|rrb|bpsc|jkssb)-photo/.test(p.u || "")), `${d.slug}: preset`);
  }
});

test("the tool on a page uses the limits printed on it", () => {
  for (const e of S.EXAMS) for (const [L, i] of [[EN, 0], [HI, 1]]) {
    const d = L.find((x) => x.slug === e.slug), k = kit(d); assert.ok(d && k, `${e.id} ${i ? "hi" : "en"}`);
    if (k.mode === "join") continue;
    const want = e.files.filter((f) => !f.skip); assert.strictEqual(k.items.length, want.length, `${e.id}: files`);
    want.forEach((f, n) => { assert.deepStrictEqual([k.items[n].min || 0, k.items[n].max || 0], [f.min || 0, f.max || 0], `${e.id} ${f.t[0]}`); if (f.px && !f.lo) assert.deepStrictEqual([k.items[n].w, k.items[n].h], f.px, `${e.id} ${f.t[0]}`); });
    if (e.files[0].max) assert.ok(text(d).includes(String(e.files[0].max)), `${e.id}: the limit is on the page`);
  }
});

test("pages are complete in both languages and every link inside them exists", () => {
  const slugs = new Set(EN.map((d) => d.slug));
  assert.deepStrictEqual([...new Set(EN.map((d) => d.slug))].length, EN.length); assert.deepStrictEqual(HI.map((d) => d.slug).filter((s) => !slugs.has(s)), []);
  assert.deepStrictEqual([...F.SLUGS].sort(), HI.map((d) => d.slug).sort());
  for (const [L, hi] of [[EN, false], [HI, true]]) for (const d of L) {
    const t = text(d), at = `${hi ? "hi" : "en"} ${d.slug}`; assert.doesNotMatch(t, /undefined|NaN|\[object|\$\{/, at);
    assert.ok(d.title.length <= 62, `${at}: title of ${d.title.length} characters`); assert.ok(d.desc.length >= 80 && d.desc.length <= 200, `${at}: description of ${d.desc.length} characters`); assert.ok(d.faq.length, `${at}: questions`);
    if (hi) assert.match(d.title + d.intro, /[\u0900-\u097f]/, at);
    for (const m of t.matchAll(/href="(\/hi)?\/tools\/([^/"#]+)\//g)) { assert.strictEqual(!!m[1], hi, `${at} links to the other language: ${m[0]}`); if (hi) assert.ok(T.HI_TOOL_SLUGS.includes(m[2]), `${at} links to ${m[2]}`); if (!hi && /photo|signature|image|kb|pdf/.test(m[2])) assert.ok(slugs.has(m[2]), `${at} links to ${m[2]}`); }
    for (const r of d.related || []) assert.ok(typeof r !== "string" || (hi ? T.HI_TOOL_SLUGS.includes(r) : true), `${at}: related ${r}`);
  }
  assert.strictEqual(new Set([...EN, ...HI].map((d) => d.title)).size, EN.length + HI.length, "two pages with one title");
});

test("an employer gets the form it really uses, or none", () => {
  const id = (o, t) => (S.forOrg(o, t) || {}).id || null;
  assert.strictEqual(id("Staff Selection Commission (SSC)"), "ssc"); assert.strictEqual(id("Government of India, Staff Selection Commission"), "ssc");
  for (const o of ["Bihar Staff Selection Commission", "Odisha Staff Selection Commission (OSSC)", "Goa Staff Selection Commission", "Jharkhand Staff Selection Commission", "Haryana Staff Selection Commission", "Odisha Sub-Ordinate Staff Selection Commission", "Maharashtra Public Service Commission", "Gujarat Public Service Commission", "India Post Payments Bank", ""]) assert.strictEqual(id(o, "Recruitment 2026"), null, o);
  assert.strictEqual(id("Union Public Service Commission", "UPSC NDA & NA I 2027 Notification"), "upsc"); assert.strictEqual(id("Union Public Service Commission", "UPSC Vice-Principal Recruitment 2026 – 704 Posts"), null);
  assert.strictEqual(id("Department of Posts, India", "India Post GDS Recruitment 2026"), "gds"); assert.strictEqual(id("Department of Posts, India", "Staff Car Driver Recruitment 2026"), null);
  assert.deepStrictEqual(["Railway Recruitment Board", "Institute of Banking Personnel Selection (IBPS)", "State Bank of India", "Reserve Bank of India", "Uttar Pradesh Public Service Commission", "Uttar Pradesh Subordinate Services Selection Commission"].map((o) => id(o)), ["rrb", "ibps", "sbi", "rbi", "uppsc", "upsssc"]);
  for (const e of require("../exams.js").EXAMS) { const f = S.forExam(e.slug); if (f) assert.ok(F.SLUGS.includes(f.slug), e.slug); }
});
