# Courses wave 19 (3 Dec 2026): course sessions

Branch `data-courses-19`, from `data-combined` at fbbfc24. Scope: `data/courses` and the course build tools only. No conference, shard, server, app or lib files were touched.

## How pages were read

The method is the same as in waves 13 to 18. Every page went through `tools/courses/http.js`, called through `tools/courses/x10/cache-fetch.js`. That client:
- honours robots.txt, including on redirect targets, and `Crawl-delay`;
- waits at least 3 s between requests to the same host;
- sends a generic User-Agent and uses https only;
- records bot walls, 401/403/429 and robots refusals and skips them, never bypassing them.

Node needs `NODE_USE_ENV_PROXY=1`.

Each date was read from the course owner's or the certifying body's own page or calendar. Each quote was checked against the cached page by script, and a row whose quote was missing was dropped. Fees are given only where the page prints them, and CPD is "check provider" throughout. Left out, as before: online-only events, webinars, seminars, symposia, congresses, meetings, exam preparation, instructor courses, courses for other professions only, closed groups, and rows whose city is not stated. Names, phones and e-mails of course leaders and coordinators were not copied.

The courses19 build keeps the wave 18 guard: a session that matches a conference row in `data/conferences.js` is left out, so validate-data's "rows matching a course session" stays 0. This wave it left out all nine ESSO courses and the ESRA-listed UNC Chapel Hill course, which are already conference rows.

### Tool changes

- **New source `courses19`:** `tools/courses/x10/courses19-build.js` (the courses18 build, with the conference-row guard) and `courses19-groups.js`. Rebuild with `node tools/courses/x10/courses19-build.js --cache DIR`.
- **`--keep-unread` for `courses17-build.js` and `courses18-build.js`**, the same partial rebuild courses14 and courses15 have. ABLS (courses17) and KACPR KALS (courses18) could then be re-read without re-reading the AO calendars, the DGK PDF and the other pages.
- **Partial rebuilds keep their evidence.** In all four `--keep-unread` builds, a course type that is re-read now keeps:
  - its format evidence when that page was not re-read;
  - the providers whose pages were not re-read.
  
  Before this, a partial courses14 rebuild dropped the RCSI quote and the AUC, ATLS Sverige and Iowa providers from `atls-acs`.
- **Lists:**
  - `courses14-naemt.txt`: 64 new NAEMT course numbers from two passes of the directory (1,608 courses);
  - `courses18-atlsin.txt`: 17 new ATLS India course ids.
- **Gate script:** the same as wave 18. It stops at the first failure and fails if validate-data's "rows matching a course session" is not 0.

## Numbers

"Upcoming" means a session that ends on or after 3 Dec 2026.

| | before (data-combined) | after |
|---|---|---|
| Upcoming course sessions | 5442 | 5570 |
| Sessions in the file | 5481 | 5570 |
| Course types | 517 | 529 |
| New upcoming sessions | – | 223 |

New sessions are matched on id and on course, variant, start, city and provider. The net gain is 128: the refresh also dropped runs that finished on 1–2 Dec or are no longer listed. ABLS and AO course types whose runs have all finished dropped out of the catalogue when courses17 was rebuilt.

**The 400 target was not reached.** Several things were checked and gave nothing new:
- **AO calendars:** all 23 calendars were re-read, and the Asia Pacific (Trauma, Spine, CMF) and AO Trauma DACH calendars are still the 2026 editions. North America, Latin America and Middle East are held in full; a courses17 rebuild added no runs.
- **AU/NZ leads:**
  - Health Workforce Queensland: the 2027 calendar is "released soon".
  - The Alfred: no 2027 Australian runs.
  - TTSH/SGH ATLS: 429 again.
- **National resuscitation councils:**
  - NZRC, SRFAC and the Resuscitation Council of Southern Africa publish no dated course lists.
  - RCUK's ILS and PILS pages list course centres, not dates.

**AU/NZ:** 4 new sessions:
- NZRC CORE Advanced, Albany (Emcare, core refresh)
- NZRC CORE Immediate, Christchurch (Resuscitation Matters, resus)
- 2 ACCCN rows, Lismore (resus refresh)

**Asia–Pacific:**
- Singapore 19 (SingHealth SIMS)
- India 17 (ATLS India 15, ERC courses in Chennai and elsewhere)
- Korea 7 (KACPR)
- Japan 1 (DSTC Tokyo)
- Sri Lanka 1 (ERC)

**By source:** intl 93, courses14 70, courses19 44, courses18 5, courses15 5, resus 3, courses17 2, core 1.

