# Data global-17 (1 Dec 2026): AU/NZ estimates, missing AU/NZ meetings, Pacific and South-East Asia

Branch `data-global-17` (from `data-combined` 1a2a8db). Files changed:

- `data/shards/global-17.json`: 13 new rows, all with evidence: 11 AU/NZ, 1 Singapore, 1 Indonesia (Bali).
- `data/shards/provenance-global-17.json`: 7 AU/NZ rows confirmed or corrected from the organiser's page.
- `data/shards/fix-global-17.json`: names and blurbs of 3 corrected estimates (the old blurbs said "dates expected; not yet announced").
- `tools/official-domains.json`: 2 entries (ranzcr.com event pages for the ANZSNR 2027 ASM and the RANZCR NZ ASM 2027).
- The rebuilt `data/conferences.js` and this file.

Not touched: `tools/merge-shards.js`, `server.js`, `app.js`, `lib/`, `data/courses`. No row was removed or downgraded.

## How pages were read

- `tools/courses/http.js` (`makeClient`), with `NODE_USE_ENV_PROXY=1`: robots.txt for `*` and the Claude/Anthropic agent names, Crawl-delay obeyed, at least 3.3 s between requests to one host, one request at a time per host, its default generic User-Agent, https only. A request that had not finished within 90 s was dropped (asm.asohns.org.au). Bot challenges, 401/403, robots refusals and failed connections were logged and the host skipped; nothing was retried with another User-Agent.
- Every `datesQuote` is cut from the whitespace-collapsed visible text of the cited page as read on 2026-12-01 (UTC), and the build script checked each quote and the row's city against that day's copy of the page, then ran `tools/evidence.js` on the result. `verifiedOn` = 2026-12-01.
- Duplicates: the build refused an existing id or merge name key, and listed rows on the same day and city (only APSAD/PHAA Food Futures beside the ALLG November meeting, which are different meetings). Each candidate was also searched by name in `data/conferences.js` first; most society meetings found on the pages were already there (CSANZ, RANZCP, ANZCA ACE, RANZCR branch meetings, PSANZ, ANZSGM, ARA 2027/2028, ASPS, AGES, ANZGOG, ANZSCTS Aotearoa, SPAM 2027, EMS and AMPED overseas meetings, NHAM 2027, PHA Midyear 2027).
- Course check: `validate-data` reports `rows matching a course session: 0`. None of the new rows is a single course run, so no `listing: "course"` fix was needed (the SMART workshop, ANZAN EEG course, CICM courses and RACP courses seen on the way were left alone).
- Pin for New Plymouth: Wikidata Q212984 (-39.0578, 174.0742), read from the en.wikipedia.org article's `wgCoordinates`. Other pins come from existing rows or `tools/city-coords.json`.

## Numbers

Upcoming rows (ending on or after 2026-12-01), with the brief's `node -e` command:

| | before | after |
|---|---|---|
| Upcoming rows | 5178 | 5191 |
| with evidence (`datesSourceUrl`) | 4004 | 4022 |
| AU/NZ upcoming | 268 | 279 |
| AU/NZ estimated | 84 | 81 |

## AU/NZ rows confirmed or corrected (`provenance-global-17.json`)

| Row | Was | Now | Page |
|---|---|---|---|
| `anzscts-asm-2027` | 3–6 Nov 2027, **Gold Coast, AU** (confirmed, wrong city) | 3–6 Nov 2027, **Queenstown, NZ** (QT Queenstown) | anzscts.org/events/anzscts-asm-2027/ |
| `ascept-asm-2027` | 30 Nov–3 Dec 2027, **Melbourne** (confirmed, wrong city) | same dates, **Gold Coast** | ascept.org/future-meetings/ |
| `hgsa-asm` | estimate 8–11 Aug 2027, Sydney | **7–10 Aug 2027, Adelaide** (HGSA 50th ASM) | hgsa.org.au events list |
| `allg-asm-2027` | estimate 3–5 Jun 2027, Melbourne | **4–7 May 2027, Sydney** (ALLG Scientific Meeting) | allg.org.au meetings page |
| `skin-cancer-college-conference-2027` | estimate 20–22 Aug 2027, Brisbane | **25–27 Jun 2027, Brisbane** (The Star; Australasian Skin Cancer Congress) | skincancercollege.org/conference |
| `anzsnr-asm-2027` | legacy (dates on the congress home page only) | confirmed 18–20 Mar 2027, Pullman East Melbourne | RANZCR's event page |
| `ranzcr-nz-asm-2027` | legacy (home page only) | confirmed 13–15 Aug 2027, Auckland | RANZCR's event page |

