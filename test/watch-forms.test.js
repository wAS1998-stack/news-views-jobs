"use strict";
/* The watcher of official bulletins (watch-forms.js) and what the photo size pages do with its findings. */
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const W = require("../watch-forms.js"), F = require("../formspecs.js");
// wording as in NTA's bulletins
const NEET = (sign, photo = "10 kb to 200 kb") => `Size of the photograph should be between ${photo} and in JPG/JPEG format (clearly legible). ii. Signature file should be in JPG/JPEG format between ${sign} iii. Left and right hands fingers and thumb impression should be between 10 KB to 200 KB. iv. Class 10 certificate and category certificate should be a PDF between 50 kb to 300 kb (clearly legible). v. Upload photo identity proof as JPG between 10 kb to 200 kb.`;
const neet = F.SPECS.find((e) => e.id === "neet");
const show = (L) => L.map((o) => `${o.k} ${o.v}`).join(", ");

test("every limit is read with the file it belongs to", () => {
  assert.strictEqual(show(W.limits(NEET("10 KB to 100 KB"))), "photo 10-200, sign 10-100, thumb 10-200, cert 50-300, id 10-200");
  assert.strictEqual(show(W.limits("Candidate’s signature (File size: 4kb – 30kb)")), "sign 4-30");
  assert.strictEqual(show(W.limits("the scanned photograph should not exceed 80 K.B.")), "photo -80");
  assert.strictEqual(show(W.limits("Photograph: 3.5 cm x 4.5 cm, 200 x 230 pixels")), "photo 3.5x4.5cm, photo 200x230px");
  assert.deepStrictEqual(W.limits("Fee of Rs. 10 to 200 for each paper. Page 10-50."), []);
});

test("same limits, one clear change, or not clear", () => {
  const old = W.limits(NEET("10 KB to 100 KB")), c = (t) => W.compare(neet.files, old, W.limits(t));
  assert.deepStrictEqual(c(NEET("10 kb - 100 kb")), { same: true });
  assert.deepStrictEqual(c(NEET("10 KB to 50 KB")), { set: { sign: [10, 50] } });
  assert.deepStrictEqual(c(NEET("10 KB to 50 KB", "20 kb to 300 kb")), { set: { photo: [20, 300], sign: [10, 50] } });
  assert.deepStrictEqual(c(NEET("10 KB to 50 KB or, for the signature in Hindi, 20 KB to 80 KB")).unsure, ["sign"]);
  assert.ok(c(NEET("10 KB to 100 KB") + " The photograph must be 413 x 531 pixels.").unsure);
  assert.deepStrictEqual(c("The bulletin is a scanned picture"), { unsure: ["all"] });
});

