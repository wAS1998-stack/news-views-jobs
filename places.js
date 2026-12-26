"use strict";
/* places.js — the town(s) a job is in, for JobPosting.jobLocation (Google for Jobs ranks and filters by place).
   The notice's location is free text ("Department of Nephrology, AIIMS, New Delhi", "Dahej (Gujarat), Kochi (Kerala)");
   given to Google as the "city" it geocodes to nothing, and on 25 Dec 2026 that was the case for 2,356 of 8,348 jobs.
   Only towns named in the job's own text are ever returned: nothing is guessed. "Name|alias|alias" — the first form is
   the one shown; a name used in two states sits in SHARED and counts only when the job's state is known. */
const DISTRICTS = require("./districts.js");
const REGION = {
  "andhra-pradesh": "Andhra Pradesh", "arunachal-pradesh": "Arunachal Pradesh", assam: "Assam", bihar: "Bihar", chhattisgarh: "Chhattisgarh", delhi: "Delhi", goa: "Goa",
  gujarat: "Gujarat", haryana: "Haryana", "himachal-pradesh": "Himachal Pradesh", jharkhand: "Jharkhand", karnataka: "Karnataka", kerala: "Kerala", "madhya-pradesh": "Madhya Pradesh",
  maharashtra: "Maharashtra", manipur: "Manipur", meghalaya: "Meghalaya", mizoram: "Mizoram", nagaland: "Nagaland", odisha: "Odisha", punjab: "Punjab", rajasthan: "Rajasthan",
  sikkim: "Sikkim", "tamil-nadu": "Tamil Nadu", telangana: "Telangana", tripura: "Tripura", "uttar-pradesh": "Uttar Pradesh", uttarakhand: "Uttarakhand", "west-bengal": "West Bengal",
  "jammu-kashmir": "Jammu and Kashmir", chandigarh: "Chandigarh", puducherry: "Puducherry", ladakh: "Ladakh", andaman: "Andaman and Nicobar Islands", lakshadweep: "Lakshadweep",
  dnhdd: "Dadra and Nagar Haveli and Daman and Diu",
};
const CITIES = {
  "andhra-pradesh": "Visakhapatnam|vizag|vishakhapatnam, Vijayawada, Guntur, Tirupati|tirupathi, Nellore, Kurnool, Rajahmundry|rajamahendravaram, Kakinada, Kadapa|cuddapah, Anantapur, Eluru, Ongole, Chittoor, Amaravati|amaravathi, Machilipatnam, Sriharikota, Tadepalligudem, Mangalagiri",
  "arunachal-pradesh": "Itanagar, Naharlagun, Pasighat, Tawang, Ziro, Nirjuli, Jote",
  assam: "Guwahati|gauhati, Silchar, Dibrugarh, Jorhat, Tezpur, Nagaon, Tinsukia, Bongaigaon, Dispur, Namrup, Kokrajhar, Sivasagar|sibsagar, Goalpara, Dhubri, Karimganj, Duliajan, Changsari, Diphu",
  bihar: "Patna, Gaya, Bodh Gaya, Muzaffarpur, Bhagalpur, Darbhanga, Purnia|purnea, Begusarai, Barauni, Motihari, Hajipur, Pusa, Samastipur, Katihar, Munger, Sasaram, Bettiah, Siwan, Nalanda, Rajgir",
  chhattisgarh: "Naya Raipur|nava raipur, Raipur, Bhilai, Durg, Korba, Jagdalpur, Raigarh, Ambikapur, Rajnandgaon, Dhamtari, Kanker, Dantewada, Kondagaon, Janjgir",
  delhi: "New Delhi|n. delhi, Delhi|dwarka|rohini|narela|okhla",
  goa: "Panaji|panjim, Porvorim, Taleigao, Margao|madgaon, Vasco da Gama|vasco-da-gama|vasco, Ponda, Mapusa, Bambolim, Mormugao",
  gujarat: "Ahmedabad|amdavad, Gandhinagar, Surat, Vadodara|baroda, Rajkot, Bhavnagar, Jamnagar, Junagadh, Bhuj, Gandhidham, Kandla, Navsari, Mehsana, Vapi, Bharuch, Dahej, Ankleshwar, Surendranagar, Porbandar, Palanpur, Godhra, Morbi, Valsad, Vallabh Vidyanagar, Hazira, Dantiwada|sardarkrushinagar|sardarkrushi nagar, Mundra",
  haryana: "Gurugram|gurgaon, Faridabad, Rohtak, Hisar|hissar, Karnal, Panipat, Ambala, Kurukshetra, Panchkula, Sonipat|sonepat, Manesar, Yamunanagar|yamuna nagar, Rewari, Sirsa, Jhajjar, Bhiwani, Jind, Kaithal, Palwal, Narnaul, Mahendragarh|mahendergarh, Nuh, Murthal",
  "himachal-pradesh": "Shimla|simla, Dharamshala|dharamsala, Solan, Kangra, Kullu, Manali, Palampur, Chamba, Nahan, Sundernagar, Dalhousie",
  jharkhand: "Ranchi, Jamshedpur, Dhanbad, Bokaro|bokaro steel city, Deoghar, Hazaribagh|hazaribag, Giridih, Dumka, Palamu, Chaibasa, Medininagar|daltonganj, Latehar",
  karnataka: "Bengaluru|bangalore, Mysuru|mysore, Mangaluru|mangalore, Hubballi|hubli, Dharwad, Belagavi|belgaum, Kalaburagi|gulbarga, Shivamogga|shimoga, Tumakuru|tumkur, Davanagere|davangere, Ballari|bellary, Vijayapura|bijapur karnataka, Bidar, Udupi, Manipal, Karwar, Kaiga, Raichur, Hosapete|hospet, Chitradurga, Kolar, Mandya, Bagalkot, Gadag, Haveri, Surathkal, Challakere, Yadgir|yadgiri, Koppal, Chikkaballapura|chikkaballapur",
  kerala: "Thiruvananthapuram|trivandrum, Kochi|cochin, Kozhikode|calicut, Thrissur|trichur, Kollam|quilon, Kannur|cannanore, Alappuzha|alleppey, Kottayam, Palakkad|palghat, Kasaragod|kasargod, Malappuram, Ernakulam, Kalamassery, Pathanamthitta, Idukki, Wayanad, Chengannur, Udyogamandal, Peechi, Vallarpadam, Kayamkulam",
  "madhya-pradesh": "Bhopal, Indore, Jabalpur, Gwalior, Ujjain, Dewas, Satna, Ratlam, Rewa, Singrauli, Chhindwara, Khandwa, Khargone, Mandsaur, Neemuch, Mhow|dr. ambedkar nagar, Amarkantak, Itarsi, Hoshangabad|narmadapuram, Katni, Vidisha, Sehore, Morena, Betul, Balaghat, Damoh, Guna",
  maharashtra: "Navi Mumbai|new mumbai, Mumbai|bombay|parel|trombay|andheri|bandra|worli|colaba|powai|borivali|dadar, Pune|poona, Nagpur, Nashik|nasik, Thane, Chhatrapati Sambhajinagar|sambhajinagar|sambhaji nagar, Solapur|sholapur, Kolhapur, Amravati, Nanded, Akola, Jalgaon, Latur, Ahilyanagar|ahmednagar, Wardha, Yavatmal, Ratnagiri, Satara, Sangli, Tarapur, Deolali, Lonavala, Kalyan, Panvel, Palghar, Chandrapur, Dhule, Jalna, Parbhani, Gondia, Bhandara, Gadchiroli, Buldhana, Washim, Hingoli, Beed, Dharashiv|osmanabad, Kharghar, Rahuri, Dapoli",
  manipur: "Imphal, Churachandpur, Ukhrul, Senapati, Thoubal",
  meghalaya: "Shillong, Tura, Umiam|barapani, Jowai, Nongpoh",
  mizoram: "Aizawl, Lunglei, Champhai, Kolasib",
  nagaland: "Kohima, Dimapur, Lumami, Mokokchung, Mon",
  odisha: "Bhubaneswar|bhubaneshwar, Cuttack|kataka, Rourkela, Berhampur|brahmapur, Sambalpur, Balasore|baleswar|baleshwar, Paradip|paradeep, Angul, Jajpur, Koraput, Bhawanipatna, Dhenkanal, Kendrapara, Jharsuguda, Rayagada, Baripada, Burla, Khordha|khurda, Bhadrak, Keonjhar|kendujhar",
  punjab: "Ludhiana, Amritsar, Jalandhar, Patiala, Mohali|sas nagar|s.a.s. nagar|sahibzada ajit singh nagar|s. a. s. nagar, Bathinda|bhatinda, Ropar|rupnagar, Pathankot, Ferozepur|firozpur, Hoshiarpur, Gurdaspur, Kapurthala, Moga, Sangrur, Longowal, Faridkot, Fazilka, Muktsar",
  rajasthan: "Jaipur, Jodhpur, Udaipur, Kota, Ajmer, Bikaner, Alwar, Bharatpur, Bhilwara, Sikar, Pilani, Jaisalmer, Barmer, Sri Ganganagar|ganganagar, Kishangarh, Rawatbhata, Banswara, Chittorgarh, Dungarpur, Tonk, Pali Marwar, Nagaur, Jhunjhunu, Churu, Hanumangarh, Mount Abu, Pokhran|pokaran",
  sikkim: "Gangtok, Namchi, Pakyong, Majitar",
  "tamil-nadu": "Chennai|madras, Coimbatore, Madurai, Tiruchirappalli|trichy|tiruchirapalli|tiruchi, Salem, Tirunelveli, Vellore, Thanjavur|tanjore, Thoothukudi|tuticorin, Kalpakkam, Kancheepuram|kanchipuram, Neyveli, Ooty|udhagamandalam|udagamandalam|coonoor, Karaikudi, Dindigul, Erode, Tiruppur|tirupur, Krishnagiri, Nagercoil, Cuddalore, Namakkal, Dharmapuri, Hosur, Chengalpattu, Tambaram, Avadi, Tiruvallur|thiruvallur, Villupuram|viluppuram, Virudhunagar, Theni, Sivakasi, Ranipet, Tiruvannamalai|thiruvannamalai, Thiruvarur|tiruvarur, Karur, Kanyakumari|kanniyakumari, Ramanathapuram, Pudukkottai|pudukottai, Tiruchendur, Rajapalayam, Mahendragiri, Thirumayam, Perambalur, Ariyalur, Nagapattinam",
  telangana: "Hyderabad, Secunderabad, Warangal, Hanamkonda|hanumakonda, Nizamabad, Karimnagar, Khammam, Ramagundam, Nalgonda, Mahabubnagar, Adilabad, Siddipet, Sangareddy, Medchal, Bibinagar, Suryapet, Mulugu, Kothagudem, Mancherial",
  tripura: "Agartala|suryamaninagar, Dharmanagar, Kailashahar, Ambassa",
  "uttar-pradesh": "Greater Noida, Noida, Lucknow, Kanpur, Varanasi|banaras|benares, Prayagraj|allahabad, Agra, Meerut, Ghaziabad, Bareilly, Aligarh, Moradabad, Gorakhpur, Jhansi, Ayodhya|faizabad, Mathura, Saharanpur, Raebareli|rae bareli|rai bareli, Muzaffarnagar, Shahjahanpur, Firozabad, Etawah, Saifai, Mirzapur, Sonbhadra, Bijnor, Deoria, Ballia, Azamgarh, Ghazipur, Jaunpur, Sultanpur, Barabanki, Unnao, Hapur, Rampur, Amethi, Sitapur, Gonda, Bahraich, Basti, Banda, Etah, Kushinagar, Chitrakoot, Orai, Lalitpur, Izatnagar, Babina",
  uttarakhand: "Dehradun|dehra dun, Haridwar|hardwar, Roorkee, Nainital, Haldwani, Rishikesh, Pantnagar, Almora, Pithoragarh, Kashipur, Mussoorie, Rudrapur, Tehri, Chamoli, Joshimath, Kotdwar, Ranikhet, Lansdowne",
  "west-bengal": "Kolkata|calcutta|salt lake|bidhannagar|bidhan nagar, Howrah, Kharagpur, Durgapur, Siliguri, Asansol, Kalyani, Bardhaman|burdwan, Haldia, Darjeeling, Barrackpore, Malda|english bazar, Cooch Behar|coochbehar, Jalpaiguri, Shantiniketan|santiniketan, Chittaranjan, Farakka, Midnapore|medinipur, Bankura, Purulia, Mohanpur, Shibpur, Krishnanagar, Berhampore, Alipurduar, Kalimpong, Hooghly|hugli, Suri",
  "jammu-kashmir": "Srinagar, Jammu, Katra, Awantipora|awantipur, Udhampur, Budgam|badgam, Anantnag, Baramulla, Kathua, Samba, Vijaypur, Pulwama, Kupwara, Rajouri, Poonch",
  chandigarh: "Chandigarh", puducherry: "Puducherry|pondicherry, Karaikal, Mahe", ladakh: "Leh, Kargil", andaman: "Port Blair|sri vijaya puram", lakshadweep: "Kavaratti", dnhdd: "Daman, Diu, Silvassa",
};
/* names that belong to two states, or that are ordinary words: only with the state known from the job itself */
const SHARED = {
  bilaspur: { chhattisgarh: "Bilaspur", "himachal-pradesh": "Bilaspur" }, hamirpur: { "himachal-pradesh": "Hamirpur", "uttar-pradesh": "Hamirpur" }, aurangabad: { maharashtra: "Aurangabad", bihar: "Aurangabad" },
  pratapgarh: { "uttar-pradesh": "Pratapgarh", rajasthan: "Pratapgarh" }, balrampur: { "uttar-pradesh": "Balrampur", chhattisgarh: "Balrampur" }, bishnupur: { manipur: "Bishnupur", "west-bengal": "Bishnupur" },
  hassan: { karnataka: "Hassan" }, anand: { gujarat: "Anand" }, sagar: { "madhya-pradesh": "Sagar" }, puri: { odisha: "Puri" }, mandi: { "himachal-pradesh": "Mandi" }, una: { "himachal-pradesh": "Una" }, saran: { bihar: "Saran" },
  chapra: { bihar: "Chapra" }, mau: { "uttar-pradesh": "Mau" }, pali: { rajasthan: "Pali" }, bhuj: { gujarat: "Bhuj" }, ramgarh: { jharkhand: "Ramgarh" }, bijapur: { karnataka: "Vijayapura", chhattisgarh: "Bijapur" },
  dhar: { "madhya-pradesh": "Dhar" }, seoni: { "madhya-pradesh": "Seoni" }, rampurhat: { "west-bengal": "Rampurhat" }, fatehpur: { "uttar-pradesh": "Fatehpur" }, sidhi: { "madhya-pradesh": "Sidhi" }, nahan: { "himachal-pradesh": "Nahan" },
};
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const titleCase = (s) => s.replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
const FIND = new Map();      // written form -> { name, slug, major }
for (const [slug, list] of Object.entries(CITIES)) for (const entry of list.split(",")) {
  const [name, ...alias] = entry.trim().split("|").map((x) => x.trim());
  for (const a of [name, ...alias]) FIND.set(a.toLowerCase(), { name, slug, major: true });
}
for (const [low, slug] of DISTRICTS.entries()) if (!FIND.has(low) && !SHARED[low]) FIND.set(low, { name: titleCase(low), slug, major: false });
const FORMS = [...new Set([...FIND.keys(), ...Object.keys(SHARED)])].sort((a, b) => b.length - a.length);
// "Raebareli Road, Lucknow" is in Lucknow, "Bank of Baroda" is anywhere
const RE = new RegExp(`(?<![a-z]|bank of |university of )(${FORMS.map(reEsc).join("|")})(?![a-z]| (?:road|rd|marg|highway|bypass|chowk|gate|street|bagh)\\b)`, "g");

