# Data global-20 (4 Dec 2026): more 2027 meetings outside AU/NZ

Branch `data-global-20` (from `data-combined` 05c4a17, which already holds global-19). Files changed:

- `data/shards/global-20.json`: 237 new rows, all with evidence (`datesSourceUrl`, verbatim `datesQuote`, `verifiedOn: 2026-12-04`).
- `data/shards/fix-global-20-listing.json`: `set: { listing: "course" }` for the 12 new rows that are one dated run of a course (SEC simulation programme ×4 and pacing course, Turkish neuromuscular "okul" schools ×5, NeuroLab Istanbul, SBPT paediatric pulmonology course).
- `data/shards/provenance-global-20.json` and `data/shards/fix-global-20.json`: 6 entries; 5 estimates confirmed from organiser pages and 1 confirmed row (PEDKAR 2027) given its quote, plus new names and blurbs.
- The rebuilt `data/conferences.js` and this file.

Not touched: AU/NZ rows (gate compares all 286 with `data-combined` after every merge: 0 differences), `data/courses`, `tools/merge-shards.js`, `server.js`, `app.js`, `lib/`, `tools/official-domains.json` (no entry was needed).

## Numbers

Brief's `node -e` count (rows ending on or after the day of counting):

| | upcoming | with evidence |
|---|---|---|
| `data-combined` 05c4a17, 4 Dec 2026 | 5628 | 4471 |
| `data-global-20`, 4 Dec 2026 | **5865** | **4714** |

`validate-data` on 4 Dec: upcoming 4958 conference rows + 907 course rows + 5562 course sessions; rows matching a course session: 0. Honest total ≈ 11,427 (was 11,190).

- **+237 rows** (230 in person, 7 hybrid; 213 start in 2027, 23 in Dec 2026, 1 in 2028). Short of the 300 target: see leads.
- **By country:** JP 165, TR 36, ES 20, PL 10, BR 3, IT 1, GR 1, CL 1.
- **By specialty (top):** Cardiology 28, Orthopaedics 19, Oncology 15, Nephrology 13, Neurology 13, Anaesthesia 11, Paediatrics 10.
- **Estimates confirmed (5)** plus one quote added:

| Row | Was | Now | Page |
|---|---|---|---|
| `sec-congreso-2027` | est. 20 Oct, Seville | 28–30 Oct 2027, Valencia | secardiologia.es agenda event page |
| `klimik-infectious-diseases-congress-2027` | est. 17 Mar, Antalya | 28 Apr–2 May 2027, Antalya (KLİMİK 2027) | klimik.org.tr announcement page |
| `jsanes-kobe-2027-expected` | est. 10 Jun | 3–5 Jun 2027, Kobe (74th JSA) | anesth.or.jp annual-meeting page |
| `jsanes-kobe-2028-expected` | est. 12 Jun 2028 | 8–10 Jun 2028, Kobe (75th JSA) | same page |
| `sid-congresso-2027` | est. 12 May, Rimini | 12–15 May 2027, Riccione (Panorama Diabete 2027) | siditalia.it congressi page |
| `pedkar-fethiye` | confirmed, no quote | 29 Apr–2 May 2027, Fethiye, quote stored | pedkarkongre.com genel-bilgiler |

## New rows by source

