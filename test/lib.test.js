// node --test: record hygiene, employer filter, Apply-button honesty, twins, filters and the update archive (lib.js).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const L = require("../lib.js");

test("sanitizeJob never stores objects as [object Object]", () => {
  const o = L.sanitizeJob({ id: "x", title: "T", fee: { General: 100, "SC/ST": 0 }, salary: { min: 25500, max: 81100 },
    location: { city: "Patna", state: "Bihar" }, total_vacancies: "1,234 posts", application_end: "2026-11-30T10:00:00Z",
    apply_link: "javascript:alert(1)", how_to_apply: "One step", faq: [{ q: "a", a: "b" }, { q: "no answer" }] });
  assert.ok(!JSON.stringify(o).includes("[object Object]"));
  assert.strictEqual(o.fee, "General: 100; SC/ST: 0");
  assert.strictEqual(o.location, "Patna, Bihar");
  assert.strictEqual(o.total_vacancies, 1234);
  assert.strictEqual(o.application_end, "2026-11-30");
  assert.strictEqual(o.apply_link, undefined);
  assert.deepStrictEqual(o.how_to_apply, ["One step"]);
  assert.strictEqual(o.faq.length, 1);
});

test("sanitizeJob rewrites Cloudflare's hidden e-mail placeholder", () => {
  const o = L.sanitizeJob({ title: "T", summary: "Send the form to [email protected] by post." });
  assert.ok(o.summary.includes("the e-mail address given in the official notice"));
  assert.ok(!/protected\]/.test(o.summary));
});

test("stripTags decodes data-cfemail addresses", () => {
  const email = "recruit@example.gov.in", key = 0x42;
  const hex = key.toString(16).padStart(2, "0") + [...email].map((c) => (c.charCodeAt(0) ^ key).toString(16).padStart(2, "0")).join("");
  const html = `<p>Apply to <a href="/cdn-cgi/l/email-protection" class="__cf_email__" data-cfemail="${hex}">[email&#160;protected]</a></p>`;
  assert.strictEqual(L.stripTags(html), `Apply to ${email}`);
});

test("sanitizeJob keeps only real notice statuses", () => {
  assert.strictEqual(L.sanitizeJob({ title: "T", notice_status: "maybe", status_note: "x" }).notice_status, undefined);
  assert.strictEqual(L.sanitizeJob({ title: "T", notice_status: "maybe", status_note: "x" }).status_note, undefined);
  assert.strictEqual(L.sanitizeJob({ title: "T", notice_status: "cancelled" }).notice_status, "cancelled");
  assert.strictEqual(L.aiJobFields({ notice_status: "cancelled", status_note: "x", post_name: "Clerk" }).notice_status, undefined);
});

test("isNonGovt blocks private employers and NGOs, keeps grey areas kept on purpose", () => {
  assert.strictEqual(L.isNonGovt({ title: "ABC Infra Pvt Ltd Recruitment 2026" }), true);
  assert.strictEqual(L.isNonGovt({ title: "Helping Hands NGO Recruitment 2026 – Field Officer" }), true);
  assert.strictEqual(L.isNonGovt({ title: "HDFC Bank Relationship Manager Recruitment 2026" }), true);
  assert.strictEqual(L.isNonGovt({ title: "MIT Manipal Research Associate Recruitment 2026", organization: "Manipal Institute of Technology" }), true);
  assert.strictEqual(L.isNonGovt({ title: "MSRMC Recruitment 2026", organization: "Ramaiah Medical College Hospital" }), true);
  assert.strictEqual(L.isNonGovt({ title: "MGUG X-Ray Technician Recruitment 2026", organization: "Mahayogi Gorakhnath University, Gorakhpur" }), true);
  assert.strictEqual(L.isNonGovt({ title: "Army Public School Bareilly Recruitment 2026", organization: "Army Public School Bareilly" }), false);
  assert.strictEqual(L.isNonGovt({ title: "Kangra DCCB Clerk Recruitment 2026", organization: "Kangra Central Co-operative Bank (DCCB)" }), false);
});

