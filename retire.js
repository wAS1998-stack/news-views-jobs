"use strict";
/* Retirement calculators: pension, commutation, gratuity, leave encashment, UPS vs NPS, 8th Pay Commission pension
   (/tools/<slug>/ and /hi/tools/<slug>/; tools.js adds them to the tool pages). The sums are in ENGINE, which runs in the
   visitor's browser and here for the worked examples; test/retire.test.js checks them against official illustrations.
   The DA rate comes from da.js. Rules, last checked on 25 Dec 2026:
     pension       CCS (Pension) Rules 2021: rule 44, rule 45 (gratuity), rule 50 (family pension); gratuity limit 25 lakh
                   since 1 Jan 2024 (order of 30 May 2024)
     commutation   CCS (Commutation of Pension) Rules 1981, table of 2 Sep 2008; the full pension returns after 15 years
     increment     DoPT 20 May 2025 and 7 Dec 2026: the notional increment counts for the pension only
     private       Code on Social Security 2020 (in force 21 Nov 2025), Social Security (Central) Rules 2026, rule 33
     leave         CCS (Leave) Rules 1972, rule 39; tax: section 19 of the Income-tax Act 2025
     UPS and NPS   CCS (UPS under NPS) Rules 2025, PFRDA's UPS FAQ, NPS exit rules of Dec 2025
     8th CPC       CPC8 below: change it when the report is out or the Cabinet decides */

const ENGINE = `
var NV_COMM=[9.188,9.187,9.186,9.185,9.184,9.183,9.182,9.180,9.178,9.176,9.173,9.169,9.164,9.159,9.152,9.145,9.136,9.126,9.116,9.103,9.090,9.075,9.059,9.040,9.019,8.996,8.971,8.943,8.913,8.881,8.846,8.808,8.768,8.724,8.678,8.627,8.572,8.512,8.446,8.371,8.287,8.194,8.093,7.982,7.862,7.731,7.591,7.431,7.262,7.083,6.897,6.703,6.502,6.296,6.085,5.872,5.657,5.443,5.229,5.018,4.812,4.611];
function nvInr(n){return "₹"+Math.round(n).toLocaleString("en-IN")}
function nvUp(x){return Math.ceil(x-1e-6)}
function nvMid(x,a,b){return Math.max(a,Math.min(b,x))}
/* completed half-years of service: three months or more count as one */
function nvHalf(y,m){return 2*y+(m>=9?2:m>=3?1:0)}
/* value for the age on the next birthday, 20 to 81 */
function nvFactor(next){return NV_COMM[nvMid(Math.floor(next),20,81)-20]}
function nvCommute(pension,pct,age){var part=Math.floor(pension*pct/100+1e-6),k=nvFactor(age+1);return {part:part,factor:k,sum:nvUp(part*12*k)}}
/* yearly interest at which the lump sum equals 180 monthly cuts */
function nvLoan(factor){var a=1e-6,b=0.1,i,j;for(j=0;j<60;j++){i=(a+b)/2;if((1-Math.pow(1+i,-180))/i>factor*12)a=i;else b=i}return i*1200}
function nvGratuity(emol,half){return half<10?0:Math.min(2500000,nvUp(emol*Math.min(half/4,16.5)))}
function nvDeath(emol,y,m){var t=y*12+m;return Math.min(2500000,nvUp(emol*(t<12?2:t<60?6:t<132?12:t<240?20:Math.min(nvHalf(y,m)/2,33))))}
function nvPrivate(basic,total,y,m,fixed){var w=Math.max(basic,total/2),n=y+(m>6?1:0),s=Math.round(w*15/26*n);return {wages:w,years:n,ok:y>=5||!!(fixed&&y>=1),sum:Math.min(2000000,s),over:s>2000000}}
function nvLeave(base,da,el,hpl){var e=Math.min(300,el),h=Math.min(300-e,hpl),half=base/2;return {el:e,hpl:h,sum:Math.round((base+Math.round(base*da/100))/30*e+(half+Math.round(half*da/100))/30*h)}}
function nvLeaveTax(got,avg,days,years,taken){var L=[got,2500000,avg*10,Math.max(0,Math.min(days,30*years-taken))*avg/30];return {limits:L,free:Math.round(Math.min.apply(null,L))}}
function nvPension(o){
  var base=o.pay+(o.npa||0),da=Math.round(base*o.da/100),emol=base+da,half=nvHalf(o.y,o.m),r={base:base,da:da,emol:emol,half:half,ok:half>=20};
  r.gratuity=nvGratuity(emol,half);r.leave=nvLeave(base,o.da,o.el||0,o.hpl||0).sum;
  if(!r.ok){r.service=nvUp(emol/2*half);r.once=r.service+r.gratuity+r.leave;return r}
  var inc=o.notional?Math.round(o.pay*1.03/100)*100-o.pay:0,p0=nvMid(nvUp(Math.max(base,o.avg||0)/2),9000,125000),c=nvCommute(p0,o.pct,o.age);
  r.counted=Math.max(base+inc,o.avg||0);r.pension=nvMid(nvUp(r.counted/2),9000,125000);
  r.part=c.part;r.factor=c.factor;r.sum=c.sum;r.left=r.pension-c.part;r.dr=nvUp(r.pension*o.da/100);r.month=r.left+r.dr;r.later=r.pension+r.dr;
  r.famLow=nvMid(nvUp(base*0.3),9000,75000);r.famHigh=Math.max(r.famLow,Math.min(p0,nvMid(nvUp(base/2),9000,125000)));
  r.once=r.sum+r.gratuity+r.leave;return r;
}
/* UPS on retirement day: avg = average basic of the last 12 months, take = share of the fund taken out (0-60) */
function nvUps(avg,last,da,months,take){
  var full=months<120?0:Math.max(10000,Math.round(avg/2*Math.min(300,months)/300)),pay=Math.round(full*(1-take/100));
  return {full:full,pay:pay,dr:nvUp(pay*da/100),family:Math.round(pay*0.6),lump:Math.round((last+Math.round(last*da/100))/10*Math.floor(months/6))};
}
/* UPS and NPS projected to retirement; o: pay, da, done and left (years), fund, grow, ret, ann, price (% a year) */
function nvPlan(o){
  var n=Math.round(o.left*12),i=Math.pow(1+o.ret/100,1/12)-1,e=o.pay*(1+o.da/100),nps=o.fund,ups=o.fund,last=[],sum=0,k;
  for(k=0;k<n;k++){if(k&&k%12===0)e*=1+o.grow/100;nps=nps*(1+i)+e*0.24;ups=ups*(1+i)+e*0.2;last.push(e);if(last.length>12)last.shift()}
  for(k=0;k<last.length;k++)sum+=last[k];
  var avg=last.length?sum/last.length:e,months=Math.round(o.done*12)+n,p=Math.pow(1+o.price/100,n/12);
  return {months:months,prices:p,emol:e,npsFund:nps,upsFund:ups,ups:months<120?0:Math.max(avg/2*Math.min(300,months)/300,10000*(1+o.da/100)*p),
    lump:e/10*Math.floor(months/6),nps:nps*0.4*o.ann/1200,npsOnce:nps*0.6};
}
`;
// eslint-disable-next-line no-new-func
const E = new Function(ENGINE + "; return {NV_COMM,nvInr,nvUp,nvHalf,nvFactor,nvCommute,nvLoan,nvGratuity,nvDeath,nvPrivate,nvLeave,nvLeaveTax,nvPension,nvUps,nvPlan};")();
const inr = E.nvInr;

/* What is official about the 8th Pay Commission (also used by the salary calculator's status text). */
const CPC8 = {
  en: "The 8th Pay Commission was set up on 3 November 2025 and has 18 months to report, so its report is due around May 2027. It has not recommended a fitment factor yet (checked on 25 December 2026).",
  hi: "8वां वेतन आयोग 3 नवंबर 2025 को बना और उसे रिपोर्ट के लिए 18 महीने मिले हैं, यानी रिपोर्ट मई 2027 के आसपास आनी है। आयोग ने अभी कोई फिटमेंट फैक्टर नहीं सुझाया है (25 दिसंबर 2026 को जाँचा गया)।",
};
const RULES = "https://seepz.gov.in/uploads/175027136568530585800c8_CSS%20Pension%20Rules%202021_compressed.pdf";
const TABLE = "https://desw.gov.in/sites/default/files/penpost2006_0.pdf";
const UPS_FAQ = "https://www.pfrda.org.in/web/pfrda/w/faqs/ups";
const NPS_RETURNS = "https://npstrust.org.in/sites/default/files/scheme_retuen_pdf/Scheme_-_Central_Government.pdf";
const NOTIONAL = "https://www.staffnews.in/2026/12/notional-increment-dopt-clarification-7-december-2026.html";
const out = (u, s) => `<a href="${u}" rel="nofollow noopener" target="_blank">${s}</a>`;

