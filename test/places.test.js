// node --test: the towns given to Google for Jobs (places.js, jobLocationLd in build.js)
const test = require("node:test");
const assert = require("node:assert");
const P = require("../places.js");
const B = require("../build.js");

const names = (t, s) => P.placesIn(t, s).map((p) => `${p.name}, ${p.region}`).join(" + ");
test("towns are found in free text, with their state and their official name", () => {
  assert.strictEqual(names("Department of Nephrology, AIIMS, New Delhi"), "New Delhi, Delhi");
  assert.strictEqual(names("Dahej (Gujarat), Kochi (Kerala)"), "Dahej, Gujarat + Kochi, Kerala");
  assert.strictEqual(names("Bangalore"), "Bengaluru, Karnataka");
  assert.strictEqual(names("Trivandrum, Kerala"), "Thiruvananthapuram, Kerala");
  assert.strictEqual(names("Sakhali"), "");
});
test("street and institution names are not places; shared names need the state", () => {
  assert.strictEqual(names("SGPGIMS Campus, Raebareli Road, Lucknow"), "Lucknow, Uttar Pradesh");
  assert.strictEqual(names("Bank of Baroda"), "");
  assert.strictEqual(names("Bilaspur"), "", "Chhattisgarh or Himachal?");
  assert.strictEqual(names("AIIMS Bilaspur, Himachal Pradesh"), "Bilaspur, Himachal Pradesh");
  assert.strictEqual(names("Boys' Hostel, Patna, Kendujhar, Odisha"), "Keonjhar, Odisha", "a village called Patna in Odisha");
});
test("jobLocation: real towns, never a sentence, a department or a head office", () => {
  const ld = (o) => [].concat(B.jobLocationLd({ id: "x", title: "X Recruitment 2026", organization: "X", ...o })).map((p) => p.address);
  assert.deepStrictEqual(ld({ location: "Pune (Accounts Officer); New Delhi (Audit Officer)" }).map((a) => a.addressLocality), ["Pune", "New Delhi"]);
  assert.strictEqual(ld({ location: "Selected candidates are liable to be posted anywhere in India" })[0].addressLocality, undefined);
  assert.strictEqual(ld({ location: "", organization: "National Institute of Technology Jamshedpur" })[0].addressLocality, "Jamshedpur");
  assert.strictEqual(ld({ location: "", organization: "Bank of Baroda" })[0].addressLocality, undefined, "a bank's name is not its branch");
  assert.strictEqual(ld({ location: "Himachal Pradesh", organization: "HP Rajya Chayan Aayog, Hamirpur" })[0].addressLocality, undefined, "a recruiting commission's office");
  assert.strictEqual(ld({ location: "Dhaka Hostel Complex, Dr. Mukherjee Nagar, Delhi-110009" })[0].addressLocality, "Delhi");
  assert.strictEqual(ld({ location: "Astana, Kazakhstan" })[0].addressCountry, "KZ");
});
