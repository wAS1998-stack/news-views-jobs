"use strict";
/* Exam dates as our own notices state them: "The examination will be held on 4 and 5 January 2027". Read by exam-calendar.js
   for exams no official calendar lists, and to notice that a listed exam was moved. Only a date that directly follows
   "exam … held / scheduled / take place …" counts; admit card, interview, skill test and result dates never do. */
const L = require("./lib.js");
const DAY = 864e5, p2 = (n) => String(n).padStart(2, "0"), add = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const MON = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const D = "\\d{1,2}(?:st|nd|rd|th)?", LIST = `${D}(?:\\s*(?:,\\s*and|,|and|&|to|-|–|—)\\s*${D})*`;
const RE = new RegExp(`\\b(?:(${LIST})\\s+(?:of\\s+)?(${MON})\\b\\.?(?:,?\\s+(20\\d\\d))?|(${MON})\\.?\\s+(${LIST})(?:,?\\s+(20\\d\\d))?)(?!\\d)`, "gi");
const monOf = (s) => "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(s.slice(0, 3).toLowerCase()) / 3 + 1;
const real = (d) => { const t = new Date(d + "T00:00:00Z"); return !isNaN(t) && t.toISOString().slice(0, 10) === d; };

const FULL = "January February March April May June July August September October November December".split(" ");
/** "03/01/2027", "03.01.2027" and "03-01-2027" are written out: 3 January 2027 (India puts the day first). */
const plain = (t) => String(t || "").replace(/(^|[^\d/.-])(\d{1,2})([/.-])(\d{1,2})\3(20\d\d)(?!\d)/g, (m, a, d, _, mo, y) => mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${a}${Number(d)} ${FULL[mo - 1]} ${y}` : m);

/** All dates of a text, with their place: [{ at, end, days: [[first, last]…] }]. "4 and 5 January 2027" is one entry. */
function datesIn(text) {
  const s = plain(text), out = []; let m; RE.lastIndex = 0;
  while ((m = RE.exec(s))) out.push({ at: m.index, end: m.index + m[0].length, list: m[1] || m[5], mo: monOf(m[2] || m[4]), y: m[3] || m[6] || "" });
  for (let i = out.length - 1; i >= 0; i--) if (!out[i].y && out[i + 1] && out[i + 1].y && out[i + 1].at - out[i].end < 12) out[i].y = String(Number(out[i + 1].y) - (out[i].mo > out[i + 1].mo ? 1 : 0));   // "28 December to 15 January 2027"
  const res = [];
  for (const x of out) {
    if (!x.y) continue;
    const days = [], tok = x.list.toLowerCase().match(/\d{1,2}|to|-|–|—|and|&|,/g), iso = (n) => `${x.y}-${p2(x.mo)}-${p2(n)}`;
    const between = /between(?: \w+){0,3}\s*$/i.test(s.slice(Math.max(0, x.at - 30), x.at));
    for (let i = 0; i < tok.length; i++) { if (!/\d/.test(tok[i])) continue; const range = days.length && (/to|-|–|—/.test(tok[i - 1]) || (between && /and|&/.test(tok[i - 1]))); if (range) days[days.length - 1][1] = iso(tok[i]); else days.push([iso(tok[i]), iso(tok[i])]); }
    if (!days.every(([a, z]) => real(a) && real(z) && a <= z)) continue;
    const prev = res[res.length - 1], gap = prev ? s.slice(prev.end, x.at) : "";
    const joined = prev && (/^\s*,?\s*(?:to|till|until|through|up ?to|-|–|—)\s*$/i.test(gap) || (/^\s*,?\s*and\s*$/i.test(gap) && /between(?: \w+){0,3}\s*$/i.test(s.slice(Math.max(0, prev.at - 30), prev.at))) || /^\s*(?:and|&)?\s*(?:will )?(?:continue|conclude|end)s?\s*(?:until|till|on|up ?to)?\s*$/i.test(gap));
    if (joined && prev.days[prev.days.length - 1][1] <= days[0][0]) { prev.days[prev.days.length - 1][1] = days[0][1]; prev.days.push(...days.slice(1)); prev.end = x.end; }
    else if (prev && /^\s*(?:,|and|&|, and|,? and on|, on)\s*$/i.test(gap)) { prev.days.push(...days); prev.end = x.end; }
    else res.push({ at: x.at, end: x.end, days });
  }
  return res;
}
const EXAM = /\b(?:exam(?:ination)?s?|cbts?|cbat|computer[- ]based(?: recruitment)? (?:test|exam(?:ination)?)|written test|tests?|papers?|mains|prelims?|preliminary|screening)\b/i;
const SET = /\b(?:held|scheduled|rescheduled|conducted|takes? place|taking place|begins?|commences?|starts?|set for|fixed for|slated for|postponed to|organi[sz]ed|now be on|appear for the)\b[^.;]{0,45}$/i;
const NOT = /admit cards?|hall tickets?|call letters?|admission certificates?|\b(?:download|link|released?|releasing|available|active|log ?in|apply|application|registration|results?|answer keys?|objections?|interviews?|counsell?ing|verification|skill|typing|stenograph\w*|physical|pet|pst|pmt|medical|city|earlier|previously|initially|originally|instead of|was (?:to be|scheduled)|cancell?ed)\b/i;
/** The exam days a notice states, or null. */
function examDays(text, from) {
  const s = plain(text).replace(/\s+/g, " "), all = [];
  for (const x of datesIn(s)) {
    const left = s.slice(Math.max(0, x.at - 170), x.at).split(/[.;](?=\s|"|$)|","|\["/).pop(), k = SET.exec(left); if (!k) continue;
    const before = left.slice(0, k.index), subj = before.match(EXAM); if (!subj) continue;
    const near = before.slice(Math.max(0, before.search(EXAM))) + k[0];
    if (NOT.test(near.replace(/admit cards? (?:for|of) the/i, "")) || /\b(?:skill|typing|physical|interview|verification|stenograph\w*|efficiency|standard|medical|trade)\b/i.test(before.slice(-90))) continue;
    if (x.days[0][0] >= from) all.push(x.days);
  }
  return all.length ? all.sort((a, b) => b.length - a.length || (a[0][0] < b[0][0] ? -1 : 1))[0] : null;
}
const CUT = /\s*[-–—:,(]?\s*\b(?:(?:revised|new|tentative|proposed|out|re-?|official|latest|final|expected|check|download|written|main exam|post[- ]wise)\s+)*(?:(?:mains?|prelims?|preliminary|tier[- ]?(?:\d|i+)|paper[- ]?(?:\d|i+)|cbt(?:[- ]?\d)?|phase[- ]?(?:\d|i+))\s+)*(?:exam(?:ination)?\s+(?:dates?|schedule|city|calendar|timings?|programme|notice)|admit cards?|hall tickets?|call letters?|admission (?:certificates?|cards?)|e-?admit|city (?:intimation|details|slip)|cbt (?:date|schedule)|test (?:date|schedule)|dates? 20\d\d|exam 20\d\d)\b.*$/i;
const STAGE = /\b(mains?|prelims?|preliminary|tier[- ]?(?:\d|i+)|paper[- ]?(?:\d|i+)|cbt(?:[- ]?\d)?|phase[- ]?(?:\d|i+)|stage[- ]?(?:\d|i+)|cbat|re-?exam)\b/i;
/** "PSSSB JE Mechanical Exam Date 2026 Out - Check Exam Schedule" → "PSSSB JE Mechanical", with the stage when named. */
function examName(title) {
  const t = String(title || "").replace(/\s+/g, " ").trim(); let n = t.replace(CUT, "").replace(/\s*[-–—:,(]\s*$/, "").replace(/\s+(?:20\d\d(?:-\d\d)?|out|revised|new)$/i, "").trim();
  if (n.length < 5 || n === t) return "";
  const st = (t.slice(n.length).match(STAGE) || [])[1]; if (st && !STAGE.test(n)) n += " " + st.replace(/^prelim(s|inary)?$/i, "prelims").replace(/^mains?$/i, "main exam");
  return n.slice(0, 110);
}
/* Not recruitment exams: universities, boards, admissions. */
const OTHER = /\buniversit|\bvmou\b|\bignou\b|term[- ]end|semester|\bb\.?ed\b|\bclass (?:\d|x|vi|ix)|board exam|\bnmms\b|scholarship|olympiad|\bboards?\b.*\b(?:1[02]th|practical|date ?sheet)|\bchse\b|\broutine\b|\bipmat\b|\bdummy\b|departmental|navodaya|\bneet\b|\bjee\b|\bcuet\b|counsell?ing/i;
const STAGES = /interview|\bdv\b|document verification|skill test|typing|physical|\bpet\b|\bpst\b|\bpmt\b|medical|certificate verification|counsell?ing|result|answer key|cancel/i;

/** One entry per exam a notice names: { t: name, days, id, on: date of the notice, src: "updates" | "jobs", p: posts,
    from: 1 = the vacancy gives a first day only }. */
/** Does this recruitment have a written exam? Its own selection steps decide; only without them the rest of the text. */
const WRITTEN = /written|\bcbt\b|computer[- ]based|online (?:test|exam)|\bexam|screening test|\bomr\b|\b(?:cgcat|afcat|prelims?|mains?|tier)\b|(?:common|aptitude|knowledge|entrance|admission) test/i;
const sits = (j) => { const S = JSON.stringify([].concat(j.selection_process || [])); return WRITTEN.test((S.length > 4 ? S : JSON.stringify([j.summary, j.title, j.how_to_apply])).replace(/(?:medical|physical|health|dental|eye)\s+(?:fitness\s+)?exam\w*|(?:sslc|matric\w*|board|degree|qualifying|passed?|class \w+)\s+(?:the\s+)?exam\w*/gi, "")); };

function noticeRows(updates, jobs, today) {
  const rows = [], old = add(today, -150), older = add(today, -250);        // a notice may move an exam that is eight months away
  for (const u of updates || []) {
    if (!/^(exam-date|admit-card)$/.test(u.type || "") || String(u.date || "") < older || OTHER.test(u.title) || STAGES.test(u.title)) continue;
    const t = examName(u.title); if (!t) continue;
    const text = [u.summary, ...[].concat(u.details || []), ...[].concat(u.steps || [])].map((x) => typeof x === "string" ? x : JSON.stringify(x || "")).join(" ");
    const days = examDays(text, add(String(u.date).slice(0, 10), -2)); if (!days || days[0][0] > add(String(u.date).slice(0, 10), 240)) continue;
    if (days[0][0].slice(0, 7) !== days[days.length - 1][1].slice(0, 7) && Date.parse(days[days.length - 1][1]) - Date.parse(days[0][0]) > 60 * DAY) continue;
    rows.push({ t, days, id: u.id, on: String(u.date).slice(0, 10), src: "updates", y: (u.title.match(/\b20\d\d\b/) || [""])[0], ...(days[days.length - 1][1] < today ? { over: 1 } : {}), org: [u.org_short, u.organization].filter(Boolean).join(" ") });
  }
  for (const j of jobs || []) {
    const d = String(j.exam_date || "").match(/^20\d\d-\d\d-\d\d$/), p = Number(j.total_vacancies) || 0;
    if (!d || p < 100 || j.exam_date < today || j.exam_date.endsWith("-01") || j.notice_status || L.applyMode(j) === "walkin" || String(j.published || "") < old || L.factless(j)) continue;
    if (!sits(j)) continue;
    const said = examDays([j.summary, ...[].concat(j.overview || []), ...[].concat(j.selection_process || []), j.eligibility_notes, ...[].concat(j.faq || []).map((f) => f && f.a)].filter((x) => typeof x === "string").join(" "), add(String(j.published || today).slice(0, 10), -2)), sure = said && said.some(([a]) => a === j.exam_date);
    rows.push({ t: String(j.title || "").replace(/\s*[-–—:|]\s*(?:apply|notification|check|out|online).*$/i, "").replace(/\s+/g, " ").trim(), days: sure ? said : [[j.exam_date, j.exam_date]], ...(sure ? {} : { from: 1 }), id: j.id, on: String(j.published || "").slice(0, 10), src: "jobs", p, org: [j.org_short, j.organization].filter(Boolean).join(" ") });
  }
  return rows;
}
module.exports = { datesIn, examDays, examName, noticeRows, add };
