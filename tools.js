/* ==================================================================
   tools.js — India-focused calculators & utilities for News-Views.
   Everything runs in the visitor's browser (no uploads, no server), so the
   pages are fast, private and free to host. Each tool page carries a real
   explainer + FAQ so it can rank on its own, not just a widget.

   Exports buildToolPages(ctx) -> [{ path, html, title, changefreq }]
   ctx = { head, foot, esc, SITE, BUILT, breadcrumbLd, faqLd, faqSection, rates }
   ================================================================== */

/* ---- 7th CPC pay matrix (generated with the official 3% / round-to-100 rule) ---- */
const LEVELS = [
  ["1", 18000, 56900], ["2", 19900, 63200], ["3", 21700, 69100], ["4", 25500, 81100],
  ["5", 29200, 92300], ["6", 35400, 112400], ["7", 44900, 142400], ["8", 47600, 151100],
  ["9", 53100, 167800], ["10", 56100, 177500], ["11", 67700, 208700], ["12", 78800, 209200],
  ["13", 123100, 215900], ["13A", 131100, 216600], ["14", 144200, 218200], ["15", 182200, 224100],
  ["16", 205400, 224400], ["17", 225000, 225000], ["18", 250000, 250000],
];
function cells(start, cap) {
  const out = [start];
  while (out.length < 40) {
    const n = Math.round((out[out.length - 1] * 1.03) / 100) * 100;
    if (n > cap) break;
    out.push(n);
  }
  return out;
}
const RETIRE = require("./retire.js");
const MATRIX = LEVELS.map(([lv, start, cap]) => ({ level: lv, cells: cells(start, cap) }));

/* Posts commonly placed at each level — only well-established examples. */
const LEVEL_POSTS = {
  "1": ["Multi Tasking Staff (SSC MTS)", "Railway Group D / Level-1 posts (Track Maintainer, Helper)", "Peon, Daftary"],
  "2": ["Lower Division Clerk / Junior Secretariat Assistant (SSC CHSL)", "Railway Junior Clerk cum Typist (RRB NTPC 12th level)"],
  "3": ["Constable GD in CAPFs, SSF & Assam Rifles (SSC GD)", "Railway Trains Clerk"],
  "4": ["Postal / Sorting Assistant (SSC CHSL)", "Data Entry Operator", "Railway Accounts Clerk cum Typist"],
  "5": ["Railway Senior Clerk cum Typist & Junior Account Assistant (RRB NTPC graduate)", "Upper Division Clerk"],
  "6": ["Junior Engineer (SSC JE)", "Sub-Inspector in Delhi Police & CAPFs (SSC CPO)", "Railway Station Master (RRB NTPC)"],
  "7": ["Assistant Section Officer (SSC CGL)", "Inspector — Income Tax / Central Excise / Preventive Officer (SSC CGL)"],
  "8": ["Assistant Audit Officer / Assistant Accounts Officer (SSC CGL)"],
  "10": ["Group A entry — IAS, IPS, IFS and other Central Services (UPSC CSE)", "Assistant Commandant (UPSC CAPF)"],
  "11": ["Senior Time Scale in Group A services"],
  "14": ["Joint Secretary to the Government of India"],
  "15": ["Additional Secretary to the Government of India"],
  "17": ["Secretary to the Government of India"],
  "18": ["Cabinet Secretary"],
};

/* ---- shared salary maths (also shipped to the browser as a string) ---- */
const SALARY_JS = `
function nvSalary(basic, level, cityClass, tpta, daPct, nps) {
  var lv = parseInt(level, 10) || 13;
  var da = Math.round(basic * daPct / 100);
  var hraPct = cityClass === "X" ? 30 : cityClass === "Y" ? 20 : 10;
  var hraMin = cityClass === "X" ? 5400 : cityClass === "Y" ? 3600 : 1800;
  var hra = Math.max(Math.round(basic * hraPct / 100), hraMin);
  var taBase = tpta ? (lv <= 2 ? 1350 : lv <= 8 ? 3600 : 7200) : (lv <= 2 ? 900 : lv <= 8 ? 1800 : 3600);
  var ta = Math.round(taBase * (1 + daPct / 100));
  var gross = basic + da + hra + ta;
  var npsAmt = nps ? Math.round((basic + da) * 0.10) : 0;
  var cgegis = lv <= 5 ? 30 : lv <= 9 ? 60 : 120;
  var ded = npsAmt + cgegis;
  return { basic: basic, da: da, hra: hra, hraPct: hraPct, ta: ta, gross: gross, nps: npsAmt, cgegis: cgegis, ded: ded, net: gross - ded };
}
function nvInr(n) { return "₹" + Math.round(n).toLocaleString("en-IN"); }
`;
// eslint-disable-next-line no-new-func
const nvSalary = new Function(SALARY_JS + "; return nvSalary;")();
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");

/* ---- tool definitions ------------------------------------------- */
function photoTool({ slug, h1, title, desc, presetKey, intro, extraFaq = [] }) {
  return {
    slug, h1, title, desc, cat: "Documents",
    intro,
    body: `
<div class="tool" id="resizer" data-preset="${presetKey}">
  <label class="drop" for="rz-file"><input id="rz-file" type="file" accept="image/*"><span><b>Choose a photo</b> or drop it here<br><small>JPG, PNG or phone photo — it never leaves your device</small></span></label>
  <div class="tool-grid">
    <label>Preset<select id="rz-preset">
      <option value="photo">Photograph — 200×230 px, 20–50 KB</option>
      <option value="sign">Signature — 140×60 px, 10–20 KB</option>
      <option value="thumb">Left thumb impression — 240×240 px, 20–50 KB</option>
      <option value="decl">Handwritten declaration — 800×400 px, 50–100 KB</option>
      <option value="passport">Passport-size photo — 413×531 px (3.5×4.5 cm), 20–100 KB</option>
      <option value="kb10">Any image under 10 KB</option>
      <option value="kb20">Any image under 20 KB</option>
      <option value="kb30">Any image under 30 KB</option>
      <option value="kb40">Any image under 40 KB</option>
      <option value="kb50">Any image under 50 KB</option>
      <option value="kb100">Any image under 100 KB</option>
      <option value="kb150">Any image under 150 KB</option>
      <option value="kb200">Any image under 200 KB</option>
      <option value="kb300">Any image under 300 KB</option>
      <option value="kb500">Any image under 500 KB</option>
      <option value="custom">Custom size…</option>
    </select></label>
    <label>Width (px)<input id="rz-w" type="number" min="20" max="4000"></label>
    <label>Height (px)<input id="rz-h" type="number" min="20" max="4000"></label>
    <label>Min KB<input id="rz-min" type="number" min="0" max="5000"></label>
    <label>Max KB<input id="rz-max" type="number" min="5" max="5000"></label>
    <label class="chk"><input id="rz-crop" type="checkbox" checked> Crop to fit exactly</label>
  </div>
  <div class="rz-out" id="rz-out" hidden>
    <img id="rz-img" alt="Resized preview">
    <p class="rz-meta" id="rz-meta"></p>
    <a class="btn btn-primary" id="rz-dl" download="photo.jpg">Download JPG</a>
  </div>
  <p class="tool-note">Sizes above are the most common requirements in SSC, IBPS, RRB, UPSC and state commission forms. Always match the exact size stated in your notification.</p>
</div>
<script>
(function(){
  var P={photo:[200,230,20,50],sign:[140,60,10,20],thumb:[240,240,20,50],decl:[800,400,50,100],passport:[413,531,20,100],
    kb10:[0,0,2,10],kb20:[0,0,4,20],kb30:[0,0,6,30],kb40:[0,0,8,40],kb50:[0,0,10,50],kb100:[0,0,20,100],kb150:[0,0,30,150],kb200:[0,0,40,200],kb300:[0,0,60,300],kb500:[0,0,100,500],custom:[300,300,10,100]};
  var $=function(i){return document.getElementById(i)}, img=null;
  function setPreset(k){var p=P[k];$("rz-preset").value=k;$("rz-w").value=p[0]||"";$("rz-h").value=p[1]||"";$("rz-min").value=p[2];$("rz-max").value=p[3];
    $("rz-w").placeholder=p[0]?"":"keep";$("rz-h").placeholder=p[1]?"":"keep";}
  setPreset(document.getElementById("resizer").dataset.preset||"photo");
  function draw(w,h){var c=document.createElement("canvas");c.width=w;c.height=h;var x=c.getContext("2d");
    x.fillStyle="#fff";x.fillRect(0,0,w,h);x.imageSmoothingQuality="high";
    var sw=img.naturalWidth,sh=img.naturalHeight;
    if($("rz-crop").checked){var r=Math.max(w/sw,h/sh),cw=w/r,ch=h/r;x.drawImage(img,(sw-cw)/2,(sh-ch)/2,cw,ch,0,0,w,h);}
    else{var r2=Math.min(w/sw,h/sh),dw=sw*r2,dh=sh*r2;x.drawImage(img,0,0,sw,sh,(w-dw)/2,(h-dh)/2,dw,dh);}
    return c;}
  function toBlob(c,q){return new Promise(function(res){c.toBlob(res,"image/jpeg",q)});}
  async function run(){
    if(!img)return;
    var W=parseInt($("rz-w").value,10),H=parseInt($("rz-h").value,10);
    var mn=(parseFloat($("rz-min").value)||0)*1024,mx=(parseFloat($("rz-max").value)||200)*1024;
    if(!W||!H){W=img.naturalWidth;H=img.naturalHeight;var lim=Math.max(400,Math.min(1600,Math.round(Math.sqrt(mx)*5)));if(Math.max(W,H)>lim){var s=lim/Math.max(W,H);W=Math.round(W*s);H=Math.round(H*s);}}
    var c=draw(W,H),best=null,lo=0.05,hi=0.95,b;
    for(var i=0;i<9;i++){var q=(lo+hi)/2;b=await toBlob(c,q);if(b.size>mx){hi=q;}else{best=b;lo=q;}}
    var scale=1;
    while(!best&&scale>0.15){scale*=0.85;c=draw(Math.round(W*scale),Math.round(H*scale));
      lo=0.05;hi=0.85;for(var j=0;j<7;j++){var q2=(lo+hi)/2;b=await toBlob(c,q2);if(b.size>mx){hi=q2;}else{best=b;lo=q2;}}}
    if(!best)best=b;
    if(best.size<mn){var hb=await toBlob(c,0.98);if(hb.size<=mx)best=hb;}
    var url=URL.createObjectURL(best);$("rz-img").src=url;$("rz-dl").href=url;
    var kb=(best.size/1024).toFixed(1);
    $("rz-meta").innerHTML="<b>"+c.width+"×"+c.height+" px</b> · <b>"+kb+" KB</b>"+(best.size<mn?" — below the minimum: the image has little detail; try a larger photo or turn off cropping.":best.size>mx?" — still above the limit; try smaller dimensions.":" ✓ within limits");
    $("rz-out").hidden=false;}
  function load(f){if(!f)return;var r=new FileReader();r.onload=function(){img=new Image();img.onload=run;img.src=r.result};r.readAsDataURL(f);}
  $("rz-file").addEventListener("change",function(e){load(e.target.files[0])});
  var d=document.querySelector(".drop");["dragover","dragenter"].forEach(function(t){d.addEventListener(t,function(e){e.preventDefault();d.classList.add("on")})});
  ["dragleave","drop"].forEach(function(t){d.addEventListener(t,function(e){e.preventDefault();d.classList.remove("on")})});
  d.addEventListener("drop",function(e){load(e.dataTransfer.files[0])});
  $("rz-preset").addEventListener("change",function(e){setPreset(e.target.value);run()});
  ["rz-w","rz-h","rz-min","rz-max","rz-crop"].forEach(function(i){$(i).addEventListener("change",run)});
})();
</script>`,
    article: [
      ["Why online forms reject photos", "Recruitment portals check three things automatically: the file type (almost always JPG/JPEG), the pixel dimensions and the file size in kilobytes. A phone photo is usually 3–5 MB and thousands of pixels wide, so it fails all three. This tool crops the image to the exact pixel size, then adjusts JPEG quality until the file lands inside the KB range — all inside your browser."],
      ["Photo checklist for government exam forms", "Use a recent colour photo with a plain white or light background, face centred and covering about 70% of the frame, eyes open and looking at the camera, no cap or dark glasses. Scan or photograph your signature in black ink on white paper, cropping tightly around it. Many recent notifications (SSC, IBPS) also ask for a left-thumb impression and a handwritten declaration — presets for both are included."],
      ["Privacy", "Your photo is processed with the browser's own canvas — nothing is uploaded to any server. You can even switch to airplane mode after the page loads and it will still work."],
    ],
    faq: [
      { q: "What size photo is required for SSC and IBPS forms?", a: "Most notifications ask for a JPG photograph of about 200×230 pixels between 20 and 50 KB and a signature of about 140×60 pixels between 10 and 20 KB. Always confirm the exact limits in your notification, as some exams differ." },
      { q: "Is my photo uploaded anywhere?", a: "No. The resizing happens entirely in your browser using the canvas API; the image never leaves your device." },
      { q: "The result is below the minimum KB — what should I do?", a: "Very plain images compress extremely well. Start from a higher-resolution photo, or untick 'Crop to fit' so more detail is kept; the tool already uses near-maximum quality when a file is under the minimum." },
      ...extraFaq,
    ],
  };
}

