"use strict";
/* The photo, signature and document pages of /tools/ and /hi/tools/:
     - one page per form: <exam>-photo-signature-size (facts and official source in formspecs.js, the tool set to those limits),
     - exam-photo-signature-size: all forms side by side,
     - the general tools: resizers, joiner, name and date, JPG to PDF, more KB, cm, DPI, clean signature, passport photo sheet.
   Everything computed here (tables, "the same photo also fits", lists of forms per KB limit) comes from formspecs.js.
   The tool itself is src/imgkit.js, served as /imgkit.js and loaded only by these pages.

   tools(lang) → defs in the shape tools.js renders: { slug, short, h1, title, desc, cat, intro, body, article, faq, date, related }. */
const { EXAMS, GROUPS, CHECKED } = require("./formspecs.js");
const K = require("./src/imgkit.js");
const DATE = "2026-12-26", HUB = "exam-photo-signature-size", CAT = "Documents", CAT_EXAM = "Photo size by exam", CAT_KB = "Resize to a KB limit";
const GRID = [CAT_EXAM, CAT_KB];                                               // on the tool hubs these are plain link lists, not cards
const V = require("crypto").createHash("md5").update(require("fs").readFileSync(require("path").join(__dirname, "src", "imgkit.js"))).digest("hex").slice(0, 8);
const SCRIPT = `<script src="/imgkit.js?v=${V}" defer></script>`;

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ctx = (lang) => { const hi = lang === "hi"; return { hi, lang: hi ? "hi" : "en", t: (en, h) => (hi ? h : en), p: hi ? "/hi" : "" }; };
const MON = [["January", "जनवरी"], ["February", "फरवरी"], ["March", "मार्च"], ["April", "अप्रैल"], ["May", "मई"], ["June", "जून"], ["July", "जुलाई"], ["August", "अगस्त"], ["September", "सितंबर"], ["October", "अक्टूबर"], ["November", "नवंबर"], ["December", "दिसंबर"]];
const day = (iso, c) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MON[m - 1][c.hi ? 1 : 0]} ${y}`; };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const and = (L, c) => (L.length < 2 ? L.join("") : L.slice(0, -1).join(", ") + c.t(" and ", " और ") + L[L.length - 1]);
const out = (u, s) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(s)}</a>`;
const x = (a) => `${a[0]}×${a[1]}`;

/* ---- the words for one file ---- */
const kb = (f, c) => (f.lims ? c.t(...f.lims) : f.min && f.max ? c.t(`${f.min} to ${f.max} KB`, `${f.min} से ${f.max} KB`) : f.max ? c.t(`up to ${f.max} KB`, `${f.max} KB तक`) : c.t("no KB limit given", "KB की सीमा नहीं दी"));
const kbPlain = (f, c) => kb({ min: f.min, max: f.max }, c);
const kbShort = (f) => K.range(f);
const made = (f) => (f.pdf ? null : f.px || f.out || (f.cm ? K.target({ cm: f.cm, dpi: f.dpi }) : null));
/** What the form itself says about pixels, cm and DPI ([] when it says nothing). */
function dims(f, c) {
  return [
    f.lo && f.hi ? c.t(`${x(f.lo)} to ${x(f.hi)} pixels`, `${x(f.lo)} से ${x(f.hi)} पिक्सल`) : f.lo ? c.t(`at least ${x(f.lo)} pixels`, `कम से कम ${x(f.lo)} पिक्सल`) : f.px ? `${x(f.px)} ${c.t("pixels", "पिक्सल")}` : "",
    f.cm ? `${f.cm[0]} × ${f.cm[1]} ${c.t("cm", "सेमी")}` : "",
    f.dpis || (f.dpi && !f.dpin ? `${f.dpi} DPI` : ""),
  ].filter(Boolean);
}
const type = (f) => (f.pdf ? "PDF" : "JPG");
/** The rule the browser tool works with. */
function rule(f, c) {
  const m = made(f), r = { k: f.k, t: c.t(...f.t), min: f.min || 0, max: f.max || 0, file: f.file };
  if (m) { r.w = m[0]; r.h = m[1]; }
  for (const n of ["lo", "hi", "dpi", "pdf", "strip", "face"]) if (f[n]) r[n] = f[n];
  if (f.pick) r.pick = c.t(...f.pick);
  return r;
}

/* ---- the tool box ---- */
const stage = (c) => `<div class="kit-stage"><span class="kit-frame"><canvas width="320" height="200" tabindex="0" aria-label="${c.t("Crop window: drag to move, arrow keys also work", "क्रॉप विंडो: खिसकाने के लिए खींचें, ऐरो की भी चलती हैं")}"></canvas></span></div>`;
const ctl = (c) => `<div class="kit-ctl"><label>${c.t("Zoom", "ज़ूम")} <input type="range" class="kz" min="1" max="4" step="0.01" value="1"></label><label>${c.t("Straighten", "सीधा करें")} <input type="range" class="kt" min="-15" max="15" step="0.5" value="0"></label><button type="button" class="btn btn-ghost kr">${c.t("Turn", "घुमाएँ")}</button><button type="button" class="btn btn-ghost kf">${c.t("Whole picture", "पूरी फोटो")}</button></div>`;
const drop = (c, s) => `<label class="drop"><input type="file" accept="image/*"><span><b>${s || c.t("Choose your photo", "अपनी फोटो चुनें")}</b><br><small>${c.t("It stays on your phone or computer", "यह आपके फ़ोन या कंप्यूटर में ही रहती है")}</small></span></label><p class="kit-say" aria-live="polite"></p>`;
const result = (c, o = {}) => `<div class="kit-out" hidden>${o.img === false ? "" : `<img alt="${c.t("The finished picture", "तैयार फोटो")}">`}<div class="kit-meta"></div><p class="cta-row"><a class="btn btn-primary kit-dl" download>${c.t("Download", "डाउनलोड करें")}</a><button type="button" class="btn btn-ghost kit-share" hidden></button></p></div>`;
const wrap = (cfg, html) => `
<div class="tool kit" data-kit="${esc(JSON.stringify(cfg))}">
${html}
</div>
${SCRIPT}`;
/** Crop, clean, size: one tab per file. lines: the text under each tab. o: { sheet, free (html), alpha } */
function kit(c, items, o = {}) {
  const pdf = items.some((r) => r.pdf);
  return wrap({ lang: c.lang, items, ...(o.presets ? { presets: o.presets } : {}), ...(o.sheet ? { sheet: 1 } : {}), ...(o.alpha ? { alpha: 1 } : {}) }, `${items.length > 1 ? `  <div class="kit-tabs" role="tablist">${items.map((r, i) => `<button type="button" role="tab" aria-selected="${!i}"${i ? "" : ' class="on"'}>${esc(r.t)}</button>`).join("")}</div>
` : ""}${(o.lines || []).map((s, i) => `  <p class="kit-rule"${i ? " hidden" : ""}>${s}</p>`).join("\n")}
${o.free || ""}
  <div class="kit-one">${drop(c, o.pick)}
    <div class="kit-work" hidden><div class="kit-yours"></div>${stage(c)}<p class="kit-hint"></p>${ctl(c)}<div class="kit-opt tool-grid"></div>${result(c)}${o.sheet ? sheet(c, o.sheet) : ""}</div>
  </div>${pdf ? '\n  <div class="kit-pdf" hidden></div>' : ""}
  <p class="tool-note">${o.note || c.t("Nothing is uploaded: the picture is cropped and saved on your own device.", "कुछ भी अपलोड नहीं होता: फोटो आपके ही डिवाइस पर क्रॉप और सेव होती है।")}</p>`);
}
const sheet = (c, cm) => `<div class="kit-sheet" data-cm="${cm}" hidden><b>${c.t("Print it yourself", "खुद प्रिंट करें")}</b><p>${c.t("A sheet with several copies for a photo lab or your own printer. Print at 100% size, not “fit to page”.", "फोटो लैब या अपने प्रिंटर के लिए एक शीट पर कई फोटो। 100% साइज़ में प्रिंट करें, “fit to page” में नहीं।")}</p><p class="cta-row"><button type="button" class="btn btn-ghost" data-s="4x6">${c.t("4×6 inch: 8 photos", "4×6 इंच: 8 फोटो")}</button><button type="button" class="btn btn-ghost" data-s="a4">${c.t("A4: 30 photos", "A4: 30 फोटो")}</button></p><p class="kit-n" aria-live="polite"></p></div>`;

const field = (label, name, v, attr = "") => `<label>${label}<input type="number" name="${name}" value="${v == null ? "" : v}" min="0" step="any" inputmode="decimal" ${attr}></label>`;
const pick = (label, name, L, v, cls = "") => `<label${cls}>${label}<select name="${name}">${L.map(([k, s]) => `<option value="${esc(k)}"${String(k) === String(v) ? " selected" : ""}>${esc(s)}</option>`).join("")}</select></label>`;
/** All files of all forms as presets, grouped like the hub. want: which kinds; on: index chosen at the start. */
function presetList(c, want) {
  const L = []; for (const g of Object.keys(GROUPS)) for (const e of EXAMS.filter((q) => q.g === g)) for (const f of e.files) if (want(f, e)) {
    const m = made(f); L.push({ g, r: { ...rule(f, c), u: `${c.p}/tools/${e.slug}/`, n: c.t(`${e.short[0]}: all rules and the official source`, `${e.short[1]}: सारे नियम और आधिकारिक स्रोत`) }, s: `${c.t(...e.short)}: ${c.t(...f.t)}${m ? `, ${x(m)}` : ""}${f.max ? `, ${kbShort(f)}` : ""}` });
  }
  return L;
}
const presetPick = (c, L, first, label) => `<label class="full">${label || c.t("Your form", "आपका फॉर्म")}<select name="p"><option value="">${first || c.t("Own size", "अपना साइज़")}</option>${Object.entries(GROUPS).map(([g, n]) => { const O = L.map((o, i) => (o.g === g ? `<option value="${i}">${esc(o.s)}</option>` : "")).join(""); return O ? `<optgroup label="${esc(c.t(...n))}">${O}</optgroup>` : ""; }).join("")}</select></label><p class="kit-src full"></p>`;
const KINDS = (c) => [["photo", c.t("Photo", "फोटो")], ["sign", c.t("Signature", "हस्ताक्षर")], ["thumb", c.t("Thumb impression", "अँगूठे का निशान")], ["decl", c.t("Handwritten text", "हाथ से लिखा टेक्स्ट")], ["doc", c.t("Document", "दस्तावेज़")], ["any", c.t("Any other picture", "कोई और तस्वीर")]];
/** The free fields. v: { k, w, h, u, dpi, min, max }; o.list: presets; o.fold: hide the fields behind "More options". */
function free(c, v, o = {}) {
  const grid = pick(c.t("What is it?", "यह क्या है?"), "k", KINDS(c), v.k) + field(c.t("Width", "चौड़ाई"), "w", v.w) + field(c.t("Height", "ऊँचाई"), "h", v.h) + pick(c.t("Unit", "इकाई"), "u", [["px", c.t("pixels", "पिक्सल")], ["cm", c.t("cm", "सेमी")], ["mm", c.t("mm", "मिमी")], ["inch", c.t("inch", "इंच")]], v.u || "px") + field("DPI", "dpi", v.dpi, 'max="1200"') + field(c.t("Minimum KB", "न्यूनतम KB"), "min", v.min || "") + field(c.t("Maximum KB", "अधिकतम KB"), "max", v.max || "");
  const fold = o.fold || (o.list && `${c.t("Size", "साइज़")}: <span class="kit-now"></span> <u>${c.t("change", "बदलें")}</u>`);
  return `  <div class="kit-free">${o.list ? `<div class="tool-grid">${presetPick(c, o.list, o.first)}</div>` : ""}${fold ? `<details class="kit-more"><summary>${fold}</summary><div class="tool-grid nums">${grid}</div></details>` : `<div class="tool-grid nums">${grid}</div>`}</div>`;
}

/* ---- pieces of text ---- */
const ul = (L) => `<ul>${L.map((s) => `<li>${s}</li>`).join("")}</ul>`;
const table = (heads, rows) => `<div class="table-wrap"><table class="slip kit-table"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((s) => `<td>${s}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const small = (s) => (s ? `<small>${s}</small>` : "");
const link = (c, slug, s) => `<a href="${c.p}/tools/${slug}/">${s}</a>`;

