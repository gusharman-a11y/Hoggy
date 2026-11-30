# Data global-14 (30 Nov 2026)

Branch `data-global-14` (from `data-combined`). Meetings and courses outside AU/NZ, and evidence for existing estimates. Files changed:

- `data/shards/global-14.json`: 147 new rows, all with evidence.
- `data/shards/provenance-global-14.json`: 23 evidence entries for existing rows (21 estimates confirmed, 2 confirmed rows whose city was wrong).
- `data/shards/fix-global-14.json`: names and blurbs for 15 of those rows.
- `tools/official-domains.json`: 6 entries at the end of `official` (congress sites linked from the society's own site, or a society's renamed domain): congresoscare.com.co, sccot.org, sfar-lecongres.com, congresoaedv.net, fruehjahrstagung.at (`/2027`), psychiatrie.nl.
- The rebuilt `data/conferences.js` and this file.

Not touched: AU/NZ rows (checked by script after every merge: all 275 are byte-identical to `data-combined`), `data/courses`, `tools/merge-shards.js`, `server.js`, `lib/`.

The target was 300 new rows. The pass reached 147. The obvious calendars are now mostly in the data (global-9 to global-13): the WordPress feed sweep and the root-page probes below turned up many events that were already there, on other organisers' pages, online, or on pages with no city.

## How pages were read