## New rows (`global-17.json`)

| Row | Dates | Where | Page |
|---|---|---|---|
| RANZCR ASM 2029 | 18–20 Oct 2029 | Adelaide Convention & Exhibition Centre | ranzcr.com annual scientific meetings page |
| ARA ASM 2029 | 28 Apr–1 May 2029 | Perth Convention and Exhibition Centre | rheumatology.org.au ASM 2028 and 2029 page |
| SPUMS ASM 2028 (diving and hyperbaric medicine) | 26–31 Mar 2028 | Manly, Sydney | spums.au event page |
| NZOA Registrar Paper Day 2027 | 1 Apr 2027 | New Plymouth Hospital | nzoa.org.nz post |
| National Cancer Survivorship Conference 2027 (COSA) | 25–26 Feb 2027 | Adelaide Convention Centre | conference site venue page |
| AACG Dysmorphology and Trainee Summer Meeting 2027 | 25–27 Feb 2027 | Hobart | hgsa.org.au events list |
| ALLG Scientific Meeting, November 2027 | 9–12 Nov 2027 | Melbourne | allg.org.au meetings page |
| RANZCP Tasmania Branch Intellectual Disability & Mental Health Symposium | 20 Mar 2027 | RACV Hobart Hotel | ranzcp.org event page |
| ANZAAG Symposium 2027 (airway, ANZCA) | 10–12 Sep 2027 | QT Canberra | anzca.edu.au event page |
| ANZCA Obstetric Anaesthesia SIG Meeting 2027 | 20–22 Aug 2027 | Sofitel Melbourne on Collins | anzca.edu.au event page |
| FPM Spring Meeting 2027 | 10–12 Sep 2027 | Sydney | anzca.edu.au event page |
| 10th IFSO-APC Meeting & 11th OBES Congress 2027 | 31 Mar–2 Apr 2027 | Singapore (NUS University Cultural Centre) | ifsoapc2027.com welcome message |
| APCN & AM InaSN 2027 (Asian Pacific Congress of Nephrology) | 9–11 Dec 2027 | Bali (BICC, Nusa Dua) | apcnbali2027.com overview |

All In-person; CPD hours, fees and attendance left at 0 (not copied).

## Sources checked

- Every upcoming AU/NZ estimate and legacy row (106 rows, 80 distinct URLs): the row's URL, then the event or listing subpage it linked to.
- College and society pages: RACP events list (with event details), RACGP, ACRRM, ACEM, ANZCA (events and sitemap), CICM course list, RANZCP (all five pages of upcoming events and the sitemap), RANZCR (events pages 1–3, ASM page, event sitemap), RACDS, CSANZ, ANZSN future events, ESA, ADS, ARA, ANZAN, MOGA, COSA, HSANZ, ASOHNS, ASPS (events and sitemap), NZOA, NZSA events, ANZSGM, ANZCHOG, ANZUP, TROG, PSANZ, PCA, ANZSVS, ASUM, ACSEP, SMA, SPUMS, ACTM, NZRA, RNZCUC, BCT, ANZMUSC, ANZSRS, Epilepsy Society, AGES, ANZSCTS (events and sitemap), APSAD, AAG, AACB, ACIPC, PSNZ, ASI, HGSA, ALLG.
- Pacific and South-East Asia: the 34 URLs behind the 54 SEA/Pacific estimates, EMS and AMPED conference listings (already in the data), APCN 2027, IFSO-APC 2027, SHBC, AMS, NHAM (MyLIVE 2027 shows its dates only in script).

## Blocked or failing hosts (skipped, not bypassed)

