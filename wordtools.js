"use strict";
/* Numbers in words, for cheques, forms and certificates (/tools/<slug>/ and /hi/tools/<slug>/; tools.js adds the pages):
     amount-in-words           rupees and paise in English and Hindi, as written on a cheque
     date-of-birth-in-words    a date in English and Hindi, as schools and affidavits write it
     hindi-numbers-1-to-100    Hindi counting with a sheet to print, sound and practice
   ENGINE runs in the visitor's browser and here (tables, examples); test/wordtools.test.js checks it.
   Hindi spelling: Central Hindi Directorate, "देवनागरी लिपि एवं हिंदी वर्तनी का मानकीकरण" (2024), chapter 4, one to a hundred,
   हजार, लाख, करोड़, अरब, खरब, ordinals and fractions; read on 26 Dec 2026. Do not "correct" these to other spellings. */

const DATE = "2026-12-26", CAT = "Numbers in words";
const CHD = "https://chd.education.gov.in/sites/default/files/devanagarilipiandhindivartanikamankikaran.pdf";
const RBI = "https://www.rbi.org.in/commonman/Upload/English/FAQs/PDFs/CHEQUE07012026.pdf";
const PDF = "hindi-counting-1-to-100.pdf";                                       // made once by tools-dev/ginti-pdf.js, kept in src/

const ENGINE = `
var NW_HI="शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सतासी अठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे".split(" ");
var NW_EN="Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen".split(" "),NW_TEN="0 0 Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety".split(" ");
var NW_ORD="Zeroth First Second Third Fourth Fifth Sixth Seventh Eighth Ninth Tenth Eleventh Twelfth Thirteenth Fourteenth Fifteenth Sixteenth Seventeenth Eighteenth Nineteenth Twentieth".split(" ");
var NW_MEN="January February March April May June July August September October November December".split(" "),NW_MHI="जनवरी फरवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर".split(" ");
var NW_DEN="Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" "),NW_DHI="रविवार सोमवार मंगलवार बुधवार गुरुवार शुक्रवार शनिवार".split(" ");
function nw2(n){return n<20?NW_EN[n]:NW_TEN[Math.floor(n/10)]+(n%10?"-"+NW_EN[n%10]:"")}
function nw3(n){var h=Math.floor(n/100),r=n%100;return (h?NW_EN[h]+" Hundred"+(r?" ":""):"")+(r?nw2(r):"")}
/* Indian system: crore, lakh, thousand */
function nwIn(n){if(!n)return NW_EN[0];var c=Math.floor(n/1e7),l=Math.floor(n%1e7/1e5),t=Math.floor(n%1e5/1e3),h=n%1e3,o=[];if(c)o.push(nwIn(c)+" Crore");if(l)o.push(nw2(l)+" Lakh");if(t)o.push(nw2(t)+" Thousand");if(h)o.push(nw3(h));return o.join(" ")}
/* international system: thousand, million, billion, trillion */
function nwInt(n){if(!n)return NW_EN[0];var U=["","Thousand","Million","Billion","Trillion"],o=[],i=0,g;while(n){g=n%1000;if(g)o.unshift(nw3(g)+(U[i]?" "+U[i]:""));n=Math.floor(n/1000);i++}return o.join(" ")}
function nwHi(n){if(!n)return NW_HI[0];var U=[[1e11,"खरब"],[1e9,"अरब"],[1e7,"करोड़"],[1e5,"लाख"],[1e3,"हजार"],[100,"सौ"]],o=[],i,q;for(i=0;i<U.length;i++){q=Math.floor(n/U[i][0]);if(q){o.push((i?NW_HI[q]:nwHi(q))+" "+U[i][1]);n%=U[i][0]}}if(n)o.push(NW_HI[n]);return o.join(" ")}
/* "₹ 1,25,000.50" -> {r:125000,p:50}; null when it is no amount this tool can write */
function nwRead(s){s=String(s).replace(/[₹,\\s]/g,"").replace(/^(rs\\.?|inr)/i,"").replace(/\\/-?$/,"").replace(/[०-९]/g,function(d){return "०१२३४५६७८९".indexOf(d)});var m=/^(\\d{0,15})(?:\\.(\\d*))?$/.exec(s);if(!m||!(m[1]||m[2]))return null;var p=Math.round(+("0."+(m[2]||0))*100),r=+(m[1]||0);if(p===100){p=0;r++}return {r:r,p:p}}
function nwAmount(a,words,intl){var w=(intl?nwInt:nwIn);if(words==="hi")return (a.r||!a.p?nwHi(a.r)+(a.r===1?" रुपया":" रुपये"):"")+(a.p?(a.r?" ":"")+nwHi(a.p)+(a.p===1?" पैसा":" पैसे"):"")+" मात्र";
  return (a.r||!a.p?(words==="cheque"?"":a.r===1?"Rupee ":"Rupees ")+w(a.r):"")+(a.p?(a.r?" and ":"")+nw2(a.p)+(a.p===1?" Paisa":" Paise"):"")+" Only"}
function nwComma(n){var s=String(n),t=s.slice(-3),r=s.slice(0,-3);return (r?r.replace(/\\B(?=(\\d\\d)+$)/g,",")+",":"")+t}
function nwOrd(n){return n<=20?NW_ORD[n]:n%10?NW_TEN[Math.floor(n/10)]+"-"+NW_ORD[n%10]:NW_TEN[Math.floor(n/10)].replace(/y$/,"ieth")}
/* a year: "hundred" style (Nineteen Hundred Ninety-Nine) or in full (One Thousand Nine Hundred Ninety-Nine) */
function nwYear(y,full,hi){var h=Math.floor(y/100),r=y%100,by=!full&&h%10&&h>10;if(hi)return by?NW_HI[h]+" सौ"+(r?" "+NW_HI[r]:""):nwHi(y);return by?nw2(h)+" Hundred"+(r?" "+nw2(r):""):nwIn(y)}
function nwDate(d,m,y,full,hi){return hi?(d===1?"एक":NW_HI[d])+" "+NW_MHI[m-1]+" "+nwYear(y,full,true):nwOrd(d)+" "+NW_MEN[m-1]+" "+nwYear(y,full)}
function nwDays(m,y){return new Date(Date.UTC(2000+y%400,m,0)).getUTCDate()}
function nwDow(d,m,y){return new Date(Date.UTC(2000+y%400,m-1,d)).getUTCDay()}
`;
const E = new Function(ENGINE + "return {NW_HI,NW_EN,NW_MEN,NW_MHI,NW_DEN,NW_DHI,nw2,nw3,nwIn,nwInt,nwHi,nwRead,nwAmount,nwComma,nwOrd,nwYear,nwDate,nwDays,nwDow};")();
/** Reading help in Roman letters, 1 to 100. */
const ROMAN = ("ek do teen chaar paanch chhah saat aath nau das gyaarah baarah terah chaudah pandrah solah satrah athaarah unnees bees ikkees baaees teiees chaubees pachchees chhabbees sattaaees atthaaees untees tees " +
  "iktees battees taintees chauntees paintees chhattees saintees adtees untaalees chaalees iktaalees bayaalees taintaalees chauvaalees paintaalees chhiyaalees saintaalees adtaalees unchaas pachaas ikyaavan baavan tirpan chauvan pachpan chhappan sattaavan atthaavan unsath saath " +
  "iksath baasath tirsath chaunsath painsath chhiyaasath sadsath adsath unhattar sattar ikhattar bahattar tihattar chauhattar pachhattar chhihattar sathattar athhattar unaasee assee ikyaasee bayaasee tiraasee chauraasee pachaasee chhiyaasee sataasee athaasee navaasee nabbe " +
  "ikyaanve baanve tiraanve chauraanve pachaanve chhiyaanve sattaanve atthaanve ninyaanve sau").split(" ");