/* ---- page pieces ---- */
const field = (id, label, val, attrs = "") => `<label>${label}<input id="${id}" type="number" inputmode="decimal" min="0" value="${val}"${attrs ? " " + attrs : ""}></label>`;
const pick = (id, label, opts, cur, full) => `<label${full ? ' class="full"' : ""}>${label}<select id="${id}">${opts.map(([v, s]) => `<option value="${v}"${String(v) === String(cur) ? " selected" : ""}>${s}</option>`).join("")}</select></label>`;
const check = (id, label) => `<label class="chk"><input id="${id}" type="checkbox"> ${label}</label>`;
const more = (label, html) => `<details class="old-ded"><summary>${label}</summary><div class="tool-grid two">${html}</div></details>`;
const js = (x) => JSON.stringify(x).replace(/</g, "\\u003c");
const box = (grid, extra, note, S, code) => `
<div class="tool">
  <div class="tool-grid two">
    ${grid.join("\n    ")}
  </div>
  ${extra}
  <div class="result" id="rt-res" aria-live="polite"></div>
  <p class="tool-note">${note}</p>
</div>
<script>
${ENGINE}
(function(){
var S=${js(S)},$=function(i){return document.getElementById(i)},v=function(i){var x=parseFloat($(i).value);return x>0?x:0},
f=function(k,x){return S[k].replace("{x}",x)},r=function(a,b,t){return "<tr"+(t?' class="tot"':"")+"><td>"+(t?"<b>"+a+"</b>":a)+"</td><td>"+(t?"<b>"+b+"</b>":b)+"</td></tr>"},
h=function(a){return '<tr><th colspan="2">'+a+"</th></tr>"},show=function(ids,on){ids.forEach(function(i){$(i).closest("label").style.display=on?"":"none"})},
big=function(a,b){return '<p class="big">'+a+(b?" <small>"+b+"</small>":"")+"</p>"},slip=function(x){return '<table class="slip">'+x+"</table>"};
${code}
document.querySelectorAll(".tool input,.tool select").forEach(function(e){e.addEventListener("input",run);e.addEventListener("change",run)});run();
})();
</script>`;
const wide = (heads, rows) => `<div class="table-wrap"><table class="slip wide"><tr>${heads.map((x) => `<th>${x}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</table></div>`;

/* ---- the calculators; c = { t(en, hi), hi, DA (rate now), M (pay matrix), next (rate expected next) } ---- */
const link = (c, slug, s) => `<a href="${c.hi ? "/hi" : ""}/tools/${slug}/">${s}</a>`;

function pension(c) {
  const { t, DA, M } = c, ex = E.nvPension({ pay: 78800, y: 33, m: 0, da: DA, pct: 40, age: 60, el: 300 });
  const S = {
    a: t("a month, with DR at {x}%", "हर महीने, {x}% DR के साथ"), later: t("After 15 years, when the commuted part comes back: <b>{x}</b> a month at the same DR.", "15 साल बाद, जब कम्यूटेड हिस्सा वापस जुड़ जाता है: इसी DR पर <b>{x}</b> हर महीने।"),
    m: t("Every month", "हर महीने"), basic: t("Basic pension (half of {x})", "बेसिक पेंशन ({x} का आधा)"), part: t("Commuted part, cut for 15 years", "कम्यूटेड हिस्सा, 15 साल तक कटेगा"),
    left: t("Basic pension left", "बची हुई बेसिक पेंशन"), dr: t("Dearness relief at {x}% on the full basic pension", "पूरी बेसिक पेंशन पर {x}% महंगाई राहत (DR)"), tot: t("Paid every month", "हर महीने मिलेगा"),
    once: t("Once, on retirement", "रिटायरमेंट पर एक बार"), sum: t("Commutation lump sum", "कम्यूटेशन की एकमुश्त रकम"), gr: t("Gratuity", "ग्रेच्युटी"), lv: t("Leave encashment", "लीव एनकैशमेंट"), all: t("Total", "कुल"), sg: t("Service gratuity", "सर्विस ग्रेच्युटी"),
    fam: t("Family pension, before DR", "पारिवारिक पेंशन, DR से पहले"), hi: t("In the first years (50%)", "शुरुआती वर्षों में (50%)"), lo: t("After that (30%)", "उसके बाद (30%)"),
    none: t("No monthly pension: that needs 10 years of qualifying service (9 years 9 months count as 10). Paid once instead:", "मासिक पेंशन नहीं मिलेगी: उसके लिए 10 साल की अर्हक सेवा चाहिए (9 साल 9 महीने को 10 गिना जाता है)। इसके बदले एक बार मिलेगा:"),
  };
  const body = box([
    field("pe-pay", t("Last basic pay (₹)", "अंतिम बेसिक पे (₹)"), 78800, 'step="100"'),
    field("pe-y", t("Years of qualifying service", "अर्हक सेवा के साल"), 33, 'max="45"'), field("pe-m", t("and months", "और महीने"), 0, 'max="11"'),
    field("pe-age", t("Age on retirement", "रिटायरमेंट के दिन उम्र"), 60, 'max="80"'),
    pick("pe-pct", t("Pension to commute", "कितनी पेंशन कम्यूट करनी है"), [[40, "40%"], [30, "30%"], [20, "20%"], [10, "10%"], [0, t("Nothing", "कुछ नहीं")]], 40),
    field("pe-el", t("Earned leave left (days)", "बची अर्जित छुट्टी (दिन)"), 300, 'max="300"'), field("pe-da", t("DA / DR rate (%)", "DA / DR दर (%)"), DA),
    check("pe-ni", t("I reach retirement age on 30 June or 31 December, one day before my increment", "मेरा रिटायरमेंट 30 जून या 31 दिसंबर को है, यानी इंक्रीमेंट से एक दिन पहले")),
  ], more(t("More details (average pay, NPA, half-pay leave)", "और जानकारी (औसत वेतन, NPA, अर्ध-वेतन छुट्टी)"),
    field("pe-avg", t("Average basic of the last 10 months, if higher (₹)", "पिछले 10 महीनों का औसत बेसिक, अगर ज़्यादा हो (₹)"), "") + field("pe-npa", t("Non-practising allowance, doctors only (₹)", "नॉन-प्रैक्टिसिंग अलाउंस, सिर्फ़ डॉक्टरों के लिए (₹)"), "") + field("pe-hpl", t("Half-pay leave left (days)", "बची अर्ध-वेतन छुट्टी (दिन)"), "")),
  t("GPF and group insurance savings are paid on top and are not counted here. Your pay and accounts office works out the final figures.", "GPF और ग्रुप इंश्योरेंस की जमा रकम अलग से मिलती है, वह यहाँ नहीं जोड़ी गई है। अंतिम हिसाब आपका वेतन एवं लेखा कार्यालय करता है।"), S, `