/** The answer first: every limit as a short labelled fact. */
function answer(e, c) {
  if (LEDE[e.id]) return c.t(...LEDE[e.id]);
  const stop = c.t(".", "।"), L = e.files.filter((f) => f.pdf || f.k !== "doc").map((f, i) => {
    const d = dims(f, c).filter((s) => !/DPI/.test(s))[0];
    return `${i ? "" : c.t(...e.short) + " "}${i ? c.t(...f.t) : c.t(...f.t).toLowerCase()}: ${[i || f.pdf ? "" : "JPG", kbPlain(f, c), d].filter(Boolean).join(", ")}${stop}`;
  });
  return `${L.join(" ")} ${c.t("Choose your picture below and save it inside these limits.", "नीचे अपनी फोटो चुनें और इसी सीमा में सेव करें।")}`;
}
const LEDE = {
  ssc: ["SSC does not take a photo file any more: the form captures your photo live. You upload only the signature, as a JPG of 10 to 20 KB, about 6 × 2 cm. Make it here.", "SSC अब फोटो की फाइल नहीं लेता: फॉर्म लाइव फोटो लेता है। अपलोड केवल हस्ताक्षर होता है, 10 से 20 KB की JPG में, लगभग 6 × 2 सेमी। इसे यहीं बनाएँ।"],
  rrb: ["The railway form takes your photo live with the camera. You upload the signature as a JPG of 30 to 49 KB, signed in a box of 35 × 20 mm. Make it here.", "रेलवे फॉर्म कैमरे से लाइव फोटो लेता है। हस्ताक्षर 30 से 49 KB की JPG में अपलोड होता है, 35 × 20 मिमी के बॉक्स में किया हुआ। इसे यहीं बनाएँ।"],
  bpsc: ["BPSC takes the photo live with the webcam. You upload two signatures, one in Hindi and one in English: upright JPG files of up to 20 KB, 150–220 pixels wide and 250–320 pixels high.", "BPSC वेबकैम से लाइव फोटो लेता है। दो हस्ताक्षर अपलोड होते हैं, एक हिंदी में और एक अंग्रेज़ी में: 20 KB तक की खड़ी JPG फाइलें, 150–220 पिक्सल चौड़ी और 250–320 पिक्सल ऊँची।"],
  jkssb: ["JKSSB takes the photo live in the form. You upload the signature as a JPG of 10 to 20 KB and each certificate as a PDF of up to 100 KB. Make both here.", "JKSSB फॉर्म में लाइव फोटो लेता है। हस्ताक्षर 10 से 20 KB की JPG में और हर प्रमाणपत्र 100 KB तक की PDF में अपलोड होता है। दोनों यहीं बनाएँ।"],
  "mp-esb": ["MPESB wants photo and signature together in one JPG of 30 to 200 KB, 120–200 pixels wide and 200–300 pixels high, with your name and the date on the photo. Choose both pictures below.", "MPESB फोटो और हस्ताक्षर एक ही JPG में माँगता है: 30 से 200 KB, 120–200 पिक्सल चौड़ी और 200–300 पिक्सल ऊँची, फोटो पर नाम और तारीख के साथ। नीचे दोनों तस्वीरें चुनें।"],
  passport: ["Passport Seva asks for a colour photo of 630 × 810 pixels on a white background, with the face filling 80 to 85% of it. Choose your photo below and save it at that size.", "पासपोर्ट सेवा सफ़ेद बैकग्राउंड पर 630 × 810 पिक्सल की रंगीन फोटो माँगती है, जिसमें चेहरा 80 से 85% हिस्से में हो। नीचे फोटो चुनें और इसी साइज़ में सेव करें।"],
  isro: ["It depends on the centre. ISRO's recruitment board (ICRB) asks for a photo of 100 to 200 KB and a signature of 80 to 150 KB; SDSC SHAR for a photo up to 40 KB and a signature up to 20 KB. The tool makes both.", "यह केंद्र पर निर्भर है। ISRO का भर्ती बोर्ड (ICRB) 100 से 200 KB की फोटो और 80 से 150 KB का हस्ताक्षर माँगता है; SDSC SHAR 40 KB तक की फोटो और 20 KB तक का हस्ताक्षर। टूल दोनों बनाता है।"],
  "kerala-psc": ["Kerala PSC asks for a photo of 150 × 200 pixels and up to 30 KB, with your name and the date of the photo printed at the bottom. Choose your photo, type the name, done.", "केरल PSC 150 × 200 पिक्सल और 30 KB तक की फोटो माँगता है, जिसके नीचे आपका नाम और फोटो की तारीख छपी हो। फोटो चुनें, नाम लिखें, बस।"],
};

/* ---- one form ---- */
/** What watch-forms.js found: a newer bulletin that the page already follows (`news`), or one that is not compared yet (`alert`). */
function newer(e, c) {
  const n = e.news || e.alert; if (!n) return { top: "", low: "" };
  const d = day(n.d, c), en = n.changed ? `The official document was changed (seen on ${d}).` : `A new bulletin came out on ${d}.`, hi = n.changed ? `आधिकारिक दस्तावेज़ बदला गया है (${d} को देखा गया)।` : `${d} को नया बुलेटिन आया है।`;
  if (e.alert) return { low: "", top: `<p class="kit-alert"><b>${c.t(en, hi)}</b> ${c.t("We have not compared every limit in it yet, and the limits below are from the one before. Open it before you upload:", "इसकी हर सीमा अभी मिलाई नहीं गई है और नीचे की सीमाएँ पिछले वाले की हैं। अपलोड करने से पहले इसे खोलें:")} ${out(n.u, c.t("official document", "आधिकारिक दस्तावेज़"))}</p>` };
  if (!n.diff.length) return { top: "", low: `<p>${c.t(`${en} We compared it with the one before: the size limits are the same.`, `${hi} हमने इसे पिछले वाले से मिलाया: साइज़ की सीमाएँ वही हैं।`)}</p>` };
  return { low: "", top: `<p class="kit-alert"><b>${c.t(en, hi)}</b> ${c.t("New limits:", "नई सीमाएँ:")} ${esc(n.diff.map(([t, was, now]) => c.t(`${t[0].toLowerCase()} ${now} KB (before: ${was} KB)`, `${t[1]} ${now} KB (पहले ${was} KB)`)).join("; "))}. ${c.t("The table and the tool on this page already use them.", "इस पेज की तालिका और टूल में यही सीमाएँ हैं।")}</p>` };
}
/** Other forms whose photo (or signature) can be the very same file, and the KB range that suits them all. */
function shared(e, k) {
  const f = e.files.find((q) => q.k === k && !q.pdf); if (!f || e.join) return null;
  const m = made(f); let lo = f.min || 0, hi = f.max || 1e9; const names = [];
  for (const o of [...EXAMS.filter((q) => q.g === e.g), ...EXAMS.filter((q) => q.g !== e.g)]) {
    if (o === e || o.join) continue;
    const g = o.files.find((q) => q.k === k && !q.pdf && !q.strip); if (!g || f.strip) continue;
    const w = made(g), fit = g.lo ? m[0] >= g.lo[0] && m[1] >= g.lo[1] && (!g.hi || (m[0] <= g.hi[0] && m[1] <= g.hi[1])) : g.px ? w[0] === m[0] && w[1] === m[1] : g.cm ? Math.abs(w[0] / w[1] / (m[0] / m[1]) - 1) < 0.02 : true;
    const a = Math.max(lo, g.min || 0), b = Math.min(hi, g.max || 1e9); if (!fit || b - a < Math.min(k === "photo" ? 40 : 20, ((f.max || 1e9) - (f.min || 0)) / 2)) continue;
    lo = a; hi = b; names.push(o);
  }
  return names.length ? { names, min: lo, max: hi } : null;
}
function limitsTable(e, c) {
  const rows = [];
  if (e.livePhoto) rows.push([`<b>${c.t("Photo", "फोटो")}</b>`, c.t("taken live", "लाइव ली जाती है"), small(c.t(...e.livePhoto))]);
  for (const f of e.files) {
    const d = dims(f, c), m = made(f), say = [f.say && c.t(...f.say), f.n && c.t(...f.n)].filter(Boolean).join("; ");
    rows.push([`<b>${esc(c.t(...f.t))}</b> ${type(f) === "PDF" && /PDF/.test(c.t(...f.t)) ? "" : type(f)}${small(esc(say))}`, f.lims ? kb(f, c) : f.max ? `<span class="nw">${kbShort(f)}</span>` : kb(f, c), d.length ? `${d.join("<br>")}` : f.pdf ? "A4" : `${c.t("not given", "नहीं दिया")}${m ? small(c.t(`the tool makes ${x(m)}`, `टूल ${x(m)} बनाता है`)) : ""}`]);
  }
  return table([c.t("File", "फाइल"), c.t("File size", "फाइल का साइज़"), c.t("Pixels, cm", "पिक्सल, सेमी")], rows);
}
function examDef(e, c) {
  const n = c.t(...e.short), items = e.files.map((f) => rule(f, c)), pdf = e.files.find((f) => f.pdf);
  const lines = e.files.map((f) => {
    const m = made(f), d = dims(f, c);
    return `<b>${esc(c.t(...f.t))}:</b> ${type(f)}, ${kb(f, c)}${d.length ? `, ${d.join(", ")}` : ""}${c.t(".", "।")}${m && (!f.px || f.lo) ? ` ${c.t(`Saved here as ${x(m)} pixels.`, `यहाँ ${x(m)} पिक्सल में सेव होगी।`)}` : ""}${f.n ? ` <span>${esc(c.t(...f.n))}</span>` : ""}`;
  });
  const nw = newer(e, c), j = e.join, body = nw.top + (j ? joiner(c, { ...j, preset: 0 }, true) : kit(c, items, { lines }));
  const src = `<p class="kit-source">${c.t("Source", "स्रोत")}: ${e.srcGone ? `${esc(c.t(...e.src.n))}, ${c.t("no longer online", "अब ऑनलाइन नहीं है")}${e.site ? `; ${out(e.site, c.t("official website", "आधिकारिक वेबसाइट"))}` : ""}` : out(e.src.u, c.t(...e.src.n))}${e.src.d ? ` (${day(e.src.d, c)})` : ""}${e.also ? `; ${out(e.also.u, c.t(...e.also.n))}` : ""}. ${c.t(`Checked on ${day(e.on, c)}.`, `${day(e.on, c)} को जाँचा गया।`)}</p>`;
  const open = e.open && e.open.till >= today() ? `<p><b>${esc(c.t(...e.open.t))}</b> ${out(e.open.u, c.t("Notice", "नोटिस"))}</p>` : "";
  const art = [[c.t(`Official limits for ${e.id === "passport" ? "the passport photo" : `the ${n} form`}`, `${n}: आधिकारिक सीमाएँ`), `${open}${limitsTable(e, c)}${src}${nw.low}${e.next ? `<p>${esc(c.t(...(e.nextTill && today() > e.nextTill && e.later || e.next)))}</p>` : ""}${e.notes ? `<p>${esc(c.t(...e.notes))}</p>` : ""}`]];
  if (e.decl) art.push([c.t("What to write in the declaration", "डिक्लेरेशन में क्या लिखना है"), `<p>${c.t("Write this in English, in your own handwriting, with a black pen on white paper:", "सफ़ेद कागज़ पर काले पेन से, अंग्रेज़ी में और अपनी लिखावट में यह लिखें:")}</p><blockquote class="kit-quote" lang="en">${esc(e.decl)}</blockquote>`]);
  art.push([c.t("Rules for the pictures", "फोटो और हस्ताक्षर के नियम"), ul(e.rules.map((r) => esc(c.t(...r))))]);
  const ph = shared(e, "photo"), sg = shared(e, "sign"), names = (q) => and(q.names.slice(0, 9).map((o) => link(c, o.slug, esc(c.t(...o.short)))), c);
  if (ph || sg) art.push([c.t("Same files for other forms", "यही फाइलें दूसरे फॉर्म में"), [
    ph && c.t(`Save the photo at ${kbShort(ph)} and you can also use it for ${names(ph)}.`, `फोटो ${kbShort(ph)} में सेव करें, तो वही ${names(ph)} में भी चलेगी।`),
    sg && c.t(`A signature of ${kbShort(sg)} made here also fits ${names(sg)}.`, `यहाँ बना ${kbShort(sg)} का हस्ताक्षर ${names(sg)} में भी चलता है।`)].filter(Boolean).map((s) => `<p>${s}</p>`).join("")]);
  const ph1 = e.files.find((f) => f.k === "photo"), sg1 = e.files.find((f) => f.k === "sign" || f.k === "decl"), faq = [];
  const say = (f) => { const d = dims(f, c), m = made(f); return c.t(`${type(f)}, ${kb(f, c)}${d.length ? `, ${d.join(", ")}` : `. The official document gives no pixel size; ${x(m)} pixels works well`}.`, `${type(f)}, ${kb(f, c)}${d.length ? `, ${d.join(", ")}` : `। आधिकारिक दस्तावेज़ में पिक्सल नहीं दिए हैं; ${x(m)} पिक्सल ठीक रहता है`}।`); };
  const own = e.faq.map(([q, a, qh, ah]) => ({ q: c.t(q, qh), a: c.t(a, ah) }));
  if (ph1 && !["isro", "mp-esb", "passport", "kerala-psc"].includes(e.id)) faq.push({ q: c.t(`What is the photo size for the ${n} form?`, `${n} फॉर्म में फोटो का साइज़ क्या है?`), a: say(ph1) });
  if (sg1 && !["isro", "ssc", "bpsc"].includes(e.id)) faq.push({ q: c.t(`What is the signature size for the ${n} form?`, `${n} फॉर्म में हस्ताक्षर का साइज़ क्या है?`), a: say(sg1) });
  if (pdf) faq.push({ q: c.t(`How do I make the certificate PDF for ${n}?`, `${n} के लिए प्रमाणपत्र की PDF कैसे बनाएँ?`), a: c.t(`Open the PDF tab of the tool, choose a photo of each page and download the file. It is made as A4 and stays ${pdf.min ? `between ${pdf.min} and ${pdf.max}` : `under ${pdf.max}`} KB.`, `टूल में PDF वाला टैब खोलें, हर पेज की फोटो चुनें और फाइल डाउनलोड करें। PDF A4 में बनती है और ${pdf.min ? `${pdf.min} से ${pdf.max} KB के बीच` : `${pdf.max} KB से कम`} रहती है।`) });
  const near = EXAMS.filter((q) => q !== e && q.g === e.g), far = EXAMS.filter((q) => q !== e && q.g !== e.g && ["neet", "upsc", "ssc", "ibps", "rrb"].includes(q.id));
  const files = and(e.files.filter((f, i, L) => !f.pdf && L.findIndex((q) => q.k === f.k) === i && f.k !== "doc").map((f) => `${c.t(...f.t).toLowerCase()} ${kbShort(f)}`.trim()), c);
  return {
    slug: e.slug, short: c.t(`${n} photo size`, `${n} फोटो साइज़`), cat: CAT_EXAM, date: e.news && e.news.seen > DATE ? e.news.seen : DATE, h1: c.t(...e.h1), title: c.t(...e.title),
    desc: e.id === "passport" ? c.t("Indian passport photo: 630×810 pixels, white background, face 80–85%. The official Passport Seva rules in plain words and a free tool that crops your photo to that size.", "भारतीय पासपोर्ट फोटो: 630×810 पिक्सल, सफ़ेद बैकग्राउंड, चेहरा 80–85%। पासपोर्ट सेवा के आधिकारिक नियम और फोटो को सही साइज़ में क्रॉप करने वाला मुफ़्त टूल।")
      : c.t(`${n} form: ${e.livePhoto ? "photo taken live, " : ""}${files}${pdf ? `, PDF ${kbShort(pdf)}` : ""}. Limits from the official document, and a free tool that saves your file at that size.`, `${n} फॉर्म: ${e.livePhoto ? "फोटो लाइव, " : ""}${files}${pdf ? `, PDF ${kbShort(pdf)}` : ""}। आधिकारिक दस्तावेज़ की सीमाएँ और उसी साइज़ में फाइल बनाने वाला मुफ़्त टूल।`),
    intro: answer(e, c), body, article: art, faq: [...faq, ...own].slice(0, 6), related: [...[...near, ...far].slice(0, 7).map((q) => q.slug), HUB], relatedTitle: c.t("Other forms", "दूसरे फॉर्म"),
  };
}