const TERRITORY = /\bjammu\b(?: division)?[\s,/&]*(?:\([a-z ]*\)[\s,/&]*)?(?:and |&amp; |& )?\s*kashmir\b(?: division)?|\b(?:dadra (?:and|&) nagar haveli (?:and|&) )?daman (?:and|&) diu\b/g;
/** The towns a text names → [{ name, region, slug }], in the order written, at most `max`. `slugs`: the states the job is
    known to be in (none = unknown); a town of another state is then ignored ("Ambedkar Nagar Hospital, New Delhi"). */
function placesIn(text, slugs = [], max = 5) {
  const low = String(text || "").toLowerCase().replace(/\s+/g, " ");
  const known = slugs.filter((s) => s && s !== "all-india");
  let hits = [];
  // the name of a territory is not the town in it: "Jammu and Kashmir" is not Jammu (26 Dec 2026: 20 open jobs told Google so), "Daman and Diu" is neither
  for (const m of low.replace(TERRITORY, (x) => "#".repeat(x.length)).matchAll(RE)) {
    const form = m[1], sh = SHARED[form];
    if (sh) {                                                      // the state the text names, else the only one of the job's states that has the town
      const named = Object.keys(sh).filter((k) => low.includes(REGION[k].toLowerCase())), mine = known.filter((k) => sh[k]), s = named.length === 1 ? named[0] : mine.length === 1 ? mine[0] : "";
      if (s) hits.push({ name: sh[s], slug: s, major: true }); continue; }
    hits.push(FIND.get(form));
  }
  if (known.length) hits = hits.filter((h) => known.includes(h.slug) || !(h.slug in REGION) || UT.has(h.slug));
  // the text names one of the states ("..., Patna, Kendujhar, Odisha"): the towns of that state
  if (new Set(hits.map((h) => h.slug)).size > 1) {
    const city = (h) => h.slug === "delhi" || UT.has(h.slug);      // "Pune; New Delhi": Delhi here is a town, not the state of Pune
    if (hits.some((h) => !city(h) && low.includes(REGION[h.slug].toLowerCase()))) hits = hits.filter((h) => city(h) || low.includes(REGION[h.slug].toLowerCase()));
  }
  // several states and no other clue: the well-known towns ("ambedkar nagar" is a district of UP and a colony in Delhi)
  if (new Set(hits.map((h) => h.slug)).size > 1 && hits.some((h) => h.major)) hits = hits.filter((h) => h.major);
  const out = [], seen = new Set();
  for (const h of hits) { const k = h.name + "|" + h.slug; if (!seen.has(k)) { seen.add(k); out.push({ name: h.name, region: REGION[h.slug], slug: h.slug }); } }
  // "Dwarka, New Delhi" / "Delhi, New Delhi" is one place
  const nd = out.some((p) => p.name === "New Delhi") ? out.filter((p) => p.name !== "Delhi") : out;
  return nd.slice(0, max);
}
const UT = new Set(["chandigarh", "puducherry", "ladakh", "andaman", "lakshadweep", "dnhdd"]);