function run(){
  var o={pay:v("pe-pay"),npa:v("pe-npa"),avg:v("pe-avg"),y:v("pe-y"),m:v("pe-m"),da:v("pe-da"),pct:v("pe-pct"),age:v("pe-age"),el:v("pe-el"),hpl:v("pe-hpl"),notional:$("pe-ni").checked},p=nvPension(o);
  if(!p.ok){$("rt-res").innerHTML=big(nvInr(p.once))+"<p>"+S.none+"</p>"+slip(r(S.sg,nvInr(p.service))+r(S.gr,nvInr(p.gratuity))+r(S.lv,nvInr(p.leave))+r(S.all,nvInr(p.once),1));return}
  $("rt-res").innerHTML=big(nvInr(p.month),f("a",o.da))+(p.part?"<p>"+f("later",nvInr(p.later))+"</p>":"")+
    slip(h(S.m)+r(f("basic",nvInr(p.counted)),nvInr(p.pension))+(p.part?r(S.part,"− "+nvInr(p.part))+r(S.left,nvInr(p.left)):"")+r(f("dr",o.da),nvInr(p.dr))+r(S.tot,nvInr(p.month),1)+
    h(S.once)+(p.sum?r(S.sum,nvInr(p.sum)):"")+r(S.gr,nvInr(p.gratuity))+r(S.lv,nvInr(p.leave))+r(S.all,nvInr(p.once),1)+
    h(S.fam)+r(S.hi,nvInr(p.famHigh))+r(S.lo,nvInr(p.famLow)));
}`);
  const rows = M.filter((l) => parseInt(l.level, 10) <= 14).map((l) => { const top = l.cells[l.cells.length - 1], p = E.nvPension({ pay: top, y: 33, m: 0, da: DA, pct: 40, age: 60, el: 0 }); return [`${t("Level", "लेवल")} ${l.level}<br><small>${inr(top)}</small>`, inr(p.pension), inr(p.sum), inr(p.month)]; });
  return {
    slug: "pension-calculator", short: t("Pension calculator", "पेंशन कैलकुलेटर"),
    h1: t("Pension Calculator for Central Government Employees", "केंद्रीय कर्मचारियों के लिए पेंशन कैलकुलेटर"),
    title: t("Pension Calculator for Central Government Employees (7th CPC)", "पेंशन कैलकुलेटर: केंद्रीय कर्मचारी (7वां वेतन आयोग)"),
    desc: t(`Enter your last basic pay and service: monthly pension with DR at ${DA}%, commutation lump sum, gratuity, leave encashment and family pension under the CCS (Pension) Rules 2021.`, `अंतिम बेसिक पे और सेवा के साल डालें: ${DA}% DR के साथ मासिक पेंशन, कम्यूटेशन, ग्रेच्युटी, लीव एनकैशमेंट और पारिवारिक पेंशन तुरंत देखें।`),
    intro: t("For central government employees in the old pension scheme, which means those who joined before 1 January 2004. Enter your last basic pay and years of service to see your monthly pension and the money you get on retirement.", "यह कैलकुलेटर पुरानी पेंशन योजना वाले केंद्रीय कर्मचारियों के लिए है, यानी जो 1 जनवरी 2004 से पहले नौकरी में आए। अंतिम बेसिक पे और सेवा के साल डालें और देखें कि हर महीने कितनी पेंशन बनेगी और रिटायरमेंट पर कितना पैसा मिलेगा।"),
    body,
    article: [
      [t("How the pension is worked out", "पेंशन कैसे निकाली जाती है"), t(
        `The basic pension is half of your last basic pay, or half of your average basic pay over the last ten months if that is more. Ten years of qualifying service are enough for the full half. The pension cannot be less than ₹9,000 or more than ₹1,25,000 a month. <a href="/da/">Dearness relief</a>, now ${DA}%, is added and changes twice a year.</p><p>Example: a last basic pay of ₹78,800 gives a pension of ${inr(ex.pension)}. If you commute 40%, ${inr(ex.part)} a month is cut for 15 years and you get ${inr(ex.sum)} at once. ${inr(ex.left)} is left, and dearness relief of ${inr(ex.dr)} is still paid on the full pension: ${inr(ex.month)} a month in all.`,
        `बेसिक पेंशन आपके अंतिम बेसिक पे की आधी होती है; अगर पिछले दस महीनों का औसत बेसिक ज़्यादा हो तो उसकी आधी। पूरी 50% पेंशन के लिए दस साल की अर्हक सेवा काफ़ी है। पेंशन ₹9,000 से कम और ₹1,25,000 से ज़्यादा नहीं हो सकती। इसमें <a href="/hi/da/">महंगाई राहत (DR)</a> जुड़ती है, जो अभी ${DA}% है और साल में दो बार बदलती है।</p><p>उदाहरण: ₹78,800 के अंतिम बेसिक पे पर पेंशन ${inr(ex.pension)} बनती है। 40% कम्यूट करने पर 15 साल तक हर महीने ${inr(ex.part)} कटते हैं और बदले में ${inr(ex.sum)} एक साथ मिलते हैं। ${inr(ex.left)} बचते हैं, और ${inr(ex.dr)} की महंगाई राहत पूरी पेंशन पर मिलती रहती है: कुल ${inr(ex.month)} हर महीने।`)],
      [t("What you get once on retirement", "रिटायरमेंट पर एक बार क्या मिलता है"), t(
        `In the same example, with 33 years of service and 300 days of leave: commutation ${inr(ex.sum)}, <a href="/tools/gratuity-calculator/">gratuity</a> ${inr(ex.gratuity)} and <a href="/tools/leave-encashment-calculator/">leave encashment</a> ${inr(ex.leave)}, together ${inr(ex.once)}. Government employees pay no income tax on any of the three.`,
        `इसी उदाहरण में, 33 साल की सेवा और 300 दिन की छुट्टी के साथ: कम्यूटेशन ${inr(ex.sum)}, <a href="/hi/tools/gratuity-calculator/">ग्रेच्युटी</a> ${inr(ex.gratuity)} और <a href="/hi/tools/leave-encashment-calculator/">लीव एनकैशमेंट</a> ${inr(ex.leave)}, यानी कुल ${inr(ex.once)}। सरकारी कर्मचारी को इन तीनों पर इनकम टैक्स नहीं देना पड़ता।`)],
      [t("Pension by pay level", "पे लेवल के हिसाब से पेंशन"), `<p>${t(`For someone who retires at 60 from the last cell of a level, commutes 40% and gets DR at ${DA}%.`, `जो कर्मचारी 60 साल की उम्र में अपने लेवल के आख़िरी सेल से रिटायर हो, 40% पेंशन कम्यूट करे और ${DA}% DR पाए।`)}</p>${wide([t("Level and pay", "लेवल और वेतन"), t("Basic pension", "बेसिक पेंशन"), t("Lump sum", "एकमुश्त"), t("Each month", "हर महीने")], rows)}`],
      [t("Family pension", "पारिवारिक पेंशन"), t(
        "After the pensioner's death the family gets 30% of the last basic pay, between ₹9,000 and ₹75,000 a month, plus DR. At first the rate is 50%: for ten years if the employee died in service; otherwise for seven years, or until the pensioner would have turned 67, whichever comes first. In that second case it cannot be more than the pension itself.",
        "पेंशनर की मृत्यु के बाद परिवार को अंतिम बेसिक पे का 30% मिलता है (₹9,000 से ₹75,000 महीना) और उस पर DR। शुरू में दर 50% रहती है: सेवा के दौरान मृत्यु होने पर दस साल तक; रिटायरमेंट के बाद मृत्यु होने पर सात साल तक या उस तारीख तक जब पेंशनर 67 साल के होते, जो भी पहले हो। दूसरी स्थिति में यह रकम पेंशन से ज़्यादा नहीं हो सकती।")],
      [t("More pension from the age of 80", "80 साल की उम्र से ज़्यादा पेंशन"), t(
        "The basic pension goes up by 20% from the month you turn 80, by 30% from 85, 40% from 90 and 50% from 95. From 100 it doubles.",
        "जिस महीने आप 80 साल के होते हैं, उसी महीने से बेसिक पेंशन 20% बढ़ जाती है; 85 से 30%, 90 से 40% और 95 से 50%। 100 साल की उम्र से यह दोगुनी हो जाती है।")],
      [t("Retiring on 30 June or 31 December", "30 जून या 31 दिसंबर को रिटायरमेंट"), t(
        `If you reach retirement age on 30 June or 31 December, one day before your yearly increment, that increment is added on paper when your pension is worked out. It does not count for gratuity, commutation or family pension, and not for voluntary retirement. The personnel department confirmed this in a ${out(NOTIONAL, "note of 7 December 2026")}. Tick the box above to include it.`,
        `अगर आप 30 जून या 31 दिसंबर को, यानी सालाना इंक्रीमेंट से एक दिन पहले, सेवानिवृत्ति की उम्र पूरी करते हैं तो पेंशन निकालते समय वह इंक्रीमेंट काग़ज़ पर जोड़ा जाता है (नोशनल इंक्रीमेंट)। ग्रेच्युटी, कम्यूटेशन और पारिवारिक पेंशन में यह नहीं जुड़ता, और स्वैच्छिक रिटायरमेंट पर भी लागू नहीं है। कार्मिक विभाग ने ${out(NOTIONAL, "7 दिसंबर 2026 के नोट")} में यही दोहराया है। इसे जोड़ने के लिए ऊपर वाले बॉक्स पर टिक करें।`)],
      [t("Where the rules are", "नियम कहाँ लिखे हैं"), t(
        `${out(RULES, "CCS (Pension) Rules, 2021")}: rule 44 for the pension, rule 45 for gratuity, rule 50 for family pension. Commutation follows the CCS (Commutation of Pension) Rules, 1981. If you joined on or after 1 January 2004 you are in NPS or UPS: use the <a href="/tools/ups-vs-nps-calculator/">UPS and NPS calculator</a>.`,
        `${out(RULES, "CCS (पेंशन) नियम, 2021")}: नियम 44 पेंशन, नियम 45 ग्रेच्युटी और नियम 50 पारिवारिक पेंशन के लिए। कम्यूटेशन CCS (पेंशन का सारांशीकरण) नियम, 1981 से होता है। अगर आप 1 जनवरी 2004 या उसके बाद नौकरी में आए हैं तो आप NPS या UPS में हैं: उसके लिए <a href="/hi/tools/ups-vs-nps-calculator/">UPS और NPS कैलकुलेटर</a> देखें।`)],
    ],
    faq: [
      { q: t("How many years of service do I need for a central government pension?", "केंद्र सरकार की पेंशन के लिए कितने साल की सेवा चाहिए?"), a: t("Ten years of qualifying service; nine years and nine months count as ten. With less, a service gratuity is paid once instead of a monthly pension.", "दस साल की अर्हक सेवा; नौ साल नौ महीने को दस साल गिना जाता है। इससे कम सेवा पर मासिक पेंशन की जगह एक बार सर्विस ग्रेच्युटी मिलती है।") },
      { q: t("Do I need 33 years of service for the full pension?", "क्या पूरी पेंशन के लिए 33 साल की सेवा ज़रूरी है?"), a: t("No. Ten years are enough for the full 50%. Length of service still matters for gratuity, which reaches its maximum at 33 years.", "नहीं। पूरी 50% पेंशन के लिए दस साल काफ़ी हैं। सेवा की लंबाई ग्रेच्युटी में काम आती है, जो 33 साल पर सबसे ज़्यादा होती है।") },
      { q: t("What are the minimum and maximum pension?", "न्यूनतम और अधिकतम पेंशन कितनी है?"), a: t("₹9,000 and ₹1,25,000 a month under the 7th Pay Commission scales, before dearness relief.", "7वें वेतन आयोग के वेतनमान में ₹9,000 और ₹1,25,000 महीना, महंगाई राहत जोड़ने से पहले।") },
      { q: t("Are HRA and DA counted for the pension?", "क्या पेंशन में HRA और DA गिने जाते हैं?"), a: t("No. Only basic pay counts (for doctors also the non-practising allowance). Dearness relief is added to the pension afterwards. For gratuity and leave encashment, DA is counted.", "नहीं। सिर्फ़ बेसिक पे गिना जाता है (डॉक्टरों के लिए NPA भी)। महंगाई राहत पेंशन पर बाद में जुड़ती है। ग्रेच्युटी और लीव एनकैशमेंट में DA गिना जाता है।") },
      { q: t("Will the 8th Pay Commission change my pension?", "क्या 8वें वेतन आयोग से मेरी पेंशन बदलेगी?"), a: t("Past pay commissions revised pensions too, but nothing has been decided this time. The commission's report is due around May 2027.", "पिछले वेतन आयोगों में पेंशन भी बढ़ी थी, लेकिन इस बार अभी कुछ तय नहीं है। आयोग की रिपोर्ट मई 2027 के आसपास आनी है।") },
    ],
  };
}

function commutation(c) {
  const { t, DA } = c, k = E.nvFactor(61), ex = E.nvCommute(50000, 40, 60), months = Math.round(k * 12), loan = E.nvLoan(k);
  const S = {
    a: t("paid to you at once", "एक साथ मिलेंगे"), age: t("Commutation value for age {x} (next birthday)", "{x} साल (अगला जन्मदिन) के लिए कम्यूटेशन मान"), part: t("Cut from the pension each month", "पेंशन से हर महीने कटेगा"), left: t("Basic pension left", "बची हुई बेसिक पेंशन"),
    dr: t("Dearness relief at {x}%, on the full pension", "{x}% महंगाई राहत, पूरी पेंशन पर"), tot: t("Paid every month", "हर महीने मिलेगा"), without: t("Without commutation", "कम्यूटेशन न करने पर"), back: t("Full pension again from", "पूरी पेंशन फिर से शुरू"),
    given: t("Total cut over 15 years", "15 साल में कुल कटौती"), loan: t("Compared with a loan, that is interest of about <b>{x}%</b> a year, and nothing is owed if the pensioner dies early.", "कर्ज़ से तुलना करें तो यह लगभग <b>{x}%</b> सालाना ब्याज के बराबर है, और पेंशनर की मृत्यु पहले हो जाए तो कुछ लौटाना नहीं पड़ता।"),
    loc: c.hi ? "hi-IN" : "en-IN",
  };
  const body = box([
    field("co-p", t("Basic pension (₹ a month)", "बेसिक पेंशन (₹ महीना)"), 50000), pick("co-pct", t("Share to commute", "कितना हिस्सा कम्यूट करना है"), [[40, "40%"], [30, "30%"], [20, "20%"], [10, "10%"], [50, t("50% (forces)", "50% (सेना)")]], 40),
    field("co-age", t("Age on that day", "उस दिन उम्र"), 60, 'max="80"'), `<label>${t("Retirement date", "रिटायरमेंट की तारीख")}<input id="co-d" type="date"></label>`, field("co-da", t("DR rate (%)", "DR दर (%)"), DA),
  ], "", t("Civil pensioners can commute up to 40%, armed forces pensioners up to 50%. The 15 years run from the day the cut starts, normally the day after retirement if the lump sum is paid with the first pension.", "सिविल पेंशनर 40% तक और सेना के पेंशनर 50% तक पेंशन कम्यूट कर सकते हैं। 15 साल उस दिन से गिने जाते हैं जिस दिन कटौती शुरू होती है; एकमुश्त रकम पहली पेंशन के साथ मिल जाए तो आम तौर पर रिटायरमेंट के अगले दिन से।"), S, `
