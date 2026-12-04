# Data global-19 (3–4 Dec 2026): 2027 buffer outside AU/NZ

Branch `data-global-19` (from `data-combined` e73a941). Goal: a buffer of new upcoming rows, mostly 2027 meetings, in countries with large medical communities but few rows. Files changed:

- `data/shards/global-19.json`: 177 new rows, all with evidence.
- `data/shards/fix-global-19-listing.json`: `set: { listing: "course" }` for the 45 new rows that are one dated run of a course (same rule as global-16/18).
- `data/shards/provenance-global-19.json` and `data/shards/fix-global-19.json`: 9 estimates confirmed or corrected from organiser pages, with new names and blurbs.
- `tools/official-domains.json`: 4 entries (dermacon2027.com, esicon2027.com, asicon2027.com, iria2027.com), each the official congress website of the society that owns the estimated row.
- The rebuilt `data/conferences.js` and this file.

Not touched: AU/NZ rows (the gate compares all 286 AU/NZ rows with `data-combined` after every merge: 0 differences), `data/courses`, `tools/merge-shards.js`, `server.js`, `app.js`, `lib/`.

## Numbers

Upcoming rows (ending on or after the day of counting), with the brief's `node -e` command:

| | upcoming | with evidence |
|---|---|---|
| `data-combined` e73a941, counted 3 Dec 2026 | 5469 | 4303 |
| `data-combined` e73a941, counted 4 Dec 2026 | 5451 | 4285 |
| `data-global-19`, counted 4 Dec 2026 | **5628** | **4471** |

`validate-data` on 4 Dec: upcoming 4733 conference rows + 895 course rows + 5562 course sessions, nothing counted twice (rows matching a course session: 0).

- **+177 rows**, all merged (no dupName increase). 168 start in 2027, 9 in Dec 2026. 172 in person, 5 hybrid. 45 carry `listing: "course"`; 132 are meetings.
- **By country:** TR 98, ES 23, BR 19, IT 9, MX 8, IN 6, FR 4, AR 3, DE 2, PT 1, CO 1, AE 1, EC 1, GB 1.
- **By specialty (top):** Orthopaedics 61, General Practice 12, Dermatology 10, Urology 8, Critical Care 6, Emergency Medicine 6, Endocrinology 5, Anaesthesia 5, Surgery 5; thin specialties got Radiation Oncology 1, Addiction Medicine 1, Geriatrics 1, Nutrition 1, Paediatric Surgery 2.
- **9 estimates confirmed** (`provenance-global-19.json`):

| Row | Was | Now | Page |
|---|---|---|---|
| `semes-congreso-2027` | est. 9 Jun, Madrid | 2–4 Jun 2027, Alicante (37º Congreso SEMES) | semes.org event page |
| `aeu-congreso-2027` | est. 9 Jun, Madrid | 9–11 Jun 2027, Santander (90.º Congreso AEU) | aeu.es event page |
| `anmco-congresso-2027` | est. 13 May | 20–22 May 2027, Rimini (58° ANMCO) | congress.anmco.it |
| `sbmt-medtrop-2027` | est. São Paulo | 22–25 Aug 2027, Natal | sbmt.org.br news page |
| `dermacon-2027` | est. 21 Jan, Lucknow | 4–7 Feb 2027, Gandhinagar | dermacon2027.com |
| `esicon-mumbai-2027-expected` | est. 4 Nov, Mumbai | 25–28 Nov 2027, Bhubaneswar | esicon2027.com |
| `asicon-2027` | est. 22 Dec, Hyderabad | 8–11 Dec 2027, Kochi | asicon2027.com |
| `iria-hyderabad-2027-expected` | est. 28 Jan, Hyderabad | 7–10 Jan 2027, New Delhi | iria2027.com |
| `national-congress-of-orthopaedics-and-traumatology-totbid-2027` | est. 3 Nov | 2–7 Nov 2027, Antalya | totbid.org.tr calendar |

## New rows by source