/* Jobs abroad (chairs of Indian studies, embassies, Kendriya Vidyalayas): the country of the place, not India. */
const ABROAD = { "south africa": "ZA", kazakhstan: "KZ", tanzania: "TZ", "dar es salaam": "TZ", nepal: "NP", kathmandu: "NP", bhutan: "BT", thimphu: "BT", "sri lanka": "LK", colombo: "LK", bangladesh: "BD", dhaka: "BD", maldives: "MV", mauritius: "MU",
  "united kingdom": "GB", london: "GB", "united states": "US", germany: "DE", france: "FR", japan: "JP", tokyo: "JP", russia: "RU", moscow: "RU", "united arab emirates": "AE", dubai: "AE", "abu dhabi": "AE", oman: "OM", muscat: "OM", kuwait: "KW", qatar: "QA", doha: "QA",
  "saudi arabia": "SA", riyadh: "SA", iran: "IR", tehran: "IR", vietnam: "VN", hanoi: "VN", indonesia: "ID", jakarta: "ID", bali: "ID", thailand: "TH", bangkok: "TH", malaysia: "MY", singapore: "SG", myanmar: "MM", yangon: "MM", kenya: "KE", nairobi: "KE",
  uzbekistan: "UZ", tashkent: "UZ", tajikistan: "TJ", mongolia: "MN", egypt: "EG", cairo: "EG", israel: "IL", brazil: "BR", mexico: "MX", canada: "CA", australia: "AU", zanzibar: "TZ", uganda: "UG", "trinidad": "TT", guyana: "GY", suriname: "SR", fiji: "FJ", astana: "KZ", montpellier: "FR", paris: "FR", berlin: "DE", washington: "US", geneva: "CH", beijing: "CN", seoul: "KR", helsinki: "FI", finland: "FI", "phnom penh": "KH", cambodia: "KH", "new york": "US", amman: "JO", jordan: "JO", "kuala lumpur": "MY", switzerland: "CH", italy: "IT", rome: "IT" };