test("linkKind / applyInfo: a homepage is never an Apply link", () => {
  assert.strictEqual(L.linkKind("https://upsc.gov.in/"), "home");
  assert.strictEqual(L.linkKind("https://upsc.gov.in/sites/default/files/Notif-CSP-26.pdf"), "pdf");
  assert.strictEqual(L.linkKind("https://upsconline.gov.in/ora/"), "deep");
  assert.strictEqual(L.linkKind("https://becilregistration.in/"), "portal");
  assert.strictEqual(L.applyInfo({ title: "UPSC Recruitment 2026", apply_link: "https://upsc.gov.in/" }).cta, "website");
  assert.strictEqual(L.applyInfo({ title: "X Recruitment 2026 – Apply Online", apply_link: "https://x.gov.in/online/apply.php" }).cta, "apply");
  const off = L.applyInfo({ title: "X Recruitment 2026", how_to_apply: ["Send the filled form by speed post"], official_notification: "https://x.gov.in/a.pdf" });
  assert.strictEqual(off.cta, "form");
});

test("isDuplicate: one notice PDF is one recruitment; different advertisement numbers never are", () => {
  const a = { id: "a", title: "A", organization: "Staff Selection Commission", org_short: "SSC", official_notification: "https://x.gov.in/advt-05-2026.pdf", published: "2026-11-01" };
  const b = { id: "b", title: "B", organization: "Staff Selection Commission (SSC)", org_short: "SSC", official_notification: "https://x.gov.in/advt-05-2026.pdf", published: "2026-11-03" };
  assert.strictEqual(L.isDuplicate(b, [a]), a);
  assert.strictEqual(L.isDuplicate({ ...b, advt_no: "06/2026" }, [{ ...a, advt_no: "05/2026" }]), null);
  // a generic careers page is not a notice
  const c = { ...a, official_notification: "https://x.gov.in/careers/" }, d = { ...b, official_notification: "https://x.gov.in/careers/" };
  assert.strictEqual(L.isDuplicate(d, [c]), null);
  // 20+ posts, same last date, same body, within 45 days
  const e = { id: "e", organization: "Staff Selection Commission", org_short: "SSC", total_vacancies: 120, application_end: "2026-12-01", post_name: "Stenographer Grade C", published: "2026-11-01" };
  const f = { id: "f", organization: "Staff Selection Commission", org_short: "SSC", total_vacancies: 118, application_end: "2026-12-01", post_name: "Stenographer Grade C and D", published: "2026-11-10" };
  assert.strictEqual(L.isDuplicate(f, [e]), e);
  // review cases: different institutes of one family, and one PDF announcing unrelated posts of different bodies
  const p = { id: "p", organization: "AIIMS Patna", org_short: "AIIMS Patna", total_vacancies: 40, application_end: "2026-12-01", post_name: "Senior Resident", published: "2026-11-01" };
  const q = { id: "q", organization: "AIIMS Bhopal", org_short: "AIIMS Bhopal", total_vacancies: 35, application_end: "2026-12-01", post_name: "Senior Resident", published: "2026-11-02" };
  assert.strictEqual(L.isDuplicate(q, [p]), null);
});

test("isDupUpdate: one login page serves different updates; the same PDF of the same kind is one update", () => {
  const ak = { id: "ak", type: "answer-key", title: "GSSSB Lab Assistant Answer Key 2026", official_link: "https://g.tcsion.com/login", date: "2026-11-01" };
  const ad = { id: "ad", type: "admit-card", title: "GSSSB Lab Assistant Admit Card 2026", official_link: "https://g.tcsion.com/login", date: "2026-11-03" };
  assert.strictEqual(L.isDupUpdate(ad, [ak]), false);
  const r1 = { id: "r1", type: "result", title: "BSF HC Result 2026", official_link: "https://bsf.gov.in/res-2026.pdf", date: "2026-11-01" };
  const r2 = { id: "r2", type: "result", title: "BSF HC Result 2026 Out – Download PDF", official_link: "https://bsf.gov.in/res-2026.pdf", date: "2026-11-02" };
  assert.strictEqual(L.isDupUpdate(r2, [r1]), true);
  const ak2 = { ...ad, official_link: "https://bsf.gov.in/res-2026.pdf" };
  assert.strictEqual(L.isDupUpdate(ak2, [r1]), false);
});

