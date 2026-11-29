# Courses wave 13 (29 Nov 2026): course sessions

Branch `data-courses-13`, from `data-combined` at 448f06e. Scope: `data/courses` only (plus the new build script and one test fix, below). No conference or shard rows were touched.

## How pages were read

Pages were read through `tools/courses/http.js`, via `tools/courses/x10/cache-fetch.js`. That client checks robots.txt (on redirect targets too), keeps requests to one host at least 3 s apart, sends a generic User-Agent and uses https only. Bot walls, 401/403 and robots refusals were recorded and skipped, never bypassed. Node's fetch needs `NODE_USE_ENV_PROXY=1` in this container.

Every new date comes from the provider's own course page or listing: never a site root, never an aggregator. Search results and third-party listings (ACECC, DAS, emedevents, PHN calendars) were used as leads only. Each quote is checked by script against the cached page text, and a row whose quote is missing is dropped. Fees are taken only where the page prints them. CPD is "check provider" throughout. The following were left out:

- online-only events
- exam preparation
- ceremonies
- trainer and educator courses
- events for a hospital's own staff only (e.g. "CUH FY1 bookings only")
- self-directed practice slots with no faculty

## Numbers

"Upcoming" means a session that ends on or after 29 Nov 2026 (`node -e "...filter(x=>(x.end||x.start)>=t)..."`).

| | before | after |
|---|---|---|
| Upcoming course sessions | 3504 | 3722 |
| Sessions in the file | 3601 | 3722 |
| Course types | 244 | 292 |
| New sessions (not in the file before, matched on id and on course/variant/start/city/provider) | – | 277 |

The 277 new sessions break down as follows:
- **Weekly refresh:** intl 169, womens-gp 9, core 3 (ARC, APLS, ACRRM, NZDA).
- **New `courses13` source:** 96.

Finished and delisted sessions dropped out over the same run, so the net gain is +218.

By country: GB 174, NZ 14, BE 14, DE 13, AU 10, EG 8, PL 7, IN 7, ES 5, FR 4, others 1–3 each.

All gates were run before each commit, each with 0 errors:
- `merge-courses`
- `check-courses` (25 warnings, as before)
- `validate-data`
- `check-experiences`
- `npm test`: 124 tests, 122 pass, **0 fail**, 2 skipped

## 1. Refresh of the existing providers

`node tools/refresh-courses.js --x10-weekly` re-read these sources:
- **Core:** APLS Australia (Arlo), the ARC course-dates page, ACRRM ×5, NZDA.
- **x10 runners:** resus, womens-gp and intl (RCUK, ERC CoSy, RCS England, RCSEd).

The report is in `docs/research/course-refresh-2026-11-29.md`. Results:
- **Core:** +3 sessions (ACRRM ALS2 Brisbane 9 Jan 2027; two NZRC CORE Advanced). 104 rows were updated, for seats, prices and links.
- **intl:** read again after 11 days, and 169 sessions are new. Most are UK RCUK courses (Blackpool, Academy of Life Support, NES and others), RCS England, and ERC courses in Europe, Asia and Africa.
- **intl, refused:** 19 RCS England rows were refused because their course ids are not in the catalogue:
  - 15 "Learner led laparoscopic practice sessions". These are self-directed bench time with no faculty, so they were deliberately left out.
  - 4 "Practice MRCS OSCE" rows, which are exam preparation.
- **womens-gp:** +9 (FSEP and Rural Health West).

## 2. New source `courses13` (`data/courses/sources/courses13.*`)

The source is built by `tools/courses/x10/courses13-build.js` from `tools/courses/x10/courses13-groups.js`. To rebuild it, run `node tools/courses/x10/cache-fetch.js --cache DIR <urls>`, then `node tools/courses/x10/courses13-build.js --cache DIR`. The groups file drops a session in two cases:
- the merged file already holds it from another source (same course, start and city);
- its course id is owned by another source (see "Left out" below).

