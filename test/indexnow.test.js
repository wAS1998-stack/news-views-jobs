"use strict";
const test = require("node:test"), assert = require("node:assert");
const { evergreen } = require("../indexnow.js");
const xml = [["/", "2026-12-25"], ["/jobs/some-job-2026/", "2026-12-25"], ["/hi/jobs/some-job-2026/", "2026-12-25"], ["/updates/ssc-result/", "2026-12-25"], ["/updates/result/", "2026-12-25"], ["/holidays/2027/bank/", "2026-12-25"], ["/tools/age-calculator/", "2026-12-25"]]
  .map(([p, d]) => `<url><loc>https://news-views.in${p}</loc><lastmod>${d}</lastmod></url>`).join("");
test("IndexNow: a page is sent once, then again only after its date moved and a week passed", () => {
  assert.deepStrictEqual(evergreen(xml, {}, "2026-12-25"), ["/", "/updates/result/", "/holidays/2027/bank/", "/tools/age-calculator/"]);
  assert.deepStrictEqual(evergreen(xml, { "/": "2026-12-20", "/updates/result/": "2026-12-18", "/holidays/2027/bank/": "2026-12-25", "/tools/age-calculator/": "2026-12-01" }, "2026-12-25"), ["/updates/result/", "/tools/age-calculator/"]);
  assert.deepStrictEqual(evergreen(xml, { "/": "2026-12-25", "/updates/result/": "2026-12-25", "/holidays/2027/bank/": "2026-12-25", "/tools/age-calculator/": "2026-12-25" }, "2027-03-01"), []);
  assert.deepStrictEqual(evergreen("", {}, "2026-12-25"), []);
});
