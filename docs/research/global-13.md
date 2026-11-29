# Data global-13 (29 Nov 2026)

Branch `data-global-13` (from `data-combined`). Meetings and courses outside AU/NZ, and evidence for existing rows. Files changed:

- `data/shards/global-13.json`: 138 new rows, all with evidence.
- `data/shards/provenance-global-13.json`: 95 evidence entries for existing rows.
- `data/shards/fix-global-13.json`: 3 entries (one renamed row, one removed duplicate, one name/blurb after a date change).
- `tools/official-domains.json`: 1 entry at the end of `official` (jges.net `/event/`, for JDDW 2027).
- The rebuilt `data/conferences.js` and this file.

Not touched: AU/NZ rows (checked by script after every merge: all 275 are byte-identical to `data-combined`), `data/courses`, `tools/merge-shards.js`, `lib/`.

The target was 350 new rows. The pass reached 138. Most of the obvious calendars outside AU/NZ were already in the data (global-9 to global-12), and most society calendars that are left list other organisers' events, online sessions, or dates without a city, which the rules leave out (details below).

## How pages were read

- The same client as global-11/12 (robots rules of `tools/courses/http.js`, plus a Crawl-delay reader): robots.txt first (a ClaudeBot/Anthropic group or `*`), Crawl-delay obeyed, at least 3.3 s between requests to one host (shared between parallel scripts through a timestamp file), one request at a time per host, a generic User-Agent, https only (redirects too, and a redirect to another host had to be allowed by that host's robots.txt), `NODE_USE_ENV_PROXY=1`. Hosts asking for more than 60 s were not read. Challenges, 401/403, robots refusals and dropped connections were logged and skipped.
- Pages were decoded with the charset they declare (header or `<meta charset>`); named entities were decoded before quotes were cut.
- Every `datesQuote` was cut from the whitespace-collapsed visible text of the cited page and re-checked by the build script against a fresh read of that page (HTTP 200), then passed through `tools/evidence.js`. `verifiedOn` is the UTC date of the fetch: 2026-11-29 for every row and entry.
- `datesSourceUrl` is an event, course, listing or congress page, never a site root. Three Japanese confirmations were dropped because the only page with the dates was a site root (JSCTS 2027, JNSS 2027, JCC 2027).
- The build refused a row that the merge would drop or that already existed: same id, same name key (merge-shards' normalisation) and year, same url and start day, and rows outside the window or in AU/NZ.
- Only events run by the organiser whose page was read were added. Mixed calendars were filtered: CIRSE's calendar to the ESIR courses only, the DGRh calendar to "Eine Veranstaltung der Rheumatologischen Fortbildungsakademie", the BBA calendar to EMSB courses, the PCDS listing to "PCDS events" (external events left out), the NVMO agenda to NVMO's own categories, the OEGGG calendar to OEGGG Akademie, the ÖKG calendar to its AG Herzinsuffizienz, ESVS events to ESVS Academy courses (the ones that link out to another organiser were left out).
- Left out: online and webinar sessions, multi-month blended courses (ESO certificates, RSM palliative therapeutics), exam-preparation courses that are virtual (RCS England Practice MRCS OSCE), courses for non-doctors (DGE "Endokrinologie-Assistent:innen" week, BDI M3 courses for students, ISPO), board and committee meetings, evening symposia of two hours, and pages without a city (SEMICYUC event pages, DGPK and DOS event pages, JGES branch meeting with venue "未定", ESPN/IPNA 2029 with a start date only).
- **Map pins.** New cities were pinned from Wikidata P625 through the city's en.wikipedia.org article and `www.wikidata.org/wiki/Special:EntityData/Q….json` (the SPARQL endpoint and `w/api.php` are disallowed by robots.txt): Kaga Q120103, Thornton Heath Q2123194, Tsu Q203027, Stratford-upon-Avon Q189288, Stirling Q182923, High Wycombe Q64116, Carlisle Q192896, Muscat Q3826, Wuppertal Q2107, Crivitz Q558985, Bayerisch Gmain Q263586, Schiermonnikoog Q208011, Täby Q54337, Wakefield Q216638, Bad Abbach Q177280, Leiden Q43631, Bad Pyrmont Q556352, Sendenhorst Q2740, Breukelen Q615732, Soesterberg Q1025080, Nicosia Q3856. They were not added to `tools/city-coords.json`.

## Numbers

Conference rows ending on or after 29 Nov 2026 (`node -e "…window.HOGGY_CONFERENCES…"` from the brief):

| | before | after |
|---|---|---|
| Upcoming conferences | 4800 | 4937 |
| Upcoming with evidence (`datesSourceUrl`) | 3507 | 3739 |

- **+138 new rows**, all with evidence. By start year: 8 in Dec 2026, 112 in 2027, 11 in 2028, 7 in 2029.
- **By country:** GB 48, DE 31, JP 15, DK 13, AT 6, NL 6, IN 4, FR 3, IT 3, SE 2, GR 2, CH 1, CY 1, EG 1, IQ 1, OM 1.
- **95 provenance entries.** 3 were estimates (ICPEM 2027 Jeddah, JDS 2028 moved to 11–13 May, DGRh Kongress 2027 moved to 8–11 Sep); 92 were rows confirmed before the evidence rule (`legacyConfirmed`, no quote stored) and now carry a quote: 66 Japanese society meetings, plus BR 4, ZA 4 (SAOA calendar), DE 3, GB 2, KR 2 (KSC) and single rows in KE, CH, MX, EG, AE, ES, IT, MT, BE, EE, SA, PL, CA and US.
- **Fixes:** `240th-tohoku-regional-meeting-…-2027-02-14` was the 261st Tokai regional meeting (its own cited page, Nagoya); renamed, and the real 240th Tohoku meeting (20 Feb 2027, Sendai) added as a row. `oegk-jahrestagung-2027` (estimate, 12 May) removed as a duplicate of the confirmed ÖKG Jahrestagung 2027 (2–5 Jun, Salzburg). JDS 2028 renamed after its date change.

Checks before each commit: merge-shards 0 invalid and no evidence downgrades, validate-data 0 errors, check-courses 0 errors, check-experiences 0 errors, `npm test` 124 tests, 122 pass, 2 skipped, 0 fail (temporary folders in /tmp cleaned after each run).

## New rows by source

| Source (organiser's own pages) | Rows |
|---|---|
| Primary Care Dermatology Society, "PCDS events" listing (dermoscopy, essential dermatology, Dermatology from Scratch, annual conference, DermFoot) | 28 |
| Rheumatologische Fortbildungsakademie / DGRh event calendar (ultrasound, capillaroscopy and lab courses, Sommerakademie Potsdam, BDRh Kongress, Rheumatology Update Europe) | 16 |
| RCS England course pages (ATLS Carlisle to Nov 2029, Thornton Heath, Chelmsford; CCrISP Hull and Navi Mumbai; BSS Navi Mumbai and Baghdad; ATLS reverification Hull) | 14 |
| CIRSE event calendar: ESIR courses (Maastricht, Innsbruck, Strasbourg ×3, Milan, Rome, Berlin, Düsseldorf, Cairo, Wuppertal, Vienna) | 12 |
| DSKO (Danish clinical oncology) H- and I-courses 2027–2028 and DSKO Årsmøde 2028, from the event pages | 12 |
| BDI course listing (ultrasound and echo courses, BDI vor Ort Crivitz) | 9 |
| British Burn Association: EMSB courses | 6 |
| Japanese societies: JATS regional meetings (5), JSIM regional meetings (4), JGES branch meetings (2), Japanese Society of Phlebology (2), JSOG 2029, APAO 2029 Kyoto | 15 |
| DGPPN Akademie (Kompaktkurs Facharzt ×3, Psyche & Sport), SAM FAMUS (×4), NVMO (×3), RSM urology ST3 mock interview | 12 |
| Other single rows: ECR 2029, ISBT Muscat 2029, SOI 2029, DSAM Årsmøde 2027, OEGGG Akademie, NuklearMedizin 2027 (DGN), ESO pancreatic refresher, SFOG ST course, ÖKG AG Herzinsuffizienz, DGE thyroid section, NOV CCOC, ESVS Academy ×2, Hellenic Endocrine Society intensive course | 14 |

The shard's `organiser` field is the exact record.

## How sources were found

- **Estimate probe:** every non-AU/NZ row without `datesSourceUrl` (US/Canada too) had its `url` and `sourceUrl` read, and windows around the start year containing the start day and month were printed. Japanese pages were matched on `YYYY年M月D日` with the row's own start; the result was 64 Japanese confirmations in one pass. Rows whose dates were only on a site root had same-host links followed (about, welcome, congress, registration) to find an inner page.
- **Listing gap scan:** listing pages already cited by rows were re-read, and dates on them that no row from that host uses were counted. This found PCDS, CIRSE/ESIR, BDI, DGRh, BBA, NVMO, SFOG, DGN and DSAM.
- **Future-edition scan:** pages of confirmed rows were searched for 2028/2029 dates not yet in the data (ECR 2029, APAO 2029, ISBT 2029, SOI 2029, JSOG 2029, RCS ATLS Carlisle).
- **The Events Calendar JSON** (`/wp-json/tribe/events/v1/events`) was tried on all 1022 non-AU/NZ/US/CA hosts in the data (where robots.txt allows it). Hits: jges.net, onkologi.dk, dansk-oftalmologisk-selskab.dk, eortc.org, dgpk.org, ukkidney.org, britishburnassociation.org, paediatrische-pneumologie.eu, esvs.org, dgiin.de, naika.or.jp, semicyuc.org, diab.cz, gth-online.org, endo.gr, ispoint.org, dpsnet.dk. Quotes still came from the event or listing page.

## For a person to check

- **Legacy rows.** Most rows this pass "confirmed" were already shown as confirmed (`legacyConfirmed`, pre-rule). They now carry a quote; their dates did not change.
- **JSIM regional meetings:** the cited page of `240th-tohoku-…-2027-02-14` is the 261st Tokai meeting; the row is renamed in `fix-global-13.json`. Its id still says Tohoku.
- **RCS England ATLS at Carlisle** has sessions listed to November 2029 ("Advanced Trauma Skills @ Carlisle"); the College page is the booking page, the course runs at that centre.
- **SAM FAMUS courses:** only the London £395 sessions were added; the other FAMUS courses on the same listing (Nottinghamshire SONIC, GM POCUS, Wrexham, Bradford, Birmingham …) look like courses accredited by SAM but run by others.
- **EORTC group meetings** (cooperative research group meetings, 2027 spring and autumn) were not added: they are trial-group meetings rather than clinical education.
- **DOS (Danish ophthalmology) events**: Januarmøde 2027 (29 Jan), Julemøde 2027 (27 Nov), Videnskab og Generalforsamling 2027/2028 (Middelfart) and NOK 2028 (Odense) are in the WordPress JSON, but the event pages show no date and the listing shows only the first page.
- **SEMICYUC** ultrasound hands-on courses (Madrid, Feb/Mar/May 2027), the Jornada de Seguridad (2 Dec) and the Oncohematología Crítica congress have Madrid only in the JSON, not in the visible page.
- **Duplicates noticed:** none besides the ÖKG one above.

## Blocked hosts (skipped, not bypassed)

- **robots.txt:** usicon2027.com, universiteitleiden.nl (the Boerhaave Nascholing pages now redirect there; part of the redirects are disallowed), aerztekammer-hamburg.org, rstmh.org (wp-json), anesth.org.tw, tpa/tsr/tns/tsa Taiwanese society sites, kcr (Korean radiology), ksp (Korean pathology), hkcrad and hksn (Hong Kong), wp-json on eso.net.
- **Challenge or 403/401:** apacrs.org (challenge 403), duodecim.fi (403), sfcardio.fr wp-json (401).
- **Fetch failed at the session proxy:** cmda.net, ksid.or.kr, hematology.or.kr, kos/kca/ksog Korean sites, ccs (China Cancer Congress), streams.co.jp, sfdermato.org, akademie-laek-bw.de, tsoc.org.tw, hkoa.com, www.ebcog.org (tunnel closed).
- **Rendered by script, no dates in the HTML:** rcpi.ie event and course catalogues, RCGP engage event pages (the listing has dates but most titles have no city), DGPK and DOS event pages, ESO course detail pages.

## Leads for the next pass

1. **PCDS, DGRh/RFA, DSKO, BDI, RCS England, CIRSE/ESIR** publish new sessions through the year; re-read the same listing pages (the build specs in this pass show the parsers).
2. **The Events Calendar JSON sweep** was not finished; it was stopped at `www.jpeds.or.jp`, so the hosts after it in `eu-hosts` order (about 40% of the list) were not tried.
3. **RCGP events listing** (rcgp.org.uk/events?page=0…20) has ~170 dated items; only those whose title names a city are usable (Warrington and Liverpool learn-and-connect sessions, Exeter BLS); most others are online.
4. **Boerhaave Nascholing (LUMC)** has 61 course pages for 2027 in its sitemap, but they redirect to universiteitleiden.nl and show no venue.
5. **Japanese society future-meeting pages** are mostly in the data now; the 2029 JSCC meetings (Hyogo, Kagawa) name a prefecture only.
6. Asia outside Japan stays thin: Korean, Taiwanese, Hong Kong and Singapore society pages either block, fail at the proxy or show no dates for 2027.