var now=new Date(),end=new Date(Date.UTC(now.getFullYear(),now.getMonth()+1,0));$("co-d").value=end.toISOString().slice(0,10);
function run(){
  var p=v("co-p"),age=nvMid(Math.floor(v("co-age")),19,80),q=nvCommute(p,v("co-pct"),age),dr=nvUp(p*v("co-da")/100),d=$("co-d").value?new Date($("co-d").value+"T00:00:00Z"):null,back="–";
  if(d&&!isNaN(d)){d.setUTCDate(d.getUTCDate()+1);d.setUTCFullYear(d.getUTCFullYear()+15);back=d.toLocaleDateString(S.loc,{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"})}
  $("rt-res").innerHTML=big(nvInr(q.sum),S.a)+slip(r(f("age",age+1),q.factor.toFixed(3))+r(S.part,nvInr(q.part))+r(S.left,nvInr(p-q.part))+r(f("dr",v("co-da")),nvInr(dr))+r(S.tot,nvInr(p-q.part+dr),1)+
    r(S.without,nvInr(p+dr))+r(S.back,back)+r(S.given,nvInr(q.part*180)))+"<p>"+f("loan",nvLoan(q.factor).toFixed(1))+"</p>";
}`);
  const grid = `<div class="cells">${E.NV_COMM.map((x, i) => `<span><small>${t(`Age ${i + 20}`, `उम्र ${i + 20}`)}</small>${x.toFixed(3)}</span>`).join("")}</div>`;
  return {
    slug: "commutation-of-pension-calculator", short: t("Commutation calculator and table", "पेंशन कम्यूटेशन कैलकुलेटर"),
    h1: t("Commutation of Pension Calculator and Table", "पेंशन कम्यूटेशन कैलकुलेटर और टेबल"),
    title: t("Commutation of Pension Calculator with Table (Age 20 to 81)", "पेंशन कम्यूटेशन कैलकुलेटर और पूरी टेबल (उम्र 20 से 81)"),
    desc: t("Lump sum for commuting up to 40% of your pension, the pension that is left, the date the full pension returns after 15 years, and the full commutation table.", "40% तक पेंशन कम्यूट करने पर कितनी एकमुश्त रकम मिलेगी, कितनी पेंशन बचेगी और 15 साल बाद पूरी पेंशन कब लौटेगी; साथ में पूरी कम्यूटेशन टेबल।"),
    intro: t("Central government pensioners can exchange up to 40% of their basic pension for a lump sum. Enter your basic pension and age to see the amount, the pension that is left and when the full pension comes back.", "केंद्र सरकार के पेंशनर अपनी बेसिक पेंशन का 40% तक हिस्सा एकमुश्त रकम से बदल सकते हैं। बेसिक पेंशन और उम्र डालें और देखें कि कितनी रकम मिलेगी, कितनी पेंशन बचेगी और पूरी पेंशन कब लौटेगी।"),
    body,
    article: [
      [t("How the lump sum is worked out", "एकमुश्त रकम कैसे निकलती है"), t(
        `Commuted part of the monthly pension × 12 × commutation value. The value comes from the government's table and goes by your age on your <b>next birthday</b>, not your age today: whoever retires at 60 uses the value for 61, which is ${k.toFixed(3)}.</p><p>Example: 40% of a ₹50,000 pension is ${inr(ex.part)} a month. ${ex.part.toLocaleString("en-IN")} × 12 × ${k.toFixed(3)} = ${inr(ex.sum)}.`,
        `मासिक पेंशन का कम्यूटेड हिस्सा × 12 × कम्यूटेशन मान। यह मान सरकारी टेबल से आता है और आज की उम्र से नहीं, बल्कि <b>अगले जन्मदिन की उम्र</b> से देखा जाता है: 60 साल में रिटायर होने वाले के लिए 61 का मान लगता है, जो ${k.toFixed(3)} है।</p><p>उदाहरण: ₹50,000 की पेंशन का 40% यानी ${inr(ex.part)} महीना। ${ex.part.toLocaleString("en-IN")} × 12 × ${k.toFixed(3)} = ${inr(ex.sum)}।`)],
      [t("What you give up, and is it worth it?", "बदले में क्या छोड़ना पड़ता है, और क्या यह फ़ायदेमंद है?"), t(
        `The commuted part is cut every month for 15 years and then comes back in full. Dearness relief is paid on the full basic pension all along, and family pension is not reduced.</p><p>For someone retiring at 60, the cuts add up to the lump sum after about ${Math.floor(months / 12)} years and ${months % 12} months, and over 15 years to ${(180 / (k * 12)).toFixed(2)} times the lump sum. That equals a loan at about ${loan.toFixed(1)}% interest a year, except that nothing has to be paid back if the pensioner dies early. The lump sum is free of income tax for government employees.`,
        `कम्यूटेड हिस्सा 15 साल तक हर महीने कटता है और फिर पूरा वापस जुड़ जाता है। महंगाई राहत शुरू से पूरी बेसिक पेंशन पर मिलती है, और पारिवारिक पेंशन कम नहीं होती।</p><p>60 साल में रिटायर होने वाले की कटौती लगभग ${Math.floor(months / 12)} साल ${months % 12} महीने में एकमुश्त रकम के बराबर हो जाती है और 15 साल में उसकी ${(180 / (k * 12)).toFixed(2)} गुना। यह लगभग ${loan.toFixed(1)}% सालाना ब्याज वाले कर्ज़ जैसा है, फ़र्क बस इतना कि पेंशनर की मृत्यु पहले हो जाए तो कुछ लौटाना नहीं पड़ता। सरकारी कर्मचारियों के लिए यह रकम इनकम टैक्स से मुक्त है।`)],
      [t("Commutation table", "कम्यूटेशन टेबल"), `<p>${t(`Value for the age on the next birthday, in force since 2 September 2008. For ₹1,000 of monthly pension commuted at 60, the lump sum is ${inr(E.nvUp(12000 * k))}.`, `अगले जन्मदिन की उम्र के लिए मान, 2 सितंबर 2008 से लागू। 60 साल की उम्र में ₹1,000 मासिक पेंशन कम्यूट करने पर ${inr(E.nvUp(12000 * k))} मिलते हैं।`)}</p>${grid}`],
      [t("15 years or 12?", "15 साल या 12 साल?"), t(
        "Pensioners' associations have asked the 8th Pay Commission to bring the full pension back after 12 years or earlier. No order has changed the 15 years so far (checked on 25 December 2026).",
        "पेंशनर संगठनों ने 8वें वेतन आयोग से माँग की है कि पूरी पेंशन 12 साल या उससे पहले लौटे। अभी तक 15 साल का नियम बदलने वाला कोई आदेश नहीं आया है (25 दिसंबर 2026 को जाँचा गया)।")],
      [t("Rules", "नियम"), t(
        `CCS (Commutation of Pension) Rules, 1981. The table is printed in the ${out(TABLE, "government's order for armed forces pensioners")} too, who may commute up to 50%. For the whole retirement calculation use the ${link(c, "pension-calculator", "pension calculator")}.`,
        `CCS (पेंशन का सारांशीकरण) नियम, 1981। यही टेबल ${out(TABLE, "सशस्त्र बलों के पेंशनरों के सरकारी आदेश")} में भी छपी है, जो 50% तक पेंशन कम्यूट कर सकते हैं। रिटायरमेंट का पूरा हिसाब ${link(c, "pension-calculator", "पेंशन कैलकुलेटर")} में देखें।`)],
    ],
    faq: [
      { q: t("What is the commutation value at the age of 60?", "60 साल की उम्र पर कम्यूटेशन मान कितना है?"), a: t(`${k.toFixed(3)} for someone who retires at 60, because the table goes by the next birthday (61). The value 8.287, printed next to 60, is for someone who is still 59 on the day.`, `60 साल में रिटायर होने वाले के लिए ${k.toFixed(3)}, क्योंकि टेबल अगले जन्मदिन (61) से देखी जाती है। टेबल में 60 के सामने छपा 8.287 उसके लिए है जो उस दिन 59 साल का है।`) },
      { q: t("When does the full pension come back?", "पूरी पेंशन कब वापस मिलती है?"), a: t("15 years after the cut started. It has to be restored by the bank or pension office; check your pension slip in that month.", "कटौती शुरू होने के 15 साल बाद। इसे बैंक या पेंशन कार्यालय बहाल करता है; उस महीने अपनी पेंशन स्लिप ज़रूर देखें।") },
      { q: t("Is the lump sum taxable?", "क्या एकमुश्त रकम पर टैक्स लगता है?"), a: t("Not for government employees. For others, the value of one third of the pension is tax-free if they also get gratuity, otherwise half.", "सरकारी कर्मचारियों को नहीं। बाकी लोगों के लिए, ग्रेच्युटी भी मिली हो तो पेंशन के एक-तिहाई हिस्से का मूल्य टैक्स-मुक्त है, नहीं तो आधे का।") },
      { q: t("Do I need a medical examination?", "क्या मेडिकल जाँच ज़रूरी है?"), a: t("Not if you apply within one year of a normal retirement. After that a medical examination decides which value is used.", "सामान्य रिटायरमेंट के एक साल के अंदर आवेदन करने पर नहीं। उसके बाद मेडिकल जाँच से तय होता है कि कौन सा मान लगेगा।") },
      { q: t("Does commutation reduce the family pension?", "क्या कम्यूटेशन से पारिवारिक पेंशन घटती है?"), a: t("No. Family pension is worked out from the last pay, and nothing is recovered from the family.", "नहीं। पारिवारिक पेंशन अंतिम वेतन से निकलती है और परिवार से कोई वसूली नहीं होती।") },
    ],
  };
}