/* ---- all forms side by side ---- */
/** The photo and signature that suit most forms: the KB window accepted by the largest number of them. */
function best(k, size, step) {
  let top = null; const L = EXAMS.filter((e) => !e.join).map((e) => [e, e.files.find((f) => f.k === k && !f.strip)]).filter(([, f]) => f && (f.lo ? size[0] >= f.lo[0] && size[1] >= f.lo[1] && (!f.hi || (size[0] <= f.hi[0] && size[1] <= f.hi[1])) : f.px ? x(f.px) === x(size) : f.cm ? Math.abs(made(f)[0] / made(f)[1] / (size[0] / size[1]) - 1) < 0.02 : true));
  for (let a = 5; a <= 100; a += 5) { const b = a + step, ok = L.filter(([, f]) => (f.min || 0) <= a && (!f.max || f.max >= b)).map(([e]) => e); if (!top || ok.length > top.ok.length) top = { a, b, ok }; }
  return top;
}
function hubDef(c) {
  const px = (q) => q.lo && q.hi ? `${x(q.lo)} – ${x(q.hi)} px` : q.lo ? `≥ ${x(q.lo)} px` : q.px ? `${x(q.px)} px` : q.cm ? `${q.cm[0]} × ${q.cm[1]} ${c.t("cm", "सेमी")}` : "";
  const cell = (e, k) => { if (k === "photo" && e.livePhoto) return c.t("live, no file", "लाइव, फाइल नहीं"); const f = e.files.filter((q) => q.k === k).filter((q, i, A) => A.findIndex((z) => z.min === q.min && z.max === q.max && String(z.px) === String(q.px)) === i); if (!f.length) return "–"; return f.map((q) => `<span class="nw">${kbShort(q) || c.t("any KB", "KB तय नहीं")}</span>${small(px(q))}`).join(""); };
  const more = (e) => e.files.filter((f) => !["photo", "sign"].includes(f.k)).map((f) => `${esc(c.t(...f.t))} ${kbShort(f)}`).join(", ");
  const rows = (g) => EXAMS.filter((e) => e.g === g).map((e) => [`<b>${link(c, e.slug, esc(c.t(...e.name)))}</b>${small(more(e))}`, cell(e, "photo"), e.join ? c.t("in the same file", "उसी फाइल में") : cell(e, "sign")]);
  const live = EXAMS.filter((e) => e.livePhoto), p = best("photo", [413, 531], 30), s = best("sign", [560, 210], 10), nm = (L) => and(L.map((e) => esc(c.t(...e.short))), c);
  return {
    slug: HUB, short: c.t("Photo and signature size for every form", "हर फॉर्म का फोटो-सिग्नेचर साइज़"), cat: CAT, date: DATE,
    h1: c.t("Photo and signature size for every exam form", "हर परीक्षा फॉर्म के लिए फोटो और हस्ताक्षर का साइज़"),
    title: c.t("Photo & Signature Size for All Exam Forms 2027 (Official)", "सभी परीक्षा फॉर्म का फोटो-सिग्नेचर साइज़ 2027 (KB में)"),
    desc: c.t(`Photo and signature size in KB, pixels and cm for ${EXAMS.length} forms: NEET, JEE, CUET, UPSC, SSC, Railway, IBPS, SBI, GATE, state exams, PAN card and passport. From the official documents.`, `NEET, JEE, CUET, UPSC, SSC, रेलवे, IBPS, SBI, GATE, राज्य परीक्षाएँ, पैन कार्ड और पासपोर्ट समेत ${EXAMS.length} फॉर्म का फोटो और हस्ताक्षर साइज़ KB और पिक्सल में, आधिकारिक दस्तावेज़ों से।`),
    intro: c.t(`${EXAMS.length} forms in one place, each limit copied from the official bulletin or notice. Open your form: its page has the exact limits, the rules and a tool that makes the file at that size.`, `${EXAMS.length} फॉर्म एक ही जगह, हर सीमा आधिकारिक बुलेटिन या नोटिस से ली गई है। अपना फॉर्म खोलें: उस पेज पर सही सीमा, नियम और उसी साइज़ की फाइल बनाने वाला टूल है।`),
    body: Object.entries(GROUPS).map(([g, n]) => `<h2 class="section-h" id="${g}">${esc(c.t(...n))}</h2>${table([c.t("Form", "फॉर्म"), c.t("Photo", "फोटो"), c.t("Signature", "हस्ताक्षर")], rows(g))}`).join("\n"),
    article: [
      [c.t("One photo and one signature for most forms", "ज़्यादातर फॉर्म के लिए एक ही फोटो और हस्ताक्षर"), `<p>${c.t(`Make a photo of 413×531 pixels (3.5 × 4.5 cm) between ${p.a} and ${p.b} KB: ${p.ok.length} of these forms accept it as it is (${nm(p.ok)}).`, `413×531 पिक्सल (3.5 × 4.5 सेमी) की ${p.a} से ${p.b} KB की फोटो बनाएँ: इनमें से ${p.ok.length} फॉर्म इसे ऐसे ही स्वीकार करते हैं (${nm(p.ok)})।`)}</p><p>${c.t(`A signature of 560×210 pixels between ${s.a} and ${s.b} KB fits ${s.ok.length} of them (${nm(s.ok)}).`, `560×210 पिक्सल का ${s.a} से ${s.b} KB का हस्ताक्षर ${s.ok.length} फॉर्म में चलता है (${nm(s.ok)})।`)}</p><p>${c.t(`Both can be made with the ${link(c, "photo-resizer", "photo resizer")}.`, `दोनों ${link(c, "photo-resizer", "फोटो रिसाइज़र")} से बन जाते हैं।`)}</p>`],
      [c.t("Forms that take the photo live", "जिन फॉर्म में फोटो लाइव ली जाती है"), `<p>${c.t(`${nm(live)} no longer take a photo file: the form opens your camera. NTA exams, UPSC, the banks and NBEMS take a live photo as well as the file. Sit in front of a plain light wall, with the light in front of you, and keep the camera at eye level.`, `${nm(live)} अब फोटो की फाइल नहीं लेते: फॉर्म आपका कैमरा खोलता है। NTA की परीक्षाएँ, UPSC, बैंक और NBEMS फाइल के साथ लाइव फोटो भी लेते हैं। सादी हल्के रंग की दीवार के सामने बैठें, रोशनी सामने से आए और कैमरा आँखों की ऊँचाई पर रखें।`)}</p>`],
      [c.t("Where these numbers come from", "ये आँकड़े कहाँ से हैं"), `<p>${c.t(`Every limit was read in the official document named on the page of that form, last on ${day(CHECKED, c)}. Where two official documents differ, the page says so and the tool makes a file that meets both. If your notice prints another number, the notice is right: tell us through the <a href="/contact/">contact page</a>.`, `हर सीमा उस फॉर्म के पेज पर लिखे आधिकारिक दस्तावेज़ से ली गई है, आखिरी बार ${day(CHECKED, c)} को। जहाँ दो आधिकारिक दस्तावेज़ अलग बताते हैं, वहाँ पेज पर यह लिखा है और टूल ऐसी फाइल बनाता है जो दोनों में चले। आपके नोटिस में दूसरा नंबर हो, तो नोटिस सही है: हमें <a href="/contact/">संपर्क पेज</a> से बताएँ।`)}</p>`],
    ],
    faq: [
      { q: c.t("Which exam forms do not need a photo upload any more?", "किन फॉर्म में अब फोटो अपलोड नहीं करनी होती?"), a: c.t(`${nm(live).replace(/<[^>]+>/g, "")}: they take the photo live with your camera. The signature is still uploaded.`, `${nm(live).replace(/<[^>]+>/g, "")}: इनमें फोटो कैमरे से लाइव ली जाती है। हस्ताक्षर अब भी अपलोड होता है।`) },
      { q: c.t("What is passport size in pixels?", "पासपोर्ट साइज़ फोटो पिक्सल में कितनी होती है?"), a: c.t("3.5 × 4.5 cm is 413×531 pixels at 300 DPI and 276×354 pixels at 200 DPI. Passport Seva itself asks for 630×810 pixels, which is the same shape.", "3.5 × 4.5 सेमी 300 DPI पर 413×531 पिक्सल और 200 DPI पर 276×354 पिक्सल होता है। पासपोर्ट सेवा खुद 630×810 पिक्सल माँगती है, जिसका आकार वही है।") },
      { q: c.t("Is 1 KB 1,000 or 1,024 bytes?", "1 KB में 1,000 बाइट होते हैं या 1,024?"), a: c.t("Portals count it both ways. Files made with our tools stay inside the limit either way.", "पोर्टल दोनों तरह से गिनते हैं। हमारे टूल से बनी फाइल दोनों गिनती में सीमा के अंदर रहती है।") },
    ],
    related: ["photo-resizer", "signature-resizer", "passport-size-photo-maker", "photo-signature-joiner", "jpg-to-pdf", "add-name-date-on-photo"],
  };
}