| Source | Rows |
|---|---|
| Japanese society meetings: names and official URLs from the Igaku-Shoin society calendar (igaku-shoin.co.jp/society, 1,613 entries Dec 2026–Dec 2027, used only to find the official site); every row's date, venue city and quote are from the congress's own site (umin, congre, convention.co.jp, kwcs, cs-oto3, jtbcom pages etc.) | 160 |
| JSA 2027 branch meetings (2027.anesth-branch.org, linked from anesth.or.jp) | 5 |
| SEC agenda (secardiologia.es/agenda event pages: association meetings, Ritmo 27/28, simulation courses) | 16 |
| Turkish congress and society sites (kongreara.com 2027 list and motto.tc/2027 used for discovery): DBS, İKDH, MIJID, ÇAİAD, SpA Akademi, INDERCOS, Genel Dahiliyeciler ×2, Manisa Romatoloji, HIPEC/PIPAC, EGEKON, DAAHK, İZAHED, Dermato-Gastro-Romato, İÇHASDER (SBU), SBU Üroloji Günleri and psychosis symposium, EndoBridge, WINNC, Nöromüsküler Hastalıklar Derneği calendar ×6, TND Nöropatik Ağrı, MESOT 2027, Burns meeting, NGP Günleri, Uludağ Pediatri, Ege Endokrin-Genetik, MOG 2027, Türk Fertilite Vakfı ×3 | 36 |
| Via Medica conference sites (Poland) ×8, PTA congress Łódź, PTAiIT Zjazd Warsaw | 10 |
| Spain: SEME, Neumomadrid, SERV, SECOIR | 4 |
| Brazil: Tórax 2027, LATS 2027, SBPT pneumopediatria course; Chile: ALAPE 2027 (sochipe.cl); Greece: 5ο Πανελλήνιο Παιδιατρικής & Εφηβικής Ιατρικής; Italy: Ecocardiochirurgia 2027 | 6 |

## How pages were read

- Same polite client as global-19 (`g20tools/web.js` → `g20cache`): robots.txt (incl. ClaudeBot groups), Crawl-delay (hosts over 60 s skipped), ≥3.3 s per host, https only, generic UA, `NODE_USE_ENV_PROXY=1`. Challenges, 401/403, robots refusals and dropped connections were logged and skipped. Cache kept under 400 MB (pruned to ~260 MB).
- `g20tools/build.js` refetched each cited page on 4 Dec 2026 (UTC), cut the quote from the visible text (Turkish, Polish, Greek and Japanese month formats added to the date finder), refused quotes over 200 chars, site roots, aggregators, AU/NZ and rows outside the window, ran `tools/evidence.js`, and checked that the city (or the spelling on the page: İstanbul, Łódź, 神戸, 横浜, Uludağ…) appears on the cited page.
- Japanese pipeline (`g20tools/jp.js`): for each calendar entry with an official URL, the official page (and up to 12 same-site info pages) was read; the row was kept only when the page states the start date (`2027年M月D日`) and a host city appears in the venue part of the same passage (text cut at 会長/事務局/主催 so that the president's or secretariat's affiliation is not taken as the venue). End dates were read from the same passage (`～/・/、` ranges). Meetings for nurses, technologists, dentists, pharmacists, acupuncture, care staff and engineering were excluded; meetings already in the data (same ordinal and date) were skipped, and those matching an existing English-named row by date were removed by hand after `near.js` (JCS 2027, JOA 100th, JPS 130th, JCR 71st, JSMO, JSP 116th, JSPN 123rd, JGS, JDDW 2027 societies, STROKE 2027 which matches the estimate `jsts-yokohama-2027-expected` whose society site does not link the congress site). Japanese rows keep the Japanese name with an ASCII tag (acronym from the congress URL, city, month) so merge and series keys stay unique.
- Same-day rows on one page (JSA branches, TFV symposia, Nöromüsküler calendar, SBPT) were only kept where host+path+start stays unique for the merge.
- Duplicates checked with `near.js`/`near2.js` against the pre-round data after every batch.

## Checks before each commit

`g20tools/gate.sh` (stops on any failure): `merge-shards --fail-on-course-dupes`, `validate-data` (errors 0, course-session matches 0), `check-courses` 0 errors, `check-experiences` 0 errors, AU/NZ byte-identical, `NO_PROXY=localhost,127.0.0.1 npm test` "# fail 0". Note: commit 51ec0e1 was pushed with 4 validate errors (Japanese series keys) because the gate output was piped; c99035f fixed them immediately, and later commits test the gate's exit code.

## Blocked hosts (skipped, not bypassed)

