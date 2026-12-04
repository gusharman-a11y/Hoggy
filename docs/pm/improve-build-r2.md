# Improve build, round 2

Internal. `feature/improve-2`, from `data-combined` at `94d6682`, merged again with `origin/data-combined` (itinerary
slice 4 fixes, `tests/_port.js`). The r1b follow-ups N1 to N4 and backlog items 6 to 10. Shots: `docs/pm/shots/improve-r2/`
(deviceScaleFactor 1; `phone-` 390x844, `desktop-` 1280x900, `-dark` for dark). Browser checks: `tests/e2e/improve-r2.js`
(sections n1 n2 n3 n4 6 7 8 9 10); unit checks: `tests/improve-r2.test.js` (now in `npm test`).

| Item | Commit | What changed |
|---|---|---|
| N2 NZ first shelf | `7b2da21` | `stats.js exampleConfs(list, day, n, home)`: the home country's rows first (one per specialty, up to half the row), then the row fills from the whole list. `improve-r1.js` F8 works out from today's list how many NZ rows can lead, so it holds as dates pass |
| N1 place filter | `fb79f33` | Courses obey Discover's place (city, country, region: `courses.js courseInPlace`). No match in the place: "None in Melbourne" and "Cardiology anywhere", which drops the place |
| N3 Back after reload | `99e301d` (+ fix in `509e40e`) | Discover keeps a sheet's history entry marked when it writes the filters into the address; closing the sheet (X, Show results, Back) lands on the page with the chosen filters; after a reload a leftover sheet entry is stepped over |
| N4 Trips, no list | `e1258b5` | A trip whose conference is unknown is not drawn (it threw, leaving a bare heading). "Can't load trips" + Try again, which loads the list and draws the trips. Home skips such a trip |
| 6 College, airport | `a6411b9` | `lib/specialties.js`: all 71 specialties → AU college (NZ where it differs: RNZCGP, NZDS; '' for non-medical fields), state/region → capital and airport. Sign-up sets CPD body, city, airport; signed out says "set your college". Get started: "Check college and home airport" (ticked on Settings save). Old profiles with RACGP for another specialty fixed once |
| 7 Add CPD entry | `17cb005` | "Counts toward" as 44 px checkbox rows (the old boxes took `.field input{width:100%}` and pushed labels off). NZ themes only for a doctor in NZ. AU: Type required (Educational / Reviewing performance / Measuring outcomes); hours by type under the dial; export has a Type column |
| 8 Course dates | `57f19c2`, `1b81d42` | `listing: "course"` rows are course dates: `upcoming()` is conferences only (shelves, trip shelf, Upcoming CPD, tiles, Discover's list). Counts "4,703 conferences · 884 course dates" on Discover, Home's numbers and /about. A search groups course dates: folded into the catalogue course of the same short name ("+4 listed dates") or one card per course ("8 dates"); each opens a sheet of its dates |
| 9 Real dates | `509e40e` | When: Any time · Next 3 months · Next 6 months · This year · Next year, plus From/To month-year selects ("Dec", "Mar 2027"). Overlap with a date window (`stats.js dateWindow/inWindow`). Typed dates become the same window (`lib/search.js dateQuery`). Address: `when`, `from`, `to`; an old `?month=` opens the next such month |
| 10 Conference page | `69f67c5` | Phone poster at 400:320 (no crop). CPD/fee/accreditation rows only with a sourced value; gaps as one line "CPD and fees: organiser ↗". No reviews: "No reviews yet · Write review". "Covered in" hidden while empty; "Suggest a link" beside Report |
| Tests | `3fa9e4d`, last commit | improve-r1/r2 take a free port (`tests/_port.js`); improve-r2 axe re-reads a finding after 1 s (a cross-fade after sign-up read as low contrast once in four runs); improve-r1 item 3 waits for the quote to fill in (the F3 sheet draws first) |

## Done-checks

| Item | Done-check | Evidence |
|---|---|---|
| N2 | Auckland: NZ rows lead the first shelf, robust to dates | `[n2] Auckland: the first shelf starts with 6 NZ cards (all it can have, up to 6)` ×4 (`NZ,NZ,NZ,NZ,NZ,NZ,AU,…`); `local.test.js` "N2 (r2)" over 5 dates to Nov 2027 and a list where every AU row is sooner; `improve-r1.js` F8 pass. `*-n2-home-auckland.png` |
| N1 | `#/discover?q=cardiology&city=Melbourne` shows the offer; no course outside Melbourne | `[n1] … "None in Melbourne" and "Cardiology anywhere"`, `no course outside Melbourne is listed`, `"Cardiology anywhere" drops the place` (51 cards), APLS+Brisbane shown, APLS+Glasgow not. `*-n1-none-in-melbourne.png` |
| N3 | One Back leaves Discover after a reload | `[n3] place in the search sheet, reload: … one Back leaves Discover` (`#/discover?city=Melbourne -> #/home`), also after Show results and after Back closes the sheet |
| N4 | "Can't load. Try again" with a button | `[n4] no list: Trips says "Can't load trips" with Try again`, `Try again loads the list and draws the trip`. `*-n4-trips-no-list.png` |
| 6 | Map over all 71 specialties; sign up EM + QLD → ACEM, "from BNE" | `improve-r2.test.js` item 6 (71 entries, AU and NZ); `[6] sign up EM + QLD: Home shows ACEM`, `the flights link searches "from BNE"`, Settings ACEM/BNE/QLD, NZ GP → RNZCGP/CHC, signed out "set your college". `client-ready.js` now expects "1 of 5 done" and "ACEM · BNE". `*-6-home-em-qld.png`, `*-6-cpd-signed-out.png` |
| 7 | Every label inside the sheet at 390 px; AU no Māori themes, Type required; totals add up | `[7] AU (Sydney): every label fully inside the sheet`, `AU: no Māori themes; Type offers the three kinds`, `Type required`, `totals by type add up to the dial` (11 h = 6 + 1.5 + 3.5), `NZ: six theme rows … 44 px … no Type`. `*-7-cpd-add-au.png`, `*-7-cpd-add-nz.png`, `*-7-cpd-totals-au.png` |
| 8 | Counts computed; "ATLS" shows one course card, not a card per date | `[8] Home: no course date on any shelf …`, `Discover (Australia & NZ / Anywhere): no course date … "4,703 conferences · 884 course dates"`, `"ATLS": the listed dates fold into the ATLS course card; no card per date` (+4 listed dates), `"CAEP AIME Airway": one course card, "8 dates"`; `improve-r2.test.js` item 8. The validator rule is the data side's (6 untagged look-alike rows remain as warnings, not touched). `*-8-search-atls.png`, `*-8-atls-dates.png` |
| 9 | Feb–Apr 2027 = only overlapping rows (unit); "March 2027" = Mar 2027 filter | `improve-r2.test.js` item 9 (both directions over the bundled data); `[9] Feb 2027 to Apr 2027: every card overlaps`, `"March 2027" in search = the Mar 2027 filter` (428 = 428, same ids), `Next 3 months`. `*-9-when-range.png`, `*-9-search-march-2027.png` |
| 10 | At 390 px numeral, coordinates, stamp inside; "check organiser" at most once | `[10] confirmed/estimate: the numeral, coordinates and stamp are inside the poster`, `"check organiser" at most once` (0 and 1), `one "No reviews yet" with Write review; no empty "Covered in"`. `*-10-conference-top.png`, `*-10-conference-end.png` |

## Checks on the final commit (merged)

| Check | Result |
|---|---|
| `NO_PROXY=localhost,127.0.0.1 npm test` | `# tests 233` · `# pass 231` · `# fail 0` · `# skipped 2`; validator, experiences and the itinerary score gates (r5, r5b, r5c, r8) pass |
| Postgres 16, throwaway cluster `/var/tmp/pg-imp2` on :5439, deleted after (`lib/pages.js` changed) | `# tests 220` · `# pass 219` · `# fail 0` · `# skipped 1` |
| `tests/e2e/improve-r2.js` (4 runs: phone, desktop, light, dark) | `PASS: 162 checks`: 0 console errors, no sideways scroll, axe serious/critical 0 in every run |
| `tests/e2e/improve-r1.js <scratch folder>` | `PASS: 97 checks` (`git status` clean) |
| `tests/e2e/itinerary-trip.js` | pass at phone, desktop, phone-dark, desktop-dark: console errors 0, axe serious/critical 0 |
| `tests/e2e/a11y.js` | `{}` · `PASS: 0 serious/critical` |
| `tests/e2e/client-ready.js` | passed |
| `tests/e2e/perf.js`, local server, 5 runs, slow 4G + 4x CPU | median h1 **2,411 ms** · first card **3,208 ms** (runs 3,117 to 3,675) · **477 KB** · list once (2 parts) · second visit **4 KB**. First card under 4.0 s in every run. One h1 run at 2,586 ms (r1b median 2,268) |

## Notes

- Shared files touched: `app.js` (self-contained blocks), `stats.js`, `lib/search.js`, `lib/specialties.js`, `courses.js`,
  `lib/pages.js` (/about count line), `styles.css`, `package.json` (adds `tests/improve-r2.test.js`). Nothing under the
  itinerary (trip page, `lib/itinerary*`, `itin-doors.js`, import API) or `data/`.
- Typed dates leave the text query ("cardiology march 2027" searches "cardiology" within March 2027), so a typed month
  obeys the Australia & NZ switch the same as the filter does; course cards are not date-filtered.
- Not done: the Courses tab does not list course dates (they show through Discover's search); the desktop hero mosaic
  still crops its first tile top and bottom (the done-check is for 390 px; numeral and stamp are inside on desktop too).