const deva = (n) => String(n).replace(/\d/g, (d) => "०१२३४५६७८९"[d]);
const hiWord = (n) => (n === 100 ? "सौ" : E.nwHi(n));

/* ---- shared page pieces ---- */
const table = (head, rows, cls = "") => `<div class="table-wrap"><table class="slip kit-table ${cls}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const out = (id, label, lang) => `<div class="say"><span>${label}</span><b id="${id}"${lang ? ` lang="${lang}"` : ""} aria-live="polite"></b><button type="button" class="btn btn-ghost" data-copy="${id}"></button></div>`;
const COPY = (t) => `Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"),function(b){b.textContent=${JSON.stringify(t("Copy", "कॉपी करें"))};b.onclick=function(){var s=document.getElementById(b.getAttribute("data-copy")).textContent,ok=function(){b.textContent=${JSON.stringify(t("Copied", "कॉपी हो गया"))};setTimeout(function(){b.textContent=${JSON.stringify(t("Copy", "कॉपी करें"))}},1500)};if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(s).then(ok,function(){});else{var a=document.createElement("textarea");a.value=s;document.body.appendChild(a);a.select();try{document.execCommand("copy");ok()}catch(e){}a.remove()}}});`;
const ext = (u, s) => `<a href="${u}" rel="noopener" target="_blank">${s}</a>`;