- **robots.txt:** center6.umin.ac.jp and gakkai.umin.ac.jp (UMIN meeting lists), kongreuzmani.com month/category pages (member wall), querocongressos.com.br, convene.md, kbb.org.tr announcements, kbb-bbc.org.tr, romatizmalhastaliklar.sbugunleri.org, tdd.org.tr, kongre.org, flaptour.com.tr, aecirujanos.es, mpaicon2027.com, usi.org.in, sfmu.org, sfo.asso.fr, sfrnet.org, radiology.or.kr, pathology.or.kr, asbai.org.br, amcg.org.mx, easl.eu.
- **Bot challenge / 401 / 403:** doktorclub.com, spr.org.br (JPR 2027), cbgg.com.br, semfyc.es, izahedkongre.org (intermittent), jsohkt4.yupia.net.
- **Crawl-delay over 60 s:** aamr.org.ar (3600 s).
- **Redirect off https:** klimik.org.tr working-group pages (USBİS 2027), psikiyatri.org.tr some paths, basboyunkongresi2027.org.
- **Fetch failed at the proxy:** neo.emma.events was reachable but most guessed slugs do not exist; failed outright: semi.es, seom.org, aedv.es, seacv.es, sedar.es, sehh.es, serme.es, sicplus.it, siot.it, sirm.org, sidemast.org, mzcongressi.com, aimgroup.eu, symposiacongressi.com, effetti.it, biomedia.net, sbc.org.br, sbem.org.br, sbgg.org.br, scc.org.co, jsts.gr.jp, kongreara.com (later in the session), acoi.it (503), gestionale.lcfcongress.com (502), whleague.org.

## Leads for the next pass

1. **Japan is the richest seam.** The Igaku-Shoin calendar has 1,613 meetings; 580 carry an official URL. ~90 of those were left because the official page is a site root only, renders by script, or names a venue without a city (e.g. 京王プラザホテル, ウインクあいち, シェーンバッハ・サボー, knowledgeキャピタル). 1,033 entries have no URL: the big groups are 日本皮膚科学会 地方会/支部学術大会 (≈25), 日本耳鼻咽喉科頭頸部外科学会 地方部会 (≈15), 日本ペインクリニック学会 支部 (5), 日本消化器病学会 支部. Estimates still open: `jorl-tokyo-2027-expected` (calendar: 128th meeting 26 May 2027, Ishikawa Ongakudo, Kanazawa), `jda-annual-meeting` (126th JDA 3 Jun 2027, Pacifico Yokohama), `jsts-yokohama-2027-expected` (STROKE 2027 18–20 Mar, Tokyo International Forum, on congre.co.jp/stroke2027 — needs an official-domains entry once jsts.gr.jp is reachable and shown to link it).
2. **Turkey:** dates without cities on organiser pages: TPD 63. Ulusal Psikiyatri Kongresi 13–17 Oct 2027 and Klinik Eğitim Sempozyumu 22–25 Apr (estimate `national-psychiatry-congress-2027`), THD 53. Ulusal Hematoloji Kongresi 9–14 Nov 2027 (estimate `national-hematology-congress-thd-2027`), Akdeniz Hematoloji 26–28 Mar, FEMECOG 75° CMOG 10–13 Nov 2027 (Mexico, estimate). Root-only sites: Toraks 2027 (estimate), Mezoterapi, Obezite, Rinoloji, Metabolik Sendrom, HSDK, Duygudurum, TRASD, Kemik Eklem, Kan Transfüzyon. TND calendar (noroloji.org.tr/etkinlikler) lists 2027 events whose detail pages are empty. Motto.tc/2027 lists more (TJOV regional meetings, 36. Çocuk ve Ergen Psikiyatri Kongresi, UJOK 2027, Hematoonkogenetik) whose own sites gave no dated page yet.
3. **India:** IMSCON 2027 Patna 19–21 Feb (estimate `imscon-hyderabad-2027-expected`) and CRITICARE 2027 (Agra per aggregators; estimate says Mumbai) only on site roots/brochure PDFs.
4. **Brazil/SBP:** sbp.com.br lists 2027 national SBP congresses (Pednorte, Pneumologia Pediátrica, Infectologia Pediátrica, Adolescência, CAPCO, Endocrinologia Pediátrica, Perinatologia) without cities or detail pages. SIMASP 2027 (24–27 Feb) page states only pre-congress and lab dates.
5. **Spain:** SEC agenda done; similar iCagenda agendas should be tried on other societies when their hosts are reachable (SEMI, SEOM, SEDAR failed at the proxy). Congresos on neo.emma.events need the exact slug (e.g. SEMES2027, SEAP2027, NEUMOMADRID2027).
