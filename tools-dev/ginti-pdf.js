"use strict";
/* Makes src/hindi-counting-1-to-100.pdf, the sheet offered on /tools/hindi-numbers-1-to-100/ (one A4 page).
   Run it by hand when the list or the layout changes: node tools-dev/ginti-pdf.js   (needs Playwright with Chromium) */
const path = require("path"), { chromium } = require("playwright"), W = require("../wordtools.js");
const cell = (n) => `<li><b>${n}</b><i>${W.deva(n)}</i><span>${W.hiWord(n)}</span><small>${W.ROMAN[n - 1]}</small></li>`;
const html = `<!doctype html><html lang="hi"><meta charset="utf-8"><title>हिंदी गिनती 1 से 100 तक (Hindi numbers 1 to 100)</title><style>
@page { size: A4; margin: 0 } * { box-sizing: border-box; margin: 0; padding: 0 }
body { width: 210mm; height: 297mm; padding: 11mm 11mm 8mm; font-family: "Noto Sans Devanagari", "Noto Sans", sans-serif; color: #14213D }
h1 { font-size: 23pt; line-height: 1.3 } h1 em { font: 500 12.5pt "Noto Sans", sans-serif; color: #55617A; margin-left: 4mm }
ul { list-style: none; display: grid; grid-template-rows: repeat(20, 12.05mm); grid-auto-flow: column; grid-auto-columns: 1fr; margin-top: 4mm; border: .3mm solid #14213D }
li { display: grid; grid-template-columns: 10mm 1fr; grid-template-rows: auto auto; align-content: center; padding: 0 1.5mm; border-bottom: .2mm solid #C9D1DE; border-right: .3mm solid #14213D }
li:nth-child(20n) { border-bottom: 0 } li:nth-child(n+81) { border-right: 0 } li:nth-child(odd) { background: #F4F7FB }
b { font: 700 12.5pt "Noto Sans", sans-serif } i { grid-row: 2; font-style: normal; font-size: 9pt; color: #55617A } span { grid-row: 1; grid-column: 2; font-size: 13.5pt; font-weight: 700; line-height: 1.25; white-space: nowrap }
small { grid-row: 2; grid-column: 2; font: 8pt "Noto Sans", sans-serif; color: #55617A } footer { margin-top: 3mm; display: flex; justify-content: space-between; font-size: 8.5pt; color: #55617A }
</style><h1>हिंदी गिनती 1 से 100 तक <em>Hindi numbers 1 to 100</em></h1><ul>${Array.from({ length: 100 }, (_, i) => cell(i + 1)).join("")}</ul>
<footer><span style="font-size:inherit;font-weight:400">वर्तनी: केंद्रीय हिंदी निदेशालय, 2024</span><span style="font-size:inherit;font-weight:400">news-views.in/tools/hindi-numbers-1-to-100/</span></footer></html>`;
(async () => { const b = await chromium.launch(), p = await b.newPage(); await p.setContent(html, { waitUntil: "load" }); await p.pdf({ path: path.join(__dirname, "../src", W.PDF), format: "A4", printBackground: true, preferCSSPageSize: true }); await b.close(); })();