test("OFF_TOPIC keeps recruitments that mention board exams, rejects the exams themselves", () => {
  for (const t of ["WBSSC SLST Class 9-10 Result 2026", "WBSSC Group D Recruitment 2026 – Madhyamik Pass", "Indian Navy Agniveer SSR (Class 12) Notification 2026",
    "Assistant Director Vacancy at NIOS 2026", "Executive Assistant Vacancy in ICAI 2026", "IISER Junior Research Fellow Recruitment 2026 with Scholarship", "Osmania University Assistant Professor Result 2026"]) assert.strictEqual(L.OFF_TOPIC.test(t), false, t);
  for (const t of ["ONGC Scholarship 2026-27: Students Can Get Rs. 48,000 Per Year, Apply Before 30 November", "CA Inter Results 2026 Out ICAI", "NIOS Hall Ticket 2026 Out - Download Class 10 & 12", "MSBTE Hall Ticket 2026 Out", "JNVST Class 6 Result 2026"]) assert.strictEqual(L.OFF_TOPIC.test(t), true, t);
});

test("matchNoticeStatus: an old year's cancellation never cancels this year's recruitment", () => {
  const job = { id: "bp", title: "Bihar Police Constable Recruitment 2026", organization: "Bihar Police", org_short: "CSBC", post_name: "Constable", published: "2026-10-01" };
  assert.strictEqual(L.matchNoticeStatus({ title: "Bihar Police Constable Recruitment 2019 Cancelled", date: "2026-11-01" }, [job]), null);
});

test("isDupUpdate: roman numerals equal arabic ones", () => {
  const list = [{ id: "a", title: "UPSC CDS II Result 2026 Out", date: "2026-11-01" }];
  assert.ok(L.isDupUpdate({ id: "b", title: "UPSC CDS 2 Result 2026", date: "2026-11-02" }, list));
  assert.ok(!L.isDupUpdate({ id: "c", title: "UPSC CDS 1 Result 2026", date: "2026-11-02" }, list));
});

test("filters: board/professional exams, university results, listicles, guesswork", () => {
  for (const t of ["ICAI CA Foundation Result 2026", "NIOS 10th Result 2026", "MSBTE Hall Ticket 2026 Out", "WB Madhyamik Exam Date 2027",
    "JNVST 2027 Class 6 Admit Card", "Osmania University Results 2026 Out", "CBSE Class 12 Date Sheet 2027"]) assert.ok(L.OFF_TOPIC.test(t), t);
  for (const t of ["ICAI Recruitment 2026 for 20 Assistant Posts", "NIOS Recruitment 2026", "RRB NTPC Results 2026 Out",
    "University of Delhi Non-Teaching Recruitment Result 2026", "BSSC Inter Level Result 2026", "Recruitment for Class 10 Pass Candidates"]) assert.ok(!L.OFF_TOPIC.test(t), t);
  assert.ok(L.JUNK_TITLE.test("Top 5 Government Jobs November 2026"));
  assert.ok(L.isSpeculative({ title: "SSC GD 2027 Notification Expected Soon", official_link: "https://ssc.gov.in/" }));
  assert.ok(!L.isSpeculative({ title: "SSC GD 2027 Notification Expected Soon", official_link: "https://ssc.gov.in/api/attachment/gd-2027-notice.pdf" }));
  assert.ok(!L.isSpeculative({ title: "SBI Clerk 2026 Last Date Closing Soon" }));
});

