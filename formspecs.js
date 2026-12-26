"use strict";
/* What each form wants of a photo, signature, thumb impression or certificate: the facts behind
   /tools/<exam>-photo-signature-size/ (formtools.js builds the pages, src/imgkit.js makes the files).

   Every limit was typed from the official document named in `src`, read on the day in `on` (CHECKED unless given).
   Nothing here is an estimate: where a document gives no pixels, `out` is only the size our tool makes, and the page says so.
   When a new bulletin comes out: change the numbers, `src` and `on`, then run test/formtools.test.js. For the exams with a
   `site` this happens by itself: watch-forms.js reads that website every day and `applyWatch` below puts what it found on
   the page until the new document is typed in here.

   A file: { k: photo|sign|thumb|decl|doc, t: [en, hi], min, max (KB), px: [w,h] (named by the form), lo, hi (range the form
   accepts), cm: [w,h], dpi, out: [w,h] (what we make when the form names no pixels), file (name of the download), pdf: 1,
   strip: 1 (name and date printed at the bottom), face (share of the photo the head should fill, in %), say: [en, hi] (extra
   words in the limits table), n: [en, hi] (which documents, for certificates) }. */
const CHECKED = "2026-12-25";

const own = (o, size) => (o.px || o.cm || o.out ? {} : { out: size });   // the form names no size: this is only what our tool makes
const photo = (min, max, o = {}) => ({ k: "photo", t: ["Photo", "फोटो"], min, max, ...own(o, [413, 531]), file: "photo", ...o });
const sign = (min, max, o = {}) => ({ k: "sign", t: ["Signature", "हस्ताक्षर"], min, max, ...own(o, [560, 210]), file: "signature", ...o });
const cert = (min, max, n, o = {}) => ({ k: "doc", pdf: 1, t: ["Certificate PDF", "प्रमाणपत्र PDF"], min, max, n, file: "certificate", ...o });
const idJpg = (min, max, n, o = {}) => ({ k: "doc", t: ["ID proof", "पहचान पत्र"], min, max, n, out: [1000, 640], file: "id-proof", ...o });

/* The four files of the bank forms (IBPS, SBI, RBI): the same sizes in all three. */
const BANK = () => [
  photo(20, 50, { px: [200, 230], cm: [3.5, 4.5] }),
  sign(10, 20, { px: [140, 60], say: ["black ink, not in capitals", "काली स्याही, कैपिटल अक्षरों में नहीं"] }),
  { k: "thumb", t: ["Left thumb", "बायाँ अँगूठा"], min: 20, max: 50, px: [240, 240], cm: [3, 3], dpi: 200, file: "thumb" },
  { k: "decl", t: ["Declaration", "डिक्लेरेशन"], min: 50, max: 100, px: [800, 400], cm: [10, 5], dpi: 200, file: "declaration", say: ["handwritten in English, black ink", "हाथ से, अंग्रेज़ी में, काली स्याही"] },
];
const DECL = "I, _______ (Name of the candidate), hereby declare that all the information submitted by me in the application form is correct, true and valid. I will present the supporting documents as and when required.";

/* Sentences that several documents share. */
const S = {
  face80: ["Colour photo on a white background. The face, both ears included and without a mask, must fill 80% of the picture.", "सफ़ेद बैकग्राउंड पर रंगीन फोटो। चेहरा (दोनों कान सहित, बिना मास्क) फोटो के 80% हिस्से में दिखना चाहिए।"],
  face80bw: ["The photo can be in colour or black and white, on a white background. The face, both ears included and without a mask, must fill 80% of the picture.", "फोटो रंगीन या ब्लैक एंड व्हाइट हो सकती है, बैकग्राउंड सफ़ेद हो। चेहरा (दोनों कान सहित, बिना मास्क) फोटो के 80% हिस्से में दिखना चाहिए।"],
  live: ["You also take a live photo with the camera while filling in the form. If your computer has no webcam, scan the QR code on the screen and use your phone.", "फॉर्म भरते समय कैमरे से लाइव फोटो भी ली जाती है। कंप्यूटर में वेबकैम न हो, तो स्क्रीन पर दिए QR कोड को फ़ोन से स्कैन करके फोटो लें।"],
  legible: ["Every file must be clearly legible.", "हर फाइल साफ़ और पढ़ने लायक होनी चाहिए।"],
  ntaMail: ["Enter the certificate details exactly as printed on them; NTA checks the uploads later.", "प्रमाणपत्र की जानकारी ठीक वैसी ही भरें जैसी उस पर छपी है; NTA बाद में अपलोड की जाँच करता है।"],
  bankFace: ["Look straight at the camera, with even light and no shadows. Caps, hats and dark glasses are not accepted; religious headwear is, as long as it does not cover the face.", "कैमरे की ओर सीधा देखें, रोशनी बराबर हो और परछाईं न पड़े। टोपी और काला चश्मा मान्य नहीं है; धार्मिक पगड़ी या दुपट्टा चलेगा, बस चेहरा न ढके।"],
  noCaps: ["A signature in CAPITAL LETTERS is not accepted.", "कैपिटल अक्षरों में किया गया हस्ताक्षर मान्य नहीं है।"],
  sameSign: ["Sign the way you will sign in the exam hall: the two are compared.", "वैसे ही हस्ताक्षर करें जैसे परीक्षा केंद्र पर करेंगे: दोनों का मिलान होता है।"],
};