test("the newest bulletin of a page, official PDF addresses only", () => {
  const a = (u, t) => `<li><a class="x" href="${u}" target="_blank"><span>${t}</span></a></li>`, up = "https://cdnbbsr.s3waas.gov.in/s37bc/uploads/";
  const html = a(up + "2025/02/2025020754.pdf", "Information Bulletin") + a(up + "2027/02/202702091394640855.pdf", "Information Bulletin for NEET(UG)-2027") + a(up + "2027/03/202703011394640855.pdf", "Public Notice") + a("https://example.com/uploads/2027/04/20270401.pdf", "Information Bulletin") + a("#new", "Information Bulletin");
  assert.deepStrictEqual(W.newest(html, "https://neet.nta.nic.in/"), { u: up + "2027/02/202702091394640855.pdf", n: "Information Bulletin for NEET(UG)-2027", d: "2027-02-09" });
  assert.strictEqual(W.newest("<p>nothing</p>", "https://neet.nta.nic.in/"), null);
  for (const e of F.SPECS.filter((x) => x.site)) assert.ok(/^https:\/\/[^/]+\.(nic|gov)\.in\//.test(e.site) && e.src.d, e.id);
});

test("a run: finds the bulletin, waits when it cannot be read, drops a finding once it is typed in, marks dead links", async () => {
  const U = "https://cdnbbsr.s3waas.gov.in/s37bc/uploads/2027/02/202702091394640855.pdf", page = `<a href="${U}">Information Bulletin for NEET(UG)-2027</a>`;
  let next = NEET("10 KB to 50 KB"), old = NEET("10 KB to 100 KB");
  const run = (state, today, exams = [neet]) => W.main({ exams, today, state: JSON.parse(JSON.stringify(state)), save: false, force: false, readPage: async () => page, readDoc: async (u) => { const t = u === U ? next : old; if (t instanceof Error) throw t; return t; } });
  let S = await run({}, "2027-02-10");
  assert.deepStrictEqual([S.new.neet.u, S.new.neet.d, S.new.neet.seen, S.new.neet.set], [U, "2027-02-09", "2027-02-10", { sign: [10, 50] }]);
  assert.strictEqual(S.src.neet.ok, "2027-02-10");
  const again = await run(S, "2027-02-11"); assert.strictEqual(again.log.length, S.log.length);                 // reported once
  assert.strictEqual((await run(S, "2027-02-11", [{ ...neet, src: { ...neet.src, u: U, d: "2027-02-09" } }])).new.neet, undefined);
  next = new Error("timeout"); S = await run({}, "2027-02-10"); assert.deepStrictEqual([S.new.neet.unsure, S.new.neet.tries], [["all"], 1]);
  next = NEET("10 KB to 100 KB"); S = await run(S, "2027-02-11"); assert.strictEqual(S.new.neet.same, true); assert.strictEqual(S.new.neet.seen, "2027-02-10");
  old = Object.assign(new Error("HTTP 404"), { gone: true }); S = {};
  for (const d of ["2027-01-01", "2027-01-08", "2027-01-15"]) S = await run({ ...S, new: {} }, d, [{ ...neet, site: "" }]);
  assert.strictEqual(S.src.neet.gone, 3);
  old = new Error("timeout"); S = await run(S, "2027-01-22", [{ ...neet, site: "" }]); assert.strictEqual(S.src.neet.gone, 0);      // no answer is not "gone"
});

test("the pages: a clear finding is applied, an unclear one is announced, typed facts stay otherwise", () => {
  const n = { u: "https://cdnbbsr.s3waas.gov.in/x/uploads/2027/02/20270209.pdf", d: "2027-02-09", seen: "2027-02-10" }, on = (w) => F.applyWatch(F.SPECS, w), one = (E, id) => E.find((e) => e.id === id);
  let E = on({ new: { neet: { ...n, set: { sign: [10, 50] } } } }), e = one(E, "neet");
  assert.deepStrictEqual([e.files.find((f) => f.k === "sign").max, e.src.u, e.on, e.next, e.news.diff[0].slice(1)], [50, n.u, "2027-02-10", undefined, ["10–100", "10–50"]]);
  for (const x of E.filter((q) => q.site)) for (const q of x.faq) assert.ok(!/\d ?KB/.test(q[1]), x.id);
  assert.strictEqual(F.SPECS.find((x) => x.id === "neet").files.find((f) => f.k === "sign").max, 100);         // the typed facts are not touched
  E = on({ new: { neet: { ...n, same: true } } }); e = one(E, "neet"); assert.deepStrictEqual([e.src.u, e.news.diff, one(E, "jee-main").faq.length], [n.u, [], 1]);
  E = on({ new: { neet: { ...n, unsure: ["sign"] } } }); e = one(E, "neet"); assert.deepStrictEqual([e.src.u, !!e.alert, e.files.find((f) => f.k === "sign").max], [neet.src.u, true, 100]);
  E = on({ src: { neet: { u: neet.src.u, ok: "2027-01-05", gone: 0 }, ssc: { u: F.SPECS.find((x) => x.id === "ssc").src.u, gone: 3 } } }); assert.strictEqual(one(E, "neet").on, "2027-01-05"); assert.ok(one(E, "ssc").srcGone);
  assert.strictEqual(on(null).length, F.SPECS.length);

  // and as finished pages, in both languages
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "forms-")), "w.json");
  const page = (w) => { fs.writeFileSync(f, JSON.stringify(w)); return JSON.parse(execFileSync(process.execPath, ["-e", `const T=require(${JSON.stringify(path.join(__dirname, "../formtools.js"))});const g=(l,s)=>{const d=T.tools(l).find(x=>x.slug===s);return [d.body.slice(0,900),JSON.stringify(d.article),JSON.stringify(d.faq),d.date,d.intro]};console.log(JSON.stringify([g("en","neet-photo-signature-size"),g("hi","neet-photo-signature-size")]))`], { env: { ...process.env, FORM_WATCH: f }, maxBuffer: 64e6 }).toString()); };
  let [en, hi] = page({ new: { neet: { ...n, set: { sign: [10, 50] } } } });
  assert.match(en[0], /new bulletin came out on 9 February 2027.*signature 10–50 KB \(before: 10–100 KB\)/s); assert.match(hi[0], /9 फरवरी 2027 को नया बुलेटिन आया है.*हस्ताक्षर 10–50 KB \(पहले 10–100 KB\)/s);
  assert.ok(en[1].includes(n.u) && !/2026 bulletin\. NTA/.test(en[1])); assert.strictEqual(en[3], "2027-02-10"); assert.match(en[4], /signature: 10[^.]*50 KB/i);
  [en] = page({ new: { neet: { ...n, same: true } } }); assert.match(en[1], /the size limits are the same/); assert.ok(!/kit-alert/.test(en[0]));
  [en, hi] = page({ new: { neet: { ...n, unsure: ["all"] } } }); assert.match(en[0], /not compared every limit/); assert.ok(en[0].includes(n.u) && hi[0].includes(n.u));
});