function amount(t, lang) {
  const list = [100, 500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 12000, 15000, 20000, 25000, 30000, 35000, 40000, 50000, 60000, 75000, 100000, 125000, 150000, 200000, 250000, 300000, 500000, 750000, 1000000, 1500000, 2000000, 2500000, 5000000, 10000000, 100000000, 1000000000];
  return { slug: "amount-in-words", short: t("Amount in words", "राशि शब्दों में"), cat: CAT, date: DATE,
    h1: t("Amount in Words for Cheques: Rupees in English and Hindi", "राशि शब्दों में: चेक और फॉर्म के लिए रुपये"),
    title: t("Amount in Words: Rupees in English and Hindi for Cheques", "राशि शब्दों में लिखें: रुपये हिंदी और अंग्रेज़ी में"),
    desc: t("Type an amount and copy it in words: rupees and paise in English and Hindi, lakh and crore, ready for a cheque, receipt or form. With a table of common amounts.", "राशि लिखें और उसे शब्दों में कॉपी करें: रुपये और पैसे हिंदी और अंग्रेज़ी में, लाख-करोड़ के साथ, चेक, रसीद या फॉर्म के लिए। आम राशियों की तालिका भी।"),
    intro: t("Type the amount in figures. You get the words for a cheque, a receipt or a form, in English and in Hindi.", "राशि अंकों में लिखें। चेक, रसीद या फॉर्म के लिए उसके शब्द हिंदी और अंग्रेज़ी में मिल जाएँगे।"),
    body: `
<div class="tool words" id="aw">
  <div class="tool-grid"><label class="full">${t("Amount in rupees", "राशि (रुपये में)")}<input type="text" id="aw-n" inputmode="decimal" autocomplete="off" value="1,25,750.50"></label></div>
  <p class="result" id="aw-f" aria-live="polite"></p>
  ${lang === "hi" ? out("aw-h", "हिंदी में", "hi") + out("aw-e", "अंग्रेज़ी में", "en") : out("aw-e", "English", "en") + out("aw-h", "Hindi", "hi")}
  ${out("aw-c", t("On a cheque (the word “Rupees” is already printed)", "चेक पर (“रुपये” शब्द पहले से छपा होता है)"), "en")}
  <div class="tool-grid"><label class="chk"><input type="checkbox" id="aw-u"> ${t("CAPITAL LETTERS", "अंग्रेज़ी CAPITAL अक्षरों में")}</label><label class="chk"><input type="checkbox" id="aw-i"> ${t("Million and billion instead of lakh and crore", "लाख-करोड़ की जगह million और billion")}</label></div>
  <div class="cheque" aria-hidden="true"><i id="aw-d"></i><p><small>${t("Pay", "Pay")}</small><u>${t("Name of the person or firm", "Name of the person or firm")}</u></p><p><small>Rupees रुपये</small><u id="aw-q"></u></p><b id="aw-b"></b></div>
</div>
<script>(function(){${ENGINE}
var $=function(i){return document.getElementById(i)},now=new Date();$("aw-d").textContent=("0"+now.getDate()).slice(-2)+("0"+(now.getMonth()+1)).slice(-2)+now.getFullYear();
function run(){var a=nwRead($("aw-n").value),up=$("aw-u").checked,it=$("aw-i").checked,c=function(s){return up?s.toUpperCase():s},no=!a;
$("aw-f").innerHTML=no?${JSON.stringify(t("Type an amount of up to 15 digits, for example 125750.50", "15 अंकों तक की राशि लिखें, जैसे 125750.50"))}:"₹ "+(it?a.r.toLocaleString("en-US"):nwComma(a.r))+(a.p?"."+("0"+a.p).slice(-2):"");
$("aw-e").textContent=no?"":c(nwAmount(a,"en",it));$("aw-h").textContent=no?"":nwAmount(a,"hi");$("aw-c").textContent=$("aw-q").textContent=no?"":c(nwAmount(a,"cheque",it));$("aw-b").textContent=no?"":"₹ "+nwComma(a.r)+(a.p?"."+("0"+a.p).slice(-2):"/-")}
["aw-n","aw-u","aw-i"].forEach(function(i){$(i).addEventListener("input",run)});${COPY(t)}run()})();</script>`,
    article: [
      [t("How to write the amount on a cheque", "चेक पर राशि कैसे लिखें"), `<ol><li>${t("Start at the left end of the line, right after the printed word “Rupees”, so nothing can be added in front.", "छपे हुए “रुपये” शब्द के ठीक बाद, लाइन के बाएँ सिरे से लिखना शुरू करें, ताकि आगे कुछ जोड़ा न जा सके।")}</li><li>${t("End with “Only” (in Hindi “मात्र”) and draw a line through the space that is left.", "अंत में “मात्र” (अंग्रेज़ी में “Only”) लिखें और बची हुई जगह पर लाइन खींच दें।")}</li><li>${t("Write the same amount in figures in the box, close to the ₹ sign, with “/-” at the end.", "बॉक्स में वही राशि अंकों में ₹ के निशान से सटाकर लिखें और अंत में “/-” लगाएँ।")}</li><li>${t(`Made a mistake? Take a new cheque. ${ext(RBI, "RBI says")} that under the cheque truncation system no changes are allowed, except to correct the date: a new leaf is needed when the name or the amount changes.`, `गलती हो गई? नया चेक लें। ${ext(RBI, "RBI के अनुसार")} चेक ट्रंकेशन सिस्टम में तारीख ठीक करने के अलावा कोई बदलाव मान्य नहीं है: नाम या राशि बदलनी हो तो नया चेक इस्तेमाल करें।`)}</li></ol>`],
      [t("If the words and the figures differ", "शब्द और अंक अलग हों तो"), t("Section 18 of the Negotiable Instruments Act, 1881 says that the amount in words counts. A bank may still return such a cheque, so compare both before you sign.", "परक्राम्य लिखत अधिनियम, 1881 की धारा 18 के अनुसार शब्दों में लिखी राशि मान्य होती है। फिर भी बैंक ऐसा चेक लौटा सकता है, इसलिए हस्ताक्षर से पहले दोनों को मिला लें।")],
      [t("Common amounts in words", "आम राशियाँ शब्दों में"), table(["₹", t("English", "हिंदी"), t("Hindi", "अंग्रेज़ी")], list.map((n) => { const a = E.nwAmount({ r: n, p: 0 }, "en"), b = `<span lang="hi">${E.nwAmount({ r: n, p: 0 }, "hi")}</span>`; return [`<span class="nw">${E.nwComma(n)}</span>`, ...(lang === "hi" ? [b, a] : [a, b])]; }))],
      [t("Lakh and crore, million and billion", "लाख-करोड़ और million-billion"), t("1 lakh is 1,00,000 (100 thousand) and 10 lakh is 1 million. 1 crore is 1,00,00,000 (10 million) and 100 crore is 1 billion, in Hindi एक अरब. Cheques, tax forms and government forms in India use lakh and crore.", "1 लाख यानी 1,00,000 (100 thousand) और 10 लाख यानी 1 million। 1 करोड़ यानी 1,00,00,000 (10 million) और 100 करोड़ यानी 1 billion, हिंदी में एक अरब। भारत में चेक, टैक्स और सरकारी फॉर्म में लाख और करोड़ ही लिखे जाते हैं।")],
    ],
    faq: [
      { q: t("How do I write 1,50,000 in words?", "1,50,000 को शब्दों में कैसे लिखें?"), a: t(`${E.nwAmount({ r: 150000, p: 0 }, "en")}. In Hindi: ${E.nwAmount({ r: 150000, p: 0 }, "hi")}.`, `${E.nwAmount({ r: 150000, p: 0 }, "hi")}। अंग्रेज़ी में: ${E.nwAmount({ r: 150000, p: 0 }, "en")}.`) },
      { q: t("Do I write “Only” at the end?", "क्या अंत में “मात्र” लिखना ज़रूरी है?"), a: t("It is the usual practice, not a legal condition. “Only” closes the amount, so nobody can add words after it.", "यह प्रचलित तरीका है, कानूनी शर्त नहीं। “मात्र” लिखने से राशि वहीं खत्म हो जाती है और कोई आगे शब्द नहीं जोड़ सकता।") },
      { q: t("How are paise written?", "पैसे कैसे लिखते हैं?"), a: t(`After the rupees: ${E.nwAmount({ r: 1250, p: 75 }, "en")}.`, `रुपये के बाद: ${E.nwAmount({ r: 1250, p: 75 }, "hi")}।`) },
      { q: t("Can a cheque be filled in Hindi?", "क्या चेक हिंदी में भर सकते हैं?"), a: t("Yes. Banks accept cheques written in Hindi, English or the regional language of the place.", "हाँ। बैंक हिंदी, अंग्रेज़ी या उस जगह की क्षेत्रीय भाषा में भरे चेक स्वीकार करते हैं।") },
    ],
    related: ["date-of-birth-in-words", "hindi-numbers-1-to-100", "kruti-dev-to-unicode", "jpg-to-pdf", "income-tax-calculator", "age-calculator"] };
}