test("cancellation notices mark only the one job they are about", () => {
  assert.strictEqual(L.noticeStatusOf("APS Bareilly Recruitment 2026 Cancelled"), "cancelled");
  assert.strictEqual(L.noticeStatusOf("UKSSSC Group C Exam 2026 Postponed"), "");          // an exam, not the recruitment
  assert.strictEqual(L.noticeStatusOf("SSC CGL Tier 2 Exam Cancelled at one centre"), "");
  const jobs = [{ id: "aps", title: "Army Public School Bareilly Recruitment 2026 – Apply Offline for Account Clerk", organization: "Army Public School Bareilly", published: "2026-10-24" },
    { id: "other", title: "Army Public School Meerut Recruitment 2026", organization: "Army Public School Meerut", published: "2026-10-20" }];
  const m = L.matchNoticeStatus({ title: "APS Bareilly Recruitment 2026 Cancelled", date: "2026-11-02" }, jobs);
  assert.strictEqual(m && m.job.id, "aps");
  const j = { ...jobs[0] };
  L.applyNoticeStatus(j, "cancelled", { title: "APS Bareilly Recruitment 2026 Cancelled – Official Notice PDF", date: "2026-11-02", link: "https://www.armypublicschoolbly.com/n.pdf", id: "u1" });
  assert.strictEqual(j.status_note, "APS Bareilly Recruitment 2026 Cancelled");
  assert.strictEqual(j.status_link, "https://www.armypublicschoolbly.com/n.pdf");
  assert.strictEqual(j.updated, "2026-11-02");
});

test("saveUpdates moves the overflow to the archive, once per id", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nv-upd-"));
  const file = path.join(dir, "u.json"), archiveFile = path.join(dir, "a.json");
  const mk = (i) => ({ id: "u" + i, type: "result", title: "T" + i, date: `2026-11-${String(28 - i).padStart(2, "0")}` });
  const list = Array.from({ length: 8 }, (_, i) => mk(i));
  assert.deepStrictEqual(L.saveUpdates(list, { file, archiveFile, keep: 5 }), { kept: 5, archived: 3 });
  L.saveUpdates(list, { file, archiveFile, keep: 5 });
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(archiveFile, "utf8")).map((u) => u.id), ["u5", "u6", "u7"]);
  assert.strictEqual(JSON.parse(fs.readFileSync(file, "utf8")).length, 5);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("filters: a private urban co-operative bank, course allotment lists, programme seats and roundup lists are not jobs", () => {
  assert.strictEqual(L.isNonGovt({ title: "AP Mahesh Bank Chief Compliance Officer in DGM Cadre Recruitment 2026", organization: "AP Mahesh Co-operative Urban Bank" }), true);
  assert.strictEqual(L.isNonGovt({ title: "Kangra DCCB Clerk Recruitment 2026", organization: "Kangra Central Co-operative Bank (DCCB)" }), false);
  for (const t of ["KNRUHS BHMS Allotment List 2026-27 Out - Download Management Quota PDF", "Kerala Ayurveda and Allied Courses Phase 3 Provisional Allotment List 2026 Out",
    "AIIMS Fellowship Programme January 2027 - Apply Online for 93 Seats", "Metro Rail Jobs 2026 - Latest Recruitment Notifications List"]) assert.strictEqual(L.OFF_TOPIC.test(t), true, t);
  for (const t of ["IBPS Clerk Provisional Allotment List 2026", "RRB NTPC Zone Allotment List 2026 Out", "ITI Apprentice Training Programme 2026 - 500 Seats",
    "Metro Rail Recruitment 2026 – Apply Online for 120 Posts"]) assert.strictEqual(L.OFF_TOPIC.test(t), false, t);
});

test("sanitizeJob: impossible ages and a deadline over a year away are dropped; a guessed FAQ answer keeps only its fact", () => {
  const j = L.sanitizeJob({ title: "X Recruitment 2026", published: "2026-10-21", application_end: "2028-01-01", age_min: 10, age_max: 56,
    faq: [{ q: "Is there a fee?", a: "The notification does not mention any application fee, so it is assumed to be free." },
      { q: "What is the fee?", a: "The application fee is nil for SC/ST and Rs. 500 for others." },
      { q: "When is the exam?", a: "It is likely that the exam will be held in December." }] });
  assert.strictEqual(j.age_min, undefined);
  assert.strictEqual(j.age_max, 56);
  assert.strictEqual(j.application_end, undefined);
  assert.deepStrictEqual(j.faq.map((f) => f.a), ["The notification does not mention any application fee. Please confirm in the official notification.",
    "The application fee is nil for SC/ST and Rs. 500 for others."]);
  const k = L.sanitizeJob({ title: "Y", published: "2026-10-21", application_end: "2026-11-30", age_min: 18, age_max: 75 });
  assert.strictEqual(k.application_end, "2026-11-30");
  assert.strictEqual(k.age_min, 18);
  assert.strictEqual(k.age_max, undefined);
  const m = L.sanitizeJob({ title: "Z", age_min: 40, age_max: 30 });
  assert.strictEqual(m.age_min, undefined);
  assert.strictEqual(m.age_max, undefined);
});

