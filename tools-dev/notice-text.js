#!/usr/bin/env node
/**
 * notice-text.js — read official documents that Claude's sandbox cannot open (most .gov.in sites refuse foreign servers)
 * and save the lines that match a pattern. Runs in GitHub Actions: inspect.yml, mode "notice", urls = the documents
 * (separated by spaces or commas), grep = what to look for (default: photograph and signature sizes).
 *
 * grep = FULL saves the whole text with its columns (tables), the links of a page that name a calendar, a PDF or a year,
 * and, for a scanned PDF (no text in it; every PDF with grep = PAGES), its first pages as small pictures in data/notice-pages/ (delete after reading).
 * md5 = the document's fingerprint: a copy on another site with the same one is the official file.
 *
 * Every document is tried directly, then through the site's own relay. PDFs are read with pdftotext. Nothing is
 * published: the excerpts go to data/notice-text.json, for a person (or Claude) to read before writing a fact.
 */
const fs = require("fs"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const L = require("../lib.js");

const SITE = (L.CONFIG.url || "https://news-views.in").replace(/\/$/, "");
const KEY = String(process.env.RELAY_KEY || "").trim();
const FULL = /^(FULL|PAGES)$/.test(process.env.GREP || ""), SCAN = process.env.GREP === "PAGES", PAGES = path.join(__dirname, "..", "data", "notice-pages");
const GREP = new RegExp((!FULL && process.env.GREP) || String.raw`\b\d{1,4} ?(?:kb|k\.b\.|kilo ?bytes?)\b|\b\d{2,4} ?(?:[x×*]|by) ?\d{2,4} ?(?:pixels?|px)|\b\d(?:\.\d)? ?cm ?[x×*]|live photo`, "i");
const NEAR = new RegExp(process.env.NEAR || (process.env.GREP ? "." : "photo|signature|thumb|scan|image|jpe?g"), "i");   // own pattern: every match counts
const AROUND = Number(process.env.AROUND || 320), MAX = Number(process.env.MAX || (process.env.GREP ? 40 : 14));

async function get(url, headers, ms) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(ms), redirect: "follow" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 500) throw new Error("empty body");
  return buf;
}
async function read(url) {
  const errors = [];
  for (const [via, u, h, ms] of [
    ["direct", url, L.HDRS, 25000],
    ["relay", `${SITE}/api/relay?url=${encodeURIComponent(url)}`, { "user-agent": "Mozilla/5.0", accept: "*/*", ...(KEY ? { "x-relay-key": KEY } : {}) }, 45000],
  ]) {
    try {
      const buf = await get(u, h, ms), pdf = buf.subarray(0, 5).toString("latin1") === "%PDF-";
      if (!pdf && /\.pdf(\?|$)/i.test(url)) throw new Error("answered with a page, not a PDF");
      if (!pdf) return { via, pdf, text: L.stripTags(buf.toString("utf8")), links: FULL ? linksIn(buf.toString("utf8"), url) : undefined };
      const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "notice-")), "n.pdf");
      fs.writeFileSync(f, buf);
      return { via, pdf, file: f, bytes: buf.length, md5: require("crypto").createHash("md5").update(buf).digest("hex"), text: execFileSync("pdftotext", ["-layout", f, "-"], { maxBuffer: 64e6 }).toString("utf8") };
    } catch (e) { errors.push(`${via}: ${String((e.cause && e.cause.code) || e.message).slice(0, 90)}`); }
  }
  throw new Error(errors.join(" | "));
}
/** Links that lead to a document or name a calendar or a coming year. */
function linksIn(html, base) {
  const out = [], seen = new Set();
  for (const m of html.matchAll(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u; try { u = new URL(m[1].replace(/&amp;/g, "&").trim(), base).href; } catch { continue; }
    const t = L.stripTags(m[2]).replace(/\s+/g, " ").trim().slice(0, 160);
    if (!/calend|planner|programme|schedule|\.pdf|202[6-9]|कैले/i.test(t + " " + u) || seen.has(t + u)) continue;
    seen.add(t + u); if (out.push(t + " | " + u) >= 60) break;
  }
  return out;
}
/** A scan: its first pages as black-and-white pictures. */
function pictures(file, n) {
  fs.mkdirSync(PAGES, { recursive: true });
  execFileSync("pdftoppm", ["-r", "130", "-mono", "-png", "-l", "5", file, path.join(PAGES, "n" + n)]);
  return fs.readdirSync(PAGES).filter((f) => f.startsWith(`n${n}-`));
}
/** The matching passages, each once, with some text around them. */
function excerpts(text, grep = GREP, near = NEAR, around = AROUND, max = MAX) {
  const t = text.replace(/\s+/g, " "), out = [], re = new RegExp(grep.source, "gi");
  let last = -1e9, m;
  while ((m = re.exec(t)) && out.length < max) {
    if (m.index === re.lastIndex) re.lastIndex++;
    if (m.index - last < around) continue;
    const s = t.slice(Math.max(0, m.index - around), m.index + around);
    if (near.test(s)) { out.push(s); last = m.index; }
  }
  return out;
}
async function main() {
  const urls = String(process.env.URLS || "").split(/[\s,]+/).filter((u) => /^https?:\/\//.test(u)).slice(0, 40);
  const rows = [], queue = [...urls];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let u; (u = queue.shift()); ) {
      try {
        const d = await read(u), chars = d.text.replace(/\s+/g, " ").trim().length;
        if (FULL) { const text = d.text.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").slice(0, 60000); rows.push({ url: u, via: d.via, bytes: d.bytes, md5: d.md5, chars, text, links: d.links, pages: d.pdf && (SCAN || chars < 300) ? pictures(d.file, urls.indexOf(u)) : undefined, hits: [] }); continue; }
        rows.push({ url: u, via: d.via, bytes: d.bytes, chars: d.text.replace(/\s+/g, " ").trim().length, hits: excerpts(d.text) });
      }
      catch (e) { rows.push({ url: u, error: e.message }); }
    }
  }));
  fs.writeFileSync(path.join(__dirname, "..", "data", "notice-text.json"), JSON.stringify({ at: new Date().toISOString(), grep: GREP.source, rows }, null, 1) + "\n");
  for (const r of rows) console.log(r.error ? "FAILED" : "read  ", r.url, r.error || `${r.via}, ${r.chars} characters, ${r.hits.length} passages`);
}
if (require.main === module) main().catch((e) => { console.log("notice-text error: " + e.message); process.exit(0); });
module.exports = { excerpts };
