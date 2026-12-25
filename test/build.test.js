// node --test: build.js helpers (requiring build.js builds nothing; `node build.js` does).
const test = require("node:test");
const assert = require("node:assert");
const B = require("../build.js");

const quals = (q, title = "X Recruitment 2026") => B.qualsOf({ qualification: q, title }).map((x) => x.slug);

test("qualsOf: post-graduation is not graduation; nothing matched = []", () => {
  assert.deepStrictEqual(quals("Post Graduate in Economics"), ["post-graduate"]);
  assert.deepStrictEqual(quals("Post-Graduation with 55% marks"), ["post-graduate"]);
  assert.deepStrictEqual(quals("PG in Statistics"), ["post-graduate"]);
  assert.deepStrictEqual(quals("Master's degree in Social Work"), ["post-graduate"]);
  assert.deepStrictEqual(quals("Graduate or Post Graduate"), ["graduate", "post-graduate"]);
  assert.deepStrictEqual(quals("Bachelor's degree in any discipline"), ["graduate"]);
  assert.deepStrictEqual(quals("10th pass with ITI"), ["10th-pass", "engineering-diploma"]);
  assert.deepStrictEqual(quals("", "DMRC Chief Architect Recruitment 2026"), []);
});

test("JobPosting: no 'India' locality, sameAs only the official website, no guessed education", () => {
  const ld = B.jobLd({ id: "x", title: "X Recruitment 2026", organization: "X Board", location: "All India", apply_link: "https://x-portal.in/apply", published: "2026-11-01" });
  assert.strictEqual(ld.jobLocation.address.addressLocality, undefined);
  assert.strictEqual(ld.jobLocation.address.addressCountry, "IN");
  assert.strictEqual(ld.hiringOrganization.sameAs, undefined);
  assert.strictEqual(ld.educationRequirements, undefined);
  const ld2 = B.jobLd({ id: "y", title: "Y", organization: "Y", location: "Patna, Bihar", official_website: "https://y.gov.in/", qualification: "B.E. or Diploma", published: "2026-11-01" });
  assert.strictEqual(ld2.jobLocation.address.addressLocality, "Patna");
  assert.strictEqual(ld2.jobLocation.address.addressRegion, "Bihar");
  assert.strictEqual(ld2.applicantLocationRequirements, undefined, "Google's field for work-from-home jobs only");
  assert.strictEqual(ld2.hiringOrganization.sameAs, "https://y.gov.in/");
  assert.strictEqual(ld2.educationRequirements.credentialCategory, "professional certificate");   // the lowest level asked
});

test("shortTitle cuts the SEO tail but keeps the recruitment name", () => {
  assert.strictEqual(B.shortTitle("NTPC Recruitment 2026 – Apply Online for 78 Posts"), "NTPC Recruitment 2026");
  assert.strictEqual(B.shortTitle("SSC CGL Admit Card 2026 Out – Download Hall Ticket"), "SSC CGL Admit Card 2026");
  assert.strictEqual(B.shortTitle("UPSC Notification Out"), "UPSC Notification Out");
});

test("a cancelled recruitment is not live", () => {
  assert.strictEqual(B.statusOf({ application_end: "2099-01-01", notice_status: "cancelled" }).live, false);
  assert.strictEqual(B.statusOf({ application_end: "2099-01-01" }).live, true);
});

test("_redirects: wildcard rules go last, or Cloudflare stops reading 100 rules after the first one", () => {
  const lines = ["/jobs/a/ /jobs/ 301", "/author/* /about/ 301", "/jobs/b/ /jobs/b-2/ 301", "/category/:name/ /guides/ 301", "/jobs/c/ /jobs/ 301"];
  const out = B.orderRedirects(lines);
  assert.deepStrictEqual(out, ["/jobs/a/ /jobs/ 301", "/jobs/b/ /jobs/b-2/ 301", "/jobs/c/ /jobs/ 301", "/author/* /about/ 301", "/category/:name/ /guides/ 301"]);
  const firstDynamic = out.findIndex(B.isDynamicRedirect);
  assert.ok(out.slice(firstDynamic).every(B.isDynamicRedirect), "a plain rule after a wildcard rule would count as dynamic");
  // limits: 1,900 plain rules (specific ones kept over fallbacks to a section page) and 100 wildcard rules
  const many = [...Array.from({ length: 1500 }, (_, i) => `/jobs/x${i}/ /jobs/ 301`), ...Array.from({ length: 800 }, (_, i) => `/jobs/y${i}/ /jobs/z${i}/ 301`), ...Array.from({ length: 130 }, (_, i) => `/old${i}/* / 301`)];
  const capped = B.orderRedirects(many);
  assert.strictEqual(capped.filter((l) => !B.isDynamicRedirect(l)).length, 1900);
  assert.strictEqual(capped.filter(B.isDynamicRedirect).length, 100);
  assert.strictEqual(capped.filter((l) => /\/jobs\/z\d+\/ 301$/.test(l)).length, 800, "specific redirects are kept");
});