test("jobs store: one file per day, one record per line; untouched days are not rewritten; a leftover jobs.json is merged", () => {
  const fs = require("fs"), os = require("os"), path = require("path");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nv-jobs-")), dir = path.join(tmp, "jobs"), legacy = path.join(tmp, "jobs.json");
  const files = () => fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\\/g, "/")).sort();
  const jobs = [{ id: "d", title: "D", published: "2026-11-09" }, { id: "c", title: "C", published: "2026-11-09", hi: { title: "सी" } },
    { id: "b", title: "B", published: "2026-11-02" }, { id: "a", title: "A", published: "2026-10-30" }, { id: "x", title: "No date" }];
  let r = L.saveJobs(jobs, { dir, legacy });
  assert.deepStrictEqual(files(), ["2026-10/2026-10-30.json", "2026-11/2026-11-02.json", "2026-11/2026-11-09.json", "undated.json"]);
  assert.strictEqual(r.written, 4);
  assert.strictEqual(fs.readFileSync(path.join(dir, "2026-11", "2026-11-09.json"), "utf8").trim().split("\n").length, 4);   // [, two records, ]
  assert.deepStrictEqual(L.loadJobs({ dir, legacy }), jobs);                    // same records, same order (newest day first)
  // changing one record rewrites only its day
  const stamp = fs.statSync(path.join(dir, "2026-10", "2026-10-30.json")).mtimeMs;
  jobs[1] = { ...jobs[1], total_vacancies: 12 };
  r = L.saveJobs(jobs, { dir, legacy });
  assert.strictEqual(r.written, 1);
  assert.strictEqual(fs.statSync(path.join(dir, "2026-10", "2026-10-30.json")).mtimeMs, stamp);
  // a day whose last record left disappears, and so does its empty month folder
  L.saveJobs(jobs.filter((j) => j.id !== "a"), { dir, legacy });
  assert.strictEqual(fs.existsSync(path.join(dir, "2026-10")), false);
  // a jobs.json written by a run that started before the move: its records win, newer ones are kept, then it is removed
  fs.writeFileSync(legacy, JSON.stringify([{ id: "b", title: "B from the old run", published: "2026-11-02" }, { id: "a", title: "A", published: "2026-10-30" }]));
  const merged = L.loadJobs({ dir, legacy });
  assert.deepStrictEqual(merged.map((j) => j.id).sort(), ["a", "b", "c", "d", "x"]);
  assert.strictEqual(merged.find((j) => j.id === "b").title, "B from the old run");
  L.saveJobs(merged, { dir, legacy });
  assert.strictEqual(fs.existsSync(legacy), false);
  assert.strictEqual(L.loadJobs({ dir, legacy }).length, 5);
  // a list that would drop most of the store is a bug, not an update
  const many = Array.from({ length: 300 }, (_, i) => ({ id: "j" + i, title: "J", published: "2026-11-01" }));
  L.saveJobs(many, { dir, legacy, force: true });
  assert.throws(() => L.saveJobs(many.slice(0, 20), { dir, legacy }), /refused/);
  assert.strictEqual(L.loadJobs({ dir, legacy }).length, 300);
  // a damaged day file: loading throws, and saving refuses instead of writing over the rest
  fs.writeFileSync(path.join(dir, "2026-11", "2026-11-01.json"), "[\n{\"id\":\"j0\",\n");
  assert.throws(() => L.loadJobs({ dir, legacy }));
  assert.throws(() => L.saveJobs([{ id: "new", title: "N", published: "2026-11-12" }], { dir, legacy }), /cannot be read/);
  assert.strictEqual(fs.existsSync(path.join(dir, "2026-11", "2026-11-12.json")), false);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("off-topic filter: staff results and recruitment-board exams pass, student results and admissions do not", () => {
  for (const t of ["CBSE Junior Assistant Result 2026 Out", "IGNOU Stenographer Skill Test Result 2026", "Patna University Clerk Result 2026",
    "RSMSSB Recruitment Board Exam Date 2026 Out", "HPSC Counselling Psychologist Recruitment 2026"]) assert.ok(!L.OFF_TOPIC.test(t), t);
  for (const t of ["CBSE Class 10 Result 2026 Declared", "IGNOU June TEE Result 2026", "NEET UG Counselling 2026 Round 2",
    "Patna University BA Part 1 Result 2026", "Bihar Board Exam Date Sheet 2026", "AKTU B.Tech Result 2026"]) assert.ok(L.OFF_TOPIC.test(t), t);
});

