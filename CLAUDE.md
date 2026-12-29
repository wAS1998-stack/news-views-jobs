# CLAUDE.md — News-Views (news-views.in + Android app)

Read this first in every session. The owner has given **full hands-off approval**: make changes, commit and push to
`main` without asking. The goal is traffic (target: 2 million visits/month) and, from now on, ad revenue — without
hurting users or breaking Google's policies.

## What this repo is
- **news-views.in** — an Indian government-jobs (sarkari naukri) site in English + Hindi. A static site, built by
  `node build.js` from `data/*.json` into `dist/`, and hosted on **Cloudflare Pages**, which builds and deploys every
  push to `main`.
- **Android app** (`android/`) — native Kotlin + Jetpack Compose. Package `in.newsviews.app`. Its "backend" is the
  same build: `build.js` writes a static JSON feed to `/app/v1/` (index.json, j/<id>.json, u/<id>.json).
  The index carries short list titles (`tc`/`thc`, from `shortTitle()`), categories (`c`, from `APP_CATS`, sent as
  `cats` so chips can change without an app update), walk-in flag `w`, Hindi post names `ph`, the last 14 daily quizzes
  (`quizzes`; questions in `/app/v1/q/<id>.json`, from data/quiz.json) and the `ads` switches. Fields are additive:
  never rename or remove one (old app versions read it); bump `APP_API` only for a breaking change.
- **Automation** — GitHub Actions fetch new notifications, enrich them with AI, rebuild and notify search engines,
  Telegram and app users, around the clock.