function dob(t, lang) {
  const now = +new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date()).slice(0, 4);
  const years = Array.from({ length: now - 1959 }, (_, i) => now - i), opt = (a) => a.map(([v, s, on]) => `<option value="${v}"${on ? " selected" : ""}>${s}</option>`).join("");
  const yearTable = (L) => table([t("Year", "साल"), t("English", "हिंदी"), t("Hindi", "अंग्रेज़ी")], L.map((y) => [y, ...(lang === "hi" ? [E.nwYear(y, 0, true), E.nwYear(y, 0)] : [E.nwYear(y, 0), `<span lang="hi">${E.nwYear(y, 0, true)}</span>`])]));
  return { slug: "date-of-birth-in-words", short: t("Date of birth in words", "जन्म तिथि शब्दों में"), cat: CAT, date: DATE,
    h1: t("Date of Birth in Words, in English and Hindi", "जन्म तिथि शब्दों में: हिंदी और अंग्रेज़ी"),
    title: t("Date of Birth in Words in English and Hindi (Converter)", "जन्म तिथि शब्दों में: हिंदी और अंग्रेज़ी में लिखें"),
    desc: t("Choose your date of birth and copy it in words, in English and Hindi, for school forms, affidavits and certificates. With all days, months and years in words.", "अपनी जन्म तिथि चुनें और उसे हिंदी व अंग्रेज़ी शब्दों में कॉपी करें: स्कूल फॉर्म, शपथ पत्र और प्रमाणपत्र के लिए। सभी दिन, महीने और साल शब्दों में।"),
    intro: t("Choose the day, month and year. The date appears in words in both languages, in both usual styles.", "दिन, महीना और साल चुनें। तारीख दोनों भाषाओं में शब्दों में दिखेगी, दोनों प्रचलित तरीकों से।"),
    body: `
<div class="tool words" id="dw">
  <div class="tool-grid nums"><label>${t("Day", "दिन")}<select id="dw-d">${opt(Array.from({ length: 31 }, (_, i) => [i + 1, i + 1, i === 14]))}</select></label><label>${t("Month", "महीना")}<select id="dw-m">${opt((lang === "hi" ? E.NW_MHI : E.NW_MEN).map((m, i) => [i + 1, m, i === 7]))}</select></label><label>${t("Year", "साल")}<input type="number" id="dw-y" min="1900" max="2100" step="1" inputmode="numeric" value="2005"></label></div>
  <p class="result" id="dw-f" aria-live="polite"></p>
  ${lang === "hi" ? out("dw-h1", "हिंदी में", "hi") + `<div id="dw-x">${out("dw-h2", "हिंदी में, पूरा साल", "hi")}</div>` + out("dw-e1", "अंग्रेज़ी में", "en") + `<div id="dw-z">${out("dw-e2", "अंग्रेज़ी में, पूरा साल", "en")}</div>` : out("dw-e1", "English", "en") + `<div id="dw-z">${out("dw-e2", "English, year in full", "en")}</div>` + out("dw-h1", "Hindi", "hi") + `<div id="dw-x">${out("dw-h2", "Hindi, year in full", "hi")}</div>`}
  <div class="tool-grid"><label class="chk"><input type="checkbox" id="dw-u"> ${t("CAPITAL LETTERS", "अंग्रेज़ी CAPITAL अक्षरों में")}</label></div>
</div>
<script>(function(){${ENGINE}
var $=function(i){return document.getElementById(i)};
function run(){var d=+$("dw-d").value,m=+$("dw-m").value,y=+$("dw-y").value,ok=y>=1000&&y<=9999&&y%1===0,c=function(s){return $("dw-u").checked?s.toUpperCase():s},set=function(i,s){$(i).textContent=s};
if(ok&&d>nwDays(m,y)){ok=false;$("dw-f").textContent=${JSON.stringify(t("This month has only ", "इस महीने में केवल "))}+nwDays(m,y)+${JSON.stringify(t(" days.", " दिन हैं।"))}}else $("dw-f").textContent=ok?("0"+d).slice(-2)+"-"+("0"+m).slice(-2)+"-"+y+", "+${lang === "hi" ? "NW_DHI" : "NW_DEN"}[nwDow(d,m,y)]:${JSON.stringify(t("Type the year with four digits.", "साल चार अंकों में लिखें।"))};
var two=ok&&nwYear(y,0)!==nwYear(y,1);$("dw-x").style.display=$("dw-z").style.display=two?"":"none";
set("dw-e1",ok?c(nwDate(d,m,y,0)):"");set("dw-e2",ok?c(nwDate(d,m,y,1)):"");set("dw-h1",ok?nwDate(d,m,y,0,1):"");set("dw-h2",ok?nwDate(d,m,y,1,1):"")}
["dw-d","dw-m","dw-y","dw-u"].forEach(function(i){$(i).addEventListener("input",run)});${COPY(t)}run()})();</script>`,
    article: [
      [t("Which style should I use?", "कौन सा तरीका लिखें?"), t(`Both are correct: “${E.nwYear(1999, 0)}” and, written in full, “${E.nwYear(1999, 1)}”. Copy the style of the document you already have. The date itself must match your Class 10 certificate, because that is the date of birth most job forms go by.`, `दोनों सही हैं: “${E.nwYear(1999, 0, true)}” और पूरा लिखें तो “${E.nwYear(1999, 1, true)}”। जो तरीका आपके पुराने दस्तावेज़ में है वही रखें। तारीख 10वीं के प्रमाणपत्र से मेल खानी चाहिए, क्योंकि ज़्यादातर भर्ती फॉर्म में वही जन्म तिथि मानी जाती है।`)],
      [t("Days in words", "दिन शब्दों में"), table([t("Day", "दिन"), t("English", "हिंदी"), t("Hindi", "अंग्रेज़ी")], Array.from({ length: 31 }, (_, i) => i + 1).map((n) => [n, ...(lang === "hi" ? [E.NW_HI[n], E.nwOrd(n)] : [E.nwOrd(n), `<span lang="hi">${E.NW_HI[n]}</span>`])]))],
      [t(`Years in words, ${now} to 1960`, `साल शब्दों में, ${now} से 1960`), yearTable(years.slice(0, 40)) + `<details class="kit-more"><summary>${years[40]} – ${years[years.length - 1]}</summary>${yearTable(years.slice(40))}</details>`],
    ],
    faq: [
      { q: t("How do I write 01/01/2000 in words?", "01/01/2000 को शब्दों में कैसे लिखें?"), a: t(`${E.nwDate(1, 1, 2000, 0)}. In Hindi: ${E.nwDate(1, 1, 2000, 0, true)}.`, `${E.nwDate(1, 1, 2000, 0, true)}। अंग्रेज़ी में: ${E.nwDate(1, 1, 2000, 0)}.`) },
      { q: t("Is it “Nineteen Ninety-Nine” or “Nineteen Hundred Ninety-Nine”?", "“उन्नीस सौ निन्यानवे” सही है या “एक हजार नौ सौ निन्यानवे”?"), a: t("In speech people say “Nineteen Ninety-Nine”. In documents write the word Hundred too, so that the year cannot be misread.", "दोनों सही हैं। बोलचाल में “उन्नीस सौ निन्यानवे” कहते हैं; दस्तावेज़ में वही रूप लिखें जो पहले के प्रमाणपत्र में है।") },
      { q: t("Which date of birth counts in government job forms?", "सरकारी नौकरी के फॉर्म में कौन सी जन्म तिथि मानी जाती है?"), a: t("As a rule the one on the Class 10 (Matriculation) certificate. Central recruitment notices say so and do not accept a later change.", "आम तौर पर 10वीं (मैट्रिक) के प्रमाणपत्र वाली। केंद्रीय भर्तियों के नोटिस में यही लिखा होता है और बाद में बदलाव नहीं माना जाता।") },
    ],
    related: ["age-calculator", "amount-in-words", "hindi-numbers-1-to-100", "job-eligibility-finder", "kruti-dev-to-unicode", "photo-resizer"] };
}

