# Courses wave 17 (1 Dec 2026): course sessions

Branch `data-courses-17`, from `data-combined` at 1aa973b. Scope: `data/courses` and the course build tools only. No conference, shard, server, app or lib files were touched.

## How pages were read

The method is the same as in waves 13 to 16. Every page went through `tools/courses/http.js`, called through `tools/courses/x10/cache-fetch.js`. That client:
- honours robots.txt, including on redirect targets;
- waits at least 3 s between requests to the same host;
- sends a generic User-Agent and uses https only;
- records bot walls, 401/403 and robots refusals and skips them, never bypassing them.

Node needs `NODE_USE_ENV_PROXY=1`.

Each date was read from the course owner's or the certifying body's own page or calendar. Each quote was checked against the cached page by script, and a row whose quote was missing was dropped. Fees are given only where the page prints them, and CPD is "check provider" throughout.

The following were left out:
- online-only events and webinars;
- seminars, symposia, congresses and meetings;
- exam preparation;
- instructor courses;
- operating room personnel, nurse-only and student courses;
- rows whose city is not stated ("TBC", "To be defined", "Tel Aviv, Jerusalem or Nazareth", a training centre with two sites and no site per date).

Names, phones and e-mails of course leaders and coordinators were not copied.

### Tool changes

- **`tools/courses/http.js`:**
  - honours `Crawl-delay` from the robots.txt groups that apply to us. The per-host gap becomes the larger of 3 s and the delay. Unit test added in `http.test.js`.
  - `getPage(url, { pdf: true })` returns a PDF as a buffer.
- **`tools/courses/x10/cache-fetch.js`:** keeps a PDF and its `pdftotext -layout` text. `index.tsv` points at the text, so a build quotes the calendar's own words.
- **`tools/courses/x10/courses14-build.js --keep-unread`:** a partial rebuild.
  - Rows already in `courses14.sessions.json` whose page is not in the cache are kept unchanged, with their own `lastVerified`. They are kept while they have not finished and no re-read row has the same id, or the same course, variant, start and city.
  - New AHA runs can therefore go to `aha-acls`/`aha-pals`, which courses14 owns, without `--allow-shared` and without re-reading the NAEMT directory.
  - Run without new pages, it reproduces the file exactly (checked).
- **New source `courses17`:** `tools/courses/x10/courses17-build.js` and `courses17-groups.js`. Rebuild with `node tools/courses/x10/courses17-build.js --cache DIR`.
- **Gate script:** stops at the first failure. When `npm test` fails it re-runs once, then names the failing test. It never needed to re-run this wave.

## Numbers

"Upcoming" means a session that ends on or after 1 Dec 2026.

| | before (data-combined) | after |
|---|---|---|
| Upcoming course sessions | 4894 | 5295 |
| Sessions in the file | 4899 | 5299 |
| Course types | 339 | 473 |
| New upcoming sessions | – | 401 |

New sessions are matched on id and on course, variant, start, city and provider. Germany is 89 of the 401 new sessions (22%), against 88% in wave 16.

**By source:** courses17 366, courses14 35.

**By provider:**

| Provider | New sessions |
|---|---|
| AO Trauma | 146 |
| American Burn Association (ABLS Live) | 58 |
| AO Spine | 55 |
| AO Recon | 37 |
| AO CMF | 33 |
| ReAlive Würzburg (AHA ACLS/PALS 22, invasive techniques 4) | 26 |
| Flörke Med (critical care / emergency ultrasound) | 14 |
| FranziskusSIM Münster (AHA 6, intensive care intro 2, paediatric anaesthesia 3) | 11 |
| Ultraschallkurse Wien (ÖGUM guideline) | 10 |
| MediCademy Abensberg (AHA) | 7 |
| Ortenau Klinikum (NASim25) | 2 |
| AO Sports | 1 |
| ISUOG approved course, Malmö | 1 |

**By country:**
- US 100, DE 89, CH 27, AT 16, GB 14, ES 11
- AE 10, NL 9, SA 9, IT 9
- BR, CL, EG 7 each; TR, JO 6 each; ZA 5; CO, CZ 4 each
- SE, MX, FI, UA, PT, KW, PK 3 each
- 1 or 2 each in HK, QA, CA, IE, FR, KE, HU, LB, NG, IL, RS, IQ, UY, GR, OM, LV, PL, SI, DK, TN, HR, KR, TW, AR, AU, MY and ID

That makes 53 countries in all.

**New course types: 134, all in courses17.**
- 122 AO course types:
  - Trauma Basic and Advanced Principles, Introductory, and specialty/masters courses;
  - Spine courses;
  - Recon principles and complex hip/knee arthroplasty;
  - CMF facial trauma, orthognathic, TMJ and others;
  - Sports knee.
- `abls`
- 4 Vienna ultrasound types (`oegum-vienna-*`)
- `re-alive-invasive-emergency-techniques`
- `floerke-critical-care-ultrasound`, `floerke-emergency-ultrasound`
- `ortenau-nasim25`
- `muenster-intro-intensive-care`, `muenster-paediatric-anaesthesia-compact`
- `isuog-approved-advanced-gynaecological-ultrasound-malmo`

**Gates:** each was run before every commit and showed 0 errors:
- `merge-courses`
- `check-courses`: 29 warnings, the same as on data-combined
- `validate-data`
- `check-experiences`
- course tool tests: 46 pass
- `npm test`: 155 tests, 153 pass, 0 fail, 2 skipped

## Sources

