# Data global-16 (30 Nov – 1 Dec 2026)

Branch `data-global-16` (from `data-combined`, with `origin/data-combined` merged in on 1 Dec for the course dedupe). Meetings and courses outside AU/NZ, and evidence for existing estimates. Files changed:

- `data/shards/global-16.json`: 279 new rows, all with evidence.
- `data/shards/fix-global-16-listing.json`: `set: { listing: "course" }` for the new rows that are one dated run of a course (see "Course listing" below).
- `data/shards/provenance-global-16.json` and `data/shards/fix-global-16.json`: 2 estimates corrected from the organiser's page (SBOC 2027, SMFM 2028) and the SBOC row's name and blurb.
- The rebuilt `data/conferences.js` and this file.

Not touched: AU/NZ rows (checked by script after every merge: all 275 are byte-identical to `data-combined`), `data/courses`, `tools/merge-shards.js`, `server.js`, `app.js`, `lib/`.

The target was 250 new rows plus confirmations of the remaining 2027 estimates. The pass reached 279 rows and 2 corrections. Most society congresses and courses that have static pages are already in the data (checks below found 30–40 candidate events that were exact duplicates), so the new rows came from course calendars.

## How pages were read

- Same client as global-13 to global-15 (`g16tools/web.js` in the session scratchpad): robots.txt first (`*` plus any ClaudeBot/Anthropic group, whose Disallow rules are never overridden), Crawl-delay obeyed, at least 3.3 s between requests to one host, one request at a time per host, a generic User-Agent, https only (redirects too), `NODE_USE_ENV_PROXY=1`. Hosts asking for more than 60 s were not read. Challenges, 401/403, robots refusals and dropped connections were logged and the host skipped.
- Every `datesQuote` was cut from the whitespace-collapsed visible text of the cited page and re-checked by the build script against a fresh read of that page (HTTP 200, fetched the same UTC day), then passed through `tools/evidence.js`. `verifiedOn` is the UTC date of that read (the last full rebuild re-read every cited page on 2026-12-01, so all rows carry 2026-12-01).
- A second check (`citycheck.js`) confirmed that the city of every row is named on its cited page (Newcastle upon Tyne appears as "Newcastle", Garmisch-Partenkirchen as "Garmisch-Patenkirchen", Lostau as "Möser-Lostau").
- The build refused a row that already existed (same id, same merge name key and year, same url and start day), rows outside the window and AU/NZ rows, and printed every new row on the same day and city as an existing row; each of those was checked by hand. About 40 candidates were dropped as duplicates this way (ASCCP winter colposcopy courses, SAR 2027, APPD 2027, EPITA, HESPERIS and the machine perfusion masterclass, BSGE/Arthrex academy, BSPGHAN, BSMO, JACEN, SICO midterm, ASE SOTA, EULAR sonography courses, BDC MIC 1 and Facharztseminar Gefäßchirurgie, UKKA courses, all EBMT/ESSO/ESICM/EAACI 2027 events, DGIIN ICU Beginner courses, SER Lo Mejor de AR, Forum SFNDT, the 23rd Langeoog KJP week whose page and start equal the psychotherapy week).
- After the merge with data-combined, the new course guard in `tools/merge-shards.js` reported no new row matching a course session (`rows matching a course session: 0`).
- Only events run by the organiser whose page was read were added. BDC|Akademie lists many courses run by others (Laserakademie Bielefeld, Frielingsdorf, durchblicken.org, university clinics); only BDC|Akademie's own were considered. SAM's FAMUS listings are run by local hospitals or companies and were left out. BVDD, DDG and SNFGE calendars list other organisers' congresses and were left out.
- Left out: online sessions and webinars, multi-week online courses (MGH CME), patient classes (Baylor Scott & White childbirth classes), exams, board and committee meetings, management and practice-business courses (QM, MVZ, Begutachtung, Führung), courses whose page gives no city (RCP "Update in medicine" pages show no date in the HTML; ESO Neurological Emergencies and Lisbon Stroke Summit name no venue), and pages whose date contradicts itself (FORE Southernmost Spine Symposium: title May, text April).
- **Map pins.** New cities were pinned from Wikidata P625 via the city's en.wikipedia.org article: Lake Jackson Q970581, Mobile Q79875, Akron Q163132, Eureka Springs Q79824, Augusta (GA) Q181962, Santa Clara Q159260, Biloxi Q490720, Dayton Q34739, Derby Q43475, South Burlington Q26065, Darlington Q213181, Catania Q1903, Davos Q68097, Möser Q565929, Schönebeck Q16020, Stendal Q7082, Halle Q2814, Magdeburg Q1733 (and the DGAV towns listed in the build log). They were not added to `tools/city-coords.json`.