/* ---- the joined picture (MPESB and others) ---- */
const JOINS = [
  { n: ["MPESB (Vyapam): 200×300, 30–200 KB", "MPESB (व्यापम): 200×300, 30–200 KB"], w: 200, h: 300, min: 30, max: 200, dpi: 200, lay: "below", strip: 1 },
  { n: ["Tall, up to 50 KB: 300×450", "खड़ी, 50 KB तक: 300×450"], w: 300, h: 450, min: 0, max: 50, dpi: 200, lay: "below" },
  { n: ["Tall, up to 100 KB: 413×620", "खड़ी, 100 KB तक: 413×620"], w: 413, h: 620, min: 0, max: 100, dpi: 300, lay: "below" },
  { n: ["Side by side, up to 100 KB: 800×500", "अगल-बगल, 100 KB तक: 800×500"], w: 800, h: 500, min: 0, max: 100, dpi: 300, lay: "side" },
];
function joiner(c, v, own) {
  const slot = (s) => `<div class="kit-slot"><b>${s[0]}</b>${drop(c, s[1])}<div class="kit-work" hidden>${stage(c)}${ctl(c)}</div></div>`;
  return wrap({ lang: c.lang, mode: "join", presets: JOINS.map(({ n, ...r }) => r) }, `  <div class="kit-pair">${slot([c.t("1. Photo", "1. फोटो"), c.t("Choose your photo", "अपनी फोटो चुनें")])}${slot([c.t("2. Signature", "2. हस्ताक्षर"), c.t("Choose a photo of your signature", "हस्ताक्षर की फोटो चुनें")])}</div>
  <div class="kit-free"><div class="tool-grid">
    <label class="chk"><input type="checkbox" name="strip"${v.strip ? " checked" : ""}> ${c.t("Print name and date on the photo", "फोटो पर नाम और तारीख लिखें")}</label>
    <label class="o-s">${c.t("Name", "नाम")}<input type="text" name="name" maxlength="40" autocomplete="name"></label><label class="o-s">${c.t("Date of the photo", "फोटो की तारीख")}<input type="date" name="date"></label>
    <label class="chk"><input type="checkbox" name="clean" checked> ${c.t("Make the paper of the signature white", "हस्ताक्षर का कागज़ सफ़ेद करें")}</label></div>
    <details class="kit-more"${own ? "" : " open"}><summary>${c.t("Size and layout", "साइज़ और लेआउट")}</summary><div class="tool-grid"><label class="full">${c.t("Ready-made sizes", "तैयार साइज़")}<select name="p">${own ? "" : `<option value="">${c.t("Own size", "अपना साइज़")}</option>`}${JOINS.map((j, i) => `<option value="${i}"${i === v.preset ? " selected" : ""}>${esc(c.t(...j.n))}</option>`).join("")}</select></label>
    ${field(c.t("Width (pixels)", "चौड़ाई (पिक्सल)"), "w", v.w)}${field(c.t("Height (pixels)", "ऊँचाई (पिक्सल)"), "h", v.h)}${pick(c.t("Signature", "हस्ताक्षर"), "lay", [["below", c.t("below the photo", "फोटो के नीचे")], ["side", c.t("next to the photo", "फोटो के बगल में")]], v.lay || "below")}${field(c.t("Minimum KB", "न्यूनतम KB"), "min", v.min || "")}${field(c.t("Maximum KB", "अधिकतम KB"), "max", v.max)}${field("DPI", "dpi", v.dpi)}</div></details></div>
  <p class="kit-main-say" aria-live="polite"></p>${result(c)}
  <p class="tool-note">${c.t("Nothing is uploaded: both pictures stay on your own device.", "कुछ भी अपलोड नहीं होता: दोनों तस्वीरें आपके डिवाइस में ही रहती हैं।")}</p>`);
}

/* ---- the general tools ---- */
const BIG = ["ssc", "rrb", "ibps", "sbi", "upsc", "neet", "jee-main", "cuet-ug", "ctet", "gds"];
const exam = (id) => EXAMS.find((e) => e.id === id);
/** Lists of forms by a test on their files: rows for a table. */
const formsWith = (c, test) => EXAMS.flatMap((e) => e.files.filter((f) => test(f, e)).map((f) => ({ e, f })));
const formRows = (c, L) => L.map(({ e, f }) => [link(c, e.slug, esc(c.t(...e.short))), esc(c.t(...f.t)), `<span class="nw">${kbShort(f)}</span>${small(dims(f, c)[0] || "")}`]);
const heads = (c) => [c.t("Form", "फॉर्म"), c.t("File", "फाइल"), c.t("Limit", "सीमा")];
const SIGN_HOW = (c) => ul([c.t("Sign with a black pen on plain white paper, as large as you normally do. No lined paper.", "सादे सफ़ेद कागज़ पर काले पेन से, सामान्य आकार में हस्ताक्षर करें। लाइन वाला कागज़ न लें।"), c.t("Lay the paper flat near a window and photograph it from straight above, without flash. Keep the shadow of your hand and phone off the paper.", "कागज़ को खिड़की के पास समतल रखें और ठीक ऊपर से, बिना फ़्लैश के फोटो लें। हाथ और फ़ोन की परछाईं कागज़ पर न पड़े।"), c.t("Choose the photo here. The tool finds the signature, turns the paper white and crops around it. Check the frame and download.", "फोटो यहाँ चुनें। टूल हस्ताक्षर ढूँढकर कागज़ को सफ़ेद करता है और उसके आसपास क्रॉप करता है। फ्रेम देखें और डाउनलोड करें।"), c.t("Sign the same way in the exam hall: many boards compare the two.", "परीक्षा केंद्र पर भी वैसे ही हस्ताक्षर करें: कई बोर्ड दोनों का मिलान करते हैं।")]);