| Source (organiser pages) | Rows |
|---|---|
| TOTBİD 2027 event calendar (`totbid.org.tr/tr/etkinlikler` + its detail pages): TOTBİD regional meetings, branch symposia, ARADER, TEÜECD, ÇOD, TODCD and AO Trauma Türkiye courses | 60 |
| Turkish national congress websites (`<topic>2027.org` sites: FTR, Endoüroloji, EKMUD, UTACK, HPB, UROK, ICP, TGRD, İşlevsel Üroloji, Parkinson, Tıbbi Onkoloji, Çocuk Enfeksiyon, El Cerrahisi, TAHUD, UNEKO, UDK, Üroonkoloji, Psikiyatri Zirvesi, Klinik İmmünoloji, Akademik Geriatri, ECD, KEPAN, Marmara Pediatri, Pamukkale Hematoloji, Geriatrik Hematoloji, THD KİT, Çocuk Romatoloji …), ATUDER and Türk Cerrahi Derneği event pages | 38 |
| Spanish societies: SEMG (7 regional/national jornadas), SEMERGEN (3), SEMICYUC (4), SEIMC, SECP, SED, SAMFyC, AEU, GEER, FSED, SEMPSPGS, SEMI working groups | 23 |
| Brazilian societies: SBD national symposia (7), SBR, SBU (CBU, Uro-Onco), ABP, SOCERJ, SOGESP, SBCD, ABNc, SOMITI, APAN, ABEAD | 19 |
| Mexico (CMO ×3, CMICA, CIMU, SMNE, SMO residents, Anestesia Mérida), Italy (SIO, AICPE, AURO.it, IEA, SIE, SIMIT, SItI, SIPMeL, SNO), India (IAPSCON, MDSICON, NEURO ENDOCON, IPHACON, IMSOS, ISGCON), SAP Argentina (3 sub-congresses), SFAR (4), others | 37 |

The shard's `organiser` field is the exact record.

## How pages were read