## Numbers

Upcoming rows (ending on or after the day of counting), with the brief's `node -e` command:

| | before | after |
|---|---|---|
| On `data-combined` at the start (30 Nov, before the dedupe) | 5215 (4039 with evidence) | |
| On `data-combined` after the dedupe merge (1 Dec) | 4938 (3762 with evidence) | **5217 (4043 with evidence)** |

- **+279 new rows**, all with evidence: 277 in person, 2 hybrid (LÄKH Repetitorium Allgemeinmedizin 2027, EPNS Congress 2029). By start year: 268 in 2027, 5 in 2028, 6 in 2029. 245 carry `listing: "course"`; 34 are meetings.
- **By country:** DE 158, US 78, GB 10, AT 8, NL 5, SE 4, IT 2, CH 2, and one each in CZ, DK, ES, FR, GR, UZ, IE, CA, MY, BE, HR, SI.
- **By specialty:** Surgery 70, Emergency Medicine 62, Neurology 16, Obesity Medicine 15, O&G 12, Infectious Disease 9, Palliative Care 9, Vascular Medicine 7, and in the thin specialties Forensic Medicine 4, Addiction Medicine 3, Transplantation 3, Nutrition 3, Occupational Medicine 2, Rehabilitation 2, Hand Surgery 2, Geriatrics 1.
- **2 corrected estimates** (`provenance-global-16.json`): `sboc-congresso-2027` (XXVIII Congresso Brasileiro de Oncologia Clínica, 11–13 Nov 2027, Rio de Janeiro; was 4 Nov, São Paulo) and `smfm-pregnancy-meeting-2028` (23–28 Apr 2028, Caesars Forum Las Vegas; was 31 Jan). The sitemap probe of all 416 non-AU/NZ 2027 estimates found no other organiser page with dates and city.
- Thin specialties (upcoming rows before this pass): Indigenous Health 4, Medical Ethics 5, Wound Care 6, Optometry 6, Nuclear Medicine 6, Medical Physics 9, Vascular Medicine 9, Forensic 9, Sleep 10, OMFS 10, Sexual Health 10. The new rows add Forensic Medicine (ÄKSA Leichenschau seminars), Vascular Medicine (GCUS vascular courses), Occupational Medicine, Addiction Medicine and Transplantation; Indigenous Health, Medical Ethics, Wound Care, Nuclear Medicine and Sleep society pages gave nothing new that was not already in the data.

Checks before each commit: merge-shards 0 invalid, 0 evidence downgrades, no course-session matches; validate-data 0 errors; check-courses 0 errors; check-experiences 0 errors; `NO_PROXY=localhost,127.0.0.1 npm test` 157 tests, 155 pass, 2 skipped, 0 fail (before the data-combined merge: 155 tests, 153 pass).

## New rows by source