**By provider (new sessions):**

| Provider | New |
|---|---|
| RCUK course centres (intl weekly refresh) | 56 |
| NAEMT PHTLS 40, AMLS 13 (new course numbers) | 53 |
| ERC CoSy course organisers (intl) | 23 |
| SingHealth SIMS, Singapore (EAMC, FCCS, SNRC, POCUS, FACT, laparoscopy, OBSTET) | 19 |
| ATLS India sites | 15 |
| ESRA workshops and cadaver courses (ESRA's own 4, accredited 4, listed 3) | 11 |
| RCS England and RCSEd (ATLS, BSS, CCrISP and others, intl) | 11 |
| AHLS (Advanced Hazmat Life Support) | 8 |
| IATSIC DSTC courses | 6 |
| DEGUM-certified ultrasound courses | 5 |
| KACPR: KALS 5, AHA ACLS/PALS 2 | 7 |
| ABA ABLS Live | 2 |
| Core and resus refresh (NZRC, ACCCN) | 4 |

**By country:**
- GB 75, US 43, SG 19, IN 17, NL 13, KR 7, DE 5
- EG 4; EC, NO, CZ, AT, CH 3 each; AR, KE, NZ, BO, AU 2 each
- 1 each in JP, EE, FI, ZA, GR, TR, HU, UY, ES, BE, IS, LK, CA, MX, PT

That makes 33 countries.

**New course types: 20, all in courses19.**
- 7 SingHealth SIMS courses (`sims-*`)
- `ahls-provider`
- 11 ESRA workshop and cadaver course types (`esra-*`)
- `iatsic-dstc`

**Gates:** each was run before every commit and showed 0 errors:
- `merge-courses`
- `check-courses`: 25 warnings, all sessions that have finished
- `validate-data`: rows matching a course session 0
- `check-experiences`
- course tool tests: 46 pass
- `npm test`: 164 tests, 162 pass, 0 fail, 2 skipped

## Sources

1. **Refresh (`node tools/refresh-courses.js --x10-weekly`).** Core, resus, womens-gp and intl. It added 1 core session, updated 94 and removed 8. The report it writes in docs/research was not kept. The RCS England ATLS run in Merthyr Tydfil (13 Mar 2027) came back into `intl.sessions.json` and was taken out again: it is a conference row (lead 2).
2. **NAEMT directory:** two passes of `courses14-naemt-list.js`. 64 PHTLS/AMLS course numbers open to the public and not yet held; 11 of them are PHTLS for First Responders, which the parser leaves out. courses14 was rebuilt with `--keep-unread`.
3. **ATLS India:** `courses18-atlsin-list.js` again (December 2026 to December 2027). 17 new course ids; two runs (ids 1061 and 1202) were left out because their two date lines disagree.
4. **DEGUM course portal:** 26 list pages and 33 new detail pages. Most new entries are online, congresses or symposia. 5 in-person courses were added.
5. **DIVI Akademie, category 6:** re-read; the 8 new entries are formats not kept (Delirexpert:in, TrIK), or the venue names no town.
6. **KACPR, Korea:** day pages 3 Dec 2026 to 31 Mar 2027 and 53 course pages. There are no runs yet from March. The same open-to-doctors rule as wave 18 (no closed groups) gave 5 KALS and 2 AHA runs.
7. **ABA ABLS list:** 2 new runs (Austell GA, Rochester).
8. **SingHealth SIMS (Academia, SGH campus)** course pages: courses whose page names doctors and gives dated 2027 runs, with fees.
   - Left out: ACLS ("email for dates"), ACE-Pro and ETEGS (2026 only), and the SNRC basic level (for nursing staff).
   - SNRC full provider runs are offered on either of two days ("6 or 7 January 2027"); both days are listed.
9. **AHLS calendar** (www.ahls.org/calendar): provider courses in Nieuwegein, Pilar (Buenos Aires), Marietta, Oklahoma City and Rochester. The Quebec run is virtual, so it is left out. The provider page gives AMA PRA Category 1 credit (physicians).
10. **ESRA:**
    - ESRA's own cadaver workshops: Innsbruck (RA and pain), with dates from their pages; Prague, from the events list.
    - The Residents & Trainees Workshop (Porto).
    - Accredited workshops: Kocaeli, Watford, Ubbergen and Nieuwegein.
    - Courses ESRA lists: Bangalore, East Surrey and Aberdeen.

    Where the year comes from the list's year heading, `yearNote` says so. Left out: congresses, the Winter Week, the instructor course and online events.
11. **IATSIC "Planned DSTC/DATC Courses":** Tokyo, Tartu, Kuopio, Johannesburg, Oslo and Vancouver. Sydney is already held as `dstc-datc` (swslhd-liverpool), so it is not repeated. Coordinators' names and e-mails were not copied.
12. **ESSO courses:** all 9 in-person courses are already conference rows, so the guard left them out.

## Blocked or failing hosts (skipped, not bypassed)

- **Rate-limited (429):** www.nhghealth.com.sg (TTSH/SGH ATLS page; one try).
- **Bot challenge (403):**
  - www.careers.health.qld.gov.au (Queensland rural generalist workshops, which list 2027 trainee workshops)
  - www.aic.cuhk.edu.hk (BASIC courses)
  - www.eans.org
- **robots.txt disallows:**
  - csds.qld.edu.au (Clinical Skills Development Service)
  - airwaycourse.com
- **Results empty to our client:** corsi.ircouncil.it (Italian Resuscitation Council calendar). The calendar's search is a CSRF-protected POST, and it returned an empty body twice. It was not pursued further, and the User-Agent was not changed.
- **Connection failed:**
  - www.atls.nl (525)
  - www.sseh.nl
  - www.mmsnl.nl
  - www.hkjcilc.hk
  - www.hkcem.com
  - www.hkresus.org
  - www.espen.org
  - www.eaes.eu
  - www.ultrasoundvillage.com.au
  - pocusfundamentals.com.au
  - www.uienz.co.nz
- **Gone (404):**
  - www.jaam.jp/icls/
  - www.ircad.fr/training-center/ (the live course finder says "registrations for 2027 will open soon")
  - www.sccm.org FCCS page
  - www.rcsi.com/online/find-a-course/cpd (RCSI is read through its sitemap)
- **Script-rendered or no dates:**
  - facs.org ATLS/ATOM course calendar (script; the site also restricts reuse of its content)
  - ede2.pensivo.com (EDE courses)
  - neurocriticalcare.org ENLS live events
  - sem.org.tw AHA list
  - ESCMID event calendar (one month per view)
  - ASUM event list and CCPU provider register (no dates)
  - NCPR (Japan) course system
  - icls-web.com (needs an account)
  - srfac.sg (directory only)
- **Read, not used:**
  - **JMECC (jmecc.net):** 105 courses listed, but only 6 are open to outside applicants (公募 有); 5 of those are closed for registration and one has no recruitment yet. The venue is given only by prefecture.
  - **University of Miami Gordon Center:** ATLS (3 provider, 2 refresher) and AHA ACLS (18 runs), but no page states the city or address.
  - **Taiwan Society of Emergency Medicine:** about 4 non-society courses.
  - **Perth Cardiac PoCUS:** 2026 only.
- **Still blocked from earlier waves (not retried):** *.enrollware.com, international.heart.org, atlas.heart.org (Cloudflare), www.surgeons.org, www.alsg.org, www.rcoa.ac.uk, app1.edoobox.com and the others in courses-13.md to courses-18.md.

## Leads

1. **AO Foundation:** the Asia Pacific 2027 (Trauma, Spine, CMF) and AO Trauma DACH 2027 calendars are still not out. Re-run with `courses17-build.js --cache DIR --keep-unread` once they are; caching only the AO PDFs is then enough.
2. **Conference fix shard:** `rcs-england-advanced-trauma-life-support-atls-provider-course-merthy-2027-03-13` still duplicates an RCS England ATLS run. Until the conference side is fixed, every weekly intl refresh brings the row back and it has to be taken out of `intl.sessions.json` again.
3. **TTSH/SGH ATLS (Singapore):** 429 on 1 and 3 Dec; try again another week, once.
4. **Health Workforce Queensland 2027 calendar:** still due "soon". The Queensland Health rural generalist workshop pages list 2027 dates but are behind a bot challenge.
5. **KACPR:** no March 2027 runs yet. Re-read monthly with the courses14 and courses18 `--keep-unread` builds.
6. **Gordon Center (Miami):** 23 runs would qualify if a page stated the city or venue address.
7. **Italian Resuscitation Council calendar:** the public search returned nothing to a plain client. Worth one more look; IRC lists more than 350 centres.
8. **IRCAD 2027** (registrations "will open soon"), **The Alfred 2027**, and the open leads from earlier waves: FCCS, RCSI "TBC" runs, JPTEC, and JATEC prefecture-only venues.
