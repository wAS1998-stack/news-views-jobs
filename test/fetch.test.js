// node --test: classify (jobs vs updates) and the id / fingerprint rules (fetch-jobs.js, shared by watch.js).
const test = require("node:test");
const assert = require("node:assert");
const F = require("../fetch-jobs.js");

test("classify: a cancellation or postponement notice is never a new job", () => {
  assert.notStrictEqual(F.classify("APS Bareilly Recruitment 2026 Cancelled – Official Notice PDF"), "job");
  assert.notStrictEqual(F.classify("Assam Rifles Technical and Tradesman Recruitment Rally 2026 Cancelled"), "job");
  assert.notStrictEqual(F.classify("XYZ Recruitment 2026 Postponed"), "job");
  assert.strictEqual(F.classify("SSC CGL Recruitment 2026 – Apply Online for 14582 Posts"), "job");
  assert.strictEqual(F.classify("RRB NTPC Result 2026 Out"), "result");
  assert.strictEqual(F.classify("UPSSSC PET Answer Key 2026"), "answer-key");
});

test("classify: marks of a paper and a commission's test for an old recruitment are no new jobs", () => {
  assert.strictEqual(F.classify("SSC JHT 2025 Paper-II Marks"), "result");
  assert.strictEqual(F.classify("UPSC Recruitment Test 2026 – 124 Posts"), "exam-date");
  assert.strictEqual(F.classify("NTA Recruitment Test 2026 – Apply Online for 80 Posts"), "job");
  assert.strictEqual(F.classify("AIIMS Nursing Officer Recruitment 2026 – 55% Marks in B.Sc Required"), "job");
});

test("cleanSlug keeps the numbers that tell recruitments apart", () => {
  const pairs = [["TNPSC Group 2 Recruitment 2026", "TNPSC Group 4 Recruitment 2026"], ["RRB NTPC CBT 1 Result 2026", "RRB NTPC CBT 2 Result 2026"]];
  for (const [a, b] of pairs) {
    assert.notStrictEqual(F.cleanSlug(a), F.cleanSlug(b));
    assert.notStrictEqual(F.fingerprint(a), F.fingerprint(b));
  }
  assert.strictEqual(F.cleanSlug("TNPSC Group 4 Recruitment 2026"), "tnpsc-group-4-2026");
  assert.strictEqual(F.cleanSlug("TNPSC Group IV Recruitment 2026"), "tnpsc-group-4-2026");
  assert.strictEqual(F.cleanSlug("RRB NTPC CBT 2 Result 2026"), "rrb-ntpc-cbt-2-result-2026");
  assert.strictEqual(F.cleanSlug("NTPC Jobs 2026 – Apply Online for 08 Senior Manager Engineer"), "ntpc-senior-manager-engineer-2026");
  assert.strictEqual(F.legacySlug("TNPSC Group 2 Recruitment 2026"), "tnpsc-group-2026");   // the old rule, for listings named before
});

test("a taken id held by a different recruitment gets a distinguisher", () => {
  const taken = new Set(["tnpsc-group-4-2026", "tnpsc-group-4-advt-11-2026"]);
  assert.strictEqual(F.distinctId("tnpsc-group-4-2026", { advt_no: "No. 11/2026", post_name: "Village Administrative Officer" }, taken), "tnpsc-group-4-village-administrative-2026");
  assert.strictEqual(F.sameRecruitment({ advt_no: "11/2026" }, { advt_no: "12/2026" }), false);
  assert.strictEqual(F.sameRecruitment({ post_name: "Junior Engineer", total_vacancies: 40 }, { post_name: "Junior Engineer", total_vacancies: 40 }), true);
});

test("fetch-jobs self-test passes", () => { F.selfTest(); });

test("classify: lists, panels and answer sheets of a recruitment that is over are updates, recruitments stay jobs", () => {
  for (const t of ["GPSC Opt-Out Provisional List 2026 Out - Download Medical Officer PDF", "RRC Jaipur Level-1 Provisional Part Panel 1 2026 Out",
    "SSC MTS / Havaldar Final Vacancy Notice 2026", "ZP Satara Medical Officer Interview List 2026 Out", "GMRC DV List 2026 Out - Download Junior Engineer PDF",
    "Pulwama KGBV Candidate List 2026 Out", "IOB SO Waitlist 2026 Out"]) assert.strictEqual(F.classify(t), "result", t);
  assert.strictEqual(F.classify("TNPSC OMR Answer Sheet 2026 Out - Download CTS Paper-I"), "answer-key");
  assert.strictEqual(F.classify("IBPS CRP PO/ MT 16th Interview Letter 2026"), "admit-card");
  assert.strictEqual(F.classify("DLSA Vidisha Driver Interview and Driving Test Date 2026 Out"), "exam-date");
  for (const t of ["UPSSSC Exam Calendar 2027", "RRC WR Sports Quota DV and Trial Schedule 2026 Out - Download Discipline-Wise Date PDF"]) assert.strictEqual(F.classify(t), "exam-date", t);
  for (const t of ["KEA ESI Pharmacy Officer KK Score List 2026 Out - Download Provisional Score List PDF", "AIIMS Bhubaneswar Eligibility Status 2026 Out - Download PDF"]) assert.strictEqual(F.classify(t), "result", t);
  for (const t of ["OSSC CGL Recruitment 2026 - 1,133 Group B and C Posts Notification Out", "SSC GD Constable 2027 Out - Apply Online for 25487 Posts", "ESIC Hospital Recruitment 2026 – Walk-in for 12 Senior Resident Posts", "NHM Recruitment 2026 – Apply Online for 200 Provisional Posts",
    "Control Panel Operator Recruitment 2026 – 5 Posts", "Panel Lawyer Recruitment 2026 – Apply Offline", "UPSC Special List Recruitment 2026 – 10 Posts"]) assert.strictEqual(F.classify(t), "job", t);
});