## Map of the code
| Path | What it does |
|---|---|
| `config.json` | The one settings file: site URL, feeds, caps, **ads** (`adsenseId`, `adsenseSlot`, `admob`, `appAds`), crawl switches |
| `build.js` | The whole site generator: pages, sitemaps, schema (JobPosting, NewsArticle), redirects, robots, app feed, ads.txt / app-ads.txt |
| `fetch-jobs.js`, `watch.js`, `lib.js` | Pull job/result notices from feeds and official sites; `classify()` sorts jobs vs results; `isDuplicate()` merges twins |
| `enrich-jobs.js`, `due.js`, `hindi.js` | AI enrichment (summaries, eligibility, Hindi) within daily cost caps |
| `push-notify.js` | Firebase topic alerts to the app after each build (topics `s-central` for central/all-India jobs — the app's "Central Government" choice, on by default — `s-<state>`/`s-any`, `q-<level>`, `l-en`/`l-hi`, `results`, `o-<department>` for followers — same slug rule in the app's `orgSlug` — and `digest`, one evening summary per state a day. Budgets are per audience: ≤2 jobs per state per build, ≤4 per state and ≤5 central per IST day, "All states" phones (`s-any`) the biggest ≤2 per build / ≤4 per day of the state jobs (`ja:<id>` in pushed.json; until 12 Nov every state job carried the s-any clause and default phones got 53–96 alerts a day), results 3/6, followers results-first ≤5 per department a day; headline-only jobs (`L.factless`) wait until their notice is read; "Result declared" only from the English headline; quiet hours 22:00–07:00 IST, unsent items stay eligible for a day) |
| `notify-search.js`, `indexnow.js`, `gsc.js`, `google.js` | IndexNow (new jobs; every other sitemap page once, again when its date moved and a week passed: `data/indexnow-sent.json`), Search Console data, Google APIs |
| `places.js` | Town / district / state found in a notice's own text (`placesIn`, `abroad`), for JobPosting `jobLocation`. Towns that exist in two states (Bilaspur, Aurangabad, Udaipur; `SHARED_TOWNS` in build.js) count only for the state the text names |
| `near.js`, `data/towns.json`, `data/city-pages.json` | Government jobs by town: `/jobs-near-me/` (a finder by distance: type a town or use the phone's location; runs in the browser from `/near.json` + `/towns.json`) and `/jobs-in/<town>/` (45 towns on 26 Dec: open jobs with filter and sort, who recruits there, central pay there, state-wide recruitments, towns nearby). All computed from our listings at every build. The town of a job comes from `jobPlaces()` (build.js, on top of places.js), the same places JobPosting tells Google, so a better place rule improves both. A town gets its page by itself (`choose()`: 6 open jobs and 30 notices in 90 days, 20 for a city of class X or Y; config `minCityJobs`, `minCityNotices`) and keeps it for good: `city-pages.json` remembers it and the bots commit that file; a page with no open job stays and is noindex until the next one. Delhi = `/state/delhi/`. `GROUP` = places that count for a bigger town (Secunderabad → Hyderabad), `ALSO` = the older name in titles. `towns.json` = 4,000 towns of GeoNames (CC BY 4.0, credit on the pages); a town added to places.js needs its position there (`own`). Links: home, footer, states index, state pages, topic hubs, the "related" list of each job. `test/near.test.js` |
| `/feeds/jobs.xml`, `/feeds/jooble.xml` | `jobFeeds()` in build.js: every open vacancy we have read, for job search engines (Jooble, Jora, Careerjet… fetch them daily and send visitors free of charge). Same facts as the page's JobPosting. noindex; linked from /contact/. The owner has to submit the addresses once per engine (sign-up needed) |
| `districts.js` | District → state table and state-government web addresses, used by `statesOf()` (build.js) only where a job would otherwise fall into All India / Central (that bucket feeds the default-on `s-central` alert). Central bodies (`CENTRAL_BODY`) and national banks never use it. Leave out names shared by two states or that are common words; `test/districts.test.js` checks |
| `tools.js`, `krutidev.js`, `typingtest.js` | Tool pages (salary calculators, Kruti Dev converter, typing tests) and both hubs (`/tools/`, `/hi/tools/`) |
| `retire.js` | Six retirement calculators in English and Hindi: pension, commutation, gratuity, leave encashment, UPS vs NPS, 8th CPC pension. One formula block (`ENGINE`) runs in the browser and in the build (examples, tables); `test/retire.test.js` checks it against official illustrations. The DA rate comes from da.js. The rules and their sources are listed at the top with the day they were checked: re-check gratuity limits, the 15-year commutation rule, UPS deadlines and the text `CPC8` when the 8th Pay Commission reports (due around May 2027) |
| `holidays.js`, `holiday-pages.js`, `data/holidays/` | Holiday calendars (`/holidays/<year>/…`, Hindi under `/hi/holidays/`): central list, 30 state and UT lists, bank days, months, long-weekend planner, PDF, `.ics`, pictures (og.js). `<year>.json` holds only dates typed from the signed orders (one line per holiday, `source` = the order); weekdays, counts, long weekends and FAQ are computed. A note that ends in "only" (one district, women employees) is listed but is no day off for all; "half-day …" is listed and never a day off; `niOnly` = only the bank (NI Act) notification is known (Delhi); `restrictedCount` = the order's own count when a two-day festival counts once. **Next year:** DoPT issues the central list in June–July, most states in November–December: add `data/holidays/2028.json` in the same shape (a list needs `rulesHi` for a Hindi page; Hindi names in `names-hi.json`); `/holidays/` then forwards to the current year by itself. Copies of most orders: `library.labourcodescompliance.com/Holiday_List/<year>/<State>.pdf` (not Tripura, Sikkim, Chandigarh, J&K, Ladakh). Still missing for 2027: Tripura's and Chandigarh's office lists, Ladakh, Delhi's office list, Punjab's bank order. States differ on purpose (Diwali 28/29 Oct, Holi 22/23/24 Mar 2027): never "correct" one from another. `test/holidays.test.js` checks it |
| `festivals.js`, `astro.js`, `cities.js` | Festival pages of the holiday section (`/holidays/<year>/holi/` … 27 festivals, hub `/holidays/<year>/festivals/`, Hindi under `/hi/`): on which day each government closes for the festival, where the banks close, the long weekend, and how the date comes about. Built by holiday-pages.js from the same year file, so a new year's lists give their festival pages by themselves. Every date is one an order prints and none is called the right one. `FESTS` holds how a festival is recognised in the lists (`re`, `not`), its main day and side days (`parts`; the fourth value true = counts as the main day, e.g. Pongal for Sankranti), the tithis to show and the sentences on the date, which must stay true for any year. An order that prints a date and a weekday that do not match (Telangana 2027) is shown with its note and never counted. `astro.js` computes tithi, Sankranti, nakshatra, new moon, sunrise, sunset, dawn and moonrise (Meeus; checked against PyEphem and almanacs, `test/festivals.test.js`); `cities.js` = 133 towns (GeoNames, CC BY 4.0). The time of worship is the part of the day almanacs use (Nishita, Madhyahna, Aparahna, Pradosh), cut to the tithi, for Delhi |
| `ramzan.js`, `fetch-ramzan.js`, `data/ramzan.json` | Ramzan timetable (`/ramzan-time-table/`, 12 city pages, Hindi under `/hi/`): sehri and iftar for 133 towns or the visitor's own place, picture and PDF drawn in the browser (with the name of a mosque or shop and minutes of caution), share button. All computed: sehri ends with the Sun 18° below the horizon, iftar at sunset, rounded to the safe side (within a minute of the tables newspapers printed in 2026). The first fast follows from the new moon (`crescent()` in festivals.js gives the right day for 2021–2026) and stays "expected" until `fetch-ramzan.js` finds three newspapers that name the day (asked only in those three days; Kerala and coastal Karnataka may begin earlier, so a visitor can choose). Four days after Eid the pages turn to the next year by themselves. `linkFor()` shows the links on the home page, footer, Eid page and festival list from 75 days before until Eid. `test/ramzan.test.js` |
| `exam-calendar.js`, `exam-dates.js`, `data/exam-calendar.json` | Exam calendar (`/exam-calendar/` = every exam month by month with search and a saved list, 18 body pages such as `/exam-calendar/upsc/`, 13 of them also in Hindi, `.ics` files, pictures). The JSON holds only dates typed from the official calendars (`docs` = the document, `site`, `D.read` = the day all were read; a row: `n`/`h` name, `s` short name for sentences, `d` day(s) "2027-01-20..2027-01-24,2027-01-28" or `m` month(s) + `wk`, `no`/`last` notification and last date, `p` posts, `k` = pet/skill/interview, `re` = headlines that speak of this exam). `gather()` lays our own notices over it at every build: a newer exam-date or admit-card notice moves a row ("Changed dates") or gives a month-only row its days, exams no calendar lists come from `exam-dates.js` (dates are read only from sentences that say the exam is held then; a vacancy's `exam_date` is only the FIRST day unless its text names the day, so it shows "from …"; only recruitments with a written exam, 100+ posts). `pending` = calendars that are not out yet (SSC 2027-28, RRB 2027, IBPS 2027-28, UPPSC, RPSC, MPSC): `watch-calendars.js` (next row) notices them by itself; still type RRB, UPPSC, RPSC and MPSC in when they are out (scans and Kruti Dev text it cannot read): add the rows or a body, move the entry out of `pending`, set `read`. HSSC announces April–December 2027 in February. Official sites that refuse us: the same PDF bytes on two independent sites with the official file name count as the document. `forExam`, `forOrg`, `stateLink`, `home` link the pages from exam, job, update, state and home pages; `ofBody()` decides the body (SSC is the central commission only, never HSSC / OSSC / BSSC). For 2028: new `year`, new rows, the groups in `SEASONS` (build.js). `test/exam-calendar.test.js` |
| `date-sheet.js`, `data/date-sheets.json` | Board exam date sheets (`/date-sheet/` hub, one page per board and class such as `/date-sheet/cbse-class-12/`; CBSE, UP, Bihar, MP and Chhattisgarh also in Hindi): 27 sheets of 13 boards for 2027, with a maker for the visitor's own date sheet (subjects, gap before each paper, picture, PDF, phone calendar, share link). The JSON holds only what the boards' papers print: `boards` (`on`/`on12` = day of the paper, `u`/`u12` = the PDF, `copy` pages, `rules` [en, hi]), `sheets` (rows `"2027-02-17 L | 041=Mathematics Standard"`: day, sitting from `t`, code=subject, `@group` for a subject with several papers; `main`/`pick`/`sets` = subject keys; `info` kinds `prac`, `admit`, `result`, `note`, and `moved` = the box "Dates changed"), `others` (boards without a full sheet), `hi` (Hindi subject names: every subject of a Hindi board needs one). Gaps, days left, next paper, holidays, FAQ and titles are computed. **Boards change dates after the first paper**: before typing a sheet look for a later revised version or a corrigendum, and prefer the board's language (English reports mistranslated the Chhattisgarh table). The addresses carry no year: from October 2027 on type the 2028 papers into the same file (`year`, `read`, rows). Not in yet: AP and Telangana SSC, Kerala, Punjab, Assam, Odisha, Rajasthan, Jharkhand. `test/date-sheet.test.js` |
| `watch-datesheets.js`, `data/date-sheet-watch.json` | Notices changed date sheets without anyone's work and without AI (update-jobs.yml, twice a day until the last paper): three papers that report a revision within four days (tested on two seasons: every real change, no false alarm), or a newer paper in the lists of CBSE, Maharashtra or Gujarat. The pages of that board and class then say so at the top and link the board; the dates themselves are **not** changed (CBSE's paper is a scan), so when `news` in that file is not empty: read the new paper, type it, set `on`/`on12` (the finding then drops by itself) and add a `moved` line. `out` = the date sheet of a missing board is reported |
| `watch-calendars.js`, `calendar-docs.js`, `data/calendar-watch.json` | Follows the calendars without anyone's work and without AI (update-jobs.yml; every 3 hours December–March, else twice a day). A pending calendar is **out** when our own update brings it with an official link, or when four papers report it within four days (`reported()`: right on SSC, IBPS and RRB last season, silent on every "expected soon" headline since October). Then the page says so and links it; for SSC and IBPS it also looks for the PDF (their own site, or pages that carry the official file: accepted from the official address, from two sites, or once the release is reported), reads it with `calendar-docs.js` and puts its exams on the page (`late` in the JSON = title and wording after that). The readers refuse a document when a serial number, weekday or column does not fit. UPSC's and NTA's own documents are read daily and an exam with a new day is moved (`moves`). `apply()` lays all this over the typed JSON at build time; an entry is dropped once the calendar is typed. A newer "calendar" notice of a typed body shows as a box with its link. adda247 and its sister sites refuse automated reading: leave them out. `test/watch-calendars.test.js` (real calendars of three seasons in `test/fixtures/calendars/`) |
| `fetch-rbi.js`, `data/holidays/rbi.json` | RBI's bank holiday matrix, read about four times a day (update-jobs.yml, no AI): `now` = what RBI lists per office, `gone` = days it once listed and dropped. `rbiDiff()` (holidays.js) applies it to the typed bank days: a working day all RBI offices of a state have is added, a day they dropped is removed, a day only one office has (a city election) becomes a note. A day RBI never listed stays (1 April in three states whose orders close banks), so compare a new year's typed bank days with RBI's list before publishing them. An answer that lost more than five marks counts only when it comes back three times. Changes show in `log` and on the pages |
| `bank-today.js` | `/bank-holiday-today/` and Hindi: is the bank open today and tomorrow, by state. `bankSay()` writes everything that depends on the date; the same function runs in the build and, after midnight, in the visitor's browser. Before a year file exists the days come from RBI's list alone. `test/bank-today.test.js` checks both this and the RBI reader |
| `market.js`, `fetch-market.js`, `data/holidays/market.json` | Stock market pages, English and Hindi: holidays of a year (`/holidays/2027/stock-market/`, with commodity sessions, settlement holidays, PDF, `.ics`), `/share-market-open-today/` (open now, today, tomorrow; clock in the visitor's browser) and `/nifty-sensex-expiry-dates/`. **Nothing to do in December:** `fetch-market.js` (update-jobs.yml, no AI, every five hours) reads NSE's holiday list and the titles of its new circulars, and from their PDFs next year's four lists, a day added later (a polling day in Mumbai), a live session on a weekend and the hours of Muhurat trading; a PDF whose serial numbers or weekdays do not fit is refused, a day missing from the list counts after three readings. A list for a new year gives its pages by itself, and from 20 December the pages turn to it (`yearFor`). Typed by hand are only the trading hours (texts in `WORDS`, `todayPage`, `expiryPage`; NSE's page and SEBI's circular of 15 October 2026, in force since 7 December 2026), the expiry days (NSE Tuesday, BSE Thursday), `docs.bse` / `docs.mcx` of a year (optional: MCX refuses us, brokers print its list) and, for a new kind of holiday name, a line in `NAMES`. `mkSay()` works like bankSay(). `test/market.test.js` runs on NSE's real answers |
| `holiday-today.js` | `/holiday-today/` and Hindi: is today or tomorrow a holiday, by state, for government offices, banks and schools. Same pattern as bank-today.js: `daySay()` writes everything that depends on the date, in the build and in the visitor's browser. Reads the year file (all 31 lists) and the bank days of bank-today.js, so a new year's lists need no work here; two fields of a list are only for this page: `mix` = five-day and six-day offices side by side (the order says so), `workSat` = Saturdays on which offices work. A date an order prints with the wrong weekday is "Not certain" on both days. Every name and note of a list needs a Hindi form (names-hi.json, `NOTE_HI`); `test/holiday-today.test.js` checks that and compares each answer with the order on every day of the year |
| `da.js`, `da-pages.js`, `fetch-da.js`, `data/da.json` | Dearness Allowance section (`/da/`, `/da/cpi-iw-index/`, `/da/rates/`, `/da/bank/`, `/da/ida/`; Hindi for the first three): expected rate, scenarios, calculators, chart. One price index (CPI-IW, 2016=100) gives three rates by formula: central (12 months × 2.88 rounded, from 261.42, decimals dropped), bank (3-month average − 123.03) and CPSE IDA (from 277.33). They reproduce every announced rate (`test/da.test.js`). **No AI, no manual work:** `fetch-da.js` (update-jobs.yml) reads the Labour Bureau's data feed from the release day on (dates in `schedule`; add the 2027 ones when the Bureau publishes them), StaffNews as fallback (it answers 403 to GitHub). A new central rate comes from the Cabinet's press release in PIB's list of the day, else from four or more newspaper headlines that report it as decided (Google News), else from the ministry's order list; it is taken only if it equals the computed one (anything else → `notes` in `data/last-run.json` → `da`). Bank and IDA quarters nobody announced to us are filled by the formula three weeks in (`by: "index"`). The salary tools' DA comes from here (`da.js` `payRates`; config.json is the fallback). A new base year stops the update until da.js gets the linking factor; new pay scales (8th CPC) need a new formula. Say "expected"/"works out to" until the Cabinet approves |
| `salary-posts.js` | In-hand salary by post (`/salary/` hub, `/salary/ssc-cgl/`, `/salary/bank-po/` … 16 pages) and the HRA city list with a finder (`/salary/hra-city-list/`), English and Hindi. Every amount is computed: 7th CPC matrix and `nvSalary` (tools.js) × DA from da.js, bank pay from the 12th Bipartite Settlement / 9th Joint Note (`BANK_JS`), GDS from the TRCA slabs, so pages move with the DA by themselves. Typed facts are only the posts and their pay levels (`PAGES`, from the recruiting notice named in `src` → `SRC`, with the day read) and the town list (`TOWNS`, annexures of the orders of 7 July 2017): when a new notice moves a post to another level or exam, change it there and in `LEVEL_POSTS` (tools.js) and `levels` (exams.js). Rules: Levels 1 and 2 get the higher transport allowance from a basic of ₹24,200; HRA stays 30/20/10%; figures are after NPS/UPS and group insurance, before income tax. When the 8th Pay Commission's scales or a new bank settlement come, the matrix / `BANK` must be replaced and the "8th Pay Commission" paragraphs rewritten. `forExam(slug)` and `forLevel(level)` link exam, job and pay-level pages to these pages; `examOf(title)` (exams.js) decides which exam a headline belongs to: SSC pages take SSC's own exams only, never OSSC / UPSSSC / courts. `test/salary-posts.test.js` checks amounts, towns, pages after the next DA, and the calculators |
| `formspecs.js`, `formtools.js`, `src/imgkit.js` | Photo / signature / PDF size pages, one per form (`/tools/<exam>-photo-signature-size/`, Hindi under `/hi/tools/`), the hub `/tools/exam-photo-signature-size/`, and the picture tools (resizer, KB pages, passport photo sheet, joiner, name and date, JPG to PDF, DPI, more KB, cm, signature cleaner). `formspecs.js` holds only limits read in the official document (`src.u`; `on` = the day it was read); no source, no page. SSC, RRB, BPSC and JKSSB take the photo live: never print a photo size for them. **New bulletins are followed without anyone's work:** `watch-forms.js` (update-jobs.yml, no AI) reads the exam websites (`site`) once a day and every official document once a week, compares all size limits with the bulletin the page was written from (tested on five real pairs of old and new bulletins: right each time) and writes `data/form-watch.json`; `applyWatch()` then moves the page to the new bulletin (same or clearly changed limits) or shows a notice with the link (unclear). Still read a new bulletin when you see one in that file (NEET UG and CUET UG 2027: February–March 2027), type it into `files`, `src`, `on` and drop `next`/`nextTill`/`later`: rules, photo date and pages are not compared by the watcher. `imgkit.js` works in the visitor's browser only, nothing is uploaded; files it makes are ≥ min × 1,024 and ≤ max × 1,000 bytes, so they pass whichever way the form counts a KB. `forOrg(org, title)` links job pages, `forExam(slug)` the exam pages. Tests: `test/formtools.test.js`, `test/imgkit.test.js` |
| `wordtools.js` | Numbers in words, English and Hindi: amount in words (cheque), date of birth in words, Hindi numbers 1 to 100 (practice, sound where the browser has a Hindi voice, one-page PDF `src/hindi-counting-1-to-100.pdf` made by `tools-dev/ginti-pdf.js`). Hindi spellings are the Central Hindi Directorate's 2024 list: never "correct" them. `test/wordtools.test.js` checks every number |
| `parts.js` | Page frame, fact tiles, tables, FAQ for the computed sections (holidays, DA, towns …). `page()` also takes `noindex` and `ld` (more structured data) |
| `functions/` | Server code (Cloudflare Pages Functions). **A function runs only when its address is in `ROUTES` (build.js → `_routes.json`)**: until 26 Dec only `/api/*` was, so the app's `/app/v1/j/<id>` and `/app/v1/u/<id>` answered 404. `test/near.test.js` checks each file |
| `functions/api/relay.js` | A Pages Function that fetches .gov.in/.nic.in pages for the fetchers. Optional `RELAY_KEY` (Cloudflare Pages env var + GitHub secret, same value): then it answers only requests with that `x-relay-key` header, which lib.js/apply-links.js send to the site's own relay only |
| `data/` | Source of truth: the jobs (`data/jobs/<YYYY-MM>/<YYYY-MM-DD>.json`, one file per day of publication, one record per line — read and written ONLY through `L.loadJobs()` / `L.saveJobs()`), `updates.json`, `redirects.json` (retired IDs → 301), `watch-state.json`, run logs |
| `tools-dev/notice-text.js` | Reads official documents the sandbox cannot open: run inspect.yml with mode `notice`, `urls` = the documents, `grep` = what to look for; excerpts land in `data/notice-text.json` |
| `android/` | The app; `android/ci/last-build.txt` and `android/ci/screens/` hold the latest CI build result and emulator screenshots |
| `.github/workflows/` | `update-jobs.yml` (fetch → build → notify), `chain.yml` (scheduler that dispatches it every ~40 min), `android.yml` (app build + screenshots), `inspect.yml` (diagnostics) |

## Rules that matter
- **Never invent facts.** Every job detail must come from the notice or official site; when unsure, leave it out.
- **Government employers only** (central/state/local government, PSUs, statutory bodies, government-funded
  institutions). `L.NON_GOVT`/`L.isNonGovt` (lib.js) blocks private universities, private-sector and urban co-op banks,
  companies/contractors ("Pvt Ltd", "M/s."), private school chains and NGOs — in fetch-jobs.js and watch.js (headline
  and again after extraction) and in build.js on load. Admission entrance tests are `OFF_TOPIC`. Grey areas kept on
  purpose: Army Public Schools, cooperatives under state cooperative departments (IFFCO, DCCBs, milk unions). 47
  private listings were retired with redirects on 31 Oct. The app shows no Gulf/overseas jobs (private); the website's
  Gulf section says they are private and is noindex (and out of the sitemap) while it has no live job.
- **The Apply button must say what it opens** (`lib.js` `applyInfo`/`linkKind`/`applyMode`, rendered by `ctaHtml`/`keyFacts` in
  build.js, `cta`/`cta_url` in the app feed): "Apply online" only for a real application page or portal; offline jobs get
  "Download notice & form", walk-ins "Walk-in notice", a bare homepage "Official website" with a hint. `apply-links.js`
  (runs after watch.js) upgrades homepage links to the real application page found in the official notice or site —
  strictly (tied to this post, never admissions/exam/result pages, AI-confirmed; its first loose version was wrong
  most of the time) — and stores the organisation's Recruitment/Careers page as `careers_link` ("Official
  recruitment page" button) when only the homepage is known.
- **Every record goes through `L.sanitizeJob` / `L.aiJobFields`** (lib.js): AI output is never stored as-is (it once put
  objects into fee/salary and showed "[object Object]" on 110 pages). Only whitelisted fields, objects → "Key: value"
  text, numbers, YYYY-MM-DD dates, http(s) links. build.js applies the same on load. Dates are Indian dates (`L.todayIST`).
  `L.stripTags` decodes Cloudflare-hidden e-mail addresses (`data-cfemail`); older text that says "[email protected]"
  is rewritten by `sanitizeJob` to point at the official notice (it was showing on 55 job pages).
- **Daily AI budget: ₹7 (owner, 24 Dec; was ₹10 from 26 Nov) — for this website's automation only. Model gpt-4.1-nano (config `aiModel`, ~⅓ cheaper than gpt-4o-mini, which lib.js falls back to if OpenAI refuses the model).** `config.json` → `aiBudget`
  (`inrPerDay` 7, `inrPerUsd` 90, `stopAt` 0.9): `lib.js` meters every call (data/ai-usage.json: per IST day `usd`/`inr`/`by`
  purpose, per UTC hour `hours`) and refuses calls once the spend in the last 24 hours reaches ₹6.3, so no calendar day (UTC
  dashboard or IST) passes ₹7. Other apps on the OpenAI account are not counted or limited. Priority: reading new notices
  and the daily quiz may use it all; upkeep (apply-link checks, overviews, thin updates) stops at 85%, Hindi and
  search-console FAQ at 55%. A refused call is handled like an outage (work waits, nothing marked). To make it fit
  (weekdays had cost ₹22–41): notices are read facts-only (4,000 characters, 10 best links; no AI FAQ, tips, about-text or
  Hindi summary — `faqsBase()` writes the FAQ from the facts, `prepTipList()` the tips, for the page and the app feed),
  the overview is written later from leftover budget (open jobs, most posts first), Hindi covers the short fields only
  (title, summary, post, qualification, place, steps, selection) for open jobs, most posts first, and headline-only pages
  are noindex and out of the sitemap until read. About ₹9.5 covers an average day's notices; on busy days some wait hours.
  Every `askAI` call passes a `purpose` (see `PURPOSE_TIER`); `aiStatus` shows "₹x of ₹10 used in the last 24 h".
- **When the AI refuses calls** (no credit, an outage — it happened on 11 Nov: every OpenAI call answered 429 for a day
  and nobody saw it): `askAI` logs the provider's reason (`insufficient_quota`, `rate_limit_exceeded`), stops asking for
  the rest of that step when the account has no credit, and every section of `data/last-run.json` carries `aiStatus`
  ("ok (12 calls)" / "OpenAI refused: insufficient_quota") — read it first when pages look thin. Calls that read a new
  notice (`essential`) go to the second provider when both keys are set (`"aiFallback": false` in config.json switches
  that off; its use is metered under `fallback` in `data/ai-usage.json`). Jobs listed meanwhile are headline-only
  (`L.factless`): no JobPosting (the employer name is a guess), the stand-in steps `L.GENERIC_STEPS` (true for every way
  of applying — never "register online" on a walk-in), and `enrich-jobs.js` pass 0 reads their notice again, newest
  first (`maxFactsPerRun`, default 40; 3 empty readings at most) with the checks a new notice gets: a twin of a listing
  that was there first (same last date or none) is merged into it and redirected (`L.mergeTwin`, `L.addRedirects`), a
  private employer is flagged and never announced, and only the "1–31 January" template date is dropped (a real past
  date shows the job as closed). A reading that failed because the AI did not answer (refused, timed out) is never a
  try and never a mark: watch.js keeps the notice queued, apply-links.js skips the job, a thin update stays due, and
  fetch-jobs.js takes no twin / taken-id decision without the facts (the item is read again next run).
- **One brand name: News-Views.in** (alternates "News-Views", "NewsViews"). The homepage title starts with it, and the
  header, `og:site_name` and the Organization + WebSite JSON-LD (`orgLd()`/`websiteLd()` in build.js, also on /about/)
  all use it — change it everywhere or nowhere. `sameAs` lists only real profiles (Telegram once it works; add the Play
  listing and any official social profiles the owner creates). Background: the domain hosted a general news blog in
  2010–2014 and old Facebook pages called "News - Views" still describe that, so Google's AI Overview mixed the two up.
- A last date before publication is either a closed notice (skip it) or the extraction template "1–31 January" (drop the
  dates). Closed jobs never show an Apply button, are never pushed or posted to Telegram.
- **Never delete a page without a redirect.** Retired job IDs go in `data/redirects.json` and are never re-added.
  `_redirects` is written by `orderRedirects()` (build.js): plain rules first, wildcard rules ("/author/*") LAST —
  Cloudflare counts every rule after the first wildcard as "dynamic" and stops after 100 (on Nov 11 two wildcard rules
  at line 171 had silently switched off the 380 rules below them; retired pages answered 404).
  Retiring a record = add the English AND Hindi redirect AND remove it from the jobs store / updates.json (the build
  ignores a redirect while the page still exists; `L.addRedirects` writes them). The bot's commit step runs
  `L.dropRetired()` after its `rebase -X theirs`, which could bring a record retired by a concurrent push back (3
  retired updates had come back as live twins). Updates are never cut: the newest 800 stay in `data/updates.json`, older ones
  move to `data/updates-archive.json` via `L.saveUpdates` and their pages stay live.
- **IDs and twins:** ids keep stage numbers (`group-4`, `cbt-2`, roman → arabic; `node fetch-jobs.js --self-test`); an id
  taken by a different recruitment gets `distinctId`, never a silent drop; `legacySlug` only recognises old listings.
  Twin rules live in `lib.js` `isDuplicate`/`isDupUpdate` (shared by fetch and watch): a shared notice counts only if it
  is a PDF, of the same body family (one side bare: "RRB" vs "RRB Ahmedabad", never "AIIMS Patna" vs "AIIMS Bhopal"),
  with overlapping posts; updates also need the same type and stage. `tools-dev/dedupe.js` merges strict twins (dry run;
  `--write`). Items rejected after the AI read them are remembered 14 days in `data/fetch-skipped.json` (no repeat AI cost).
- **Cancelled/postponed recruitments:** a matching cancellation notice (same year, exactly one job) sets `notice_status`,
  `status_note`, `status_link`; the job stays live as a page with a red banner, loses JobPosting and its Apply button.
- **Pages IBPS hosts for other employers** (`ibpsreg.ibps.in/<folder>/`, "DPA Recruitment of AEE and ATM Registration From 05-Dec-2026"):
  the employer is only a logo there, and the AI made one up ("National Securities Exchange" for the National Seeds Corporation).
  watch.js never lists them (`L.ibpsHosted`): a listing of the same employer and last date gets the page as its Apply link, else it is skipped.
- **Sanitiser guards (`sanitizeJob`):** "null", "N/A", "Not specified" are dropped from every text field (a fee "Nil" stays), an age limit under 14 or over 70 is dropped (pay levels read as ages), a last
  date more than a year after publication is dropped, and an FAQ answer that guesses ("…so it is assumed to be free")
  keeps only its stated fact (`faqFacts`). The app feed carries only jobs with an official link of some kind (`ctaOf`;
  a job without one may use the same organisation's website from its other notices, `orgHomeOf`), and never passes an
  aggregator page as an update's `link`.
- **Filters:** `OFF_TOPIC` also rejects course allotment lists ("…Allotment List – Management Quota"), "programme … N
  seats" admissions and roundup articles ("… Recruitment Notifications List"), and board/professional exams (ICAI/CA/CS/CMA, NIOS, MSBTE, Madhyamik, class 6–12
  boards, JNVST) unless the headline has any recruitment word; speculative "expected/soon/release date" updates need an
  official PDF or deep link. `qualsOf` returns `[]` for unknown (any qualification; push routes it to `q-graduate`);
  "B.E."/capital "BE" only (the word "be" tagged 22 jobs Engineering), "Master" counts as a degree only in the
  qualification text (Branch Postmaster, Headmaster, Station Master are posts). State keywords in `statesOf` match whole
  words only ("Visakhapatnam" held "patna", "Lakhisarai" "hisar": 28 jobs had a wrong state). Two different official
  PDFs of one site with counts more than 5% apart are never twins (Orissa HC District Judge vs Civil Judge).
- **The jobs store is day files, not one file.** `data/jobs.json` (one pretty-printed array) had reached 37 MB in four
  weeks, +1.4 MB a day — GitHub refuses files over 100 MB, which would have stopped every push in late December 2026.
  `L.saveJobs()` writes `data/jobs/<month>/<day>.json` (about 1.3 MB each), touches only the days that changed, and
  refuses a list that would drop more than half of the store; `L.loadJobs()` returns all records, newest day first
  (and merges a leftover `data/jobs.json`). Never read or write these files directly. `data/updates-archive.json` is
  still one file (about 0.4 MB a day): split it the same way before it nears 50 MB.
- **Cloudflare Pages free plan = 500 builds/month.** Commits that don't change the site (app code, CLAUDE.md, data
  logs, docs) must include `[CF-Pages-Skip]` in the commit message. Batch site changes into few commits. Cloudflare
  reads only the LAST commit of a push: if a push carries site changes, its last commit must not have the skip flag
  (a skip-flagged last commit silently leaves the earlier site changes undeployed until the next unflagged push), and a
  push that changes only docs such as CLAUDE.md is not built either — the "Cloudflare Pages" check on the commit shows it.
- **File budget (Cloudflare Pages deploys at most 20,000 files; each job costs up to 2 — page + Hindi page; the app's per-record JSON is served from 2×64 bundle files `app/v1/jd|ud/<n>.json` by `functions/app/v1/j|u/[id].js` since 25 Dec, which freed 5,474 files and brought back all 1,816 archived job pages and 731 updates):** `fitToBudget()` in build.js
  estimates the build and, past `maxFiles` (config, default 20000 — set 100000 after upgrading the Cloudflare plan),
  leaves the longest-closed job pages and oldest update pages out of the BUILD, oldest first, never an open job
  (records stay in data/; their addresses get the "archived" page `/jobs/404.html` / `/updates/404.html`, status 404).
  Optional files are limited: share images only for the newest 700 open jobs + 200 updates (`ogMaxJobs`,
  `ogMaxUpdates`; also keeps the Cloudflare build well under its 20-minute limit), Hindi job pages only while a job is
  open and `hiClosedDays` (7) after (`hasHiPage`; later `/hi/jobs/404.html` forwards to the English page — link a
  Hindi job page only through `hasHiPage`). Pages left out on purpose never become `_redirects` rules. The build must
  never throw for size (update-jobs.yml discards a run's data when the build fails). `version.json` reports `files`.
- **Crawl budget:** organisation pages with fewer than 3 listings are noindex (`minOrgIndex`); Hindi job/update detail
  pages are disallowed in robots.txt until `crawlHindiDetail` is set true. Don't undo these without a reason. AI
  "-explained" analysis twins are off (`maxAnalysisPerRun` 0); existing ones are noindex with a self canonical (never
  noindex + a cross-page canonical) and out of all sitemaps. Indexing API: `ping-google.js` keeps
  `data/indexing-state.json` (200 a day counted on Google's clock — midnight Pacific, `_day.tz: "PT"`; counted per IST day it stalled ~20 h after each 429 — new → changed incl. cancellations → backlog → deleted; `--plan`; headline-only jobs are not sent).
- **Ads must stay policy-safe:** label every ad "Advertisement", never place ads next to Apply/Download buttons, never
  incentivise clicks, keep the in-app full-screen ad capped (`appAds.every`, `appAds.gap`) and only on "back"; the
  app-open ad only on returning after ≥15 min away (`appOpenAway`), ≤1 per 4 h (`appOpenGap`), never on a cold start, the
  first day, or a notification/link open, and only if already loaded. Keep the banner ≥12 dp off the tab bar and the
  in-page unit's height reserved (no layout jumps). The rewarded video is opt-in only (the "Sarkari Radar Pass": one short video → no ads + preparation tips open for N hours).
  Only bonus content (preparation tips) may sit behind the pass — never the notice, apply links, eligibility or dates —
  and it is shown freely whenever no rewarded ad is configured.
- Don't automate backlinks, spam communities, or post anywhere on the owner's behalf. Don't enter passwords or API
  keys anywhere and don't create accounts — the owner pastes secrets into GitHub himself.
- The site must state it is **not affiliated with the government** (it does: footer, About, app disclaimer).

## Ads (how they switch on)
- **Website (AdSense):** switched on 29 Dec 2026 with the owner's ID (`config.json` → `adsenseId`, "ca-pub-…"). `head()` in
  build.js puts the AdSense script in the head of every page Google may index; error pages (`noAds`) and noindex pages
  (headline-only jobs, thin organisations, "-explained" twins: `<body class="no-ads">`) carry none, because Google forbids
  ads on screens without content of their own. The build also writes the verification meta tag and `ads.txt`;
  `check-live.yml` checks both on the live site. **No ad shows until Google has approved the site** (Sites page of the
  owner's AdSense account). Next step after approval: the owner creates one In-article ad unit and gives its number →
  `adsenseSlot`, which turns on the manual units in `adSlot()` at the safe places. Until then only Auto ads (if the owner
  switches them on in AdSense) would place ads, and those do not know the Apply buttons.
- **App (AdMob):** put `admob.appId` ("ca-app-pub-…~…") and `admob.banner`, `admob.inline`, `admob.interstitial`,
  `admob.rewarded` ("ca-app-pub-…/…"; the rewarded unit's reward item/amount in AdMob doesn't matter, the app grants the
  pass itself) in `config.json`. Pushing that rebuilds the app (android.yml watches config.json) and the site
  writes `app-ads.txt`. Debug builds always use Google's test IDs. `appAds` switches reach installed apps through the
  feed within minutes (turn placements off, change caps, `bannerSize` "standard"/"large", `rewarded` on/off and
  `rewardHours` for the ad-free pass, `native` for the ad card in the lists, `pro`/`proProduct` for the one-time "Pro"
  purchase through Play Billing — create the product in Play Console first, then set `pro` true) with no app update.
  `admob.native` is the native ad unit. `playUrl` (config.json) makes /app/ and the app's share links point to Play.
  Firebase Analytics (screen views, link opens, pass/pro events) and Crashlytics are built in when
  GOOGLE_SERVICES_JSON exists; the privacy policy and store listing mention them. Link AdMob to Firebase (AdMob ›
  App settings › Link to Firebase) so ad revenue per user (`ad_impression`) is logged automatically — don't add manual
  ad-revenue events on top (double counting). Firebase Remote Config key `app_ads` (JSON, e.g. `{"every":3}`) overrides
  single `appAds` values per A/B-test group. `admob.appOpen` is the app-open unit. The pass defaults to 6 hours
  (`rewardHours`; 24 h gave away more ad revenue than one rewarded view earns). Rewarded video pays several times a banner's eCPM, and the
  pass replaces a day of low-value impressions for people who would otherwise be annoyed away.
- **More ad networks (bidding):** `admob.mediation` in `config.json` lists the networks whose AdMob mediation adapters are
  built into the app (meta, applovin, inmobi, liftoff, unity, mintegral, ironsource, dtexchange, moloco; also available:
  pangle, pubmatic, bigo, chartboost — versions in `android/app/build.gradle.kts`). The owner switches each on in
  AdMob › Mediation with that network's account; `admob.appAdsTxt` holds the extra app-ads.txt lines they ask for.
  The privacy policy lists the networks automatically. Website: `adsTxtExtra` (ads.txt lines) and `webAdsHead`
  (a partner's script, e.g. a header-bidding / Ad Manager partner) are ready for other web ad partners.
- Code: `android/app/src/main/java/com/newsviews/app/ads/Ads.kt` (consent via Google UMP, banners, interstitial).
- Website ad keys (`adsenseSlots`, each falls back to `adsenseSlot`): `job-top`, `job-mid`, `job-end`, `update-mid`,
  `quiz-end`, `guide-inline`, `news-inline`, `list-inline`, `tool-result`. Rule: always at least one content block
  between an ad and any Apply/Download/Start/Calculate button. App: page natives alternate `detail-a`/`detail-b`; the
  interstitial page count and gap persist across restarts; ad requests carry the page URL where known.

## App feed and push (what old and new app versions read)
- Additive feed fields since Nov 6: index job `m` (apply mode), `ns` (cancelled|postponed); top-level `contact`,
  `minVersion` (config `appMinVersion`; above 0 shows older apps an "Update required" screen — use only for a breaking
  bug); detail `src_host`, `upd`, `notice_status`, `status_note`, `status_link`.
- Push topics added: `quiz` (daily quiz after 8 AM IST, follows the job-alert choice unless set) and `sv-<jobId>` (saved
  jobs: "New last date" when it moves; `en:<id>` in pushed.json). Every message has a TTL and collapse key; an item is
  marked sent only after a successful send; "Result declared" only when the headline says so.
- App strings added since Nov 6 live in `ui/MoreStrings.kt` (`Strings.x`). Search: `data/Search.kt` (typed words by
  word start; synonyms and two-word phrases exact via indexed word pairs).
- Store screenshots: `android/ci/screens/store-*.png` (no ads, English + `store-h*` Hindi; the job page is the
  biggest open job with a last date, an age limit and an apply page) from every Android CI run; `last-build.txt` ends
  with an "emulator crash:" line. **Play listing** (owner wants English only): text in `tools-dev/play-listing/text/en-IN/`
  (title 30, short 80, full 4000 chars; keep the government disclaimer + official source URLs, no "best/#1/free"),
  captions in `captions.json`; `node tools-dev/play-listing/play-listing.js --zip` renders the captioned 1080×1920
  screenshots and 1024×500 feature graphic (Chromium + Poppins) and writes the package with guides to
  `android/ci/play/Sarkari-Radar-Play-Listing/` (`--langs en-IN,hi-IN` adds Hindi).
- Content sourcing: `INDIA_RELAY_URL` secret / `indiaRelayUrl` config is tried first by the fetchers;
  `tools-dev/india-relay.js` is the server for an India-based host (the owner's cost decision). Tests: `npm test`
  (node:test, `test/*.test.js`, run by `.github/workflows/test.yml`).

## Working in Claude's cloud sandbox
- Maven/Google/Gradle repos are blocked, so the **app can only be built in GitHub Actions**: push, then read
  `android/ci/last-build.txt` (OK or the compiler errors) and look at `android/ci/screens/*.png`.
- GitHub GraphQL is blocked: use `gh api` REST (e.g. `gh api -X POST repos/OWNER/REPO/actions/workflows/X/dispatches -f ref=main`), not `gh workflow run`.
- Action logs can't be downloaded; workflows write what's needed into committed files (`data/last-run.json` etc.).
- `git pull --rebase` before pushing — the bots commit data every run.
- Test locally with `node build.js` (no network needed) and open files in `dist/`.
- **The live site cannot be reached from the sandbox.** Check it through Actions: dispatch `check-live.yml`
  (`gh api -X POST repos/OWNER/REPO/actions/workflows/check-live.yml/dispatches -f ref=main -F "inputs[full]=true"`),
  then read `data/live-report.json` (`tools-dev/live-check.js`: build stamp, core files, app feed, 404, redirects, ~55
  sitemap pages, headers, relay; `full` also requests every URL in `data/known-urls.json` — each must answer 200 or
  301, never 404). Run it after any change to redirects, robots, headers or the feed.

## Secrets (names only; the owner sets them in GitHub → Settings → Secrets → Actions)
`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`,
`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `JOBS_FEEDS`, app: `SARKARI_KEYSTORE_BASE64`, `SARKARI_KEYSTORE_PASSWORD`,
`SARKARI_KEY_ALIAS`, `SARKARI_KEY_PASSWORD` (upload key; `ANDROID_*` names are a fallback), `GOOGLE_SERVICES_JSON`,
`FIREBASE_SERVICE_ACCOUNT_JSON`. `android/ci/last-build.txt` line 2 says which signing secrets were seen.

## Where things stand / what's next
- **Final end-to-end check, Nov 11:** found and fixed four hidden problems that would each have stopped the site:
  380 retired URLs answering 404 (redirect rule order), the Cloudflare 20,000-file limit about two weeks away, the
  Cloudflare build at 14 of its 20 minutes (3,100 share images), and jobs.json on its way to GitHub's 100 MB limit.
  After a change to redirects/headers/feed, run the live check (`check-live.yml`, `full`). Capacity now: about
  11,000 files, growing ~180 a day (one page per job and per update, kept for ever) — the file budget starts archiving
  the oldest closed pages around the end of December 2026; a paid Cloudflare plan (100,000 files) plus
  `"maxFiles": 100000` keeps about five times more history (the owner's cost decision).
- **Only the owner can fix (Cloudflare dashboard):** `www.news-views.in` answers error 525 (make the `www` DNS record
  proxied and add Rules › Redirect Rules › "Redirect from WWW to root"); HSTS is off (SSL/TLS › Edge Certificates);
  the live robots.txt carries Cloudflare's managed block of AI-training crawlers (harmless for Google Search).
- Google Jobs already sends clicks; manual "Request indexing" in Search Console is done daily by a scheduled task.
- Brand search: the homepage is indexed (URL Inspection, Oct 30) but didn't rank for "news-views.in"; brand signals
  were added Oct 31. `data/gsc.json` → `brand` (searches for the site's own name, 90 days) and `home` track progress;
  run inspect.yml with mode `gsc` to refresh it on demand.
- App: built, verified and **signed with the owner's upload key** since build 36 (Nov 5); `sarkari-radar.aab` on the
  `app-latest` release is the Play upload. Firebase secrets are in (instant alerts on). Waiting for the owner's Play
  Console upload (12 testers × 14 days for new personal accounts) and the AdMob IDs (no ads in release until then). After the first Play upload, add the Play app-signing
  SHA-256 to `config.json` → `androidCertSha256` so news-views.in links open in the app.
- **OpenAI credit ran out on 11 Nov** (429 `credit_balance_exhausted` for 22 hours; the owner added $10 on 12 Nov and
  calls work again — `aiStatus` in `data/last-run.json`). Metered cost: about $0.20–0.25 a day in normal running
  (`data/ai-usage.json`), up to $0.91 a day while the backlog was written. Ask the owner to switch on auto-recharge at
  platform.openai.com → Billing. The headline-only jobs of that day (132) are read again 40 a run by enrich pass 0.
- **Multi-agent final check, 12 Nov** (8 areas, each finding re-checked): fixed the "All states" alert flood, the
  Indexing API clock, wrong states (substring matches) and qualification tags, 8 outage twins + 3 private + 1 closed
  listing retired, AI tips written into pages unescaped (now escaped), the broken Hindi-404 forwarder, Telegram
  failures stopping the notify steps, IndexNow resubmitting every URL, run-log dates, quiz quality checks
  (English only, no contradicted answers, answers spread over A–D), privacy-policy wording on Firebase user properties,
  JobPosting `INTERN` on PSU trainee posts, salary texts that one unit cannot describe (no baseSalary), the service
  worker caching eligibility.json, and the public test key in assetlinks. App fixes went into build 52+. Left for the
  owner: third-party actions in android.yml are pinned by tag (pin to commit SHAs), and set RELAY_KEY to close the relay.
- **Indexing is the bottleneck (weekly check, 23 Nov):** URL Inspection sample — 0 of 85 job pages from the last 14 days
  indexed (2/90 on 16 Nov, 7/39 on 2 Nov); almost all "Discovered – currently not indexed" (Google knows them and does
  not crawl). ~1,650 job pages in 14 days, half for 1–2 posts. GSC 28 days: 32 clicks / 617 impressions, more than half
  from Google for Jobs. Next lever to consider: concentrate sitemaps/internal links on substantial listings.
- **Weekly check, 30 Nov:** 1 of 84 job pages from the last 14 days indexed (URL Inspection; 0/85 on 23 Nov) — still
  "Discovered – not indexed"; GSC 28 days 14 clicks / 687 impressions (31 / 642 a week earlier). Shipped: Hindi
  Kruti Dev converters and Hindi typing test (`/hi/tools/…`, `HI_TOOLS` + per-tool `labels` in tools.js; Hindi tools
  are listed in sitemap.xml even while `sitemapHindi` is false), hub pages capped at `hubMaxLines` (700) one-line links
  (/jobs/ was 571 KB), headline-only jobs kept out of sitemap-latest, feed.xml and index-queue.txt, and
  `isGenericList(title, url)` rejects aggregator topic pages re-dated from old years ("/2019/12/Fireman-Jobs.html")
  unless the title names a post count (3 such listings retired).
- **Weekly check, 7 Dec:** 1 of 85 job pages from the last 14 days indexed (unchanged); GSC 28 days 15 clicks / 772
  impressions (14 / 687). Fixed: 13 later-stage notices filed as jobs — 6 eligible/scrutiny lists and a certificate
  verification moved to update pages, 7 KVS selection-panel / deputation date-extension / departmental-exam notices
  retired to /organization/kvs/; `classify()` now routes "eligible/scrutiny list", "selection panel", "certificate
  verification", and watch.js skips a "recruitment" with no last date and no post count whose text is a later stage
  (`LATER_STAGE`). watch-state keeps `lastErr` per source (paused sources show it in sources_health). Shipped: state
  pages carry a data-driven snapshot (`stateSnapshot()`: open count, posts, new this week, closing in 7 days, top
  recruiters) in the title, description, an "at a glance" block and a FAQPage — counts only, rebuilt every build.
- **Weekly check, 21 Dec:** 1 of 84 job pages from the last 14 days indexed (unchanged); GSC 28 days 9 clicks / 435
  impressions (11 / 593) — daily impressions fell from ~35 to ~3 after the file budget began archiving (early Dec).
  Found: 39% of the 28-day impressions were on closed pages the budget had archived (404; the oldest closed pages were
  the ones Google had indexed). Fixed: `SEARCH_PAGES` in build.js — pages in `data/gsc.json` → `searchPages` (every page
  with impressions in 90 days, written by gsc.js) are archived LAST. watch.js: a notice under an earlier year's
  advertisement ("Advt 01/2025" in Dec 2026) with no last date and no post count is a later stage (`prevYearOnly`);
  one such KVS listing retired. The real fix is a paid Cloudflare plan + `"maxFiles": 100000` (owner's cost decision).
- **25 Dec (owner: "traffic, anything, fully automated") — what the data says** (`data/gsc-deep.json`, `data/crawl-report.json`; refresh with
  inspect.yml mode `deep` / `crawl`): 27 Aug–24 Dec ≈ 54 clicks / 1,400 impressions, nearly all from Google's jobs box, i.e. from pages that were
  crawled normally. Of 4,145 jobs listed since 25 Nov only 9 had an impression, 8 of them with 200+ posts. Google fetches our sitemaps within
  seconds but crawls few pages; tools, state and qualification pages do get indexed. **The Indexing API pings are unproven:** publish answers 200, but a
  metadata lookup knows none of the ~6,900 URLs sent (0 of 84). Google wants its approval form filled in by the owner — the biggest single lever.
  Hence: few strong links everywhere, small listings stay live but are not pushed.
  - Sitemaps: `sitemapWorthy()` = 10+ posts (config `minSitemapPosts`), a `MAJOR_RECRUITER` with 4+ or an unknown count, or a page in `SEARCH_PAGES`;
    updates of 14 days (`updateWorthy`), organisations from 8 listings (`MIN_ORG_SITEMAP`), tool pages dated by `TOOLS_DATE` or their own `date`.
  - Home, footer and "related" lists show the strongest open recruitments (`strength()`, `strongJobs()`, `strongUpdates()`), not the newest.
  - Job pages: facts computed per job, no filler (`salaryProse`, `eligibilityProse`, `faqsFor`); JobPosting place from `places.js` (town/district/state from the
    notice text, never guessed), honest `employmentType`. A walk-in closes on its walk-in day: always use `L.closesOn(j)`, never `application_end` alone.
  - Age rule everywhere: "18–27 as on 1 Aug 2026" = born 2 Aug 1999 to 1 Aug 2008 (cut-off minus the upper age, plus a day). The app has not been checked for this yet.
  - Later-stage notices (lists, panels, schedules, calendars) are not jobs: `classify()` + `node tools-dev/later-stage.js [--write]`. Twins without a shared PDF:
    `L.strongTwin` / `L.otherAdvt` (+ `tools-dev/dedupe.js`). `L.addRedirects` flattens chains.
  - The app's detail feed `/app/v1/j/<id>` answered 404 on the live site: `_routes.json` did not name it (fixed 26 Dec, see `functions/`).
  - Telegram posting has been dead since mid-October: the TELEGRAM_BOT_TOKEN secret is 10 characters (a bot token is ~46),
    every call answers 404 — owner must replace it (data/telegram.json shows the check).
- **26 Dec — what gets indexed:** all 18 job pages requested by hand in Search Console (the owner's daily task) were indexed within days and daily impressions
  rose from ~2 to 8–19; of 12 update pages 6; of pages nobody asked for, next to none. So the order of `/index-queue.txt` decides what Google
  sees: `buildIndexQueue()` (build.js) mixes two evergreen pages (`SEASONS`: groups with the days between which they are worth asking for, plus the
  holiday page of the coming month), one job (in turn a vacancy in one named town with a week left, and the biggest new ones) and now and then an
  update. Add new sections to `SEASONS`, most important first; a page that does not exist is skipped. The finder and the city
  pages (near.js) stand after every four evergreen pages.
- Ideas with the biggest upside: faster coverage of big notifications (SSC, RRB, IBPS, state PSCs), results/admit-card
  pages that rank, Hindi coverage once English pages are indexed, app retention through relevant alerts.