- Same client as global-11 to global-13 (robots rules of `tools/courses/http.js` plus a Crawl-delay reader): robots.txt first (a ClaudeBot/Anthropic group or `*`), Crawl-delay obeyed, at least 3.3 s between requests to one host, one request at a time per host, a generic User-Agent, https only (redirects too; a redirect to another host had to be allowed by that host's robots.txt), `NODE_USE_ENV_PROXY=1`. Hosts asking for more than 60 s were not read. Challenges, 401/403, robots refusals and dropped connections were logged and the host skipped.
- Pages were decoded with the charset they declare; named entities were decoded before quotes were cut.
- Every `datesQuote` was cut from the whitespace-collapsed visible text of the cited page and re-checked by the build script against that page (HTTP 200, fetched today), then passed through `tools/evidence.js`. `verifiedOn` is the UTC date of the fetch: 2026-11-30 for every row and entry.
- `datesSourceUrl` is an event, course, listing or congress page, never a site root. Several meetings were left out because the only page with the dates was a site root (APSA 2027 congress site, DOG 2027 city, AUGIS 2027, ILTS 2027, DGE 2027 home page; the DGE row cites its "Allgemeine Informationen" page instead).
- The build refused a row that the merge would drop or that already existed (same id, same merge name key and year, same url and start day), rows outside the window, and AU/NZ rows. A duplicate check against existing rows on the same date and city was run by hand for every batch (one EMAS 2027 row and six JSGE branch meetings held jointly with JGES branch meetings already in the data were dropped).
- Only events run by the organiser whose page was read were added. Mixed calendars were filtered: SFAR's calendar to events whose page says "Organisateur SFAR" or "SFAR Jeunes" (Le Sympo, JLAR, MAPAR, JEPU, ADARPEF, SFCTCV, Block & Pain, AFCA and AEA events left out); the DIVI Akademie calendar to its "DIVI-Veranstaltungen" category; BSGE to items marked "BSGE Event"; the DGT calendar to "Veranstalter Akademie der DGT" / "DGT Veranstaltungen" (the Winterakademie is run by Thoraxklinik Heidelberg, BOSTER by Helios Bonn); AEU's list to its working-group meetings and AEU courses (the AUCV regional congress and the EAU section meeting left out); the SRLF agenda to SRLF courses at the Maison de la Réanimation and its symposium.
- Left out: online and webinar sessions, nurses-only and paramedical courses (SFAR paramédical, SRLF FIER, BSGE Endo CNS Day), research/management days (SFAR recherche, INSERM, management workshops), student courses (BDI M3), exam sittings, board/committee meetings, and pages with a start date only (SEF Congreso 2028, ESHG 2028/2029 "venue to be announced").
- **Map pins.** New cities were pinned from Wikidata P625 via the city's en.wikipedia.org article and `www.wikidata.org/wiki/Special:EntityData/Q….json`: Shimonoseki Q203308, Barranquilla Q62823, Pereira Q51111, Medellín Q48278, Santa Marta Q209016, Cali Q51103, Cúcuta Q216847, Manizales Q235190, Bucaramanga Q243766, São Luís Q28441, Belém Q12829733, Pucón Q51590, Hitzkirch Q7114, Ulm Q3012, Girne (Kyrenia) Q206760, Raipur Q372773, León Q15699, Slough Q211907, Dijon Q7003, Noordwijkerhout Q848988, Islamabad Q1362, Bandar Lampung Q8156. They were not added to `tools/city-coords.json`.

## Numbers

Conference rows ending on or after 30 Nov 2026 (`node -e "…window.HOGGY_CONFERENCES…"` from the brief):

| | before | after |
|---|---|---|
| Upcoming conferences | 4929 | 5076 |
| Upcoming with evidence (`datesSourceUrl`) | 3731 | 3898 |

- **+147 new rows**, all with evidence, all in person except UroAktuell 2027 (hybrid). By start year: 14 in Dec 2026, 123 in 2027, 7 in 2028, 3 in 2029.
- **By country:** FR 61, CO 19, DE 13, JP 8, GB 7, ES 7, US 6, CA 6, BR 5, IN 3, and one each in KR, NL, SG, IT, CH, MX, BE, CY, PT, SI, AT, PK.
- **By specialty:** Surgery 18, Anaesthesia 16, Critical Care 14, Urology 11, Gastroenterology 10, Nephrology 10, O&G 9, Orthopaedics 7, Hand Surgery 5, Paediatric Surgery 4, and rows in the thin specialties: Transplantation 3, Obesity Medicine 3, Vascular Surgery 3, Allergy & Immunology 3, Rehabilitation 2, Clinical Pharmacology 2, OMFS 2, Addiction Medicine 2, Vascular Medicine 2, Sleep Medicine 2, Pain, Spine, Sexual Health, Immunology, Forensic Medicine, Nutrition, Geriatrics, Neurosurgery 1 each.
- **23 provenance entries:**

| Row | Now | Was |
|---|---|---|
| jsnm-tokyo-2027-expected | 67th JSNM, 11–13 Nov 2027, Saitama (Omiya Sonic City) | 4 Nov, Tokyo |
| congreso-colombiano-de-ortopedia-y-traumatologia-2027 | 72° Congreso SCCOT, 5–8 May 2027, Cartagena | 10 Nov |
| sba-cba-anestesiologia-2027 | 72º CBA, 24–27 Nov 2027, Florianópolis | São Paulo |
| congreso-colombiano-de-anestesiologia-y-reanimacion-2027 | XXXVII SCARE congress, 26–28 Aug 2027, Cali | 25 Aug |
| congreso-chileno-de-psiquiatria-y-neurologia-sonepsyn-2027 | LXXXII SONEPSYN, 21–23 Oct 2027, Pucón | Viña del Mar |
| congreso-colombiano-de-reumatologia-2027 | XXI congress, 25–27 Feb 2027, Santa Marta | 25 Aug |
| wcd-26th-world-congress-dermatology-2027 | 21–26 Jun 2027, Guadalajara (ILDS page) | same, estimate |
| bapen-annual-conference-2027 | 9–10 Nov 2027, ICC Belfast | Harrogate |
| obesityweek-2027 | 7–10 Nov 2027, Orlando | San Antonio |
| nacct-annual-meeting-2027 | 15–19 Sep 2027, Charlotte | 13 Oct, Orlando |
| divi-kongress-2027 | DIVI27, 1–3 Dec 2027, Hamburg | estimate |
| bsccp-annual-scientific-meeting-2027 | 19–21 Apr 2027, London | Manchester |
| sfar-congres-2027 | 22–24 Sep 2027, Paris | 15 Sep |
| aedv-congreso-2027 | 54 Congreso AEDV, 5–8 May 2027, Seville | 2 Jun, Madrid |
| snfmi-congres-2027 | 95ème Congrès, 1–3 Dec 2027, Dijon | Lyon |
| nvvc-voorjaarscongres-2027 | 8–9 Apr 2027, Noordwijkerhout | 15 Apr, Papendal |
| nvvc-voorjaarscongres-2028 | 6–7 Apr 2028, 's-Hertogenbosch | 20 Apr, Papendal |
| kenya-obstetrical-and-gynaecological-society-annual-conference-2027 | 51st KOGS congress, 1–5 Feb 2027, Mombasa | Sep |
| ecco-congress-2028 | 23rd ECCO, 23–26 Feb 2028, Vienna | 16 Feb, Stockholm |
| nvvp-voorjaarscongres-2027 | 7–9 Apr 2027, MECC Maastricht | 14 Apr |
| pogi-jakarta-2027-expected | PIT POGI XXIX, 15–21 Jul 2027, Bandar Lampung | Aug, Jakarta |
| sfap-congres-2027 (confirmed row) | city Lyon → Montpellier; the row's own quote says "Montpellier • 09-11 juin 2027" | |
| oegho-ahop-fruhjahrstagung-2027-2027-04-01 (confirmed row) | city Graz → Vienna (VIECON), from the meeting's own site | |

Checks before each commit: merge-shards 0 invalid and 0 evidence downgrades, validate-data 0 errors, check-courses 0 errors, check-experiences 0 errors, `NO_PROXY=localhost,127.0.0.1 npm test` 124 tests, 122 pass, 2 skipped, 0 fail.

## New rows by source

| Source (organiser's own pages) | Rows |
|---|---|
| IRCAD France course pages (sitemap `course-sitemap.xml`, sessions marked Available / Waiting list) | 35 |
| SFAR event pages (found through the SFAR Events Calendar feed) | 17 |
| Asocolnef events list (Colombian nephrology regional meetings) | 10 |
| SCCOT "cursos y eventos" (Colombian orthopaedic courses) | 9 |
| AEU activities list (working-group meetings, urethral surgery course) | 6 |
| SRLF agenda (masterclasses, scientific symposium) | 5 |
| SBA upcoming events (regional jornadas, ACLS) | 4 |
| JSGE branch pages (Kanto 392–394, Hokuriku 143) | 4 |
| DIVI Akademie, EASL events, DGAKI Allergieakademie, EURETINA future meetings, SPLF, BSGE, CAPS, CST, CSAM, IFSO, ASCPT (2–3 each) | 24 |
| Society and future-meeting pages, mostly one row each (many in thin specialties): IUSTI, EACMFS, IFSSH, IPEG, CIS, DGRM, LINC, BAPEN course, SCA, AAGL, ICOMS (IAOMS), BOMSS, SCVE, DGG, AVLS, AVF, DGU, TGD, SFGM-TC, Endocrine Society of India, BGCS, DGE, NSI YNF, JSA, OeGHO, PSIM, JARM ×2, JDS complications, DGT ×2, BHRS, SBACV | 33 |

The shard's `organiser` field is the exact record.

## How sources were found

- **The Events Calendar JSON sweep** (`/wp-json/tribe/events/v1/events?start_date=2026-11-30&per_page=50`, up to 5 pages) was finished on the 626 hosts after `www.jpeds.or.jp` in the global-13 host order, and run on 368 US/Canada hosts in the data that no earlier sweep had tried. Hits with future events: sfar.org (60), dgt-online.de (22), eurospe.org, ebcog.eu, oftalmoseo.com, esvs.org, eahad.org, revalidatie.nl, bhrs.com, baets.org.uk, istm.org, uksbm.org.uk, sbacv.org.br, sbcbm.org.br, sati.org.ar, semes.org, siog.org, htai.org, ehma.org, faobmb.com, esp-pathology.org, saafp.org, uma.or.ug; US/CA: mceconferences.com, scahq.org, aaoms.org, aagl.org, clintox.org, fcep.org, oafp.org, ccmg-ccgm.org, cpdd.org, foreonline.org, napnap.org, aapa.org, midwife.org, coloradoafp.org, camapcanada.ca, phassociation.org. Most of what they list is already in the data, online, or run by others; the rows taken from them cite the event pages.
- **Root-page probe:** for every non-AU/NZ estimate (Latin America, ZA/AE, Europe/Turkey/Korea/India and the rest), the root page was read, links that look like congress or events pages were followed (up to 5 per site), and date windows with 2027–2029 were printed. This found SCCOT, Asocolnef, SBA jornadas, SCARE, SONEPSYN, Asoreuma, DIVI, SRLF, BSGE, NVVC, KOGS, ECCO, NVvP, POGI and SNFMI.
- **Thin specialties:** per-specialty counts of upcoming rows were taken from the `specialty` field (Indigenous Health 4, Vascular Medicine 4, Medical Ethics 5, Wound Care 6, Nuclear Medicine 6, Forensic 7, OMFS 7, Sleep 8, Sexual Health 8, Addiction 8 …). About 170 society sites for the thin specialties (international and national, Europe and North America) were probed the same way.
- **Listing gap scan** (global-13 method) on listing pages cited by two or more rows: the gaps on DRG, BDI, DSAM, CIRSE, AE, DGRh, OEGGG and others are almost all online sessions or other organisers' events already excluded; BDI's in-person "BDI vor Ort" days are all in the data.

## For a person to check

- **IRCAD France rows** (35): the course pages give the dates but name the city only through the course directors' affiliation "IRCAD Hôpitaux Universitaires, Strasbourg, France". IRCAD France has one training centre (Strasbourg). Course pages without "Strasbourg" in the text (robotic gynaecologic oncology, upper/lower limb ultrasound, elbow/wrist courses, robotic urology, skull base and others) were left out.
- **SFAP 2027** (`sfap-congres-2027`) was confirmed with a quote naming Montpellier but carried city Lyon; corrected to Montpellier.
- **OeGHO & AHOP Frühjahrstagung 2027** was confirmed as Graz from the OeGHO list (no city in its quote); the meeting's own site gives VIECON Vienna; corrected.
- **96th West Japan regional meeting of the JAID** (`96th-west-japan-regional-meeting-…-2026-12-20`): its cited page says 20 Dec 2026; kansensho.or.jp's West Japan meeting page (content_id=9) gives 18–20 Dec 2026 at the Kochi prefectural culture hall. Not changed.
- **JSGE branch meetings** held jointly with JGES branch meetings (Hokkaido 140, Tohoku 222, Tokai 146, Chugoku 127, Shikoku 127, Kyushu 129) were not added because the JGES meeting on the same days and venue is already a row.
- **SPLF SOMNONIV** days (29 Apr and 30 Sep 2027, Paris) are booking products; the page gives a single date and no duration, so they are one-day rows.
- **ORSI Academy** (Melle/Ghent robotic courses) lists "Next session" dates and durations, but the pages do not name the town; not added.
- **DOG 2027** (30 Sep – 3 Oct 2027): dates on dog.org/veranstaltungen/kongresse, Berlin (Estrel) only on the home page; not added.

## Blocked hosts (skipped, not bypassed)

- **robots.txt (whole site or the path needed):** eacts.org, ersnet.org, era-online.org, alsg.org, bnms.org.uk, bts.org.uk (British Transplantation Society), som.org.uk, fpm.ac.uk, bad.org.uk, eupsa.info (redirect to eupsa.eu), nasbs.org, scvs.org, sicmf.org, senpe.com, veithsymposium.org (programme pages), vascularsociety.org.uk (annual meeting pages), events.asgbi.org.uk, eco2027.org, edu.eular.org, sfro-congres.fr, congresosen.com, congresosermef.es, applecongress.org, planion.events (ObesityWeek abstracts), ags2027.abstractcentral.com, mailchi.mp; US/CA from the feed sweep: aan.com, acog.org, asahq.org, entnet.org, hrsonline.org, ddw.org, sgo.org, ons.org, ena.org, cap.org, posna.org, ota.org, acrm.org, aann.org, awhonn.org, asrs.org, isamweb.org, surgonc.org, susweb.org; plus the hosts already listed in global-11 to global-13.
- **Bot challenge or 403:** postgraduateeducation.hms.harvard.edu and learn.hms.harvard.edu, astro.org, aasm.org, eans.org, esrs.eu, esska.org, esgar.org, aapmr.org (agenda pages), ascpt2027.eventscribe.net, asgbi.org.uk (some pages), bgs.org.uk, bsped.org.uk, theabn.org, medtrop2027.com.br, sochire.cl, socesp.org.br, scu.org.uy, medicos.cr, simlaweb.it, semfyc.es, iasp-pain.org and cxsymposium.com (HTTP 403), lakt.de (403); US: acep.org, sages.org, scai.org, heartrhythm.com, professional.heart.org, aofas.org, arvo.org, ashp.org, triological.org.
- **Crawl-delay over 60 s:** handsurgery.org (AAHS, 3600 s), ishlt.org, saem.org, croiconference.org, aanem.org, asaio.org, aaap.org, aamr.org.ar.
- **Fetch failed at the session proxy:** espen.org, asrm.org, essm.org, eaes.eu, esvm-online.org, apfssh.org, mkg-chirurgie.de (DGMKG), britishfertilitysociety.org.uk, jsps.or.jp, jns.umin.ac.jp, jsprs.or.jp, jslm.jp, ircadafrica.org, ircad.com.tw, ircadbrasil.com.br, Spanish and Italian societies (sedar.es, seom.org, sehh.es, secot.es, semnim.es, senec.es, seacv.es, secom.org, setrasplantes.org, secipe.org, sicp.it, simfer.it, sitrapianti.it, sifes.it, sigu.net, sirm.org, siot.it), smu.org.mx, amg.org.mx, diabetes.org.ar, dgss.org, dgpmr.de, sfnc.info, sfmlegale.fr, isass.org, aerztekammer-mv.de.
- **Rendered by script, no dates in the HTML:** akademie-wl.de (ÄKWL course catalogue, search via a third-party API), clevelandclinicmeded.com live courses, aeu.es pages 2–12, augis.org event pages, thd.org.tr event pages, orsi-online.com session dates.

## Leads for the next pass

1. **IRCAD centres abroad** (Taiwan, Brazil, Africa) failed at the proxy; IRCAD France adds 2028 sessions through the year (same sitemap parser).
2. **SFAR, SRLF, DIVI Akademie, Asocolnef, SCCOT** publish new sessions; re-read the same pages.
3. **AEU activities** has 12 pages but only page 1 is in the HTML; **ÄKWL Akademie** (Borkum week 17–24 Apr 2027 is on akademie-wl.de/borkum/programm, a usable page) has a large course catalogue behind a search API.
4. **Japanese 地方会:** JDS regional meetings list dates without venues; JRS, JSAweb (Kanto 16th), JAID East (75th) and the radiology/ultrasound societies point to branch sites. JSGE branches are done.
5. **Estimates still open with a known source but no usable page:** APSA 2027 (Mar del Plata, 14–17 Apr, congress site root only), DOG 2027 (Berlin), AUGIS 2027 (ICC Wales 15–17 Sep, root only), ILTS 2027 (Montréal 5–8 May, roots only), SEGG 2027 (Valencia, no dates in text), ESCRS Winter Meeting 2027 (Cairo 17–20 Mar, site root only), ESHG 2028/2029 (no venue), SEF 2028 (Granada, start date only).