function gratuity(c) {
  const { t, DA } = c, emol = (b) => b + Math.round(b * DA / 100), pay = 56900, cap = Math.ceil(2500000 / 16.5 / (1 + DA / 100) / 10) * 10, pv = E.nvPrivate(40000, 100000, 10, 0);
  const S = {
    c1: t("gratuity", "ग्रेच्युटी"), em: t("Basic pay + DA", "बेसिक पे + DA"), hf: t("Completed half-years of service", "सेवा की पूरी छमाहियाँ"), tm: t("Times basic pay + DA", "बेसिक पे + DA का गुना"), cap: t("The limit of {x} applies.", "यहाँ {x} की सीमा लागू है।"),
    five: t("Gratuity needs five years of qualifying service (4 years 9 months count as five).", "ग्रेच्युटी के लिए पाँच साल की अर्हक सेवा चाहिए (4 साल 9 महीने को पाँच गिना जाता है)।"), w: t("Wages counted", "गिना गया वेतन"), y: t("Years counted", "गिने गए साल"),
    half: t("Allowances are more than half of your pay, so half of the total pay counts as wages.", "भत्ते कुल वेतन के आधे से ज़्यादा हैं, इसलिए कुल वेतन का आधा गिना गया है।"),
    no: t("The law asks for five years of service, or one year for a fixed-term contract. Exceptions are death and disablement; the amount below would then apply.", "क़ानून के हिसाब से पाँच साल की सेवा चाहिए; निश्चित अवधि (fixed-term) के अनुबंध में एक साल। मृत्यु या विकलांगता में यह शर्त नहीं है; तब नीचे की रकम लागू होगी।"),
  };
  const body = box([
    pick("gr-k", t("Type of job", "नौकरी का प्रकार"), [["g", t("Central government: retirement", "केंद्र सरकार: रिटायरमेंट")], ["d", t("Central government: death in service", "केंद्र सरकार: सेवा के दौरान मृत्यु")], ["p", t("Private company", "प्राइवेट कंपनी")]], "g", 1),
    field("gr-b", t("Last basic pay (₹)", "अंतिम बेसिक पे (₹)"), pay), field("gr-da", t("DA rate (%)", "DA दर (%)"), DA),
    field("gr-w", t("Basic pay + DA (₹ a month)", "बेसिक पे + DA (₹ महीना)"), 40000), field("gr-t", t("Total pay with allowances (₹ a month)", "भत्तों सहित कुल वेतन (₹ महीना)"), 100000),
    field("gr-y", t("Years of service", "सेवा के साल"), 30, 'max="50"'), field("gr-m", t("and months", "और महीने"), 0, 'max="11"'), check("gr-f", t("Fixed-term contract", "निश्चित अवधि का अनुबंध (fixed-term)")),
  ], "", t("Central government figures also hold for employees in NPS and UPS. State governments have their own limits.", "केंद्र सरकार वाला हिसाब NPS और UPS के कर्मचारियों पर भी लागू है। राज्य सरकारों की अपनी सीमाएँ हैं।"), S, `
function run(){
  var k=$("gr-k").value,y=v("gr-y"),m=v("gr-m"),s,g,p;show(["gr-b","gr-da"],k!=="p");show(["gr-w","gr-t","gr-f"],k==="p");
  if(k==="p"){p=nvPrivate(v("gr-w"),v("gr-t"),y,m,$("gr-f").checked);
    $("rt-res").innerHTML=big(nvInr(p.sum),S.c1)+(p.ok?"":'<p class="no">'+S.no+"</p>")+slip(r(S.w,nvInr(p.wages))+r(S.y,p.years))+(p.wages>v("gr-w")?"<p>"+S.half+"</p>":"")+(p.over?"<p>"+f("cap",nvInr(2000000))+"</p>":"");return}
  s=v("gr-b")+Math.round(v("gr-b")*v("gr-da")/100);g=k==="d"?nvDeath(s,y,m):nvGratuity(s,nvHalf(y,m));
  $("rt-res").innerHTML=big(nvInr(g),S.c1)+(g?"":'<p class="no">'+S.five+"</p>")+slip(r(S.em,nvInr(s))+r(S.hf,nvHalf(y,m))+(g&&g<2500000?r(S.tm,Math.round(g/s*100)/100):""))+(g>=2500000?"<p>"+f("cap",nvInr(2500000))+"</p>":"");
}`);
  const rows = [5, 10, 15, 20, 25, 30, 33].map((y) => [t(`${y} years`, `${y} साल`), String(Math.min(y / 2, 16.5)), inr(E.nvGratuity(emol(pay), 2 * y))]);
  return {
    slug: "gratuity-calculator", short: t("Gratuity calculator", "ग्रेच्युटी कैलकुलेटर"),
    h1: t("Gratuity Calculator: Government and Private Employees", "ग्रेच्युटी कैलकुलेटर: सरकारी और प्राइवेट कर्मचारी"),
    title: t("Gratuity Calculator: Central Govt (₹25 Lakh) and Private", "ग्रेच्युटी कैलकुलेटर: केंद्र सरकार (₹25 लाख) और प्राइवेट"),
    desc: t(`Gratuity for central government employees with DA at ${DA}% (limit ₹25 lakh), death gratuity, and private employees under the new labour code (limit ₹20 lakh).`, `${DA}% DA के साथ केंद्रीय कर्मचारियों की ग्रेच्युटी (सीमा ₹25 लाख), मृत्यु ग्रेच्युटी और नए श्रम क़ानून में प्राइवेट कर्मचारियों की ग्रेच्युटी (सीमा ₹20 लाख)।`),
    intro: t("Choose your type of job. Central government employees get a quarter of a month's basic pay and DA for every half-year of service; private employees get 15 days' wages for every year.", "अपनी नौकरी का प्रकार चुनें। केंद्रीय कर्मचारियों को हर छह महीने की सेवा पर बेसिक पे और DA का एक-चौथाई मिलता है; प्राइवेट कर्मचारियों को हर साल की सेवा पर 15 दिन का वेतन।"),
    body,
    article: [
      [t("Central government employees", "केंद्र सरकार के कर्मचारी"), t(
        `One quarter of the last basic pay plus DA, for every completed half-year of qualifying service. Three months or more count as a half-year, and 33 years give the maximum of 16½ months' pay. You need five years of service. The limit has been ₹25 lakh since 1 January 2024; with DA at ${DA}% and 33 years of service it is reached at a last basic pay of about ${inr(cap)}. The rule is the same in the old pension scheme, NPS and UPS.</p><p>For a last basic pay of ${inr(pay)}:`,
        `हर पूरी छमाही की सेवा पर अंतिम बेसिक पे और DA का एक-चौथाई। तीन महीने या ज़्यादा को एक छमाही गिना जाता है, और 33 साल पर सबसे ज़्यादा यानी 16½ महीने का वेतन मिलता है। कम से कम पाँच साल की सेवा चाहिए। 1 जनवरी 2024 से सीमा ₹25 लाख है; ${DA}% DA और 33 साल की सेवा पर यह लगभग ${inr(cap)} के अंतिम बेसिक पे पर पूरी हो जाती है। पुरानी पेंशन योजना, NPS और UPS तीनों में नियम एक ही है।</p><p>${inr(pay)} के अंतिम बेसिक पे पर:`)
        + `</p>${wide([t("Service", "सेवा"), t("Months of basic + DA", "कितने महीने का बेसिक + DA"), t("Gratuity", "ग्रेच्युटी")], rows)}<p>${t("For the whole retirement calculation use the", "रिटायरमेंट का पूरा हिसाब यहाँ देखें:")} ${link(c, "pension-calculator", t("pension calculator", "पेंशन कैलकुलेटर"))}${t(".", "।")}`],
      [t("Death in service", "सेवा के दौरान मृत्यु"), t(
        "The family gets a death gratuity even after a short service: 2 months' basic pay and DA in the first year, 6 months' from one to five years, 12 from five to eleven and 20 from eleven to twenty. From twenty years on it is half a month's pay for every half-year, at most 33 months'. The ₹25 lakh limit applies here too.",
        "थोड़ी सेवा के बाद भी परिवार को मृत्यु ग्रेच्युटी मिलती है: पहले साल में 2 महीने का बेसिक पे और DA, एक से पाँच साल में 6 महीने का, पाँच से ग्यारह साल में 12 और ग्यारह से बीस साल में 20 महीने का। बीस साल या उससे ज़्यादा पर हर छमाही के लिए आधे महीने का वेतन, अधिकतम 33 महीने का। ₹25 लाख की सीमा यहाँ भी लागू है।")],
      [t("Private employees: the new labour code", "प्राइवेट कर्मचारी: नया श्रम क़ानून"), t(
        `Since 21 November 2025 the Code on Social Security, 2020 applies: wages × 15 ÷ 26 × years of service. More than six months in the last year count as a full year. Two things are new. Fixed-term employees qualify after one year instead of five. And wages must be at least half of the total pay: if your allowances are more than 50%, the excess is added to basic pay and DA.</p><p>Example: basic pay and DA of ₹40,000 out of a total of ₹1,00,000 count as ${inr(pv.wages)}, so ten years of service give ${inr(pv.sum)}. The law's limit is ₹20 lakh; an employer may pay more.`,
        `21 नवंबर 2025 से सामाजिक सुरक्षा संहिता, 2020 लागू है: वेतन × 15 ÷ 26 × सेवा के साल। आख़िरी साल में छह महीने से ज़्यादा हों तो पूरा साल गिना जाता है। दो बातें नई हैं। निश्चित अवधि (fixed-term) के कर्मचारी पाँच की जगह एक साल में हक़दार हो जाते हैं। और गिना जाने वाला वेतन कुल वेतन का कम से कम आधा होगा: भत्ते 50% से ज़्यादा हों तो बाकी हिस्सा बेसिक पे और DA में जोड़ा जाता है।</p><p>उदाहरण: कुल ₹1,00,000 में से बेसिक पे और DA ₹40,000 हो तो ${inr(pv.wages)} गिने जाएँगे, और दस साल की सेवा पर ${inr(pv.sum)} मिलेंगे। क़ानूनी सीमा ₹20 लाख है; कंपनी चाहे तो ज़्यादा दे सकती है।`)],
      [t("Income tax", "इनकम टैक्स"), t(
        "Government employees pay no tax on gratuity. For private employees it is tax-free up to the amount the law's formula gives, and up to ₹20 lakh over the whole career.",
        "सरकारी कर्मचारियों को ग्रेच्युटी पर टैक्स नहीं देना पड़ता। प्राइवेट कर्मचारियों के लिए क़ानून के फ़ॉर्मूले से निकली रकम तक, और पूरे करियर में ₹20 लाख तक, टैक्स नहीं लगता।")],
      [t("Rules", "नियम"), t(`Central government: ${out(RULES, "CCS (Pension) Rules, 2021")}, rule 45, and the pension department's order of 30 May 2024 on the ₹25 lakh limit. Private: sections 53 to 58 of the Code on Social Security, 2020, and the Social Security (Central) Rules, 2026.`,
        `केंद्र सरकार: ${out(RULES, "CCS (पेंशन) नियम, 2021")}, नियम 45, और ₹25 लाख की सीमा पर पेंशन विभाग का 30 मई 2024 का आदेश। प्राइवेट: सामाजिक सुरक्षा संहिता, 2020 की धारा 53 से 58 और सामाजिक सुरक्षा (केंद्रीय) नियम, 2026।`)],
    ],
    faq: [
      { q: t("Do NPS and UPS employees of the central government get gratuity?", "क्या केंद्र सरकार के NPS और UPS कर्मचारियों को ग्रेच्युटी मिलती है?"), a: t("Yes, retirement gratuity and death gratuity at the same rates, under the CCS (Payment of Gratuity under National Pension System) Rules, 2021.", "हाँ, रिटायरमेंट और मृत्यु ग्रेच्युटी दोनों उसी दर से मिलती हैं: CCS (राष्ट्रीय पेंशन प्रणाली के अंतर्गत उपदान का भुगतान) नियम, 2021।") },
      { q: t("How much gratuity do I get after 20 years in the central government?", "केंद्र सरकार में 20 साल की सेवा पर कितनी ग्रेच्युटी मिलती है?"), a: t("Ten times your last basic pay plus DA, up to ₹25 lakh.", "अंतिम बेसिक पे और DA का दस गुना, अधिकतम ₹25 लाख।") },
      { q: t("Is gratuity paid in a private company before five years?", "क्या प्राइवेट कंपनी में पाँच साल से पहले ग्रेच्युटी मिलती है?"), a: t("To fixed-term employees after one year, and always in case of death or disablement. Several high courts have also accepted four years plus 240 working days in the fifth year, but employers and courts differ on this.", "निश्चित अवधि के कर्मचारियों को एक साल बाद, और मृत्यु या विकलांगता में हमेशा। कई हाई कोर्ट ने चार साल और पाँचवें साल में 240 दिन काम को भी माना है, लेकिन इस पर कंपनियों और अदालतों की राय अलग-अलग है।") },
      { q: t("When must a private employer pay?", "प्राइवेट कंपनी को ग्रेच्युटी कब तक देनी होती है?"), a: t("Within 30 days of the day it becomes payable.", "देय होने के 30 दिन के अंदर।") },
    ],
  };
}