function buildDefs(rates) {
  const DA = Number(rates.daPercent || 60);
  const defs = [];

  defs.push(photoTool({
    slug: "photo-resizer", presetKey: "photo",
    h1: "Photo & Signature Resizer for Govt Exam Forms",
    title: "Photo Resizer for SSC, IBPS, RRB Forms – 20 KB to 50 KB",
    desc: "Resize your photo, signature, thumb impression and declaration to the exact pixel size and KB limit for SSC, IBPS, RRB and UPSC forms. Free, instant, no upload.",
    intro: "Get your photograph and signature accepted on the first try. Pick a preset, choose your image and download a JPG at the exact pixel size and file size the application portal expects.",
  }));
  defs.push(photoTool({
    slug: "signature-resizer", presetKey: "sign",
    h1: "Signature Resizer — 10 KB to 20 KB, 140×60 px",
    title: "Signature Resize to 20 KB (140×60) for Online Forms",
    desc: "Resize a scanned or photographed signature to 140×60 pixels and 10–20 KB for SSC, IBPS, RRB and other online application forms. Free and private.",
    intro: "Sign in black ink on plain white paper, take a well-lit photo, and this tool crops it to 140×60 pixels and compresses it into the 10–20 KB range most recruitment forms require.",
  }));
  defs.push(photoTool({
    slug: "passport-size-photo-maker", presetKey: "passport",
    h1: "Passport Size Photo Maker — 3.5 × 4.5 cm",
    title: "Passport Size Photo Maker Online – 3.5×4.5 cm JPG, Free",
    desc: "Make a passport-size photo (3.5 × 4.5 cm, 413×531 pixels at 300 dpi) from any phone photo for online forms and printing. Free, instant, nothing is uploaded.",
    intro: "Choose a clear front-facing photo with a plain light background. The tool crops it to the 3.5 × 4.5 cm passport-size ratio at 413×531 pixels and saves a JPG you can upload or print.",
    extraFaq: [{ q: "What is passport size photo size in pixels?", a: "3.5 × 4.5 cm at 300 dpi is about 413 × 531 pixels, which is what this tool produces. Some forms ask for other pixel sizes — choose Custom and type the size your form states." }],
  }));

  // every size people search for ("resize image to 30 kb", "… 500 kb"): one page each, the same in-browser tool
  for (const kb of [10, 20, 30, 40, 50, 100, 150, 200, 300, 500]) {
    defs.push(photoTool({
      slug: `resize-image-to-${kb}kb`, presetKey: `kb${kb}`,
      h1: `Resize Image to ${kb} KB Online`,
      title: `Resize Image to ${kb} KB – Free Photo Compressor (JPG)`,
      desc: `Compress any photo or document image to under ${kb} KB in seconds, keeping it sharp. Ideal for exam forms, scholarship portals and job applications. No upload.`,
      intro: `Upload limits like "maximum ${kb} KB" are common on government portals. Choose your image and this tool finds the highest quality that still fits under ${kb} KB, or set exact pixel dimensions too.`,
      extraFaq: [{ q: `How do I reduce a photo to ${kb} KB without losing quality?`, a: `The tool lowers JPEG quality step by step and only shrinks the dimensions if quality alone cannot reach ${kb} KB, so you get the sharpest image that fits.` }],
    }));
  }

  defs.push({
    slug: "age-calculator", cat: "Eligibility",
    h1: "Age Calculator for Government Exams",
    title: "Age Calculator for Govt Exams – Age as on Cut-off Date",
    desc: "Calculate your exact age on the exam's cut-off date and check eligibility with OBC, SC/ST, PwBD age relaxation — for SSC, UPSC, Railway, Banking and state exams.",
    intro: "Every notification fixes a cut-off date (for example 1 January or 1 August) and a minimum and maximum age. Enter your date of birth and the notification's details to see your exact age and whether you qualify after category relaxation.",
    body: `
<div class="tool" id="age">
  <div class="tool-grid">
    <label>Date of birth<input id="ag-dob" type="date" value="2002-01-01"></label>
    <label>Age as on (cut-off date)<input id="ag-on" type="date"></label>
    <label>Minimum age<input id="ag-min" type="number" value="18" min="0" max="70"></label>
    <label>Maximum age (General)<input id="ag-max" type="number" value="27" min="0" max="70"></label>
    <label>Category<select id="ag-cat">
      <option value="0">General / EWS</option><option value="3">OBC (non-creamy layer) +3</option><option value="5">SC / ST +5</option>
      <option value="10">PwBD (General/EWS) +10</option><option value="13">PwBD (OBC) +13</option><option value="15">PwBD (SC/ST) +15</option>
    </select></label>
  </div>
  <div class="result" id="ag-res"></div>
  <p class="tool-note">Relaxations shown are the standard central-government rules. Ex-servicemen, departmental candidates, widows and some states have different relaxations — check your notification.</p>
</div>
<script>
(function(){
  var $=function(i){return document.getElementById(i)};
  var y=new Date().getFullYear(); $("ag-on").value=(y+1)+"-01-01";
  function diff(a,b){var Y=b.getFullYear()-a.getFullYear(),M=b.getMonth()-a.getMonth(),D=b.getDate()-a.getDate();
    if(D<0){M--;D+=new Date(b.getFullYear(),b.getMonth(),0).getDate();} if(M<0){Y--;M+=12;} return [Y,M,D];}
  function fmt(d){return d.toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});}
  function run(){
    var dob=new Date($("ag-dob").value+"T00:00:00"),on=new Date($("ag-on").value+"T00:00:00");
    if(isNaN(dob)||isNaN(on)){$("ag-res").innerHTML="";return;}
    var a=diff(dob,on),mn=+$("ag-min").value||0,mx=(+$("ag-max").value||0)+(+$("ag-cat").value||0);
    // SSC, UPSC, RRB and IBPS print "18-27 years as on 01-08-2026" as "born 02-08-1999 to 01-08-2008": on minus max years plus a day
    var latest=new Date(on);latest.setFullYear(on.getFullYear()-mn);
    var earliest=new Date(on);earliest.setFullYear(on.getFullYear()-mx);earliest.setDate(earliest.getDate()+1);
    var ok=dob>=earliest&&dob<=latest;
    $("ag-res").innerHTML='<p class="big">'+a[0]+' years, '+a[1]+' months, '+a[2]+' days</p>'+
      '<p class="'+(ok?"ok":"no")+'">'+(ok?"✓ Eligible":"✗ Not eligible")+' for an age limit of '+mn+'–'+mx+' years (after relaxation) as on '+fmt(on)+'.</p>'+
      '<p>Eligible birth dates: <b>'+fmt(earliest)+'</b> to <b>'+fmt(latest)+'</b>.</p>';
  }
  ["ag-dob","ag-on","ag-min","ag-max","ag-cat"].forEach(function(i){$(i).addEventListener("input",run)}); run();
})();
</script>`,
    article: [
      ["How the cut-off date works", "Your age is counted on a fixed date written in the notification — not on the day you apply. If an exam says 18–27 years as on 1 August 2026, you must be born between 2 August 1999 and 1 August 2008: a candidate born on 2 August 1999 is still 26 on that date and eligible, while one born on 1 August 1999 turns 27 that day and is not. The calculator gives this exact range of birth dates, which is how most notifications phrase it (\"born not before … and not later than …\")."],
      ["Standard age relaxation", "Under central-government rules the upper age limit is relaxed by 3 years for OBC (non-creamy layer), 5 years for SC/ST, and 10 years for Persons with Benchmark Disabilities (13 for PwBD-OBC, 15 for PwBD-SC/ST). EWS candidates get no age relaxation in central recruitment. Ex-servicemen usually get their military service plus 3 years, and departmental or state-specific rules vary."],
    ],
    faq: [
      { q: "How is age calculated for SSC exams?", a: "SSC fixes a crucial date, usually 1 January or 1 August of the exam year. Enter that date in 'Age as on' and the minimum and maximum age for your post to see if you are eligible." },
      { q: "If the maximum age is 27, can I apply at 27 years and 3 months?", a: "No, not under the rule SSC, UPSC, RRB and IBPS use. A limit of 27 years means you must not have reached 27 by the cut-off date (SSC CGL 2026: born on or after 2 August 1999 for a cut-off of 1 August 2026), unless your category has a relaxation. Go by the birth dates printed in your notification." },
      { q: "Do EWS candidates get age relaxation?", a: "Not in central government recruitment. Some states give EWS relaxation, so check the state notification." },
    ],
  });

  defs.push({
    slug: "income-tax-calculator", cat: "Salary & Tax",
    h1: `Income Tax Calculator ${rates.taxYear || "FY 2026-27"}`,
    title: "Income Tax Calculator FY 2026-27 – New vs Old Regime",
    desc: "Compare tax under the new and old regime for FY 2026-27 (AY 2027-28): ₹75,000 standard deduction, zero tax up to ₹12 lakh, 80C, HRA, home loan — see which saves more.",
    intro: "Enter your annual salary and any deductions to see your tax under both regimes side by side, with the Section 87A rebate, marginal relief, surcharge and 4% cess applied.",
    body: `
<div class="tool" id="tax">
  <div class="tool-grid">
    <label>Annual gross salary / income (₹)<input id="tx-inc" type="number" value="1200000" min="0" step="10000"></label>
    <label>Age<select id="tx-age"><option value="0">Below 60</option><option value="1">60 to 79</option><option value="2">80 and above</option></select></label>
    <label class="chk"><input id="tx-sal" type="checkbox" checked> Salaried / pensioner (standard deduction)</label>
    <label>Employer NPS contribution, 80CCD(2) (₹)<input id="tx-enps" type="number" value="0" min="0"></label>
  </div>
  <details class="old-ded" open><summary>Old-regime deductions (ignored in new regime)</summary>
  <div class="tool-grid">
    <label>80C — PF, PPF, LIC, ELSS, tuition (max 1.5 L)<input id="tx-80c" type="number" value="150000" min="0"></label>
    <label>80D — health insurance<input id="tx-80d" type="number" value="25000" min="0"></label>
    <label>HRA exemption<input id="tx-hra" type="number" value="0" min="0"></label>
    <label>Home-loan interest, 24(b) (max 2 L)<input id="tx-hl" type="number" value="0" min="0"></label>
    <label>NPS 80CCD(1B) (max 50,000)<input id="tx-nps" type="number" value="0" min="0"></label>
    <label>Other deductions (80E, 80G, 80TTA…)<input id="tx-oth" type="number" value="0" min="0"></label>
  </div></details>
  <div class="result tax-res" id="tx-res"></div>
  <p class="tool-note">Rates: Finance Act slabs for FY 2026-27 (unchanged from FY 2025-26). Surcharge marginal relief is not modelled for incomes above ₹50 lakh. This is an estimate — consult a tax professional for filing.</p>
</div>
<script>
(function(){
  var $=function(i){return document.getElementById(i)}, v=function(i){return Math.max(0,+$(i).value||0)};
  function slab(t,s){var tax=0,prev=0;for(var i=0;i<s.length;i++){var lim=s[i][0],r=s[i][1];if(t>prev){tax+=(Math.min(t,lim)-prev)*r;}prev=lim;}return tax;}
  function sur(inc,tax,isNew){var r=inc>5e7?(isNew?.25:.37):inc>2e7?.25:inc>1e7?.15:inc>5e6?.10:0;return tax*r;}
  function inr(n){return "₹"+Math.round(n).toLocaleString("en-IN");}
  function run(){
    var inc=v("tx-inc"),sal=$("tx-sal").checked,age=+$("tx-age").value,enps=v("tx-enps");
    // NEW regime
    var tiN=Math.max(0,inc-(sal?75000:0)-enps);
    var N=[[4e5,0],[8e5,.05],[12e5,.10],[16e5,.15],[2e6,.20],[24e5,.25],[1e15,.30]];
    var tN=slab(tiN,N);
    if(tiN<=12e5)tN=0; else tN=Math.min(tN,tiN-12e5);           // 87A rebate + marginal relief
    tN+=sur(tiN,tN,true); var cN=tN*0.04; tN+=cN;
    // OLD regime
    var ded=Math.min(v("tx-80c"),150000)+v("tx-80d")+v("tx-hra")+Math.min(v("tx-hl"),200000)+Math.min(v("tx-nps"),50000)+v("tx-oth")+enps;
    var tiO=Math.max(0,inc-(sal?50000:0)-ded);
    var ex=age===2?5e5:age===1?3e5:2.5e5;
    var O=[[ex,0],[5e5,.05],[1e6,.20],[1e15,.30]]; if(age===2)O=[[5e5,0],[1e6,.20],[1e15,.30]];
    var tO=slab(tiO,O); if(tiO<=5e5)tO=0;                         // 87A old regime
    tO+=sur(tiO,tO,false); tO+=tO*0.04;
    var better=tN<=tO?"new":"old",save=Math.abs(tO-tN);
    $("tx-res").innerHTML='<div class="cmp"><div class="'+(better==="new"?"win":"")+'"><h3>New regime</h3><p>Taxable income <b>'+inr(tiN)+'</b></p><p class="big">'+inr(tN)+'</p><p>'+inr(tN/12)+' per month</p></div>'+
      '<div class="'+(better==="old"?"win":"")+'"><h3>Old regime</h3><p>Taxable income <b>'+inr(tiO)+'</b></p><p class="big">'+inr(tO)+'</p><p>'+inr(tO/12)+' per month</p></div></div>'+
      '<p class="ok">'+(save<1?"Both regimes give the same tax.":"The <b>"+better+" regime</b> saves you <b>"+inr(save)+"</b> a year.")+'</p>';
  }
  document.querySelectorAll("#tax input,#tax select").forEach(function(e){e.addEventListener("input",run)}); run();
})();
</script>`,
    article: [
      ["New regime slabs for FY 2026-27", "Up to ₹4 lakh: nil · ₹4–8 lakh: 5% · ₹8–12 lakh: 10% · ₹12–16 lakh: 15% · ₹16–20 lakh: 20% · ₹20–24 lakh: 25% · above ₹24 lakh: 30%. Salaried taxpayers get a ₹75,000 standard deduction, and the Section 87A rebate (up to ₹60,000) makes taxable income up to ₹12 lakh completely tax-free — so a salary of up to ₹12.75 lakh pays no tax. Just above ₹12 lakh, marginal relief caps the tax at the amount by which income exceeds ₹12 lakh."],
      ["Old regime slabs", "Up to ₹2.5 lakh: nil (₹3 lakh for seniors 60–79, ₹5 lakh for 80+) · up to ₹5 lakh: 5% · ₹5–10 lakh: 20% · above ₹10 lakh: 30%. The standard deduction is ₹50,000 and the 87A rebate makes taxable income up to ₹5 lakh tax-free. The old regime still wins for people with large deductions — typically full 80C, HRA in a metro and a home loan."],
      ["Which regime should government employees choose?", "Central and state employees under NPS get the employer's NPS contribution (14% of basic + DA) deductible under 80CCD(2) in both regimes. With that deduction plus the higher new-regime rebate, most employees up to about ₹15–16 lakh pay less in the new regime unless they claim HRA and a home loan together. Enter your own numbers above — the comparison updates instantly."],
    ],
    faq: [
      { q: "Is income up to ₹12 lakh tax-free in FY 2026-27?", a: "Yes, under the new regime. Taxable income up to ₹12 lakh gets a full rebate under Section 87A, and salaried people also get a ₹75,000 standard deduction, so salary up to ₹12.75 lakh pays no tax." },
      { q: "Did Budget 2026 change the tax slabs?", a: "No. The slabs, rebate and standard deduction for FY 2026-27 are the same as FY 2025-26." },
      { q: "Can I switch between old and new regime every year?", a: "Salaried individuals without business income can choose the regime each year when filing the return. Those with business income can switch back only once." },
    ],
  });

  // 7th CPC salary calculator
  const levelOpts = MATRIX.map((m) => `<option value="${m.level}">Level ${m.level} — from ${inr(m.cells[0])}</option>`).join("");
  defs.push({
    slug: "7th-pay-commission-salary-calculator", cat: "Salary & Tax",
    h1: "7th Pay Commission Salary Calculator",
    title: `7th Pay Salary Calculator ${new Date().getFullYear()} – In-hand with ${DA}% DA`,
    desc: `Calculate central government salary under the 7th CPC pay matrix: basic pay, DA at ${DA}%, HRA (X/Y/Z city), transport allowance, NPS deduction and in-hand pay for every level.`,
    intro: `Choose your pay level and basic pay to see the full salary slip — Dearness Allowance at the current ${DA}% rate (effective ${rates.daEffective || ""}), HRA for your city class, transport allowance with DA, NPS and approximate in-hand pay.`,
    body: `
<div class="tool" id="sal">
  <div class="tool-grid">
    <label>Pay level<select id="sl-lv">${levelOpts}</select></label>
    <label>Basic pay (cell)<select id="sl-basic"></select></label>
    <label>City class (HRA)<select id="sl-city"><option value="X">X — metro (30%)</option><option value="Y" selected>Y — big city (20%)</option><option value="Z">Z — others (10%)</option></select></label>
    <label>DA %<input id="sl-da" type="number" value="${DA}" min="0" max="200"></label>
    <label class="chk"><input id="sl-tpta" type="checkbox"> Higher-TA city (Delhi, Mumbai, Kolkata, Chennai, Bengaluru, Hyderabad etc.)</label>
    <label class="chk"><input id="sl-nps" type="checkbox" checked> NPS / UPS deduction (10%)</label>
  </div>
  <div class="result" id="sl-res"></div>
  <p class="tool-note">DA ${DA}% from ${rates.daEffective || ""}. ${rates.daNextExpected || ""} Change the DA box to preview another rate, or see <a href="/da/">how the next DA is worked out</a>. CGEGIS is an approximate group-wise figure; income tax and professional tax are not deducted here.</p>
</div>
<script>
${SALARY_JS}
(function(){
  var M=${JSON.stringify(Object.fromEntries(MATRIX.map((m) => [m.level, m.cells])))};
  var $=function(i){return document.getElementById(i)};
  var q=new URLSearchParams(location.search); if(q.get("level")&&M[q.get("level")])$("sl-lv").value=q.get("level");
  function fill(){var c=M[$("sl-lv").value];$("sl-basic").innerHTML=c.map(function(b,i){return '<option value="'+b+'">Cell '+(i+1)+' — '+nvInr(b)+'</option>'}).join("");}
  function row(k,v,cls){return '<tr'+(cls?' class="'+cls+'"':'')+'><td>'+k+'</td><td>'+v+'</td></tr>';}
  function run(){var s=nvSalary(+$("sl-basic").value,$("sl-lv").value,$("sl-city").value,$("sl-tpta").checked,+$("sl-da").value||0,$("sl-nps").checked);
    $("sl-res").innerHTML='<p class="big">'+nvInr(s.net)+' <small>approx. in-hand / month</small></p><table class="slip">'+
      row("Basic pay",nvInr(s.basic))+row("Dearness Allowance ("+(+$("sl-da").value||0)+"%)",nvInr(s.da))+row("HRA ("+s.hraPct+"%)",nvInr(s.hra))+row("Transport allowance + DA",nvInr(s.ta))+
      row("<b>Gross salary</b>","<b>"+nvInr(s.gross)+"</b>","tot")+row("NPS (10% of basic + DA)","− "+nvInr(s.nps))+row("CGEGIS","− "+nvInr(s.cgegis))+
      row("<b>In-hand (before tax)</b>","<b>"+nvInr(s.net)+"</b>","tot")+'</table><p>Annual gross: <b>'+nvInr(s.gross*12)+'</b></p>';}
  $("sl-lv").addEventListener("change",function(){fill();run()});
  ["sl-basic","sl-city","sl-da","sl-tpta","sl-nps"].forEach(function(i){$(i).addEventListener("input",run)});
  fill();run();
})();
</script>`,
    article: [
      ["How a central government salary is built", `Pay is fixed by the 7th CPC pay matrix: each Level has 40 'cells' and you move up one cell (a 3% raise) every year on 1 January or 1 July. On top of the basic pay you get Dearness Allowance (now ${DA}% of basic), House Rent Allowance (30%, 20% or 10% of basic for X, Y and Z class cities, since DA crossed 50%), and Transport Allowance, which itself carries DA. NPS (or the Unified Pension Scheme) deducts 10% of basic + DA, and the government adds 14% to your pension account.`],
      ["Salary by pay level", `See the detailed page for each level — starting salary, in-hand pay in each city class and the posts recruited at that level: ${MATRIX.map((m) => `<a href="/salary/pay-level-${m.level.toLowerCase()}/">Level ${m.level}</a>`).join(", ")}.`],
    ],
    faq: [
      { q: `What is the current DA rate?`, a: `DA is ${DA}% of basic pay with effect from ${rates.daEffective}. ${rates.daNextExpected || ""}` },
      { q: "What are X, Y and Z cities?", a: "They are HRA classes by population. X cities are the large metros (Delhi, Mumbai, Bengaluru, Chennai, Kolkata, Hyderabad, Pune, Ahmedabad), Y cities include most state capitals and large towns, and everywhere else is Z." },
      { q: "When do central employees get their increment?", a: "Once a year on 1 January or 1 July, depending on the date of joining or promotion. It moves you one cell down the pay matrix column, about 3% higher." },
    ],
  });

  defs.push({
    slug: "8th-pay-commission-salary-calculator", cat: "Salary & Tax",
    h1: "8th Pay Commission Salary Calculator (Estimate)",
    title: "8th Pay Commission Salary Calculator – Fitment Factor Estimate",
    desc: "Estimate your revised basic pay and salary under the 8th Pay Commission with different fitment factors (1.83 to 2.86). Clear status update: what is official and what is not.",
    intro: "The 8th Central Pay Commission was constituted on 3 November 2025 and has not yet given its report, so no fitment factor is official. Use this calculator to see what your pay would look like under the figures being discussed.",
    body: `
<div class="tool" id="cpc8">
  <div class="tool-grid">
    <label>Current basic pay (7th CPC) ₹<input id="c8-basic" type="number" value="35400" min="18000" step="100"></label>
    <label>Fitment factor<select id="c8-ff"><option>1.83</option><option selected>1.92</option><option>2.28</option><option>2.57</option><option>2.86</option></select></label>
    <label>Custom factor<input id="c8-cf" type="number" step="0.01" placeholder="e.g. 2.10"></label>
    <label>City class<select id="c8-city"><option value="X">X (metro)</option><option value="Y" selected>Y</option><option value="Z">Z</option></select></label>
  </div>
  <div class="result" id="c8-res"></div>
  <p class="tool-note">Projection only. DA resets to 0% when a new pay commission is implemented, so the comparison uses DA 0% for the 8th CPC estimate and the current ${DA}% for today's pay. HRA is shown at today's 30/20/10% rates.</p>
</div>
<script>
${SALARY_JS}
(function(){
  var $=function(i){return document.getElementById(i)};
  function run(){var b=+$("c8-basic").value||0,f=+$("c8-cf").value||+$("c8-ff").value,c=$("c8-city").value;
    var nb=Math.round(b*f/100)*100, now=nvSalary(b,7,c,false,${DA},true), nw=nvSalary(nb,7,c,false,0,true);
    $("c8-res").innerHTML='<div class="cmp"><div><h3>Today (7th CPC)</h3><p>Basic <b>'+nvInr(b)+'</b></p><p class="big">'+nvInr(now.gross)+'</p><p>gross / month</p></div>'+
      '<div class="win"><h3>8th CPC at '+f+'×</h3><p>Basic <b>'+nvInr(nb)+'</b></p><p class="big">'+nvInr(nw.gross)+'</p><p>gross / month</p></div></div>'+
      '<p class="ok">Change: <b>'+(nw.gross>=now.gross?"+":"")+nvInr(nw.gross-now.gross)+'</b> a month ('+(((nw.gross/now.gross)-1)*100).toFixed(1)+'%).</p>';}
  ["c8-basic","c8-ff","c8-cf","c8-city"].forEach(function(i){$(i).addEventListener("input",run)}); run();
})();
</script>`,
    article: [
      ["Where the 8th Pay Commission stands", "The government announced the 8th CPC on 16 January 2025 and constituted it on 3 November 2025, with Justice Ranjana Prakash Desai as Chairperson and an 18-month mandate. The report is therefore expected around mid-2027. The pay revision is widely expected to take effect from 1 January 2026, with arrears — but that is decided only when the Cabinet accepts the report."],
      ["What the fitment factor means", `The fitment factor multiplies your current basic pay to give the new basic. The 7th CPC used 2.57. For the 8th CPC, figures around 1.83–2.86 are being discussed by analysts and staff unions; 1.92 is the most commonly quoted projection. None of these is official. Pensioners can use the <a href="/tools/8th-pay-commission-pension-calculator/">8th Pay Commission pension calculator</a>. Because DA is merged into the new basic and restarts from zero, a factor below about 1.60 would barely change take-home pay at today's DA of ${DA}%.`],
    ],
    faq: [
      { q: "Has the 8th Pay Commission fitment factor been announced?", a: "No. The commission has not submitted its report; any fitment factor you see is a projection or a union demand." },
      { q: "From when will the 8th Pay Commission be applicable?", a: "It is expected to be effective from 1 January 2026, but the date is confirmed only when the government accepts the report, likely in 2027." },
      { q: "Will DA become zero after the 8th Pay Commission?", a: "Yes. At each pay revision the existing DA is merged into the new basic pay and DA restarts from 0%." },
    ],
  });

  // DA / DR hike & arrears — every rate comes from config.json payRates (daPercent, daPrevious, daEffective).
  const DA_PREV = Number(rates.daPrevious || 0);
  if (DA_PREV && DA_PREV < DA) defs.push({
    slug: "da-arrears-calculator", cat: "Salary & Tax",
    h1: `DA Hike & Arrears Calculator (${DA_PREV}% → ${DA}%)`,
    title: `DA Arrears Calculator – ${DA}% DA from ${rates.daEffective}`,
    desc: `Calculate your Dearness Allowance increase and arrears after the hike from ${DA_PREV}% to ${DA}% (effective ${rates.daEffective}) for central government employees, and Dearness Relief for pensioners.`,
    intro: `The Union Cabinet raised Dearness Allowance and Dearness Relief from ${DA_PREV}% to ${DA}% with effect from ${rates.daEffective}. Enter your basic pay (or basic pension) to see the extra amount per month and the arrears for the months already paid at the old rate.`,
    body: `
<div class="tool" id="dah">
  <div class="tool-grid">
    <label>I am<select id="da-who"><option value="emp">Employee (7th CPC pay)</option><option value="pen">Pensioner (basic pension)</option></select></label>
    <label><span id="da-blabel">Basic pay (₹ / month)</span><input id="da-basic" type="number" min="0" step="100" value="35400"></label>
    <label class="da-emp">Pay level<select id="da-level">${Array.from({ length: 18 }, (_, i) => `<option value="${i + 1}"${i + 1 === 6 ? " selected" : ""}>Level ${i + 1}</option>`).join("")}</select></label>
    <label class="da-emp">Transport allowance city<select id="da-tpta"><option value="0">Other cities</option><option value="1">Higher TA city (TPTA list)</option></select></label>
    <label>Old rate (%)<input id="da-old" type="number" step="1" value="${DA_PREV}"></label>
    <label>New rate (%)<input id="da-new" type="number" step="1" value="${DA}"></label>
    <label>Months of arrears<input id="da-m" type="number" min="0" max="12" value="4"></label>
  </div>
  <div class="result" id="da-res"></div>
  <p class="tool-note">Arrears = monthly increase × months already paid at the old rate (count the months from ${rates.daEffective} until the month the new rate is first paid). Employees: includes the DA on transport allowance; HRA does not change with this hike. Figures are before tax and NPS/GPF deductions.</p>
</div>
<script>
${SALARY_JS}
(function(){
  var $=function(i){return document.getElementById(i)};
  function run(){
    var pen=$("da-who").value==="pen", b=+$("da-basic").value||0, o=+$("da-old").value||0, n=+$("da-new").value||0, m=Math.max(0,+$("da-m").value||0);
    document.querySelectorAll(".da-emp").forEach(function(e){e.style.display=pen?"none":""});
    $("da-blabel").textContent=pen?"Basic pension (₹ / month)":"Basic pay (₹ / month)";
    var lv=$("da-level").value, tp=$("da-tpta").value==="1";
    var oldDa=Math.round(b*o/100), newDa=Math.round(b*n/100), oldTa=0, newTa=0;
    if(!pen){ oldTa=nvSalary(b,lv,"Z",tp,o,false).ta; newTa=nvSalary(b,lv,"Z",tp,n,false).ta; }
    var inc=(newDa-oldDa)+(newTa-oldTa), label=pen?"Dearness Relief":"DA";
    $("da-res").innerHTML='<div class="cmp"><div><h3>At '+o+'%</h3><p class="big">'+nvInr(oldDa)+'</p><p>'+label+' / month</p></div>'+
      '<div class="win"><h3>At '+n+'%</h3><p class="big">'+nvInr(newDa)+'</p><p>'+label+' / month</p></div></div>'+
      (pen?'':'<p>Transport allowance with DA: '+nvInr(oldTa)+' → <b>'+nvInr(newTa)+'</b></p>')+
      '<p class="ok">Increase: <b>'+nvInr(inc)+'</b> a month &middot; <b>'+nvInr(inc*12)+'</b> a year</p>'+
      '<p class="ok">Arrears for '+m+' month'+(m===1?'':'s')+': <b>'+nvInr(inc*m)+'</b></p>';
  }
  document.querySelectorAll("#dah input,#dah select").forEach(function(e){e.addEventListener("input",run)}); run();
})();
</script>`,
    article: [
      ["What changed", `Dearness Allowance (DA) for central government employees and Dearness Relief (DR) for central government pensioners went up from ${DA_PREV}% to ${DA}% of basic pay / basic pension with effect from ${rates.daEffective}, as approved by the Union Cabinet. DA is revised twice a year (1 January and 1 July) on the basis of the All-India Consumer Price Index for Industrial Workers. ${rates.daNextExpected || ""} <a href="/da/">See the scenarios and dates</a>, or <a href="/da/rates/">every rate since 2016</a>.`],
      ["How DA and arrears are calculated", `DA is a percentage of basic pay only — it does not include HRA or other allowances. For a basic pay of ₹35,400 (Level 6, first cell), DA rises from ${inr(35400 * DA_PREV / 100)} to ${inr(35400 * DA / 100)} a month. Transport allowance is paid with DA on it, so it rises too. Because the new rate applies from ${rates.daEffective} but is usually paid some months later, the difference for the months already paid at the old rate is paid as arrears. Enter that number of months above.`],
      ["State government employees", "State governments announce their own DA rates and dates, often following the Centre after some weeks or months. Check your state finance department's order before using a new rate for state pay; you can type any old and new rate into the calculator."],
    ],
    faq: [
      { q: "What is the current DA rate for central government employees?", a: `${DA}% of basic pay with effect from ${rates.daEffective} (previously ${DA_PREV}%). Pensioners get Dearness Relief at the same rate on their basic pension.` },
      { q: "Is DA paid on HRA?", a: "No. DA is calculated on basic pay only. HRA is a separate percentage of basic pay and does not change with a DA hike (HRA rates are revised only when DA crosses set thresholds)." },
      { q: "How many months of arrears will I get?", a: `Arrears cover the months from ${rates.daEffective} until the month in which salary or pension is first paid at the new rate. The exact payment month is set by the Department of Expenditure's order and your pay office.` },
      { q: "Is DA arrears taxable?", a: "Yes. DA and its arrears are fully taxable as salary in the year they are received; relief under section 89 may be available for arrears relating to an earlier year." },
    ],
  });

  defs.push(...RETIRE.tools("en", rates, MATRIX));   // pension, commutation, gratuity, leave encashment, UPS/NPS, 8th CPC pension

  defs.push({
    slug: "percentage-calculator", cat: "Exams",
    h1: "Marks Percentage & CGPA Calculator",
    title: "Percentage Calculator for Marks & CGPA to Percentage",
    desc: "Convert marks to percentage, CGPA to percentage (CBSE ×9.5 and university formulas) and percentage to CGPA — for job and exam application forms.",
    intro: "Application forms ask for your marks as a percentage. Convert total marks, or a CGPA on a 10-point scale, in one step.",
    body: `
<div class="tool" id="pct">
  <h3>Marks to percentage</h3>
  <div class="tool-grid"><label>Marks obtained<input id="pc-o" type="number" value="432"></label><label>Total marks<input id="pc-t" type="number" value="500"></label></div>
  <p class="result" id="pc-r1"></p>
  <h3>CGPA to percentage</h3>
  <div class="tool-grid"><label>CGPA (10-point)<input id="pc-c" type="number" step="0.01" value="8.2"></label>
    <label>Formula<select id="pc-f"><option value="9.5">CBSE / most universities (× 9.5)</option><option value="10">× 10</option><option value="vtu">VTU ((CGPA − 0.75) × 10)</option><option value="mu">Mumbai Univ. (7.1 × CGPA + 11)</option></select></label></div>
  <p class="result" id="pc-r2"></p>
  <h3>Percentage to CGPA</h3>
  <div class="tool-grid"><label>Percentage<input id="pc-p" type="number" step="0.01" value="78"></label></div>
  <p class="result" id="pc-r3"></p>
</div>
<script>
(function(){
  var $=function(i){return document.getElementById(i)};
  function run(){
    var o=+$("pc-o").value,t=+$("pc-t").value; $("pc-r1").innerHTML=t>0?'<b>'+(o/t*100).toFixed(2)+'%</b>':"";
    var c=+$("pc-c").value,f=$("pc-f").value,p=f==="vtu"?(c-0.75)*10:f==="mu"?7.1*c+11:c*(+f); $("pc-r2").innerHTML='<b>'+p.toFixed(2)+'%</b>';
    var pp=+$("pc-p").value; $("pc-r3").innerHTML='<b>'+(pp/9.5).toFixed(2)+' CGPA</b> (÷ 9.5)';
  }
  document.querySelectorAll("#pct input,#pct select").forEach(function(e){e.addEventListener("input",run)}); run();
})();
</script>`,
    article: [
      ["Which CGPA formula should I use?", "CBSE certificates state that percentage = CGPA × 9.5, and most universities on a 10-point scale use the same rule. Some universities publish their own conversion on the marksheet or in an ordinance — if yours does, that formula takes precedence, and recruiters accept the one printed by your university."],
      ["Rounding in application forms", "Enter the percentage exactly as calculated, up to two decimals. Do not round 59.6% up to 60% to meet an eligibility condition — most notifications explicitly say percentages will not be rounded off."],
    ],
    faq: [
      { q: "How do I convert CGPA to percentage for SSC or bank forms?", a: "Use the conversion formula of your board or university. For CBSE and most universities it is CGPA × 9.5. If your university gives no formula, many recruiters accept CGPA × 10 — check the notification." },
      { q: "How is percentage calculated from marks?", a: "Divide the marks obtained by the maximum marks and multiply by 100. Include all subjects counted in the aggregate on your marksheet." },
    ],
  });

  defs.push({
    slug: "cgpa-to-percentage-calculator", cat: "Exams",
    h1: "CGPA to Percentage Calculator",
    title: "CGPA to Percentage Calculator – CBSE ×9.5 & University Formulas",
    desc: "Convert CGPA to percentage with the CBSE rule (CGPA × 9.5) or your university's formula, and percentage back to CGPA — for job forms, admissions and scholarships.",
    intro: "Enter your CGPA on a 10-point scale and choose the formula your board or university states on its marksheet. The percentage appears instantly.",
    body: `
<div class="tool" id="cgpa">
  <div class="tool-grid"><label>CGPA (10-point scale)<input id="cg-c" type="number" step="0.01" min="0" max="10" value="8.2"></label>
    <label>Formula<select id="cg-f"><option value="9.5">CBSE / most universities (× 9.5)</option><option value="10">× 10</option><option value="vtu">VTU ((CGPA − 0.75) × 10)</option></select></label></div>
  <p class="result" id="cg-r"></p>
  <h3>Percentage to CGPA (CBSE rule)</h3>
  <div class="tool-grid"><label>Percentage<input id="cg-p" type="number" step="0.01" min="0" max="100" value="78"></label></div>
  <p class="result" id="cg-r2"></p>
</div>
<script>
(function(){
  var $=function(i){return document.getElementById(i)};
  function run(){
    var c=+$("cg-c").value,f=$("cg-f").value,p=f==="vtu"?(c-0.75)*10:c*(+f);
    $("cg-r").innerHTML=c>0&&c<=10?'<b>'+Math.max(0,p).toFixed(2)+'%</b> for a CGPA of '+c:'Enter a CGPA between 0 and 10';
    var pp=+$("cg-p").value; $("cg-r2").innerHTML=pp>0?'<b>'+(pp/9.5).toFixed(2)+' CGPA</b> (percentage ÷ 9.5)':'';
  }
  document.querySelectorAll("#cgpa input,#cgpa select").forEach(function(e){e.addEventListener("input",run)}); run();
})();
</script>`,
    article: [
      ["How CGPA is converted to percentage", "CBSE marksheets state that the indicative percentage equals the CGPA multiplied by 9.5, so a CGPA of 8.2 is 77.9%. Most universities that grade on a 10-point scale use the same rule. A few publish their own formula on the marksheet or in their ordinance — VTU, for example, uses (CGPA − 0.75) × 10. When your university prints a formula, that formula is the one to use."],
      ["Which percentage to write in a job application", "Recruitment notifications usually ask for the percentage calculated by the method of the university that awarded the degree, and some ask you to keep the university's conversion certificate ready for document verification. Write the percentage to two decimals without rounding it up to meet a cut-off."],
    ],
    faq: [
      { q: "How do I convert CGPA to percentage?", a: "For CBSE and most universities on a 10-point scale, multiply the CGPA by 9.5. For example, 7.5 CGPA × 9.5 = 71.25%. If your university states a different formula, use that one." },
      { q: "What is 8 CGPA in percentage?", a: "With the CBSE rule (× 9.5), 8 CGPA is 76%." },
      { q: "How do I convert percentage to CGPA?", a: "Divide the percentage by 9.5. For example, 80% ÷ 9.5 = 8.42 CGPA." },
    ],
  });

  defs.push({
    slug: "exam-score-calculator", cat: "Exams",
    h1: "Exam Score Calculator with Negative Marking",
    title: "Exam Marks Calculator with Negative Marking – SSC, RRB, IBPS",
    desc: "Calculate your expected score from the answer key: correct and wrong answers, marks per question and negative marking (1/4, 1/3, 0.5) for SSC, RRB, IBPS and state exams.",
    intro: "Compare your responses with the answer key, then enter how many you got right and wrong. The calculator applies the exam's marking scheme to give your raw score and accuracy.",
    body: `
<div class="tool" id="sc">
  <div class="tool-grid">
    <label>Preset<select id="sc-p">
      <option value="2,0.5,100">SSC CGL / CHSL Tier 1 (+2, −0.5, 100 Qs)</option>
      <option value="2,0.25,80">SSC GD (+2, −0.25, 80 Qs)</option>
      <option value="1,0.333333,100">RRB NTPC / Group D (+1, −1/3, 100 Qs)</option>
      <option value="1,0.25,100">IBPS / SBI Prelims (+1, −0.25, 100 Qs)</option>
      <option value="2,0.666667,100">UPSC Prelims GS (+2, −0.66, 100 Qs)</option>
      <option value="1,0,100">No negative marking</option>
    </select></label>
    <label>Correct answers<input id="sc-c" type="number" value="70" min="0"></label>
    <label>Wrong answers<input id="sc-w" type="number" value="12" min="0"></label>
    <label>Marks per correct<input id="sc-m" type="number" step="0.01"></label>
    <label>Negative per wrong<input id="sc-n" type="number" step="0.01"></label>
    <label>Total questions<input id="sc-t" type="number"></label>
  </div>
  <div class="result" id="sc-res"></div>
</div>
<script>
(function(){
  var $=function(i){return document.getElementById(i)};
  function preset(){var p=$("sc-p").value.split(",");$("sc-m").value=p[0];$("sc-n").value=(+p[1]).toFixed(2);$("sc-t").value=p[2];}
  function run(){var c=+$("sc-c").value||0,w=+$("sc-w").value||0,m=+$("sc-m").value||0,n=+$("sc-n").value||0,t=+$("sc-t").value||0;
    var s=c*m-w*n,max=t*m,att=c+w;
    $("sc-res").innerHTML='<p class="big">'+s.toFixed(2)+' / '+max+'</p><p>Attempted <b>'+att+'</b> · Unattempted <b>'+Math.max(0,t-att)+'</b> · Accuracy <b>'+(att?(c/att*100).toFixed(1):0)+'%</b> · Marks lost to negatives <b>'+(w*n).toFixed(2)+'</b></p>'+
      (att>t?'<p class="no">Correct + wrong exceeds total questions.</p>':'');}
  $("sc-p").addEventListener("change",function(){preset();run()});
  document.querySelectorAll("#sc input").forEach(function(e){e.addEventListener("input",run)}); preset(); run();
})();
</script>`,
    article: [
      ["How to use it with an answer key", "When the commission releases the provisional answer key with your response sheet, count the questions where your marked option matches the key (correct) and where it differs (wrong). Leave unattempted questions out. Enter both numbers here to get your raw score; normalised scores for multi-shift exams are published later by the commission."],
      ["Is guessing worth it?", "With −1/4 marking, a pure guess between four options breaks even on average, and eliminating even one option makes it profitable. With −1/2 (SSC) or −2/3 (UPSC GS), guess only when you can rule out at least two options."],
    ],
    faq: [
      { q: "What is the negative marking in SSC CGL Tier 1?", a: "Each correct answer earns 2 marks and each wrong answer deducts 0.5 marks; unattempted questions carry no penalty." },
      { q: "Does this give my normalised score?", a: "No. It gives the raw score. Multi-shift exams such as SSC and RRB apply normalisation, which the commission publishes with the result." },
    ],
  });


  defs.push({
    slug: "job-eligibility-finder", cat: "Eligibility",
    h1: "Government Job Eligibility Finder",
    title: "Government Job Eligibility Finder – Jobs by Age & Qualification",
    desc: "Enter your date of birth, category, qualification and state to see the open government jobs that may fit you — updated with every new notification.",
    intro: "Tell us your date of birth, category, highest qualification and state, and this finder lists the open government recruitments whose age limit and qualification may fit you, closest last date first. It runs in your browser and nothing you enter is stored or sent anywhere.",
    body: `
<div class="tool" id="ef">
  <div class="tool-grid">
    <label>Date of birth<input id="ef-dob" type="date" min="1960-01-01"></label>
    <label>Category<select id="ef-cat"><option value="0">General / EWS</option><option value="3">OBC (non-creamy layer) +3 yrs</option><option value="5">SC / ST +5 yrs</option><option value="10">PwBD +10 yrs</option></select></label>
    <label>Highest qualification<select id="ef-q"><option value="1">10th pass</option><option value="2">12th pass</option><option value="4" selected>Graduate</option><option value="5">Post graduate</option></select></label>
    <label>State<select id="ef-st"><option value="">All states &amp; central</option></select></label>
    <label class="chk"><input id="ef-tech" type="checkbox"> I have an ITI, diploma or engineering qualification</label>
  </div>
  <div class="result" id="ef-res" aria-live="polite"><p>Enter your date of birth to see matching jobs.</p></div>
  <ul class="jobs" id="ef-list"></ul>
  <p><button class="btn" id="ef-more" type="button" hidden>Show more</button></p>
  <p class="tool-note">A guide, not a decision: we compare your age today with the age limit we list, and the notification's own cut-off date and rules apply. Age relaxation shown is the usual central-government rule; states and some posts differ. Always confirm eligibility in the official notification before you apply.</p>
</div>
<script>
(function(){
  var $=function(i){return document.getElementById(i)},data=null,rows=[],shown=0,PAGE=30,RANK={"10th Pass":1,"12th Pass":2,"Engineering / Diploma":3,"Graduate":4,"Post Graduate":5};
  function esc(s){var d=document.createElement("div");d.textContent=s==null?"":String(s);return d.innerHTML}
  function age(b){var t=new Date(),a=t.getFullYear()-b.getFullYear(),m=t.getMonth()-b.getMonth();if(m<0||(m===0&&t.getDate()<b.getDate()))a--;return a}
  function load(cb){if(data)return cb();fetch("/eligibility.json").then(function(r){return r.json()}).then(function(d){data=d;var s=$("ef-st");d.states.forEach(function(x){if(x[0]==="all-india")return;var o=document.createElement("option");o.value=x[0];o.textContent=x[1];s.appendChild(o)});cb()}).catch(function(){$("ef-res").innerHTML="<p>Could not load the job list. Please try again.</p>"})}
  function match(j,a,rx,q,tech,st){
    if(j.ma&&a>j.ma+rx)return false;
    if(j.mi&&a<j.mi)return false;
    if(st&&j.z.length&&j.z.indexOf(st)<0&&j.z.indexOf("all-india")<0)return false;
    if(j.q.length){var ok=false;for(var i=0;i<j.q.length;i++){var r=RANK[j.q[i]]||0;if(r===3?tech:r<=q)ok=true}if(!ok)return false}
    return true}
  function card(j){var bits=[];if(j.v)bits.push(j.v+(j.v===1?" post":" posts"));if(j.d)bits.push("Last date "+j.d);if(j.ma)bits.push("Age "+(j.mi?j.mi+"–":"up to ")+j.ma+(j.near?" (you are past it today: check the notice's cut-off date)":""));else bits.push("Age limit not listed");
    return '<li><a class="job" href="/jobs/'+encodeURIComponent(j.i)+'/"><div class="job-top"><span class="org-tag">'+esc(j.o)+'</span></div><h2>'+esc(j.t)+'</h2><p class="post">'+esc(bits.join(" · "))+'</p></a></li>'}
  function more(){var list=$("ef-list"),next=rows.slice(shown,shown+PAGE);list.insertAdjacentHTML("beforeend",next.map(card).join(""));shown+=next.length;$("ef-more").hidden=shown>=rows.length}
  function run(){var v=$("ef-dob").value;if(!v)return;var b=new Date(v+"T00:00:00");if(isNaN(b))return;load(function(){
    var a=age(b),rx=+$("ef-cat").value,q=+$("ef-q").value,tech=$("ef-tech").checked,st=$("ef-st").value;
    if(a<14||a>70){$("ef-res").innerHTML="<p>Please check the date of birth.</p>";$("ef-list").innerHTML="";$("ef-more").hidden=true;return}
    data.jobs.forEach(function(j){j.near=!!j.ma&&a>=j.ma+rx});
    rows=data.jobs.filter(function(j){return match(j,a,rx,q,tech,st)}).sort(function(x,y){return (x.e||"9999").localeCompare(y.e||"9999")});
    $("ef-res").innerHTML="<p>You are <b>"+a+"</b> years old today. <b>"+rows.length.toLocaleString("en-IN")+"</b> of "+data.jobs.length.toLocaleString("en-IN")+" open jobs may fit you, closest last date first.</p>";
    $("ef-list").innerHTML="";shown=0;more()})}
  ["ef-dob","ef-cat","ef-q","ef-st","ef-tech"].forEach(function(i){$(i).addEventListener("input",run)});
  $("ef-more").addEventListener("click",more);
  load(function(){});
})();
</script>`,
    article: [
      ["How the finder decides", "It takes your age today and adds the usual category relaxation to each job's upper age limit, then checks your highest qualification against the levels the notification names. Jobs asking only for an ITI, diploma or engineering qualification appear when you tick that box. Where we do not list an age limit or a qualification, the job stays in the results so you can check it yourself."],
      ["Your age on the cut-off date matters", "Each notification fixes its own date for counting age, often 1 January, 1 August or the last date to apply. A candidate close to a limit can be in or out depending on that date, so use the <a href=\"/tools/age-calculator/\">age calculator</a> with the date printed in the notification before applying."],
      ["Age relaxation is not the same everywhere", "Central-government recruitments usually relax the upper limit by 3 years for OBC, 5 years for SC/ST and 10 years for PwBD, with more in some combinations. State governments set their own rules, and some posts differ. The notification decides."],
    ],
    faq: [
      { q: "Is this finder's result final?", a: "No. It narrows the list using the age limit and qualification we have recorded for each job. Your eligibility is decided by the official notification, so read it before applying." },
      { q: "Is my date of birth stored?", a: "No. The comparison runs in your browser and nothing you enter leaves your device." },
      { q: "How often is the job list updated?", a: "The list is rebuilt with the site, every few hours, whenever new notifications are published." },
    ],
  });

  // ---- Hindi typing: Kruti Dev <-> Unicode (two pages, one widget, opposite default direction) ----
  for (const dir of ["k2u", "u2k"]) defs.push(krutiTool(dir));
  for (const lang of ["hi", "en"]) defs.push(typingTool(lang));

  return defs;
}