const AWAY = new RegExp(`(?<![a-z])(${Object.keys(ABROAD).sort((a, b) => b.length - a.length).join("|")})(?![a-z])(?! (?:road|marg|street|hostel|house|colony|nagar|bhawan))`);
/** A location abroad → { country: "KZ", town: "Astana" | "" }, or null (in India, unknown, or "India or abroad"). */
function abroad(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim(), low = t.toLowerCase();
  if (/\bindia\b|\babroad\b/.test(low) || placesIn(t).length) return null;      // "Dhaka Hostel, Mukherjee Nagar, Delhi" is in Delhi
  const m = low.match(AWAY); if (!m) return null;
  const first = t.split(/[,;(]/)[0].trim();
  const town = /^[A-Z][a-z]+(?:[ -][A-Za-z][a-z]+){0,3}$/.test(first) && !COUNTRY.has(first.toLowerCase()) && !/\b(any|anywhere|mission|embassy|project|campus|centre|school|office)\b/i.test(first) ? first : "";
  return { country: ABROAD[m[1]], town };
}
const COUNTRY = new Set(["south africa", "kazakhstan", "tanzania", "nepal", "bhutan", "sri lanka", "bangladesh", "maldives", "mauritius", "united kingdom", "united states", "germany", "france", "japan", "russia", "united arab emirates", "oman",
  "kuwait", "qatar", "saudi arabia", "iran", "vietnam", "indonesia", "thailand", "malaysia", "myanmar", "kenya", "uzbekistan", "tajikistan", "mongolia", "egypt", "israel", "brazil", "mexico", "canada", "australia", "uganda", "trinidad", "guyana", "suriname", "fiji"]);

/** Every written form of a town or district → [form, name, state], for the "jobs near me" finder ("bangalore" → Bengaluru). */
const forms = () => [...[...FIND].map(([f, x]) => [f, x.name, x.slug]), ...Object.entries(SHARED).flatMap(([f, x]) => Object.entries(x).map(([s, n]) => [f, n, s]))];
module.exports = { placesIn, abroad, forms, REGION, _count: FIND.size };