function leave(c) {
  const { t, DA, M } = c, b = 56900, e = E.nvLeave(b, DA, 300, 0), x = E.nvLeaveTax(900000, 90000, 300, 25, 400);
  const S = {
    a: t("leave encashment", "लीव एनकैशमेंट"), d: t("One day (basic pay + DA ÷ 30)", "एक दिन (बेसिक पे + DA ÷ 30)"), el: t("Earned leave counted", "गिनी गई अर्जित छुट्टी"), hp: t("Half-pay leave counted", "गिनी गई अर्ध-वेतन छुट्टी"), days: t("{x} days", "{x} दिन"),
    free: t("tax-free", "टैक्स-मुक्त"), tax: t("Taxed as salary", "वेतन की तरह टैक्स लगेगा"), least: t("The smallest of these four is tax-free:", "इन चारों में जो सबसे कम है, वह टैक्स-मुक्त है:"),
    l0: t("Amount received", "मिली हुई रकम"), l1: t("Lifetime limit", "जीवन भर की सीमा"), l2: t("Ten months' average pay", "दस महीने का औसत वेतन"), l3: t("Unused leave, at 30 days a year at most", "बची छुट्टी, साल में अधिकतम 30 दिन के हिसाब से"),
  };
  const body = box([
    pick("le-k", t("Type of job", "नौकरी का प्रकार"), [["g", t("Central government: retirement", "केंद्र सरकार: रिटायरमेंट")], ["r", t("Central government: resignation", "केंद्र सरकार: इस्तीफ़ा")], ["p", t("Private: how much is tax-free", "प्राइवेट: कितना टैक्स-मुक्त")]], "g", 1),
    field("le-b", t("Last basic pay (₹)", "अंतिम बेसिक पे (₹)"), b), field("le-da", t("DA rate (%)", "DA दर (%)"), DA), field("le-el", t("Earned leave left (days)", "बची अर्जित छुट्टी (दिन)"), 300), field("le-h", t("Half-pay leave left (days)", "बची अर्ध-वेतन छुट्टी (दिन)"), 0),
    field("le-w", t("Average basic pay + DA of the last 10 months (₹)", "पिछले 10 महीनों का औसत बेसिक पे + DA (₹)"), 90000), field("le-got", t("Leave encashment received (₹)", "मिला हुआ लीव एनकैशमेंट (₹)"), 900000), field("le-n", t("Leave days paid for", "कितने दिन की छुट्टी का पैसा मिला"), 300),
    field("le-y", t("Completed years of service", "सेवा के पूरे साल"), 25), field("le-u", t("Earned leave taken during service (days)", "सेवा के दौरान ली गई अर्जित छुट्टी (दिन)"), 400),
  ], "", t("State governments have their own limits. Leave encashed while still in service is taxed as salary.", "राज्य सरकारों की अपनी सीमाएँ हैं। नौकरी में रहते हुए लिया गया लीव एनकैशमेंट वेतन की तरह टैक्स के दायरे में आता है।"), S, `
function run(){
  var k=$("le-k").value,g=["le-b","le-da","le-el"],p=["le-w","le-got","le-n","le-y","le-u"],q,b,i,x="";show(g,k!=="p");show(["le-h"],k==="g");show(p,k==="p");
  if(k==="p"){q=nvLeaveTax(v("le-got"),v("le-w"),v("le-n"),v("le-y"),v("le-u"));for(i=0;i<4;i++)x+=r(S["l"+i],nvInr(q.limits[i]),Math.round(q.limits[i])===q.free);
    $("rt-res").innerHTML=big(nvInr(q.free),S.free)+"<p>"+S.least+"</p>"+slip(x+r(S.tax,nvInr(Math.max(0,v("le-got")-q.free))));return}
  b=v("le-b");q=k==="r"?nvLeave(b,v("le-da"),Math.min(150,Math.floor(v("le-el")/2)),0):nvLeave(b,v("le-da"),v("le-el"),v("le-h"));
  $("rt-res").innerHTML=big(nvInr(q.sum),S.a)+slip(r(S.d,nvInr((b+Math.round(b*v("le-da")/100))/30))+r(S.el,f("days",q.el))+(q.hpl?r(S.hp,f("days",q.hpl)):""));
}`);
  const rows = M.filter((l) => parseInt(l.level, 10) <= 14).map((l) => [t(`Level ${l.level}`, `लेवल ${l.level}`), ...[l.cells[0], l.cells[l.cells.length - 1]].map((p) => inr(E.nvLeave(p, DA, 300, 0).sum))]);
  return {
    slug: "leave-encashment-calculator", short: t("Leave encashment calculator", "लीव एनकैशमेंट कैलकुलेटर"),
    h1: t("Leave Encashment Calculator", "लीव एनकैशमेंट कैलकुलेटर"),
    title: t("Leave Encashment Calculator: Central Govt (300 Days) and Private", "लीव एनकैशमेंट कैलकुलेटर: केंद्र सरकार (300 दिन) और प्राइवेट"),
    desc: t(`Leave encashment of central government employees on retirement or resignation with DA at ${DA}%, and the tax-free part for private employees (₹25 lakh limit).`, `${DA}% DA के साथ केंद्रीय कर्मचारियों का रिटायरमेंट या इस्तीफ़े पर लीव एनकैशमेंट, और प्राइवेट कर्मचारियों के लिए टैक्स-मुक्त हिस्सा (सीमा ₹25 लाख)।`),
    intro: t("Central government employees are paid for up to 300 days of unused leave when they retire. Private employees can choose the third option to see how much of their leave encashment is free of tax.", "केंद्रीय कर्मचारियों को रिटायरमेंट पर 300 दिन तक की बची छुट्टी का पैसा मिलता है। प्राइवेट कर्मचारी तीसरा विकल्प चुनकर देख सकते हैं कि उनके लीव एनकैशमेंट का कितना हिस्सा टैक्स-मुक्त है।"),
    body,
    article: [
      [t("How it is worked out in the central government", "केंद्र सरकार में हिसाब कैसे होता है"), t(
        `(Basic pay + DA) ÷ 30 × days of earned leave, up to 300 days. So 300 days are worth exactly ten months' basic pay and DA: ${inr(e.sum)} for a basic pay of ${inr(b)} with DA at ${DA}%. HRA and other allowances are not counted. If you have less than 300 days of earned leave, half-pay leave can fill the gap, at half the basic pay plus DA on it.</p><p>The same holds for voluntary retirement. On resignation you get half of your earned leave, up to 150 days. Leave encashed with LTC during service, up to 60 days, does not reduce the 300 days.`,
        `(बेसिक पे + DA) ÷ 30 × अर्जित छुट्टी के दिन, अधिकतम 300 दिन। यानी 300 दिन की कीमत ठीक दस महीने के बेसिक पे और DA के बराबर है: ${DA}% DA के साथ ${inr(b)} के बेसिक पे पर ${inr(e.sum)}। HRA और बाकी भत्ते नहीं गिने जाते। अर्जित छुट्टी 300 दिन से कम हो तो बाकी दिन अर्ध-वेतन छुट्टी से पूरे किए जा सकते हैं; उनका भुगतान आधे बेसिक पे और उस पर DA से होता है।</p><p>स्वैच्छिक रिटायरमेंट पर भी यही नियम है। इस्तीफ़ा देने पर बची अर्जित छुट्टी के आधे दिनों का पैसा मिलता है, अधिकतम 150 दिन। सेवा के दौरान LTC के साथ भुनाई गई छुट्टी (60 दिन तक) इन 300 दिनों में से नहीं घटती।`)],
      [t("300 days' leave by pay level", "पे लेवल के हिसाब से 300 दिन की छुट्टी"), wide([t("Pay level", "पे लेवल"), t("First cell", "पहला सेल"), t("Last cell", "आख़िरी सेल")], rows)],
      [t("Private employees: how much is tax-free", "प्राइवेट कर्मचारी: कितना हिस्सा टैक्स-मुक्त है"), t(
        `On retirement or when leaving a job, the smallest of four amounts is free of tax: what you received, ₹25 lakh (over the whole career, all employers together), ten months' average basic pay and DA, and the value of the unused leave, counting at most 30 days for each year of service.</p><p>Example: ${inr(900000)} received for 300 days, average pay ${inr(90000)}, 25 years of service with 400 days of leave taken. 30 × 25 − 400 = 350 days, so all 300 days count and ${inr(x.free)} is tax-free.`,
        `रिटायरमेंट या नौकरी छोड़ने पर चार रकमों में से सबसे कम रकम पर टैक्स नहीं लगता: जितना मिला, ₹25 लाख (पूरे करियर में, सभी कंपनियों को मिलाकर), दस महीने का औसत बेसिक पे और DA, और बची छुट्टी की कीमत, जिसमें हर साल की सेवा पर अधिकतम 30 दिन गिने जाते हैं।</p><p>उदाहरण: 300 दिन के ${inr(900000)} मिले, औसत वेतन ${inr(90000)}, 25 साल की सेवा और 400 दिन की छुट्टी ली गई। 30 × 25 − 400 = 350 दिन, यानी पूरे 300 दिन गिने जाएँगे और ${inr(x.free)} टैक्स-मुक्त होंगे।`)],
      [t("Government employees pay no tax on it", "सरकारी कर्मचारियों पर टैक्स नहीं"), t(
        `Leave encashment on retirement is fully exempt for central and state government employees, whatever the amount (section 19, Income-tax Act 2025). For the whole retirement calculation use the ${link(c, "pension-calculator", "pension calculator")}.`,
        `केंद्र और राज्य सरकार के कर्मचारियों के लिए रिटायरमेंट पर मिला लीव एनकैशमेंट पूरी तरह टैक्स-मुक्त है, रकम चाहे जितनी हो (इनकम टैक्स एक्ट 2025, धारा 19)। रिटायरमेंट का पूरा हिसाब ${link(c, "pension-calculator", "पेंशन कैलकुलेटर")} में देखें।`)],
    ],
    faq: [
      { q: t("How many days of leave can a central government employee encash on retirement?", "केंद्रीय कर्मचारी रिटायरमेंट पर कितने दिन की छुट्टी भुना सकता है?"), a: t("Up to 300 days, earned leave first and then half-pay leave.", "अधिकतम 300 दिन: पहले अर्जित छुट्टी, फिर अर्ध-वेतन छुट्टी।") },
      { q: t("Is HRA included in leave encashment?", "क्या लीव एनकैशमेंट में HRA जुड़ता है?"), a: t("No. Only basic pay (with NPA for doctors) and DA on the day of retirement count.", "नहीं। सिर्फ़ रिटायरमेंट के दिन का बेसिक पे (डॉक्टरों के लिए NPA भी) और DA गिना जाता है।") },
      { q: t("Do NPS and UPS employees get it too?", "क्या NPS और UPS वाले कर्मचारियों को भी मिलता है?"), a: t("Yes. Leave encashment comes from the leave rules, not from the pension scheme, so it is the same for all.", "हाँ। लीव एनकैशमेंट छुट्टी के नियमों से मिलता है, पेंशन योजना से नहीं, इसलिए सबके लिए एक जैसा है।") },
      { q: t("Can I encash leave while in service?", "क्या नौकरी में रहते हुए छुट्टी भुना सकते हैं?"), a: t("Central government employees can encash 10 days of earned leave each time they take LTC, up to 60 days in the whole career.", "केंद्रीय कर्मचारी हर बार LTC लेने पर 10 दिन की अर्जित छुट्टी भुना सकते हैं, पूरी नौकरी में अधिकतम 60 दिन।") },
    ],
  };
}