const SPECS = [
  /* ---------------- National Testing Agency ---------------- */
  {
    id: "neet", site: "https://neet.nta.nic.in/", slug: "neet-photo-signature-size", g: "entrance", name: ["NEET UG", "NEET UG"], org: "National Testing Agency",
    title: ["NEET 2027 Photo and Signature Size in KB (Official)", "NEET 2027 फोटो और सिग्नेचर साइज़ (KB में)"],
    h1: ["NEET UG photo, signature and thumb impression size", "NEET UG फोटो, हस्ताक्षर और अँगूठे के निशान का साइज़"],
    src: { u: "https://cdnbbsr.s3waas.gov.in/s37bc1ec1d9c3426357e69acd5bf320061/uploads/2026/02/202602231394640855.pdf", n: ["NEET (UG) 2026 Information Bulletin, pages 15–16", "NEET (UG) 2026 सूचना बुलेटिन, पेज 15–16"], d: "2026-02-23" },
    next: ["These are the limits of the 2026 bulletin. NTA's website gives February 2027 for the NEET (UG) 2027 bulletin.", "ये 2026 के बुलेटिन की सीमाएँ हैं। NTA की वेबसाइट के अनुसार NEET (UG) 2027 का बुलेटिन फरवरी 2027 में आएगा।"], nextTill: "2027-02-28", later: ["These are the limits of the 2026 bulletin. Compare them with the 2027 bulletin on the NTA website before you upload.", "ये 2026 के बुलेटिन की सीमाएँ हैं। अपलोड करने से पहले NTA की वेबसाइट पर 2027 के बुलेटिन से मिला लें।"],
    files: [
      photo(10, 200, { face: 80 }), sign(10, 100),
      { k: "thumb", t: ["Fingers and thumbs", "उँगलियाँ और अँगूठे"], min: 10, max: 200, out: [900, 600], file: "fingers-thumbs", say: ["left and right hand", "बायाँ और दायाँ हाथ"] },
      cert(50, 300, ["Class 10 certificate, Class 10 marksheet, category certificate, PwD/UDID certificate, address proof, NRI/OCI papers", "10वीं का प्रमाणपत्र, 10वीं की मार्कशीट, श्रेणी प्रमाणपत्र, PwD/UDID प्रमाणपत्र, पते का प्रमाण, NRI/OCI दस्तावेज़"]),
      idJpg(10, 200, ["only if you verify your identity without Aadhaar or DigiLocker", "केवल तब, जब पहचान आधार या DigiLocker से न की गई हो"]),
    ],
    rules: [
      S.face80bw,
      ["Take a new photo: the 2026 bulletin accepted only photos taken after 1 January 2026.", "नई फोटो खिंचवाएँ: 2026 के बुलेटिन में केवल 1 जनवरी 2026 के बाद की फोटो मान्य थी।"],
      ["Spectacles are allowed only if you wear them regularly. Polaroid and computer-generated photos are not accepted.", "चश्मा तभी, जब आप उसे रोज़ पहनते हों। पोलरॉइड और कंप्यूटर से बनाई गई फोटो मान्य नहीं है।"],
      S.live,
      ["Check the photo, signature and finger impressions before you submit: the bulletin gives no chance to correct them.", "जमा करने से पहले फोटो, हस्ताक्षर और उँगलियों के निशान जाँच लें: बुलेटिन के अनुसार इन्हें बाद में बदलने का मौका नहीं मिलता।"],
      ["Keep prints of the same photo: 6 to 8 passport size and 4 to 6 postcard size (4×6 inch), white background.", "उसी फोटो के प्रिंट संभालकर रखें: 6 से 8 पासपोर्ट साइज़ और 4 से 6 पोस्टकार्ड साइज़ (4×6 इंच), सफ़ेद बैकग्राउंड।"],
    ],
    faq: [
      ["Do I need a postcard-size photo for the NEET form?", "Not for the upload: the 2026 bulletin asks only for the passport-size photo in the form. It asks you to keep 4 to 6 postcard-size (4×6 inch) prints for later, because one goes on the paper you take to the exam centre.", "क्या NEET फॉर्म में पोस्टकार्ड साइज़ फोटो अपलोड करनी होती है?", "नहीं, 2026 के बुलेटिन के अनुसार फॉर्म में केवल पासपोर्ट साइज़ फोटो अपलोड होती है। पोस्टकार्ड साइज़ (4×6 इंच) के 4 से 6 प्रिंट बाद के लिए रखने को कहा गया है।"],
      ["How do I upload the finger and thumb impressions for NEET?", "Press all fingers and the thumb of both hands on plain white paper with a blue or black ink pad, scan or photograph the sheet in good light, and save it as a JPG between 10 and 200 KB. The third tab of the tool above does the cropping and the KB.", "NEET में उँगलियों और अँगूठे के निशान कैसे अपलोड करें?", "सफ़ेद कागज़ पर इंक पैड से दोनों हाथों की उँगलियों और अँगूठों के निशान लगाएँ, अच्छी रोशनी में स्कैन करें या फोटो लें और 10 से 200 KB के बीच JPG बनाएँ। ऊपर टूल का तीसरा टैब क्रॉप और KB दोनों ठीक कर देता है।"],
    ],
  },
  {
    id: "jee-main", site: "https://jeemain.nta.nic.in/", slug: "jee-main-photo-signature-size", g: "entrance", name: ["JEE Main", "JEE Main"], org: "National Testing Agency",
    title: ["JEE Main 2027 Photo and Signature Size in KB (Official)", "JEE Main 2027 फोटो और सिग्नेचर साइज़ (KB में)"],
    h1: ["JEE Main 2027 photo, signature and certificate size", "JEE Main 2027 फोटो, हस्ताक्षर और प्रमाणपत्र का साइज़"],
    src: { u: "https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2026/10/202610241890224107.pdf", n: ["JEE (Main) 2027 Information Bulletin, page 8", "JEE (Main) 2027 सूचना बुलेटिन, पेज 8"], d: "2026-10-24" },
    files: [photo(10, 200, { face: 80 }), sign(10, 100), cert(50, 300, ["Class 10 certificate or marksheet, UDID/disability certificate, certificate of physical limitation to write, non-Indian passport", "10वीं का प्रमाणपत्र या मार्कशीट, UDID/दिव्यांगता प्रमाणपत्र, लिखने में शारीरिक सीमा का प्रमाणपत्र, गैर-भारतीय पासपोर्ट"])],
    rules: [S.face80, S.live, ["For the live photo, sit in front of a white background in good light.", "लाइव फोटो के लिए सफ़ेद बैकग्राउंड के सामने अच्छी रोशनी में बैठें।"], S.legible, ["The Class 10 certificate or marksheet goes up as a PDF, not as a photo.", "10वीं का प्रमाणपत्र या मार्कशीट फोटो नहीं, PDF के रूप में अपलोड होती है।"]],
    faq: [
      ["Is the signature limit the same for JEE Main and CUET?", "No. JEE Main and NEET allow a signature of up to 100 KB, CUET (UG), CUET (PG), UGC NET and CSIR NET only up to 50 KB. A signature of 10 to 50 KB is accepted by all of them.", "क्या JEE Main और CUET में हस्ताक्षर की सीमा एक ही है?", "नहीं। JEE Main और NEET में हस्ताक्षर 100 KB तक चलता है, जबकि CUET (UG), CUET (PG), UGC NET और CSIR NET में केवल 50 KB तक। 10 से 50 KB का हस्ताक्षर सबमें चल जाता है।"],
    ],
  },
  {
    id: "cuet-ug", site: "https://cuet.nta.nic.in/", slug: "cuet-photo-signature-size", g: "entrance", name: ["CUET UG", "CUET UG"], org: "National Testing Agency",
    title: ["CUET 2027 Photo and Signature Size in KB (Official)", "CUET 2027 फोटो और सिग्नेचर साइज़ (KB में)"],
    h1: ["CUET UG photo and signature size", "CUET UG फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://cdnbbsr.s3waas.gov.in/s3d1a21da7bca4abff8b0b61b87597de73/uploads/2026/01/202601031633478370.pdf", n: ["CUET (UG) 2026 Information Bulletin, pages 8–9", "CUET (UG) 2026 सूचना बुलेटिन, पेज 8–9"], d: "2026-01-03" },
    next: ["These are the limits of the 2026 bulletin. The CUET (PG) 2027 bulletin of 21 December 2026 has the same limits, and NTA's website expects CUET (UG) 2027 registration in February and March 2027.", "ये 2026 के बुलेटिन की सीमाएँ हैं। 21 दिसंबर 2026 के CUET (PG) 2027 बुलेटिन में भी यही सीमाएँ हैं, और NTA की वेबसाइट के अनुसार CUET (UG) 2027 का रजिस्ट्रेशन फरवरी-मार्च 2027 में होगा।"], nextTill: "2027-03-15", later: ["These are the limits of the 2026 bulletin; the CUET (PG) 2027 bulletin has the same ones. Compare them with the CUET (UG) 2027 bulletin on the NTA website before you upload.", "ये 2026 के बुलेटिन की सीमाएँ हैं; CUET (PG) 2027 के बुलेटिन में भी यही हैं। अपलोड करने से पहले NTA की वेबसाइट पर CUET (UG) 2027 के बुलेटिन से मिला लें।"],
    files: [photo(10, 200, { face: 80 }), sign(10, 50), cert(50, 300, ["UDID/disability certificate", "UDID/दिव्यांगता प्रमाणपत्र"]), idJpg(10, 200, ["only if you verify your identity without Aadhaar or DigiLocker", "केवल तब, जब पहचान आधार या DigiLocker से न की गई हो"])],
    rules: [S.face80, S.live, ["For the live photo, a light-coloured background and good light are enough; the face still has to fill 80% of the picture.", "लाइव फोटो के लिए हल्के रंग का बैकग्राउंड और अच्छी रोशनी काफ़ी है; चेहरा फिर भी 80% हिस्से में दिखना चाहिए।"], S.legible],
    faq: [],
  },
  {
    id: "cuet-pg", slug: "cuet-pg-photo-signature-size", g: "entrance", name: ["CUET PG", "CUET PG"], org: "National Testing Agency",
    title: ["CUET PG 2027 Photo and Signature Size in KB (Official)", "CUET PG 2027 फोटो और सिग्नेचर साइज़ (KB में)"],
    h1: ["CUET PG 2027 photo and signature size", "CUET PG 2027 फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://nta.gov.in/cms/uploads/Information_Bulletion_of_CUET_PG_2027_e9d18801d9.pdf", n: ["CUET (PG) 2027 Information Bulletin, page 5", "CUET (PG) 2027 सूचना बुलेटिन, पेज 5"], d: "2026-12-21" },
    on: "2026-12-26",
    open: { till: "2027-01-18", t: ["The CUET (PG) 2027 form is open until 11 January 2027. With a late fee of ₹500 you can apply from 12 to 15 January, and corrections are planned for 16 to 18 January.", "CUET (PG) 2027 का फॉर्म 11 जनवरी 2027 तक खुला है। ₹500 लेट फीस के साथ 12 से 15 जनवरी तक आवेदन कर सकते हैं, और सुधार 16 से 18 जनवरी तक होंगे।"], u: "https://nta.ac.in/Download/Notice/Notice_20261221224400.pdf" },
    files: [photo(10, 200, { face: 80 }), sign(10, 50), cert(50, 300, ["UDID/disability certificate, certificate of physical limitation to write", "UDID/दिव्यांगता प्रमाणपत्र, लिखने में शारीरिक सीमा का प्रमाणपत्र"])],
    rules: [S.face80, S.live, ["Only certain fields can be corrected in the correction window, and nothing after it closes. The 2026 bulletin said a blurred photo or signature leads to rejection.", "सुधार की अवधि में केवल कुछ जानकारी बदली जा सकती है, उसके बाद कुछ नहीं। 2026 के बुलेटिन में लिखा था कि धुंधली फोटो या हस्ताक्षर पर फॉर्म रद्द हो जाता है।"], ["Upload only your own photo, signature and certificates, each in its own place.", "केवल अपनी फोटो, हस्ताक्षर और प्रमाणपत्र अपलोड करें, हर फाइल अपनी जगह पर।"]],
    faq: [
      ["What is the last date to fill in the CUET PG 2027 form?", "11 January 2027 (11:50 PM). NTA's notice of 21 December 2026 also allows late applications from 12 to 15 January with a late fee of ₹500. The exam starts on 2 March 2027.", "CUET PG 2027 फॉर्म की आखिरी तारीख क्या है?", "11 जनवरी 2027 (रात 11:50 बजे)। NTA के 21 दिसंबर 2026 के नोटिस के अनुसार ₹500 लेट फीस के साथ 12 से 15 जनवरी तक भी आवेदन हो सकता है। परीक्षा 2 मार्च 2027 से शुरू होगी।"],
    ],
  },
  {
    id: "ugc-net", site: "https://ugcnet.nta.nic.in/information-bulletin/", siteRe: /bulletin/i, slug: "ugc-net-photo-signature-size", g: "entrance", name: ["UGC NET", "UGC NET"], org: "National Testing Agency",
    title: ["UGC NET Photo and Signature Size in KB (Official Limits)", "UGC NET फोटो और सिग्नेचर साइज़ (KB में)"],
    h1: ["UGC NET photo and signature size", "UGC NET फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://cdnbbsr.s3waas.gov.in/s301eee509ee2f68dc6014898c309e86bf/uploads/2026/10/20261016860019603.pdf", n: ["UGC NET December 2026 Information Bulletin", "UGC NET दिसंबर 2026 सूचना बुलेटिन"], d: "2026-10-16" },
    files: [photo(10, 200, { face: 80 }), sign(10, 50), cert(50, 300, ["UDID/disability certificate", "UDID/दिव्यांगता प्रमाणपत्र"])],
    rules: [S.face80bw, S.live, S.legible],
    faq: [["Can I use the same photo for UGC NET and CSIR NET?", "Yes, if it is recent: both bulletins ask for a JPG of 10 to 200 KB on a white background with 80% face, and a signature of 10 to 50 KB.", "क्या UGC NET और CSIR NET में एक ही फोटो चल सकती है?", "हाँ, अगर फोटो हाल की है: दोनों बुलेटिन में 80% चेहरे वाली, सफ़ेद बैकग्राउंड की 10 से 200 KB की JPG और 10 से 50 KB का हस्ताक्षर माँगा गया है।"]],
  },
  {
    id: "csir-net", site: "https://csirnet.nta.nic.in/", slug: "csir-net-photo-signature-size", g: "entrance", name: ["CSIR NET", "CSIR NET"], org: "National Testing Agency",
    title: ["CSIR NET Photo and Signature Size in KB (Official Limits)", "CSIR NET फोटो और सिग्नेचर साइज़ (KB में)"],
    h1: ["CSIR NET photo, signature and ID proof size", "CSIR NET फोटो, हस्ताक्षर और पहचान पत्र का साइज़"],
    src: { u: "https://cdnbbsr.s3waas.gov.in/s3efdf562ce2fb0ad460fd8e9d33e57f57/uploads/2026/10/202610071407707951.pdf", n: ["Joint CSIR-UGC NET December 2026 Information Bulletin", "संयुक्त CSIR-UGC NET दिसंबर 2026 सूचना बुलेटिन"], d: "2026-10-07" },
    files: [photo(10, 200, { face: 80 }), sign(10, 50), cert(50, 300, ["UDID/disability certificate", "UDID/दिव्यांगता प्रमाणपत्र"]), idJpg(10, 200, ["only if you verify your identity without Aadhaar or DigiLocker", "केवल तब, जब पहचान आधार या DigiLocker से न की गई हो"])],
    rules: [S.face80, S.live, S.legible],
    faq: [],
  },
  {
    id: "cmat", site: "https://cmat.nta.nic.in/", slug: "cmat-photo-signature-size", g: "entrance", name: ["CMAT", "CMAT"], org: "National Testing Agency",
    title: ["CMAT 2027 Photo and Signature Size in KB (Official)", "CMAT 2027 फोटो और सिग्नेचर साइज़ (KB में)"],
    h1: ["CMAT 2027 photo and signature size", "CMAT 2027 फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://cdnbbsr.s3waas.gov.in/s3a381c2c35c9157f6b67fd07d5a200ae1/uploads/2026/11/202611251159357847.pdf", n: ["CMAT 2027 Information Bulletin", "CMAT 2027 सूचना बुलेटिन"], d: "2026-11-25" },
    files: [photo(10, 200, { face: 80 }), sign(10, 50), cert(50, 300, ["UDID/disability certificate, certificate of physical limitation to write", "UDID/दिव्यांगता प्रमाणपत्र, लिखने में शारीरिक सीमा का प्रमाणपत्र"])],
    rules: [S.face80, S.live, S.legible],
    faq: [],
  },
  {
    id: "neet-pg", slug: "neet-pg-photo-signature-size", g: "entrance", name: ["NEET PG and other NBEMS exams", "NEET PG और NBEMS की दूसरी परीक्षाएँ"], short: ["NEET PG", "NEET PG"], org: "National Board of Examinations in Medical Sciences",
    title: ["NEET PG Photo, Signature and Thumb Size (NBEMS Rules)", "NEET PG फोटो, सिग्नेचर और अँगूठे का साइज़ (NBEMS)"],
    h1: ["NEET PG photo, signature and thumb impression size", "NEET PG फोटो, हस्ताक्षर और अँगूठे के निशान का साइज़"],
    src: { u: "https://nbe.edu.in/IB/Image%20Upload%20Instructions.pdf", n: ["NBEMS Image Upload Instructions", "NBEMS के इमेज अपलोड निर्देश"], d: "" },
    also: { u: "https://nbe.edu.in/IB/NEET-MDS%202026%20Information%20Bulletin_v1_VG%2011.03.2026.pdf", n: ["NEET-MDS 2026 Information Bulletin (same rules)", "NEET-MDS 2026 सूचना बुलेटिन (यही नियम)"] },
    files: [
      photo(0, 80, { face: 75 }),
      sign(20, 80, { cm: [3.5, 1.5], dpi: 200, lims: ["less than 80 KB when scanned, 20 to 100 KB when photographed", "स्कैन करने पर 80 KB से कम, कैमरे से लेने पर 20 से 100 KB"] }),
      { k: "thumb", t: ["Left thumb", "बायाँ अँगूठा"], min: 0, max: 80, cm: [3.5, 1.5], dpi: 200, file: "thumb" },
    ],
    rules: [
      ["Photo not older than 3 months, in colour, on a white background, with nothing else in the picture. The face should fill 70 to 80% of the frame.", "फोटो 3 महीने से पुरानी न हो, रंगीन हो, बैकग्राउंड सफ़ेद हो और उसमें कोई दूसरी चीज़ न दिखे। चेहरा फ्रेम के 70 से 80% हिस्से में हो।"],
      ["Full face, ears, neck and shoulders from the front, eyes open, mouth closed, no smile. No selfie and no spectacles.", "सामने से पूरा चेहरा, कान, गर्दन और कंधे दिखें, आँखें खुली हों, मुस्कान न हो। सेल्फी और चश्मा मान्य नहीं है।"],
      ["Digital enhancement and retouching are not permitted. Cropping and making the file smaller are part of the NBEMS instructions; filters are not.", "फोटो को सजाना या रीटच करना मना है। क्रॉप करना और फाइल छोटी करना NBEMS के निर्देशों में है; फ़िल्टर लगाना नहीं।"],
      ["Draw a box of 3.5 cm × 1.5 cm on unlined white paper and sign inside it with a blue or black pen. Full signature, not initials.", "बिना लाइन वाले सफ़ेद कागज़ पर 3.5 सेमी × 1.5 सेमी का बॉक्स बनाएँ और उसके अंदर नीले या काले पेन से हस्ताक्षर करें। पूरा हस्ताक्षर, केवल इनिशियल नहीं।"],
      ["Take the left thumb impression in a box of the same size with a fresh blue or black ink pad. Press lightly; it must not be smudged.", "उतने ही बड़े बॉक्स में नीले या काले इंक पैड से बाएँ अँगूठे का निशान लगाएँ। हल्का दबाएँ, निशान फैला हुआ न हो।"],
      ["NBEMS also takes a live photo in the form.", "NBEMS फॉर्म में लाइव फोटो भी लेता है।"],
    ],
    faq: [["Can I wear spectacles in the NEET PG photo?", "No. The NBEMS image instructions ask for a photo without spectacles, with eyes open and looking at the camera.", "क्या NEET PG की फोटो में चश्मा पहन सकते हैं?", "नहीं। NBEMS के निर्देशों में बिना चश्मे की फोटो माँगी गई है, आँखें खुली हों और कैमरे की ओर देखें।"]],
  },
  {
    id: "gate", slug: "gate-photo-signature-size", g: "entrance", name: ["GATE", "GATE"], org: "IIT Madras (GATE 2027)",
    title: ["GATE 2027 Photo and Signature Size (Pixels and KB)", "GATE 2027 फोटो और सिग्नेचर साइज़ (पिक्सल और KB)"],
    h1: ["GATE 2027 photo and signature size", "GATE 2027 फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://gate2027.iitm.ac.in/photograph_and_signature", n: ["GATE 2027 website, Photograph and Signature", "GATE 2027 वेबसाइट, Photograph and Signature"], d: "" },
    files: [
      photo(5, 600, { out: [480, 617], lo: [200, 260], hi: [530, 690], cm: [3.5, 4.5], face: 65 }),
      sign(3, 300, { out: [560, 170], lo: [250, 80], hi: [580, 180], say: ["height to width between 1:2.75 and 1:3.75", "ऊँचाई और चौड़ाई का अनुपात 1:2.75 से 1:3.75"] }),
      cert(5, 600, ["SC/ST or PwD certificate; the size on the form decides", "SC/ST या PwD प्रमाणपत्र; फॉर्म पर लिखा साइज़ मान्य है"], { skip: 1 }),
    ],
    rules: [
      ["White background, looking straight into the camera. The face should cover 60 to 70% of the photo.", "सफ़ेद बैकग्राउंड, सीधे कैमरे की ओर देखें। चेहरा फोटो के 60 से 70% हिस्से में हो।"],
      ["The website shows as not acceptable: blurred photo, glare on spectacles, mask, cap, other people or objects behind you.", "वेबसाइट के अनुसार ये मान्य नहीं हैं: धुंधली फोटो, चश्मे पर चमक, मास्क, टोपी, पीछे दूसरे लोग या चीज़ें।"],
      ["Sign in black or dark blue ink. The signature must fill 70 to 80% of the picture after cropping.", "काली या गहरी नीली स्याही से हस्ताक्षर करें। क्रॉप करने के बाद हस्ताक्षर फोटो के 70 से 80% हिस्से में हो।"],
      ["Not allowed: signature in ALL CAPITALS, initials only, a digital signature, or a dark background.", "मान्य नहीं: पूरे कैपिटल अक्षरों में हस्ताक्षर, केवल इनिशियल, डिजिटल सिग्नेचर या गहरा बैकग्राउंड।"],
    ],
    faq: [["What is the pixel size of the GATE signature?", "Between 250×80 and 580×180 pixels, with a height-to-width ratio between 1:2.75 and 1:3.75. The tool above makes 560×170 pixels, which fits both.", "GATE के हस्ताक्षर का पिक्सल साइज़ क्या है?", "250×80 से 580×180 पिक्सल के बीच, और ऊँचाई-चौड़ाई का अनुपात 1:2.75 से 1:3.75। ऊपर का टूल 560×170 पिक्सल बनाता है, जो दोनों शर्तें पूरी करता है।"]],
  },
  {
    id: "wbjee", site: "https://wbjeeb.nic.in/wbjee/", siteRe: /information bulletin of wbjee/i, slug: "wbjee-photo-signature-size", g: "entrance", name: ["WBJEE", "WBJEE"], org: "West Bengal Joint Entrance Examinations Board",
    title: ["WBJEE 2027 Photo and Signature Size in KB (Official)", "WBJEE 2027 फोटो और सिग्नेचर साइज़ (KB में)"],
    h1: ["WBJEE photo and signature size", "WBJEE फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://cdnbbsr.s3waas.gov.in/s3d2a27e83d429f0dcae6b937cf440aeb1/uploads/2026/03/202603101506582412.pdf", n: ["WBJEE 2026 Information Bulletin, section 8.3", "WBJEE 2026 सूचना बुलेटिन, सेक्शन 8.3"], d: "2026-03-10" },
    next: ["These are the limits of the 2026 bulletin, the latest one we could read. The 2024 bulletin had the same limits.", "ये 2026 के बुलेटिन की सीमाएँ हैं, जो सबसे नया बुलेटिन है जो हम पढ़ सके। 2024 के बुलेटिन में भी यही सीमाएँ थीं।"],
    files: [photo(10, 200), sign(4, 30)],
    rules: [["The photo must be recent and in colour.", "फोटो हाल की और रंगीन हो।"], ["Photo and signature are uploaded together in one go, so have both files ready.", "फोटो और हस्ताक्षर एक साथ अपलोड होते हैं, इसलिए दोनों फाइलें पहले से तैयार रखें।"]],
    faq: [],
  },
  {
    id: "mht-cet", slug: "mht-cet-photo-signature-size", g: "entrance", name: ["Maharashtra CET (MHT CET, LLB, B.Ed)", "महाराष्ट्र CET (MHT CET, LLB, B.Ed)"], short: ["MHT CET", "MHT CET"], org: "State CET Cell, Maharashtra",
    title: ["MHT CET Photo and Signature Size: Pixels and KB", "MHT CET फोटो और सिग्नेचर साइज़: पिक्सल और KB"],
    h1: ["Maharashtra CET photo and signature size", "महाराष्ट्र CET फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://cetcell.mahacet.org/wp-content/uploads/2023/12/CET-IB-3-Years-LLB-_2026.pdf", n: ["State CET Cell, LL.B. (3 years) CET 2026 brochure, page 16", "स्टेट CET सेल, LL.B. (3 वर्ष) CET 2026 ब्रोशर, पेज 16"], d: "" },
    also: { u: "https://cetcell.mahacet.org/wp-content/uploads/2023/12/DPN-CET-2026-brochure-1.pdf", n: ["DPN CET 2026 brochure (same limits)", "DPN CET 2026 ब्रोशर (यही सीमाएँ)"] },
    next: ["The CET Cell prints these limits in its 2026 brochures for several exams. We have not seen the MHT CET 2027 brochure yet: compare with it before you upload.", "CET सेल ने कई परीक्षाओं के 2026 ब्रोशर में यही सीमाएँ दी हैं। MHT CET 2027 का ब्रोशर हमने अभी नहीं देखा है: अपलोड करने से पहले उससे मिला लें।"],
    files: [photo(20, 50, { px: [200, 230] }), sign(10, 20, { px: [140, 60], say: ["black ink, not in capitals", "काली स्याही, कैपिटल अक्षरों में नहीं"] })],
    rules: [S.bankFace, ["The whole head must be visible, from the top of the hair to the bottom of the chin.", "पूरा सिर दिखना चाहिए, बालों के ऊपर से ठोड़ी के नीचे तक।"], S.noCaps, ["The signature is printed on the hall ticket and compared at the exam; a mismatch can disqualify you.", "यही हस्ताक्षर हॉल टिकट पर छपता है और परीक्षा में मिलाया जाता है; न मिलने पर उम्मीदवारी रद्द हो सकती है।"], ["Scan at 200 DPI or more, in true colour.", "कम से कम 200 DPI पर, ट्रू कलर में स्कैन करें।"]],
    faq: [],
  },
  {
    id: "keam", slug: "keam-photo-signature-size", g: "entrance", name: ["KEAM", "KEAM"], org: "Commissioner for Entrance Examinations, Kerala",
    title: ["KEAM 2027 Photo and Signature Size (Pixels and KB)", "KEAM 2027 फोटो और सिग्नेचर साइज़ (पिक्सल और KB)"],
    h1: ["KEAM photo and signature size", "KEAM फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://cee.kerala.gov.in/keamonline2026/pdf/howtoupload.pdf", n: ["CEE Kerala, KEAM 2026 guidelines for uploading photograph and signature", "CEE केरल, KEAM 2026 फोटो और हस्ताक्षर अपलोड निर्देश"], d: "" },
    next: ["These are the 2026 rules, the latest ones. We will compare them with the 2027 prospectus when it is out.", "ये 2026 के नियम हैं, जो सबसे नए हैं। 2027 का प्रॉस्पेक्टस आने पर हम इन्हें फिर मिलाएँगे।"],
    files: [photo(1, 100, { px: [150, 200] }), sign(4, 100, { px: [150, 100], lims: ["1 to 100 KB (other 2026 CEE forms say 4 to 100 KB)", "1 से 100 KB (CEE के दूसरे 2026 फॉर्म में 4 से 100 KB)"] })],
    rules: [
      ["Light background, preferably white. Full face and shoulders from the front.", "हल्का बैकग्राउंड, सफ़ेद हो तो बेहतर। सामने से पूरा चेहरा और कंधे दिखें।"],
      ["A photo with mask, cap or dark glasses is rejected. The guidelines also refuse photos taken with a mobile phone or tablet: use a studio photo.", "मास्क, टोपी या काले चश्मे वाली फोटो रद्द होती है। निर्देशों के अनुसार मोबाइल या टैबलेट से ली गई फोटो भी मान्य नहीं है: स्टूडियो की फोटो लगाएँ।"],
      ["Sign on plain white paper with black or blue ink, scan it and crop around the signature. Do not upload the whole sheet.", "सादे सफ़ेद कागज़ पर काली या नीली स्याही से हस्ताक्षर करें, स्कैन करें और हस्ताक्षर के आसपास क्रॉप करें। पूरा कागज़ अपलोड न करें।"],
      ["The images cannot be changed once that step of the form is finished.", "फॉर्म का यह चरण पूरा होने के बाद फोटो और हस्ताक्षर बदले नहीं जा सकते।"],
    ],
    faq: [],
  },

  /* ---------------- central recruitment ---------------- */
  {
    id: "upsc", slug: "upsc-photo-signature-size", g: "central", name: ["UPSC", "UPSC"], org: "Union Public Service Commission", orgs: /union public service|^upsc\b/i, need: /exam|\b(nda|cds|cse|ese|ies|iss|capf|cms|ifos)\b|civil service|engineering service|geo-?scientist|medical service|forest service/i,
    title: ["UPSC Photo and Triple Signature Size in KB and Pixels", "UPSC फोटो और तीन हस्ताक्षर का साइज़ (KB, पिक्सल)"],
    h1: ["UPSC photo and triple signature size", "UPSC फोटो और तीन हस्ताक्षर (ट्रिपल सिग्नेचर) का साइज़"],
    src: { u: "https://upsconline.nic.in/caf/assets/PDF/instruction-photo-signature-upload-upsc.pdf", n: ["UPSC, Instructions for uploading the photo and signature", "UPSC, फोटो और हस्ताक्षर अपलोड करने के निर्देश"], d: "" },
    also: { u: "https://upsconline.nic.in/caf/assets/PDF/Instructions%20for%20uploading%20documents-new-2.pdf", n: ["UPSC, Instructions for uploading documents (file names)", "UPSC, दस्तावेज़ अपलोड करने के निर्देश (फाइल के नाम)"] },
    files: [
      photo(20, 200, { out: [700, 900], lo: [550, 550], hi: [1000, 1000], face: 75, say: ["file name: photo.jpg", "फाइल का नाम: photo.jpg"] }),
      sign(20, 100, { px: [500, 500], lo: [350, 350], hi: [500, 500], pick: ["Choose the photo of your three signatures", "तीनों हस्ताक्षर वाली फोटो चुनें"], t: ["Triple signature", "तीन हस्ताक्षर"], say: ["three signatures, one below the other; file name: signature.jpg", "तीन हस्ताक्षर, एक के नीचे एक; फाइल का नाम: signature.jpg"] }),
      cert(50, 300, ["Matriculation certificate, caste certificate, disability certificate and others", "मैट्रिक प्रमाणपत्र, जाति प्रमाणपत्र, दिव्यांगता प्रमाणपत्र आदि"], { file: "board_certificate" }),
      idJpg(20, 200, ["file name: id_card.jpg", "फाइल का नाम: id_card.jpg"], { file: "id_card" }),
    ],
    rules: [
      ["The face must cover at least three quarters (75%) of the photo, straight to the camera, with both ear lobes visible.", "चेहरा फोटो के कम से कम तीन-चौथाई (75%) हिस्से में हो, सीधा कैमरे की ओर, और दोनों कान दिखें।"],
      ["Plain white background, colour photo, no shadows, no dark glasses, no uniform. Do not sign on the photo.", "सादा सफ़ेद बैकग्राउंड, रंगीन फोटो, परछाईं नहीं, काला चश्मा नहीं, वर्दी नहीं। फोटो पर हस्ताक्षर न करें।"],
      ["Sign three times, one below the other with some space between, in black ink on plain white paper, and scan all three in one picture. Files with fewer or more signatures are rejected.", "सादे सफ़ेद कागज़ पर काली स्याही से तीन बार हस्ताक्षर करें, एक के नीचे एक, थोड़ी जगह छोड़कर, और तीनों को एक ही फोटो में स्कैन करें। कम या ज़्यादा हस्ताक्षर वाली फाइल रद्द होती है।"],
      ["Use the exact file names: photo, signature, id_card, board_certificate, caste_certificate, disability_certificate. UPSC says a document with any other name is not uploaded.", "फाइल के नाम ठीक यही रखें: photo, signature, id_card, board_certificate, caste_certificate, disability_certificate। UPSC के अनुसार दूसरे नाम की फाइल अपलोड नहीं होती।"],
      ["A live photo is compulsory and is compared with the uploaded one. If they do not match, the form does not let you go on.", "लाइव फोटो ज़रूरी है और उसका मिलान अपलोड की गई फोटो से होता है। न मिलने पर फॉर्म आगे नहीं बढ़ता।"],
    ],
    notes: ["UPSC's documents differ a little: the upload instructions say 20–200 KB for the photo and 20–100 KB for the signature, while the Engineering Services 2027 notice of 16 September 2026 says up to 300 KB for both. The FAQ asks for at least 550×550 pixels for the photo. The files made here meet all of them.", "UPSC के दस्तावेज़ों में थोड़ा अंतर है: अपलोड निर्देश में फोटो 20–200 KB और हस्ताक्षर 20–100 KB है, जबकि 16 सितंबर 2026 के इंजीनियरिंग सेवा 2027 नोटिस में दोनों के लिए 300 KB तक। FAQ में फोटो कम से कम 550×550 पिक्सल की माँगी गई है। यहाँ बनी फाइलें इन सभी पर खरी उतरती हैं।"],
    faq: [
      ["How do I make the UPSC triple signature?", "Take plain white paper and a black pen. Sign three times, one below the other, with a gap between them. Photograph the paper from straight above in daylight, choose the picture in the second tab of the tool, and it makes a 500×500 pixel JPG between 20 and 100 KB named signature.jpg.", "UPSC का ट्रिपल सिग्नेचर कैसे बनाएँ?", "सादा सफ़ेद कागज़ और काला पेन लें। तीन बार हस्ताक्षर करें, एक के नीचे एक, बीच में थोड़ी जगह छोड़कर। दिन की रोशनी में ठीक ऊपर से फोटो लें और टूल के दूसरे टैब में चुनें: 20 से 100 KB की 500×500 पिक्सल वाली signature.jpg बन जाएगी।"],
      ["Does the UPSC photo need my name and the date on it?", "The current upload instructions do not ask for it; they only say the photo must be recent and not signed. Some older exam notices, such as CDS I 2025, did ask for name and date, so read the notice of your exam.", "क्या UPSC की फोटो पर नाम और तारीख लिखनी होती है?", "मौजूदा अपलोड निर्देशों में ऐसा नहीं माँगा गया है; बस फोटो हाल की हो और उस पर हस्ताक्षर न हो। CDS I 2025 जैसे कुछ पुराने नोटिस में नाम और तारीख माँगी गई थी, इसलिए अपनी परीक्षा का नोटिस देखें।"],
    ],
  },
  {
    id: "ssc", slug: "ssc-photo-signature-size", g: "central", name: ["SSC (CGL, CHSL, MTS, GD, JE)", "SSC (CGL, CHSL, MTS, GD, JE)"], short: ["SSC", "SSC"], org: "Staff Selection Commission", orgs: /(^|[,(] ?|government of india,? )staff selection commission(?!.*(haryana|odisha|assam|nagpur|bihar|jharkhand|goa|manipur))|^ssc\b/i,
    title: ["SSC Signature Size in KB: Photo Is Now Taken Live", "SSC सिग्नेचर साइज़ (KB): फोटो अब लाइव ली जाती है"],
    h1: ["SSC signature size, and why there is no photo upload any more", "SSC हस्ताक्षर का साइज़, और फोटो अपलोड क्यों नहीं होती"],
    src: { u: "https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_adv_cgl_2026.pdf", n: ["SSC, Combined Graduate Level 2026 notice", "SSC, CGL 2026 नोटिस"], d: "" },
    files: [sign(10, 20, { cm: [6, 2], dpi: 200, say: ["JPEG; some 2026 notices print 4.0 × 2.0 cm", "JPEG; 2026 के कुछ नोटिस में 4.0 × 2.0 सेमी छपा है"] })],
    livePhoto: ["Not uploaded. The form takes it live with your camera or the SSC app.", "अपलोड नहीं होती। फॉर्म आपके कैमरे या SSC ऐप से लाइव फोटो लेता है।"],
    rules: [
      ["You do not upload a photo file. The form captures your photo live, on a computer with webcam or on your phone through a QR code. Pages that still ask for a 20–50 KB SSC photo describe the old form.", "फोटो की फाइल अपलोड नहीं करनी है। फॉर्म वेबकैम से या QR कोड के ज़रिए फ़ोन से लाइव फोटो लेता है। जो पेज अब भी 20–50 KB की SSC फोटो बताते हैं, वे पुराने फॉर्म की बात करते हैं।"],
      ["For the live photo: good light, plain background, camera at eye level, look straight ahead. No cap, mask or spectacles.", "लाइव फोटो के लिए: अच्छी रोशनी, सादा बैकग्राउंड, कैमरा आँखों की ऊँचाई पर, सीधा देखें। टोपी, मास्क और चश्मा नहीं।"],
      ["The signature is uploaded as a JPEG of 10 to 20 KB, about 6.0 cm wide and 2.0 cm high.", "हस्ताक्षर 10 से 20 KB की JPEG फाइल में अपलोड होता है, लगभग 6.0 सेमी चौड़ा और 2.0 सेमी ऊँचा।"],
      ["Applications with a blurred or very small signature are rejected.", "धुंधले या बहुत छोटे हस्ताक्षर वाले आवेदन रद्द हो जाते हैं।"],
    ],
    faq: [
      ["What is the photo size for the SSC form in 2026 and 2027?", "There is none: SSC no longer takes a photo file. The application captures a live photo with the camera. Only the signature is uploaded, as a JPEG between 10 and 20 KB.", "2026 और 2027 में SSC फॉर्म की फोटो का साइज़ क्या है?", "कोई साइज़ नहीं: SSC अब फोटो की फाइल नहीं लेता। फॉर्म कैमरे से लाइव फोटो लेता है। केवल हस्ताक्षर अपलोड होता है, 10 से 20 KB की JPEG में।"],
      ["Is the SSC signature 4 cm or 6 cm wide?", "The main text of the CGL, JE and Stenographer 2026 notices says about 6.0 × 2.0 cm; CHSL 2026 and an annexure of the CGL notice print 4.0 × 2.0 cm. The form checks the KB, so a clear 6 × 2 cm signature of 10 to 20 KB is the safe choice.", "SSC का हस्ताक्षर 4 सेमी चौड़ा हो या 6 सेमी?", "CGL, JE और स्टेनोग्राफर 2026 के नोटिस के मुख्य भाग में लगभग 6.0 × 2.0 सेमी लिखा है; CHSL 2026 और CGL नोटिस के एक परिशिष्ट में 4.0 × 2.0 सेमी। साफ़ दिखने वाला 6 × 2 सेमी का 10 से 20 KB का हस्ताक्षर सही रहता है।"],
    ],
  },
  {
    id: "rrb", slug: "rrb-photo-signature-size", g: "central", name: ["Railway (RRB)", "रेलवे (RRB)"], short: ["Railway RRB", "रेलवे RRB"], org: "Railway Recruitment Boards", orgs: /railway recruitment board|^rrb\b/i,
    title: ["RRB Signature Size (30 to 49 KB) and Live Photo Rules", "RRB सिग्नेचर साइज़ (30 से 49 KB) और लाइव फोटो नियम"],
    h1: ["RRB railway form: signature size and live photo rules", "RRB रेलवे फॉर्म: हस्ताक्षर का साइज़ और लाइव फोटो के नियम"],
    src: { u: "https://www.rrbcdg.gov.in/uploads/2026/01-ALP/012026ALP-CEN.pdf", n: ["RRB, CEN 01/2026 (Assistant Loco Pilot)", "RRB, CEN 01/2026 (सहायक लोको पायलट)"], d: "" },
    files: [sign(30, 49, { out: [700, 400], lo: [140, 60], cm: [3.5, 2], dpi: 300, say: ["box of 35 mm × 20 mm, scanned at 100 DPI or more", "35 मिमी × 20 मिमी का बॉक्स, कम से कम 100 DPI पर स्कैन"] })],
    livePhoto: ["Not uploaded. The form takes it live with your camera.", "अपलोड नहीं होती। फॉर्म कैमरे से लाइव फोटो लेता है।"],
    rules: [
      ["The photo is taken live. A picture of a printed photo, or of a photo on another screen, is rejected.", "फोटो लाइव ली जाती है। छपी हुई फोटो या किसी दूसरी स्क्रीन पर दिख रही फोटो की फोटो रद्द होती है।"],
      ["Hold the camera at eye level with your face in the centre. No cap, mask or glasses.", "कैमरा आँखों की ऊँचाई पर रखें, चेहरा बीच में हो। टोपी, मास्क और चश्मा नहीं।"],
      ["Sign with a black pen on white paper inside a box of 35 mm × 20 mm, in running handwriting. Block letters and disjointed letters are not accepted.", "सफ़ेद कागज़ पर 35 मिमी × 20 मिमी के बॉक्स में काले पेन से, चलती लिखावट में हस्ताक्षर करें। अलग-अलग या बड़े अक्षरों में लिखा नाम मान्य नहीं है।"],
      ["The signature file must be between 30 and 49 KB: many resizers make it too small.", "हस्ताक्षर की फाइल 30 से 49 KB के बीच हो: कई टूल इसे ज़रूरत से छोटा बना देते हैं।"],
    ],
    faq: [
      ["My RRB signature is only 8 KB. How do I make it 30 KB?", "Choose the original photo of the signature above, not the small copy. The tool makes a larger, sharper picture and fills the file up to 30 KB if it is still below, without changing the signature.", "मेरा RRB हस्ताक्षर केवल 8 KB का है। उसे 30 KB कैसे करें?", "छोटी फाइल की जगह हस्ताक्षर की असली फोटो ऊपर चुनें। टूल बड़ी और साफ़ तस्वीर बनाता है और फिर भी कम हो, तो हस्ताक्षर बदले बिना फाइल को 30 KB तक भर देता है।"],
    ],
  },
  {
    id: "ibps", slug: "ibps-photo-signature-size", g: "bank", name: ["IBPS (PO, Clerk, SO, RRB)", "IBPS (PO, Clerk, SO, RRB)"], short: ["IBPS", "IBPS"], org: "Institute of Banking Personnel Selection", orgs: /banking personnel selection|^ibps\b/i,
    title: ["IBPS Photo, Signature, Thumb and Declaration Size in KB", "IBPS फोटो, सिग्नेचर, अँगूठा और डिक्लेरेशन साइज़"],
    h1: ["IBPS photo, signature, thumb impression and declaration size", "IBPS फोटो, हस्ताक्षर, अँगूठे का निशान और डिक्लेरेशन का साइज़"],
    src: { u: "https://www.ibps.in/wp-content/uploads/Notification_CRP_CSA_XVI-Final.pdf", n: ["IBPS, CRP CSA-XVI notification, Annexure II", "IBPS, CRP CSA-XVI अधिसूचना, अनुलग्नक II"], d: "" },
    files: [...BANK(), cert(0, 500, ["Class 10 certificate, A4", "10वीं का प्रमाणपत्र, A4"])],
    decl: DECL,
    rules: [
      S.bankFace,
      ["Sign with a black pen on white paper, not in capital letters.", "सफ़ेद कागज़ पर काले पेन से हस्ताक्षर करें, कैपिटल अक्षरों में नहीं।"],
      ["Left thumb on white paper with black or blue ink. No left thumb? Use the right one, and say so in the document.", "सफ़ेद कागज़ पर काली या नीली स्याही से बाएँ अँगूठे का निशान। बायाँ अँगूठा न हो, तो दायाँ लगाएँ और दस्तावेज़ में लिख दें।"],
      ["Write the declaration yourself, in English, with a black pen, not in capital letters. If someone else writes it or it is in another language, the application is invalid.", "डिक्लेरेशन खुद, अंग्रेज़ी में, काले पेन से लिखें, कैपिटल अक्षरों में नहीं। किसी और ने लिखा हो या दूसरी भाषा में हो, तो आवेदन अमान्य हो जाता है।"],
      ["A live photo is also taken with a webcam or mobile phone during registration.", "रजिस्ट्रेशन के समय वेबकैम या मोबाइल से लाइव फोटो भी ली जाती है।"],
    ],
    faq: [
      ["What do I write in the IBPS handwritten declaration?", `This text, in English and in your own handwriting: “${DECL}”`, "IBPS के हाथ से लिखे डिक्लेरेशन में क्या लिखना है?", `यही वाक्य, अंग्रेज़ी में और अपनी लिखावट में: “${DECL}”`],
      ["Can I write the IBPS declaration in Hindi or in capital letters?", "No. The notification accepts it only in English, in your own handwriting and not in capital letters.", "क्या IBPS डिक्लेरेशन हिंदी में या कैपिटल अक्षरों में लिख सकते हैं?", "नहीं। अधिसूचना के अनुसार यह केवल अंग्रेज़ी में, अपनी लिखावट में और बिना कैपिटल अक्षरों के मान्य है।"],
    ],
  },
  {
    id: "sbi", slug: "sbi-photo-signature-size", g: "bank", name: ["SBI (PO, Clerk, SCO)", "SBI (PO, Clerk, SCO)"], short: ["SBI", "SBI"], org: "State Bank of India", orgs: /state bank of india|^sbi\b/i,
    title: ["SBI Photo, Signature, Thumb and Declaration Size in KB", "SBI फोटो, सिग्नेचर, अँगूठा और डिक्लेरेशन साइज़"],
    h1: ["SBI photo, signature, thumb impression and declaration size", "SBI फोटो, हस्ताक्षर, अँगूठे का निशान और डिक्लेरेशन का साइज़"],
    src: { u: "https://sbi.bank.in/documents/77530/57941334/20112026_Final_ADV_CRPD_SCO_2026-27_31.pdf/30ed8874-9669-c1eb-17bd-e8e4dfe534bb?t=1795161793708", n: ["SBI, advertisement CRPD/SCO/2026-27/31", "SBI, विज्ञापन CRPD/SCO/2026-27/31"], d: "2026-11-20" },
    files: [...BANK(), cert(0, 500, ["Resume, ID proof, certificates: each on A4", "बायोडाटा, पहचान पत्र, प्रमाणपत्र: हर एक A4 पर"])],
    rules: [
      S.bankFace,
      ["Black pen on white paper for signature and declaration. Neither is accepted in capital letters.", "हस्ताक्षर और डिक्लेरेशन सफ़ेद कागज़ पर काले पेन से। दोनों कैपिटल अक्षरों में मान्य नहीं हैं।"],
      ["Put every file in its own place: SBI does not let you sit the exam if photo, signature, thumb impression and declaration are mixed up.", "हर फाइल सही जगह अपलोड करें: फोटो, हस्ताक्षर, अँगूठे का निशान और डिक्लेरेशन बदल जाने पर SBI परीक्षा में बैठने नहीं देता।"],
      ["Scan at 200 DPI or more. A live photo is also taken in the form.", "कम से कम 200 DPI पर स्कैन करें। फॉर्म में लाइव फोटो भी ली जाती है।"],
    ],
    faq: [["Are the SBI and IBPS photo sizes the same?", "Yes. Both ask for a 200×230 pixel photo of 20–50 KB, a 140×60 pixel signature of 10–20 KB, a 240×240 pixel thumb impression of 20–50 KB and an 800×400 pixel declaration of 50–100 KB.", "क्या SBI और IBPS की फोटो का साइज़ एक ही है?", "हाँ। दोनों में 200×230 पिक्सल की 20–50 KB फोटो, 140×60 पिक्सल का 10–20 KB हस्ताक्षर, 240×240 पिक्सल का 20–50 KB अँगूठे का निशान और 800×400 पिक्सल का 50–100 KB डिक्लेरेशन माँगा जाता है।"]],
  },
  {
    id: "rbi", slug: "rbi-photo-signature-size", g: "bank", name: ["RBI (Grade B, Assistant)", "RBI (ग्रेड B, असिस्टेंट)"], short: ["RBI", "RBI"], org: "Reserve Bank of India", orgs: /reserve bank of india|^rbi\b/i,
    title: ["RBI Photo, Signature, Thumb and Declaration Size in KB", "RBI फोटो, सिग्नेचर, अँगूठा और डिक्लेरेशन साइज़"],
    h1: ["RBI photo, signature, thumb impression and declaration size", "RBI फोटो, हस्ताक्षर, अँगूठे का निशान और डिक्लेरेशन का साइज़"],
    src: { u: "https://rbidocs.rbi.org.in/rdocs/Content/PDFs/DARODR04122026A37D848FD2444868BB31132061902C99.PDF", n: ["RBI Services Board, advertisement DA/03/2026-27", "RBI सेवा बोर्ड, विज्ञापन DA/03/2026-27"], d: "2026-12-04" },
    files: BANK(),
    decl: DECL,
    rules: [S.bankFace, ["Black pen on white paper for signature and declaration, not in capital letters.", "हस्ताक्षर और डिक्लेरेशन सफ़ेद कागज़ पर काले पेन से, कैपिटल अक्षरों में नहीं।"], ["The declaration must be in English and in your own handwriting.", "डिक्लेरेशन अंग्रेज़ी में और आपकी अपनी लिखावट में हो।"], ["A live photo is also taken in the form.", "फॉर्म में लाइव फोटो भी ली जाती है।"]],
    faq: [],
  },
  {
    id: "gds", slug: "gds-photo-signature-size", g: "central", name: ["India Post GDS", "डाकघर GDS (India Post)"], short: ["India Post GDS", "India Post GDS"], org: "Department of Posts", orgs: /india post(?! payments)|department of posts|gramin dak/i, need: /\bgds\b|gramin dak/i,
    title: ["GDS Photo and Signature Size in KB and Pixels (India Post)", "GDS फोटो और सिग्नेचर साइज़ KB में (India Post)"],
    h1: ["India Post GDS photo and signature size", "India Post GDS फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://www.indiapost.gov.in/gdsonlineengagement/pdf/descriptive-notification.pdf", n: ["Department of Posts, GDS engagement notification, July 2026", "डाक विभाग, GDS भर्ती अधिसूचना, जुलाई 2026"], d: "" },
    files: [photo(30, 100, { px: [320, 400], say: ["width to height 4:5", "चौड़ाई और ऊँचाई का अनुपात 4:5"] }), sign(20, 50, { px: [300, 120], lims: ["20 to 100 KB in the notification, 20 to 50 KB in the user manual", "अधिसूचना में 20 से 100 KB, यूज़र मैनुअल में 20 से 50 KB"], say: ["width to height 5:2", "चौड़ाई और ऊँचाई का अनुपात 5:2"] })],
    rules: [["Applications with a blurred or very small photo or signature are rejected.", "धुंधली या बहुत छोटी फोटो या हस्ताक्षर वाले आवेदन रद्द हो जाते हैं।"], ["Older pages give 50 KB for the photo and 20 KB for the signature: that was an earlier form.", "पुराने पेज फोटो के लिए 50 KB और हस्ताक्षर के लिए 20 KB बताते हैं: वह पुराना फॉर्म था।"]],
    faq: [],
  },
  {
    id: "isro", slug: "isro-photo-signature-size", g: "central", name: ["ISRO", "ISRO"], org: "Indian Space Research Organisation", orgs: /space research|^isro\b|satish dhawan|vikram sarabhai space/i,
    title: ["ISRO Photo and Signature Size in KB (ICRB and SHAR)", "ISRO फोटो और सिग्नेचर साइज़ KB में (ICRB, SHAR)"],
    h1: ["ISRO photo and signature size", "ISRO फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://www.isro.gov.in/media_isro/pdf/recruitmentNotice/2026/August/Bilingual_Advertisement_27082026.pdf", n: ["ISRO Centralised Recruitment Board, advertisement of 27 August 2026", "ISRO केंद्रीय भर्ती बोर्ड, 27 अगस्त 2026 का विज्ञापन"], d: "2026-08-27" },
    also: { u: "https://www.isro.gov.in/media_isro/pdf/recruitmentNotice/2026/Oct/Final_Advt_No_03_2026_19102026.pdf", n: ["SDSC SHAR, advertisement 03/2026", "SDSC SHAR, विज्ञापन 03/2026"] },
    files: [
      photo(100, 200, { px: [200, 230], t: ["Photo (ICRB)", "फोटो (ICRB)"] }), sign(80, 150, { px: [140, 60], t: ["Signature (ICRB)", "हस्ताक्षर (ICRB)"] }),
      photo(0, 40, { px: [110, 140], t: ["Photo (SHAR)", "फोटो (SHAR)"] }), sign(0, 20, { px: [200, 50], t: ["Signature (SHAR)", "हस्ताक्षर (SHAR)"] }),
    ],
    rules: [["ISRO has no single rule: every centre prints its own limits. The Centralised Recruitment Board (ICRB) wants files of 100–200 KB and 80–150 KB, the launch centre SDSC SHAR small ones of up to 40 and 20 KB.", "ISRO का एक ही नियम नहीं है: हर केंद्र अपनी सीमा छापता है। केंद्रीय भर्ती बोर्ड (ICRB) 100–200 KB और 80–150 KB की फाइलें माँगता है, जबकि प्रक्षेपण केंद्र SDSC SHAR 40 और 20 KB तक की छोटी फाइलें।"], ["A picture of only 200×230 pixels is normally far below 100 KB. The tool fills the file up to the minimum without changing the picture.", "200×230 पिक्सल की फोटो आम तौर पर 100 KB से बहुत छोटी होती है। टूल फोटो बदले बिना फाइल को न्यूनतम सीमा तक भर देता है।"]],
    faq: [
      ["Why do two ISRO notices ask for different photo sizes?", "Each centre runs its own form. The Centralised Recruitment Board (ICRB) asks for a photo of 200×230 pixels and 100 to 200 KB and a signature of 140×60 pixels and 80 to 150 KB. SDSC SHAR asks for a photo of 110×140 pixels up to 40 KB and a signature of 200×50 pixels up to 20 KB. Use the set printed in your own advertisement.", "ISRO के दो विज्ञापनों में फोटो का साइज़ अलग क्यों है?", "हर केंद्र का अपना फॉर्म है। केंद्रीय भर्ती बोर्ड (ICRB) 200×230 पिक्सल और 100 से 200 KB की फोटो तथा 140×60 पिक्सल और 80 से 150 KB का हस्ताक्षर माँगता है। SDSC SHAR 110×140 पिक्सल और 40 KB तक की फोटो तथा 200×50 पिक्सल और 20 KB तक का हस्ताक्षर माँगता है। वही साइज़ लें जो आपके विज्ञापन में छपा है।"],
      ["How can a photo of 200×230 pixels have 100 KB?", "Saved normally, such a small picture is far below 100 KB. The tool saves it at full quality and adds empty data until the file passes 100 KB. The picture itself does not change.", "200×230 पिक्सल की फोटो 100 KB की कैसे हो सकती है?", "सामान्य तरीके से सेव करने पर इतनी छोटी फोटो 100 KB से बहुत कम रहती है। टूल इसे पूरी क्वालिटी में सेव करता है और फाइल में खाली डेटा जोड़ता है, जब तक वह 100 KB से ऊपर न हो जाए। फोटो वही रहती है।"],
    ],
  },
  {
    id: "ctet", site: "https://ctet.nic.in/", slug: "ctet-photo-signature-size", g: "central", name: ["CTET", "CTET"], org: "Central Board of Secondary Education", orgs: /^ctet\b|teacher eligibility/i,
    title: ["CTET Photo and Signature Size in KB and cm (Official)", "CTET फोटो और सिग्नेचर साइज़ (KB और सेमी)"],
    h1: ["CTET photo and signature size", "CTET फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://cdnbbsr.s3waas.gov.in/s3443dec3062d0286986e21dc0631734c9/uploads/2026/05/202605111250310617.pdf", n: ["CTET September 2026 Information Bulletin", "CTET सितंबर 2026 सूचना बुलेटिन"], d: "2026-05-11" },
    files: [photo(10, 100, { cm: [3.5, 4.5] }), sign(3, 30, { cm: [3.5, 1.5] })],
    rules: [["Use your latest photo: at the centre it is compared with the person who comes to the exam.", "अपनी सबसे नई फोटो लगाएँ: केंद्र पर इसका मिलान परीक्षा देने आए व्यक्ति से होता है।"], ["Both files are compulsory and both must be JPG or JPEG.", "दोनों फाइलें ज़रूरी हैं और दोनों JPG या JPEG हों।"], ["Name, parents' names and date of birth are taken as printed on the Class 10 certificate; after the correction dates nothing can be changed.", "नाम, माता-पिता के नाम और जन्मतिथि 10वीं के प्रमाणपत्र के अनुसार भरें; सुधार की तारीख के बाद कुछ नहीं बदलता।"]],
    faq: [],
  },

  /* ---------------- states ---------------- */
  {
    id: "bpsc", slug: "bpsc-photo-signature-size", g: "state", name: ["BPSC (Bihar)", "BPSC (बिहार)"], short: ["BPSC", "BPSC"], org: "Bihar Public Service Commission", orgs: /bihar public service|^bpsc\b/i,
    title: ["BPSC Signature Size: Under 20 KB, 150–220 × 250–320 Pixels", "BPSC सिग्नेचर साइज़: 20 KB से कम, 150–220 × 250–320"],
    h1: ["BPSC Hindi and English signature size, and the live photo", "BPSC हिंदी और अंग्रेज़ी हस्ताक्षर का साइज़ और लाइव फोटो"],
    src: { u: "https://bpsconline.bihar.gov.in/downloads/User_Manual.pdf", n: ["BPSC online user manual, step 6", "BPSC ऑनलाइन यूज़र मैनुअल, स्टेप 6"], d: "" },
    files: [
      sign(0, 20, { t: ["Hindi signature", "हिंदी हस्ताक्षर"], px: [200, 300], lo: [150, 250], hi: [220, 320], file: "signature-hindi", pxs: 1 }),
      sign(0, 20, { t: ["English signature", "अंग्रेज़ी हस्ताक्षर"], px: [200, 300], lo: [150, 250], hi: [220, 320], file: "signature-english", pxs: 1 }),
    ],
    livePhoto: ["Not uploaded. It is taken live with the webcam.", "अपलोड नहीं होती। वेबकैम से लाइव ली जाती है।"],
    rules: [
      ["You need two signatures, one in Hindi and one in English.", "दो हस्ताक्षर चाहिए, एक हिंदी में और एक अंग्रेज़ी में।"],
      ["The size is unusual: the picture must be taller than it is wide, 150 to 220 pixels wide and 250 to 320 pixels high. A normal wide signature is refused, so the tool puts it in the middle of an upright white picture.", "साइज़ अलग है: तस्वीर चौड़ी नहीं, ऊँची होनी चाहिए, 150 से 220 पिक्सल चौड़ी और 250 से 320 पिक्सल ऊँची। सामान्य चौड़ा हस्ताक्षर नहीं लगता, इसलिए टूल उसे खड़ी सफ़ेद तस्वीर के बीच में रख देता है।"],
      ["Live photo: face the webcam, eyes open, good light, light background. No cap, spectacles, sunglasses, mask or muffler, and nobody else in the picture.", "लाइव फोटो: वेबकैम के सामने सीधे बैठें, आँखें खुली, अच्छी रोशनी, हल्का बैकग्राउंड। टोपी, चश्मा, मास्क या मफ़लर नहीं, और फ्रेम में कोई दूसरा व्यक्ति न हो।"],
      ["To change something after locking the profile you need the OTP sent to your phone and e-mail.", "प्रोफ़ाइल लॉक करने के बाद कुछ बदलने के लिए मोबाइल और ई-मेल पर आया OTP चाहिए।"],
    ],
    faq: [["Why does the BPSC form refuse my signature?", "Usually because of its shape. The manual asks for a width of 150–220 pixels and a height of 250–320 pixels, so the file has to be upright, and it must be smaller than 20 KB. The tool above makes 200×300 pixels.", "BPSC फॉर्म मेरा हस्ताक्षर क्यों नहीं ले रहा?", "अक्सर उसके आकार की वजह से। मैनुअल में चौड़ाई 150–220 पिक्सल और ऊँचाई 250–320 पिक्सल माँगी गई है, यानी फाइल खड़ी होनी चाहिए, और 20 KB से छोटी। ऊपर का टूल 200×300 पिक्सल बनाता है।"]],
  },
  {
    id: "uppsc", slug: "uppsc-photo-signature-size", g: "state", name: ["UPPSC OTR (Uttar Pradesh)", "UPPSC OTR (उत्तर प्रदेश)"], short: ["UPPSC", "UPPSC"], org: "Uttar Pradesh Public Service Commission", orgs: /uttar pradesh public service|^uppsc\b/i,
    title: ["UPPSC OTR Photo and Signature Size in KB and cm", "UPPSC OTR फोटो और सिग्नेचर साइज़ (KB, सेमी)"],
    h1: ["UPPSC OTR photo and signature size", "UPPSC OTR फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://uppsc.up.nic.in/CMS/OTR_DOC/OTR_PHOTO_INSTRUCTION.pdf", n: ["UPPSC, OTR guidelines for scanning photograph with signature", "UPPSC, OTR फोटो और हस्ताक्षर स्कैन करने के निर्देश"], d: "" },
    files: [photo(0, 50, { cm: [5, 6], dpi: 200 }), sign(0, 30, { cm: [6, 3], dpi: 200 })],
    rules: [["Scan in true colour at 200 DPI.", "200 DPI पर ट्रू कलर में स्कैन करें।"], ["Sign in full. Initials are not enough, and a signature in CAPITAL LETTERS is not permitted.", "पूरा हस्ताक्षर करें। केवल इनिशियल काफ़ी नहीं हैं, और कैपिटल अक्षरों में हस्ताक्षर की अनुमति नहीं है।"], ["Only you may sign, nobody else for you.", "हस्ताक्षर केवल आप ही करें, आपकी जगह कोई और नहीं।"]],
    faq: [["Is the UPPSC photo the normal passport size?", "No. The OTR guideline asks for 5 cm × 6 cm, wider than the usual 3.5 × 4.5 cm, below 50 KB at 200 DPI. The tool above crops to that shape.", "क्या UPPSC की फोटो सामान्य पासपोर्ट साइज़ की होती है?", "नहीं। OTR निर्देश में 5 सेमी × 6 सेमी माँगा गया है, जो सामान्य 3.5 × 4.5 सेमी से चौड़ा है, 200 DPI पर 50 KB से कम। ऊपर का टूल इसी आकार में क्रॉप करता है।"]],
  },
  {
    id: "upsssc", slug: "upsssc-photo-signature-size", g: "state", name: ["UPSSSC PET (Uttar Pradesh)", "UPSSSC PET (उत्तर प्रदेश)"], short: ["UPSSSC PET", "UPSSSC PET"], org: "Uttar Pradesh Subordinate Services Selection Commission", orgs: /uttar pradesh subordinate|^upsssc\b/i,
    title: ["UPSSSC PET Photo and Signature Size in KB and cm", "UPSSSC PET फोटो और सिग्नेचर साइज़ (KB, सेमी)"],
    h1: ["UPSSSC PET photo and signature size", "UPSSSC PET फोटो और हस्ताक्षर का साइज़"],
    src: { u: "http://upsssc.gov.in/GuidLineUploadPhoto.htm", n: ["UPSSSC, guidelines for uploading photo and signature", "UPSSSC, फोटो और हस्ताक्षर अपलोड निर्देश"], d: "" },
    also: { u: "https://upsssc.gov.in/PDFFILE/FAQUPSSSC.pdf", n: ["UPSSSC, FAQ", "UPSSSC, FAQ"] },
    files: [photo(20, 30, { cm: [3.5, 4.5], dpi: 200, lims: ["up to 30 KB in the guidelines, 20 to 50 KB in the FAQ", "निर्देश में 30 KB तक, FAQ में 20 से 50 KB"] }), sign(5, 20, { cm: [3.5, 1.5], dpi: 200, lims: ["up to 20 KB (at least 5 KB in the FAQ)", "20 KB तक (FAQ में कम से कम 5 KB)"] })],
    rules: [["Scan in true colour at 200 DPI and save as JPG or JPEG.", "200 DPI पर ट्रू कलर में स्कैन करें और JPG या JPEG में सेव करें।"], ["Sign in full; initials are not sufficient and CAPITAL LETTERS are not permitted.", "पूरा हस्ताक्षर करें; केवल इनिशियल काफ़ी नहीं हैं और कैपिटल अक्षर मान्य नहीं हैं।"], ["The guidelines and the FAQ give different limits for the photo. A photo of 20 to 30 KB is right for both, and that is what the tool makes.", "फोटो के लिए निर्देश और FAQ में अलग सीमा है। 20 से 30 KB की फोटो दोनों में सही है, और टूल यही बनाता है।"]],
    faq: [],
  },
  {
    id: "rajasthan", slug: "rajasthan-photo-signature-size", g: "state", name: ["RSSB and RPSC (Rajasthan)", "RSSB और RPSC (राजस्थान)"], short: ["Rajasthan RSSB/RPSC", "राजस्थान RSSB/RPSC"], org: "Rajasthan Staff Selection Board", orgs: /rajasthan (staff|public)|^(rssb|rsmssb|rpsc)\b/i,
    title: ["Rajasthan RSSB, RPSC Photo and Signature Size in KB", "राजस्थान RSSB, RPSC फोटो और सिग्नेचर साइज़"],
    h1: ["Rajasthan (RSSB, RPSC) photo and signature size", "राजस्थान (RSSB, RPSC) फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://rssb.rajasthan.gov.in/storage/guideline_item/1634728462.pdf", n: ["RSSB, steps to upload scanned photograph and signature", "RSSB, फोटो और हस्ताक्षर अपलोड करने के चरण"], d: "" },
    also: { u: "https://rpsc.rajasthan.gov.in/Static/InformationForCandidates/OTR_Manual_English.pdf", n: ["RPSC, One Time Registration manual, 19 May 2026", "RPSC, वन टाइम रजिस्ट्रेशन मैनुअल, 19 मई 2026"] },
    files: [
      photo(50, 100, { px: [360, 463], lo: [240, 320], hi: [480, 640], cm: [3.5, 4.5], face: 60, pxs: 1 }),
      sign(20, 50, { px: [500, 143], lo: [280, 80], hi: [560, 160], pxs: 1, lims: ["20 to 50 KB (another copy of the guideline says 10 to 50 KB)", "20 से 50 KB (निर्देश की दूसरी प्रति में 10 से 50 KB)"], say: ["signed in a box of 7 cm × 2 cm", "7 सेमी × 2 सेमी के बॉक्स में"] }),
    ],
    rules: [
      ["The One Time Registration (OTR) now takes a live photo in the KYC step, together with a handwriting sample, the signature in Hindi and English and the left thumb impression. The limits here are those of the RSSB guideline for scanned files.", "वन टाइम रजिस्ट्रेशन (OTR) में अब KYC के चरण में लाइव फोटो ली जाती है, साथ में लिखावट का नमूना, हिंदी और अंग्रेज़ी में हस्ताक्षर और बाएँ अँगूठे का निशान। यहाँ दी गई सीमाएँ स्कैन की गई फाइलों के लिए RSSB के निर्देश की हैं।"],
      ["Colour photo on a white or light background, not older than about six months. The face should cover at least half of the picture; no sunglasses, and nothing over the head or face.", "सफ़ेद या हल्के बैकग्राउंड पर रंगीन फोटो, लगभग छह महीने से पुरानी नहीं। चेहरा कम से कम आधे हिस्से में हो; काला चश्मा नहीं, सिर या चेहरा ढका न हो।"],
      ["Draw a box of 7 cm × 2 cm on white A4 paper, sign inside it with a black or dark blue pen, and scan it. RSSB does not accept a signature photographed with a phone, so use a scanner.", "सफ़ेद A4 कागज़ पर 7 सेमी × 2 सेमी का बॉक्स बनाएँ, उसके अंदर काले या गहरे नीले पेन से हस्ताक्षर करें और स्कैन करें। RSSB मोबाइल से ली गई हस्ताक्षर की फोटो नहीं मानता, इसलिए स्कैनर का उपयोग करें।"],
    ],
    faq: [],
  },
  {
    id: "mp-esb", slug: "mp-esb-photo-signature-size", g: "state", name: ["MPESB and MPPSC (Madhya Pradesh)", "MPESB और MPPSC (मध्य प्रदेश)"], short: ["MPESB (Vyapam)", "MPESB (व्यापम)"], org: "Madhya Pradesh Employees Selection Board", orgs: /madhya pradesh (employees|public)|^(mpesb|mppsc|mppeb)\b/i,
    title: ["MPESB Photo and Signature Joint Format (30–200 KB)", "MPESB फोटो और सिग्नेचर एक साथ (30–200 KB)"],
    h1: ["MPESB (Vyapam) photo and signature in one picture", "MPESB (व्यापम) फोटो और हस्ताक्षर एक ही इमेज में"],
    src: { u: "https://esb.mponline.gov.in/Portal/ClientSideCropVyp/instructions.aspx", n: ["MPESB, instructions for photograph and signature (in Hindi)", "MPESB, फोटोग्राफ एवं हस्ताक्षर संबंधी निर्देश"], d: "" },
    join: { w: 200, h: 300, min: 30, max: 200, dpi: 200, strip: 1, lay: "below" },
    files: [{ k: "photo", t: ["Photo and signature", "फोटो और हस्ताक्षर"], min: 30, max: 200, px: [200, 300], lo: [120, 200], hi: [200, 300], dpi: 200, dpis: "100–300 DPI", file: "photo-signature", strip: 1, pxs: 1, say: ["photo above, signature below, one JPG", "ऊपर फोटो, नीचे हस्ताक्षर, एक JPG"] }],
    rules: [
      ["Photo and signature go into one JPG: the photo in the upper part, the signature below it.", "फोटो और हस्ताक्षर एक ही JPG में होते हैं: ऊपर फोटो, नीचे हस्ताक्षर।"],
      ["Your name and the date the photo was taken must be clearly printed on the photo, and it must not be older than three months.", "फोटो पर आपका नाम और फोटो खिंचवाने की तारीख साफ़ लिखी हो, और फोटो तीन महीने से पुरानी न हो।"],
      ["White background; Polaroid photos and photos with dark glasses are not accepted. If you read with spectacles, wear them in the photo.", "बैकग्राउंड सफ़ेद हो; पोलरॉइड फोटो और काले चश्मे वाली फोटो मान्य नहीं है। पढ़ने के लिए चश्मा लगाते हैं, तो चश्मा लगाकर फोटो खिंचवाएँ।"],
      ["Sign once, in full. Short signatures, capital letters and more than one signature are not valid.", "एक ही पूरा हस्ताक्षर करें। छोटा हस्ताक्षर, कैपिटल अक्षर या एक से ज़्यादा हस्ताक्षर मान्य नहीं हैं।"],
      ["Keep at least five prints of the same photo for the exam and the counselling.", "परीक्षा और काउंसिलिंग के लिए उसी फोटो की कम से कम पाँच प्रतियाँ रखें।"],
    ],
    notes: ["MPPSC is different: its State Service 2026 form takes two separate JPG files, a photo of 20 to 100 KB and a signature of 10 to 100 KB. Use the photo resizer for those.", "MPPSC अलग है: उसके राज्य सेवा 2026 फॉर्म में दो अलग JPG फाइलें लगती हैं, 20 से 100 KB की फोटो और 10 से 100 KB का हस्ताक्षर। उनके लिए फोटो रिसाइज़र का उपयोग करें।"],
    faq: [["How do I put photo and signature in one image for MPESB?", "Choose the photo and the signature in the tool above, type your name and the date of the photo, and download the finished 200×300 pixel JPG. It is between 30 and 200 KB, as MPESB asks.", "MPESB के लिए फोटो और हस्ताक्षर एक इमेज में कैसे जोड़ें?", "ऊपर के टूल में फोटो और हस्ताक्षर चुनें, अपना नाम और फोटो की तारीख लिखें, और तैयार 200×300 पिक्सल की JPG डाउनलोड करें। यह MPESB की 30 से 200 KB की सीमा में होती है।"]],
  },
  {
    id: "ojas", slug: "ojas-photo-signature-size", g: "state", name: ["OJAS (Gujarat: GSSSB, GPSSB, Police)", "OJAS (गुजरात: GSSSB, GPSSB, पुलिस)"], short: ["OJAS Gujarat", "OJAS गुजरात"], org: "Online Job Application System, Government of Gujarat", orgs: /gujarat (subordinate|panchayat|police)|^(gsssb|gpssb)\b/i,
    title: ["OJAS Photo and Signature Size: 15 KB Resizer (Gujarat)", "OJAS फोटो और सिग्नेचर साइज़: 15 KB (गुजरात)"],
    h1: ["OJAS photo and signature size (10 to 15 KB)", "OJAS फोटो और हस्ताक्षर का साइज़ (10 से 15 KB)"],
    src: { u: "https://ojas.gujarat.gov.in/jobupload.aspx", n: ["OJAS, Upload Photo / Signature page", "OJAS, फोटो / हस्ताक्षर अपलोड पेज"], d: "" },
    files: [photo(10, 15, { cm: [3.6, 5], dpi: 150, dpin: 1 }), sign(10, 15, { cm: [7.5, 2.5], dpi: 150, dpin: 1, say: ["black or blue ink", "काली या नीली स्याही"] })],
    rules: [["The photo is 5 cm high and 3.6 cm wide, the signature 2.5 cm high and 7.5 cm wide. Both are JPG files.", "फोटो 5 सेमी ऊँची और 3.6 सेमी चौड़ी, हस्ताक्षर 2.5 सेमी ऊँचा और 7.5 सेमी चौड़ा। दोनों JPG फाइलें हों।"], ["Neither file may be larger than 15 KB. The registration pages also ask for at least 10 KB, so the target is small: 10 to 15 KB.", "कोई भी फाइल 15 KB से बड़ी न हो। रजिस्ट्रेशन पेज पर कम से कम 10 KB भी लिखा है, इसलिए दायरा छोटा है: 10 से 15 KB।"], ["Sign on white paper in black or blue ink.", "सफ़ेद कागज़ पर काली या नीली स्याही से हस्ताक्षर करें।"]],
    faq: [],
  },
  {
    id: "tnpsc", slug: "tnpsc-photo-signature-size", g: "state", name: ["TNPSC (Tamil Nadu)", "TNPSC (तमिलनाडु)"], short: ["TNPSC", "TNPSC"], org: "Tamil Nadu Public Service Commission", orgs: /tamil nadu public service|^tnpsc\b/i,
    title: ["TNPSC Photo and Signature Size in KB and Pixels (OTR)", "TNPSC फोटो और सिग्नेचर साइज़ (KB, पिक्सल)"],
    h1: ["TNPSC photo and signature size", "TNPSC फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://www.tnpsc.gov.in/Document/english/Group%20I%20Notification%202026_E.pdf", n: ["TNPSC, Group I 2026 notification (Advertisement 736)", "TNPSC, ग्रुप I 2026 अधिसूचना (विज्ञापन 736)"], d: "" },
    also: { u: "https://www.tnpsc.gov.in/Document/Department/English/1.%20Notification_ENGLISH_Dec26.pdf", n: ["TNPSC, Departmental Examinations December 2026", "TNPSC, विभागीय परीक्षा दिसंबर 2026"] },
    files: [photo(20, 50, { px: [130, 170], cm: [3.5, 4.5], dpi: 200, file: "Photograph" }), sign(10, 20, { px: [230, 75], cm: [6, 2], dpi: 200, file: "Signature", say: ["blue or black ink", "नीली या काली स्याही"] })],
    rules: [["The photo must have been taken within the last three months.", "फोटो पिछले तीन महीनों के अंदर की हो।"], ["Draw a box of 6.0 × 2.0 cm on white paper and sign inside it with a blue or black pen.", "सफ़ेद कागज़ पर 6.0 × 2.0 सेमी का बॉक्स बनाएँ और उसके अंदर नीले या काले पेन से हस्ताक्षर करें।"], ["Name the files Photograph.jpg and Signature.jpg, saved at 200 DPI.", "फाइलों के नाम Photograph.jpg और Signature.jpg रखें, 200 DPI पर सेव करें।"], ["A photo of 130×170 pixels is usually below 20 KB; the tool fills it up to the minimum.", "130×170 पिक्सल की फोटो अक्सर 20 KB से कम होती है; टूल उसे न्यूनतम सीमा तक भर देता है।"]],
    notes: ["Departmental examinations have other limits (December 2026 notice): photo of 165 × 125 pixels and 30–40 KB on a blue or white background, signature of 20–30 KB.", "विभागीय परीक्षाओं की सीमाएँ अलग हैं (दिसंबर 2026 का नोटिस): नीले या सफ़ेद बैकग्राउंड पर 165 × 125 पिक्सल की 30–40 KB फोटो, और 20–30 KB का हस्ताक्षर।"],
    faq: [],
  },
  {
    id: "kerala-psc", slug: "kerala-psc-photo-size", g: "state", name: ["Kerala PSC", "केरल PSC"], org: "Kerala Public Service Commission", orgs: /kerala public service/i,
    title: ["Kerala PSC Photo Size with Name and Date (150×200, 30 KB)", "केरल PSC फोटो साइज़: नाम और तारीख के साथ (30 KB)"],
    h1: ["Kerala PSC photo size with name and date", "केरल PSC फोटो का साइज़, नाम और तारीख के साथ"],
    src: { u: "https://www.keralapsc.gov.in/sites/default/files/2026-09/dept-divisional-accountant-sep-2026.pdf", n: ["Kerala PSC, notification of September 2026, instructions for the photo", "केरल PSC, सितंबर 2026 की अधिसूचना, फोटो के निर्देश"], d: "" },
    files: [photo(0, 30, { px: [150, 200], strip: 1, say: ["name and date at the bottom", "नीचे नाम और तारीख"] })],
    rules: [
      ["Your name and the date the photo was taken must be printed at the bottom of the photo, in black on a white strip.", "फोटो के नीचे सफ़ेद पट्टी पर काले अक्षरों में आपका नाम और फोटो लेने की तारीख छपी हो।"],
      ["New profiles made since 1 January 2026 need a photo taken within the last six months. An accepted photo stays valid for ten years.", "1 जनवरी 2026 के बाद बनी प्रोफ़ाइल के लिए फोटो पिछले छह महीनों की हो। स्वीकार की गई फोटो दस साल तक चलती है।"],
      ["Face and shoulders clear, white or light background, face in the centre, eyes open. No cap or goggles except for religious reasons. Colour or black and white.", "चेहरा और कंधे साफ़ दिखें, बैकग्राउंड सफ़ेद या हल्का, चेहरा बीच में, आँखें खुली। धार्मिक कारण के अलावा टोपी या चश्मा नहीं। फोटो रंगीन या ब्लैक एंड व्हाइट।"],
    ],
    notes: ["We found no official document that gives the size of the signature file, so it is not listed here. The upload screen of your profile shows it.", "हस्ताक्षर की फाइल का साइज़ बताने वाला कोई आधिकारिक दस्तावेज़ हमें नहीं मिला, इसलिए वह यहाँ नहीं दिया है। आपकी प्रोफ़ाइल के अपलोड पेज पर वह लिखा होता है।"],
    faq: [["How do I add my name and the date to a Kerala PSC photo?", "Choose the photo in the tool above, type your name and pick the date the photo was taken. The tool prints both on a white strip at the bottom and saves a 150×200 pixel JPG below 30 KB.", "केरल PSC की फोटो पर नाम और तारीख कैसे लिखें?", "ऊपर के टूल में फोटो चुनें, अपना नाम लिखें और फोटो की तारीख चुनें। टूल दोनों को नीचे सफ़ेद पट्टी पर छापकर 30 KB से कम की 150×200 पिक्सल JPG बना देता है।"]],
  },
  {
    id: "jkssb", slug: "jkssb-photo-signature-size", g: "state", name: ["JKSSB (Jammu & Kashmir)", "JKSSB (जम्मू-कश्मीर)"], short: ["JKSSB", "JKSSB"], org: "Jammu and Kashmir Services Selection Board", orgs: /jammu and kashmir services|^jkssb\b/i,
    title: ["JKSSB Signature Size (10–20 KB) and Certificate PDF Size", "JKSSB सिग्नेचर साइज़ (10–20 KB) और PDF साइज़"],
    h1: ["JKSSB signature and certificate size, with live photo", "JKSSB हस्ताक्षर और प्रमाणपत्र का साइज़, लाइव फोटो के साथ"],
    src: { u: "https://jkssb.nic.in/Pdf/Advt_05OF2026_06072026.pdf", n: ["JKSSB, Advertisement 05 of 2026", "JKSSB, विज्ञापन 05/2026"], d: "2026-07-06" },
    files: [sign(10, 20, { out: [420, 160] }), cert(0, 100, ["Category certificate, qualification and experience certificates (self-attested), each up to 100 KB", "श्रेणी प्रमाणपत्र, योग्यता और अनुभव प्रमाणपत्र (स्व-सत्यापित), हर एक 100 KB तक"])],
    livePhoto: ["Not uploaded. The form takes it live.", "अपलोड नहीं होती। फॉर्म लाइव फोटो लेता है।"],
    rules: [["The photo is taken live in the form.", "फोटो फॉर्म में लाइव ली जाती है।"], ["Certificates must be self-attested: sign each copy before you scan it.", "प्रमाणपत्र स्व-सत्यापित हों: स्कैन करने से पहले हर प्रति पर हस्ताक्षर करें।"], ["100 KB is little for a PDF. Use one page per file and the scan look of the tool, which keeps small print readable.", "PDF के लिए 100 KB कम है। एक फाइल में एक ही पेज रखें और टूल का स्कैन वाला विकल्प चालू रखें, जिससे छोटे अक्षर भी पढ़े जा सकें।"]],
    faq: [],
  },
  {
    id: "navodaya", slug: "navodaya-photo-signature-size", g: "school", name: ["Navodaya (JNVST)", "नवोदय (JNVST)"], short: ["Navodaya", "नवोदय"], org: "Navodaya Vidyalaya Samiti",
    title: ["Navodaya Form Photo and Signature Size in KB (JNVST)", "नवोदय फॉर्म फोटो और सिग्नेचर साइज़ (KB में)"],
    h1: ["Navodaya (JNVST) form: photo and signature size", "नवोदय (JNVST) फॉर्म: फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://cbseitms.nic.in/2026/nvsxi_11/assets/pdf/FINAL_CLASS_XI_PROSPECTUS_2027.pdf", n: ["NVS, Class XI lateral entry prospectus 2027", "NVS, कक्षा XI लेटरल एंट्री प्रॉस्पेक्टस 2027"], d: "" },
    next: ["The limits come from the 2027 prospectus for Classes IX and XI. Registration closed on 30 September 2026; the selection tests are on 10 April 2027.", "ये सीमाएँ कक्षा IX और XI के 2027 प्रॉस्पेक्टस की हैं। रजिस्ट्रेशन 30 सितंबर 2026 को बंद हो चुका है; चयन परीक्षाएँ 10 अप्रैल 2027 को हैं।"], nextTill: "2027-04-10", later: ["The limits come from the 2027 prospectus for Classes IX and XI. Compare them with the prospectus of your own year before you upload.", "ये सीमाएँ कक्षा IX और XI के 2027 प्रॉस्पेक्टस की हैं। अपलोड करने से पहले अपने साल के प्रॉस्पेक्टस से मिला लें।"],
    files: [photo(10, 100, { t: ["Student's photo", "छात्र की फोटो"] }), sign(10, 100, { t: ["Student's signature", "छात्र का हस्ताक्षर"], file: "student-signature" }), sign(10, 100, { t: ["Parent's signature", "अभिभावक का हस्ताक्षर"], file: "parent-signature" })],
    rules: [["Three JPG files are needed: the student's photo, the student's signature and a parent's signature, each between 10 and 100 KB.", "तीन JPG फाइलें चाहिए: छात्र की फोटो, छात्र का हस्ताक्षर और अभिभावक का हस्ताक्षर, हर एक 10 से 100 KB के बीच।"], ["Keep these at hand: the Aadhaar number, the state and district where the student lives and studies, the Class VIII details, and the APAAR ID or PEN.", "ये जानकारी पास रखें: आधार नंबर, जहाँ छात्र रहता और पढ़ता है वहाँ का राज्य और ज़िला, कक्षा VIII का विवरण, और APAAR ID या PEN।"]],
    faq: [],
  },

  /* ---------------- identity papers ---------------- */
  {
    id: "pan", slug: "pan-card-photo-signature-size", g: "id", name: ["PAN card (Protean / NSDL)", "पैन कार्ड (Protean / NSDL)"], short: ["PAN card", "पैन कार्ड"], org: "Protean eGov Technologies (Income Tax PAN Services Unit)",
    title: ["PAN Card Photo and Signature Size in KB, cm and DPI", "पैन कार्ड फोटो और सिग्नेचर साइज़ (KB, सेमी, DPI)"],
    h1: ["PAN card photo and signature size for online application", "ऑनलाइन पैन कार्ड के लिए फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://tin.tin.proteantech.in/pan/InstructionDSC.html", n: ["Protean (NSDL), guidelines for online PAN applications", "Protean (NSDL), ऑनलाइन पैन आवेदन के निर्देश"], d: "" },
    files: [photo(0, 20, { cm: [2.5, 3.5], dpi: 200 }), sign(0, 10, { cm: [4.5, 2], dpi: 200 }), cert(0, 300, ["Proof of identity, address and date of birth: black and white, 200 DPI, up to 300 KB per page", "पहचान, पते और जन्मतिथि का प्रमाण: ब्लैक एंड व्हाइट, 200 DPI, हर पेज 300 KB तक"], { file: "documents" })],
    rules: [["Photo and signature are scanned in colour at 200 DPI and saved as JPEG.", "फोटो और हस्ताक्षर 200 DPI पर रंगीन स्कैन करें और JPEG में सेव करें।"], ["The supporting documents are scanned in black and white at 200 DPI, as PDF or JPEG.", "दस्तावेज़ 200 DPI पर ब्लैक एंड व्हाइट में स्कैन करें, PDF या JPEG में।"], ["These limits are for applications where you upload scanned files. With the Aadhaar e-KYC option the photo comes from Aadhaar and nothing is uploaded.", "ये सीमाएँ उस आवेदन के लिए हैं जिसमें स्कैन की गई फाइलें अपलोड होती हैं। आधार e-KYC वाले विकल्प में फोटो आधार से आती है और कुछ अपलोड नहीं करना होता।"], ["UTIITSL, the other PAN agency, shows its own limits on its upload page.", "पैन की दूसरी एजेंसी UTIITSL अपनी सीमाएँ अपने अपलोड पेज पर दिखाती है।"]],
    faq: [],
  },
  {
    id: "driving-licence", slug: "driving-licence-photo-signature-size", g: "id", name: ["Driving licence (Sarathi)", "ड्राइविंग लाइसेंस (सारथी)"], short: ["Driving licence", "ड्राइविंग लाइसेंस"], org: "Sarathi, Ministry of Road Transport and Highways",
    title: ["Driving Licence Photo and Signature Size: 10–20 KB", "ड्राइविंग लाइसेंस फोटो और सिग्नेचर साइज़: 10–20 KB"],
    h1: ["Driving licence and learner's licence: photo and signature size", "ड्राइविंग लाइसेंस और लर्नर लाइसेंस: फोटो और हस्ताक्षर का साइज़"],
    src: { u: "https://sarathi.parivahan.gov.in/sarathiservice/pdf/PhotoSign.pdf", n: ["Sarathi Parivahan, Photo and Signature Scan & Upload Process", "सारथी परिवहन, फोटो और हस्ताक्षर स्कैन और अपलोड प्रक्रिया"], d: "" },
    files: [photo(10, 20, { px: [420, 525], cm: [3.5, 4.5], dpi: 300 }), sign(10, 20, { px: [256, 64], dpi: 300, say: ["black pen on white paper", "सफ़ेद कागज़ पर काला पेन"] })],
    rules: [["The photo must be recent (within six months), in colour, on a light, preferably white background.", "फोटो हाल की (छह महीने के अंदर), रंगीन और हल्के, हो सके तो सफ़ेद बैकग्राउंड पर हो।"], ["No cap, hat or dark glasses. With spectacles there must be no reflections and the eyes must be clearly visible.", "टोपी या काला चश्मा नहीं। चश्मा पहना हो, तो उस पर चमक न हो और आँखें साफ़ दिखें।"], ["Applicants who cannot sign give a thumb impression: women the right thumb, men the left.", "जो हस्ताक्षर नहीं कर सकते, वे अँगूठे का निशान लगाएँ: महिलाएँ दायाँ, पुरुष बायाँ।"], ["If the photo or signature is unclear, the application may be rejected or you are asked to upload it again.", "फोटो या हस्ताक्षर साफ़ न हो, तो आवेदन रद्द हो सकता है या दोबारा अपलोड करने को कहा जाता है।"]],
    faq: [],
  },
  {
    id: "passport", slug: "passport-photo-size", g: "id", name: ["Indian passport (Passport Seva)", "भारतीय पासपोर्ट (पासपोर्ट सेवा)"], short: ["Indian passport", "भारतीय पासपोर्ट"], org: "Ministry of External Affairs, Passport Seva",
    title: ["Indian Passport Photo Size: 630×810 Pixels (ICAO Rules)", "पासपोर्ट फोटो साइज़: 630×810 पिक्सल (ICAO नियम)"],
    h1: ["Indian passport photo size: 630 × 810 pixels", "भारतीय पासपोर्ट फोटो का साइज़: 630 × 810 पिक्सल"],
    src: { u: "https://mportal.passportindia.gov.in/pdf/Guidelines_for_ICAO_Compliant_Photographs_for_Passport_Applications.pdf", n: ["Passport Seva, Guidelines for ICAO Compliant Photographs", "पासपोर्ट सेवा, ICAO के अनुसार फोटो के निर्देश"], d: "" },
    files: [photo(0, 0, { px: [630, 810], face: 82, say: ["no KB limit in the guidelines", "निर्देश में KB की सीमा नहीं"] })],
    rules: [
      ["Colour photo, white background, 630 × 810 pixels. The face should take up 80 to 85% of the photo.", "रंगीन फोटो, सफ़ेद बैकग्राउंड, 630 × 810 पिक्सल। चेहरा फोटो के 80 से 85% हिस्से में हो।"],
      ["Look directly at the camera, eyes open, mouth closed, natural expression. Head straight and in the centre, from the top of the hair to the chin.", "सीधे कैमरे की ओर देखें, आँखें खुली, मुँह बंद, चेहरे का भाव सामान्य। सिर सीधा और बीच में हो, बालों के ऊपर से ठोड़ी तक दिखे।"],
      ["Take off your glasses to avoid reflections. No shadows on the face or behind it, no red eyes, no hair across the eyes.", "चमक से बचने के लिए चश्मा उतार दें। चेहरे पर या पीछे परछाईं न हो, आँखें लाल न दिखें, बाल आँखों पर न आएँ।"],
      ["Take the picture from about 1.5 metres, not closer.", "फोटो लगभग 1.5 मीटर की दूरी से लें, ज़्यादा पास से नहीं।"],
      ["The photo must not be altered with software. The tool only crops and scales it; it does not change your face or the background.", "फोटो को सॉफ़्टवेयर से बदला न गया हो। यह टूल केवल क्रॉप और साइज़ करता है; चेहरा या बैकग्राउंड नहीं बदलता।"],
      ["Head coverings only for religious reasons, with the face visible from chin to forehead and at both edges.", "सिर ढकना केवल धार्मिक कारण से, और चेहरा ठोड़ी से माथे तक और दोनों किनारों तक दिखना चाहिए।"],
    ],
    faq: [["Is 630×810 pixels the same as passport size 35×45 mm?", "The shape is the same (7:9). 630×810 pixels is the digital size Passport Seva names; printed at 35×45 mm it is about 457 dots per inch, sharp enough for any print.", "क्या 630×810 पिक्सल और 35×45 मिमी एक ही बात है?", "आकार एक ही है (7:9)। 630×810 पिक्सल पासपोर्ट सेवा का डिजिटल साइज़ है; 35×45 मिमी में छापने पर यह लगभग 457 DPI होता है, जो किसी भी प्रिंट के लिए काफ़ी साफ़ है।"]],
  },
];

for (const e of SPECS) { e.on = e.on || CHECKED; e.short = e.short || e.name; e.files = e.files.filter((f) => !f.skip); }
const keyOf = (f) => (f.k === "doc" ? (f.pdf ? "cert" : "id") : f.k);
/** The specs with the findings of watch-forms.js (data/form-watch.json) on top: a newer document whose limits are the same or
    clearly changed becomes the source (`news`); an unclear one is only announced (`alert`); a dead link is marked (`srcGone`). */
function applyWatch(specs, W) {
  const src = (W && W.src) || {}, found = (W && W.new) || {}, E = specs.map((e) => ({ ...e, files: e.files.map((f) => ({ ...f })) }));
  let changed = false;
  for (const e of E) {
    const r = src[e.id], n = found[e.id];
    if (r && r.u === e.src.u) { if (r.gone >= 3) e.srcGone = true; else if (r.ok > e.on && !n) e.on = r.ok; }
    if (!n || (n.changed ? n.d <= e.on : n.u === e.src.u || n.d <= (e.src.d || ""))) continue;
    if (n.unsure) { e.alert = n; continue; }
    const diff = [];
    for (const f of e.files) { const s = n.set && n.set[keyOf(f)]; if (s && (s[0] !== (f.min || 0) || s[1] !== f.max)) { diff.push([f.t, `${f.min ? f.min + "–" : ""}${f.max}`, `${s[0]}–${s[1]}`]); [f.min, f.max] = s; delete f.lims; changed = true; } }
    e.news = { ...n, diff };
    e.src = { u: n.u, n: [`${e.short[0]} Information Bulletin`, `${e.short[1]} सूचना बुलेटिन`], d: n.d }; e.on = n.seen; delete e.srcGone;
    for (const k of ["next", "nextTill", "later"]) delete e[k];
  }
  // answers typed by hand that name KB figures may now be wrong, also where they compare two exams
  if (changed) for (const e of E) if (e.site) e.faq = e.faq.filter((q) => !/\d ?KB/.test(q[1]));
  return E;
}
const EXAMS = applyWatch(SPECS, (() => { try { return JSON.parse(require("fs").readFileSync(process.env.FORM_WATCH || require("path").join(__dirname, "data", "form-watch.json"), "utf8")); } catch { return null; } })());
const GROUPS = { entrance: ["Entrance exams", "प्रवेश परीक्षाएँ"], central: ["Central government jobs", "केंद्र सरकार की भर्तियाँ"], bank: ["Bank jobs", "बैंक भर्तियाँ"], state: ["State exams", "राज्यों की परीक्षाएँ"], school: ["Schools", "स्कूल"], id: ["Identity papers", "पहचान के दस्तावेज़"] };
/** The page of the form behind an employer's name (job pages link to it), or null. */
const forOrg = (org, title) => { const e = EXAMS.find((x) => x.orgs && x.orgs.test(String(org || ""))) || null;
  return e && e.need && !e.need.test(String(title || "")) ? null : e; };                      // UPSC and India Post also hire through other forms
/** The same for the pages of /exam/ (exams.js slugs). RPF and AFCAT are left out: no official limits read for them. */
const BY_EXAM = [[/^ssc-/, "ssc"], [/^rrb-/, "rrb"], [/^ibps-/, "ibps"], [/^sbi-/, "sbi"], [/^rbi$/, "rbi"], [/^upsc-/, "upsc"], [/^ctet$/, "ctet"], [/^india-post-gds$/, "gds"], [/^gate$/, "gate"]];
const forExam = (slug) => { const m = BY_EXAM.find(([re]) => re.test(slug)); return m ? EXAMS.find((e) => e.id === m[1]) : null; };
module.exports = { EXAMS, SPECS, GROUPS, CHECKED, forOrg, forExam, applyWatch, keyOf };