- Same polite client as global-13 to global-18 (`g19tools/web.js`, a copy of `g18tools/web.js` pointed at `g19cache`): robots.txt first (`*` plus any ClaudeBot/Anthropic group; `tools/courses/http.js` rules), Crawl-delay obeyed (hosts over 60 s skipped), at least 3.3 s between requests to one host, https only, generic User-Agent, `NODE_USE_ENV_PROXY=1`. Challenges, 401/403, robots refusals and dropped connections were logged and the host skipped.
- Discovery: society homepages and their agenda pages swept with a date regex (Portuguese, Spanish, Italian, Turkish, German, English month names), The Events Calendar REST API on the 1,704 non-AU/NZ hosts already in the data, guessed congress domains (`<topic>2027.org`, `<acronym>2027.com/.in`), and web search. Aggregators (doktorclub, kongreuzmani, docthub, usebip, residentemx, agenciadomedico) were used only to find names; every row's evidence is the organiser's own page.
- `g19tools/build.js` refetched every cited page on 4 Dec 2026 (UTC), cut the quote from the page's whitespace-collapsed visible text (`qfind.js` finds a window with the start day, month and year; a fixed quote or regex where needed), refused quotes over 200 characters, site roots (including `/tr/`, `/index.php`, `/Default.aspx`), aggregators, AU/NZ rows, rows outside the window and duplicates, ran `tools/evidence.js`, and checked that the city (or an alias spelled on the page: Padova, Napoli, Sevilla, Roma, İstanbul, CDMX …) appears on the cited page. All rows carry `verifiedOn: 2026-12-04`.
- TOTBİD rows: the calendar page names date, title and city for every event; each row's `url` is the event's own detail page and `datesSourceUrl` is the calendar (both on totbid.org.tr), so the merge's host+path+start rule does not fold same-day events. Exams (TOTEK, UEGS, EBOT-TK), the theatre-staff AO course, entries whose calendar line was mis-ordered and two entries whose detail page disagreed with the calendar (Çimento Kursu, 30. Temel Artroplasti Kursu) were left out.
- Duplicates: `near.js` (same country/city, start ±2 days) and `near2.js` (name tokens, start ±3 days) against the pre-round data after every batch; every hit was a different meeting in the same congress city. `merge-shards --fail-on-course-dupes` and `validate-data` report 0 course-session matches.
- Left out: online events, multi-month blended courses (SEMG Allariz ultrasound course), events whose page gives no city (MCE Conferences resort weekends, SBOT Quadril, THD list, İZAHED, CİSEF on non-root pages), congress sites that show dates only on the site root (Toraks 2027, KLİMİK 2027, Neumología 2027 Guadalajara, SMORL 2027 Mérida, CONAMEGE summit, Tórax 2027 Salvador, SIC 2027 Venezia, ISSPCON, IASSACON, NABICON, Hemofili, Duygudurum, PETKOZ/UJOD `/tr/` roots), ticketing pages (doity.com.br for APM), PCO multi-event pages, non-doctor meetings (pharmacists, psychologists, embryologists, OR staff, health psychology), and congresses in Northern Cyprus (no country code).
- Pins for new cities from Wikidata P625 via the city's en.wikipedia.org article (`g19cache/coords.json`): Botucatu, Campinas, Nova Petrópolis, Padua, Recife, South Lake Tahoe, Nieuwegein, Almería, Santander, Alicante, Bari, Pamplona, Toluca, Acapulco, Morelia, Santos, Natal, Kemer, Bursa, Riva del Garda, Jodhpur, Kochi, Ranchi, Ankara, Denizli, Quito, Konya, Elazığ, Kocaeli, Logroño, Tarragona, Playa Blanca, Sanxenxo, Ourense, Don Benito, Segovia, Toledo and 15 Turkish provincial cities (Şanlıurfa, Kayseri, Mersin, Muğla, Diyarbakır, Gaziantep, Bolu, Bodrum, Rize, Kırklareli, Adana, Erzincan, Adıyaman, Samsun, Manisa).

## Checks before each commit

`g19tools/gate.sh` (stops on any failure): `merge-shards.js --fail-on-course-dupes` (0 invalid, no course-session match), `validate-data.js` (errors: 0, "rows matching a course session: 0"), `check-courses.js` 0 errors, `check-experiences.js` 0 errors, AU/NZ byte-identical to `data-combined`, `NO_PROXY=localhost,127.0.0.1 npm test` "# fail 0" (194 tests, 192 pass, 2 skipped).

## Blocked hosts (skipped, not bypassed)

- **robots.txt:** sicmf.org (event page), senpe.com, ksc.or.kr, j-circ.or.jp `/chihoukai/`, cbhernia.com.br, cbccp.org.br, congressobrasileirodeneurogenetica.com, tajev2027.org, mskongresi.org, tnoacon2027.com, nsicon2027.com, aioc2027.com, inasl2027.in, medscapelive.com, globalacademycme.com, siml.it, sinitaly.org, plus the robots refusals logged by earlier rounds.
- **Bot challenge or 401/403:** semfyc.es, secardiologia.es, socesp.org.br, spr.org.br, cbgg.com.br, cbgo2027.com.br, cnno2027.com.br, rec2027.com.br, congresso.diabetes.org.br, gotoper.com, tatd.org.tr, acilci.net, fogsi.org, nssicon2027.com (401), sbrh.org.br (401), sbco.org.br (401), siaarti.it (403 on some paths), aerztekammer-bw.de and fomf.de/.at/.ch (403 this round), femecog.org.mx, cmug.mx, hospitalar.com, doktorclub.com (aggregator, 403 to our client).
- **Crawl-delay over 60 s:** aamr.org.ar (3600 s), aaap.org (600 s), aaem.org, aanem.org, saem.org, croiconference.org (120 s).
- **Redirect off https:** psikiyatri.org.tr, noroloji.org.tr, ucd.org.tr, aoa.org.au, basboyunkongresi2027.org (http only), microcon2027.com.
- **Fetch failed at the session proxy (also in global-18):** veranstaltungen.slaek.de, akademie-aerzte.de, aerztekammer-rlp.de, sk-kurser.se, sgum.ch, mfe.ch, formunof.org, sftg.net, afml.fr, jpmg.fr, evolutis-dpc.fr, medecin-formation.fr, mcformation.fr, fmc-reseau.org, med-update.de, dgss.org, oegch.at; new this round: sip.it, fadoi.org, cardiol.br, simfer.it, sevilla.semg.es, fondazione-menarini.it, cpdforum.ie, spaanestesiologia.pt, sedar.es, seom.org (intermittent), amg.org.mx, smu.org.mx.

