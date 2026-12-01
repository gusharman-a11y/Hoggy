# Data global-18 (1 Dec 2026)

Branch `data-global-18` (from `data-combined`, with `origin/data-combined` merged in on 1 Dec after round 17 (AU/NZ) landed). Meetings and courses outside AU/NZ, and evidence for existing estimates. Files changed:

- `data/shards/global-18.json`: 305 new rows, all with evidence.
- `data/shards/fix-global-18-listing.json`: `set: { listing: "course" }` for the 244 new rows that are one dated run of a course (same rule as global-16, see "Course listing").
- `data/shards/provenance-global-18.json` and `data/shards/fix-global-18.json`: 3 estimates confirmed and corrected from the organiser's page, with new names and blurbs.
- The rebuilt `data/conferences.js` and this file.

Not touched: AU/NZ rows (the gate script compares all 286 AU/NZ rows with `data-combined` after every merge: 0 differences), `data/courses`, `tools/merge-shards.js`, `server.js`, `app.js`, `lib/`.

## Numbers

Upcoming rows (ending on or after 1 Dec 2026), counted with the brief's `node -e` command:

| | upcoming | with evidence |
|---|---|---|
| `data-combined` after the round-17 merge (start) | 5191 | 4022 |
| `data-global-18` (end) | **5496** | **4330** |

- **+305 new rows**, all with evidence and all merged (`dupName` back at the baseline 28; the gate checks that every shard id is in `conferences.js`). 191 in person, 114 hybrid. By start year: 34 in Dec 2026, 270 in 2027, 1 in 2028. 244 carry `listing: "course"`, 61 are meetings.
- **By country:** DE 177, FR 49, CH 33, AT 13, US 12, NL 9, GB 8, CA 2, IT 1, SG 1.
- **By specialty (top):** General Practice 56, Psychiatry 27, Emergency Medicine 25, Internal Medicine 19, Palliative Care 18, Oncology 16, Radiology 14, O&G 14, Infectious Disease 12, Haematology 8, Dermatology 8, Sleep Medicine 8, Cardiology 7, Respiratory 7, Addiction Medicine 6, Neurology 6; thin specialties got Forensic Medicine 4, Pain Medicine 4, Sexual Health 1, Geriatrics 1, Plastic Surgery 1.
- **3 estimates confirmed** (`provenance-global-18.json`): `spa-annual-meeting-2027` (SPA-AAP Pediatric Anesthesiology 2027, 5–7 Mar 2027, Nassau; was 18 Mar, Nashville), `cfas-annual-meeting-2027` (CFAS 73rd Annual Meeting, 23–25 Sep 2027, Metro Toronto Convention Centre; was 13 Oct, Vancouver), `congresso-brasileiro-de-dor-2027` (18º CBDor, 26–29 May 2027, Centro de Convenções Frei Caneca, São Paulo; was 20 Oct).

Checks before each commit (`g18tools/gate.sh` in the session scratchpad, stops on any failure): `merge-shards.js --fail-on-course-dupes` (0 invalid, 0 downgraded, no course-session match), `validate-data.js` (0 errors, "rows matching a course session: 0"), `check-courses.js` 0 errors, `check-experiences.js` 0 errors, AU/NZ byte-identical, `NO_PROXY=localhost,127.0.0.1 npm test` "# fail 0" (164 tests, 162 pass, 2 skipped). The admin-endpoint test failed once with `fetch failed` and passed on the rerun.

## New rows by source

