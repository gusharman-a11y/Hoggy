# Courses wave 16 (30 Nov 2026): course sessions

Branch `data-courses-16`, from `data-combined` at 301979e. Scope: `data/courses` and the course build tools only. No conference, shard, server, app or lib files were touched.

Wave 15 was cut off by a machine restart before it committed anything. Its uncommitted work (new source `courses15`, AUC ATLS rows and a NAEMT refresh in `courses14`, charset decoding in `tools/courses/http.js`) was reviewed, corrected where needed, carried over, and rebuilt from a fresh read of the live pages.

## How pages were read

The method is the same as in waves 13 and 14. Every page went through `tools/courses/http.js`, called via `tools/courses/x10/cache-fetch.js`. That client:
- honours robots.txt, including on redirect targets;
- waits at least 3 s between requests to the same host;
- sends a generic User-Agent and uses https only;
- records bot walls, 401/403 and robots refusals and skips them, never bypassing them.

Node needs `NODE_USE_ENV_PROXY=1`.

Each date was read from the course owner's or the certifying body's own page. Each quote was checked against the cached page by script, and a row whose quote was missing was dropped. Fees are given only where the page prints them, and CPD is "check provider" throughout.

The following were left out:
- online-only courses;
- congresses, symposia and meetings;
- exam preparation;
- instructor courses;
- refresher or practice slots without faculty;
- seats reserved for local staff;
- formats whose course page does not name doctors as an audience.

Coordinators' and course leaders' names, phones and e-mails were not copied. A doctor's name in a practice venue (e.g. "Praxis Dr. X") is cut to "Praxis".

**`http.js` change (from wave 15, kept).** The response body is now decoded by its declared charset, taken from the HTTP header or else from `<meta charset>`. This means Shift-JIS pages such as JATEC are read correctly. A unit test was added in `tools/courses/http.test.js`. UTF-8 pages and the test doubles behave as before.

## Numbers

| | before (data-combined) | after |
|---|---|---|
| Upcoming course sessions (end ≥ 30 Nov 2026) | 4234 | 4895 |
| Sessions in the file | 4238 | 4899 |
| Course types | 298 | 339 |
| New sessions (matched on id and on course/variant/provider/start/city) | – | 661 |

**By source:** courses15 603, courses14 58.

**By provider:**

| Provider | New sessions |
|---|---|
| DEGUM-certified ultrasound courses | 481 |
| DIVI-certified courses | 85 |
| AUC courses (not ATLS) | 19 |
| JATEC | 18 |
| AUC ATLS (Germany, Austria) | 15 |
| ATLS Sverige | 11 |
| NAEMT PHTLS/AMLS refresh | 32 |

**By country:** DE 578, US 22, JP 18, SE 12, AT 9, CH 7, IT 5, IN 2, and 1 each in PL, KR, FR, GB, MX, BE, ES, PT.

**New course types (41):**
- 22 DEGUM fields (`degum-*`)
- 7 AUC courses: `auc-tdsc`, `auc-txt`, `auc-orthoplastic`, `auc-paediatric-trauma`, `auc-geriatric-trauma-master`, `auc-boah-airway`, `auc-3t`. (`auc-act` dropped out on the live re-read: its one run, Homburg, is no longer listed.)
- `jatec`
- 11 DIVI formats: `divi-anna`, `divi-anna-kids`, `divi-traumamanagement`, `divi-intensive-transport`, `divi-smint`, `divi-bronchoscopy-icu`, `divi-paediatric-emergency`, `divi-neonatal-emergency`, `divi-aptc`, `divi-paediatric-niv`, `divi-delirium`

**Gates:** each was run before every commit and showed 0 errors:
- `merge-courses`
- `check-courses`: 29 warnings, the same as on data-combined
- `validate-data`
- `check-experiences`
- `npm test`: 155 tests, 153 pass, 0 fail, 2 skipped
- course tool tests: 0 fail

On one run `npm test` reported 1 failure. It passed on two immediate re-runs with no code change, so it looks like a timing flake rather than a data problem.

## Sources