| Source (organiser's own pages) | Rows |
|---|---|
| DGAV WEIFOQ course pages (`dgav.de/course/…`, from the sitemap): hands-on general, visceral, bariatric, hernia, endocrine and robotic surgery courses at German hospitals, 2027 | 84 |
| American Burn Association, ABLS Live course pages (US cities and Calgary), 2027 | 39 |
| Gulfcoast Ultrasound Institute blended courses (online lectures, then a hands-on workshop in St. Petersburg FL) | 26 |
| Ärztekammer Sachsen-Anhalt course pages (emergency medicine, NaSim, LNA/ÄLRD, palliative, psychosomatic, Leichenschau, ABS, hygiene, transfusion, long-term ECG) | 25 |
| LÄKH Akademie (Bad Nauheim / Frankfurt) course pages, from round 15, re-read | 23 |
| ÄKN (Hannover) course pages and Langeoog weeks, re-read | 11 |
| DGGG event pages, from round 15, re-read | 8 |
| ÖGN (EEG courses, Aus- und Weiterbildungsseminar modules) | 7 |
| ESPGHAN courses, ESCMID courses, SBNS calendar (Queen Square, skull base, neurovascular), SRS (IMAST 2029, Spine Next 2027–2029) | 4–5 each |
| EPNS, NVN, NOG, AHS, DGIIN, BSSH, ACP, Ärztekammer Berlin, and single rows from ABS, ASCCP, SMFM, SLS, SVS/VESS, BBA, UAFP, WABIP, Barnläkarföreningen, UVM, DPS, DGVS, ESSR/ESNR, BHS, GTH, ASE, EULAR, SIC, AO Foundation | 1–3 each |

The shard's `organiser` field is the exact record. Round 15's half-finished file (67 rows) was rebuilt from its specs against fresh reads: 58 rows were kept; 9 were dropped as duplicates of rows that already existed (ASCCP colposcopy ×5, DGIIN ICU Beginner ×2, SER, SFNDT) and one because merge-shards treats it as the same listing as another Langeoog week.

## How sources were found

- **Round-15 sitemap leads** (`g15cache/smc1.jsonl`, 1032 URLs from the sitemaps of hosts in the data whose paths name 2027–2029): about 130 pages were re-read; this gave the GCUS, ABLS, BDC, SBNS, ESOT, ESSR, EULAR, ÖGN, ACP and other rows, and showed that most remaining society congresses are already in the data.
- **Listing gap scan** (pages cited by four or more upcoming rows, dates on them that no row uses): led to DGAV WEIFOQ (via its sitemap), ESCMID courses, AE, Symposia Medicus, SGAIM and NOV (see leads).
- **German medical chambers:** robots and calendars of all 17 Landesärztekammern were checked; ÄKSA, ÄKN and ÄK Berlin have static pages with date and venue.
- **Estimate probe:** the sitemap of every non-AU/NZ 2027 estimate's host was searched for a 2027 page (411 hosts).

## Course listing

Following `docs/research/dedupe-2026-12.md`, new rows that are a single dated run of a course carry `listing: "course"` through `data/shards/fix-global-16-listing.json` (merge-shards copies `listing` only from fix entries). The rule used: the name names a course (Kurs, course, seminar, module, workshop, ABLS, blended course, refresher, Leichenschau, Notarzt …) and no meeting word (congress, meeting, Tagung, symposium, conference, Fortbildungswoche, forum, summit). Congresses, symposia, the Langeoog weeks, SRS Spine Next and meetings stay conference rows.

## Blocked hosts (skipped, not bypassed)

- **robots.txt:** easl.eu `/event/…` (EASL Congress 2027–2029, Liver Cancer Summit, SLD Summit, EASL-AASLD masterclass), knmg.nl (whole site), j-circ.or.jp (whole site), epa.eu (whole site), eapm.eu.com (whole site), plus sitemap paths on acrm.org, amcg.org.mx, asbai.org.br, cipe.org.br, clasa-anestesia.org, fidssa.co.za, kbb-bbc.org.tr, oftalmologos.org.ar, ota.org, papdi.or.id, posna.org.
- **Bot challenge or 401/403:** siwf.ch, adaa.org, amia.org, medicos.cr, scct.org, scu.org.uy, socesp.org.br, accp.com, acsm.org, apacrs.org, arvo.org, ashp.org, astro.org, bgs.org.uk, cap-acp.org, east.org, esska.org, heart.org / professional.heart.org, philippinemedicalassociation.org, semfyc.es, siim.org, pedsendo.org.
- **Crawl-delay over 60 s:** aamr.org.ar (3600 s), asaio.org (3600 s), aanem.org (120 s).
- **Fetch failed at the session proxy (connection reset, timeout or TLS):** medicalskillslab.nl, aerztekammer-saar.de, efas.co, efim.org, acmi.org.co, ahpba.org, amg.org.mx, smu.org.mx, csmls.org, fecolsog.org, jssr.jp, new.neuro.or.kr, sbcp.com.br, sedar.es, seom.org (expired certificate), sehh.es, sochradi.cl, aoa.org, aonl.org, britishfertilitysociety.org.uk, caca.org.cn, cmda.net, cpa-apc.org, cpsp.edu.pk, csi.org.in, csnscn.ca, diabetes.or.kr, hematology.or.kr, hkoa.com, idai.or.id, jsts.gr.jp, kaim.or.kr, kca.or.kr, ksid.or.kr, ksog.org, ophthalmology.org, scc.org.co, sesc.org, sfdermato.org.
- **Rendered by script, no dates in the HTML:** rcp.ac.uk "Update in medicine" pages, events.service.laekth.de (Thüringen calendar), fortbildungsportal.app.blaek.de (Bavaria), aofoundation.org course finder (eduevents), mghcme.org course pages are online.

## Leads for the next pass

1. **Ärztekammer course catalogues with static detail pages** are the best remaining source: ÄKSA (done), ÄKN (clinical subset done), LÄKH (done in global-15), Ärztekammer Berlin (only two clinical modules). Still to read: ÄK Bremen (`aekhb.de/fortbildung/veranstaltungen/`, detail pages), ÄK Schleswig-Holstein Akademie (`aeksh.de/akademie/veranstaltungskalender/detail/…`, filterable by Präsenz), LÄK Rheinland-Pfalz, SLÄK (Sachsen), LÄK Brandenburg (portal).
2. **DGAV WEIFOQ course programme** (`dgav.de/course/…`, from `dgav.de/sitemap.xml`) lists about 90 hands-on surgery courses for 2027; 2028 courses will appear in the same sitemap.
3. **ESCMID postgraduate education courses** (`escmid.org/education/courses/`): Neuchâtel, Ljubljana, Münster, Orléans, Oxford and others in 2027, each with a course page; not yet read one by one.
4. **AE (Arbeitsgemeinschaft Endoprothetik)** `ae-gmbh.com/ae-veranstaltungen`: in-person Masterkurse (Bonn, Baden-Baden, Frankfurt) among many online ones.
5. **Symposia Medicus** (`symposiamedicus.org/Conferences`): 12 conference dates not in the data (Maui, Kauai, St. Thomas, Paradise Island, Grand Cayman, Guanacaste).
6. **SGAIM** (Swiss internal medicine) 2028/2029 congresses in Basel and Interlaken: listing gives venues, dates on detail pages.
7. **NOV kalender** (orthopeden.org): Sporthopedie 2027 (19 Jun), Traumadagen 2027 (4–5 Nov), CCOC 2027–2028 days.
8. **Estimates still open:** of 416 non-AU/NZ estimates starting in 2027, the sitemap probe found organiser pages for only SBOC 2027; BHRS Sessions 2027 (2–4 Mar 2027) has dates on bhrs.com but no city; DGGG Kongress 2027, ÖGHO 2027, CAHSPR 2027, AASLD 2027 and BAUS 2027 have no 2027 page with dates yet.