function ups(c) {
  const { t, DA } = c;
  const S = {
    p: t("Pension a month at retirement", "रिटायरमेंट पर मासिक पेंशन"), p10: t("Ten years later", "दस साल बाद"), p20: t("Twenty years later", "बीस साल बाद"), once: t("Paid once at retirement", "रिटायरमेंट पर एक बार"), fam: t("Husband or wife later gets", "बाद में पति या पत्नी को"),
    any: t("depends on the annuity", "एन्युइटी पर निर्भर"), a: t("UPS", "UPS"), b: t("UPS, 60% withdrawn", "UPS, 60% निकाला"), n: t("NPS, 60% withdrawn", "NPS, 60% निकाला"), cr: t("crore", "करोड़"), lk: t("lakh", "लाख"),
    now: t("All amounts in today's money.", "सभी रकमें आज के रुपये में।"), then: t("Amounts in the money of that time. Prices will be {x} times as high by then.", "रकमें उस समय के रुपये में। तब तक चीज़ों के दाम {x} गुना हो चुके होंगे।"),
    less: t("Less than ten years of service: UPS pays no monthly pension.", "दस साल से कम सेवा: UPS में मासिक पेंशन नहीं मिलती।"), fund: t("Fund at retirement: NPS {x}", "रिटायरमेंट पर जमा रकम: NPS {x}"), fund2: t(", UPS {x}", ", UPS {x}"),
  };
  const body = box([
    field("up-b", t("Basic pay now (₹)", "अभी बेसिक पे (₹)"), 35400), field("up-da", t("DA rate (%)", "DA दर (%)"), DA), field("up-done", t("Years of service so far", "अब तक सेवा के साल"), 0, 'max="45"'), field("up-left", t("Years left until retirement", "रिटायरमेंट में बचे साल"), 33, 'max="45"'),
    field("up-fund", t("NPS or UPS fund so far (₹)", "NPS या UPS में अब तक जमा (₹)"), 0), check("up-now", t("Show amounts in today's money", "रकमें आज के रुपये में दिखाएँ")).replace('type="checkbox"', 'type="checkbox" checked'),
  ], more(t("Change the assumptions", "अनुमान बदलें"),
    field("up-g", t("Pay growth with DA (% a year)", "DA सहित वेतन बढ़ोतरी (% सालाना)"), 8, 'step="0.5"') + field("up-r", t("Return on the fund (% a year)", "जमा रकम पर रिटर्न (% सालाना)"), 9, 'step="0.5"') + field("up-a", t("Annuity rate (% a year)", "एन्युइटी दर (% सालाना)"), 6, 'step="0.25"') + field("up-p", t("Price rise (% a year)", "महंगाई (% सालाना)"), 5, 'step="0.5"')),
  t("An estimate: nobody knows future pay, returns or annuity rates. Gratuity and leave encashment are the same in both schemes and are not included.", "यह अनुमान है: भविष्य का वेतन, रिटर्न और एन्युइटी दर कोई नहीं जानता। ग्रेच्युटी और लीव एनकैशमेंट दोनों योजनाओं में एक जैसे हैं और यहाँ नहीं जोड़े गए हैं।"), S, `
function money(n){return n>=1e7?"₹"+(n/1e7).toFixed(2)+" "+S.cr:n>=1e5?"₹"+(n/1e5).toFixed(1)+" "+S.lk:nvInr(n)}
function run(){
  var o={pay:v("up-b"),da:v("up-da"),done:v("up-done"),left:Math.min(45,v("up-left")),fund:v("up-fund"),grow:Math.min(20,v("up-g")),ret:Math.min(20,v("up-r")),ann:Math.min(20,v("up-a")),price:Math.min(20,v("up-p"))},q=nvPlan(o),real=$("up-now").checked,d=real?q.prices:1,
    g=Math.pow(1+o.price/100,10),up=real?1:g,flat=real?1/g:1,row=function(a,x){return '<tr><th colspan="3">'+a+"</th></tr><tr>"+x.map(function(y){return "<td>"+(typeof y==="number"?money(y/d):y)+"</td>"}).join("")+"</tr>"};
  $("rt-res").innerHTML=(q.ups?"":'<p class="no">'+S.less+"</p>")+'<table class="slip three"><tr class="tot"><td><b>'+S.a+"</b></td><td><b>"+S.b+"</b></td><td><b>"+S.n+"</b></td></tr>"+
    row(S.p,[q.ups,q.ups*0.4,q.nps])+row(S.p10,[q.ups*up,q.ups*0.4*up,q.nps*flat])+row(S.p20,[q.ups*up*up,q.ups*0.4*up*up,q.nps*flat*flat])+
    row(S.once,[q.lump,q.lump+q.upsFund*0.6,q.npsOnce])+row(S.fam,["60%","60%",S.any])+"</table><p>"+(real?S.now:f("then",q.prices.toFixed(1)))+" "+f("fund",money(q.npsFund/d))+f("fund2",money(q.upsFund/d))+".</p>";
}`);
  return {
    slug: "ups-vs-nps-calculator", short: t("UPS vs NPS calculator", "UPS और NPS कैलकुलेटर"),
    h1: t("UPS vs NPS Calculator for Central Government Employees", "UPS और NPS कैलकुलेटर: केंद्रीय कर्मचारियों के लिए तुलना"),
    title: t("UPS vs NPS Calculator: Pension and Lump Sum Compared", "UPS या NPS: पेंशन और एकमुश्त रकम की तुलना का कैलकुलेटर"),
    desc: t("Compare the Unified Pension Scheme with NPS for your basic pay and years of service: monthly pension at retirement and 10 and 20 years later, lump sum and family payout.", "अपने बेसिक पे और सेवा के साल पर यूनिफाइड पेंशन स्कीम (UPS) और NPS की तुलना करें: रिटायरमेंट पर, 10 और 20 साल बाद की पेंशन, एकमुश्त रकम और परिवार की पेंशन।"),
    intro: t("New central government employees have 30 days from joining to choose UPS; whoever does not choose stays in NPS. This calculator puts both side by side for your pay and years of service.", "केंद्र सरकार में नए कर्मचारियों को जॉइनिंग से 30 दिन के अंदर UPS चुनना होता है; जो नहीं चुनता वह NPS में रहता है। यह कैलकुलेटर आपके वेतन और सेवा के साल पर दोनों को आमने-सामने रखता है।"),
    body,
    article: [
      [t("What UPS promises", "UPS में क्या तय है"), t(
        "A monthly pension of half your average basic pay over the last 12 months, if you complete 25 years of service. Between 10 and 25 years it is proportionately less, but at least ₹10,000 a month. Dearness relief is added and rises twice a year. After your death your husband or wife gets 60% of the pension. On retirement you also get a tenth of your basic pay and DA for every completed half-year of service. You pay in 10% of basic pay and DA.",
        "25 साल की सेवा पूरी करने पर पिछले 12 महीनों के औसत बेसिक पे की आधी मासिक पेंशन। 10 से 25 साल के बीच उसी अनुपात में कम, लेकिन कम से कम ₹10,000 महीना। इस पर महंगाई राहत जुड़ती है, जो साल में दो बार बढ़ती है। आपकी मृत्यु के बाद पति या पत्नी को पेंशन का 60% मिलता है। रिटायरमेंट पर हर पूरी छमाही की सेवा के लिए बेसिक पे और DA का दसवां हिस्सा भी एक साथ मिलता है। आपकी ओर से बेसिक पे और DA का 10% जमा होता है।")],
      [t("What NPS gives", "NPS में क्या मिलता है"), t(
        "You pay in 10% of basic pay and DA and the government 14%. At retirement you can take out up to 60% of the fund; at least 40% buys an annuity, a monthly pension from an insurance company. How much that is depends on the returns and on annuity rates, and it normally stays the same for life while prices rise. A fund of up to ₹8 lakh can be taken out in full.",
        "आप बेसिक पे और DA का 10% जमा करते हैं और सरकार 14%। रिटायरमेंट पर जमा रकम का 60% तक निकाल सकते हैं; कम से कम 40% से एन्युइटी ख़रीदनी होती है, यानी बीमा कंपनी से मिलने वाली मासिक पेंशन। वह कितनी होगी, यह रिटर्न और एन्युइटी दर पर निर्भर है, और आम तौर पर वह जीवन भर उतनी ही रहती है जबकि दाम बढ़ते रहते हैं। ₹8 लाख तक की जमा रकम पूरी निकाली जा सकती है।")],
      [t("How to read the table", "टेबल कैसे पढ़ें"), t(
        "The second and third columns are the fairest comparison: 60% of the fund taken out in both schemes. In UPS that cuts the pension by 60% as well, for life, so the first column is for those who want the full pension. Then look at the lines for ten and twenty years later: the UPS pension keeps its value because dearness relief follows prices, the annuity does not. NPS comes out ahead when returns are high, when pay grows slowly, or when you serve much longer than 25 years, because the UPS pension stops growing with service at 25 years.",
        "दूसरा और तीसरा कॉलम सबसे सही तुलना है: दोनों योजनाओं में 60% रकम निकाली गई। UPS में ऐसा करने पर पेंशन भी जीवन भर के लिए 60% घट जाती है, इसलिए पहला कॉलम उनके लिए है जो पूरी पेंशन चाहते हैं। फिर दस और बीस साल बाद वाली लाइनें देखें: UPS की पेंशन की कीमत बनी रहती है क्योंकि महंगाई राहत दामों के साथ चलती है, एन्युइटी की नहीं। NPS तब आगे निकलता है जब रिटर्न ऊँचा हो, वेतन धीरे बढ़े या आपकी सेवा 25 साल से काफ़ी लंबी हो, क्योंकि UPS की पेंशन 25 साल की सेवा के बाद और नहीं बढ़ती।")],
      [t("Deadlines", "समय-सीमा"), t(
        "<b>New employees</b> (joined on or after 1 April 2025): 30 days from joining, with Form A1. Without a choice you are in NPS. <b>Employees already in service</b> had until 30 November 2025. <b>From UPS back to NPS</b> you can switch once: up to 12 months before the retirement date, or three months before voluntary retirement.",
        "<b>नए कर्मचारी</b> (1 अप्रैल 2025 या उसके बाद जॉइन): जॉइनिंग से 30 दिन, फॉर्म A1 से। कुछ न चुनने पर आप NPS में रहते हैं। <b>पहले से नौकरी में लगे कर्मचारियों</b> के लिए आख़िरी तारीख 30 नवंबर 2025 थी। <b>UPS से वापस NPS</b> में एक बार जा सकते हैं: रिटायरमेंट से 12 महीने पहले तक, या स्वैच्छिक रिटायरमेंट से तीन महीने पहले तक।")],
      [t("What to watch out for in UPS", "UPS में किन बातों का ध्यान रखें"), t(
        `With less than ten years of service there is no assured pension. After voluntary retirement, possible from 20 years of service, the pension starts only on the date you would have retired normally. And if your fund is smaller than the benchmark fund, for example after partial withdrawals, the pension is cut in the same proportion. The rules are explained in the ${out(UPS_FAQ, "pension regulator's UPS questions and answers")}.`,
        `दस साल से कम सेवा पर तय पेंशन नहीं मिलती। स्वैच्छिक रिटायरमेंट (20 साल की सेवा से संभव) लेने पर पेंशन उसी तारीख से शुरू होती है जब आप सामान्य रूप से रिटायर होते। और अगर आपकी जमा रकम तय मानक (बेंचमार्क) से कम हो, जैसे बीच में पैसा निकालने पर, तो पेंशन उसी अनुपात में घटती है। नियम ${out(UPS_FAQ, "पेंशन नियामक PFRDA के सवाल-जवाब")} में समझाए गए हैं।`)],
      [t("The assumptions", "अनुमान"), t(
        `Pay with DA grows 8% a year, the fund earns 9%, prices rise 5% and an annuity pays 6% a year. The three funds that manage government employees' NPS money earned 9.3% to 9.5% a year from April 2008 to September 2025 (${out(NPS_RETURNS, "NPS Trust")}). You can change all four under "Change the assumptions".`,
        `DA सहित वेतन 8% सालाना बढ़ता है, जमा रकम पर 9% रिटर्न मिलता है, दाम 5% बढ़ते हैं और एन्युइटी 6% देती है। सरकारी कर्मचारियों का NPS पैसा संभालने वाले तीनों फंड ने अप्रैल 2008 से सितंबर 2025 तक 9.3% से 9.5% सालाना कमाया (${out(NPS_RETURNS, "NPS ट्रस्ट")})। चारों अनुमान "अनुमान बदलें" में बदले जा सकते हैं।`)],
    ],
    faq: [
      { q: t("I have just joined a central government job. What happens if I choose nothing?", "मैंने अभी केंद्र सरकार की नौकरी जॉइन की है। कुछ न चुनूँ तो क्या होगा?"), a: t("You stay in NPS. To get UPS, submit Form A1 to your office within 30 days of joining.", "आप NPS में रहेंगे। UPS के लिए जॉइनिंग से 30 दिन के अंदर फॉर्म A1 अपने कार्यालय में जमा करें।") },
      { q: t("Can I change from UPS to NPS later?", "क्या बाद में UPS से NPS में जा सकते हैं?"), a: t("Yes, once, up to 12 months before your retirement date (three months before a voluntary retirement). You cannot go back to UPS after that.", "हाँ, एक बार, रिटायरमेंट से 12 महीने पहले तक (स्वैच्छिक रिटायरमेंट से तीन महीने पहले तक)। उसके बाद UPS में वापसी नहीं होती।") },
      { q: t("Can existing employees still opt for UPS?", "क्या पुराने कर्मचारी अब भी UPS चुन सकते हैं?"), a: t("The last date for employees already in service was 30 November 2025. We found no order reopening it (checked on 25 December 2026).", "पहले से नौकरी में लगे कर्मचारियों के लिए आख़िरी तारीख 30 नवंबर 2025 थी। इसे दोबारा खोलने का कोई आदेश हमें नहीं मिला (25 दिसंबर 2026 को जाँचा गया)।") },
      { q: t("Do UPS and NPS employees get gratuity?", "क्या UPS और NPS वालों को ग्रेच्युटी मिलती है?"), a: t("Yes, central government employees in both schemes get retirement and death gratuity of up to ₹25 lakh.", "हाँ, दोनों योजनाओं में केंद्रीय कर्मचारियों को ₹25 लाख तक की रिटायरमेंट और मृत्यु ग्रेच्युटी मिलती है।") },
      { q: t("How much is the UPS pension after 25 years?", "25 साल की सेवा पर UPS पेंशन कितनी होगी?"), a: t("Half of the average basic pay of your last 12 months, plus dearness relief. Service beyond 25 years does not raise it further.", "पिछले 12 महीनों के औसत बेसिक पे की आधी, और उस पर महंगाई राहत। 25 साल से ज़्यादा सेवा से यह और नहीं बढ़ती।") },
    ],
  };
}