test("twins: two different official PDFs of one site with clearly different counts are two recruitments", () => {
  const a = { id: "a", title: "Orissa High Court District Judge Recruitment 2026", organization: "Orissa High Court", post_name: "District Judge",
    total_vacancies: 38, application_end: "2026-11-25", published: "2026-11-01", official_notification: "https://orissahighcourt.nic.in/uploads/recruitment/r-1.pdf" };
  const b = { ...a, id: "b", title: "Orissa High Court Civil Judge Recruitment 2026", post_name: "Civil Judge", total_vacancies: 30,
    official_notification: "https://orissahighcourt.nic.in/uploads/recruitment/r-2.pdf", published: "2026-11-02" };
  assert.strictEqual(L.isDuplicate(b, [a]), null);
  // the same notice reported twice is still one recruitment
  assert.ok(L.isDuplicate({ ...a, id: "c", published: "2026-11-03" }, [a]));
});

test("isDuplicate: a short notice and the full notice of one recruitment are twins", () => {
  const s = { id: "s", organization: "Railway Recruitment Board", org_short: "RRB", total_vacancies: 195, post_name: "Isolated Categories Posts", published: "2026-10-21" };
  const f = { id: "f", organization: "Railway Recruitment Boards (RRBs)", org_short: "RRB", total_vacancies: 191, post_name: "Various Posts of Isolated Categories", application_end: "2026-12-04", official_notification: "https://www.rrbapply.gov.in/assets/forms/CEN_09_2026.pdf", published: "2026-11-05" };
  assert.strictEqual(L.isDuplicate(f, [s]), s);
  const g = { ...f, id: "g", organization: "Government of India, Ministry of Railways, Railway Recruitment Board", total_vacancies: 195 };
  assert.strictEqual(L.isDuplicate(g, [s]), s);
  // two full notices with close counts are not caught by this rule, nor are small notices
  assert.strictEqual(L.isDuplicate({ ...f, id: "h", total_vacancies: 40 }, [{ ...s, total_vacancies: 41 }]), null);
});

test("walk-ins close on their interview day; ranges, 'every Tuesday' and contract periods are read right", () => {
  const w = (summary, o = {}) => L.closesOn({ title: "X Recruitment 2026 – Walk in", published: "2026-12-01", summary, ...o });
  assert.strictEqual(w("Candidates may attend the walk-in interview on 26 December 2026 at 10 AM."), "2026-12-26");
  assert.strictEqual(w("Walk-in interviews are on December 29 and 30, 2026."), "2026-12-30");
  assert.strictEqual(w("Interviews will be held from 21.12.2026 to 23.12.2026."), "2026-12-23");
  assert.strictEqual(w("Attend the interview on 14th December."), "2026-12-14", "the year of the notice");
  assert.strictEqual(w("Walk-in interview every Tuesday till the posts are filled."), "", "repeats: no closing day");
  assert.strictEqual(w("Walk-in interview on 18 December 2026. The contract is till 31 March 2027."), "2026-12-18", "not the contract's end");
  assert.strictEqual(w("Attend the walk-in. Date of birth on or before 01.01.2008."), "", "not a birth date");
  assert.strictEqual(w("Walk-in on 26 December 2026.", { application_end: "2026-12-28" }), "2026-12-28", "a printed last date wins");
  // not a walk-in: only a past exam date closes it, never an interview date in the text
  assert.strictEqual(L.closesOn({ title: "X Recruitment 2026 – Apply Online", published: "2026-12-01", summary: "Interview on 5 December 2026." }), "");
  assert.strictEqual(L.closesOn({ title: "X Recruitment 2020 – Apply Online", published: "2020-01-01", exam_date: "2020-02-01" }), "2020-02-01");
});

