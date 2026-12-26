"use strict";
/* Sun and Moon for the festival pages: when a tithi begins and ends, when the Sun enters Capricorn, sunrise, sunset, dawn and
   moonrise of a town. Formulas from Jean Meeus, "Astronomical Algorithms" (chapters 22, 25 and 47). Compared with the PyEphem
   library for 2026–2029: tithis within a minute, sunrise and sunset within a minute (test/festivals.test.js holds samples).
   Times are JavaScript UTC milliseconds; ist() turns them into Indian time. No network, no data file. */
const DAY = 86400000, RAD = Math.PI / 180, sin = (d) => Math.sin(d * RAD), cos = (d) => Math.cos(d * RAD), mod = (x, n = 360) => ((x % n) + n) % n;
const DT = 70000;                                                              // Terrestrial Time minus UTC, about 70 seconds in the 2020s
const cent = (ms) => ((ms + DT) / DAY + 2440587.5 - 2451545) / 36525;           // Julian centuries of Terrestrial Time since 2000
/* Periodic terms of the Moon's longitude: D, M, M', F, coefficient in 0.000001 degree. */
const LON = [[0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758],
  [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720], [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888], [2, 1, 0, 0, -6766],
  [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036], [2, 0, 2, 0, 3994], [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665], [0, 1, -2, 0, -2689], [2, 0, -1, 2, -2602], [2, -1, -2, 0, 2390], [1, 0, 1, 0, -2348], [2, -2, 0, 0, 2236],
  [0, 1, 2, 0, -2120], [0, 2, 0, 0, -2069], [2, -2, -1, 0, 2048], [2, 0, 1, -2, -1773], [2, 0, 0, 2, -1595], [4, -1, -1, 0, 1215], [0, 0, 2, 2, -1110], [3, 0, -1, 0, -892], [2, 1, 1, 0, -810], [4, -1, -2, 0, 759], [0, 2, -1, 0, -713],
  [2, 2, -1, 0, -700], [2, 1, -2, 0, 691], [2, -1, 0, -2, 596], [4, 0, 1, 0, 549], [0, 0, 4, 0, 537], [4, -1, 0, 0, 520], [1, 0, -2, 0, -487], [2, 1, 0, -2, -399], [0, 0, 2, -2, -381], [1, 1, 1, 0, 351], [3, 0, -2, 0, -340],
  [4, 0, -3, 0, 330], [2, -1, 2, 0, 327], [0, 2, 1, 0, -323], [1, 1, -1, 0, 299], [2, 0, 3, 0, 294]];
/* Largest terms of its latitude (enough for the time of moonrise). */
const LAT = [[0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216],
  [2, 0, -2, -1, 4324], [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463], [2, -1, 0, 1, 2211], [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870], [4, 0, -1, -1, 1828], [0, 1, 0, 1, -1794]];
function moon(ms) {
  const T = cent(ms), L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T, D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T, M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T,
    N = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T, F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T, E = 1 - 0.002516 * T;
  const sum = (rows) => rows.reduce((s, [d, m, n, f, c]) => s + c * (m ? E ** Math.abs(m) : 1) * sin(d * D + m * M + n * N + f * F), 0);
  const lon = L + (sum(LON) + 3958 * sin(119.75 + 131.849 * T) + 1962 * sin(L - F) + 318 * sin(53.09 + 479264.29 * T)) / 1e6;
  // horizontal parallax from the largest distance terms
  const r = 385000.56 - 20905.355 * cos(N) - 3699.111 * cos(2 * D - N) - 2955.968 * cos(2 * D) - 569.925 * cos(2 * N);
  return { lon: mod(lon), lat: (sum(LAT) - 2235 * sin(L) + 382 * sin(313.45 + 481266.484 * T)) / 1e6, par: Math.asin(6378.14 / r) / RAD };
}
/** Longitude of the Sun without nutation (it moves both bodies alike), with aberration and the largest planetary terms. */
function sun(ms) {
  const T = cent(ms), M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T, U = T + 1;
  const C = (1.914602 - 0.004817 * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  const P = 0.00134 * cos(153.23 + 22518.7541 * U) + 0.00154 * cos(216.57 + 45037.5082 * U) + 0.002 * cos(312.69 + 32964.3577 * U) + 0.00179 * sin(350.74 + 445267.1142 * U) + 0.00178 * sin(231.19 + 20.2 * U);
  return mod(280.46646 + 36000.76983 * T + 0.0003032 * T * T + C + P - 0.00569);
}
const elong = (ms) => mod(moon(ms).lon - sun(ms));
/** The moment a rising angle f(ms) passes a target, nearest to near. days: how far to look on both sides. */
function cross(f, target, near, days = 4, step = DAY / 8) {
  const g = (t) => mod(f(t) - target + 180) - 180; let best = null;
  for (let t = near - days * DAY; t < near + days * DAY; t += step) {
    let a = t, b = t + step; const ga = g(a), gb = g(b); if (!(ga < 0 && gb >= 0 && gb - ga < 90)) continue;
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (g(m) < 0) a = m; else b = m; }
    if (best === null || Math.abs(b - near) < Math.abs(best - near)) best = b;
  }
  return best;
}
const noon = (iso) => Date.parse(`${iso}T06:30:00Z`);                          // midday in India
/** Tithi k (1–15 waxing, 15 = full moon, 16–30 waning, 30 = new moon) that lies nearest to midday of a date: { from, to, half }.
    half is its middle: the first half of a full-moon tithi is Bhadra. */