function general(c) {
  const t = c.t, L = [], hub = link(c, HUB, t("photo and signature size for every form", "हर फॉर्म का फोटो और हस्ताक्षर साइज़"));
  const UP = { q: t("Is my photo uploaded anywhere?", "क्या मेरी फोटो कहीं अपलोड होती है?"), a: t("No. The page works inside your browser, and the photo never leaves your phone or computer. It even works with the internet switched off once the page is open.", "नहीं। यह पेज आपके ब्राउज़र के अंदर काम करता है और फोटो आपके फ़ोन या कंप्यूटर से बाहर नहीं जाती। पेज खुलने के बाद इंटरनेट बंद करके भी यह चलता है।") };
  const FACE = { q: t("Does the tool change my face or the background?", "क्या यह टूल मेरा चेहरा या बैकग्राउंड बदलता है?"), a: t("No. It only crops, turns and scales the photo. Several boards refuse edited photos, so take the picture in front of a plain white or light wall.", "नहीं। यह फोटो को केवल क्रॉप करता, घुमाता और छोटा-बड़ा करता है। कई बोर्ड बदली हुई फोटो नहीं मानते, इसलिए फोटो सादी सफ़ेद या हल्की दीवार के सामने लें।") };
  const PADQ = { q: t("My file is below the minimum KB. What happens?", "मेरी फाइल न्यूनतम KB से छोटी है। अब क्या होगा?"), a: t("The tool saves at full quality and, if the file is still too small, fills it up with empty data until the minimum is reached. The picture itself does not change.", "टूल पूरी क्वालिटी में सेव करता है, और फाइल फिर भी छोटी हो, तो उसमें खाली डेटा जोड़कर न्यूनतम सीमा पूरी कर देता है। फोटो खुद नहीं बदलती।") };

  /* photo resizer */
  { const P = presetList(c, (f) => !f.pdf), v = { k: "photo", w: 200, h: 230, min: 20, max: 50 };
    L.push({ slug: "photo-resizer", short: t("Photo and signature resizer", "फोटो और सिग्नेचर रिसाइज़र"), cat: CAT, date: DATE,
      h1: t("Photo and Signature Resizer for Exam Forms", "सरकारी फॉर्म के लिए फोटो और सिग्नेचर रिसाइज़र"),
      title: t("Photo Resizer 20 KB to 50 KB for Exam Forms (Free)", "फोटो साइज कम करें: 20 KB से 50 KB, फॉर्म के लिए"),
      desc: t(`Resize your photo and signature to the exact pixels and KB. Choose your form (NEET, JEE, CUET, UPSC, IBPS, SBI, SSC and ${EXAMS.length - 7} more) or type your own size. Free, nothing is uploaded.`, `फोटो और हस्ताक्षर को सही पिक्सल और KB में बदलें। अपना फॉर्म चुनें (NEET, JEE, CUET, UPSC, IBPS, SBI, SSC और ${EXAMS.length - 7} दूसरे) या अपना साइज़ लिखें। मुफ़्त, बिना अपलोड।`),
      intro: t("Choose your form or type the size it asks for, pick the photo, move it into the frame and download a JPG inside the limits.", "अपना फॉर्म चुनें या माँगा गया साइज़ लिखें, फोटो चुनें, उसे फ्रेम में बैठाएँ और सीमा के अंदर की JPG डाउनलोड करें।"),
      body: kit(c, [{ k: "photo", t: "", w: 200, h: 230, min: 20, max: 50, file: "photo", canStrip: 1 }], { presets: P.map((o) => o.r), free: free(c, v, { list: P, first: t("Choose your form, or set your own size", "अपना फॉर्म चुनें, या अपना साइज़ भरें") }) }),
      article: [
        [t("What the big forms ask for", "बड़े फॉर्म में क्या माँगा जाता है"), table([t("Form", "फॉर्म"), t("Photo", "फोटो"), t("Signature", "हस्ताक्षर")], BIG.map((id) => { const e = exam(id), g = (k) => { const f = e.files.find((q) => q.k === k); return k === "photo" && e.livePhoto ? t("live, no file", "लाइव, फाइल नहीं") : f ? `${kbShort(f)}${small(dims(f, c)[0] || "")}` : "–"; }; return [link(c, e.slug, esc(t(...e.short))), g("photo"), g("sign")]; })) + `<p>${t(`All ${EXAMS.length} forms with their official sources: ${hub}.`, `सभी ${EXAMS.length} फॉर्म और उनके आधिकारिक स्रोत: ${hub}।`)}</p>`],
        [t("Why a form refuses a photo", "फॉर्म फोटो क्यों नहीं लेता"), t("The upload page checks three things by itself: the file type (almost always JPG), the size in KB and often the pixels. A phone photo has 2 to 5 MB and several thousand pixels, so it fails. After that people look at the photo: blurred pictures, shadows, caps, dark glasses and a coloured background are the usual reasons for rejection. The tool settles the first part and shows a tick for each point; the second part is up to the photo you take.", "अपलोड पेज तीन बातें खुद जाँचता है: फाइल का प्रकार (लगभग हमेशा JPG), KB में साइज़ और अक्सर पिक्सल। मोबाइल की फोटो 2 से 5 MB और हज़ारों पिक्सल की होती है, इसलिए वह नहीं लगती। इसके बाद फोटो को देखा जाता है: धुंधली फोटो, परछाईं, टोपी, काला चश्मा और रंगीन बैकग्राउंड रिजेक्ट होने के आम कारण हैं। पहला हिस्सा यह टूल संभाल लेता है और हर बात पर सही का निशान दिखाता है; दूसरा हिस्सा आपकी फोटो पर निर्भर है।")],
        [t("How to take a photo that is accepted", "ऐसी फोटो कैसे लें जो स्वीकार हो"), ul([t("Stand about half a metre in front of a plain white or light wall, with the light coming from the front.", "सादी सफ़ेद या हल्की दीवार से लगभग आधा मीटर आगे खड़े हों, रोशनी सामने से आए।"), t("Let someone else take the picture from about 1.5 metres, with the camera at eye level. Selfies distort the face, and some boards refuse them.", "किसी और से लगभग 1.5 मीटर की दूरी से फोटो खिंचवाएँ, कैमरा आँखों की ऊँचाई पर हो। सेल्फी में चेहरा टेढ़ा लगता है, और कुछ बोर्ड उसे नहीं मानते।"), t("Look straight ahead, eyes open, both ears visible, no cap or dark glasses.", "सीधे देखें, आँखें खुली, दोनों कान दिखें, टोपी या काला चश्मा नहीं।"), t("Use the same photo for the admit card and the later stages, and keep a few prints.", "एडमिट कार्ड और आगे के चरणों के लिए वही फोटो रखें और कुछ प्रिंट संभालकर रखें।")])],
      ],
      faq: [
        { q: t("What photo size do SSC and Railway forms need?", "SSC और रेलवे फॉर्म के लिए फोटो का साइज़ क्या है?"), a: t("None: both take the photo live with your camera and no longer accept a file. You upload only the signature, 10 to 20 KB for SSC and 30 to 49 KB for the Railway boards.", "कोई साइज़ नहीं: दोनों कैमरे से लाइव फोटो लेते हैं और फोटो की फाइल नहीं लेते। केवल हस्ताक्षर अपलोड होता है, SSC में 10 से 20 KB और रेलवे में 30 से 49 KB।") },
        PADQ, FACE, UP],
      related: [HUB, "signature-resizer", "passport-size-photo-maker", "resize-image-to-50kb", "photo-signature-joiner", "jpg-to-pdf"] });
  }
  /* signature resizer */
  { const P = presetList(c, (f) => ["sign", "thumb", "decl"].includes(f.k)), S1 = formsWith(c, (f) => f.k === "sign");
    L.push({ slug: "signature-resizer", short: t("Signature resizer", "सिग्नेचर रिसाइज़र"), cat: CAT, date: DATE,
      h1: t("Signature Resizer: 10 KB to 20 KB, 140×60 Pixels", "सिग्नेचर रिसाइज़र: 10 KB से 20 KB, 140×60 पिक्सल"),
      title: t("Signature Resizer 10 KB to 20 KB (140×60) Online", "सिग्नेचर साइज़ 10 KB से 20 KB करें (140×60)"),
      desc: t("Turn a phone photo of your signature into a clean JPG of 10–20 KB: the tool finds the signature, makes the paper white and sets the pixels. Limits of every big form included.", "मोबाइल से ली गई हस्ताक्षर की फोटो को 10–20 KB की साफ़ JPG बनाएँ: टूल हस्ताक्षर ढूँढता है, कागज़ सफ़ेद करता है और पिक्सल सेट करता है। हर बड़े फॉर्म की सीमा शामिल।"),
      intro: t("Sign on white paper, photograph it and choose the picture. The tool finds the signature, makes the paper white and saves a JPG at the size your form asks for.", "सफ़ेद कागज़ पर हस्ताक्षर करें, फोटो लें और यहाँ चुनें। टूल हस्ताक्षर ढूँढता है, कागज़ सफ़ेद करता है और आपके फॉर्म के साइज़ में JPG सेव करता है।"),
      body: kit(c, [{ k: "sign", t: "", w: 140, h: 60, min: 10, max: 20, file: "signature" }], { pick: t("Choose a photo of your signature", "हस्ताक्षर की फोटो चुनें"), presets: P.map((o) => o.r), free: free(c, { k: "sign", w: 140, h: 60, min: 10, max: 20 }, { list: P, first: t("Choose your form, or set your own size", "अपना फॉर्म चुनें, या अपना साइज़ भरें") }) }),
      article: [
        [t("How to photograph a signature", "हस्ताक्षर की फोटो कैसे लें"), SIGN_HOW(c)],
        [t("Signature size by form", "किस फॉर्म में हस्ताक्षर कितने KB का"), table(heads(c), formRows(c, S1))],
        [t("Signatures that are refused", "कौन से हस्ताक्षर मान्य नहीं होते"), t("IBPS, SBI, RBI, GATE, the Railway boards and the Uttar Pradesh commissions do not accept a signature in capital letters. GATE, UPPSC, UPSSSC and NBEMS also refuse initials: they want the full signature. SSC, the Railway boards and India Post reject blurred or unclear ones.", "IBPS, SBI, RBI, GATE, रेलवे और उत्तर प्रदेश के आयोग कैपिटल अक्षरों में किया गया हस्ताक्षर नहीं मानते। GATE, UPPSC, UPSSSC और NBEMS केवल इनिशियल भी नहीं मानते: उन्हें पूरा हस्ताक्षर चाहिए। SSC, रेलवे और डाक विभाग धुंधले या अस्पष्ट हस्ताक्षर रद्द करते हैं।")],
      ],
      faq: [
        { q: t("How do I make my signature 20 KB?", "हस्ताक्षर को 20 KB कैसे करें?"), a: t("Choose the photo of your signature above and set the maximum to 20 KB. The tool crops around the ink and picks the best quality that stays below 20 KB.", "ऊपर हस्ताक्षर की फोटो चुनें और अधिकतम 20 KB रखें। टूल स्याही के आसपास क्रॉप करता है और 20 KB से नीचे की सबसे अच्छी क्वालिटी चुनता है।") },
        { q: t("Can I sign on the phone screen instead?", "क्या फ़ोन की स्क्रीन पर हस्ताक्षर कर सकते हैं?"), a: t("Better not. The forms ask for a signature in ink on paper, GATE rules out digital signatures, and the signature is compared with yours in the exam hall.", "बेहतर है न करें। फॉर्म कागज़ पर स्याही से किया हस्ताक्षर माँगते हैं, GATE में डिजिटल सिग्नेचर मना है, और परीक्षा केंद्र पर हस्ताक्षर का मिलान होता है।") },
        PADQ, UP],
      related: ["signature-background-cleaner", "photo-resizer", HUB, "photo-signature-joiner", "resize-image-to-20kb", "increase-image-size-in-kb"] });
  }
  /* passport-size photo + sheet */
  L.push({ slug: "passport-size-photo-maker", short: t("Passport-size photo maker", "पासपोर्ट साइज़ फोटो मेकर"), cat: CAT, date: DATE,
    h1: t("Passport Size Photo Maker: 3.5 × 4.5 cm, with Print Sheet", "पासपोर्ट साइज़ फोटो मेकर: 3.5 × 4.5 सेमी, प्रिंट शीट के साथ"),
    title: t("Passport Size Photo Maker: 3.5×4.5 cm + 4×6, A4 Sheet", "पासपोर्ट साइज़ फोटो बनाएँ: 3.5×4.5 सेमी, A4 शीट"),
    desc: t("Make a passport-size photo of 3.5 × 4.5 cm (413×531 pixels) from a phone photo, then print 8 copies on 4×6 inch paper or 30 on A4. Free, nothing is uploaded.", "मोबाइल की फोटो से 3.5 × 4.5 सेमी (413×531 पिक्सल) की पासपोर्ट साइज़ फोटो बनाएँ और 4×6 इंच पर 8 या A4 पर 30 फोटो प्रिंट करें। मुफ़्त, बिना अपलोड।"),
    intro: t("Choose a photo, move it until the head fills the oval, and download it for the form or as a sheet for printing.", "फोटो चुनें, उसे तब तक खिसकाएँ जब तक सिर गोले में भर न जाए, फिर फॉर्म के लिए या प्रिंट शीट के रूप में डाउनलोड करें।"),
    body: kit(c, [{ k: "photo", t: "", w: 413, h: 531, min: 0, max: 100, dpi: 300, file: "passport-photo", canStrip: 1, sheet: 1 }], { sheet: "3.5x4.5", free: free(c, { k: "photo", w: 3.5, h: 4.5, u: "cm", dpi: 300, max: 100 }, { fold: t("Another size or KB limit", "दूसरा साइज़ या KB सीमा") }) }),
    article: [
      [t("Passport size in cm, mm, inch and pixels", "पासपोर्ट साइज़: सेमी, मिमी, इंच और पिक्सल"), table([t("Use", "कहाँ"), t("Size", "साइज़"), t("Pixels", "पिक्सल")], [[t("Most Indian forms", "भारत के ज़्यादातर फॉर्म"), t("3.5 × 4.5 cm (35 × 45 mm, 1.38 × 1.77 inch)", "3.5 × 4.5 सेमी (35 × 45 मिमी, 1.38 × 1.77 इंच)"), t("413×531 at 300 DPI, 276×354 at 200 DPI", "300 DPI पर 413×531, 200 DPI पर 276×354")], [link(c, "passport-photo-size", t("Indian passport application", "भारतीय पासपोर्ट आवेदन")), t("same shape (7:9)", "यही आकार (7:9)"), "630×810"], [link(c, "pan-card-photo-signature-size", t("PAN card", "पैन कार्ड")), t("2.5 × 3.5 cm", "2.5 × 3.5 सेमी"), t("197×276 at 200 DPI", "200 DPI पर 197×276")], [link(c, "uppsc-photo-signature-size", "UPPSC OTR"), t("5 × 6 cm", "5 × 6 सेमी"), t("394×472 at 200 DPI", "200 DPI पर 394×472")]])],
      [t("How to print the sheet", "शीट कैसे प्रिंट करें"), t("Download the 4×6 inch sheet and give it to a photo shop as a normal 4×6 print: you get 8 photos with thin cutting lines. The A4 sheet holds 30 and is meant for glossy paper in your own printer. Set the printer to 100% or “actual size”; “fit to page” makes every photo a little smaller.", "4×6 इंच की शीट डाउनलोड करें और फोटो की दुकान पर सामान्य 4×6 प्रिंट की तरह दें: काटने की पतली लाइनों के साथ 8 फोटो मिलेंगी। A4 शीट पर 30 फोटो आती हैं, इसे अपने प्रिंटर में ग्लॉसी पेपर पर छापें। प्रिंटर में 100% या “actual size” चुनें; “fit to page” से हर फोटो थोड़ी छोटी हो जाती है।")],
      [t("How the photo should look", "फोटो कैसी होनी चाहिए"), t("Plain white or light background, face straight to the camera, eyes open, both ears visible, no cap or dark glasses. The head should fill 70 to 80% of the height. Take the picture from about 1.5 metres and zoom in here, because a close selfie makes the nose and forehead look larger.", "सादा सफ़ेद या हल्का बैकग्राउंड, चेहरा सीधा कैमरे की ओर, आँखें खुली, दोनों कान दिखें, टोपी या काला चश्मा नहीं। सिर ऊँचाई के 70 से 80% हिस्से में हो। फोटो लगभग 1.5 मीटर दूर से लें और यहाँ ज़ूम करें, क्योंकि पास की सेल्फी में नाक और माथा बड़ा दिखता है।")],
    ],
    faq: [
      { q: t("What is passport size photo size in pixels?", "पासपोर्ट साइज़ फोटो पिक्सल में कितनी होती है?"), a: t("413×531 pixels at 300 DPI, which prints as exactly 3.5 × 4.5 cm. For an online form 276×354 pixels (200 DPI) is also enough.", "300 DPI पर 413×531 पिक्सल, जो छपने पर ठीक 3.5 × 4.5 सेमी होती है। ऑनलाइन फॉर्म के लिए 276×354 पिक्सल (200 DPI) भी काफ़ी है।") },
      { q: t("How many passport photos fit on a 4×6 inch print?", "4×6 इंच के प्रिंट पर कितनी पासपोर्ट फोटो आती हैं?"), a: t("Eight, in two rows of four with a small gap for cutting. An A4 sheet holds 30.", "आठ, चार-चार की दो कतारों में, काटने के लिए थोड़ी जगह के साथ। A4 शीट पर 30 आती हैं।") },
      { q: t("Can I use this photo for the Indian passport application?", "क्या यह फोटो भारतीय पासपोर्ट के आवेदन में चलेगी?"), a: t("Passport Seva asks for 630×810 pixels with the face at 80 to 85%. Use our passport page, which is set to that size.", "पासपोर्ट सेवा 630×810 पिक्सल माँगती है, जिसमें चेहरा 80 से 85% हो। इसके लिए हमारा पासपोर्ट वाला पेज लें, वह इसी साइज़ पर सेट है।") }, FACE],
    related: ["passport-photo-size", "photo-resizer", HUB, "add-name-date-on-photo", "resize-image-in-cm", "pan-card-photo-signature-size"] });

  /* one page per KB limit people search for */
  for (const n of [10, 20, 30, 40, 50, 100, 150, 200, 300, 500]) {
    const cap = Math.min(2600, Math.max(400, Math.round(Math.sqrt(n * 1000) * 4.6))), F = formsWith(c, (f) => f.max === n), jpg = F.filter(({ f }) => !f.pdf), names = [...new Set(F.map(({ e }) => t(...e.short)))];
    L.push({ slug: `resize-image-to-${n}kb`, short: t(`Resize image to ${n} KB`, `फोटो को ${n} KB करें`), cat: CAT_KB, date: DATE,
      h1: t(`Resize Image to ${n} KB`, `फोटो का साइज़ ${n} KB करें`), title: t(`Resize Image to ${n} KB Online (JPG, Free)`, `फोटो को ${n} KB में बदलें: JPG साइज़ ${n} KB करें`),
      desc: t(`Compress a photo, signature or document picture to under ${n} KB. For ${names.slice(0, 4).join(", ")} and other forms with a ${n} KB limit. Free, the picture stays on your device.`, `फोटो, हस्ताक्षर या दस्तावेज़ की तस्वीर को ${n} KB से कम करें। ${names.slice(0, 4).join(", ")} जैसे ${n} KB सीमा वाले फॉर्म के लिए। मुफ़्त, तस्वीर आपके डिवाइस में ही रहती है।`),
      intro: t(`Choose a picture and download it as a JPG just under ${n} KB. If your form also names pixels or a minimum KB, set them under “More options”.`, `तस्वीर चुनें और उसे ${n} KB से थोड़ी कम की JPG में डाउनलोड करें। फॉर्म में पिक्सल या न्यूनतम KB भी लिखा हो, तो “और विकल्प” में भरें।`),
      body: kit(c, [{ k: "any", t: "", min: 0, max: n, file: `photo-${n}kb` }], { pick: t("Choose a picture", "फोटो चुनें"), free: free(c, { k: "any", max: n }, { fold: t("More options: pixels, cm, minimum KB, signature", "और विकल्प: पिक्सल, सेमी, न्यूनतम KB, हस्ताक्षर") }) }),
      article: [
        [t(`Forms with a limit of ${n} KB`, `किन फॉर्म में ${n} KB की सीमा है`), table(heads(c), formRows(c, F)) + `<p>${t(`These pages have the tool set to all limits of the form, not only the KB. More: ${hub}.`, `इन पेजों पर टूल फॉर्म की सभी सीमाओं पर सेट है, केवल KB पर नहीं। और देखें: ${hub}।`)}</p>`],
        [t(`How good does a photo look at ${n} KB?`, `${n} KB में फोटो कैसी दिखती है?`), n <= 30 ? t(`${n} KB is little. Pictures of up to about ${cap} pixels on the longer side stay clear, so the tool first makes the picture smaller and only then lowers the quality. ${jpg.some(({ f }) => f.k === "sign") ? "For a signature on white paper it is plenty." : ""} Crop away what is not needed: every part of the background uses up KB.`, `${n} KB कम होता है। लंबी तरफ़ लगभग ${cap} पिक्सल तक की तस्वीर साफ़ रहती है, इसलिए टूल पहले तस्वीर छोटी करता है और उसके बाद ही क्वालिटी घटाता है। ${jpg.some(({ f }) => f.k === "sign") ? "सफ़ेद कागज़ पर किए हस्ताक्षर के लिए यह काफ़ी है।" : ""} फालतू हिस्सा क्रॉप कर दें: बैकग्राउंड का हर हिस्सा भी KB लेता है।`)
          : t(`Good enough for any form. The tool keeps up to about ${cap} pixels on the longer side and chooses the highest quality that stays under ${n} KB${n >= 200 ? ", so small print on certificates remains readable" : ", so a face stays sharp"}. A picture that is already smaller is only checked and saved as JPG.`, `किसी भी फॉर्म के लिए ठीक है। टूल लंबी तरफ़ लगभग ${cap} पिक्सल तक रखता है और ${n} KB से नीचे की सबसे ऊँची क्वालिटी चुनता है${n >= 200 ? ", इसलिए प्रमाणपत्र के छोटे अक्षर भी पढ़े जा सकते हैं" : ", इसलिए चेहरा साफ़ रहता है"}। जो तस्वीर पहले से छोटी है, उसे केवल जाँचकर JPG में सेव किया जाता है।`)],
      ],
      faq: [
        { q: t(`How do I reduce a photo to ${n} KB?`, `फोटो को ${n} KB कैसे करें?`), a: t(`Choose the photo above. The page makes a JPG just under ${n} KB in a second or two and shows its exact size. Press Download and use that file in the form.`, `ऊपर फोटो चुनें। पेज एक-दो सेकंड में ${n} KB से थोड़ी कम की JPG बनाता है और उसका सही साइज़ दिखाता है। डाउनलोड करें और वही फाइल फॉर्म में लगाएँ।`) },
        { q: t(`The form still says the file is larger than ${n} KB. Why?`, `फॉर्म अब भी कह रहा है कि फाइल ${n} KB से बड़ी है। क्यों?`), a: t(`Usually the original was chosen again. Look for the new file in your Downloads folder: its name starts with photo-${n}kb. Files made here stay below the limit whether the site counts 1,000 or 1,024 bytes to a KB.`, `अक्सर गलती से असली फोटो फिर चुन ली जाती है। Downloads फ़ोल्डर में नई फाइल देखें: उसका नाम photo-${n}kb से शुरू होता है। यहाँ बनी फाइल सीमा के अंदर रहती है, चाहे साइट 1 KB में 1,000 बाइट गिने या 1,024।`) }, UP],
      related: ["photo-resizer", HUB, ...[20, 50, 100, 200].filter((k) => k !== n).map((k) => `resize-image-to-${k}kb`), "increase-image-size-in-kb"].slice(0, 6) });
  }

  /* photo and signature in one picture */
  L.push({ slug: "photo-signature-joiner", short: t("Photo and signature joiner", "फोटो और सिग्नेचर जोड़ें"), cat: CAT, date: DATE,
    h1: t("Join Photo and Signature in One Image", "फोटो और हस्ताक्षर को एक इमेज में जोड़ें"), title: t("Photo and Signature Joiner: One JPG, Any KB (Free)", "फोटो और सिग्नेचर एक साथ जोड़ें: एक JPG, सही KB"),
    desc: t("Put your photo and signature into one JPG, signature below or beside the photo, with name and date if you need them. Set for MPESB (Vyapam), or choose your own pixels and KB.", "फोटो और हस्ताक्षर को एक ही JPG में जोड़ें, हस्ताक्षर नीचे या बगल में, ज़रूरत हो तो नाम और तारीख के साथ। MPESB (व्यापम) के लिए तैयार, या अपने पिक्सल और KB चुनें।"),
    intro: t("Some forms want photo and signature in a single file. Choose both pictures, and the tool puts them together at the right size.", "कुछ फॉर्म फोटो और हस्ताक्षर एक ही फाइल में माँगते हैं। दोनों तस्वीरें चुनें, टूल उन्हें सही साइज़ में जोड़ देता है।"),
    body: joiner(c, { w: 300, h: 450, min: "", max: 50, dpi: 200, preset: 1 }),
    article: [
      [t("Which forms want a joined picture?", "किन फॉर्म में जुड़ी हुई इमेज चाहिए?"), t(`The Madhya Pradesh Employees Selection Board (MPESB, earlier Vyapam) asks for it: photo above, signature below, 30 to 200 KB, with name and date on the photo. ${link(c, "mp-esb-photo-signature-size", "The MPESB rules")} are on their own page. SSC, IBPS, SBI, UPSC and the NTA exams want separate files, so don't join them for those.`, `मध्य प्रदेश कर्मचारी चयन मंडल (MPESB, पहले व्यापम) यही माँगता है: ऊपर फोटो, नीचे हस्ताक्षर, 30 से 200 KB, फोटो पर नाम और तारीख। ${link(c, "mp-esb-photo-signature-size", "MPESB के नियम")} अलग पेज पर हैं। SSC, IBPS, SBI, UPSC और NTA की परीक्षाओं में अलग-अलग फाइलें लगती हैं, उनके लिए इन्हें न जोड़ें।`)],
      [t("How it works", "यह कैसे काम करता है"), ul([t("Choose the photo and move it until the head sits well in its frame.", "फोटो चुनें और उसे तब तक खिसकाएँ जब तक सिर फ्रेम में सही न बैठ जाए।"), t("Choose the picture of the signature. The tool finds the ink and makes the paper white.", "हस्ताक्षर की तस्वीर चुनें। टूल स्याही ढूँढता है और कागज़ सफ़ेद करता है।"), t("Set the size your form asks for, or take a ready-made one, and download the finished JPG.", "फॉर्म में माँगा गया साइज़ भरें या तैयार साइज़ चुनें और बनी हुई JPG डाउनलोड करें।")])],
    ],
    faq: [
      { q: t("Can I put the signature next to the photo?", "क्या हस्ताक्षर फोटो के बगल में रख सकते हैं?"), a: t("Yes. Under “Size and layout” choose “next to the photo”. The photo takes the left half and the signature the right.", "हाँ। “साइज़ और लेआउट” में “फोटो के बगल में” चुनें। बाईं ओर फोटो और दाईं ओर हस्ताक्षर आएगा।") },
      { q: t("How do I keep the joined image under 50 KB?", "जुड़ी हुई इमेज 50 KB से कम कैसे रखें?"), a: t("Set the maximum to 50 KB. The tool picks the best quality below it; 300×450 pixels looks good at that size.", "अधिकतम 50 KB रखें। टूल उससे नीचे की सबसे अच्छी क्वालिटी चुनता है; इस साइज़ में 300×450 पिक्सल अच्छा दिखता है।") }, UP],
    related: ["mp-esb-photo-signature-size", "add-name-date-on-photo", "photo-resizer", "signature-background-cleaner", HUB, "jpg-to-pdf"] });

  /* name and date on the photo */
  { const P = [{ g: "state", r: { ...rule(exam("kerala-psc").files[0], c), u: `${c.p}/tools/kerala-psc-photo-size/`, n: t("Kerala PSC: all rules and the official source", "केरल PSC: सारे नियम और आधिकारिक स्रोत") }, s: t("Kerala PSC: photo, 150×200, ≤ 30 KB", "केरल PSC: फोटो, 150×200, ≤ 30 KB") }];
    L.push({ slug: "add-name-date-on-photo", short: t("Name and date on photo", "फोटो पर नाम और तारीख"), cat: CAT, date: DATE,
      h1: t("Add Name and Date on Photo", "फोटो पर नाम और तारीख लिखें"), title: t("Add Name and Date on Photo Online for Forms (Free)", "फोटो पर नाम और तारीख लिखें (फॉर्म के लिए, मुफ़्त)"),
      desc: t("Print your name and the date of the photo on a white strip at the bottom, as Kerala PSC, MPESB and some other forms ask, and save it in the right pixels and KB. Free, no upload.", "फोटो के नीचे सफ़ेद पट्टी पर अपना नाम और फोटो की तारीख लिखें, जैसा केरल PSC, MPESB और कुछ दूसरे फॉर्म माँगते हैं, और सही पिक्सल व KB में सेव करें। मुफ़्त, बिना अपलोड।"),
      intro: t("Choose your photo, type the name and pick the date it was taken. Both are printed in black on a white strip at the bottom of the photo.", "फोटो चुनें, नाम लिखें और फोटो लेने की तारीख चुनें। दोनों फोटो के नीचे सफ़ेद पट्टी पर काले अक्षरों में छप जाते हैं।"),
      body: kit(c, [{ k: "photo", t: "", w: 413, h: 531, min: 20, max: 50, file: "photo-name-date", strip: 1, canStrip: 1 }], { presets: P.map((o) => o.r), free: free(c, { k: "photo", w: 413, h: 531, min: 20, max: 50 }, { list: P, first: t("Any form: set your own size", "कोई भी फॉर्म: अपना साइज़ भरें") }) }),
      article: [
        [t("Which forms need name and date?", "किन फॉर्म में नाम और तारीख चाहिए?"), t(`${link(c, "kerala-psc-photo-size", "Kerala PSC")} (name and date at the bottom, 150×200 pixels, up to 30 KB) and ${link(c, "mp-esb-photo-signature-size", "MPESB")} (on the joined photo and signature). UPSC asked for it in some earlier notices, for example CDS I 2025, but its current upload instructions do not. The NTA bulletins we read (NEET, JEE Main, CUET, UGC NET) do not mention it, and neither do IBPS and SBI: leave the photo plain there.`, `${link(c, "kerala-psc-photo-size", "केरल PSC")} (नीचे नाम और तारीख, 150×200 पिक्सल, 30 KB तक) और ${link(c, "mp-esb-photo-signature-size", "MPESB")} (फोटो और हस्ताक्षर की जुड़ी हुई इमेज पर)। UPSC ने कुछ पुराने नोटिस में यह माँगा था, जैसे CDS I 2025, पर उसके मौजूदा अपलोड निर्देशों में नहीं है। NTA के जो बुलेटिन हमने पढ़े (NEET, JEE Main, CUET, UGC NET), उनमें इसका ज़िक्र नहीं है, और IBPS व SBI में भी नहीं: वहाँ सादी फोटो लगाएँ।`)],
        [t("Which date is meant?", "कौन सी तारीख लिखनी है?"), t("The day the photo was taken, not the day you fill in the form. Write it as day-month-year, for example 05-01-2027; the tool does that for you.", "वह दिन जब फोटो ली गई, न कि फॉर्म भरने का दिन। इसे दिन-महीना-साल में लिखें, जैसे 05-01-2027; टूल यही रूप लिखता है।")],
      ],
      faq: [
        { q: t("Can I write the name by hand on the photo?", "क्या फोटो पर हाथ से नाम लिख सकते हैं?"), a: t("Kerala PSC asks for name and date printed legibly at the bottom, so print them. A pen on glossy paper smudges and is hard to read at 150×200 pixels.", "केरल PSC नीचे साफ़ छपा हुआ नाम और तारीख माँगता है, इसलिए उसे छापें। ग्लॉसी कागज़ पर पेन फैल जाता है और 150×200 पिक्सल में पढ़ा नहीं जाता।") },
        { q: t("Does the strip cover my chin?", "क्या पट्टी से ठोड़ी ढक जाती है?"), a: t("It covers the lowest part of the frame, about a fifth of the height for two lines. Move the photo up a little so that the shoulders, not the chin, are behind it.", "पट्टी फ्रेम का सबसे निचला हिस्सा लेती है, दो लाइनों के लिए लगभग पाँचवाँ हिस्सा। फोटो को थोड़ा ऊपर खिसकाएँ, ताकि पट्टी के पीछे ठोड़ी नहीं, कंधे रहें।") }, UP],
      related: ["kerala-psc-photo-size", "mp-esb-photo-signature-size", "photo-signature-joiner", "passport-size-photo-maker", "photo-resizer", HUB] });
  }

  /* JPG to PDF */
  { const seen = new Set(), F = formsWith(c, (f) => f.pdf), P = F.filter(({ f }) => { const k = `${f.min}-${f.max}`; if (seen.has(k)) return false; seen.add(k); return true; }).map(({ f }) => ({ min: f.min, max: f.max, n: [...new Set(F.filter((q) => q.f.min === f.min && q.f.max === f.max).map((q) => t(...q.e.short)))] }));
    L.push({ slug: "jpg-to-pdf", short: t("JPG to PDF in KB", "JPG से PDF (KB में)"), cat: CAT, date: DATE,
      h1: t("JPG to PDF: Certificates in 50 KB to 300 KB", "JPG से PDF: प्रमाणपत्र 50 KB से 300 KB में"), title: t("JPG to PDF 50 KB to 300 KB for Exam Forms (Free)", "JPG से PDF बनाएँ: 50 KB से 300 KB, फॉर्म के लिए"),
      desc: t("Turn phone photos of certificates and marksheets into one PDF inside the KB limit of your form: NEET and JEE 50–300 KB, IBPS and SBI up to 500 KB. Free, nothing is uploaded.", "प्रमाणपत्र और मार्कशीट की मोबाइल फोटो से एक PDF बनाएँ, आपके फॉर्म की KB सीमा के अंदर: NEET और JEE में 50–300 KB, IBPS और SBI में 500 KB तक। मुफ़्त, बिना अपलोड।"),
      intro: t("Photograph each page, choose the pictures in order and download one A4 PDF that stays inside the KB limit. The paper is made white and the print dark, like a scan.", "हर पेज की फोटो लें, क्रम से चुनें और KB सीमा के अंदर की एक A4 PDF डाउनलोड करें। कागज़ सफ़ेद और अक्षर गहरे हो जाते हैं, स्कैन की तरह।"),
      body: wrap({ lang: c.lang, mode: "pdf", items: [{ k: "doc", pdf: 1, t: "", min: 50, max: 300, file: "certificate" }], presets: P.map(({ min, max }) => ({ min, max })) }, `  <div class="kit-free tool-grid"><label class="full">${t("Limit of your form", "आपके फॉर्म की सीमा")}<select name="p"><option value="">${t("Own limit", "अपनी सीमा")}</option>${P.map((q, i) => `<option value="${i}"${i ? "" : " selected"}>${esc(`${kbShort(q)}: ${q.n.slice(0, 5).join(", ")}`)}</option>`).join("")}</select></label>${field(t("Minimum KB", "न्यूनतम KB"), "min", 50)}${field(t("Maximum KB", "अधिकतम KB"), "max", 300)}<label>${t("File name", "फाइल का नाम")}<input type="text" name="f" value="certificate" maxlength="40"></label></div>
  <div class="kit-pdf">${drop(c, t("Choose photos of the certificate", "प्रमाणपत्र की फोटो चुनें"))}</div>
  <p class="tool-note">${t("Nothing is uploaded: the PDF is made on your own device.", "कुछ भी अपलोड नहीं होता: PDF आपके ही डिवाइस पर बनती है।")}</p>`),
      article: [
        [t("PDF size by form", "किस फॉर्म में PDF कितने KB की"), table([t("Form", "फॉर्म"), t("Documents", "दस्तावेज़"), t("Limit", "सीमा")], F.map(({ e, f }) => [link(c, e.slug, esc(t(...e.short))), esc(f.n ? t(...f.n) : ""), `<span class="nw">${kbShort(f)}</span>`]))],
        [t("How to photograph a certificate", "प्रमाणपत्र की फोटो कैसे लें"), ul([t("Lay the certificate on a dark, flat surface in daylight. Take it out of the plastic cover: it reflects.", "प्रमाणपत्र को दिन की रोशनी में गहरे रंग की समतल जगह पर रखें। प्लास्टिक कवर से निकाल लें: उसमें चमक आती है।"), t("Hold the phone straight above it, so that the edges run parallel to the edges of the picture.", "फ़ोन को ठीक ऊपर रखें, ताकि कागज़ के किनारे तस्वीर के किनारों के बराबर रहें।"), t("Fill the frame with the paper. What is not in the picture needs no KB.", "फ्रेम को कागज़ से भरें। जो तस्वीर में नहीं है, वह KB नहीं लेता।"), t("Open the finished PDF and read the smallest print before you upload it.", "तैयार PDF खोलें और अपलोड करने से पहले सबसे छोटे अक्षर पढ़कर देखें।")])],
        [t("UPSC wants fixed file names", "UPSC में फाइल का नाम तय है"), `<p>${t(`UPSC takes a PDF only under its own name: board_certificate for the matriculation certificate, caste_certificate, disability_certificate, name_change. Type it in the field above; the rest is on the ${link(c, "upsc-photo-signature-size", "UPSC page")}.`, `UPSC में PDF तय नाम से ही लगती है: मैट्रिक प्रमाणपत्र के लिए board_certificate, फिर caste_certificate, disability_certificate, name_change। ऊपर नाम वाली जगह में यही लिखें; बाकी नियम ${link(c, "upsc-photo-signature-size", "UPSC पेज")} पर हैं।`)}</p>`],
      ],
      faq: [
        { q: t("How do I reduce a PDF to 300 KB?", "PDF को 300 KB कैसे करें?"), a: t("Take the photos or screenshots of its pages and make the PDF again here with a maximum of 300 KB. The tool lowers the size of the pictures until the whole file fits.", "उसके पेजों की फोटो या स्क्रीनशॉट लें और यहाँ अधिकतम 300 KB रखकर फिर से PDF बनाएँ। टूल तस्वीरों को तब तक छोटा करता है जब तक पूरी फाइल सीमा में न आ जाए।") },
        { q: t("Can I put several pages into one PDF?", "क्या एक PDF में कई पेज जोड़ सकते हैं?"), a: t("Yes. Choose several pictures at once or add them one after another, and change the order with the arrow. The KB limit counts for the whole file, so fewer pages look better.", "हाँ। एक साथ कई तस्वीरें चुनें या एक-एक करके जोड़ें, और तीर से क्रम बदलें। KB की सीमा पूरी फाइल पर लागू होती है, इसलिए कम पेज ज़्यादा साफ़ दिखते हैं।") },
        { q: t("The PDF is below 50 KB. Will the form take it?", "PDF 50 KB से छोटी है। क्या फॉर्म इसे लेगा?"), a: t("Not if the form has a minimum of 50 KB. The tool notices this and fills the file up to the minimum without changing the page.", "अगर फॉर्म में न्यूनतम 50 KB है, तो नहीं। टूल यह देख लेता है और पेज बदले बिना फाइल को न्यूनतम सीमा तक भर देता है।") }, UP],
      related: ["neet-photo-signature-size", "upsc-photo-signature-size", "jkssb-photo-signature-size", "photo-resizer", "resize-image-to-300kb", HUB] });
  }

  /* more KB */
  { const F = formsWith(c, (f) => !f.pdf && (f.min || 0) >= 20).sort((a, b) => b.f.min - a.f.min);
    L.push({ slug: "increase-image-size-in-kb", short: t("Increase image size in KB", "फोटो का KB बढ़ाएँ"), cat: CAT, date: DATE,
      h1: t("Increase Image Size in KB Without Changing It", "फोटो बदले बिना उसका KB बढ़ाएँ"), title: t("Increase Image Size in KB Online (10 KB to 50 KB)", "फोटो का साइज़ KB में बढ़ाएँ (10 KB से 50 KB)"),
      desc: t("Is your photo or signature smaller than the minimum KB? Raise it to 20, 30, 50 or 100 KB in one step. The picture stays exactly the same. Free, nothing is uploaded.", "फोटो या हस्ताक्षर न्यूनतम KB से छोटा है? एक ही बार में उसे 20, 30, 50 या 100 KB करें। तस्वीर वही रहती है। मुफ़्त, बिना अपलोड।"),
      intro: t("Forms with a minimum refuse files that are too small. Type the KB you need, choose the picture and download it at that size.", "जिन फॉर्म में न्यूनतम KB होता है, वे छोटी फाइल नहीं लेते। जितना KB चाहिए लिखें, तस्वीर चुनें और उसी साइज़ में डाउनलोड करें।"),
      body: wrap({ lang: c.lang, mode: "grow" }, `  <div class="tool-grid">${field(t("Make it at least (KB)", "कम से कम इतने KB करें"), "kb", 30, 'max="10240"')}${pick(t("How", "कैसे"), "way", [["same", t("keep the picture exactly as it is", "तस्वीर को वैसा ही रखें")], ["more", t("enlarge the picture (more pixels)", "तस्वीर बड़ी करें (ज़्यादा पिक्सल)")]], "same")}</div>
  ${drop(c, t("Choose the picture", "तस्वीर चुनें"))}${result(c)}
  <p class="tool-note">${t("Nothing is uploaded: the file is changed on your own device.", "कुछ भी अपलोड नहीं होता: फाइल आपके ही डिवाइस पर बदलती है।")}</p>`),
      article: [
        [t("Forms with a high minimum", "किन फॉर्म में न्यूनतम सीमा ज़्यादा है"), table(heads(c), formRows(c, F)) + `<p>${t("If the form also names pixels, use the page of that form: it sets pixels and KB in one go.", "फॉर्म में पिक्सल भी लिखे हों, तो उस फॉर्म का पेज लें: वहाँ पिक्सल और KB एक साथ सेट होते हैं।")}</p>`],
        [t("Two ways, and which one to take", "दो तरीके, और कौन सा चुनें"), t("“Keep the picture” adds empty data to the file, which every photo program ignores. Pixels and quality stay the same, so it is right when only the KB are missing. “Enlarge” makes more pixels out of the picture and saves it in high quality. Take it when the form also asks for a larger picture; it cannot add detail that was never there, so a new, sharper photo is always better.", "“तस्वीर को वैसा ही रखें” फाइल में खाली डेटा जोड़ता है, जिसे हर फोटो प्रोग्राम छोड़ देता है। पिक्सल और क्वालिटी वही रहती है, इसलिए जब केवल KB कम हों, तब यही सही है। “तस्वीर बड़ी करें” उसी तस्वीर से ज़्यादा पिक्सल बनाकर ऊँची क्वालिटी में सेव करता है। फॉर्म बड़ी तस्वीर भी माँगे, तब इसे चुनें; जो डिटेल फोटो में थी ही नहीं, वह इससे नहीं आती, इसलिए नई और साफ़ फोटो हमेशा बेहतर है।")],
      ],
      faq: [
        { q: t("How do I increase a photo from 10 KB to 20 KB?", "फोटो को 10 KB से 20 KB कैसे करें?"), a: t("Type 20, choose the photo and download it. The new file has just over 20 KB and shows exactly the same picture.", "20 लिखें, फोटो चुनें और डाउनलोड करें। नई फाइल 20 KB से थोड़ी ज़्यादा की होगी और उसमें ठीक वही तस्वीर दिखेगी।") },
        { q: t("Will the form accept a file that was filled up?", "क्या भरी हुई फाइल को फॉर्म स्वीकार करेगा?"), a: t("It is a normal JPG file with a normal comment block, so the upload check sees the right type and size. What counts afterwards is whether the photo itself is clear.", "यह एक सामान्य JPG फाइल है जिसमें सामान्य कमेंट ब्लॉक होता है, इसलिए अपलोड की जाँच में प्रकार और साइज़ सही मिलता है। उसके बाद यही देखा जाता है कि फोटो साफ़ है या नहीं।") }, UP],
      related: ["rrb-photo-signature-size", "rajasthan-photo-signature-size", "isro-photo-signature-size", "photo-resizer", "signature-resizer", "resize-image-to-50kb"] });
  }

  /* cm, mm, inch */
  { const px = (w, h, d) => x(K.target({ cm: [w, h], dpi: d })), C = [[2.5, 3.5], [3.5, 4.5], [3.5, 1.5], [3, 3], [3.6, 5], [4, 2], [4.5, 2], [5, 6], [6, 2], [6, 3], [7.5, 2.5], [10, 5]], who = (w, h) => formsWith(c, (f) => f.cm && f.cm[0] === w && f.cm[1] === h).filter((q, i, A) => A.findIndex((z) => z.e === q.e) === i).slice(0, 4).map(({ e }) => esc(t(...e.short))).join(", ");
    L.push({ slug: "resize-image-in-cm", short: t("Resize image in cm", "फोटो सेमी में बदलें"), cat: CAT, date: DATE,
      h1: t("Resize Image in cm, mm or Inch", "फोटो को सेमी, मिमी या इंच में बदलें"), title: t("Resize Image in cm, mm, Inch with DPI and KB (Free)", "फोटो साइज़ सेमी, मिमी, इंच में बदलें (DPI, KB)"),
      desc: t("Type width and height in cm, mm or inch, choose the DPI and a KB limit, and get a JPG that prints at exactly that size. With a table of cm to pixels for exam forms.", "चौड़ाई और ऊँचाई सेमी, मिमी या इंच में लिखें, DPI और KB सीमा चुनें और ठीक उसी साइज़ में छपने वाली JPG पाएँ। परीक्षा फॉर्म के लिए सेमी से पिक्सल की तालिका के साथ।"),
      intro: t("Many notices give the size in centimetres, but a file has pixels. Type the cm and the DPI, and the tool does the sum and the cropping.", "कई नोटिस में साइज़ सेंटीमीटर में लिखा होता है, पर फाइल पिक्सल में होती है। सेमी और DPI लिखें, हिसाब और क्रॉप टूल कर देगा।"),
      body: kit(c, [{ k: "photo", t: "", w: 276, h: 354, min: 0, max: 50, dpi: 200, file: "photo", canStrip: 1 }], { free: free(c, { k: "photo", w: 3.5, h: 4.5, u: "cm", dpi: 200, max: 50 }) }),
      article: [
        [t("cm to pixels for common sizes", "आम साइज़: सेमी से पिक्सल"), table([t("Size in cm", "साइज़ सेमी में"), "200 DPI", "300 DPI"], C.map(([w, h]) => [`${w} × ${h}${small(who(w, h))}`, px(w, h, 200), px(w, h, 300)])) + `<p>${t("The sum: cm ÷ 2.54 × DPI = pixels.", "हिसाब: सेमी ÷ 2.54 × DPI = पिक्सल।")}</p>`],
        [t("Which DPI should I take?", "कौन सा DPI चुनें?"), t(`Take the one your notice names; most say 200. If it names none, 200 is right for uploads and 300 for photos you want to print. DPI alone does not make a picture sharper, it only says how large the pixels are printed. To change just that number, use the ${link(c, "image-dpi-converter", "DPI converter")}.`, `जो आपके नोटिस में लिखा हो वही लें; ज़्यादातर में 200 होता है। न लिखा हो, तो अपलोड के लिए 200 और प्रिंट के लिए 300 सही है। केवल DPI बढ़ाने से फोटो साफ़ नहीं होती, वह सिर्फ़ बताता है कि पिक्सल कितने बड़े छपेंगे। केवल यही नंबर बदलना हो, तो ${link(c, "image-dpi-converter", "DPI कन्वर्टर")} लें।`)],
      ],
      faq: [
        { q: t("What is 3.5 × 4.5 cm in pixels?", "3.5 × 4.5 सेमी कितने पिक्सल होता है?"), a: t("276×354 pixels at 200 DPI and 413×531 pixels at 300 DPI.", "200 DPI पर 276×354 पिक्सल और 300 DPI पर 413×531 पिक्सल।") },
        { q: t("What is 6 × 2 cm in pixels for a signature?", "हस्ताक्षर के लिए 6 × 2 सेमी कितने पिक्सल होता है?"), a: t(`${px(6, 2, 200)} pixels at 200 DPI and ${px(6, 2, 300)} at 300 DPI.`, `200 DPI पर ${px(6, 2, 200)} और 300 DPI पर ${px(6, 2, 300)} पिक्सल।`) }, UP],
      related: ["image-dpi-converter", "passport-size-photo-maker", "photo-resizer", "uppsc-photo-signature-size", "ojas-photo-signature-size", HUB] });
  }

  /* DPI */
  { const F = formsWith(c, (f) => (f.dpi && !f.dpin) || f.dpis);
    L.push({ slug: "image-dpi-converter", short: t("DPI converter", "DPI कन्वर्टर"), cat: CAT, date: DATE,
      h1: t("Image DPI Converter: Set 200 or 300 DPI", "फोटो DPI कन्वर्टर: 200 या 300 DPI करें"), title: t("Image DPI Converter: Change to 200 or 300 DPI Online", "फोटो का DPI बदलें: 200 या 300 DPI ऑनलाइन"),
      desc: t("See the DPI of a JPG or PNG and change it to 200, 300 or any other value. The picture itself is not touched, so nothing gets blurred. Free, nothing is uploaded.", "JPG या PNG का DPI देखें और उसे 200, 300 या किसी भी नंबर पर बदलें। तस्वीर खुद नहीं बदलती, इसलिए धुंधली नहीं होती। मुफ़्त, बिना अपलोड।"),
      intro: t("Choose a picture: you see its present DPI, and the download carries the new one. Pixels and quality stay the same.", "तस्वीर चुनें: उसका मौजूदा DPI दिखेगा और डाउनलोड की गई फाइल में नया DPI होगा। पिक्सल और क्वालिटी वही रहती है।"),
      body: wrap({ lang: c.lang, mode: "dpi" }, `  <div class="tool-grid">${pick(t("New DPI", "नया DPI"), "dpi", [72, 96, 100, 150, 200, 300, 600].map((d) => [d, `${d} DPI`]), 200)}</div>
  ${drop(c, t("Choose a JPG or PNG", "JPG या PNG चुनें"))}${result(c)}
  <p class="tool-note">${t("Nothing is uploaded: the file is changed on your own device.", "कुछ भी अपलोड नहीं होता: फाइल आपके ही डिवाइस पर बदलती है।")}</p>`),
      article: [
        [t("Forms that name a DPI", "किन फॉर्म में DPI लिखा है"), table([t("Form", "फॉर्म"), t("File", "फाइल"), "DPI"], F.map(({ e, f }) => [link(c, e.slug, esc(t(...e.short))), esc(t(...f.t)), f.dpis || `${f.dpi} DPI`]))],
        [t("What DPI means", "DPI का मतलब"), t("DPI (dots per inch) is a note inside the file that tells a printer how many pixels go into one inch. A photo of 413×531 pixels is 3.5 × 4.5 cm at 300 DPI and 14.6 × 18.7 cm at 72 DPI, but it is the same picture. That is why changing the DPI does not improve a blurred scan: for that you have to scan again at a higher setting or take a sharper photo.", "DPI (डॉट्स पर इंच) फाइल के अंदर लिखा एक नंबर है, जो प्रिंटर को बताता है कि एक इंच में कितने पिक्सल छापने हैं। 413×531 पिक्सल की फोटो 300 DPI पर 3.5 × 4.5 सेमी और 72 DPI पर 14.6 × 18.7 सेमी होती है, पर तस्वीर वही है। इसलिए DPI बदलने से धुंधला स्कैन साफ़ नहीं होता: उसके लिए ऊँची सेटिंग पर दोबारा स्कैन करें या साफ़ फोटो लें।")],
      ],
      faq: [
        { q: t("How do I check the DPI of a photo?", "फोटो का DPI कैसे देखें?"), a: t("Choose it above. The first line under the picture shows the present DPI, or “not stated” when the file carries none, which is common for phone photos and WhatsApp pictures.", "उसे ऊपर चुनें। तस्वीर के नीचे पहली लाइन में मौजूदा DPI दिखता है, या “नहीं लिखा”, अगर फाइल में DPI है ही नहीं। मोबाइल और WhatsApp की तस्वीरों में ऐसा अक्सर होता है।") },
        { q: t("Does a higher DPI increase the KB?", "क्या DPI बढ़ाने से KB बढ़ता है?"), a: t("No. Only a number in the file changes, so the size stays the same to within a few bytes.", "नहीं। फाइल में केवल एक नंबर बदलता है, इसलिए साइज़ लगभग वही रहता है।") }, UP],
      related: ["resize-image-in-cm", "photo-resizer", "uppsc-photo-signature-size", "tnpsc-photo-signature-size", "pan-card-photo-signature-size", HUB] });
  }

  /* clean signature */
  L.push({ slug: "signature-background-cleaner", short: t("Signature background cleaner", "सिग्नेचर बैकग्राउंड साफ़ करें"), cat: CAT, date: DATE,
    h1: t("Clean Signature: White or Transparent Background", "साफ़ हस्ताक्षर: सफ़ेद या पारदर्शी बैकग्राउंड"), title: t("Signature Background Remover: White or Transparent PNG", "सिग्नेचर का बैकग्राउंड हटाएँ: सफ़ेद या पारदर्शी PNG"),
    desc: t("Remove shadows and grey paper from a photo of your signature. Save it as JPG on white for forms or as a transparent PNG for Word and PDF. Free, the picture stays on your device.", "हस्ताक्षर की फोटो से परछाईं और मटमैला कागज़ हटाएँ। फॉर्म के लिए सफ़ेद JPG या Word और PDF के लिए पारदर्शी PNG में सेव करें। मुफ़्त, तस्वीर आपके डिवाइस में ही रहती है।"),
    intro: t("Choose a photo of your signature. The tool removes shadows, makes the paper white or transparent and crops around the ink.", "हस्ताक्षर की फोटो चुनें। टूल परछाईं हटाता है, कागज़ को सफ़ेद या पारदर्शी बनाता है और स्याही के आसपास क्रॉप करता है।"),
    body: kit(c, [{ k: "sign", t: "", w: 600, h: 200, min: 0, max: 100, dpi: 200, alpha: 1, file: "signature-clean" }], { alpha: 1, pick: t("Choose a photo of your signature", "हस्ताक्षर की फोटो चुनें"), free: free(c, { k: "sign", w: 600, h: 200, dpi: 200, max: 100 }, { fold: t("Pixels and KB", "पिक्सल और KB") }) }),
    article: [
      [t("How to photograph a signature", "हस्ताक्षर की फोटो कैसे लें"), SIGN_HOW(c)],
      [t("JPG or PNG?", "JPG या PNG?"), t(`Exam and job forms want JPG, and JPG always has a background, here a pure white one. A transparent PNG is for letters, invoices and PDF files, where the signature should lie on top of the text. If your form names pixels and KB, make the final file with the ${link(c, "signature-resizer", "signature resizer")}.`, `परीक्षा और नौकरी के फॉर्म JPG माँगते हैं, और JPG में हमेशा बैकग्राउंड होता है, यहाँ बिल्कुल सफ़ेद। पारदर्शी PNG पत्र, बिल और PDF के लिए है, जहाँ हस्ताक्षर टेक्स्ट के ऊपर रखा जाता है। फॉर्म में पिक्सल और KB लिखे हों, तो आखिरी फाइल ${link(c, "signature-resizer", "सिग्नेचर रिसाइज़र")} से बनाएँ।`)],
    ],
    faq: [
      { q: t("Can I turn blue ink into black?", "क्या नीली स्याही को काला कर सकते हैं?"), a: t("Yes, choose “Black” under Ink. Many notices ask for black ink; signing again with a black pen is the cleaner way if you still can.", "हाँ, “स्याही” में “काली” चुनें। कई नोटिस काली स्याही माँगते हैं; हो सके, तो काले पेन से दोबारा हस्ताक्षर करना बेहतर है।") },
      { q: t("Why are parts of my signature missing?", "हस्ताक्षर के कुछ हिस्से गायब क्यों हैं?"), a: t("The pen was too light for the paper. Use a pen that writes dark, or take the photo again in better light.", "कागज़ के मुकाबले स्याही हल्की थी। गहरा लिखने वाला पेन लें या बेहतर रोशनी में फिर से फोटो लें।") }, UP],
    related: ["signature-resizer", "photo-signature-joiner", "photo-resizer", "jpg-to-pdf", "resize-image-to-20kb", HUB] });
  return L;
}

/** Hindi pages exist for all of these except the less searched KB sizes, which would only repeat each other. */
const HI_SKIP = [10, 30, 40, 150, 300, 500].map((n) => `resize-image-to-${n}kb`);
function tools(lang) {
  const c = ctx(lang), L = [...general(c), hubDef(c), ...EXAMS.map((e) => examDef(e, c))];
  if (!c.hi) return L;
  return L.filter((d) => !HI_SKIP.includes(d.slug)).map((d) => ({ ...d, related: (d.related || []).filter((r) => !HI_SKIP.includes(r)) }));
}
const SLUGS = tools("hi").map((d) => d.slug);
module.exports = { tools, SLUGS, HUB, GRID, EXAMS, forOrg: require("./formspecs.js").forOrg, answer, ctx, best, shared, made, dims, DATE };