test("twins: advertisement numbers are compared by their number, not letter by letter", () => {
  for (const [a, b] of [["5 of Year 2026", "Advertisement 5 of 2026"], ["86/2026", "86/UKSSSC/2026"], ["पीआरपीबी-बी (आरक्षी संवर्ग)-18/2026", "PRPB-B 18/2026"],
    ["17/2026 to 21/2026", "17-21/2026"], ["B16/65753/2025-26", "B16/65753/2025-26 (NKK & KK)"], ["", "7/2026"]]) assert.strictEqual(L.otherAdvt(a, b), false, `${a} | ${b}`);
  for (const [a, b] of [["05/2026", "06/2026"], ["Advt 1/2026-27", "Advt 2/2026-27"], ["12/2026", "2/2026"]]) assert.strictEqual(L.otherAdvt(a, b), true, `${a} | ${b}`);
});

test("strongTwin: same count, last date and body under two spellings; not two districts, not two bodies", () => {
  const u = { id: "a", organization: "United India Insurance Company Ltd.", org_short: "UIICL", total_vacancies: 400, post_name: "Assistant", application_end: "2027-01-14", published: "2026-12-24" };
  assert.ok(L.strongTwin(u, { ...u, id: "b", organization: "United India Insurance (UIIC)", org_short: "UIIC", published: "2026-12-26" }));
  assert.ok(L.isDuplicate({ ...u, id: "b", advt_no: "1/2026" }, [{ ...u, advt_no: "2/2026" }]), "a misread number does not split it");
  const v = (d) => ({ id: d, organization: `Rural Development and Panchayat Raj Department, ${d} District`, org_short: "TNRD", location: `${d}, Tamil Nadu`, total_vacancies: 44, post_name: "Village Panchayat Secretary", application_end: "2026-12-18", published: "2026-11-20" });
  assert.strictEqual(L.strongTwin(v("Namakkal"), v("Ariyalur")), false);
  assert.strictEqual(L.strongTwin(u, { ...u, organization: "Reserve Bank of India", org_short: "RBI" }), false);
  assert.strictEqual(L.strongTwin(u, { ...u, application_end: "2027-01-15" }), false);
  assert.strictEqual(L.strongTwin({ ...u, total_vacancies: 12 }, { ...u, total_vacancies: 12 }), false, "a small count proves nothing");
});

test("strongTwin: one notice file under two addresses; umbrella notices without a last date", () => {
  const a = { id: "a", organization: "ISRO Propulsion Complex (IPRC)", org_short: "IPRC", total_vacancies: 22, post_name: "Technical Assistant, Cook", published: "2026-10-15", official_notification: "https://www.iprc.gov.in/files/general/Advertisement_12092026.pdf" };
  assert.ok(L.strongTwin(a, { ...a, id: "b", organization: "Indian Space Research Organisation", org_short: "ISRO", published: "2026-09-21", official_notification: "https://www.iprc.gov.in/files/careers/Advertisement_12092026.pdf" }));
  assert.strictEqual(L.noticeFile("https://x.gov.in/a/notice.pdf"), "", "a common file name proves nothing");
  const n = { id: "n", organization: "NMDC Limited", org_short: "NMDC", total_vacancies: 408, post_name: "Junior Engineer, Maintenance Assistant", application_start: "2026-12-24", published: "2026-12-17" };
  assert.ok(L.strongTwin(n, { ...n, id: "m", organization: "NMDC Limited, Ministry of Steel, Government of India" }));
  assert.strictEqual(L.strongTwin(n, { ...n, id: "m", application_start: "2026-11-01", published: "2026-11-05" }), false);
});