function tithi(k, iso) {
  const n = noon(iso); let to = cross(elong, mod(k * 12), n), from = cross(elong, (k - 1) * 12, to - DAY, 1.4); if (from === null) return null;
  // the tithi that holds midday, or else the one that is nearest to it
  if (from > n) { const t2 = cross(elong, mod(k * 12), n - 20 * DAY, 4); if (t2 && Math.abs(t2 - n) < Math.abs(from - n)) { to = t2; from = cross(elong, (k - 1) * 12, to - DAY, 1.4); } }
  return { from, to, half: cross(elong, (k - 1) * 12 + 6, (from + to) / 2, 1) };
}
/** Lahiri ayanamsa (the Indian national calendar), in degrees. */
const ayanamsa = (ms) => { const T = cent(ms); return 23.85709 + 1.396971 * T + 0.0003086 * T * T; };
/** The Sun's entry into a sidereal sign nearest to a date: 270 Capricorn (Makar Sankranti), 0 Aries (the solar new year in April).
    Almanacs differ by some minutes: say "about". */
const sankranti = (deg, iso) => cross((t) => sun(t) - ayanamsa(t), deg, noon(iso), 6, DAY / 2);
/** Nakshatra k (1–27, 22 = Shravana/Thiruvonam) that is nearest to midday of a date: { from, to }. */
const nakshatra = (k, iso) => { const f = (t) => moon(t).lon - ayanamsa(t), to = cross(f, mod(k * 360 / 27), noon(iso) + DAY / 2); return { from: cross(f, (k - 1) * 360 / 27, to - DAY, 1.5), to }; };
/** The new moon before a date (Islamic months begin with the first crescent one or two evenings later). */
const newMoon = (iso, back = 0) => { const t = noon(iso) - back * DAY; return cross(elong, 0, t, 16); };

/* ---- rising and setting ---- */
const obl = (ms) => 23.439291 - 0.0130042 * cent(ms);
const equ = (lon, lat, e) => ({ ra: mod(Math.atan2(sin(lon) * cos(e) - Math.tan(lat * RAD) * sin(e), cos(lon)) / RAD), dec: Math.asin(sin(lat) * cos(e) + cos(lat) * sin(e) * sin(lon)) / RAD });
const gmst = (ms) => mod(280.46061837 + 360.98564736629 * (ms / DAY + 2440587.5 - 2451545));
const altitude = (b, ms, la, lo) => { const H = gmst(ms) + lo - b.ra; return Math.asin(sin(la) * sin(b.dec) + cos(la) * cos(b.dec) * cos(H)) / RAD; };
const sunAlt = (ms, la, lo) => altitude(equ(sun(ms), 0, obl(ms)), ms, la, lo);
const moonAlt = (ms, la, lo) => { const m = moon(ms), a = altitude(equ(m.lon, m.lat, obl(ms)), ms, la, lo); return a - m.par * Math.cos(a * RAD); };
/** First time after ms at which alt() passes h upwards (up) or downwards. */
function pass(alt, h, up, ms, hours = 26, step = 600000) {
  for (let t = ms; t < ms + hours * 3600000; t += step) {
    const x = alt(t) - h, y = alt(t + step) - h; if (up ? !(x < 0 && y >= 0) : !(x >= 0 && y < 0)) continue;
    let a = t, b = t + step; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if ((alt(m) - h < 0) === up) a = m; else b = m; }
    return b;
  }
  return null;
}
const midnight = (iso) => Date.parse(`${iso}T00:00:00+05:30`);
/** Sunrise, sunset (upper edge, usual refraction) and the dawn at a depth of the Sun in degrees, in a town on a date. */
const sunrise = (iso, la, lo) => pass((t) => sunAlt(t, la, lo), -0.833, true, midnight(iso) + 3 * 3600000, 7);
const sunset = (iso, la, lo) => pass((t) => sunAlt(t, la, lo), -0.833, false, midnight(iso) + 15 * 3600000, 7);
const dawn = (iso, la, lo, deg) => pass((t) => sunAlt(t, la, lo), -deg, true, midnight(iso) + 2 * 3600000, 6);
const moonrise = (iso, la, lo) => pass((t) => moonAlt(t, la, lo), -0.5667 - 0.2725 * 0.95, true, midnight(iso) + 15 * 3600000, 12);

/** { d: "2027-03-21", h: 18, m: 22 } in Indian time, rounded to the minute. */
const ist = (ms) => { const x = new Date(Math.round(ms / 60000) * 60000 + 198e5); return { d: x.toISOString().slice(0, 10), h: x.getUTCHours(), m: x.getUTCMinutes() }; };
module.exports = { moon, sun, elong, tithi, sankranti, nakshatra, newMoon, ayanamsa, sunrise, sunset, dawn, moonrise, ist, DAY };