- **robots.txt refuses:** anzba.org.au, www.anzsnm.org.au, www.menopause.org.au, www.fertilitysociety.com.au, www.anzics.org, www.ranzcog.edu.au, www.asaps.org.au, www.diabetessociety.com.au/events/list/, en.wikipedia.org/api.
- **Bot challenge or 403:** www.rcpa.edu.au, www.surgeons.org (RACS ASC, Founders' Centenary), www.hospice.org.nz, www.awma.com.au, www.anzhpba.com, asm-anzchog.com, www.apacrs.org, www.philippinemedicalassociation.org.
- **HTTP 520:** www.ruralhealth.org.au, www.hisa.org.au, www.allergy.org.au/conferences.
- **Connection failed at the session proxy:** australianpainsociety.org, congress.iffsreproduction.org, www.themhs.org, www.usanz.org.au, www.agitg.org.au, ranzco.edu, adpha.au, www.aoa.org.au (worked in earlier waves), www.neurosurgeons.org.au, www.thoracic.org.au, tsanz.com.au/meetings/, www.ascia.org.au, www.apsth.org.au, www.anzhncs.org, www.pmagroup.co.nz, www.nzma.org.nz, www.strokesociety.com.au, www.ahdma.org.au, www.anzsps.org.au, www.achamonline.org.au.
- **No answer within 90 s (crawl-delay or hang):** asm.asohns.org.au.
- **Dates drawn by script only:** acrrm.org.au events, members.anzca.edu.au event list, sleep.org.au events, malaysianheart.org highlight pages, anzos.com/2027-asm.

## Leads for the next pass

1. **Dates only on a site root** (the rule keeps these as they are): ASA NSC 2027 is in **Kyoto, 22–25 Sep 2027** (asansc.com.au home page; the `asa-nsc-2027` estimate says Brisbane, Oct), with NSC 2028 in Fiji and NSC 2029 in Townsville (asa.org.au, no dates). ANZOS 2027 is **13–16 Oct 2027, Rydges Melbourne** (anzos.com home page; the estimate says 20–22 Oct, Sydney). BreastSurgANZ's International Breast Cancer Conference is 9–11 Sep 2027 (home page; the estimate says April, Sydney). ACTM's 10th Southern Cross Travel and Tropical Medicine Conference, 10–12 Sep 2027, UTS Sydney (tropmed.org home page). AAAH Youth Health 2027 (5–7 May, QT Gold Coast) and Lorne Proteins 2027 (7–11 Feb) are legacy rows whose dates are only on home pages.
2. **PHAA:** the PHAA conference calendar gives the Australian Public Health Conference 2027 as 22–24 Sep 2027, Darwin. That is already the row `australian-public-health-conference-2027`, so the estimate `phaa-population-health-congress` (Adelaide, 6 Sep 2027) looks like a duplicate. Provenance for `phaa*` ids is treated as weak by merge-shards, so it was left alone; it needs a decision (fix with `remove`).
3. **Not run by the page's owner:** APCEC 2027 (Australasian Paediatric and Congenital Echocardiography Conference, 2–3 Apr 2027, Harry Perkins Institute, Perth) is CSANZ-endorsed; Update in Paediatric Emergencies (9–11 Apr 2027, Peppers Noosa) is by Colloquium Conferences; the Improving Diagnosis Symposium (14 Dec 2026, Monash Clayton) is Monash's (blocked). Find the organisers' own pages.
4. **Missing detail:** SPUMS ASM 2027 (16–22 May 2027, "Philippines", no city); ASUM Conference 2027 (Melbourne, November, no dates); ASI 2027 (29 Nov–3 Dec, "QLD", no city; ASI 2028 29 Nov–1 Dec "SA"); SSA 38th ASM 2027 (Adelaide Convention Centre, AGM 3 Apr 2027, no ASM page); NZRA ASM 2027 and ARRM 2027 (news items with no text yet); IAGG World Congress 2029 Sydney (ANZSGM news, no dates).
5. **Other organisers to read:** National Amyloidosis Congress (14–15 May 2027, Brisbane), NOSA ASM (19–20 Aug 2027, Adelaide), PaCCSC & CST Research Forum (23–24 Feb 2027, ICC Sydney), Asian Society of Transplantation congress (14–17 Dec 2027, Pattaya), NHAM MyLIVE 2027 (22–24 Jul 2027, KLCC).
6. Retry the hosts that failed at the proxy, especially aoa.org.au, usanz.org.au, agitg.org.au, ranzco.edu, thoracic.org.au and allergy.org.au.