test("addRedirects: a rule whose target is retired later goes straight to the final page", () => {
  const f = require("path").join(require("os").tmpdir(), `nv-red-${process.pid}.json`);
  require("fs").writeFileSync(f, JSON.stringify([["/jobs/a/", "/jobs/b/"]]));
  L.addRedirects([["/jobs/b/", "/jobs/c/"], ["/jobs/c/", "/updates/"]], f);
  assert.deepStrictEqual(JSON.parse(require("fs").readFileSync(f, "utf8")), [["/jobs/a/", "/updates/"], ["/jobs/b/", "/updates/"], ["/jobs/c/", "/updates/"]]);
  require("fs").unlinkSync(f);
});

test("sanitizeJob: 'null' and 'Not specified' are no facts; a fee of Nil is one; the forgot-password page is no application page", () => {
  const o = L.sanitizeJob({ id: "x", title: "X Recruitment 2026", organization: "null", salary: "Not specified in the notification", qualification: "N/A", fee: "Nil", location: "Nagpur", apply_link: "https://portal.x.gov.in/apply/forgot-password.aspx", hi: { salary: "निर्दिष्ट नहीं", location: "नागपुर" } });
  assert.strictEqual(o.organization, undefined); assert.strictEqual(o.salary, undefined); assert.strictEqual(o.qualification, undefined); assert.strictEqual(o.fee, "Nil"); assert.strictEqual(o.location, "Nagpur");
  assert.strictEqual(o.hi.salary, undefined); assert.strictEqual(o.hi.location, "नागपुर"); assert.strictEqual(o.apply_link, "https://portal.x.gov.in/apply/");
  assert.strictEqual(L.sanitizeJob({ id: "x", title: "T", organization: "National Institute" }).organization, "National Institute");
  assert.strictEqual(L.loadJobs().map(L.sanitizeJob).filter((j) => /^(null|n\/a|not (specified|mentioned))$/i.test(j.organization || "")).length, 0);
});

test("ibpsHosted: a registration page IBPS runs for another employer belongs to that employer's listing", () => {
  const u = "https://ibpsreg.ibps.in/dpadec26/", list = [{ id: "a", organization: "Deendayal Port Authority", org_short: "DPA", application_end: "2027-01-04", apply_link: "https://www.deendayalport.gov.in/", source: "https://www.deendayalport.gov.in/x.pdf" }, { id: "b", organization: "National Seeds Corporation Limited", application_end: "2027-01-09" }];
  assert.strictEqual(L.ibpsHosted(u, "DPA Recruitment of AEE and ATM Registration From 05-Dec-2026", "", "2027-01-04", list).twin.id, "a"); assert.strictEqual(L.ibpsHosted("https://ibpsreg.ibps.in/nscdec26/", "NSCL Direct Recruitment of Various Posts", "Advertisement No. RECTT/1/NSC/2026", "2027-01-09", list).twin.id, "b");
  assert.strictEqual(L.ibpsHosted(u, "DPA Recruitment of AEE", "", "2027-02-01", list).twin, null, "another last date"); assert.strictEqual(L.ibpsHosted(u, "XYZ Recruitment of Officers", "", "2027-01-04", list).twin, null);
  assert.strictEqual(L.ibpsHosted("https://ibpsreg.ibps.in/crpcsa16/", "CRP CSA-XVI Registration", "", "2027-01-04", list), null, "IBPS's own recruitment"); assert.strictEqual(L.ibpsHosted("https://www.ibps.in/x", "DPA", "", "", list), null);
});

test("filters: entrance tests for courses, welfare schemes and articles on rules are no jobs", () => {
  for (const t of ["GUJCET 2027 Short Notification Out", "MHT CET 2027 Registration Begins", "NTA CMAT 2027 Notification", "UP CM Kamal Yojana 2026 – Apply Online", "RRB Group D Apprentice New Rule 2026: What Changes"]) assert.ok(L.OFF_TOPIC.test(t), t);
  for (const t of ["WBJEE Board Recruitment 2027 – 5 Posts", "Mukhyamantri Yojana Coordinator Recruitment 2026 – Apply for 40 Posts", "RRB Group D Recruitment 2027 – Apply Online"]) assert.ok(!L.OFF_TOPIC.test(t), t);
});
