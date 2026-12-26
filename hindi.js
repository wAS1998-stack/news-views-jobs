/* ==================================================================
   hindi.js — the Hindi edition (/hi/).
   Pages exist only for entries the automation has translated (job.hi /
   update.hi), so there are never half-English "Hindi" pages. Each Hindi page
   is paired with its English page via hreflang. JobPosting schema stays on
   the English page only, so Google Jobs never sees a duplicate posting.
   ================================================================== */
const HI_MONTHS = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
function hiDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso + "T00:00:00");
  return isNaN(d) ? String(iso) : `${d.getDate()} ${HI_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
const HI_TYPES = {
  result: { label: "रिजल्ट", plural: "सरकारी रिजल्ट", h1: "सरकारी रिजल्ट", seo: "Sarkari Result" },
  "admit-card": { label: "एडमिट कार्ड", plural: "एडमिट कार्ड", h1: "एडमिट कार्ड", seo: "Admit Card" },
  "answer-key": { label: "आंसर की", plural: "आंसर की", h1: "आंसर की", seo: "Answer Key" },
  "exam-date": { label: "परीक्षा तिथि", plural: "परीक्षा तिथि", h1: "परीक्षा तिथि और शेड्यूल", seo: "Exam Date" },
};

/* Hindi names for the state and qualification browse pages (/hi/state/, /hi/qualification/). */
const HI_STATES = {
  "all-india": "अखिल भारतीय / केंद्र सरकार", "andhra-pradesh": "आंध्र प्रदेश", "arunachal-pradesh": "अरुणाचल प्रदेश", assam: "असम",
  bihar: "बिहार", chhattisgarh: "छत्तीसगढ़", delhi: "दिल्ली", goa: "गोवा", gujarat: "गुजरात", haryana: "हरियाणा",
  "himachal-pradesh": "हिमाचल प्रदेश", jharkhand: "झारखंड", karnataka: "कर्नाटक", kerala: "केरल", "madhya-pradesh": "मध्य प्रदेश",
  maharashtra: "महाराष्ट्र", manipur: "मणिपुर", meghalaya: "मेघालय", mizoram: "मिज़ोरम", nagaland: "नागालैंड", odisha: "ओडिशा",
  punjab: "पंजाब", rajasthan: "राजस्थान", sikkim: "सिक्किम", "tamil-nadu": "तमिलनाडु", telangana: "तेलंगाना", tripura: "त्रिपुरा",
  "uttar-pradesh": "उत्तर प्रदेश", uttarakhand: "उत्तराखंड", "west-bengal": "पश्चिम बंगाल", "jammu-kashmir": "जम्मू-कश्मीर",
};
const HI_STATE_SHORT = { "uttar-pradesh": "यूपी", "madhya-pradesh": "एमपी", "himachal-pradesh": "एचपी", "andhra-pradesh": "एपी" };
const HI_QUALS = {
  "10th-pass": { name: "10वीं पास", seo: "10th Pass Govt Jobs",
    intro: ["10वीं पास उम्मीदवारों के लिए रेलवे, डाक विभाग (GDS), सेना और अर्धसैनिक बल, राज्य पुलिस और कई राज्य विभागों में नियमित रूप से भर्तियाँ निकलती हैं। इन परीक्षाओं में आमतौर पर गणित, रीज़निंग, सामान्य ज्ञान और भाषा के सवाल आते हैं।",
      "वर्दी वाली नौकरियों में शारीरिक मानक और दौड़ भी होती है, इसलिए फिटनेस की तैयारी पहले से शुरू करें। नीचे दी गई हर भर्ती के साथ ऑफिशियल लिंक है — आवेदन से पहले योग्यता और अंतिम तिथि वहीं जाँचें।"] },
  "12th-pass": { name: "12वीं पास", seo: "12th Pass Govt Jobs",
    intro: ["12वीं पास के बाद SSC CHSL, रेलवे NTPC (अंडरग्रेजुएट पद), सेना की विशेष एंट्री, पुलिस कांस्टेबल और राज्य स्तर की कई भर्तियों के लिए आवेदन किया जा सकता है। बहुत से उम्मीदवार नौकरी के साथ आगे की पढ़ाई भी पूरी करते हैं।",
      "इस स्तर की परीक्षाओं में रीज़निंग, गणित, अंग्रेज़ी/हिंदी और सामान्य जागरूकता पूछी जाती है; कुछ पदों पर टाइपिंग टेस्ट भी होता है। हर नोटिफिकेशन की योग्यता और आयु की कट-ऑफ तिथि ऑफिशियल वेबसाइट पर ज़रूर देखें।"] },
  graduate: { name: "ग्रेजुएट (स्नातक)", seo: "Graduate Govt Jobs",
    intro: ["किसी भी विषय में स्नातक डिग्री होने पर सरकारी नौकरियों के सबसे ज़्यादा विकल्प खुलते हैं — SSC CGL, बैंक PO और क्लर्क (IBPS/SBI), रेलवे के ग्रेजुएट स्तर के पद, राज्य लोक सेवा आयोग और UPSC सिविल सेवा।",
      "ज़्यादातर ग्रेजुएट स्तर की परीक्षाओं का सिलेबस मिलता-जुलता है, इसलिए एक ही तैयारी से कई परीक्षाएँ दी जा सकती हैं। नीचे हर भर्ती में पद, योग्यता, अंतिम तिथि और ऑफिशियल लिंक दिया गया है।"] },
  "engineering-diploma": { name: "इंजीनियरिंग / डिप्लोमा / ITI", seo: "Engineering, Diploma & ITI Govt Jobs",
    intro: ["इंजीनियरिंग ग्रेजुएट के लिए PSU, रेलवे तकनीकी पद, रक्षा अनुसंधान संगठन और जूनियर इंजीनियर (JE) की भर्तियाँ निकलती हैं, जबकि डिप्लोमा और ITI धारकों के लिए टेक्नीशियन, अप्रेंटिस और ट्रेड पदों पर बड़ी संख्या में भर्तियाँ होती हैं।",
      "तकनीकी परीक्षाओं में अपने ट्रेड/ब्रांच के विषयों के साथ सामान्य योग्यता भी पूछी जाती है। किस ब्रांच या ट्रेड को मान्य माना गया है, यह नोटिफिकेशन में ध्यान से पढ़ें।"] },
  "post-graduate": { name: "पोस्ट ग्रेजुएट", seo: "Post Graduate Govt Jobs",
    intro: ["मास्टर डिग्री वाले उम्मीदवारों के लिए बैंकों में स्पेशलिस्ट ऑफिसर, रिसर्च और वैज्ञानिक पद, असिस्टेंट प्रोफेसर/शिक्षक और कुछ वरिष्ठ प्रशासनिक पदों की भर्तियाँ निकलती हैं।",
      "ऐसी भर्तियाँ कम लेकिन विषय-विशेष होती हैं, इसलिए अपने विषय से जुड़ी संस्थाओं पर नज़र रखें और दस्तावेज़ तैयार रखें। अंतिम पात्रता हमेशा ऑफिशियल नोटिफिकेशन में जाँचें।"] },
};

const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []).map((v) => (typeof v === "string" ? v : v == null ? "" : String(v))).filter(Boolean);
const faqs = (x) => (Array.isArray(x) ? x : []).filter((f) => f && f.q && f.a).map((f) => ({ q: String(f.q), a: String(f.a) }));

function buildHindi(ctx) {
  const { head, foot, esc, SITE, BUILT, breadcrumbLd, faqLd, statusOf, daysLeft, isStale, adSlot, jobs, updates } = ctx;
  const { STATES = [], QUALS = [], statesOf = () => [], qualsOf = () => [] } = ctx;
  const MIN_HI = Number(SITE.minComboJobs || 3);
  const inr = (n) => (n === 0 || n) ? Number(n).toLocaleString("en-IN") : "—";
  const year = BUILT.getFullYear();
  const pages = [];
  // Hindi detail pages only while useful (build.js hasHiPage): open jobs and a few days after the last date
  const hiJobs = jobs.filter((j) => j.hi && j.hi.title && (!ctx.hiPageOk || ctx.hiPageOk(j)));
  const hiUpd = updates.filter((u) => u.hi && u.hi.title);
  // archived updates (data/updates-archive.json) keep their pages, but lists and hubs show the recent window
  const ARCH = ctx.archivedUpdateIds || new Set();
  const hiUpdRecent = hiUpd.filter((u) => !ARCH.has(u.id));
  const openJobs = hiJobs.filter((j) => statusOf(j).cls !== "closed" && !isStale(j))
    .sort((a, b) => String(b.published || "").localeCompare(String(a.published || "")));

  const faqHtml = (faq) => faq && faq.length ? `<h2 class="section-h">अक्सर पूछे जाने वाले सवाल</h2><div class="faq">${faq.map((x) =>
    `<details class="faq-item"><summary>${esc(x.q)}</summary><div class="faq-a">${esc(x.a)}</div></details>`).join("")}</div>` : "";
  // a walk-in has an interview day, not a "last date to apply" (build.js isWalkin)
  const walk = (j) => !!(ctx.isWalkin && ctx.isWalkin(j)), endHi = (j) => (walk(j) ? "वॉक-इन तिथि" : "अंतिम तिथि");
  const statusHi = (j) => { const st = statusOf(j); const d = daysLeft(j.application_end);
    return { cls: st.cls, label: st.cls === "closed" ? "बंद" : st.cls === "soon" ? (d === 0 ? (walk(j) ? "वॉक-इन आज" : "आज अंतिम दिन") : `${d} दिन बाकी`) : walk(j) ? "वॉक-इन" : "आवेदन जारी" }; };
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : "";
  const jobCardHi = (j) => { const st = statusHi(j); return `<li><a class="job" href="/hi/jobs/${esc(j.id)}/">
    <div class="job-top"><span class="org-tag">${esc(j.hi.organization || j.organization)}</span><span class="status ${st.cls}">${esc(st.label)}</span></div>
    <h2>${esc(j.hi.title)}</h2>
    <p class="post">${esc(j.hi.post_name || "")}</p>
    <div class="meta">${j.total_vacancies ? `<span class="stat"><span class="n">${inr(j.total_vacancies)}</span><span class="l">पद</span></span>` : ""}
      <span class="deadline${st.cls === "soon" ? " soon" : ""}">${j.application_end ? `${endHi(j)} <b>${hiDate(j.application_end)}</b>` : `प्रकाशित <b>${hiDate(j.published)}</b>`}</span></div></a></li>`; };
  // Long lists: rich cards for the first 40, then one line per job (keeps every job linked, pages light).
  const jobLineHi = (j) => { const st = statusHi(j); const meta = [j.total_vacancies ? `${inr(j.total_vacancies)} पद` : "", j.application_end ? `${endHi(j)} ${hiDate(j.application_end)}` : ""].filter(Boolean).join(" &middot; ");
    return `<li><a href="/hi/jobs/${esc(j.id)}/">${esc(j.hi.title)}</a>${meta ? ` <span class="jl-meta${st.cls === "soon" ? " soon" : ""}">${meta}</span>` : ""}</li>`; };
  const jobListHi = (list, rich = 40) => `<ul class="jobs">${list.slice(0, rich).map(jobCardHi).join("")}</ul>` +
    (list.length > rich ? `<h2 class="section-h more-h">और भर्तियाँ <span class="grp-count">${list.length - rich}</span></h2><ul class="joblines">${list.slice(rich).map(jobLineHi).join("")}</ul>` : "");
  const updCardHi = (u) => `<li><a class="update" href="/hi/updates/${esc(u.id)}/"><span class="upd-type upd-${u.type}">${(HI_TYPES[u.type] || {}).label || "अपडेट"}</span>
    <span class="upd-title">${esc(u.hi.title)}</span><span class="upd-meta">${esc(u.org_short || "")} &middot; ${hiDate(u.date)}</span></a></li>`;
  const examLink = (title) => { const { examOf } = require("./exams.js"); const e = examOf(title);
    return e ? `<p class="tagrow"><a class="chip" href="/hi/exam/${e.slug}/">${esc(e.name)} — सभी अपडेट (नोटिफिकेशन, एडमिट कार्ड, रिजल्ट) &rarr;</a></p>` : ""; };
  const alt = (en, hi) => [{ hreflang: "en", href: SITE.url + en }, { hreflang: "hi", href: SITE.url + hi }, { hreflang: "x-default", href: SITE.url + en }];

  /* ---- job pages ---- */
  for (const j of hiJobs) {
    // list fields may arrive as a single string from the translator: always arrays here (a string .map() crashed the build)
    const h = { ...j.hi, overview: arr(j.hi.overview), how_to_apply: arr(j.hi.how_to_apply), selection_process: arr(j.hi.selection_process),
      preparation_tips: arr(j.hi.preparation_tips), faq: faqs(j.hi.faq) }, st = statusHi(j);
    const enPath = `/jobs/${j.id}/`, hiPath = `/hi/jobs/${j.id}/`, canonical = SITE.url + hiPath;
    const vac = Number(j.total_vacancies) > 0 ? ` – ${inr(j.total_vacancies)} पद` : "";
    let title = `${h.title.split(/[:–|]/)[0].trim()}${vac}`;
    if (title.length > 62) title = title.slice(0, 60).replace(/\s+\S*$/, "");
    const desc = (h.summary || "").slice(0, 155);
    // a job in exactly one state: होम › <राज्य> सरकारी नौकरी › job (the state hub), as on the English page
    const st1 = ctx.oneStateOf ? ctx.oneStateOf(j) : null, st1Hi = st1 ? (HI_STATES[st1.slug] || st1.name) : "";
    const ld = [breadcrumbLd([{ name: "होम", url: SITE.url + "/hi/" }, st1 ? { name: `${st1Hi} सरकारी नौकरी`, url: `${SITE.url}/hi/state/${st1.slug}/` } : { name: "सरकारी नौकरी", url: SITE.url + "/hi/" }, { name: h.title, url: canonical }])];
    if (h.faq && h.faq.length) ld.push(faqLd(h.faq));
    const srcH = ctx.srcHostOf ? ctx.srcHostOf(j) : "", updH = ctx.updatedOf ? ctx.updatedOf(j) : "";
    const notAgg = (x) => x && !require("./lib.js").isAggregator(new URL(x).hostname);
    const apply = j.apply_link || j.official_website || (notAgg(j.source) ? j.source : "");
    pages.push({ path: `hi/jobs/${j.id}/index.html`, url: canonical, html: head({ lang: "hi", title: `${title} | ${SITE.name}`, desc, canonical, ld, ogType: "article",
      alternates: alt(enPath, hiPath), langSwitch: enPath }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/hi/">सरकारी नौकरी</a> &nbsp;&rsaquo;&nbsp; ${st1 ? `<a href="/hi/state/${st1.slug}/">${esc(st1Hi)} सरकारी नौकरी</a> &nbsp;&rsaquo;&nbsp; ` : ""}${esc(h.organization || j.organization)}</p>
  <div class="detail-head">
    <div class="headline-row"><span class="org-tag">${esc(h.organization || j.organization)}</span><span class="status ${st.cls}">${esc(st.label)}</span></div>
    <h1>${esc(h.title)}</h1>
    <p class="provenance">${srcH ? `स्रोत: ${esc(srcH)} &middot; ` : ""}प्रकाशित ${hiDate(j.published)}${updH ? ` &middot; अपडेट ${hiDate(updH)}` : ""}</p>
    ${j.notice_status && ctx.statusBanner ? ctx.statusBanner(j, "hi") : ""}
    ${st.cls === "closed" && !j.notice_status ? `<div class="closed-notice"><strong>यह भर्ती बंद हो चुकी है।</strong> ${j.application_end ? `${walk(j) ? "वॉक-इन की तिथि" : "आवेदन की अंतिम तिथि"} ${hiDate(j.application_end)} थी।` : "इसका नोटिस 45 दिन से अधिक पुराना है।"} <a href="/hi/">नई सरकारी नौकरियाँ देखें</a>।</div>` : ""}
    ${ctx.keyFacts ? ctx.keyFacts(j, "hi", { cta: st.cls !== "closed" }) : ""}
    <p class="lede">${esc(h.summary)}</p>
  </div>
  ${String(h.summary || "").length >= 100 ? adSlot("hi-job-top") : ""}
  ${(h.overview || []).length ? `<div class="prose"><h2 class="section-h">भर्ती की जानकारी</h2>${h.overview.map((p) => `<p>${esc(p)}</p>`).join("")}</div>` : ""}
  <h2 class="section-h">महत्वपूर्ण विवरण</h2>
  <div class="spec"><dl>
    ${row("संस्था", esc(h.organization || j.organization))}
    ${row("पद का नाम", esc(h.post_name || j.post_name || ""))}
    ${row("कुल पद", j.total_vacancies ? `<span class="mono">${inr(j.total_vacancies)}</span>` : "")}
    ${row("योग्यता", esc(h.qualification || j.qualification || ""))}
    ${row("आयु सीमा", j.age_max ? `${j.age_min ? j.age_min + "–" : ""}${j.age_max} वर्ष` : "")}
    ${row("वेतन", esc(h.salary || j.salary || ""))}
    ${row("आवेदन शुल्क", esc(h.fee || j.fee || ""))}
    ${row("नौकरी का स्थान", esc(h.location || j.location || ""))}
    ${row("आवेदन शुरू", j.application_start ? hiDate(j.application_start) : "")}
    ${row(endHi(j), j.application_end ? `<b>${hiDate(j.application_end)}</b>` : "")}
    ${row("परीक्षा तिथि", j.exam_date ? hiDate(j.exam_date) : "")}
  </dl></div>
  ${ctx.shareRow ? ctx.shareRow({ url: canonical, title: h.title, text: ctx.jobShareText(j, "hi"), lang: "hi" }) : ""}
  ${h.eligibility_notes ? `<div class="prose"><h2 class="section-h">पात्रता</h2><p>${esc(h.eligibility_notes)}</p></div>` : ""}
  ${h.eligibility_notes && ((h.selection_process || []).length || (h.how_to_apply || []).length) ? adSlot("hi-job-mid") : ""}
  ${(h.selection_process || []).length ? `<h2 class="section-h">चयन प्रक्रिया</h2><ol class="steps">${h.selection_process.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}
  ${(h.how_to_apply || []).length ? `<h2 class="section-h">आवेदन कैसे करें</h2><ol class="steps">${h.how_to_apply.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}
  <div class="apply-bar">
    ${st.cls === "closed" ? (j.official_notification ? `<a class="btn btn-ghost" href="${esc(j.official_notification)}" target="_blank" rel="noopener nofollow">ऑफिशियल नोटिफिकेशन (संदर्भ के लिए)</a>` : "")
      : ctx.ctaHtml ? ctx.ctaHtml(j, "hi", { hint: false }) : (apply ? `<a class="btn btn-primary" href="${esc(apply)}" target="_blank" rel="noopener nofollow">ऑफिशियल वेबसाइट &uarr;</a>` : "")}
    <a class="btn btn-ghost" href="${enPath}" lang="en">Read in English</a>
  </div>
  <p class="note">आवेदन से पहले ऑफिशियल वेबसाइट पर तिथियाँ और पात्रता ज़रूर जाँच लें। ${esc(SITE.brand)} सार्वजनिक नोटिफिकेशन की जानकारी देता है, यह कोई सरकारी संस्था नहीं है।</p>
  ${(h.preparation_tips || []).length ? `<div class="prose"><h2 class="section-h">तैयारी के टिप्स</h2><ul>${h.preparation_tips.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
  ${faqHtml(h.faq)}
  ${examLink(j.title)}
  ${(() => { const sts = statesOf(j).filter((st) => HI_STATES[st.slug]); const qs = qualsOf(j).filter((q) => HI_QUALS[q.slug]);
    return sts.length || qs.length ? `<p class="tagrow">${sts.map((st) => `<a class="chip" href="/hi/state/${st.slug}/">${esc(st.slug === "all-india" ? "केंद्र सरकार की नौकरी" : (st1 && st1.slug === st.slug ? "और " + HI_STATES[st.slug] + " सरकारी नौकरियाँ" : HI_STATES[st.slug] + " सरकारी नौकरी"))}</a>`).join("")}${qs.map((q) => `<a class="chip" href="/hi/qualification/${q.slug}/">${esc(HI_QUALS[q.slug].name)} नौकरी</a>`).join("")}</p>` : ""; })()}
  <p class="cta-row"><a class="btn btn-ghost" href="/hi/tools/age-calculator/">आयु कैलकुलेटर</a> <a class="btn btn-ghost" href="/hi/tools/photo-resizer/">फोटो-सिग्नेचर रिसाइज़र</a></p>
  ${(() => { const same = st1 ? openJobs.filter((x) => x.id !== j.id && (ctx.oneStateOf(x) || {}).slug === st1.slug) : [];
    const rel = (same.length >= 3 ? same : openJobs.filter((x) => x.id !== j.id)).slice(0, 6);
    return rel.length ? `<section class="related"><h2 class="section-h">${same.length >= 3 ? `${esc(st1Hi)} की और नौकरियाँ` : "और सरकारी नौकरियाँ"}</h2><ul class="joblines">${rel.map(jobLineHi).join("")}</ul></section>` : ""; })()}
</main>` + foot() });
  }

  /* ---- update pages ---- */
  for (const u of hiUpd) {
    const h = { ...u.hi, steps: arr(u.hi.steps), details: arr(u.hi.details), faq: faqs(u.hi.faq) }, T = HI_TYPES[u.type] || HI_TYPES.result;
    const enPath = `/updates/${u.id}/`, hiPath = `/hi/updates/${u.id}/`, canonical = SITE.url + hiPath;
    const L = require("./lib.js"), notAgg = (x) => { try { return x && !L.isAggregator(new URL(x).hostname); } catch { return false; } };
    const official = (notAgg(u.official_link) && u.official_link) || (notAgg(u.official_website) && u.official_website) || L.officialHomeFor(u.title) || (notAgg(u.link) && u.link) || "";
    let title = h.title.split(/\s+[–—|-]\s+/)[0].trim(); if (title.length > 62) title = title.slice(0, 60).replace(/\s+\S*$/, "");
    const ld = [breadcrumbLd([{ name: "होम", url: SITE.url + "/hi/" }, { name: T.plural, url: `${SITE.url}/hi/updates/${u.type}/` }, { name: h.title, url: canonical }])];
    if ((h.steps || []).length) ld.push({ "@context": "https://schema.org", "@type": "HowTo", name: h.title, step: h.steps.map((t, i) => ({ "@type": "HowToStep", position: i + 1, text: t })) });
    if ((h.faq || []).length) ld.push(faqLd(h.faq));
    pages.push({ path: `hi/updates/${u.id}/index.html`, url: canonical, html: head({ lang: "hi", title: `${title} | ${SITE.name}`, desc: (h.summary || "").slice(0, 155), canonical, ld, ogType: "article",
      alternates: alt(enPath, hiPath), langSwitch: enPath }) + `
<main class="wrap article" id="main">
  <p class="crumb"><a href="/hi/">होम</a> &nbsp;&rsaquo;&nbsp; <a href="/hi/updates/${u.type}/">${T.plural}</a></p>
  <article>
    <p class="eyebrow"><span class="upd-type upd-${u.type}">${T.label}</span> &middot; ${esc(u.org_short || "")} &middot; ${hiDate(u.date)}</p>
    <h1>${esc(h.title)}</h1>
    ${ctx.srcHostOf && ctx.srcHostOf(u) ? `<p class="provenance">स्रोत: ${esc(ctx.srcHostOf(u))} &middot; प्रकाशित ${hiDate(u.date)}${ctx.updatedOf(u) ? ` &middot; अपडेट ${hiDate(ctx.updatedOf(u))}` : ""}</p>` : ""}
    <div class="prose"><p class="lede">${esc(h.summary)}</p></div>
    <p class="cta-row">${official ? `<a class="btn btn-primary" href="${esc(official)}" rel="nofollow noopener" target="_blank">ऑफिशियल वेबसाइट पर देखें &rarr;</a>` : ""} <a class="btn btn-ghost" href="${enPath}" lang="en">English</a></p>
    ${(h.steps || []).length ? `<h2 class="section-h">${T.label} कैसे डाउनलोड/चेक करें</h2><ol class="steps">${h.steps.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}
    ${(h.steps || []).length ? adSlot("hi-update-mid") : ""}
    ${(h.details || []).length ? `<div class="prose"><h2 class="section-h">उम्मीदवारों के लिए ज़रूरी बातें</h2>${h.details.map((p) => `<p>${esc(p)}</p>`).join("")}</div>` : ""}
    ${ctx.shareRow ? ctx.shareRow({ url: canonical, title: h.title, text: h.title + (u.event_date ? `\nतिथि: ${hiDate(u.event_date)}` : ""), lang: "hi" }) : ""}
    ${faqHtml(h.faq)}
    ${examLink(u.title)}
    <p class="smallprint">हमेशा ऑफिशियल वेबसाइट पर जानकारी की पुष्टि करें — ${esc(SITE.brand)} सरकारी संस्था नहीं है।</p>
    ${(() => { const rel = hiUpdRecent.filter((x) => x.id !== u.id && x.type === u.type).slice(0, 5); return rel.length ? `<section class="related"><h2 class="section-h">और ${T.plural}</h2><ul class="updates">${rel.map(updCardHi).join("")}</ul></section>` : ""; })()}
  </article>
</main>` + foot() });
  }

  /* ---- hubs ---- */
  for (const [type, T] of Object.entries(HI_TYPES)) {
    const list = hiUpdRecent.filter((u) => u.type === type);
    const canonical = `${SITE.url}/hi/updates/${type}/`;
    pages.push({ path: `hi/updates/${type}/index.html`, url: canonical, noindex: !list.length, html: head({ lang: "hi", noindex: !list.length, title: `${T.h1} ${year} – लेटेस्ट ${T.plural} (${T.seo}) | ${SITE.name}`,
      desc: `सभी सरकारी परीक्षाओं के लेटेस्ट ${T.plural} एक जगह — डाउनलोड/चेक करने का तरीका और ऑफिशियल लिंक के साथ।`, canonical,
      ld: [breadcrumbLd([{ name: "होम", url: SITE.url + "/hi/" }, { name: T.plural, url: canonical }])],
      alternates: alt(`/updates/${type}/`, `/hi/updates/${type}/`), langSwitch: `/updates/${type}/` }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/hi/">होम</a> &nbsp;&rsaquo;&nbsp; ${T.plural}</p>
  <section class="cat-head"><p class="eyebrow">${list.length} अपडेट</p><h1>${T.h1} ${year}</h1>
  <p class="lede">सरकारी परीक्षाओं के नए ${T.plural} — हर अपडेट के साथ डाउनलोड करने के आसान स्टेप और ऑफिशियल वेबसाइट का लिंक।</p>
  <p class="tagrow">${Object.entries(HI_TYPES).filter(([k]) => k !== type).map(([k, t]) => `<a class="chip" href="/hi/updates/${k}/">${t.plural}</a>`).join("")}</p></section>
  ${list.length ? `<ul class="updates">${list.map(updCardHi).join("")}</ul>` : `<p class="empty">नए अपडेट जल्द ही यहाँ दिखेंगे।</p>`}
</main>` + foot() });
  }
  {
    const canonical = `${SITE.url}/hi/`;
    const vac = openJobs.reduce((n, j) => n + (Number(j.total_vacancies) || 0), 0);
    const ld = [breadcrumbLd([{ name: "होम", url: canonical }]),
      { "@context": "https://schema.org", "@type": "CollectionPage", name: `सरकारी नौकरी ${year}`, url: canonical, inLanguage: "hi",
        mainEntity: { "@type": "ItemList", itemListElement: openJobs.slice(0, 50).map((j, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/hi/jobs/${j.id}/`, name: j.hi.title })) } }];
    const col = (title, href, items) => `<section class="glance-col"><h2><a href="${href}">${title}</a></h2><ul>${items.join("")}</ul><a class="glance-more" href="${href}">सभी देखें &rarr;</a></section>`;
    pages.push({ path: "hi/index.html", url: canonical, noindex: openJobs.length < 5, html: head({ lang: "hi", noindex: openJobs.length < 5, title: `सरकारी नौकरी ${year} – लेटेस्ट सरकारी भर्ती, रिजल्ट, एडमिट कार्ड | ${SITE.name}`,
      desc: `सरकारी नौकरी ${year}: ${openJobs.length} भर्तियाँ, ${inr(vac)}+ पद। SSC, रेलवे, बैंक, पुलिस, राज्य भर्ती — योग्यता, अंतिम तिथि, ऑफिशियल लिंक, रिजल्ट और एडमिट कार्ड हिंदी में।`, canonical, ld,
      alternates: alt("/", "/hi/"), langSwitch: "/" }) + `
<main class="wrap" id="main">
  <section class="cat-head"><p class="eyebrow">अपडेट: ${hiDate(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(BUILT))}, ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(BUILT).toUpperCase()} IST</p>
  <h1>सरकारी नौकरी ${year} — लेटेस्ट सरकारी भर्ती हिंदी में</h1>
  <p class="lede">केंद्र और राज्य सरकार की नई भर्तियाँ, रिजल्ट और एडमिट कार्ड — सरल हिंदी में, ऑफिशियल लिंक के साथ। अभी <b>${openJobs.length}</b> भर्तियों में <b>${inr(vac)}+</b> पदों पर आवेदन जारी है।</p></section>
  <div class="glance">
    ${col("नई सरकारी नौकरी", "/hi/", openJobs.slice(0, 10).map((j) => `<li><a href="/hi/jobs/${esc(j.id)}/">${esc(j.hi.title)}</a></li>`))}
    ${col("सरकारी रिजल्ट", "/hi/updates/result/", hiUpdRecent.filter((u) => u.type === "result").slice(0, 10).map((u) => `<li><a href="/hi/updates/${esc(u.id)}/">${esc(u.hi.title)}</a></li>`))}
    ${col("एडमिट कार्ड", "/hi/updates/admit-card/", hiUpdRecent.filter((u) => u.type === "admit-card").slice(0, 10).map((u) => `<li><a href="/hi/updates/${esc(u.id)}/">${esc(u.hi.title)}</a></li>`))}
  </div>
  <h2 class="section-h">आवेदन जारी — सभी भर्तियाँ</h2>
  ${openJobs.length ? jobListHi(openJobs.slice(0, 200)) + (openJobs.length > 200 ? `<p class="cta-row"><a class="btn btn-ghost" href="/jobs/" lang="en">सभी ${openJobs.length} भर्तियाँ देखें (English) &rarr;</a></p>` : "") : `<p class="empty">हिंदी में भर्तियाँ जोड़ी जा रही हैं — तब तक <a href="/" lang="en">English</a> में देखें।</p>`}
  <section class="related"><h2 class="section-h">राज्य और योग्यता के अनुसार</h2><p class="tagrow">${["uttar-pradesh", "bihar", "rajasthan", "madhya-pradesh", "haryana", "delhi", "jharkhand", "uttarakhand", "all-india"].map((s) => `<a class="chip" href="/hi/state/${s}/">${esc(s === "all-india" ? "केंद्र सरकार" : HI_STATES[s])}</a>`).join("")}<a class="chip" href="/hi/state/">सभी राज्य &rarr;</a></p>
  <p class="tagrow">${Object.entries(HI_QUALS).map(([k, q]) => `<a class="chip" href="/hi/qualification/${k}/">${esc(q.name)} नौकरी</a>`).join("")}</p></section>
  <section class="related"><h2 class="section-h">परीक्षा के अनुसार देखें</h2><p class="tagrow">${["ssc-cgl", "ssc-gd", "ssc-chsl", "ssc-mts", "rrb-ntpc", "rrb-group-d", "rrb-alp", "ibps-po", "sbi-po", "upsc-cse", "police-constable", "ctet", "india-post-gds", "agniveer"].map((s) => { const e = require("./exams.js").EXAMS.find((x) => x.slug === s); return e ? `<a class="chip" href="/hi/exam/${s}/">${esc(e.name)}</a>` : ""; }).join("")}<a class="chip" href="/hi/exam/">सभी परीक्षाएँ &rarr;</a></p></section>
  ${ctx.DSH ? ctx.DSH.home("hi") : ""}
  ${ctx.CAL ? ctx.CAL.home("hi") : ""}
  ${ctx.DA ? ctx.DA.home("hi") : ""}
  ${ctx.SAL ? ctx.SAL.home("hi") : ""}
  ${ctx.HOL ? ctx.HOL.home("hi") : ""}
  <section class="home-tools"><h2 class="section-h">🧰 मुफ़्त टूल्स</h2><ul class="tool-list">
    <li><a class="tool-card" href="/hi/tools/photo-resizer/"><b>फोटो और सिग्नेचर रिसाइज़र</b><span>अपना फॉर्म चुनें और फोटो, हस्ताक्षर सही पिक्सल और KB में बनाएँ, बिना अपलोड।</span></a></li>
    <li><a class="tool-card" href="/hi/tools/exam-photo-signature-size/"><b>किस फॉर्म में फोटो कितने KB की?</b><span>NEET, JEE, CUET, UPSC, SSC, रेलवे, IBPS और राज्य परीक्षाओं की आधिकारिक सीमाएँ।</span></a></li>
    <li><a class="tool-card" href="/hi/tools/age-calculator/"><b>आयु कैलकुलेटर</b><span>कट-ऑफ तिथि पर अपनी सटीक आयु और OBC/SC/ST छूट के साथ पात्रता जाँचें।</span></a></li>
    <li><a class="tool-card" href="/hi/tools/7th-pay-commission-salary-calculator/"><b>सैलरी कैलकुलेटर (7वां वेतन आयोग)</b><span>बेसिक, DA, HRA, TA और इन-हैंड सैलरी हर लेवल के लिए।</span></a></li>
    <li><a class="tool-card" href="/hi/tools/kruti-dev-to-unicode/"><b>कृतिदेव से यूनिकोड कन्वर्टर</b><span>Kruti Dev 010 टेक्स्ट को मंगल (यूनिकोड) में और यूनिकोड को कृतिदेव में बदलें — बिना अपलोड।</span></a></li>
    <li><a class="tool-card" href="/hi/tools/hindi-typing-test/"><b>हिंदी टाइपिंग टेस्ट</b><span>कृतिदेव / रेमिंगटन लेआउट पर स्किल टेस्ट का अभ्यास: नेट-ग्रॉस स्पीड और एक्यूरेसी।</span></a></li>
    <li><a class="tool-card" href="/quiz/"><b>डेली करंट अफेयर्स क्विज़</b><span>रोज़ 10 सवाल, उत्तर और व्याख्या के साथ।</span></a></li>
  </ul>
  <h2 class="section-h">परीक्षा के अनुसार फोटो और हस्ताक्षर का साइज़</h2>
  <ul class="link-grid">${require("./formtools.js").EXAMS.filter((e) => ["neet", "jee-main", "cuet-ug", "cuet-pg", "upsc", "ssc", "rrb", "ibps", "sbi", "ctet", "ugc-net", "gds", "uppsc", "upsssc", "bpsc", "rajasthan", "mp-esb", "pan", "driving-licence", "passport"].includes(e.id)).map((e) => `<li><a href="/hi/tools/${e.slug}/">${esc(e.short[1])} फोटो साइज़</a></li>`).join("")}</ul>
  <h2 class="section-h">गिनती, राशि और जन्म तिथि शब्दों में</h2>
  <ul class="link-grid">${require("./wordtools.js").tools("hi").map((d) => `<li><a href="/hi/tools/${d.slug}/">${esc(d.short)}</a></li>`).join("")}</ul>
  <h2 class="section-h">पेंशन और रिटायरमेंट के कैलकुलेटर</h2>
  <ul class="link-grid">${require("./retire.js").tools("hi", SITE.payRates || {}, require("./tools.js").MATRIX).map((d) => `<li><a href="/hi/tools/${d.slug}/">${esc(d.short)}</a></li>`).join("")}</ul>
  <p class="cta-row"><a class="btn btn-ghost" href="/hi/tools/">सभी टूल्स &rarr;</a></p></section>
</main>` + foot() });
  }
  /* ---- browse by state / qualification (Hindi) ----
     Built from the translated, still-open jobs only; a page with fewer than MIN_HI live jobs is noindex
     (and gets no hreflang pair) so the Hindi edition never adds thin pages to the index. */
  const hiBrowse = new Set();   // English paths whose Hindi twin is indexable -> hreflang on the English page
  const stateHi = (st) => HI_STATES[st.slug] || st.name;
  const byState = new Map(STATES.map((st) => [st.slug, []]));
  for (const j of openJobs) for (const st of statesOf(j)) if (byState.has(st.slug)) byState.get(st.slug).push(j);
  const byQual = new Map(QUALS.map((q) => [q.slug, []]));
  for (const j of openJobs) for (const q of qualsOf(j)) if (byQual.has(q.slug)) byQual.get(q.slug).push(j);
  const listPage = ({ enPath, hiPath, h1, title, desc, crumbName, eyebrow, intro, list, chips, empty }) => {
    const canonical = SITE.url + hiPath, noindex = list.length < MIN_HI;
    if (!noindex) hiBrowse.add(enPath);
    const vac = list.reduce((n, j) => n + (Number(j.total_vacancies) || 0), 0);
    const ld = [breadcrumbLd([{ name: "होम", url: SITE.url + "/hi/" }, { name: crumbName, url: canonical }])];
    if (list.length) ld.push({ "@context": "https://schema.org", "@type": "CollectionPage", name: h1, url: canonical, inLanguage: "hi",
      mainEntity: { "@type": "ItemList", itemListElement: list.slice(0, 50).map((j, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/hi/jobs/${j.id}/`, name: j.hi.title })) } });
    pages.push({ path: hiPath.slice(1) + "index.html", url: canonical, noindex, html: head({ lang: "hi", noindex, title, desc, canonical, ld,
      ...(noindex ? { langSwitch: enPath } : { alternates: alt(enPath, hiPath), langSwitch: enPath }) }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/hi/">होम</a> &nbsp;&rsaquo;&nbsp; ${esc(crumbName)}</p>
  <section class="cat-head"><p class="eyebrow">${esc(eyebrow)} &middot; ${list.length} भर्तियाँ${vac ? ` &middot; ${inr(vac)}+ पद` : ""}</p>
  <h1>${esc(h1)}</h1>
  <div class="prose">${intro.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
  ${/\/state\//.test(enPath) && ctx.HOL ? ctx.HOL.stateLink(enPath.split("/")[2], "hi") : ""}
  ${chips ? `<p class="tagrow">${chips}</p>` : ""}</section>
  ${list.length ? jobListHi(list) : `<p class="empty">${empty}</p>`}
  <p class="cta-row"><a class="btn btn-ghost" href="${enPath}" lang="en">English में सभी भर्तियाँ देखें</a></p>
</main>` + foot() });
    return !noindex;
  };
  const stateLive = [];
  for (const st of STATES) {
    const list = byState.get(st.slug) || [], nm = stateHi(st), short = HI_STATE_SHORT[st.slug];
    const central = st.slug === "all-india";
    const h1 = central ? `केंद्र सरकार की नौकरी ${year} — अखिल भारतीय भर्तियाँ` : `${nm} सरकारी नौकरी ${year}`;
    const qualChips = QUALS.filter((q) => list.filter((j) => qualsOf(j).some((x) => x.slug === q.slug)).length >= MIN_HI)
      .map((q) => `<a class="chip" href="/hi/qualification/${q.slug}/">${esc((HI_QUALS[q.slug] || {}).name || q.name)} नौकरी</a>`).join("");
    const ok = listPage({ enPath: `/state/${st.slug}/`, hiPath: `/hi/state/${st.slug}/`, h1, crumbName: central ? "केंद्र सरकार की नौकरी" : `${nm} सरकारी नौकरी`,
      title: central ? `केंद्र सरकार की नौकरी ${year} – Central Govt Jobs हिंदी में | ${SITE.name}`
        : `${nm}${short ? ` (${short})` : ""} सरकारी नौकरी ${year} – लेटेस्ट भर्ती (${st.name} Govt Jobs) | ${SITE.name}`,
      desc: central ? `केंद्र सरकार और अखिल भारतीय भर्तियाँ ${year}: ${list.length} भर्तियों में आवेदन जारी — योग्यता, अंतिम तिथि और ऑफिशियल लिंक हिंदी में। किसी भी राज्य के उम्मीदवार आवेदन कर सकते हैं।`
        : `${nm} सरकारी नौकरी ${year}: ${nm} की ${list.length} भर्तियों में आवेदन जारी — पद, योग्यता, आयु सीमा, अंतिम तिथि और ऑफिशियल लिंक हिंदी में।`,
      eyebrow: "राज्य के अनुसार", list, chips: qualChips,
      intro: central ? ["यहाँ केंद्र सरकार और अखिल भारतीय स्तर की वे भर्तियाँ हैं जिनमें देश के किसी भी राज्य के उम्मीदवार आवेदन कर सकते हैं। हर भर्ती के साथ पद, योग्यता, अंतिम तिथि और ऑफिशियल वेबसाइट का लिंक दिया गया है।"]
        : [`इस पेज पर ${nm} से जुड़ी सरकारी भर्तियाँ हैं — राज्य सरकार के विभागों, आयोगों और ${nm} में स्थित केंद्रीय संस्थानों की नौकरियाँ। नई भर्तियाँ दिन में कई बार अपने-आप जोड़ी जाती हैं।`,
          "आवेदन से पहले ऑफिशियल नोटिफिकेशन में डोमिसाइल (मूल निवास) की शर्त, आयु सीमा और आरक्षण के नियम ज़रूर पढ़ें। केंद्र सरकार की भर्तियों में सभी राज्यों के उम्मीदवार आवेदन कर सकते हैं — उनके लिए “केंद्र सरकार की नौकरी” पेज भी देखें।"],
      empty: `${nm} की हिंदी में अनुवादित कोई भर्ती अभी खुली नहीं है — <a href="/state/${st.slug}/" lang="en">English पेज</a> या <a href="/hi/state/all-india/">केंद्र सरकार की नौकरियाँ</a> देखें।` });
    if (list.length) stateLive.push({ st, nm, n: list.length, ok });
  }
  {
    const canonical = `${SITE.url}/hi/state/`;
    pages.push({ path: "hi/state/index.html", url: canonical, html: head({ lang: "hi", title: `राज्यवार सरकारी नौकरी ${year} – सभी राज्यों की भर्तियाँ हिंदी में | ${SITE.name}`,
      desc: `राज्यवार सरकारी नौकरी ${year}: यूपी, बिहार, राजस्थान, एमपी समेत सभी राज्यों और केंद्र सरकार की लेटेस्ट भर्तियाँ — योग्यता, अंतिम तिथि और ऑफिशियल लिंक हिंदी में।`, canonical,
      ld: [breadcrumbLd([{ name: "होम", url: SITE.url + "/hi/" }, { name: "राज्यवार सरकारी नौकरी", url: canonical }])],
      alternates: alt("/state/", "/hi/state/"), langSwitch: "/state/" }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/hi/">होम</a> &nbsp;&rsaquo;&nbsp; राज्यवार सरकारी नौकरी</p>
  <section class="cat-head"><h1>राज्यवार सरकारी नौकरी ${year}</h1>
  <p class="lede">अपने राज्य की सरकारी भर्तियाँ चुनें। केंद्र सरकार की भर्तियों में सभी राज्यों के उम्मीदवार आवेदन कर सकते हैं।</p></section>
  <p class="tagrow">${STATES.map((st) => { const x = stateLive.find((s) => s.st.slug === st.slug);
    return `<a class="chip" href="/hi/state/${st.slug}/">${esc(stateHi(st))}${x ? ` <span class="chip-n">${x.n}</span>` : ""}</a>`; }).join("")}</p>
  <h2 class="section-h">योग्यता के अनुसार</h2>
  <p class="tagrow">${QUALS.map((q) => `<a class="chip" href="/hi/qualification/${q.slug}/">${esc((HI_QUALS[q.slug] || {}).name || q.name)} सरकारी नौकरी</a>`).join("")}</p>
</main>` + foot() });
    hiBrowse.add("/state/");
  }
  for (const q of QUALS) {
    const H = HI_QUALS[q.slug] || { name: q.name, seo: q.name, intro: [] }, list = byQual.get(q.slug) || [];
    const stChips = stateLive.filter((s) => s.st.slug !== "all-india" && s.ok).sort((a, b) => b.n - a.n).slice(0, 12)
      .map((s) => `<a class="chip" href="/hi/state/${s.st.slug}/">${esc(s.nm)} सरकारी नौकरी</a>`).join("");
    listPage({ enPath: `/qualification/${q.slug}/`, hiPath: `/hi/qualification/${q.slug}/`, h1: `${H.name} सरकारी नौकरी ${year}`, crumbName: `${H.name} सरकारी नौकरी`,
      title: `${H.name} सरकारी नौकरी ${year} – लेटेस्ट भर्ती (${H.seo}) | ${SITE.name}`,
      desc: `${H.name} सरकारी नौकरी ${year}: ${list.length} भर्तियों में आवेदन जारी — रेलवे, SSC, बैंक, पुलिस और राज्य भर्ती। योग्यता, अंतिम तिथि और ऑफिशियल लिंक हिंदी में।`,
      eyebrow: "योग्यता के अनुसार", list, chips: stChips, intro: H.intro,
      empty: `इस योग्यता की हिंदी में अनुवादित कोई भर्ती अभी खुली नहीं है — <a href="/qualification/${q.slug}/" lang="en">English पेज</a> देखें।` });
  }
  return { pages, hiBrowse, hiJobIds: new Set(hiJobs.map((j) => j.id)), hiUpdIds: new Set(hiUpd.map((u) => u.id)) };
}

module.exports = { buildHindi, hiDate, HI_STATES };