function ginti(t, lang) {
  const N = Array.from({ length: 100 }, (_, i) => i + 1), hi = lang === "hi";
  const big = [101, 110, 125, 150, 200, 500, 999, 1000, 1100, 1500, 2000, 5000, 10000, 50000, 100000, 1000000, 10000000, 1000000000, 100000000000];
  return { slug: "hindi-numbers-1-to-100", short: t("Hindi numbers 1 to 100", "हिंदी गिनती 1 से 100"), cat: CAT, date: DATE,
    h1: t("Hindi Numbers 1 to 100 in Words (हिंदी गिनती)", "हिंदी गिनती 1 से 100 तक शब्दों में"),
    title: t("Hindi Numbers 1 to 100 in Words: Official Spelling, PDF", "हिंदी गिनती 1 से 100 तक शब्दों में, मानक वर्तनी और PDF"),
    desc: t("Hindi counting from 1 to 100 with the official spelling, Devanagari digits, reading help and English words. Listen, practise and download the chart as a one-page PDF.", "1 से 100 तक हिंदी गिनती शब्दों में, केंद्रीय हिंदी निदेशालय की मानक वर्तनी के अनुसार, देवनागरी अंकों और अंग्रेज़ी शब्दों के साथ। सुनें, अभ्यास करें और एक पेज का PDF डाउनलोड करें।"),
    intro: t("Every number from 1 to 100 with the spelling fixed by the Central Hindi Directorate, how to say it, and the English word.", "1 से 100 तक हर संख्या उसी वर्तनी में जो केंद्रीय हिंदी निदेशालय ने तय की है, अंग्रेज़ी शब्द और उच्चारण के साथ।"),
    body: `
<div class="tool words" id="gn">
  <p class="cta-row"><a class="btn btn-primary" href="/tools/hindi-numbers-1-to-100/${PDF}" download>${t("Download PDF", "PDF डाउनलोड")}</a><button type="button" class="btn btn-ghost" id="gn-all" hidden>${t("Listen to all", "पूरी गिनती सुनें")}</button></p>
  <p class="tool-note" id="gn-h" hidden>${t("Tap any row of the table to hear the number.", "किसी संख्या को सुनने के लिए तालिका में उसे छुएँ।")}</p>
  <div class="ask"><p>${t("Practice: how is this number written?", "अभ्यास: यह संख्या शब्दों में कैसे लिखेंगे?")} <span id="gn-s"></span></p><b class="big" id="gn-q"></b><div class="kit-tabs" id="gn-o" lang="hi"></div><p id="gn-r" aria-live="polite"></p></div>
</div>
<div class="table-wrap"><table class="slip kit-table ginti" id="gn-t"><thead><tr><th>${t("Number", "अंक")}</th><th>${t("Hindi", "हिंदी")}</th><th>${t("Say it", "उच्चारण")}</th><th>${t("English", "अंग्रेज़ी")}</th></tr></thead><tbody>${N.map((n) => `<tr><td>${n} <small lang="hi">${deva(n)}</small></td><td lang="hi"><b>${hiWord(n)}</b></td><td>${ROMAN[n - 1]}</td><td>${n === 100 ? "Hundred" : E.nwIn(n)}</td></tr>`).join("")}</tbody></table></div>
<script>(function(){${ENGINE}
var $=function(i){return document.getElementById(i)},w=function(n){return n===100?"सौ":NW_HI[n]},rows=$("gn-t").tBodies[0].rows,right=0,all=0,cur=0;
var S=window.speechSynthesis,U=window.SpeechSynthesisUtterance,voice=null,find=function(){if(!S||!S.getVoices)return;voice=S.getVoices().filter(function(v){return /^hi/i.test(v.lang)})[0]||null;if(voice){$("gn-all").hidden=$("gn-h").hidden=false;$("gn-t").classList.add("snd")}};
find();if(S&&"onvoiceschanged" in S)S.onvoiceschanged=find;
var say=function(n,then){var u=new U(w(n));u.lang="hi-IN";u.voice=voice;u.rate=0.85;u.onend=function(){rows[n-1].classList.remove("now");if(then)then()};rows[n-1].classList.add("now");S.speak(u)};
$("gn-t").addEventListener("click",function(e){var r=e.target.closest?e.target.closest("tbody tr"):null;if(!r||!voice)return;stop();say(r.rowIndex)});
var on=false,stop=function(){on=false;S.cancel();$("gn-all").textContent=${JSON.stringify(t("Listen to all", "पूरी गिनती सुनें"))};Array.prototype.forEach.call(rows,function(r){r.classList.remove("now")})};
$("gn-all").onclick=function(){if(on)return stop();stop();on=true;this.textContent=${JSON.stringify(t("Stop", "रोकें"))};var i=1,go=function(){if(!on||i>100)return stop();rows[i-1].scrollIntoView({block:"center",behavior:"smooth"});say(i++,go)};go()};
function ask(){var n;do{n=1+Math.floor(Math.random()*100)}while(n===cur);cur=n;$("gn-q").textContent=n;var o=[n],near=[n+10,n-10,n+1,n-1,n+20,n-20,n+9,n-9].filter(function(x){return x>0&&x<=100});while(o.length<4){var k=near.splice(Math.floor(Math.random()*near.length),1)[0];if(k&&o.indexOf(k)<0)o.push(k)}
o.sort(function(){return Math.random()-0.5});$("gn-o").innerHTML="";o.forEach(function(x){var b=document.createElement("button");b.type="button";b.textContent=w(x);b.onclick=function(){if(b.parentNode.getAttribute("data-done"))return;b.parentNode.setAttribute("data-done",1);all++;var ok=x===n;if(ok)right++;b.className=ok?"yes":"nope";$("gn-r").innerHTML=(ok?'<span class="ok">'+${JSON.stringify(t("Right", "सही"))}:'<span class="no">'+${JSON.stringify(t("No", "गलत"))})+"</span>: "+n+" = <b>"+w(n)+"</b>";$("gn-s").textContent=right+" / "+all;setTimeout(function(){$("gn-o").removeAttribute("data-done");$("gn-r").textContent="";ask()},ok?900:2300)};$("gn-o").appendChild(b)})}
ask()})();</script>`,
    article: [
      [t("Numbers above 100", "100 से आगे की गिनती"), table([t("Number", "अंक"), t("Hindi", "हिंदी"), t("English", "अंग्रेज़ी")], big.map((n) => [`<span class="nw">${E.nwComma(n)}</span>`, `<span lang="hi">${E.nwHi(n)}</span>`, E.nwIn(n)]))],
      [t("Half, one and a half, two and a half", "आधा, डेढ़, ढाई और साढ़े"), `<p>${t("Hindi has words of its own for these, and prices and times use them every day:", "इनके लिए हिंदी में अलग शब्द हैं, जो भाव और समय बताने में रोज़ काम आते हैं:")}</p>` + table([t("Number", "संख्या"), t("Hindi", "हिंदी")], [["¼", "एक चौथाई"], ["½", "आधा"], ["¾", "पौन"], ["1¼", "सवा"], ["1½", "डेढ़"], ["1¾", "पौने दो"], ["2¼", "सवा दो"], ["2½", "ढाई"], ["2¾", "पौने तीन"], ["3¼", "सवा तीन"], ["3½", "साढ़े तीन"]].map(([a, b]) => [a, `<span lang="hi">${b}</span>`])) + `<p>${t("So डेढ़ लाख is 1,50,000, ढाई हजार is 2,500 and साढ़े तीन करोड़ is 3,50,00,000.", "इसलिए डेढ़ लाख यानी 1,50,000, ढाई हजार यानी 2,500 और साढ़े तीन करोड़ यानी 3,50,00,000।")}</p>`],
      [t("First to tenth", "पहला से दसवाँ"), table([t("English", "अंक"), t("Hindi", "हिंदी")], ["पहला", "दूसरा", "तीसरा", "चौथा", "पाँचवाँ", "छठा", "सातवाँ", "आठवाँ", "नवाँ", "दसवाँ"].map((w, i) => [hi ? `${i + 1}` : E.nwOrd(i + 1), `<span lang="hi">${w}</span>`]))],
      [t("Which spelling is right?", "सही वर्तनी कौन सी है?"), t(`Hindi numbers are said and written differently from region to region, so you will see 79 as उनासी and उन्यासी, 6 as छह and छः, 44 as चौवालीस and चवालीस. The Central Hindi Directorate, the government's body for Hindi, looked at all numbers from one to a hundred and fixed one form for each: उनासी, छह and चौवालीस. This page uses that list. Source: ${ext(CHD, "Central Hindi Directorate, standard spelling booklet 2024, chapter 4")}.`, `हिंदी प्रदेशों में गिनती अलग-अलग तरह से बोली और लिखी जाती है, इसलिए 79 के लिए उनासी और उन्यासी, 6 के लिए छह और छः, 44 के लिए चौवालीस और चवालीस दोनों दिखते हैं। केंद्रीय हिंदी निदेशालय ने एक से सौ तक सभी संख्याओं पर विचार करके हर एक का एक मानक रूप तय किया: उनासी, छह और चौवालीस। यह पेज उसी सूची पर चलता है। स्रोत: ${ext(CHD, "केंद्रीय हिंदी निदेशालय, हिंदी वर्तनी का मानकीकरण 2024, अध्याय 4")}।`)],
    ],
    faq: [
      { q: t("How do you write 100 in Hindi?", "100 को हिंदी में क्या लिखते हैं?"), a: t("सौ (sau). In an amount it is एक सौ, one hundred.", "सौ। राशि लिखते समय एक सौ लिखा जाता है।") },
      { q: t("What is 1 lakh and 1 crore in Hindi numbers?", "अरब और खरब कितने होते हैं?"), a: t("1 lakh is एक लाख (1,00,000) and 1 crore is एक करोड़ (1,00,00,000). 100 crore is एक अरब and 100 arab is एक खरब.", "100 करोड़ का एक अरब (1,00,00,00,000) और 100 अरब का एक खरब होता है।") },
      { q: t("Why does 29 start like 30 in Hindi?", "उनतीस और उनतालीस में क्या अंतर है?"), a: t("Numbers ending in 9 are named from the next ten: उनतीस (29) is one less than तीस (30), उनतालीस (39) one less than चालीस (40). The exceptions are नवासी (89) and निन्यानवे (99).", "उनतीस 29 है, यानी तीस से एक कम; उनतालीस 39 है, यानी चालीस से एक कम। 9 पर खत्म होने वाली संख्याओं का नाम अगली दहाई से बनता है। अपवाद हैं नवासी (89) और निन्यानवे (99)।") },
      { q: t("Can I print the chart?", "क्या चार्ट प्रिंट कर सकते हैं?"), a: t("Yes, the PDF is one A4 page with all hundred numbers. Schools and parents may copy it freely.", "हाँ, PDF एक A4 पेज का है जिसमें सभी सौ संख्याएँ हैं। स्कूल और अभिभावक इसे बेझिझक छाप सकते हैं।") },
    ],
    related: ["amount-in-words", "date-of-birth-in-words", "hindi-typing-test", "kruti-dev-to-unicode", "unicode-to-kruti-dev", "percentage-calculator"] };
}

function tools(lang) { const t = (en, hi) => (lang === "hi" ? hi : en); return [amount(t, lang), dob(t, lang), ginti(t, lang)]; }
module.exports = { tools, SLUGS: ["amount-in-words", "date-of-birth-in-words", "hindi-numbers-1-to-100"], CAT, PDF, E, ROMAN, deva, hiWord, DATE };