| Source (organiser's own pages) | Rows |
|---|---|
| Bezirksärztekammer academies in Baden-Württemberg (`aerztekammer-bw.de`: Nordbaden/Karlsruhe, Südbaden/Freiburg and Villingen-Schwenningen, Südwürttemberg/Reutlingen and Tübingen; Nordwürttemberg's 61. Ärztekongress) | 42 |
| Ärztekammer Schleswig-Holstein Akademie (`aeksh.de/akademie/veranstaltungskalender/detail/…`), doctors' in-person courses in Bad Segeberg, Kiel and Lübeck | 38 |
| med update GmbH update seminars 2027 (`med-update.com`, DGIM partnership): cardio-, onko-, gastro-, neuro-, praxis-, internisten- … update in Berlin, Mainz, Wiesbaden, Cologne and Munich (hybrid) | 36 |
| FOMF refresher courses (`fomf.de`, `fomf.at`, `fomf.ch` content pages from their sitemaps) and the SGMO curriculum days in Bern | 73 |
| MG Form GP training sessions in France (`mgform.org`, session pages) | 30 |
| fmc-ActioN GP training days in France (`fmcaction.org`) | 17 |
| LÄK Brandenburg academy (Potsdam, Cottbus) | 13 |
| Ärztekammer Bremen academy (Bremen, Bremerhaven) | 12 |
| Cloud-CME tenant sweep (UAMS, UW, Utah, Johns Hopkins All Children's, Albany Med, MCG rural trauma simulation course) | 9 |
| Wadden Workshop Oncologie (West-Terschelling), Red Whale GP Update face-to-face (London, Manchester) | 8, 7 |
| Smaller: Symposia Medicus (Lahaina) 3, ÄK Kärnten pain courses 3, DGAV Dec 2026 2, UofT CPD 2, MAÄF 2, Österreichische Akademie der Ärzte (Impftag, Ärztetage Grado) 2, IRCAD, RCOphth MIGS, NOV DKS evening symposium, Val d'Isère imaging congress, ASVA 2027, CIRSE ICCIR 2027 | 1–3 each |

The shard's `organiser` field is the exact record.

## How pages were read

- Same client as global-13 to global-16 (`g18tools/web.js`, a copy of `g16tools/web.js` pointed at `g18cache`): robots.txt first (`*` plus any ClaudeBot/Anthropic group; `tools/courses/http.js` rules), Crawl-delay obeyed, at least 3.3 s between requests to one host, https only (redirects too), `NODE_USE_ENV_PROXY=1`. Challenges, 401/403, robots refusals and dropped connections were logged and the host skipped.
- `g18tools/build.js` refetched every cited page the same UTC day, checked that each `datesQuote` is a substring of the page's whitespace-collapsed visible text, ran `tools/evidence.js`, refused AU/NZ rows, rows outside the window and duplicates. `citycheck.js` then confirmed that each row's city is named on its cited page (aliases only for spellings on the page: Köln, München, Wien, Zürich, Genève, Luzern, ST ETIENNE, SETE, CHAMBERY, MONTELIMAR, ST GATIEN, Poertschach). All rows carry `verifiedOn: 2026-12-01`.
- Duplicates: `near.js` (same country, city and start ±2 days) and `near2.js` (name-token overlap, start ±3 days) were run against the pre-round data after each batch. They caught 4 rows that repeated existing rows under other URLs (Pri-Med West 2027 via UCLA's Cloud-CME, the AE Greifswald master course, DGAV Bonn and Erfurt Dec 2026); those were taken out before merging.
- **Two pitfalls found this round:**
  1. `merge-shards.js` treats two rows on the same host, URL path and start date as one listing, and ignores the query string except on a few known platforms. Same-day MG Form and fmc-ActioN sessions (`…/session/dates?sessionId=…`, `formation.php?idf=…`) were silently dropped (dupName rose from 28 to 38). `g18tools/fixurls.js` now gives the second and third same-day rows a different organiser URL (`/formations/par-dates`, `/formations/presentielles`, `cycle_echographie.php`, each of which lists the session) while `datesSourceUrl` stays the session page. Two fmc-ActioN rows with no second organiser page were left out.
  2. The Baden-Württemberg academy listings print all-day events at 22:00 or 23:00 of the day before (a time-zone shift): "14. Januar 2027 - 15. Januar 2027 23:00 - 23:00" is really 15–16 January. Dates were therefore taken from the detail pages' own text ("Termine 15./16. Januar 2027 …"), or from widget lines with daytime hours only.
- `validate-data.js` reports two rows of one series on the same start as an error. The SGMO curriculum half-days that run on the same day (Thoracic Malignancies III and IV, Hemato-Oncology V and VI) are one row each.
- Left out: online sessions and webinars, multi-month blended courses (Psychosomatische Grundversorgung 80 h, Balint groups), MFA-only and practice-management courses (QM, BuS, Abrechnung, Fachwirt, GOÄ), exams, events whose page gives no city (LÄKB Palliativ Basiskurs, NOV Sporthopedie/Traumadagen/CCOC 2027–28 "volgt", Utah Cloud-CME events with ", UT", DRCG symposium), island or province names without a city (Symposia Medicus Kauai, St. Thomas, Guanacaste, Paradise Island; Keck Perinatal Maui), events whose page contradicts itself (BW Wiedereinstieg Block 2: "Montag, 14. Oktober" 2027), Guadeloupe sessions (country code), cruises.
- **Map pins** for new cities from Wikidata P625 via the city's en.wikipedia.org article: Bad Segeberg Q496050, Bremerhaven Q2706, Hinesville Q1994691, Rome (GA) Q6580, Avignon Q6397, Grado Q53130, Albi Q132801, Champniers Q537122, Saint-Gatien-des-Bois Q651841, Clisson Q383472, Chambéry Q165090, Laval (Mayenne) Q184154, Valence (Drôme) Q8848, Montélimar Q234270, Villefontaine Q1017253, Angers Q38380, Perpignan Q6730, Saint-Étienne Q42716, Sète Q191141, West-Terschelling Q2785515, Reutlingen Q3085, Villingen-Schwenningen Q3865, Potsdam Q1711, Cottbus Q3214, Pörtschach am Wörthersee Q875805, Bad Kleinkirchheim Q649069. Not added to `tools/city-coords.json`. The two MCG RITS sessions in Madison, Georgia were left out because "Madison|US" pins to Wisconsin.

## Course listing

As in global-16 (`docs/research/dedupe-2026-12.md`): rows whose name names a course (Kurs, course, seminar, module, workshop, refresher, kompakt, face to face …) and no meeting word, and every row from the chamber academies, FOMF, MG Form and fmc-ActioN, get `listing: "course"` in `fix-global-18-listing.json`. Congresses, symposia, update seminars, the Ärztetage and the Ärztekongress stay conference rows. No new row matched a course session (`--fail-on-course-dupes` passed; RCOphth's other 2027 courses and BDI's Berlin sonography course were already course sessions and were not added).

## The brief's leads

| Lead | Result |
|---|---|
| ÄK Bremen | 12 rows (detail pages, `Wann … Wo …`) |
| ÄK Schleswig-Holstein Akademie | 38 rows; the calendar pages without `cHash` are allowed by robots.txt (with `cHash` they are disallowed) |
| LÄK Rheinland-Pfalz | not usable: the calendar (`veranstaltungen.arztlogin-rlp.de`) is a session-id POST portal with unstable detail URLs; `akademie-aerzte.de` and `aerztekammer-rlp.de` fail at the proxy |
| SLÄK (Sachsen) | the six static course pages only list 2026 dates; the booking portal `veranstaltungen.slaek.de` fails at the proxy |
| DGAV 2028 | not in the sitemap yet (only 2026 and 2027 course pages); 2 Dec 2026 courses added |
| AE master courses | all in-person 2027 courses were already in the data (the one new candidate, Greifswald, repeated an existing row) |
| SGAIM 2028/2029 | already in the data (all six congresses 2027–2029) |
| NOV kalender | Sporthopedie 2027, Traumadagen 2027 and the CCOC 2027–28 days say "volgt" for the venue; 1 row added (DKS evening symposium, Utrecht) |
| Other chamber/association catalogues | BW Bezirksärztekammern (42), LÄK Brandenburg (13), ÄK Kärnten (3), Österreichische Akademie der Ärzte (2), MAÄF (2) |
| 2027–2028 estimates | homepage probe of the 2027 non-AU/NZ estimates (948 of 957 upcoming estimates have a site-root URL): 3 confirmed from event pages |

## Blocked hosts (skipped, not bypassed)

- **robots.txt:** aerztekammer-hamburg.org (`/fortbildungsakademie.html`), service.aek-mv.de (`/fortbildung`), lakartidningen.se, sfmu.org (`/fr/formation/`), sfrnet.org (`/formation`), awmf.org, bssh.ac.uk (`/events`), rcoa.ac.uk (`/events`), bts.org.uk, ersnet.org (`/events/`), eacts.org (`/educational-events/`), easd.org (`/education/`), bsirmeeting.org, plus robots refusals logged by earlier rounds (acrm.org, amcg.org.mx, asbai.org.br, clasa-anestesia.org, fidssa.co.za, kbb-bbc.org.tr).
- **Bot challenge or 401/403:** fmh.ch, cmecatalog.hms.harvard.edu, aga-online.ch, efort.org (403), esgar.org, mgform.org's robots.txt answers 403 (pages themselves served normally; read at the 3.3 s pace), adaa.org, amia.org, medicos.cr.
- **Crawl-delay over 60 s:** aamr.org.ar, asaio.org (3600 s).
- **Redirect off https:** akademie-nordrhein.info (→ http://akademie-nordrhein.de), cmehawaii.org (→ http), imendoforum.com (http only).
- **Fetch failed at the session proxy:** veranstaltungen.slaek.de, sk-kurser.se, sgum.ch, kollegium.ch, mfe.ch, formunof.org, akademie-aerzte.de, aerztekammer-rlp.de, ebcog.org, sftg.net, afml.fr, fmc-reseau.org, jpmg.fr, evolutis-dpc.fr, medecin-formation.fr, mcformation.fr, dgfmkg.de, dgss.org, oegch.at, dgp-berlin.de, ahsnet.org, med-update.de (med-update.com works), acmi.org.co, ahpba.org, csmls.org, fecolsog.org, jssr.jp.
- **Rendered by script, no dates in the HTML:** clevelandclinicmeded.com (live events), FOMF product pages (sessions only in JSON; the `/content/` pages are static and were used), dgn.org, esnr.org, nbmedical.com (face-to-face pages list live webinars only), Boerhaave Nascholing course pages (redirect to universiteitleiden.nl, no venue), imri2028.org (dates only on the root).

## Leads for the next pass

1. **Commercial CME series with static per-session pages** were the best new source this round (med update, FOMF, Red Whale). Others to try: KelCon update seminars, Hausärzteverband "practica"-type weeks, Thieme/Springer refresher days, Swiss "mfe"/"Kollegium Hausarztmedizin" (both failed at the proxy today), NB Medical if face-to-face dates return.
2. **French GP training providers** under FAF-PM/ANDPC: MG Form and fmc-ActioN worked; SFTG, FormUnof, AFML, JPMG failed at the proxy. fmc-ActioN's 2027 "Journées multi-thématiques" (Montpellier, La Ciotat, Lyon, Nantes, Strasbourg, Ajaccio, Paris) are only on its homepage so far.
3. **BW academies**: Nordwürttemberg lists few in-person events; the "Baustein Psychotherapie" weeks (Hornberg, Reichenau) show only the shifted widget dates, re-check once their pages give dates in the text. ÄK Kärnten lists Echokurs Teil 1/2 and Totenbeschau 2027 with details only in PDFs.
4. **Other Ärztekammern**: Westfalen-Lippe, Bayern and Thüringen remain script-rendered; Nordrhein's academy redirects to http; Hamburg is disallowed. Austrian chambers (Tirol, Steiermark, Wien, NÖ) list few dated in-person events of their own.
5. **Estimates**: the homepage probe also showed dates for CCSSA Congress 2027 (19–22 Aug 2027, no city or event page yet), Gulf Aorta Summit 2027 and PAIRS 2027 in Dubai (dates only on the CIRSE calendar and their homepages), and the 16th Interventional MRI Symposium (Leipzig, 26–27 Oct 2028, root page only).
6. **Cloud-CME**: the 56 tenants already in the data were swept (listing `course/listing?p=1000`); most live entries are grand rounds, nursing or wellness sessions. Tenants that do not exist (guessed names) fail DNS and are not blocks.