const daysAgo = (n) => new Date(Date.now() + 5.5 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);

test("hasHiPage: a Hindi detail page only for open jobs and a week after the last date", () => {
  const hi = { title: "भर्ती 2026" };
  assert.strictEqual(B.hasHiPage({ hi, application_end: daysAgo(-10), published: daysAgo(2) }), true);
  assert.strictEqual(B.hasHiPage({ hi, application_end: daysAgo(3), published: daysAgo(20) }), true);
  assert.strictEqual(B.hasHiPage({ hi, application_end: daysAgo(30), published: daysAgo(50) }), false);
  assert.strictEqual(B.hasHiPage({ application_end: daysAgo(-10), published: daysAgo(2) }), false);   // no Hindi version
  assert.strictEqual(B.hasHiPage({ hi, published: daysAgo(5) }), true);                                // no last date: while it is fresh
});

test("fitToBudget: nothing leaves while the site fits; past the limit the oldest closed pages go, never an open job", () => {
  const open = Array.from({ length: 5 }, (_, i) => ({ id: `open-${i}`, title: "Open", published: daysAgo(3), application_end: daysAgo(-20) }));
  const closed = Array.from({ length: 30 }, (_, i) => ({ id: `closed-${i}`, title: "Closed", published: daysAgo(150 + i), application_end: daysAgo(100 + i) }));
  const updates = Array.from({ length: 20 }, (_, i) => ({ id: `upd-${i}`, title: "Result", type: "result", date: daysAgo(101 + i * 2) }));
  const roomy = B.fitToBudget([...open, ...closed], updates, 20000);
  assert.strictEqual(roomy.jobs.size + roomy.updates.size, 0);
  const tight = B.fitToBudget([...open, ...closed], updates, roomy.estimate - 25);
  assert.strictEqual(tight.jobs.size + tight.updates.size, 25);                 // each of these costs one file
  assert.ok(tight.estimate <= roomy.estimate - 25);
  assert.ok(![...tight.jobs].some((id) => id.startsWith("open-")), "an open job was archived");
  // oldest first: everything archived is older than everything kept
  const when = new Map([...closed.map((j) => [j.id, j.application_end]), ...updates.map((u) => [u.id, u.date])]);
  const gone = [...tight.jobs, ...tight.updates].map((id) => when.get(id)).sort();
  const kept = [...when].filter(([id]) => !tight.jobs.has(id) && !tight.updates.has(id)).map(([, d]) => d).sort();
  assert.ok(gone[gone.length - 1] <= kept[0], "a newer page was archived before an older one");
  // even an impossible limit never removes open jobs
  const impossible = B.fitToBudget([...open, ...closed], updates, 2100);
  assert.strictEqual(impossible.jobs.size, 30);
  assert.strictEqual(impossible.updates.size, 20);
});

test("state names count only as whole words", () => {
  const { statesOf } = require("../build.js");
  const st = (location, extra = {}) => statesOf({ id: "x", title: "X Recruitment 2026", organization: "X", location, ...extra }).map((s) => s.slug).join(",");
  assert.strictEqual(st("Visakhapatnam, Andhra Pradesh"), "andhra-pradesh", "'patna' inside Visakhapatnam is not Bihar");
  assert.strictEqual(st("College of Horticulture, Durgapura, Jaipur"), "rajasthan", "'durgapur' inside Durgapura is not West Bengal");
  assert.strictEqual(st("Evening Court, Lakhisarai"), "bihar", "'hisar' inside Lakhisarai is not Haryana");
  assert.strictEqual(st("Patna, Bihar"), "bihar");
  assert.strictEqual(st("Kota, Rajasthan"), "rajasthan");
});

test("qualification tags: 'be' is not B.E., a Postmaster or Headmaster post is not a master's degree", () => {
  const { qualsOf } = require("../build.js");
  const q = (qualification, title = "X Recruitment 2026") => qualsOf({ qualification, title }).map((x) => x.slug).join(",");
  assert.strictEqual(q("10th pass. Candidates must be residents of the district."), "10th-pass");
  assert.strictEqual(q("BE/B.Tech in Civil Engineering"), "engineering-diploma");
  assert.strictEqual(q("B.E. in Mechanical"), "engineering-diploma");
  assert.strictEqual(q("10th pass with Mathematics and English", "India Post GDS Branch Postmaster Recruitment 2026"), "10th-pass");
  assert.strictEqual(q("Graduation in any stream", "RRB Station Master Recruitment 2026"), "graduate");
  assert.strictEqual(q("Master's Degree in Economics"), "post-graduate");
  assert.strictEqual(q("M. Sc. in Chemistry"), "post-graduate");
  assert.strictEqual(q("Foreign Going Master's Certificate"), "");
});

