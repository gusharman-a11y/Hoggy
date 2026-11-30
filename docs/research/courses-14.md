# Courses wave 14 (30 Nov 2026): course sessions

Branch `data-courses-14`, from `data-combined` at 0aae9b8. Scope: `data/courses` and the course build tools only. No conference, shard, server or lib files were touched.

## How pages were read

As in wave 13: pages go through `tools/courses/http.js` (via `tools/courses/x10/cache-fetch.js`), which checks robots.txt (also on redirect targets), keeps one host at least 3 s apart, sends a generic User-Agent and uses https only. Bot walls, 401/403 and robots refusals were recorded and skipped, never bypassed. Node's fetch needs `NODE_USE_ENV_PROXY=1`.

Every new date comes from the course owner's or the course centre's own page. Each quote is checked by script against the cached page text, and a row whose quote is missing is dropped. Fees only where the page prints them; CPD is "check provider" throughout. Left out, as in wave 13: online-only events, exam preparation, instructor courses, skills-check-only slots (AHA HeartCode skills sessions, ASLS evaluation blocks), self-directed practice, and courses not open to the public (NAEMT "Open to the public: No", the Gordon Center's "Private, by invitation only", JMECC runs without public recruitment).

## Numbers

"Upcoming" means a session that ends on or after 30 Nov 2026 (`node -e "...filter(x=>(x.end||x.start)>=t)..."`).

| | before (data-combined) | after |
|---|---|---|
| Upcoming course sessions | 3718 | 4234 |
| Sessions in the file | 3722 | 4238 |
| Course types | 292 | 298 |
| New sessions (not in the file before, matched on id and on course/variant/start/city/provider) | – | 530 |

By source: `courses14` 496, `intl` 31 (18 centre rows and 3 RCSI rows from the new `centres` sub-source, the rest from the full intl re-read), `aunz-wave4` 3.

By course: PHTLS 352, AMLS 94, FAMUS 16, ATLS outside the UK 15, AHA ACLS 13, AHA PALS 6, RCUK ALS 11, RCUK NLS 7, BSS 5, UK ATLS 3, BASIC 3, others 1 each.

By country: US 342, GB 56, MX 16, IE 13, AR 10, DK 9, HK 8, ES 7, BE 6, SA 6, FR 5, KR 4, JP 4, PE 4, and 1–3 each in CL, GR, IN, BO, CH, AE, IT, BR, HN, PL, SE, AU, PT, CY, KE, CA, UY, TT, MD, MY, SG.

All gates were run before each commit, each with 0 errors: `merge-courses`, `check-courses` (29 warnings, all sessions that finished before today, as on data-combined), `validate-data`, `check-experiences`, `npm test` (124 tests, 122 pass, **0 fail**, 2 skipped). The course tool tests (`node --test tools/courses/*.test.js tools/courses/x10/*.test.js`) pass 44/44.

`merge-courses` still refuses 19 intl rows (RCS England learner-led laparoscopic practice and practice MRCS OSCE days), as in wave 13: self-directed practice and exam preparation.

## 1. The 22 sessions wave 13 had to hold back

`tools/merge-courses.js` lets only the source that owns a course id add sessions to it (core ids excepted). The weekly refresh does not pass `--allow-shared`, and that is deliberate: two sources describing the same run under different provider names would both survive the natural-key de-duplication, and an owning source that re-reads its listing every week would no longer be the single place where that course's rows are kept fresh. So the held rows were not let in through `--allow-shared`, and the check was not weakened. Each row was given to the source that owns its course type, in a way that survives that source's own rebuild:

- **intl (owns rcuk-als, rcuk-nls, atls, bss, ccrisp).** intl is rebuilt every week by `tools/courses/x10/intl-run.js`, which overwrites `intl.sessions.json`, so hand-added rows would be lost. The runner now has a fifth sub-source, `centres` (`tools/courses/x10/intl-centres.js`), that reads the course centres' own date lists for intl-owned types: the RUH Bath course table (e-ALS, NLS, ATLS), the RCPSG education listing and the Cambridge PGMC course list (BSS, CCrISP), and RCSI's course pages (BSS, CCrISP; found through RCSI's sitemap). Centre rows are added last and dropped when the course owner's own list (RCUK, RCS England, RCSEd) already has the same course, variant, start and town, so the owner's row always wins. `intl-run.js --from` still works with older saved runs that have no `centres.out.json`. A unit test is in `tools/courses/x10/intl-centres.test.js`.
- **aunz-wave4 (owns basic-icu).** aunz-wave4 has no runner; its sessions file is a hand-checked static file that the refresh merges as it is. The three BASIC runs were added to it from the same CUHK registration list its other rows come from, and the course's countries now read AU, HK, SG.

What happened to each of the 22:

| Held in wave 13 | Now |
|---|---|
| RUH Bath e-ALS ×8 | 8 added through intl `centres` (3–4 Dec 2026, 17–18 Jun 2027, 2–3 Dec 2027, 3–4 Feb 2028). Two more Bath e-ALS dates on the page (4–5 Feb 2027) were already in intl from the RCUK list, so the RCUK rows stand. |
| RUH Bath NLS ×4 | 4 added through intl `centres` (19 Mar, 25 Jun, 17 Sep, 12 Nov 2027) |
| RUH Bath ATLS ×3 | 3 added through intl `centres` (4–5 Mar 2027, 9–10 Sep 2027, 2–3 Mar 2028) |
| BSS ×3 (RCPSG ×2, Cambridge ×1) | 3 added through intl `centres` |
| ALS ×1 (Cambridge PGMC, 26 Apr 2027, venue Huntingdon) | Not added: it is the same run RCUK already lists for Addenbrooke's on 26 Apr 2027 (intl row). `intl-centres.js` does not read Cambridge's ALS dates for that reason. |
| BASIC ×3 (Hong Kong 15–16 Dec 2026, Changi Singapore 18–19 Feb 2027, Calvary Mater Newcastle 14–15 Oct 2027) | 3 added to aunz-wave4 |

So 21 of the 22 are in, and the 22nd was a duplicate. The RCPSG and Cambridge CCrISP rows the new sub-source reads are all held by RCS England already (5 rows dropped as "held by owner" on this run). RCSI added BSS ×2 (25–26 Feb, 25–26 May 2027) and CCrISP ×1 (13–14 May 2027) in Dublin.

## 2. New source `courses14` (`data/courses/sources/courses14.*`)

Built by `tools/courses/x10/courses14-build.js` (a copy of the wave 13 build with its own output names) from `tools/courses/x10/courses14-groups.js`. To rebuild: page the NAEMT directory with `node tools/courses/x10/courses14-naemt-list.js OUT.jsonl` (twice; the grid's order changes between posts, so one pass sees about 70% of the 1,603 listed courses) and refresh `tools/courses/x10/courses14-naemt.txt`; cache the pages with `node tools/courses/x10/cache-fetch.js --cache DIR --list FILE`; then `node tools/courses/x10/courses14-build.js --cache DIR`. As in wave 13, a row is dropped when another source already holds the same course, start and city, or when its course id belongs to another source.

| Provider (page) | Sessions | Notes |
|---|---|---|
| NAEMT course directory: PHTLS | 352 | 178 training centers (PHTLS and AMLS together) in 32 countries; full, hybrid (88 with AMLS) and refresher (90 with AMLS) courses |
| NAEMT course directory: AMLS | 94 | |
| Society for Acute Medicine FAMUS listing | 16 | London, Birmingham, Bradford, Cambridge (part online), Nottinghamshire, Middlesbrough, Manchester, Doncaster, Wrexham, Dublin |
| RCSI (ATLS Ireland) | 9 | Sligo, Dublin ×3, Cork ×2, Kilkenny, Drogheda, Galway |
| South Dakota DOH | 6 | Sioux Falls ×5, Spearfish (full); $875 |
| University of Toledo | 12 | ACLS provider ×3, ACLS renewal ×6, PALS ×3 |
| HA Hong Kong AETC | 7 | ACLS provider ×4 (two-day, 8 Dec 2026 to 3 Mar 2027), PALS provider ×3; the ACLS renewal table had no dates |

(4 rows were dropped by the merge as duplicates of another row with the same course, provider, start and city: NAEMT lists some courses twice under two numbers.)

New course types: `phtls`, `amls`, `atls-acs`, `aha-acls`, `aha-pals`, `famus`. AHA PALS classes get their own `aha-pals` id rather than the core `pals` entry: that entry is the AU/NZ placeholder that `tests/courses.test.js` ("no made-up dates for EMST and PALS") keeps unverified and empty, and the test is right to.

Notes:
- **NAEMT (PHTLS, AMLS).** The directory (`/education/CourseDirectory`) is NAEMT's own list of every course its training centers register. Each row is read from the course's own details page (`?mode=Details&coursenumber=…`): program, course type, course number, start and end dates, training center, facility and city. Only courses marked "Open to the public: Yes" are kept, and only provider, hybrid provider and refresher courses (no instructor or first-responder courses). Coordinator names, phones and e-mails on the page are not copied; the provider is the training center. `sourceRef` is `naemt:<course number>`. Hybrid courses carry a note that the online modules come first. A handful of courses run over a week or more of evenings (for example 7–16 Dec 2026, Hillsborough NC); their dates are as NAEMT gives them.
- **ATLS outside the UK (`atls-acs`).** intl's `atls` is the UK course (RCS England / RCSEd), so Irish and US runs have their own id. RCSI (ATLS Ireland): one page per run, from `www.rcsi.com/online/sitemap.xml`; two pages say "TBC" and are left out. The Galway page's title says "Dublin" but its venue line names the University Student Accommodation Complex, Renmore, Galway; the row uses Galway and says so in `cityNote`. South Dakota DOH: the 2027 ATLS list; the 5–6 Jan 2027 line gives no city ("FULL") and is left out.
- **AHA ACLS/PALS.** Hospital Authority Hong Kong A&E Training Centre (two-day courses whose two days are not consecutive carry a `sessionNote`) and the University of Toledo life support listing. Enrolment "Closed" is recorded as `seatsStatus: closed`.
- **FAMUS.** The Society for Acute Medicine's FAMUS course listing (17 courses); the venue and cost come from each course's SAM page where given. The 12 Dec 2026 course listed only as "Ireland" has no city and is left out.

## 3. AU/NZ providers re-read for 2027 dates

No new AU/NZ sessions this run:
- **Already held in full:** Alfred ICU 2027 calendar (16 courses; the Burns Symposium is a conference), APLS NZ (14), ACCO calendar (all four 2027 courses), SCSSC EMAC and ATTAAC, TEN-360's 2027 Humanitix events and the ARC rows for Hindmarsh.
- **Still no 2027 dates:** Health Workforce Queensland ("The 2027 Calendar will be released soon"), RWAV events.
- **Gone (404):** the Adelaide Health Simulation course page (www.adelaide.edu.au/health-simulation/courses).

## Looked at and not used

- **Enrollware AHA training-centre schedules** (lifesavingcertified, goacls, woodsonedu, citywidecpr, valleyhealthlink, allcarecpr, tuftsmedicalcenter …): every subdomain tried returned a bot challenge (HTTP 403). Not bypassed.
- **AHA International** (international.heart.org): Cloudflare challenge.
- **University of Miami Gordon Center** course portal: ACLS dates are listed, but the pages never name the city or venue; ATLS runs are "Private, by invitation only".
- **ODU Sentara simulation catalogue** (sim.odu.edu): ATLS dates, but no city on the page.
- **JMECC** (jmecc.net): 104 runs listed, but about 6 recruit publicly and the list gives the prefecture and hospital, not a city.
- **ICLS (icls-web.com)** and the **IRC Italy** course calendar: behind a login or rendered by script.
- **JATEC** (jtcr-jatec.org): Shift-JIS page; the course list was not read this run.
- **PHTLS Germany** (phtls.de): dates come from a booking widget not in the HTML.
- **CMC Resuscitation Training Centre, Hong Kong**: the calendar shows only the current month.
- **ITLS at AETC Hong Kong**: no dates listed.

## Blocked or failing hosts (skipped, not bypassed)

- **Bot challenge (403):** *.enrollware.com, international.heart.org, medcourse.co.uk (Bromley Emergency Courses).
- **TLS/server error:** www.atls.nl (HTTP 525).
- **Gone (404):** www.naemt.org/education/naemt-courses, www.facs.org ATLS find-a-course, www.aafp.org/cme/programs/also/courses.html, www.sccm.org FCCS find-a-course, www.rnoh.nhs.uk courses page, www.vumc.org resuscitation-program pages, www.adelaide.edu.au/health-simulation/courses.
- **Not https:** jmecc.net links to http-only pages from naika.or.jp (the https site was read).
- **Still blocked from earlier waves (not retried):** www.surgeons.org, www.alsg.org, www.healthnz.govt.nz, www.rcoa.ac.uk and the others listed in courses-13.md.

## Leads

1. **NAEMT directory**: a filtered post (Program Type = PHTLS/AMLS, Open to public = Yes) would read the whole list in a few pages instead of two passes over 33; the RadGrid filter needs its combo-box client state.
2. **AAFP ALSO** courses have one page per run (e.g. Jonesboro 6 Mar 2027, Leawood 14 Apr 2027); a dated list was not found.
3. **FCCS (SCCM)**: hospital pages (Houston Methodist, Geisinger, RWJ, SimTiki) list 2026 runs only so far.
4. **RCSI**: ATLS Sligo (Sep) and Limerick (Nov) 2027, BSS Nov 2027 and CCrISP Sep/Nov 2027 are "TBC"; re-read.
5. **JATEC / JPTEC** (Japan) course lists: decode Shift-JIS before quoting.
6. **AU/NZ**: Health Workforce Queensland 2027 calendar; FPNSW, UQ and SCGH leads from courses-13 still open.