| Provider | Sessions | Read from |
|---|---|---|
| University Hospitals Birmingham | 13 | Course pages in the UHB Charity shop (hospitalcharity.org/products/…): Core Surgical Skills Section 3 ×7, Constructive Neck ×2, LeNSS ophthalmology, RCOG BPS (Heartlands), QE echo/POCUS (FUSIC), Neuro-ophthalmology |
| RCPSG, Glasgow | 13 | rcpsg.ac.uk/education listing (9 pages): basic laparoscopic ×2, head and neck dissection, casting, ortho procedural skills, GI and vascular anastomosis, BaSICS, ASiCS, IMPACT ×2, procedural skills for medical trainees, ear dissection |
| Cambridge PGMC (Addenbrooke's) | 13 | cam-pgmc.ac.uk/courses (6 pages): emergency urology, SAVE, ALERT ×2, COMETS ×3, neonatal MAGIC ×2, paediatric MAGIC ×3, anastomosis masterclass |
| University of Auckland (SCPS / ACSC) | 12 | shortcourses.auckland.ac.nz course pages (found from the site's sitemap): EMAC ×5 (Mar, Jun, Oct, Nov, Dec 2027), wound-repair suturing ×3, perineal repair ×3, OASIS workshop |
| Maidstone and Tunbridge Wells | 9 | me.mtw.nhs.uk simulation course list: HEAT ×4, trauma day, transfer day ×2, neonatal simulation ×2. Lines marked "(TBC)" are left out. |
| RCOG | 9 | One EventsAir page per course: BPS in London ×2 (27 or 28 Jan), Nottingham and Pune; ROBuST in Abu Dhabi, Pune ×2, Sheffield and Bishop Auckland |
| UHCW Coventry | 9 | uhmeded.uhcw.nhs.uk anaesthetics and simulation listings: airway, adult transfer ×2, bronchoscopy, Neurosim, peri-op/ICU ultrasound, human factors airway, PEA ×2 |
| RCGP | 6 | rcgp.org.uk minor-surgery listing: Entry Level (with DOPS) only |
| GOSH Clinical Simulation Centre | 5 | GOSH courses and events list: MEPA, neonatal airway, emergencies in general paediatrics, CAST, PICU airway |
| RCOphth | 4 | Courses and events calendar: MIGS, cataract complication simulation, glaucoma simulated surgery, MSICS (all in London) |
| RUH Bath | 2 | The RUH course table: APLS on 13–14 May and 14–15 Oct 2027 |
| Thames Valley Air Ambulance | 1 | The charity's Tickettailor event list: Trauma Team Leader, 20–21 Jan 2027 |

Notes:
- **RCGP Entry Level.** The listing gives only a start date, so the end is start + 1 (`endInferred`), taken from the listing's own "This two day beginners course". The joint-injection and refresher days are left out because no length is stated, and the engage.rcgp.org.uk detail pages are rendered by script.
- **Single-date listings** (RCPSG, RCOphth, UHCW, MTW, RCOG ROBuST) are recorded as one day on that date. For RCOG BPS, the page also says "This one-day course".
- **EMAC December 2027.** The page header reads "1 Dec 2027 - 3 Dec 2027", but the text says "9-11 December". The row uses the header and its quote.
- **Venues.** Where a page gives only a city, the row says so in `venueNote`.

### Left out: sessions on a course id that another source owns (22 rows)

`tools/merge-courses.js` refuses a source's sessions when another source owns the course id, unless `--allow-shared` is passed (the refresh does not pass it). The build therefore drops these rows:
- RUH Bath: e-ALS ×8, NLS ×4 and ATLS ×3 (ids owned by `intl`)
- RCPSG and Cambridge: BSS ×3, ALS ×1 (owned by `intl`)
- BASIC: Hong Kong 15–16 Dec 2026, Changi Singapore 18–19 Feb 2027 and Calvary Mater Newcastle 14–15 Oct 2027 (`basic-icu`, owned by `aunz-wave4`)

**Lead:** add these to the owning source, or give the refresh an `--allow-shared` list for named sources.

## Other changes

`tests/courses.test.js`: the "inferred end dates are labelled honestly" test took the first row with `endInferred`. After the refresh, that row is an AIU session with `durationOptions`, which is correctly labelled "3–5 days (choose a length)". The test now skips rows with `durationOptions`. No app code was changed.

## Re-checked AU/NZ providers with no new sessions

- **Covered already:** CTEC (38 listed 2027 workshops, all held apart from nurse workshops and one GI endoscopy day), EMUGS (Wellington and Auckland 2027, held), ACRRM POCUS-RG, BASIC runners in AU, Cardiac Skills Australia.
- **No 2027 dates yet:** Health Workforce Queensland ("The 2027 Calendar will be released soon"), RWAV, NZSA Gastricus (2026 only), Auckland ACME (2026), ASA events (webinars), Alfred Health events (no doctor courses in 2027), UCRH Lismore, SVHS Sydney, Rural Health West events (2027 conference only), RCPCH and RCPE (in-person rows are exam preparation or conferences), BMUS (2026), ICS (webinars; SOA27 is a congress).
- **Script-rendered (no dates in the HTML):** the SCGH sim course list, the RCSI CPD course finder, the RCGP engage event pages, the Auckland SCPS Arlo page (it redirects to the Canvas catalogue), the BASIC "Dates & Venues" country pages (and robots.txt disallows them with a query string).
- **Metro North Health events:** 2027 spirometry workshops, all virtual.
- **ACECC:** reachable again this run (wave 5 noted it failing), but it is a listing of other organisers' events, so it was used for leads only.

## Blocked or failing hosts (skipped, not bypassed)

- **robots.txt refuses:** www.waikato.ac.nz (POCUS fundamentals workshop page); aic.cuhk.edu.hk/basic/country.php?… (query URLs); www.alsg.org (ClaudeBot disallowed, as in x10-intl); www.healthnz.govt.nz (all agents, as in wave 5, not attempted).
- **Bot challenge (403):** courses.gosh.org.
- **Connection failure:** dihs.dundee.ac.uk (surgical skills course calendar), www.rcplondon.ac.uk.
- **Gone (404):** www.airwaycam.com/courses/, www.acsep.org.au/page/education/msk-ultrasound, www.rcsi.com/dublin/professional-cpd/courses, www.rcr.ac.uk/events-and-courses/, www.rcem.ac.uk/learning-and-development/, hospitalcharity.org/collections/medical-courses/products.json, www.svhs.org.au/research-education/courses-workshops-conferences.
- **Still blocked from earlier waves (not retried):** www.surgeons.org (RACS EMST/CCrISP), medicine.unimelb.edu.au, www.otago.ac.nz, www.goodfellowunit.org, csds.qld.edu.au, etmcourse.com, www.rcoa.ac.uk.

## Leads

1. **Shared-course rows (22).** These are listed above and need an owning-source decision.
2. **Dundee DIHS cadaveric course calendar.** The host refused the connection this run; retry.
3. **Thames Valley Air Ambulance.** The "Multiple dates" Trauma Team Leader event (Tickettailor detail page) may hold more 2027 dates. Its RCUK e-ALS and OH-ALS dates are RCUK course ids owned by intl.
4. **RCPSG.** Course pages carry `?selected_date=` options. The listing already shows each date, but check them for 2027 H2 dates once they are published (the listing currently ends in June 2027).
5. **RCOG.** The upcoming-events list shows only courses booked through EventsAir. RCOG BPS at other NHS centres (Bradford and others) appears as 2026 only.
6. **RCGP joint injection and refresher days.** These are dated in the listing (London, Birmingham, Manchester, Norwich, Newcastle), but no length is stated. Add them if a readable detail page appears.
7. **Imperial London core surgery skills programme.** It has 2027 session dates, but is restricted to CT1 trainees, so it was not added.
8. **AU/NZ, when 2027 calendars open:** Health Workforce Queensland, the FPNSW IUD/implant training ("check again in March 2027"), the UQ skin cancer diagnostics short course, Adelaide Health Simulation, the SCGH sim centre.