**AO Foundation regional course calendars (PDF).**
- The calendars come from the course-calendar pages of each division:
  - AO Trauma: 6 regions;
  - AO Spine: 5;
  - AO Recon: 5;
  - AO CMF: 6;
  - AO Sports: 1.
- Each row gives the dates, language, city and country, and the title. The parser tells the columns apart by their offsets on the date line. It also handles titles printed above the date line.
- The year comes from the date itself, else from the "2027 Courses" heading, else from the calendar title. When it does not come from the date, the row says so in `yearNote`.
- Only titles with Course/Curso/Kurs are kept.
- Rows longer than 14 days are left out (blended courses with a month-long online part). So are duplicates across calendars (the DACH and Europe calendars overlap).
- AO's pages say its courses are for "surgeons and health care professionals"; ORP courses are excluded.
- The 2026 Asia Pacific calendars yield only their December runs. Their 2027 calendars are not out yet.

**American Burn Association, ABLS Live.** All pages of `www.ameriburn.org/events?category=abls`: title with city and state, plus the "Date:" line. ABA's ABLS page names emergency physicians and physicians as its audience.

**Austria.** The ÖGUM calendar's JSON feed (`/wp-json/stec/v2/get/events/...`; robots.txt is empty) was read for leads only, because most entries give no city. The dates come from the organisers' own pages:
- Ultraschallkurse Wien: 4 course pages, with fees, including the reduced fee for doctors in training.
- Ultraschallakademie Aiginger (med-education.at): its booking pages are on `app1.edoobox.com`, which returned a bot challenge, so they were skipped.

**DIVI "Fort-/Weiterbildung" (category 3).** The 507 calendar entries and 194 entry pages were read for the organisers' web addresses only. The dates come from the centres' own pages:
- ReAlive Würzburg: one page per AHA run, with the places left.
- MediCademy Abensberg.
- FranziskusSIM Münster.
- Flörke Med.
- Ortenau Klinikum.

**ISUOG.** The events calendar and every event page were read:
- Only Malmö (25–29 Jan 2027) is an in-person approved course with its city on the page.
- Linz/Lech (UFCE) is a symposium, so it is left out.
- The AI course gives only "Belgium", and its dates conflict, so it is left out.
- The other items are livestreams or webinars.

## Blocked or failing hosts (skipped, not bypassed)

- **Bot challenge (403):** app1.edoobox.com.
- **TLS certificate does not match the host:** www.sgum.ch, so SGUM was not read.
- **Connection failed or server error:**
  - www.sium.it
  - www.winfocus.org (502)
  - akademie.divi.de, list pages 27–30 (timeouts; pages 1–26 hold all 507 entries)
- **Gone (404):**
  - www.eacts.org/eacts-academy/
  - www.aana.org/education/courses
  - www.aofoundation.org/cmf/education/course-calendars (the live path is `AO-CMF-course-calendars`)
  - best.charite.de microsites (Bärenkind, Fokus)
  - two SkillQube product pages (ACLS-EP, ASLS)
- **Script-rendered, no dates in the HTML:**
  - best-anmeldeservice.charite.de (BeST Berlin: POinT, CUTE, BRAIN, BerlAir and others)
  - helios-lernbar.de catalogue search (Helios Krefeld AHA and NASim)
  - medcomnetwork.de
  - akademie-diemed.de
- **Not https:** cms.itrauma.org (ITLS course finder).
- **Not used:**
  - IRCAD: "registrations for 2027 will open soon".
  - BMUS: study days only.
  - SIUMB: one theory course.
  - NASS: online courses and conferences.
  - SkillQube Rauenberg: one date list for two sites, Rauenberg and Suhl, so no city per date.
  - sicher-im-notfall.de: no city per date.
- **Still blocked from earlier waves (not retried):** *.enrollware.com, international.heart.org, www.surgeons.org, www.alsg.org, www.rcoa.ac.uk and the others in courses-13.md, courses-14.md and courses-16.md.

## Leads

1. **AO Foundation:**
   - The Asia Pacific 2027 calendars (Trauma, Spine, CMF) and the AO Trauma DACH 2027 calendar will add many runs. Re-run the courses17 build once they are published; the asset URLs may change.
   - The AO course finder pages are script-rendered.
2. **DIVI category 3 centres still open:**
   - SkillQube: needs a per-date site;
   - Helios Krefeld: script search;
   - Charité BeST: script app;
   - medcomnetwork, aQai Mainz: the paediatric anaesthesia "Rookie" course is a doctors' course, while the ventilation days have no stated audience;
   - sicher-im-notfall Hamburg: no city per date.
   - Refresher (AHA renewal) runs were not read.
3. **DGK Akademie Jahresprogramm 2027.** Fetched: `herzmedizin.de/asset/37304/Kalendarium-2027_v19.pdf`, linked from herzmedizin.de/akademiekurse. It has two columns, with city and date on one line and the title above it. Many courses are online or multi-block. It needs a column-aware parser; about 50 in-person runs.
4. **ÖGUM:** BHB Sonokurse (http only on the ÖGUM listing; try https://www.bhb-sonokurse.at course pages) and Arlberger Sonografie Akademie.
5. **ATLS** in Switzerland, Greece and Brazil: no dated national lists were found this wave. `courses14-build.js --keep-unread` now makes adding them to `atls-acs` cheap once a list is found.
6. **Open from earlier waves:** ALSO, FCCS, RCSI "TBC" runs, JPTEC, and JATEC in Aichi, Kyoto and Shiga.