test("the facts FAQ names the right way to apply; the app gets the same FAQ and tips as the page", () => {
  const base = { id: "x", title: "X Recruitment 2026", organization: "X", application_end: "2026-12-20", total_vacancies: 12, qualification: "10th pass" };
  const how = (job) => B.faqsBase(job).find((f) => /How can I apply/.test(f.q)).a;
  assert.match(how({ ...base, title: "X Walk-in 2026" }), /walk-in/i);
  assert.doesNotMatch(how({ ...base, title: "X Walk-in 2026" }), /online/i);
  assert.match(how({ ...base, title: "X Recruitment 2026 – Apply Offline" }), /offline/);
  assert.match(how({ ...base, title: "X Recruitment 2026 – Apply Online" }), /online/);
  assert.match(B.faqsBase({ ...base, title: "X Walk-in 2026" })[0].a, /walk-in date/);
  assert.match(B.faqsBase({ ...base, total_vacancies: 1 })[1].a, /1 post\./, "not '1 vacancies'");
  assert.ok(B.prepTipList({ title: "SSC CGL 2026", organization: "SSC" }).length >= 3, "exam tips without AI tips");
  assert.deepStrictEqual(B.prepTipList({ title: "X Accounts Assistant Recruitment 2026", organization: "X", selection_process: ["Interview"] }), [], "no exam, no exam tips");
  assert.deepStrictEqual(B.prepTipList({ title: "T", preparation_tips: ["a", "b", "c"] }), ["a", "b", "c"]);
});

test("job page text: only what the notice says or what follows from it", () => {
  const j = { id: "x", title: "X Recruitment 2026 – Apply Online for 5 Clerk Posts", organization: "X", published: "2026-12-01", application_end: "2027-01-10", age_min: 18, age_max: 27,
    summary: "X invites applications for 5 Clerk posts.", eligibility_notes: "Age is counted as on 01.01.2027.", qualification: "Graduate" };
  const e = B.eligibilityProse(j);
  assert.match(e, /born between 2 Jan 2000 and 1 Jan 2009/, "UPSC's own convention: not earlier than cut-off minus 27 years plus a day");
  assert.doesNotMatch(B.eligibilityProse({ ...j, eligibility_notes: "The age limit is not mentioned in the notice." }), /not mentioned|born/);
  // pay: the central matrix only where it applies and is named; a fixed figure is never a "level"
  assert.deepStrictEqual(B.payLevelOf({ title: "T", organization: "AIIMS Patna", salary: "Level 11 (Rs. 67,700 - 2,08,700)" }), { level: "11", start: 67700, max: 208700 });
  assert.strictEqual(B.payLevelOf({ title: "T", organization: "IIT Roorkee", salary: "18000" }), null);
  assert.strictEqual(B.payLevelOf({ title: "T", organization: "AIIMS Patna", salary: "Rs. 67,700 consolidated" }), null);
  assert.strictEqual(B.payLevelOf({ title: "T", organization: "NIT Goa", salary: "Pay Level 4 to 13" }), null);
  assert.strictEqual(B.payLevelOf({ title: "T", organization: "NIT Goa", salary: "Academic Pay Level 11 (68,900)" }), null);
  assert.strictEqual(B.payLevelOf({ title: "T", organization: "Maharashtra Jeevan Pradhikaran", salary: "Rs. 19,900 to Rs. 63,200" }), null, "a state body has its own DA and HRA");
  assert.doesNotMatch(B.salaryProse({ title: "T", organization: "X", salary: "₹20,000 per month" }), /DA|HRA/);
  // FAQ: not the table again
  const f = B.faqsFor({ ...j, faq: [{ q: "What is the last date to apply?", a: "10 January 2027." }, { q: "How many vacancies are there?", a: "5 posts." }, { q: "Which documents are needed?", a: "Marksheet, Aadhaar card, caste certificate and two photographs." },
    { q: "What is the selection process?", a: "It will be mentioned in the detailed notification." }] });
  assert.deepStrictEqual(f.map((x) => x.q), ["Which documents are needed?"]);
});

test("a contract post is not announced to Google as permanent full-time work", () => {
  const e = (o) => B.employmentTypeOf({ title: "DHS Thiruvarur Recruitment 2026", ...o });
  assert.strictEqual(e({ summary: "Ten temporary contract posts under the NHM scheme are open." }), "CONTRACTOR");
  assert.strictEqual(e({ summary: "Applications are invited on a contractual basis for four posts." }), "CONTRACTOR");
  assert.strictEqual(e({ summary: "Applications are invited for the post.", salary: "Honorarium of Rs. 16,500" }), "TEMPORARY");
  assert.strictEqual(e({ summary: "Applications are invited for the post of Contract Manager in the works department." }), "FULL_TIME");
  assert.strictEqual(e({ title: "Powergrid Engineer Trainee Recruitment 2026" }), "FULL_TIME");
});