**`courses15` (`tools/courses/x10/courses15-build.js`, `courses15-groups.js`).** Rebuild with `node tools/courses/x10/courses15-build.js --cache DIR`. The cache needs these pages:
- the DEGUM list pages: `www.ultraschall-akademie.de/kursportal/kursliste?sort=beginn_datum&order=asc&seite=1..N`;
- every `kurs-detail?kid=` page those list pages link to;
- the AUC overview;
- the JATEC schedule and outline pages;
- the DIVI calendar filtered to category 6 (pages 1–7), every event page it links to, and DIVI's course description pages.

Notes by provider:
- **DEGUM (Ultraschall-Akademie course portal).** DEGUM certifies these courses, and its page says they are aimed at doctors of all specialties. Each row is read from the course's detail page: field, course type, format, venue/address, dates, fee and places. Rows are dropped when they are:
  - online only;
  - instructor courses or exams;
  - congresses, symposia or meetings (dropped in this wave's review);
  - longer than 14 days.

  Courses with theory online and practice on site are kept and marked. Review fixes in this wave:
  - "ausgebucht: Warteliste…" is now read as `waitlist`; it had been read as `open`;
  - practice owners' names are taken out of venue names.
- **AUC (Akademie der Unfallchirurgie / German Trauma Society).** Only doctors' versions are read. ATLS runs belong to `atls-acs`, which courses14 owns, so they are read in `courses14-groups.js`.
- **JATEC (JTCR).** The schedule page is Shift-JIS, and the year comes from the 年度 (fiscal year) heading, with a `yearNote`. Day 1 is a web seminar and day 2 is in person; each row's note says so. Only venues whose page text names the city are kept: Tokyo, Tsukuba, Maebashi, Iizuka, Kobe, Hiroshima, Kagoshima and Kashihara. Venues given only by prefecture (Aichi, Kyoto, Shiga) are left out.
- **DIVI Akademie calendar, category "Fortbildung nach DIVI" only.** The other categories are third-party postings, so they are not used. The audience quote comes from DIVI's own page for each format.
  - Left out: TriK (its page names no doctors), Delirexpert:in (multi-week, nurse-led), and one Asklepios run whose venue names no town.
  - "00:00–00:00" date ranges are taken as whole days, as the same formats show elsewhere with times.

**`courses14` additions (rebuilt with `courses14-build.js` from the wave 14 cache plus the new pages):**
- AUC ATLS: 15 runs in Germany and Austria.
- NAEMT directory: refreshed with 9 new course numbers from wave 15's two passes.
- ATLS Sverige: one shop page per Grundkurs, 11 runs, SEK 16 000 excluding VAT. Runs sold only as "lokala platser" (seats kept for local staff) are not used, and neither are the refresher or instructor pages.

## Blocked or failing hosts (skipped, not bypassed)

- **Bot challenge (403):** www.gulfcoastultrasound.com.
- **Gone (404):**
  - www.promptmaternity.org/courses
  - www.das.uk.com/meetings
  - the AO Foundation AONA basic-principles page
- **Connection failed:** www.atls.no, www.atls.dk, www.atls.it, www.atls.be, www.atls.pt, www.atls.fi, www.basics.org.uk, www.sgum.ch.
- **Script-rendered, no dates in the HTML:**
  - ÖGUM course calendar (stachethemes calendar)
  - atls.ch registration tool
  - atls.se list pages (the shop's product pages were read instead)
- **Still blocked from earlier waves (not retried):** *.enrollware.com, international.heart.org, medcourse.co.uk, www.surgeons.org, www.alsg.org, www.rcoa.ac.uk and the others in courses-13.md and courses-14.md.

## Leads

1. **DIVI calendar, category "Fort-/Weiterbildung"** (about 400 entries): AHA ACLS/PALS and other courses at German simulation centres. Read the centres' own pages, not the calendar postings.
2. **DGK Akademie:** the 2027 annual programme ("Jahresprogramm 2027") is linked from herzmedizin.de and is probably a PDF.
3. **ÖGUM:** the calendar may expose a JSON feed through the stachethemes plugin. Check robots.txt first.
4. **ATLS Switzerland, Greece and Brazil (cbc.org.br):** the course pages were found, but no dated list was read.
5. **JATEC:** runs in Aichi, Kyoto and Shiga would need the city stated on the page.
6. **The open leads from courses-14.md:** ALSO, FCCS, RCSI "TBC" runs, JPTEC.