## Leads for the next pass

1. **Turkish society calendars are the richest source found.** TOTBİD's calendar gave 60 rows in one pass. Similar calendars worth reading: TTB-UDEK member societies with their own event lists (Türk Kardiyoloji Derneği's "2027 Ulusal Kongre ve Bilimsel Toplantılar Takvimi" is an image; THD's 2027 list has no cities but each congress has a `thd<topic>2027.org` site), Türk Nöroloji/Psikiyatri (http only), TPK etkinlikler (dates without cities; detail pages to check). doktorclub.com lists about 1,650 Turkish meetings for 2027; most national congresses have a `<topic>2027.org`/`<topic>kongresi.org` site with `genel-bilgiler` and `davet` pages. Still open: 62. Türk Pediatri Kongresi and TJOD 24. Ulusal (both in Northern Cyprus), KLİMİK 2027 (root only), Toraks 2027 (root only, estimate `annual-congress-of-the-turkish-thoracic-society-2027` is 24–28 Mar 2027 at Rixos Sungate, Antalya per kongre2027.toraks.org.tr), Diyabet Kongresi 14–18 Apr 2027 (root only), 29. Hipertansiyon ve Böbrek (Dalaman, root only), 44. Ulusal Nefroloji (sources conflict: Antalya 10–14 Nov vs İstanbul 20–23 Nov).
2. **Estimates with dates found only on site roots or conflicting pages:** SEMG 33 Congreso Sevilla 17–19 Jun 2027 (sevilla.semg.es fails at the proxy), SEMERGEN 49 Congreso Zaragoza 27–30 Oct 2027 (estimate says Madrid 20 Oct; no official page found), Congreso Mexicano de Reumatología LV Querétaro 4–9 Feb 2027 (congresoreumatologia.com.mx root and PDF only; estimate says Mexico City 7 Apr), Congresso Brasileiro de Cirurgia 37º 4–7 Aug 2027 Salvador (cbc.org.br, no event page), CBGG 2027 Salvador 21–23 Apr (cbgg.com.br challenge), SOCESP 47º 27–29 May (challenge), CCSSA 2027 19–22 Aug (root only), ICP-like 2027 Indian sites with only index.php dates (ISSPCON Kolkata 5–7 Feb, IASSACON Vijayawada 12–14 Feb, NABICON Chhatrapati Sambhajinagar 12–14 Feb, IAPACON AIIMS Patna 12–14 Feb).
3. **Spain and Italy regional calendars:** SEMG's "histórico de actividades" pages give date and city for each jornada; semFYC (challenge) and regional family-medicine societies are next. SIDeMaST and SIO calendars list mostly other organisers' events.
4. **Latin America:** SAP Argentina's 2027 congress week is in; remaining Argentine congresses (SADI Salta 20–22 May, AAMR Salta 28–30 Oct, APSA Mar del Plata 14–17 Apr — estimate `congreso-argentino-de-psiquiatria-2027`) need the societies' own pages (sadi.org.ar, apsa.org.ar showed no 2027 text; aamr.org.ar has a 3600 s crawl-delay).
5. Gulf: index.ae lists more 2027 events (IUCC UAE, MEAPEN Jordan) without a city yet.