test("a walk-in is shown with its day, never with a 'last date to apply'", () => {
  const j = { id: "w", title: "GMC Recruitment 2099 – Walk in for 3 Senior Resident Posts", organization: "GMC", published: B.jobLd ? new Date().toISOString().slice(0, 10) : "", application_end: "2099-12-26", total_vacancies: 3,
    summary: "GMC is holding walk-in interviews for 3 Senior Resident posts on 26 December 2099.", how_to_apply: ["Attend the walk-in interview on 26 December 2099."], qualification: "MD" };
  const h = B.buildJob(j, [j]);
  assert.match(h, /Walk-in date/); assert.doesNotMatch(h, /Last date to apply|invited online applications/);
  assert.match(B.seoTitle(j), /Walk-in 26 Dec/);
});

test("job search engine feeds: open vacancies in India only, valid XML, the facts of the page", () => {
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const j = { id: "a-1", title: "Zilla Parishad Akola Recruitment 2026", post_name: "Staff Nurse & ANM", organization: "Zilla Parishad, Akola", location: "Akola, Maharashtra", qualification: "GNM ]]> or B.Sc.", salary: "₹20,000 a month", total_vacancies: 12, published: day(-1), application_end: day(9), apply_link: "https://akola.nic.in/apply", official_website: "https://akola.nic.in/", summary: "Contract posts\u0007 under the NHM." };
  const f = B.jobFeeds([j, { ...j, id: "closed", application_end: day(-2) }, { ...j, id: "cancelled", notice_status: "cancelled" }, { ...j, id: "abroad", location: "Kathmandu, Nepal" }]);
  assert.strictEqual(f.count, 1);
  for (const x of [f.general, f.jooble]) {
    assert.match(x, /^<\?xml version="1\.0" encoding="UTF-8"\?>/); assert.match(x, /https:\/\/news-views\.in\/jobs\/a-1\//); assert.match(x, /<!\[CDATA\[Staff Nurse & ANM\]\]>/);
    assert.doesNotMatch(x, /[\u0000-\u0008]|undefined|NaN|\[object/);
    const bare = x.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ""); assert.doesNotMatch(bare, /&(?!amp;|lt;|gt;|quot;|#39;)|\]\]>/);
    const stack = []; for (const [, end, name] of bare.replace(/<\?.*?\?>/, "").matchAll(/<(\/?)([a-z]+)[^>]*>/g)) { if (end) assert.strictEqual(stack.pop(), name); else stack.push(name); } assert.strictEqual(stack.length, 0);
  }
  assert.match(f.general, /<city><!\[CDATA\[Akola\]\]><\/city><state><!\[CDATA\[Maharashtra\]\]><\/state><country>IN<\/country>/); assert.match(f.general, /<jobtype>Contract<\/jobtype>/);
  assert.match(f.jooble, new RegExp(`<expire>${day(9).split("-").reverse().join(".")}</expire>`));
});

test("towns of two states: the state the notice names, not the one the town is better known for", () => {
  const st = (o) => B.statesOf({ title: "X Recruitment 2026", published: "2026-12-01", ...o }).map((s) => s.slug).join(), at = (o) => { const a = B.jobLocationLd({ title: "X", published: "2026-12-01", ...o }).address; return [a.addressLocality, a.addressRegion].filter(Boolean).join(", "); };
  const hp = { organization: "All India Institute of Medical Sciences, Bilaspur", location: "Kothipura, Bilaspur, Himachal Pradesh" };
  assert.strictEqual(st(hp), "himachal-pradesh"); assert.strictEqual(at(hp), "Bilaspur, Himachal Pradesh");
  assert.strictEqual(st({ organization: "AIIMS Bilaspur", location: "Bilaspur" }), "himachal-pradesh");
  const cg = { organization: "Guru Ghasidas Vishwavidyalaya", location: "Koni, Bilaspur, Chhattisgarh" };
  assert.strictEqual(st(cg), "chhattisgarh"); assert.strictEqual(at(cg), "Bilaspur, Chhattisgarh");
  assert.strictEqual(st({ organization: "District Court", location: "Aurangabad, Bihar" }), "bihar");
  assert.strictEqual(st({ organization: "Krishi Upaj Mandi Samiti Sakti", location: "Krishi Upaj Mandi Samiti Sakti, Chhattisgarh" }), "chhattisgarh");
  assert.strictEqual(st({ organization: "IIT Mandi", location: "Mandi" }), "himachal-pradesh");
});