const KRUTI_SRC = require("fs").readFileSync(require("path").join(__dirname, "krutidev.js"), "utf8");
const TT_SRC = require("fs").readFileSync(require("path").join(__dirname, "typingtest.js"), "utf8");
const TT_PASSAGES = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "data", "typing-passages.json"), "utf8"));
function typingTool(lang) {
  const hi = lang === "hi";
  return {
    slug: hi ? "hindi-typing-test" : "english-typing-test", cat: "Typing & Hindi fonts",
    h1: hi ? "Hindi Typing Test — Kruti Dev / Remington" : "English Typing Test for Government Exams",
    title: hi ? "Hindi Typing Test Online – Kruti Dev & Remington, Free" : "English Typing Speed Test – 35 WPM Practice for SSC, Free",
    desc: hi
      ? "Free online Hindi typing test on the Kruti Dev / Remington layout, no font needed: 1, 2, 5 or 10 minutes, net and gross speed, accuracy and key depressions per hour."
      : "Free English typing test for SSC CHSL, court and clerk exams: 1–10 minute passages with net and gross WPM, accuracy and key depressions per hour, the way skill tests count them.",
    intro: hi
      ? "Practise the Hindi skill test on the Kruti Dev / Remington keyboard layout. Press the keys exactly as you would in Kruti Dev — the text appears as Unicode Hindi on screen, so no font needs to be installed."
      : "Practise for the typing skill test with exam-style passages. The timer starts with your first key; at the end you get net speed, gross speed, accuracy and key depressions per hour.",
    body: `
<div class="tool tt" id="tt" data-lang="${lang}">
  <div class="tool-grid">
    <label>Language<select id="tt-lang"><option value="hi"${hi ? " selected" : ""}>Hindi — Kruti Dev / Remington</option><option value="en"${hi ? "" : " selected"}>English</option></select></label>
    <label>Time<select id="tt-min"><option value="1">1 minute</option><option value="2" selected>2 minutes</option><option value="5">5 minutes</option><option value="10">10 minutes</option></select></label>
    <label>Passage<select id="tt-pass"></select></label>
  </div>
  <p class="tt-layout" id="tt-layout"${hi ? "" : " hidden"}>Kruti Dev / Remington layout: type <code>Hkkjr</code> for भारत, <code>f</code> before the letter for ि (<code>fgUnh</code> = हिन्दी), <code>Z</code> after the syllable for र्, <code>]</code> for a comma and <code>A</code> for ।. Use a physical keyboard.</p>
  <div class="tt-bar"><span class="tt-time" id="tt-time">2:00</span><span class="tt-live" id="tt-live"></span>
    <span class="tt-btns"><button type="button" class="btn btn-ghost" id="tt-restart">Restart</button><button type="button" class="btn btn-ghost" id="tt-finish">Finish now</button></span></div>
  <div class="tt-passage" id="tt-passage" lang="${lang}" aria-label="Passage to type"></div>
  <textarea id="tt-input" class="tt-input" rows="5" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" lang="${lang}" aria-label="Type the passage here" placeholder="Start typing here — the timer starts with your first key"></textarea>
  <div id="tt-result" class="tt-result" aria-live="polite"></div>
</div>
<script type="application/json" id="tt-data">${JSON.stringify(TT_PASSAGES).replace(/</g, "\\u003c")}</script>
<script>${KRUTI_SRC}</script>
<script>${TT_SRC}</script>`,
    article: [
      ["How the speed is calculated", "Typing tests count a <b>word as five key depressions</b>, spaces included. <b>Gross speed</b> is your keystrokes divided by five, per minute. <b>Net speed</b> subtracts one word per minute for every word that is wrong, missed or extra, so accuracy matters as much as speed. <b>Key depressions per hour (KDPH)</b> is the measure used for data entry tests. This tool compares your words with the passage word by word, so one skipped word counts as one mistake instead of shifting every word after it."],
      ["Typing tests in government recruitment", "Clerk, assistant, stenographer and data entry posts in SSC, high courts, state staff selection boards and many PSUs include a typing skill test on a computer. A common benchmark is 35 words per minute in English or 30 in Hindi — SSC treats these as about 10,500 and 9,000 key depressions per hour — and data entry operator tests ask for a key-depression rate instead. The test is qualifying, but only at the speed, duration, font and keyboard layout named in your notification, so read it and practise in the same setup."],
      ["Kruti Dev, Remington and Mangal", "Kruti Dev is a Hindi font typed on the Remington (typewriter) layout, still used in many offices and court typing tests. Computer-based tests often use Unicode Hindi in the Mangal font with either the Remington (GAIL) layout — the same key positions as Kruti Dev — or the InScript layout. This test uses the Kruti Dev / Remington key positions and shows the result as Unicode, so you can practise without installing any font. To move practice text between Kruti Dev and Unicode, use the <a href=\"/tools/kruti-dev-to-unicode/\">Kruti Dev to Unicode converter</a>."],
      ["How to type faster", "Keep your fingers on the home row and use all ten fingers; look at the screen, not the keyboard; aim for accuracy first and let speed follow; and practise 20 to 30 minutes a day with a timer. Take the 10-minute test once a week to see whether your speed holds up over the length of a real skill test."],
    ],
    faq: [
      { q: hi ? "Do I need the Kruti Dev font for this Hindi typing test?" : "Is this typing test free?", a: hi ? "No. Type the keys exactly as you would in Kruti Dev; the test converts them and shows Unicode Hindi, so it works on any computer." : "Yes. It runs entirely in your browser with no sign-up, and nothing you type is sent anywhere." },
      { q: "How is net speed calculated?", a: "Net speed = (keystrokes ÷ 5 − wrong words) ÷ minutes. A word that is misspelt, skipped or extra counts as one wrong word." },
      { q: "Does the typing test work on a mobile phone?", a: "Use a computer with a physical keyboard — that is what the skill test uses. The English test also works with a phone keyboard, but the Hindi Kruti Dev mode needs a physical keyboard." },
      { q: "What typing speed is needed for SSC CHSL?", a: "SSC CHSL has used 35 words per minute in English or 30 in Hindi for clerk posts and a data entry speed in key depressions per hour for DEO posts. Always check the speed and rules in the current notification." },
    ],
  };
}
function krutiTool(dir) {
  const k2u = dir === "k2u";
  const sampleK = "Hkkjr ljdkj dh ukSdjh ds fy, vkWuykbu vkosnu djsa";
  const sampleU = "भारत सरकार की नौकरी के लिए ऑनलाइन आवेदन करें";
  return {
    slug: k2u ? "kruti-dev-to-unicode" : "unicode-to-kruti-dev", cat: "Typing & Hindi fonts",
    h1: k2u ? "Kruti Dev to Unicode Converter (Mangal)" : "Unicode to Kruti Dev Converter",
    title: k2u ? "Kruti Dev to Unicode Converter – Kruti Dev 010 to Mangal" : "Unicode to Kruti Dev Converter – Mangal to Kruti Dev 010",
    desc: k2u
      ? "Convert Kruti Dev 010 text to Unicode Hindi (Mangal, Nirmala UI) instantly, for online forms, email, websites and Word. Free, accurate, works offline in your browser."
      : "Convert Unicode Hindi (Mangal, Nirmala UI, Google Docs) to Kruti Dev 010 instantly, for office documents and typing practice. Free, accurate, nothing is uploaded.",
    intro: k2u
      ? "Paste text typed in Kruti Dev 010 — it looks like English letters (Hkkjr) outside the Kruti Dev font — and get proper Unicode Hindi (भारत) that works everywhere: online application forms, WhatsApp, email and websites."
      : "Paste Hindi typed in Unicode (Mangal, Nirmala UI, Google Input Tools, phone keyboards) and get the same text in Kruti Dev 010 encoding, ready for documents that use the Kruti Dev font.",
    body: `
<div class="tool kd" id="kd" data-dir="${dir}">
  <div class="kd-seg" role="group" aria-label="Direction">
    <button type="button" class="kd-dir" data-dir="k2u" aria-pressed="${k2u}">Kruti Dev &rarr; Unicode</button>
    <button type="button" class="kd-dir" data-dir="u2k" aria-pressed="${!k2u}">Unicode &rarr; Kruti Dev</button>
  </div>
  <div class="kd-grid">
    <label><span id="kd-in-l">${k2u ? "Kruti Dev text" : "Unicode Hindi text"}</span><textarea id="kd-in" rows="8" spellcheck="false" autocapitalize="off" autocomplete="off">${k2u ? sampleK : sampleU}</textarea></label>
    <label><span id="kd-out-l">${k2u ? "Unicode Hindi (Mangal)" : "Kruti Dev 010 text"}</span><textarea id="kd-out" rows="8" spellcheck="false" readonly></textarea></label>
  </div>
  <div class="kd-actions">
    <button type="button" class="btn btn-primary" id="kd-copy">Copy result</button>
    <button type="button" class="btn btn-ghost" id="kd-swap">Swap direction</button>
    <button type="button" class="btn btn-ghost" id="kd-clear">Clear</button>
  </div>
  <label class="kd-font"><input type="checkbox" id="kd-font"> Show Kruti Dev text in the Kruti Dev 010 font (if it is installed on this device)</label>
  <p class="count" id="kd-count" aria-live="polite"></p>
</div>
<script>${KRUTI_SRC}</script>
<script>
(function(){
  var $=function(i){return document.getElementById(i)}, box=$("kd"), dir=box.getAttribute("data-dir"), t;
  var inp=$("kd-in"), out=$("kd-out");
  function words(s){var m=s.trim().match(/\\S+/g);return m?m.length:0}
  function run(){
    out.value = dir==="k2u" ? KrutiDev.toUnicode(inp.value) : KrutiDev.toKruti(inp.value);
    $("kd-count").textContent = words(inp.value)+" words · "+inp.value.length+" characters converted";
    font();
  }
  function font(){
    var on=$("kd-font").checked; inp.classList.toggle("kfont", on && dir==="k2u"); out.classList.toggle("kfont", on && dir==="u2k");
  }
  function setDir(d, carry){
    if (d===dir) return; var prev=out.value; dir=d; box.setAttribute("data-dir", d);
    $("kd-in-l").textContent = d==="k2u" ? "Kruti Dev text" : "Unicode Hindi text";
    $("kd-out-l").textContent = d==="k2u" ? "Unicode Hindi (Mangal)" : "Kruti Dev 010 text";
    document.querySelectorAll(".kd-dir").forEach(function(b){b.setAttribute("aria-pressed", String(b.getAttribute("data-dir")===d))});
    if (carry) inp.value = prev;
    run();
  }
  inp.addEventListener("input", function(){clearTimeout(t); t=setTimeout(run, 120)});
  document.querySelectorAll(".kd-dir").forEach(function(b){b.addEventListener("click", function(){setDir(b.getAttribute("data-dir"), true)})});
  $("kd-swap").addEventListener("click", function(){setDir(dir==="k2u"?"u2k":"k2u", true)});
  $("kd-clear").addEventListener("click", function(){inp.value=""; run(); inp.focus()});
  $("kd-font").addEventListener("change", font);
  $("kd-copy").addEventListener("click", function(){
    var b=this, done=function(){b.textContent="Copied ✓"; setTimeout(function(){b.textContent="Copy result"}, 1500)};
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(out.value).then(done, function(){out.select(); document.execCommand("copy"); done()});
    else { out.select(); document.execCommand("copy"); done(); }
  });
  run();
})();
</script>`,
    article: [
      ["Kruti Dev and Unicode — what is the difference?", "Kruti Dev 010 is an older Hindi font that places Hindi letters on the codes of English letters: the word भारत is stored as <code>Hkkjr</code>, and it only looks like Hindi when the Kruti Dev font is applied. Unicode is the international standard used by Mangal, Nirmala UI, Noto Sans Devanagari, Google Docs and every phone, so Unicode Hindi looks right everywhere — in browsers, email, WhatsApp and online application forms. That is why Kruti Dev text must be converted before it can be pasted into a website or form."],
      [k2u ? "How to convert Kruti Dev to Unicode" : "How to convert Unicode to Kruti Dev", k2u
        ? "Copy the text from your Word or PageMaker file while it is still in the Kruti Dev font, paste it into the left box and the Unicode Hindi appears on the right as you type. Use <b>Copy result</b> and paste it anywhere; in Word, set the converted text to Mangal or Nirmala UI."
        : "Paste Unicode Hindi into the left box; the Kruti Dev text appears on the right. Copy it into your document and apply the <b>Kruti Dev 010</b> font — without that font the result looks like English letters, which is expected."],
      ["Hindi typing tests and Kruti Dev", "Many government offices and court typing tests still use Kruti Dev with the Remington keyboard, while computer-based tests usually use a Unicode font such as Mangal with the Remington (GAIL) or InScript layout. The recruitment notification names the font and layout that will be used — practise in the same one. This converter helps you move practice passages between the two."],
      ["Accuracy and limitations", "The converter handles half letters, conjuncts (क्ष, त्र, ज्ञ, श्र, द्य), the short i-matra typed before the letter, reph (र्) typed after the syllable, nukta letters and Devanagari digits. Each Unicode to Kruti Dev result is checked by converting it back, and over 8 lakh words of Hindi text on this site convert back unchanged. English letters inside Hindi text cannot be represented in Kruti Dev (in that font every English key is a Hindi letter), and the symbols _ + % have no Kruti Dev glyph — check those by hand. It is built for Kruti Dev 010, the most common version; other Kruti Dev fonts that use the same keyboard layout convert the same way."],
    ],
    faq: [
      { q: k2u ? "Why does my Kruti Dev text look like English letters?" : "Why does the Kruti Dev result look like English letters?", a: "Kruti Dev stores Hindi on English letter codes, so outside the Kruti Dev 010 font the text shows as letters such as Hkkjr. Apply the Kruti Dev 010 font in Word to see it as Hindi, or convert it to Unicode to use it anywhere." },
      { q: "Is my text uploaded or saved?", a: "No. The conversion runs entirely in your browser; the text never leaves your device, and the page keeps working without an internet connection once it has loaded." },
      { q: "Which Unicode font should I use after converting?", a: "Any Unicode Hindi font: Mangal and Nirmala UI on Windows, Kokila, Noto Sans Devanagari, or the default Hindi font on your phone. The text is the same in all of them." },
      { q: "Can I convert Shree Lipi or Chanakya text with this tool?", a: "No. Shree Lipi, Chanakya and DevLys fonts use different character layouts, so this tool is only for Kruti Dev." },
    ],
  };
}

