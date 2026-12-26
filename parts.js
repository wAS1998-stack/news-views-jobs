"use strict";
/* The pieces the computed sections (holidays, DA) are made of. parts(ctx) needs build.js's head, foot, esc, SITE,
   breadcrumbLd, faqLd and ogImage. */
module.exports = (ctx) => {
  const { head, foot, esc, SITE, breadcrumbLd, faqLd } = ctx;
  const T = (lang) => (en, hi) => (lang === "hi" ? hi : en);
  const facts = (items) => `<dl class="hol-facts">${items.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
  const sect = (h, html, id) => html ? `<h2 class="section-h"${id ? ` id="${id}"` : ""}>${h}</h2>${html}` : "";
  const table = (heads, rows, cls = "") => `<div class="table-wrap"><table class="hol${cls}"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  const tag = (s) => ` <small class="tag">${esc(s)}</small>`;
  const faqHtml = (lang, faq) => sect(T(lang)("Questions people ask", "अक्सर पूछे जाने वाले सवाल"), `<div class="faq">${faq.map((x) => `<details class="faq-item"><summary>${esc(x.q)}</summary><div class="faq-a">${esc(x.a)}</div></details>`).join("")}</div>`);
  const chips = (label, L) => `<nav class="chips hol-chips" aria-label="${esc(label)}"><span class="chips-label">${esc(label)}</span>${L.map(([u, s, on]) => on ? `<span class="chip on">${esc(s)}</span>` : `<a class="chip" href="${u}">${esc(s)}</a>`).join("")}</nav>`;
  /** A whole page. p: { lang, rel, twin (rel of the other language), trail [[name, url]…] with this page last, title, desc,
      h1, lede, body [html], faq, nav, source, basedOn, image, published, modified, ld (more structured data), noindex }. */
  const page = (p) => {
    const hiPage = p.lang === "hi", t = T(p.lang), url = `${SITE.url}/${p.rel}`, twin = p.twin ? `${SITE.url}/${p.twin}` : "", en = hiPage ? twin : url, hi = hiPage ? url : twin;
    const title = `${p.title} | ${SITE.name}`.length <= 68 ? `${p.title} | ${SITE.name}` : p.title, published = p.published || p.modified;
    return { path: `${p.rel}index.html`, url, rel: p.rel, date: p.modified, hi: hiPage, noindex: !!p.noindex, html: head({ title, desc: p.desc, canonical: url, ...(p.noindex ? { noindex: true } : {}), lang: hiPage ? "hi" : undefined, image: p.image, published, modified: p.modified,
      alternates: twin ? [{ hreflang: "en", href: en }, { hreflang: "hi", href: hi }, { hreflang: "x-default", href: en }] : [], langSwitch: twin ? twin.replace(SITE.url, "") : undefined,
      ld: [breadcrumbLd(p.trail.map(([name, u]) => ({ name, url: SITE.url + u }))),
        { "@context": "https://schema.org", "@type": "WebPage", name: p.h1, description: p.desc, url, inLanguage: t("en-IN", "hi-IN"), datePublished: published, dateModified: p.modified, ...(p.basedOn ? { isBasedOn: p.basedOn } : {}), publisher: { "@type": "Organization", name: SITE.brand, url: SITE.url + "/" } },
        ...(p.ld || []), faqLd(p.faq)] }) + `
<main class="wrap article hol-page" id="main">
  <p class="crumb">${p.trail.slice(0, -1).map(([n, u]) => `<a href="${u}">${esc(n)}</a>`).join(" &nbsp;&rsaquo;&nbsp; ")}</p>
  <article>
    <h1>${esc(p.h1)}</h1>
    <p class="lede">${esc(p.lede)}</p>
    ${p.body.filter(Boolean).join("\n    ")}
    ${faqHtml(p.lang, p.faq)}
    ${p.nav || ""}
    ${p.source ? `<p class="tool-note">${p.source}</p>` : ""}
  </article>
</main>` + foot() };
  };
  const inline = (x) => JSON.stringify(x).replace(/</g, "\\u003c");
  return { T, facts, sect, table, tag, faqHtml, chips, page, inline };
};