function cpcPension(c) {
  const { t, DA } = c, even = 1 + DA / 100, F = [1.83, 1.92, 2.28, 2.57, 2.86, 3.833];
  const S = {
    now: t("Today", "आज"), then: t("8th CPC at {x}", "8वां वेतन आयोग, {x} पर"), bp: t("Basic pension", "बेसिक पेंशन"), dr: t("DR", "DR"), cut: t("Commuted part", "कम्यूटेड हिस्सा"), mon: t("a month", "महीना"), ch: t("Change: <b>{x}</b> a month", "बदलाव: <b>{x}</b> महीना"),
    even: t("With DR at {x}% today, a factor of {y} would leave your pension where it is.", "आज DR {x}% है, इसलिए {y} के फैक्टर पर पेंशन जितनी है उतनी ही रहेगी।"),
  };
  const body = box([
    field("cp-p", t("Basic pension now, before commutation (₹)", "अभी की बेसिक पेंशन, कम्यूटेशन से पहले (₹)"), 25000), pick("cp-f", t("Fitment factor", "फिटमेंट फैक्टर"), F.map((x) => [x, x]), 1.92), field("cp-c", t("or your own factor", "या अपना फैक्टर"), "", 'step="0.01" placeholder="2.10"'),
    field("cp-cut", t("Commuted part still being cut (₹)", "अभी कट रहा कम्यूटेड हिस्सा (₹)"), 0), field("cp-da", t("DR now (%)", "अभी DR (%)"), DA),
  ], "", t("A calculation with factors that are only being discussed. None of them is official.", "यह हिसाब उन फैक्टरों पर है जिनकी सिर्फ़ चर्चा है। इनमें से कोई आधिकारिक नहीं है।"), S, `
function run(){
  var p=v("cp-p"),k=v("cp-c")||v("cp-f"),d=v("cp-da"),cut=v("cp-cut"),dr=nvUp(p*d/100),n=nvUp(p*k),a=p+dr-cut,b=n-cut,line=function(x,y){return "<p>"+x+" <b>"+y+"</b></p>"};
  $("rt-res").innerHTML='<div class="cmp"><div><h3>'+S.now+"</h3>"+line(S.bp,nvInr(p))+line(S.dr,nvInr(dr))+(cut?line(S.cut,"− "+nvInr(cut)):"")+big(nvInr(a),S.mon)+'</div><div class="win"><h3>'+f("then",k)+"</h3>"+line(S.bp,nvInr(n))+line(S.dr,nvInr(0))+(cut?line(S.cut,"− "+nvInr(cut)):"")+big(nvInr(b),S.mon)+"</div></div>"+
    "<p>"+f("ch",(b>=a?"+":"−")+nvInr(Math.abs(b-a)))+(a>0?" ("+(b>=a?"+":"−")+Math.abs((b/a-1)*100).toFixed(1)+"%)":"")+"</p><p>"+f("even",d).replace("{y}",(1+d/100).toFixed(2))+"</p>";
}`);
  const rows = F.map((x) => [String(x), inr(E.nvUp(9000 * x)), inr(E.nvUp(25000 * x)), `${x >= even ? "+" : "−"}${Math.abs((x / even - 1) * 100).toFixed(1)}%`]);
  return {
    slug: "8th-pay-commission-pension-calculator", short: t("8th Pay Commission pension", "8वां वेतन आयोग: पेंशन"),
    h1: t("8th Pay Commission Pension Calculator (Estimate)", "8वां वेतन आयोग पेंशन कैलकुलेटर (अनुमान)"),
    title: t("8th Pay Commission Pension Calculator by Fitment Factor", "8वां वेतन आयोग पेंशन कैलकुलेटर: फिटमेंट फैक्टर से"),
    desc: t(`What each fitment factor would mean for your pension, with today's DR of ${DA}% taken into account: new basic pension, real increase and new minimum pension. No factor is official yet.`, `हर फिटमेंट फैक्टर पर आपकी पेंशन कितनी बनेगी, आज के ${DA}% DR को ध्यान में रखकर: नई बेसिक पेंशन, असली बढ़ोतरी और नई न्यूनतम पेंशन। अभी कोई फैक्टर आधिकारिक नहीं है।`),
    intro: t("The 8th Pay Commission has not given its report, so there is no official fitment factor for pensions. Enter your present basic pension to see what the figures being discussed would mean for you.", "8वें वेतन आयोग ने अभी रिपोर्ट नहीं दी है, इसलिए पेंशन के लिए कोई आधिकारिक फिटमेंट फैक्टर नहीं है। अपनी मौजूदा बेसिक पेंशन डालें और देखें कि जिन फैक्टरों की चर्चा है उनका आपके लिए क्या मतलब होगा।"),
    body,
    article: [
      [t("Where the commission stands", "आयोग का काम कहाँ तक पहुँचा है"), t(`${CPC8.en} After the report the Cabinet decides on the factor and on the date from which it applies.`, `${CPC8.hi} रिपोर्ट के बाद कैबिनेट तय करेगी कि कौन सा फैक्टर लगेगा और किस तारीख से।`)],
      [t("The real increase is smaller than the factor", "असली बढ़ोतरी फैक्टर जितनी बड़ी नहीं होती"), `<p>${t(
        `The factor multiplies the basic pension, and dearness relief starts again from zero. You already get DR of ${DA}% today, so a factor of ${even.toFixed(2)} would change nothing. Only what lies above that is an increase${c.next > DA ? `; if DR goes up to ${c.next}% in January 2027, as the price index suggests, the line moves to ${(1 + c.next / 100).toFixed(2)}` : ""}.`,
        `फैक्टर बेसिक पेंशन को गुणा करता है और महंगाई राहत फिर शून्य से शुरू होती है। आज आपको ${DA}% DR मिल ही रही है, इसलिए ${even.toFixed(2)} के फैक्टर से कुछ नहीं बदलेगा। असली बढ़ोतरी उसके ऊपर का हिस्सा है${c.next > DA ? `; अगर जनवरी 2027 में DR बढ़कर ${c.next}% होती है, जैसा मूल्य सूचकांक बताता है, तो यह सीमा ${(1 + c.next / 100).toFixed(2)} हो जाएगी` : ""}।`)}</p>${wide([t("Factor", "फैक्टर"), t("Minimum pension", "न्यूनतम पेंशन"), t("₹25,000 becomes", "₹25,000 बनेगी"), t("Real increase", "असली बढ़ोतरी")], rows)}<p>${t("Brokerages have named 1.83 and similar figures, 2.57 was the factor of the 7th Pay Commission, and staff bodies are asking for 3.833.", "ब्रोकरेज फ़र्मों ने 1.83 जैसे आँकड़े बताए हैं, 2.57 सातवें वेतन आयोग का फैक्टर था और कर्मचारी संगठन 3.833 की माँग कर रहे हैं।")}</p>`],
      [t("How pensions were revised last time", "पिछली बार पेंशन कैसे बढ़ी थी"), t(
        "Under the 7th Pay Commission every basic pension was first multiplied by 2.57 from 1 January 2016. From May 2017 pensioners could also have it worked out from the pay their old post would have in the new pay matrix, and the higher of the two was paid. A commuted part went on being cut at the old amount in rupees; the calculator does the same.",
        "7वें वेतन आयोग में 1 जनवरी 2016 से पहले हर बेसिक पेंशन को 2.57 से गुणा किया गया। मई 2017 से यह विकल्प भी मिला कि पेंशन उस वेतन से निकाली जाए जो पुराने पद का नई पे मैट्रिक्स में बनता है, और दोनों में जो ज़्यादा हो वह मिले। कम्यूटेड हिस्सा रुपयों में पहले जितना ही कटता रहा; कैलकुलेटर भी यही करता है।")],
      [t("Related", "यह भी देखें"), `<a href="${c.hi ? "/hi" : ""}/da/">${t("Expected DA and DR from January 2027", "जनवरी 2027 से DA और DR कितना होगा")}</a> · ${link(c, "pension-calculator", t("Pension calculator (7th Pay Commission)", "पेंशन कैलकुलेटर (7वां वेतन आयोग)"))} · <a href="/tools/8th-pay-commission-salary-calculator/">${t("8th Pay Commission salary calculator", "8वां वेतन आयोग सैलरी कैलकुलेटर")}</a>`],
    ],
    faq: [
      { q: t("What is the fitment factor for pensioners in the 8th Pay Commission?", "8वें वेतन आयोग में पेंशनरों के लिए फिटमेंट फैक्टर कितना है?"), a: t("None has been recommended or approved. Every figure you read is an estimate or a demand.", "अभी कोई फैक्टर न सुझाया गया है, न मंज़ूर हुआ है। जो भी आँकड़ा आप पढ़ते हैं वह अनुमान या माँग है।") },
      { q: t("What will the minimum pension be?", "न्यूनतम पेंशन कितनी होगी?"), a: t(`It is ₹9,000 now. At a factor of 1.92 it would be ${inr(E.nvUp(9000 * 1.92))}, at 2.57 ${inr(E.nvUp(9000 * 2.57))}. The commission can also set a different minimum.`, `अभी ₹9,000 है। 1.92 के फैक्टर पर यह ${inr(E.nvUp(9000 * 1.92))} और 2.57 पर ${inr(E.nvUp(9000 * 2.57))} होगी। आयोग अलग न्यूनतम भी तय कर सकता है।`) },
      { q: t("Will DR become zero?", "क्या DR शून्य हो जाएगी?"), a: t("At earlier pay revisions DR was merged into the new basic pension and started again from zero.", "पहले के वेतन संशोधनों में DR नई बेसिक पेंशन में मिला दी गई और फिर शून्य से शुरू हुई।") },
      { q: t("When will pensioners get the new pension?", "नई पेंशन कब मिलेगी?"), a: t("After the report, due around May 2027, and the Cabinet's decision. No date has been fixed.", "रिपोर्ट (मई 2027 के आसपास) और कैबिनेट के फ़ैसले के बाद। कोई तारीख तय नहीं है।") },
    ],
  };
}

const ALL = [pension, commutation, gratuity, leave, ups, cpcPension];
/** The calculators in one language, as tools.js wants them. rates = SITE.payRates, matrix = MATRIX of tools.js, next = rate expected next. */
function tools(lang, rates, matrix) {
  const hi = lang === "hi", D = require("./da.js"), data = D.load(), DA = Number(rates.daPercent || 60);
  let next = 0; try { next = D.work(data, "central", D.next(data, "central")).da; } catch { /* the page then says nothing about the next rate */ }
  const c = { hi, t: (a, b) => (hi ? b : a), DA, M: matrix, next };
  return ALL.map((f) => ({ cat: "Pension & retirement", date: "2026-12-25", ...f(c) }));
}
module.exports = { tools, E, CPC8, SLUGS: ["pension-calculator", "commutation-of-pension-calculator", "gratuity-calculator", "leave-encashment-calculator", "ups-vs-nps-calculator", "8th-pay-commission-pension-calculator"] };