/* ---- pay-level pages --------------------------------------------- */
function levelPages(rates) {
  const DA = Number(rates.daPercent || 60);
  return MATRIX.map((m) => {
    const b = m.cells[0], last = m.cells[m.cells.length - 1];
    const s = { X: nvSalary(b, m.level, "X", true, DA, true), Y: nvSalary(b, m.level, "Y", false, DA, true), Z: nvSalary(b, m.level, "Z", false, DA, true) };
    const posts = LEVEL_POSTS[m.level] || [];
    return { level: m.level, cells: m.cells, start: b, last, s, posts, DA };
  });
}

/* ---- rendering ---------------------------------------------------- */
/* One ad unit under each tool: below the tool box and its first explanatory section, so a content block always sits
   between it and the tool's Start / Calculate / Download buttons. Nothing without ad IDs (build.js adSlot). */
/** Article text: a plain paragraph, or HTML that starts with its own block. */
const para = (p) => (/^\s*<(p|div|table|ul|ol)\b/.test(p) ? p : `<p>${p}</p>`);
function withToolAd(sections, adSlot, label) {
  const ad = adSlot ? adSlot(label) : "";
  return ad && sections.length ? [sections[0], ad, ...sections.slice(1)].join("") : sections.join("");
}
function buildToolPages(ctx) {
  const { head, foot, esc, SITE, breadcrumbLd, faqLd, faqSection, rates, adSlot } = ctx;
  const defs = buildDefs(rates);
  const pages = [];
  const cats = [...new Set(defs.map((d) => d.cat))];

  for (const d of defs) {
    const canonical = `${SITE.url}/tools/${d.slug}/`;
    const related = defs.filter((x) => x.slug !== d.slug).sort((a, b) => (b.cat === d.cat) - (a.cat === d.cat)).slice(0, 4);
    const ld = [
      breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Tools", url: SITE.url + "/tools/" }, { name: d.h1, url: canonical }]),
      { "@context": "https://schema.org", "@type": "WebApplication", name: d.h1, url: canonical, description: d.desc,
        applicationCategory: "UtilitiesApplication", operatingSystem: "Any", browserRequirements: "Requires JavaScript",
        offers: { "@type": "Offer", price: "0", priceCurrency: "INR" }, publisher: { "@type": "Organization", name: SITE.brand } },
      faqLd(d.faq),
    ];
    pages.push({ path: `tools/${d.slug}/index.html`, url: canonical, date: d.date, html: head({ title: `${d.title} | ${SITE.name}`.length <= 72 ? `${d.title} | ${SITE.name}` : d.title, desc: d.desc, canonical, ld,
      ...(HI_TOOL_SLUGS.includes(d.slug) ? { alternates: [{ hreflang: "en", href: canonical }, { hreflang: "hi", href: `${SITE.url}/hi/tools/${d.slug}/` }, { hreflang: "x-default", href: canonical }], langSwitch: `/hi/tools/${d.slug}/` } : {}) }) + `
<main class="wrap article" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; <a href="/tools/">Tools</a> &nbsp;&rsaquo;&nbsp; ${esc(d.cat)}</p>
  <article>
    <h1>${esc(d.h1)}</h1>
    <p class="lede">${esc(d.intro)}</p>
    ${d.body}
    <div class="prose">${withToolAd(d.article.map(([h, p]) => `<h2 class="section-h">${esc(h)}</h2>${para(p)}`), adSlot, "tool-result")}</div>
    ${faqSection(d.faq)}
    <section class="related"><h2 class="section-h">More free tools</h2>
      <ul class="tool-list">${related.map((r) => `<li><a class="tool-card" href="/tools/${r.slug}/"><b>${esc(r.h1)}</b><span>${esc(r.desc.slice(0, 110))}…</span></a></li>`).join("")}</ul>
      <p class="backlink"><a href="/tools/">All tools &rarr;</a></p>
    </section>
  </article>
</main>` + foot() });
  }

  // Tools hub
  {
    const canonical = `${SITE.url}/tools/`;
    const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Tools", url: canonical }]),
      { "@context": "https://schema.org", "@type": "CollectionPage", name: "Free tools for exam aspirants and government employees", url: canonical,
        mainEntity: { "@type": "ItemList", itemListElement: defs.map((d, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/tools/${d.slug}/`, name: d.h1 })) } }];
    pages.push({ path: "tools/index.html", url: canonical, html: head({ title: `Free Calculators & Tools for Govt Exams and Employees | ${SITE.name}`,
      alternates: [{ hreflang: "en", href: canonical }, { hreflang: "hi", href: `${SITE.url}/hi/tools/` }, { hreflang: "x-default", href: canonical }], langSwitch: "/hi/tools/",
      desc: "Photo and signature resizer, typing tests, Kruti Dev converter, age, income tax, salary, pension, gratuity and UPS vs NPS calculators: free, fast and private.", canonical, ld }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; Tools</p>
  <section class="cat-head">
    <p class="eyebrow">Free &middot; No sign-up &middot; Runs in your browser</p>
    <h1>Tools for exam aspirants &amp; government employees</h1>
    <p class="lede">Everything you need around an application form or a pay slip: resize your photo to the exact KB limit, check your age, practise typing, and work out your salary, tax, pension or gratuity.</p>
  </section>
  ${cats.map((c) => `<h2 class="section-h">${esc(c)}</h2><ul class="tool-list">${defs.filter((d) => d.cat === c).map((r) => `<li><a class="tool-card" href="/tools/${r.slug}/"><b>${esc(r.h1)}</b><span>${esc(r.desc.slice(0, 120))}…</span></a></li>`).join("")}</ul>`).join("")}
  <h2 class="section-h">Salary by pay level</h2>
  <p class="tagrow">${MATRIX.map((m) => `<a class="chip" href="/salary/pay-level-${m.level.toLowerCase()}/">Level ${m.level}</a>`).join("")}</p>
</main>` + foot() });
  }

  // Pay level pages + hub
  const LV = levelPages(rates);
  for (const L of LV) {
    const slug = `pay-level-${L.level.toLowerCase()}`;
    const canonical = `${SITE.url}/salary/${slug}/`;
    const prev = LV[LV.indexOf(L) - 1], next = LV[LV.indexOf(L) + 1];
    const faq = [
      { q: `What is the starting basic pay in Pay Level ${L.level}?`, a: `${inr(L.start)} per month under the 7th CPC pay matrix.` },
      { q: `What is the in-hand salary for Level ${L.level}?`, a: `At the entry cell with DA at ${L.DA}%, gross pay is about ${inr(L.s.Z.gross)}–${inr(L.s.X.gross)} a month depending on the city, and in-hand pay after NPS is roughly ${inr(L.s.Z.net)}–${inr(L.s.X.net)} before income tax.` },
      { q: `What is the maximum basic pay in Level ${L.level}?`, a: `${inr(L.last)}${L.cells.length > 1 ? `, reached at cell ${L.cells.length} after annual 3% increments` : " (fixed pay)"}.` },
    ];
    const tbl = (k) => `<tr><td>${k === "X" ? "X city (TPTA)" : k + " city"}</td><td>${inr(L.s[k].basic)}</td><td>${inr(L.s[k].da)}</td><td>${inr(L.s[k].hra)}</td><td>${inr(L.s[k].ta)}</td><td><b>${inr(L.s[k].gross)}</b></td><td>${inr(L.s[k].nps)}</td><td><b>${inr(L.s[k].net)}</b></td></tr>`;
    const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Salary", url: SITE.url + "/salary/" }, { name: `Pay Level ${L.level}`, url: canonical }]), faqLd(faq)];
    pages.push({ path: `salary/${slug}/index.html`, url: canonical, html: head({
      title: `Pay Level ${L.level} Salary – In-hand with ${L.DA}% DA (7th CPC) | ${SITE.name}`,
      desc: `7th CPC Pay Level ${L.level}: basic ${inr(L.start)}${L.cells.length > 1 ? `–${inr(L.last)}` : ""}, in-hand about ${inr(L.s.Z.net)}–${inr(L.s.X.net)} with ${L.DA}% DA, HRA and TA. Full pay matrix and posts at this level.`, canonical, ld }) + `
<main class="wrap article" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; <a href="/salary/">Salary</a> &nbsp;&rsaquo;&nbsp; Level ${L.level}</p>
  <article>
    <p class="eyebrow">7th CPC pay matrix &middot; DA ${L.DA}% from ${esc(rates.daEffective || "")}</p>
    <h1>Pay Level ${L.level} salary: ${inr(L.s.Z.net)}–${inr(L.s.X.net)} in-hand</h1>
    <p class="lede">Pay Level ${L.level} starts at a basic pay of <b>${inr(L.start)}</b>${L.cells.length > 1 ? ` and rises to <b>${inr(L.last)}</b> over ${L.cells.length} annual increments` : " (fixed)"}. With Dearness Allowance at ${L.DA}%, House Rent Allowance and Transport Allowance, a new entrant takes home roughly <b>${inr(L.s.Z.net)}</b> in a Z-class town and <b>${inr(L.s.X.net)}</b> in a metro.</p>
    <h2 class="section-h">Entry salary breakdown (per month)</h2>
    <div class="table-wrap"><table class="slip wide"><thead><tr><th>City</th><th>Basic</th><th>DA ${L.DA}%</th><th>HRA</th><th>TA + DA</th><th>Gross</th><th>NPS</th><th>In-hand*</th></tr></thead>
    <tbody>${tbl("X")}${tbl("Y")}${tbl("Z")}</tbody></table></div>
    <p class="tool-note">*Before income tax and professional tax; CGEGIS also deducted. X city figures assume a higher-TA city. Try your exact cell in the <a href="/tools/7th-pay-commission-salary-calculator/?level=${L.level}">salary calculator</a>.</p>
    ${L.posts.length ? `<h2 class="section-h">Posts commonly at Level ${L.level}</h2><ul>${L.posts.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
    ${L.cells.length > 1 ? `<h2 class="section-h">Level ${L.level} pay matrix (all cells)</h2>
    <div class="cells">${L.cells.map((c, i) => `<span><small>Cell ${i + 1}</small>${inr(c)}</span>`).join("")}</div>` : ""}
    <div class="prose"><h2 class="section-h">How pay grows at Level ${L.level}</h2>
    <p>Each year on 1 January or 1 July you move one cell down the column — a raise of about 3%, rounded to the nearest ₹100. DA is revised every January and July from the price index (<a href="/da/">see what the next rate works out to</a>), and promotions move you to the next level at the cell equal to or just above your current pay.</p></div>
    ${faqSection(faq)}
    <p class="cta-row">${prev ? `<a class="btn btn-ghost" href="/salary/pay-level-${prev.level.toLowerCase()}/">&larr; Level ${prev.level}</a>` : ""} ${next ? `<a class="btn btn-ghost" href="/salary/pay-level-${next.level.toLowerCase()}/">Level ${next.level} &rarr;</a>` : ""} <a class="btn btn-primary" href="/tools/8th-pay-commission-salary-calculator/">8th CPC estimate</a></p>
  </article>
</main>` + foot() });
  }
  {
    const canonical = `${SITE.url}/salary/`;
    const ld = [breadcrumbLd([{ name: "Home", url: SITE.url + "/" }, { name: "Salary", url: canonical }])];
    pages.push({ path: "salary/index.html", url: canonical, html: head({ title: `7th Pay Matrix ${new Date().getFullYear()} – Salary for Level 1 to 18 | ${SITE.name}`,
      desc: `Central government pay matrix with in-hand salary for every level at ${LV[0].DA}% DA: basic pay, HRA, TA and NPS for Level 1 to Level 18.`, canonical, ld }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/">Home</a> &nbsp;&rsaquo;&nbsp; Salary</p>
  <section class="cat-head"><p class="eyebrow">7th CPC &middot; DA ${LV[0].DA}%</p><h1>Central government salary by pay level</h1>
  <p class="lede">Starting basic pay and approximate in-hand salary for every level of the 7th Pay Commission matrix. Open a level for the full breakdown, the posts at that level and every pay cell.</p></section>
  <div class="table-wrap"><table class="slip wide"><thead><tr><th>Level</th><th>Basic pay range</th><th>Gross (Y city)</th><th>In-hand (Y city)</th></tr></thead><tbody>
  ${LV.map((L) => `<tr><td><a href="/salary/pay-level-${L.level.toLowerCase()}/">Level ${L.level}</a></td><td>${inr(L.start)}${L.cells.length > 1 ? " – " + inr(L.last) : ""}</td><td>${inr(L.s.Y.gross)}</td><td><b>${inr(L.s.Y.net)}</b></td></tr>`).join("")}
  </tbody></table></div>
  <p class="cta-row"><a class="btn btn-primary" href="/tools/7th-pay-commission-salary-calculator/">Salary calculator</a> <a class="btn btn-ghost" href="/tools/8th-pay-commission-salary-calculator/">8th Pay Commission estimate</a> <a class="btn btn-ghost" href="/tools/income-tax-calculator/">Income tax calculator</a></p>
</main>` + foot() });
  }
  return { pages, defs, levels: LV };
}

module.exports = { buildToolPages, LEVELS, MATRIX, nvSalary };

/* ==================================================================
   Hindi versions of the most-searched tools. Same tested widget, Hindi
   text and labels. Written by hand, not machine-translated.
   ================================================================== */
const KD_LABELS = [
      ["Show Kruti Dev text in the Kruti Dev 010 font (if it is installed on this device)", "कृतिदेव टेक्स्ट को Kruti Dev 010 फ़ॉन्ट में दिखाएँ (अगर यह फ़ॉन्ट इस डिवाइस पर इंस्टॉल है)"],
      ['aria-label="Direction"', 'aria-label="दिशा"'],
      [">Kruti Dev &rarr; Unicode<", ">कृतिदेव &rarr; यूनिकोड<"], [">Unicode &rarr; Kruti Dev<", ">यूनिकोड &rarr; कृतिदेव<"],
      ["Kruti Dev text<", "कृतिदेव टेक्स्ट<"], ['"Kruti Dev text"', '"कृतिदेव टेक्स्ट"'],
      ["Unicode Hindi text<", "यूनिकोड हिंदी टेक्स्ट<"], ['"Unicode Hindi text"', '"यूनिकोड हिंदी टेक्स्ट"'],
      ["Unicode Hindi (Mangal)<", "यूनिकोड हिंदी (मंगल)<"], ['"Unicode Hindi (Mangal)"', '"यूनिकोड हिंदी (मंगल)"'],
      ["Kruti Dev 010 text<", "Kruti Dev 010 टेक्स्ट<"], ['"Kruti Dev 010 text"', '"Kruti Dev 010 टेक्स्ट"'],
      [">Copy result<", ">रिज़ल्ट कॉपी करें<"], ['"Copy result"', '"रिज़ल्ट कॉपी करें"'], ['"Copied ✓"', '"कॉपी हो गया ✓"'],
      [">Swap direction<", ">दिशा बदलें<"], ['id="kd-clear">Clear<', 'id="kd-clear">साफ़ करें<'],
      ['" words · "', '" शब्द · "'], ['" characters converted"', '" अक्षर बदले गए"'],
    ];
const HI_TOOLS = {
  "photo-resizer": {
    h1: "सरकारी फॉर्म के लिए फोटो और सिग्नेचर रिसाइज़र",
    title: "फोटो साइज कम करें – SSC, IBPS, RRB फॉर्म (20–50 KB)",
    desc: "SSC, IBPS, RRB, UPSC फॉर्म के लिए फोटो, सिग्नेचर, अंगूठा निशान और डिक्लेरेशन को सही पिक्सल और KB साइज़ में बदलें। मुफ़्त, तुरंत, बिना अपलोड।",
    intro: "फॉर्म भरते समय फोटो रिजेक्ट होने की परेशानी खत्म करें। प्रीसेट चुनें, अपनी फोटो चुनें और ठीक उसी पिक्सल व KB साइज़ में JPG डाउनलोड करें जो पोर्टल माँगता है।",
    article: [
      ["ऑनलाइन फॉर्म फोटो क्यों रिजेक्ट करते हैं", "भर्ती पोर्टल तीन चीज़ें अपने-आप जाँचते हैं: फाइल टाइप (लगभग हमेशा JPG), पिक्सल में साइज़ और KB में फाइल साइज़। मोबाइल की फोटो आमतौर पर 3–5 MB की होती है, इसलिए तीनों में फेल हो जाती है। यह टूल फोटो को सही पिक्सल में क्रॉप करता है और फिर क्वालिटी इतनी एडजस्ट करता है कि फाइल तय KB सीमा में आ जाए — सब कुछ आपके ब्राउज़र में।"],
      ["फोटो के लिए ज़रूरी बातें", "हाल की रंगीन फोटो लें, पीछे सफ़ेद या हल्का बैकग्राउंड हो, चेहरा बीच में और फ्रेम का लगभग 70% हिस्सा घेरे, आँखें खुली हों, टोपी या काला चश्मा न हो। सिग्नेचर सफ़ेद कागज़ पर काले पेन से करें और पास से क्रॉप करें। SSC और IBPS जैसे नए नोटिफिकेशन में बाएँ अंगूठे का निशान और हाथ से लिखा डिक्लेरेशन भी माँगा जाता है — दोनों के प्रीसेट दिए गए हैं।"],
      ["आपकी प्राइवेसी", "आपकी फोटो किसी सर्वर पर अपलोड नहीं होती। सारा काम ब्राउज़र के अंदर होता है — पेज खुलने के बाद इंटरनेट बंद करके भी यह टूल चलता है।"],
    ],
    faq: [
      { q: "SSC और IBPS फॉर्म के लिए फोटो का साइज़ क्या होना चाहिए?", a: "ज़्यादातर नोटिफिकेशन में लगभग 200×230 पिक्सल की JPG फोटो 20 से 50 KB के बीच और लगभग 140×60 पिक्सल का सिग्नेचर 10 से 20 KB के बीच माँगा जाता है। सही सीमा हमेशा अपने नोटिफिकेशन में देखें।" },
      { q: "क्या मेरी फोटो कहीं अपलोड होती है?", a: "नहीं। रिसाइज़ पूरी तरह आपके ब्राउज़र में होता है, फोटो आपके फ़ोन या कंप्यूटर से बाहर नहीं जाती।" },
      { q: "फाइल न्यूनतम KB से कम आ रही है, क्या करूँ?", a: "ज़्यादा रेज़ोल्यूशन वाली फोटो लें या 'Crop to fit' का निशान हटा दें, ताकि ज़्यादा डिटेल बनी रहे।" },
    ],
  },
  "age-calculator": {
    h1: "सरकारी परीक्षा के लिए आयु कैलकुलेटर",
    title: "आयु कैलकुलेटर – कट-ऑफ तिथि पर उम्र और पात्रता जाँचें",
    desc: "SSC, UPSC, रेलवे, बैंक और राज्य परीक्षाओं के लिए कट-ऑफ तिथि पर अपनी सटीक उम्र निकालें और OBC, SC/ST, दिव्यांग आयु छूट के साथ पात्रता जाँचें।",
    intro: "हर नोटिफिकेशन में एक कट-ऑफ तिथि (जैसे 1 जनवरी या 1 अगस्त) और न्यूनतम-अधिकतम आयु तय होती है। अपनी जन्मतिथि और नोटिफिकेशन की जानकारी डालें — आपकी सटीक उम्र और छूट के बाद पात्रता तुरंत दिखेगी।",
    article: [
      ["कट-ऑफ तिथि कैसे काम करती है", "उम्र आवेदन के दिन नहीं, बल्कि नोटिफिकेशन में लिखी तय तारीख पर गिनी जाती है। अगर परीक्षा में 1 अगस्त 2026 को 18–27 वर्ष की सीमा है, तो जन्मतिथि 2 अगस्त 1999 से 1 अगस्त 2008 के बीच होनी चाहिए: 2 अगस्त 1999 को जन्मा उम्मीदवार उस दिन 26 वर्ष का है और पात्र है, जबकि 1 अगस्त 1999 को जन्मा उम्मीदवार उसी दिन 27 का हो जाता है और पात्र नहीं है। कैलकुलेटर पात्र जन्मतिथियों की यही रेंज बताता है, जैसा नोटिफिकेशन में लिखा होता है।"],
      ["आयु में छूट के नियम", "केंद्र सरकार के नियमों के अनुसार अधिकतम आयु में OBC (नॉन-क्रीमी लेयर) को 3 वर्ष, SC/ST को 5 वर्ष और दिव्यांग (PwBD) को 10 वर्ष की छूट मिलती है (PwBD-OBC को 13, PwBD-SC/ST को 15)। केंद्रीय भर्तियों में EWS को आयु छूट नहीं मिलती। पूर्व सैनिकों और राज्यों के नियम अलग हो सकते हैं।"],
    ],
    faq: [
      { q: "SSC परीक्षा में उम्र कैसे गिनी जाती है?", a: "SSC एक तय तारीख (आमतौर पर 1 जनवरी या 1 अगस्त) पर उम्र गिनता है। 'Age as on' में वही तारीख डालें और अपने पद की आयु सीमा भरें।" },
      { q: "अधिकतम आयु 27 वर्ष है, क्या 27 वर्ष 3 महीने की उम्र में आवेदन कर सकते हैं?", a: "नहीं। SSC, UPSC, RRB और IBPS के नियम में 27 वर्ष की सीमा का मतलब है कि कट-ऑफ तिथि तक 27 वर्ष पूरे न हुए हों, जब तक आपकी श्रेणी को छूट न हो। नोटिफिकेशन में छपी जन्मतिथि की रेंज ही मानें।" },
      { q: "क्या EWS को आयु में छूट मिलती है?", a: "केंद्र सरकार की भर्तियों में नहीं। कुछ राज्य EWS को छूट देते हैं, इसलिए राज्य का नोटिफिकेशन देखें।" },
    ],
  },
  "income-tax-calculator": {
    h1: "इनकम टैक्स कैलकुलेटर FY 2026-27",
    title: "इनकम टैक्स कैलकुलेटर 2026-27 – नई बनाम पुरानी व्यवस्था",
    desc: "FY 2026-27 के लिए नई और पुरानी टैक्स व्यवस्था में टैक्स की तुलना करें: ₹75,000 स्टैंडर्ड डिडक्शन, ₹12 लाख तक टैक्स फ्री, 80C, HRA, होम लोन।",
    intro: "अपनी सालाना सैलरी और छूट (डिडक्शन) डालें — दोनों टैक्स व्यवस्थाओं में टैक्स एक साथ दिखेगा, धारा 87A रिबेट, मार्जिनल रिलीफ, सरचार्ज और 4% सेस के साथ।",
    article: [
      ["नई व्यवस्था के स्लैब (FY 2026-27)", "₹4 लाख तक: शून्य · ₹4–8 लाख: 5% · ₹8–12 लाख: 10% · ₹12–16 लाख: 15% · ₹16–20 लाख: 20% · ₹20–24 लाख: 25% · ₹24 लाख से ऊपर: 30%। वेतनभोगियों को ₹75,000 का स्टैंडर्ड डिडक्शन मिलता है और 87A रिबेट से ₹12 लाख तक की टैक्सेबल आय पर कोई टैक्स नहीं लगता — यानी ₹12.75 लाख तक की सैलरी टैक्स फ्री है।"],
      ["पुरानी व्यवस्था के स्लैब", "₹2.5 लाख तक: शून्य (60–79 वर्ष के लिए ₹3 लाख, 80+ के लिए ₹5 लाख) · ₹5 लाख तक: 5% · ₹5–10 लाख: 20% · ₹10 लाख से ऊपर: 30%। स्टैंडर्ड डिडक्शन ₹50,000 है। जिनके 80C, HRA और होम लोन जैसे बड़े डिडक्शन हैं, उनके लिए पुरानी व्यवस्था अब भी फ़ायदेमंद हो सकती है।"],
    ],
    faq: [
      { q: "क्या FY 2026-27 में ₹12 लाख तक की आय टैक्स फ्री है?", a: "हाँ, नई व्यवस्था में। ₹12 लाख तक की टैक्सेबल आय पर धारा 87A के तहत पूरी छूट है, और वेतनभोगियों को ₹75,000 स्टैंडर्ड डिडक्शन भी मिलता है।" },
      { q: "क्या बजट 2026 में टैक्स स्लैब बदले?", a: "नहीं। FY 2026-27 के स्लैब, रिबेट और स्टैंडर्ड डिडक्शन FY 2025-26 जैसे ही हैं।" },
    ],
  },
  "7th-pay-commission-salary-calculator": {
    h1: "7वां वेतन आयोग सैलरी कैलकुलेटर",
    title: "7th Pay सैलरी कैलकुलेटर – DA, HRA के साथ इन-हैंड सैलरी",
    desc: "केंद्र सरकार की सैलरी निकालें: बेसिक पे, DA, HRA (X/Y/Z शहर), ट्रांसपोर्ट अलाउंस, NPS कटौती और हर पे लेवल की इन-हैंड सैलरी।",
    intro: "अपना पे लेवल और बेसिक पे चुनें — मौजूदा DA दर, शहर के अनुसार HRA, DA सहित ट्रांसपोर्ट अलाउंस, NPS और अनुमानित इन-हैंड सैलरी की पूरी सैलरी स्लिप दिखेगी।",
    article: [
      ["सरकारी सैलरी कैसे बनती है", "सैलरी 7वें वेतन आयोग के पे मैट्रिक्स से तय होती है: हर लेवल में 40 सेल होते हैं और हर साल 1 जनवरी या 1 जुलाई को एक सेल आगे (लगभग 3% बढ़ोतरी) मिलता है। बेसिक के ऊपर महंगाई भत्ता (DA), मकान किराया भत्ता (X, Y, Z शहरों के लिए बेसिक का 30%, 20%, 10%) और ट्रांसपोर्ट अलाउंस मिलता है। NPS में बेसिक + DA का 10% कटता है और सरकार 14% जोड़ती है।"],
    ],
    faq: [
      { q: "X, Y और Z शहर क्या हैं?", a: "ये जनसंख्या के आधार पर HRA की श्रेणियाँ हैं। X में बड़े महानगर (दिल्ली, मुंबई, बेंगलुरु, चेन्नई, कोलकाता, हैदराबाद, पुणे, अहमदाबाद) आते हैं, Y में ज़्यादातर राज्यों की राजधानियाँ और बड़े शहर, और बाकी सब Z में।" },
      { q: "इंक्रीमेंट कब मिलता है?", a: "साल में एक बार, 1 जनवरी या 1 जुलाई को — ज्वाइनिंग या प्रमोशन की तारीख के अनुसार। इससे आप पे मैट्रिक्स में एक सेल आगे बढ़ते हैं।" },
    ],
  },
  "kruti-dev-to-unicode": {
    h1: "कृतिदेव से यूनिकोड कन्वर्टर (मंगल फ़ॉन्ट)",
    title: "कृतिदेव से यूनिकोड कन्वर्टर – Kruti Dev 010 को मंगल में बदलें",
    desc: "Kruti Dev 010 में टाइप किया हिंदी टेक्स्ट तुरंत यूनिकोड (मंगल, Nirmala UI) में बदलें — ऑनलाइन फॉर्म, ईमेल, वेबसाइट और Word के लिए। मुफ़्त, बिना अपलोड, ब्राउज़र में।",
    intro: "Kruti Dev 010 में टाइप किया टेक्स्ट पेस्ट करें — कृतिदेव फ़ॉन्ट के बिना यह अंग्रेज़ी अक्षरों जैसा (Hkkjr) दिखता है — और सही यूनिकोड हिंदी (भारत) पाएँ, जो हर जगह चलती है: ऑनलाइन आवेदन फॉर्म, WhatsApp, ईमेल और वेबसाइट।",
    labels: KD_LABELS,
    article: [
      ["कृतिदेव और यूनिकोड में क्या अंतर है?", "Kruti Dev 010 एक पुराना हिंदी फ़ॉन्ट है जो हिंदी अक्षरों को अंग्रेज़ी अक्षरों के कोड पर रखता है: 'भारत' शब्द Hkkjr के रूप में सेव होता है और कृतिदेव फ़ॉन्ट लगाने पर ही हिंदी दिखता है। यूनिकोड अंतरराष्ट्रीय मानक है, जिसे मंगल, Nirmala UI, Google Docs और हर मोबाइल फ़ोन इस्तेमाल करता है, इसलिए यूनिकोड हिंदी हर जगह सही दिखती है। यही कारण है कि कृतिदेव टेक्स्ट को किसी वेबसाइट या फॉर्म में पेस्ट करने से पहले बदलना पड़ता है।"],
      ["कृतिदेव को यूनिकोड में कैसे बदलें", "अपनी Word या PageMaker फ़ाइल से टेक्स्ट कॉपी करें (जब वह कृतिदेव फ़ॉन्ट में हो), उसे बाएँ बॉक्स में पेस्ट करें — दाएँ बॉक्स में यूनिकोड हिंदी तुरंत आ जाएगी। 'रिज़ल्ट कॉपी करें' दबाकर कहीं भी पेस्ट करें; Word में बदले हुए टेक्स्ट पर मंगल या Nirmala UI फ़ॉन्ट लगाएँ।"],
      ["हिंदी टाइपिंग टेस्ट और कृतिदेव", "कई सरकारी दफ़्तरों और कोर्ट के टाइपिंग टेस्ट में अब भी रेमिंगटन कीबोर्ड के साथ कृतिदेव इस्तेमाल होता है, जबकि कंप्यूटर आधारित टेस्ट में आमतौर पर मंगल जैसा यूनिकोड फ़ॉन्ट रेमिंगटन (GAIL) या इनस्क्रिप्ट लेआउट के साथ होता है। भर्ती नोटिफिकेशन में फ़ॉन्ट और लेआउट लिखा होता है — उसी में अभ्यास करें।"],
      ["सटीकता और सीमाएँ", "यह कन्वर्टर आधे अक्षर, संयुक्ताक्षर (क्ष, त्र, ज्ञ, श्र, द्य), अक्षर से पहले टाइप होने वाली छोटी इ की मात्रा, अक्षर के बाद टाइप होने वाला रेफ़ (र्), नुक्ता वाले अक्षर और देवनागरी अंक संभालता है। हिंदी टेक्स्ट के बीच के अंग्रेज़ी अक्षर कृतिदेव में नहीं लिखे जा सकते (उस फ़ॉन्ट में हर अंग्रेज़ी कुंजी एक हिंदी अक्षर है), इसलिए उन्हें हाथ से जाँच लें।"],
    ],
    faq: [
      { q: "मेरा कृतिदेव टेक्स्ट अंग्रेज़ी अक्षरों जैसा क्यों दिखता है?", a: "कृतिदेव हिंदी को अंग्रेज़ी अक्षरों के कोड पर रखता है, इसलिए Kruti Dev 010 फ़ॉन्ट के बिना टेक्स्ट Hkkjr जैसा दिखता है। Word में Kruti Dev 010 फ़ॉन्ट लगाएँ, या इसे यूनिकोड में बदलकर कहीं भी इस्तेमाल करें।" },
      { q: "क्या मेरा टेक्स्ट कहीं अपलोड या सेव होता है?", a: "नहीं। बदलाव पूरी तरह आपके ब्राउज़र में होता है, टेक्स्ट आपके डिवाइस से बाहर नहीं जाता, और पेज एक बार खुलने के बाद इंटरनेट के बिना भी काम करता है।" },
      { q: "क्या यह Kruti Dev 010 के अलावा दूसरे कृतिदेव फ़ॉन्ट के साथ काम करता है?", a: "Kruti Dev 010 से 016 जैसे ज़्यादातर फ़ॉन्ट एक ही कीबोर्ड मैपिंग इस्तेमाल करते हैं, इसलिए उनका टेक्स्ट भी आमतौर पर सही बदलता है। फिर भी नतीजा एक बार पढ़कर जाँच लें।" },
    ],
  },
  "unicode-to-kruti-dev": {
    h1: "यूनिकोड से कृतिदेव कन्वर्टर",
    title: "यूनिकोड से कृतिदेव कन्वर्टर – मंगल को Kruti Dev 010 में बदलें",
    desc: "यूनिकोड हिंदी (मंगल, Nirmala UI, Google Docs, मोबाइल कीबोर्ड) को तुरंत Kruti Dev 010 में बदलें — दफ़्तर के दस्तावेज़ और टाइपिंग अभ्यास के लिए। मुफ़्त, कुछ भी अपलोड नहीं होता।",
    intro: "यूनिकोड में टाइप की गई हिंदी (मंगल, Nirmala UI, Google Input Tools, फ़ोन कीबोर्ड) पेस्ट करें और वही टेक्स्ट Kruti Dev 010 एन्कोडिंग में पाएँ, जो कृतिदेव फ़ॉन्ट वाले दस्तावेज़ों के लिए तैयार है।",
    labels: KD_LABELS,
    article: [
      ["यूनिकोड को कृतिदेव में कैसे बदलें", "बाएँ बॉक्स में यूनिकोड हिंदी पेस्ट करें; दाएँ बॉक्स में कृतिदेव टेक्स्ट आ जाएगा। उसे अपने दस्तावेज़ में कॉपी करें और Kruti Dev 010 फ़ॉन्ट लगाएँ — इस फ़ॉन्ट के बिना नतीजा अंग्रेज़ी अक्षरों जैसा दिखेगा, जो सामान्य है।"],
      ["कृतिदेव और यूनिकोड में क्या अंतर है?", "Kruti Dev 010 हिंदी अक्षरों को अंग्रेज़ी अक्षरों के कोड पर रखता है ('भारत' = Hkkjr), जबकि यूनिकोड हर डिवाइस और वेबसाइट पर एक जैसा दिखने वाला मानक है। पुराने दफ़्तरी दस्तावेज़, शपथ-पत्र और कई टाइपिंग टेस्ट अब भी कृतिदेव में होते हैं, इसलिए दोनों के बीच बदलने की ज़रूरत पड़ती है।"],
      ["सटीकता", "हर यूनिकोड से कृतिदेव नतीजे को वापस यूनिकोड में बदलकर जाँचा जाता है। हिंदी के बीच के अंग्रेज़ी अक्षर और _ + % जैसे चिह्न कृतिदेव में नहीं होते — इन्हें हाथ से जाँच लें।"],
    ],
    faq: [
      { q: "कृतिदेव नतीजा अंग्रेज़ी अक्षरों जैसा क्यों दिखता है?", a: "कृतिदेव हिंदी को अंग्रेज़ी अक्षरों के कोड पर रखता है। Word या किसी दूसरे प्रोग्राम में टेक्स्ट पर Kruti Dev 010 फ़ॉन्ट लगाते ही यह हिंदी में दिखने लगेगा।" },
      { q: "क्या मेरा टेक्स्ट कहीं अपलोड या सेव होता है?", a: "नहीं। बदलाव पूरी तरह आपके ब्राउज़र में होता है, टेक्स्ट आपके डिवाइस से बाहर नहीं जाता, और पेज एक बार खुलने के बाद इंटरनेट के बिना भी काम करता है।" },
    ],
  },
  "hindi-typing-test": {
    h1: "हिंदी टाइपिंग टेस्ट — कृतिदेव / रेमिंगटन",
    title: "हिंदी टाइपिंग टेस्ट ऑनलाइन – कृतिदेव और रेमिंगटन, मुफ़्त",
    desc: "कृतिदेव / रेमिंगटन लेआउट पर मुफ़्त ऑनलाइन हिंदी टाइपिंग टेस्ट, फ़ॉन्ट की ज़रूरत नहीं: 1, 2, 5 या 10 मिनट, नेट और ग्रॉस स्पीड, एक्यूरेसी और प्रति घंटा की-डिप्रेशन।",
    intro: "कृतिदेव / रेमिंगटन कीबोर्ड लेआउट पर हिंदी स्किल टेस्ट का अभ्यास करें। कुंजियाँ ठीक वैसे ही दबाएँ जैसे कृतिदेव में दबाते हैं — स्क्रीन पर टेक्स्ट यूनिकोड हिंदी में दिखेगा, इसलिए कोई फ़ॉन्ट इंस्टॉल करने की ज़रूरत नहीं।",
    labels: [
      ["<label>Language<select", "<label>भाषा<select"], [">Hindi — Kruti Dev / Remington<", ">हिंदी — कृतिदेव / रेमिंगटन<"], [">English<", ">अंग्रेज़ी<"],
      ["<label>Time<select", "<label>समय<select"], [">1 minute<", ">1 मिनट<"], [">2 minutes<", ">2 मिनट<"], [">5 minutes<", ">5 मिनट<"], [">10 minutes<", ">10 मिनट<"],
      ["<label>Passage<select", "<label>पैसेज<select"],
      ["Kruti Dev / Remington layout: type <code>Hkkjr</code> for भारत, <code>f</code> before the letter for ि (<code>fgUnh</code> = हिन्दी), <code>Z</code> after the syllable for र्, <code>]</code> for a comma and <code>A</code> for ।. Use a physical keyboard.",
        "कृतिदेव / रेमिंगटन लेआउट: भारत के लिए <code>Hkkjr</code> टाइप करें, ि की मात्रा के लिए अक्षर से पहले <code>f</code> (<code>fgUnh</code> = हिन्दी), र् के लिए अक्षर के बाद <code>Z</code>, कॉमा के लिए <code>]</code> और । के लिए <code>A</code>। फ़िज़िकल कीबोर्ड इस्तेमाल करें।"],
      [">Restart<", ">दोबारा शुरू करें<"], [">Finish now<", ">अभी खत्म करें<"],
      ['aria-label="Passage to type"', 'aria-label="टाइप करने वाला पैसेज"'], ['aria-label="Type the passage here"', 'aria-label="पैसेज यहाँ टाइप करें"'],
      ['placeholder="Start typing here — the timer starts with your first key"', 'placeholder="यहाँ टाइप करना शुरू करें — पहली कुंजी दबाते ही टाइमर चालू होगा"'],
      [">Net speed (WPM)<", ">नेट स्पीड (WPM)<"], [">Gross speed (WPM)<", ">ग्रॉस स्पीड (WPM)<"], [">Accuracy<", ">एक्यूरेसी<"], [">Key depressions / hour<", ">की-डिप्रेशन / घंटा<"],
      ['" words typed, "', '" शब्द टाइप किए, "'], ['" word" + (err === 1 ? "" : "s") + " wrong, missed or extra, "', '" शब्द गलत, छूटे या अतिरिक्त, "'],
      ['" keystrokes in "', '" कीस्ट्रोक, समय "'], ['" min.</p>"', '" मिनट।</p>"'],
      ["<b>Check these words:</b>", "<b>इन शब्दों को जाँचें:</b>"], [">Try again<", ">फिर से करें<"],
    ],
    article: [
      ["स्पीड कैसे गिनी जाती है", "टाइपिंग टेस्ट में स्पेस सहित पाँच की-डिप्रेशन को एक शब्द माना जाता है। ग्रॉस स्पीड = कुल कीस्ट्रोक ÷ 5, प्रति मिनट। नेट स्पीड में हर गलत, छूटे या अतिरिक्त शब्द के लिए एक शब्द प्रति मिनट घटाया जाता है, इसलिए शुद्धता उतनी ही ज़रूरी है जितनी स्पीड। डेटा एंट्री टेस्ट में प्रति घंटा की-डिप्रेशन (KDPH) देखी जाती है। यह टूल आपके शब्दों की तुलना पैसेज से शब्द-दर-शब्द करता है, इसलिए एक छूटा शब्द एक ही गलती गिना जाता है।"],
      ["सरकारी भर्ती में टाइपिंग टेस्ट", "SSC, हाई कोर्ट, राज्य कर्मचारी चयन बोर्ड और कई PSU में क्लर्क, असिस्टेंट, स्टेनोग्राफर और डेटा एंट्री पदों के लिए कंप्यूटर पर टाइपिंग स्किल टेस्ट होता है। आम मानक अंग्रेज़ी में 35 और हिंदी में 30 शब्द प्रति मिनट है — SSC इन्हें लगभग 10,500 और 9,000 की-डिप्रेशन प्रति घंटा मानता है। टेस्ट क्वालिफ़ाइंग होता है, पर नोटिफिकेशन में लिखी स्पीड, समय, फ़ॉन्ट और कीबोर्ड लेआउट पर ही — इसलिए उसी सेटअप में अभ्यास करें।"],
      ["कृतिदेव, रेमिंगटन और मंगल", "कृतिदेव रेमिंगटन (टाइपराइटर) लेआउट पर टाइप होने वाला हिंदी फ़ॉन्ट है, जो कई दफ़्तरों और कोर्ट के टाइपिंग टेस्ट में अब भी इस्तेमाल होता है। कंप्यूटर आधारित टेस्ट अक्सर मंगल फ़ॉन्ट में यूनिकोड हिंदी के साथ रेमिंगटन (GAIL) — जिसकी कुंजियाँ कृतिदेव जैसी ही हैं — या इनस्क्रिप्ट लेआउट इस्तेमाल करते हैं। यह टेस्ट कृतिदेव / रेमिंगटन कुंजियों पर चलता है।"],
      ["तेज़ टाइपिंग के तरीके", "उंगलियाँ होम रो पर रखें और दसों उंगलियों का इस्तेमाल करें; कीबोर्ड नहीं, स्क्रीन देखें; पहले शुद्धता पर ध्यान दें, स्पीड अपने-आप बढ़ेगी; और रोज़ 20–30 मिनट टाइमर के साथ अभ्यास करें। हफ़्ते में एक बार 10 मिनट का टेस्ट दें, ताकि पता चले कि असली स्किल टेस्ट जितनी देर तक आपकी स्पीड बनी रहती है या नहीं।"],
    ],
    faq: [
      { q: "क्या इस हिंदी टाइपिंग टेस्ट के लिए कृतिदेव फ़ॉन्ट चाहिए?", a: "नहीं। कुंजियाँ वैसे ही दबाएँ जैसे कृतिदेव में दबाते हैं; टेस्ट उन्हें बदलकर यूनिकोड हिंदी दिखाता है, इसलिए यह किसी भी कंप्यूटर पर चलता है।" },
      { q: "नेट स्पीड कैसे निकाली जाती है?", a: "नेट स्पीड = (कीस्ट्रोक ÷ 5 − गलत शब्द) ÷ मिनट। गलत लिखा, छूटा या अतिरिक्त शब्द एक गलत शब्द गिना जाता है।" },
      { q: "क्या यह टेस्ट मोबाइल फ़ोन पर चलता है?", a: "कंप्यूटर और फ़िज़िकल कीबोर्ड इस्तेमाल करें — स्किल टेस्ट उसी पर होता है। हिंदी कृतिदेव मोड के लिए फ़िज़िकल कीबोर्ड ज़रूरी है।" },
      { q: "SSC CHSL के लिए कितनी टाइपिंग स्पीड चाहिए?", a: "SSC CHSL में क्लर्क पदों के लिए अंग्रेज़ी में 35 या हिंदी में 30 शब्द प्रति मिनट और DEO पदों के लिए प्रति घंटा की-डिप्रेशन वाली डेटा एंट्री स्पीड रखी गई है। हर बार मौजूदा नोटिफिकेशन में स्पीड और नियम जाँचें।" },
    ],
  },
};
const HI_LABELS = [
  ["<b>Choose a photo</b> or drop it here", "<b>फोटो चुनें</b> या यहाँ खींचकर छोड़ें"], ["JPG, PNG or phone photo — it never leaves your device", "JPG, PNG या मोबाइल फोटो — आपके डिवाइस से बाहर नहीं जाती"],
  [">Preset<", ">प्रीसेट<"], ["Width (px)", "चौड़ाई (px)"], ["Height (px)", "ऊँचाई (px)"], ["Min KB", "न्यूनतम KB"], ["Max KB", "अधिकतम KB"], ["Crop to fit exactly", "सही साइज़ में क्रॉप करें"],
  ["Download JPG", "JPG डाउनलोड करें"], ["Photograph — ", "फोटो — "], ["Signature — ", "सिग्नेचर — "], ["Left thumb impression — ", "बाएँ अंगूठे का निशान — "], ["Handwritten declaration — ", "हस्तलिखित डिक्लेरेशन — "],
  ["Date of birth", "जन्मतिथि"], ["Age as on (cut-off date)", "इस तिथि पर आयु (कट-ऑफ)"], ["Minimum age", "न्यूनतम आयु"], ["Maximum age (General)", "अधिकतम आयु (सामान्य)"], [">Category<", ">श्रेणी<"],
  ["Annual gross salary / income (₹)", "सालाना कुल सैलरी / आय (₹)"], [">Age<", ">आयु<"], ["Salaried / pensioner (standard deduction)", "वेतनभोगी / पेंशनर (स्टैंडर्ड डिडक्शन)"],
  ["Old-regime deductions (ignored in new regime)", "पुरानी व्यवस्था के डिडक्शन (नई व्यवस्था में लागू नहीं)"],
  [" years, ", " वर्ष, "], [" months, ", " महीने, "], [" days</p>", " दिन</p>"], ["✓ Eligible", "✓ पात्र"], ["✗ Not eligible", "✗ पात्र नहीं"],
  [" for an age limit of ", " — आयु सीमा "], [" years (after relaxation) as on ", " वर्ष (छूट सहित), तिथि "], ["Eligible birth dates: ", "पात्र जन्मतिथियाँ: "], ["</b> to <b>", "</b> से <b>"],
  ["approx. in-hand / month", "लगभग इन-हैंड / माह"], ["<h3>New regime</h3>", "<h3>नई व्यवस्था</h3>"], ["<h3>Old regime</h3>", "<h3>पुरानी व्यवस्था</h3>"],
  ["Taxable income ", "टैक्सेबल आय "], [" per month", " प्रति माह"], ["Both regimes give the same tax.", "दोनों व्यवस्थाओं में टैक्स बराबर है।"],
  ['"The <b>"+better+" regime</b> saves you <b>"', '"<b>"+(better==="new"?"नई":"पुरानी")+" व्यवस्था</b> में सालाना बचत: <b>"'], ['"</b> a year."', '"</b>"'],
  [" ✓ within limits", " ✓ सीमा के अंदर"], ["Gross salary", "कुल सैलरी"], ["In-hand (before tax)", "इन-हैंड (टैक्स से पहले)"], ["Annual gross: ", "सालाना कुल: "],
  ["Pay level<", "पे लेवल<"], ["Basic pay (cell)", "बेसिक पे (सेल)"], ["City class (HRA)", "शहर श्रेणी (HRA)"], ["NPS / UPS deduction (10%)", "NPS / UPS कटौती (10%)"],
];

const HI_TOOL_SLUGS = [...Object.keys(HI_TOOLS), ...RETIRE.SLUGS];
const CAT_HI = { "Documents": "फोटो और दस्तावेज़", "Eligibility": "पात्रता", "Salary & Tax": "वेतन और टैक्स", "Pension & retirement": "पेंशन और रिटायरमेंट", "Exams": "परीक्षा", "Typing & Hindi fonts": "टाइपिंग और हिंदी फ़ॉन्ट" };
/** Every tool that has a Hindi page, in one shape: the translated ones above and the retirement calculators (retire.js). */
function hindiDefs(rates) {
  const defs = buildDefs(rates), esc = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const L = Object.entries(HI_TOOLS).map(([slug, H]) => {
    const d = defs.find((x) => x.slug === slug); if (!d) return null;
    let body = d.body; for (const [en, hi] of [...(H.labels || []), ...HI_LABELS]) body = body.split(en).join(hi);
    return { ...H, slug, cat: d.cat, body, article: H.article.map(([h, p]) => [h, esc(p)]) };
  }).filter(Boolean);
  return [...L, ...RETIRE.tools("hi", rates, MATRIX)];
}
function buildHindiTools(ctx) {
  const { head, foot, esc, SITE, breadcrumbLd, faqLd, rates, adSlot } = ctx, L = hindiDefs(rates), hub = `${SITE.url}/hi/tools/`;
  const card = (o) => `<li><a class="tool-card" href="/hi/tools/${o.slug}/"><b>${esc(o.h1)}</b><span>${esc(o.desc.slice(0, 100))}…</span></a></li>`;
  const alt = (path) => ({ alternates: [{ hreflang: "en", href: `${SITE.url}/${path}` }, { hreflang: "hi", href: `${SITE.url}/hi/${path}` }, { hreflang: "x-default", href: `${SITE.url}/${path}` }], langSwitch: `/${path}` });
  const pages = L.map((H) => {
    const canonical = `${hub}${H.slug}/`, others = L.filter((o) => o.slug !== H.slug).sort((a, b) => (b.cat === H.cat) - (a.cat === H.cat)).slice(0, 6);
    return { path: `hi/tools/${H.slug}/index.html`, url: canonical, date: H.date, html: head({ lang: "hi", title: `${H.title} | ${SITE.name}`.length <= 72 ? `${H.title} | ${SITE.name}` : H.title, desc: H.desc, canonical,
      ld: [breadcrumbLd([{ name: "होम", url: SITE.url + "/hi/" }, { name: "टूल्स", url: hub }, { name: H.h1, url: canonical }]),
        { "@context": "https://schema.org", "@type": "WebApplication", name: H.h1, url: canonical, inLanguage: "hi", applicationCategory: "UtilitiesApplication", operatingSystem: "Any", offers: { "@type": "Offer", price: "0", priceCurrency: "INR" } },
        faqLd(H.faq)], ...alt(`tools/${H.slug}/`) }) + `
<main class="wrap article" id="main">
  <p class="crumb"><a href="/hi/">होम</a> &nbsp;&rsaquo;&nbsp; <a href="/hi/tools/">टूल्स</a></p>
  <article>
    <h1>${esc(H.h1)}</h1>
    <p class="lede">${esc(H.intro)}</p>
    ${H.body}
    <div class="prose">${withToolAd(H.article.map(([h, p]) => `<h2 class="section-h">${esc(h)}</h2>${para(p)}`), adSlot, "hi-tool-result")}</div>
    <h2 class="section-h">अक्सर पूछे जाने वाले सवाल</h2><div class="faq">${H.faq.map((x) => `<details class="faq-item"><summary>${esc(x.q)}</summary><div class="faq-a">${esc(x.a)}</div></details>`).join("")}</div>
    <section class="related"><h2 class="section-h">और मुफ़्त टूल्स</h2><ul class="tool-list">${others.map(card).join("")}</ul><p class="backlink"><a href="/hi/tools/">सभी टूल्स &rarr;</a></p></section>
  </article>
</main>` + foot() };
  });
  const cats = [...new Set(L.map((o) => o.cat))], title = "मुफ़्त टूल्स: फोटो रिसाइज़, टाइपिंग टेस्ट, सैलरी और पेंशन कैलकुलेटर";
  pages.push({ path: "hi/tools/index.html", url: hub, html: head({ lang: "hi", title, desc: "सरकारी फॉर्म और नौकरी के काम के मुफ़्त टूल्स हिंदी में: फोटो-सिग्नेचर रिसाइज़र, कृतिदेव कन्वर्टर, हिंदी टाइपिंग टेस्ट, आयु, वेतन, पेंशन, ग्रेच्युटी और UPS-NPS कैलकुलेटर।", canonical: hub, ...alt("tools/"),
    ld: [breadcrumbLd([{ name: "होम", url: SITE.url + "/hi/" }, { name: "टूल्स", url: hub }]), { "@context": "https://schema.org", "@type": "CollectionPage", name: title, url: hub, inLanguage: "hi",
      mainEntity: { "@type": "ItemList", itemListElement: L.map((o, i) => ({ "@type": "ListItem", position: i + 1, url: `${hub}${o.slug}/`, name: o.h1 })) } }] }) + `
<main class="wrap" id="main">
  <p class="crumb"><a href="/hi/">होम</a> &nbsp;&rsaquo;&nbsp; टूल्स</p>
  <section class="cat-head">
    <p class="eyebrow">मुफ़्त &middot; बिना साइन-अप &middot; सब कुछ आपके ब्राउज़र में</p>
    <h1>सरकारी फॉर्म, परीक्षा और पेंशन के लिए मुफ़्त टूल्स</h1>
    <p class="lede">फोटो को सही KB में बदलें, टाइपिंग का अभ्यास करें, आयु और पात्रता जाँचें, और अपनी सैलरी, पेंशन या ग्रेच्युटी का हिसाब लगाएँ।</p>
  </section>
  ${cats.map((k) => `<h2 class="section-h">${CAT_HI[k] || k}</h2><ul class="tool-list">${L.filter((o) => o.cat === k).map(card).join("")}</ul>`).join("")}
</main>` + foot() });
  return pages;
}
module.exports.buildHindiTools = buildHindiTools;
module.exports.HI_TOOL_SLUGS = HI_TOOL_SLUGS;
module.exports.hindiDefs = hindiDefs;
