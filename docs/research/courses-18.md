# Courses wave 18 (1 Dec 2026): course sessions

Branch `data-courses-18`, from `data-combined` at c90b328. Scope: `data/courses` and the course build tools only. No conference, shard, server, app or lib files were touched.

## How pages were read

The method is the same as in waves 13 to 17. Every page went through `tools/courses/http.js`, called through `tools/courses/x10/cache-fetch.js`. That client:
- honours robots.txt, including on redirect targets, and `Crawl-delay`;
- waits at least 3 s between requests to the same host;
- sends a generic User-Agent and uses https only;
- records bot walls, 401/403/429 and robots refusals and skips them, never bypassing them.

Node needs `NODE_USE_ENV_PROXY=1`.

Each date was read from the course owner's or the certifying body's own page or calendar. Each quote was checked against the cached page (or the PDF's text) by script, and a row whose quote was missing was dropped. Fees are given only where the page prints them, and CPD is "check provider" throughout. Left out, as before: online-only events, webinars, seminars, symposia, congresses, meetings, exam preparation, instructor courses, courses for other professions only, closed groups, and rows whose city is not stated. Names, phones and e-mails of course leaders and coordinators were not copied.

**New guard.** `courses18-build.js` drops any session that matches a conference row in `data/conferences.js` (the `tools/course-dupes.js` rule that `validate-data.js` counts), so "rows matching a course session" stays 0. It dropped the two Difficult Airway Course runs (Boston, April 2027), which are already conference rows. The weekly intl re-read brought in an RCS England ATLS run (Merthyr Tydfil, 13 Mar 2027) that is also a conference row; that one row was taken out of `intl.sessions.json` (see Leads).

### Tool changes

- **New source `courses18`:** `tools/courses/x10/courses18-build.js` (a copy of the courses17 build, plus the conference-row guard and a `file(u)` helper so a parser can reach the cached PDF) and `courses18-groups.js`. Rebuild with `node tools/courses/x10/courses18-build.js --cache DIR`.
- **`courses18-kacpr.js`:** the KACPR (Korea) schedule parser, shared by courses18 (KALS) and courses14 (AHA ACLS/PALS, which courses14 owns).
- **DGK-Akademie PDF parser** (in `courses18-groups.js`): each PDF page is a spread of two printed pages, so the parser cuts each spread in half with `pdftotext -layout -x/-W` and reads title and run lines per printed page. The quote (title and "City DD. – DD.MM.YYYY") is then checked against the whole PDF's text.
- **`courses18-atlsin-list.js` and `courses18-atlsin.txt`:** the ATLS India calendar is an ASP.NET form (one month per postback). The script reads December 2026 to December 2027 once (robots.txt checked: none, 404) to list the course ids. Each run is then read from its own GET page (`detailscourse.aspx?id=N`), like the NAEMT directory in wave 14.
- **`courses15-build.js --keep-unread`:** the same partial rebuild courses14 has. DEGUM detail pages that were not re-read keep their rows.
- **`courses14-groups.js`:**
  - KACPR AHA ACLS rows;
  - ATLS India;
  - two Iowa hospital ATLS pages;
  - `TUNISIA` and `IRAQ` added to the NAEMT country map;
  - `yearInferred` passed through;
  - `atls-acs` now has variants (full, hybrid, refresher).
- **`courses14-naemt.txt`:** 40 new course numbers from two fresh passes of the directory.
- **Gate script:** stops at the first failure and re-runs `npm test` once before naming a failing test. It also fails if validate-data's "rows matching a course session" is not 0. It never needed the re-run this wave.

## Numbers

"Upcoming" means a session that ends on or after 1 Dec 2026.

| | before (data-combined) | after |
|---|---|---|
| Upcoming course sessions | 5295 | 5481 |
| Sessions in the file | 5299 | 5481 |
| Course types | 473 | 517 |
| New upcoming sessions | – | 194 |

New sessions are matched on id and on course, variant, start, city and provider. The net gain is 186, because the refresh also dropped runs that finished or are no longer listed.

**The 400 target was not reached.** The AO Asia Pacific and DACH 2027 calendars, the expected big source, are still not published. Most AU/NZ providers were already held in full through late 2027.

**AU/NZ:** 9 new sessions, all AU, all from the core and x10 refresh:
- The Alfred (APLS/ARC rows) 3
- SHINE SA 3
- APLS Australia 2
- RescueMED 1

NZ: 0 new.

**By source:** courses14 117, courses18 65, core 5, intl 3, womens-gp 3, resus 1.

**By provider (new sessions):**

| Provider | New |
|---|---|
| ATLS India sites (13 sites, e.g. IIEMS Kochi 12, KGMU Lucknow 8) | 55 |
| NAEMT PHTLS/AMLS (new course numbers) | 37 |
| DGK-Akademie (German Cardiac Society) | 26 |
| KACPR training sites, Korea (AHA ACLS 18, KALS 10) | 28 |
| EFSUMB endorsed courses and Euroson School | 12 |
| RCPSG Glasgow | 7 |
| University of Iowa CPSS and UnityPoint Des Moines (ATLS) | 7 |
| BHB Sonokurse Salzburg | 5 |
| AAFP ALSO | 3 |
| NTRI Procedures Course (Berlin, Cambridge) | 2 |
| Refresh of core and x10 runners (ARC/APLS/ACRRM/NZDA, resus, womens-gp, intl) | 12 |

DEGUM gave 4 new detail pages. They are kept through courses15 `--keep-unread`; they matched held runs, so none counts as new.

**By country:**
- IN 55, DE 28, KR 28, US 26, GB 10, AU 9, GR 9, AT 5
- BR, EC, PL, MX 3 each; CH, TN 2 each
- 1 each in PE, IQ, TR, CL, UA, AE, BE, DK

That makes 22 countries.

**New course types: 44, all in courses18.**
- 20 DGK-Akademie courses (`dgk-*`)
- `kals`
- `ntri-procedures-course`
- 12 EFSUMB courses (`efsumb-*`)
- `aafp-also`
- 6 RCPSG courses (`rcpsg-*`)
- 3 BHB Sonokurse courses (`bhb-ultrasound-*`)

**Gates:** each was run before every commit and showed 0 errors:
- `merge-courses`
- `check-courses`: 25 warnings, all sessions that have finished
- `validate-data`: rows matching a course session 0
- `check-experiences`
- course tool tests: 46 pass
- `npm test`: 157 tests, 155 pass, 0 fail, 2 skipped

## Sources

1. **Refresh (`node tools/refresh-courses.js --x10-weekly`).** Re-read:
   - core: APLS Australia Arlo, ARC, ACRRM, NZDA;
   - resus, womens-gp and intl.

   This added 5 core and 7 x10 sessions, updated 90, and removed 6 that had finished or are no longer listed. The report it writes in docs/research was not kept.
2. **NAEMT directory.** Two passes of `courses14-naemt-list.js` (1,563 courses) gave 40 PHTLS/AMLS course numbers that are open to the public and not yet held. Their detail pages were cached and courses14 was rebuilt with `--keep-unread`.
3. **DGK-Akademie, Akademie-Kurse 2027** (`herzmedizin.de/asset/37304/Kalendarium-2027_v19.pdf`; courses-17 lead).
   - 26 in-person runs in 22 German cities.
   - Left out: online runs, runs taught in blocks or parts, the exam preparation course (Dachau), refreshers, Young DGK events, the expert meeting, AGIK Web sessions, the TAVI prosthesis certification preparation, the AGIK Fellowship and the psychosomatics course. The AGIK Lungenarterienembolie summit is left out too. The MRI course's second Weinheim date is printed without a city, so it is left out as well.
   - Cross-listed courses (printed in two subject sections) were kept once.
4. **KACPR, Korea** (`www.kacpr.org/education/application-list.php?gubun=1&s_date=…`, one page per day, 1 Dec 2026 to 28 Feb 2027).
   - Every KALS/KPALS/ACLS/PALS run's own page was read for its dates, audience (교육대상), venue and fee.
   - Most runs are closed groups: one hospital's staff, one college's students, "외부인 신청 불가" (no outside applicants). A run is kept only when its audience names doctors (의사) without such a restriction: 28 of 96.
   - City: a metropolitan-city tag ([서울] Seoul and so on), or for two province sites the venue address (부천시 Bucheon, 아산시 Asan).
   - Korean site names are kept as given.
5. **ATLS India** (`www.atls.in`). 62 course pages for December 2026 to December 2027. 55 kept:
   - Aster MIMS (6 runs): no city in the site name or address, so left out.
   - One KGMU run: its two date lines disagree, so left out.
   - Fees for India and SAARC participants where the page gives one plain fee.
6. **EFSUMB** endorsed-courses list and Euroson Schools list. 11 endorsed courses (Thessaloniki, Serres, Liverpool, Aarhus) and the Euroson School in Berlin; the online neonatal school is left out.
7. **RCPSG education listing** (Glasgow, 12 pages). College courses for doctors:
   - Kept: casting, GI and vascular anastomosis, IMPACT ×2, procedural skills for medical trainees, ASiCS.
   - Already held under other sources' course ids: Basic Laparoscopic Skills and Basic Orthopaedic Procedural Skills (other sources own the ids), and BSS and CCrISP (intl).
   - Left out: webinars, conferences, exam and interview preparation, dental and podiatry courses, non-clinical workshops, and courses at the anatomy centre whose listing names no city.
8. **US ATLS pages:**
   - University of Iowa CPSS, Iowa City: hybrid and refresher courses. The year is inferred from the "2026/2027" heading and recorded in `yearNote`.
   - UnityPoint Iowa Methodist, Des Moines: a provider course and a refresher.
9. **BHB Sonokurse, Salzburg** (courses-17 ÖGUM lead): five 2027 courses; venue from the organiser's directions page.
10. **AAFP ALSO:** three 2027 course pages, found through AAFP's sitemap (the listing is script-rendered).
11. **The Alfred's events:** two NTRI Procedures Course runs in Europe (Berlin, Cambridge). Its 2027 Australian runs are not listed yet.

## Blocked or failing hosts (skipped, not bypassed)

- **Bot challenge (403):**
  - medicine.unimelb.edu.au (critical care workshops)
  - www.otago.ac.nz (rural simulation courses)
  - wd.vghtpe.gov.tw (Taipei VGH ACLS tables)
  - www.esska.org
  - www.peacehealth.org
- **Rate-limited (HTTP 429 on every try):** www.nhghealth.com.sg (TTSH ATLS and DATC pages, which list 2027 TTSH and SGH ATLS dates).
- **robots.txt disallows:**
  - ranzcog.edu.au/events/
  - sirmed-kurse.paraplegie.ch
  - acls.jp: the course search is a POST driven by scripts under `/script/`, which robots.txt disallows, so it was not used.
- **Connection failed:**
  - www.jptec.or.jp
  - www.also-japan.jp
  - eyeandear.org.au
  - www.arlberger-sonografie.at
  - www.sonoakademie.at
  - www.rcplondon.ac.uk
  - atls.in (bare domain; www.atls.in works)
- **Gone (404):**
  - cicm.org.au course page
  - acem.org.au/Content-Sources/Events
  - www.anzca.edu.au/events
  - racgp.org.au events path
  - www.asum.com.au/education/events/
  - www.rcog.org.uk events
  - www.rcpi.ie courses
  - www.rcpe.ac.uk events
  - ics.ac.uk FUSIC course page
  - www.usz.ch ACLS page
  - www.aofoundation.org/veterinary/education (veterinary is out of scope anyway)
- **Script-rendered, no dates in the HTML:**
  - RACGP faculty events
  - ÄKWL Akademie catalogue (external search API)
  - herzmedizin.de course calendar
  - J-CIMELS
  - theairwaysite.com calendar filters (the default view was read)
- **Read, not used:**
  - **AO Foundation:** the Asia Pacific (Trauma, Spine, CMF) and AO Trauma DACH calendars are still 2026 editions; the Recon Asia Pacific 2026-2027 calendar was read in wave 17.
  - **Asia-Pacific:**
    - SingHealth ACLS: dates by e-mail only.
    - HKCEM e-portfolio events: no venue or format per event.
    - OMSB Oman calendar: no city or venue.
    - DMRTI (US military) ATLS: tri-service; provider and instructor columns interleaved; no city.
  - **AU/NZ:**
    - Health Workforce Queensland: "The 2027 Calendar will be released soon".
    - CareFlight: no 2027 dates; its Trauma Care Workshops are for community first responders.
    - ACEM: supervisor workshops only.
    - Auckland ACME: ended.
  - **Other:**
    - LHSC (Canada) ATLS: 2026 only.
    - JATEC: rows in Shiga, Aichi and Kyoto still give only the prefecture.
- **Still blocked from earlier waves (not retried):** *.enrollware.com, international.heart.org, www.surgeons.org, www.alsg.org, www.rcoa.ac.uk, app1.edoobox.com and the others in courses-13.md to courses-17.md.

## Leads

1. **AO Foundation:** re-run the courses17 build once the Asia Pacific 2027 (Trauma, Spine, CMF) and AO Trauma DACH 2027 calendars are out. This is the largest single source still pending.
2. **Conference fix shard:** the conference row `rcs-england-advanced-trauma-life-support-atls-provider-course-merthy-2027-03-13` duplicates an RCS England ATLS run. A conference-side fix (remove + duplicateOfSession) would let intl keep the run; until then the weekly intl refresh will bring it back and validate-data will count 1.
3. **TTSH/SGH ATLS (Singapore):** the page lists 2027 dates for both hospitals but answered 429 all day; try again on another day, once.
4. **KACPR:** the schedule shows about three months ahead; re-read monthly. KPALS and KALS EP runs open to doctors appear rarely.
5. **ATLS India:** re-run `courses18-atlsin-list.js` each quarter. Aster MIMS (Kozhikode) would be in if its page named the city.
6. **Health Workforce Queensland 2027 workshop calendar:** due "soon".
7. **The Alfred:** The Procedures Course, the Emergency Medicine Workshop and the Essential Emergency Skills Course usually list Australian dates; none are listed for 2027 yet.
8. **Open from earlier waves:** FCCS, RCSI "TBC" runs (Sligo, Limerick), JPTEC, JATEC prefecture-only venues.
