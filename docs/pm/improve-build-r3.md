# Improve build, round 3

Internal. `feature/improve-3`, from `origin/data-combined` (round 2 live, `f88a9cc`), merged again before the checks (up to
date). Builds "Round 3: the next five" from `docs/pm/improve-review-r2.md`, plus S1 and L3. Nothing under `sw.js` or
`lib/itinerary*`; `app.js` edits are self-contained blocks. Browser checks: `tests/e2e/improve-r3.js` (sections `1 2 3 4 5
s1`); unit checks: `tests/improve-r3.test.js`; the weight gate: `tests/budget.test.js`. Shots: `docs/pm/shots/improve-r3/`
(deviceScaleFactor 1; `phone-`, `desktop-`, `-dark`).

| Item | Commit | What changed |
|---|---|---|
| 1 Weight line | `6cef525` | Home, signed out, Australia & NZ, no trips or saved conferences, draws from the AU/NZ part of the list alone. The rest of the world (206 KB) loads when a page needs it: Discover, a search, "Anywhere", a trip, a saved conference, an account, a conference address (`ensureRest`). Saved ids and trips are checked only against the whole list. The AU/NZ part carries the whole list's counts (server `listCounts`). Gate: `tests/budget.test.js` in `npm test` fails over 400 KB; `perf.js --budget KB,ms` exits 1 over either |
| 2 Compact phone results | `7c0c878` | Phones list results as rows: 72 px poster, status dot with dates and city, name, specialty. With a search or filter on, the phone page keeps only what the list needs above it. List/Grid switch, remembered; desktop keeps the grid |
| 3 Event page, trip card | `1fcaffc` | "Official site" → "Event page": a row whose url is a society home page opens the page its dates were read from (`stats.js eventUrl`, app and server page). Before a trip: Book flights → Book hotel → Add receipt; "Mark attended" from day one. Checklist "To book" until the event ends. "In trips" → "View trip" (conference and course session) |
| 4 CPD by country | `66c8902` | Hour target named only in Australia (50) or when typed in Settings; elsewhere "hrs this year" / "No target set". NZ requirements block for NZ only. Sign-up sets the currency from the country. An entry over 24 hours is asked about once |
| 5 One count; course dates under Courses | `0e21bdd` | Home, Discover and `/about` show the server's counts on the counting day (Sydney and London agree). One course number: Home "Course dates" = Courses footer = catalogue sessions + listed course dates (6,418). Courses lists the listed course dates, one card per course |
| S1 | `636edfb` | A past window says "That's in the past" with "Any time". In the search sheet "Australia & NZ" sits beside "Anywhere": the lit one is what the list shows; the page switch follows |
| L3 | `96ccfd2` | Word endings, capital umlauts, Polish and Czech letters; "in" no longer English. Marked upcoming conferences 828 → 1,013 |
| Fixes from the suites | `e7b71e5` | No retry loop when the rest fails (only Try again asks again); the save heart stays on compact rows. `courses-flow.js` notes why its Discover line is conferences and countries |

## Done-checks

| Item | Done-check | Evidence |
|---|---|---|
| 1 | Under 400 KB cold; a test that fails over budget | `tests/budget.test.js`: `first visit to Home 302 KB of 400` (bundle 141, courses 76, experiences 44, styles 17, AU/NZ list 11, font 11). `perf.js --budget 400,4000`, 5 runs: **286 KB**, first card **2,965 ms**, h1 2,237 ms, `budget … PASS`; round 2 was 489 KB. e2e `[1] Home: the AU/NZ part only, with the whole list's counts`, `Discover brings the rest`, `a conference address outside AU/NZ opens`, `Home on Anywhere asks for the rest` |
| 2 | 390x844: 5+ results visible after a search, each with its specialty | `[2] "cardiology" at 390x844: 6 results in view without scrolling (5 or more), each showing its specialty`; `Grid is remembered across a reload`; desktop keeps the grid. `phone-2-rows-cardiology.png` |
| 3 | Button href has a path whenever `sourceUrl` has one; future trip: no "Missing", no "Mark attended"; "View trip" opens the trip | Unit test over every row (4,000+); `[3] "Event page" opens the event's own page`, `a trip 140+ days away: "Book flights" first; no "Mark attended", no "Missing"`, `"In trips" is now "View trip" and opens that trip`, checklist "To book", server page "Event page". `*-3-trip-card.png`, `*-3-trip-checklist.png` |
| 4 | Target, currency, 24 hours | `[4] AU: "of 50 hrs"; no NZ block`, `NZ: no hour target; the NZ block`, `UK: no hour target; no NZ block`, `an entry of 30 hours is asked about once`, `an NZ GP: currency NZD, no hour target on Home`. `*-4-cpd-uk.png`, `*-4-cpd-24h.png` |
| 5 | Same count on Home, Discover, `/about`; course dates under Courses, one courses number | `[5] Australia/Sydney` and `Europe/London`: `Home, Discover and /about say the same number of conferences` (4,928 ×3); `one course-dates number` (6,418 = 6,418); `"Listed course dates" lists them, one card per course`; `"CAEP AIME Airway": one card with its dates`. `*-5-courses-listed-dates.png` |
| S1 | Past dates; Where and scope one control | `[s1] q=january 2026` and `from=2026-01&to=2026-06`: "That's in the past" with "Any time"; `search sheet: "Australia & NZ" lit with the switch on; "Anywhere" switches it off and the count follows` (277 → 4,100). `*-s1-past.png`, `*-s1-where.png` |
| L3 | Under 10 foreign rows in a 60-row sample of shown rows from non-English countries; 0 wrong in the hidden sample | My samples (fixed seeds): 60 newly marked rows, 60 not English; 60 shown rows from non-English-speaking countries, 8 in another language (round 2's sample: 27). Unit: the PM's seven misses caught; 0 rows marked in AU/NZ or English-speaking countries; 0 with an international title |

## Checks (merged, final code)

| Check | Result |
|---|---|
| `npm test` | `# tests 270` · `# pass 268` · `# fail 0` · `# skipped 2`; budget, validator, experiences, itinerary gates pass |
| Postgres 16, throwaway cluster `/var/tmp/pg-imp3` :5439, deleted | `# tests 257` · `# pass 256` · `# fail 0` · `# skipped 1` |
| `tests/e2e/improve-r3.js` (scratch shots) | `PASS: 118 checks` (4 sizes and themes: 0 console errors, no sideways scroll, axe serious/critical 0) |
| `tests/e2e/improve-r2.js` (scratch shots) | `PASS: 262 checks` |
| `tests/e2e/improve-r1.js` (scratch shots) | `PASS: 97 checks` |
| `tests/e2e/itinerary-trip.js` | pass, 4 runs |
| `tests/e2e/a11y.js` | `{}` · `PASS: 0 serious/critical` |
| `tests/e2e/client-ready.js` | passed (it failed once before the heart came back to rows) |
| `tests/e2e/courses-flow.js` | ok (phone, desktop, static fallback) |
| `tests/e2e/perf.js --budget 400,4000`, 5 runs | 286 KB · first card 2,965 ms · h1 2,237 ms · PASS |
| Vercel preview | see the report |

## Notes

- A doctor who goes to Discover still downloads the rest of the world there (the weight moved, it did not vanish).
- Course-session sheets: "View trip" replaced "In trips"; the course page's session rows too.
- Not done: Settings in sections (15), no browser pop-ups (16), tap targets (23), S6/S7 (desks).

## Go-live conditions (docs/pm/improve-review-r3.md G1, G2), `e9cb262`

`origin/data-combined` merged (`9d61fc8`: the offline worker, slice 7, and the decisions log), clean. `/about` now counts
course dates as Home and Courses do (6,418: catalogue sessions plus listed dates). `perf.js` judges the budget rule with
the worker's bytes counted: `--budget 400,4000,2500` (Gate A, which also fails on any rest-of-world request from the page
or the worker) and `--budget-b 600` (Gate B, Home then Discover). `budget.test.js` (no worker) is at 385.

| Check (merged, worker on) | Result |
|---|---|
| Gate A, Home cold, 5 runs (median) | **297 KB** (worker 11 KB in 8 requests) · first card **3,049 ms** · h1 **2,311 ms** · rest-of-world requests **0** · PASS |
| Gate B, Home then Discover, 5 runs (median) | **503 KB** (Home 297 + Discover 206) · PASS |
| Second visit | 3 KB · first card 309 ms |
| `npm test` | `# tests 275` · `# pass 273` · `# fail 0` · `# skipped 2`; budget 303 KB of 385 |
| Postgres 16, throwaway `/var/tmp/pg-imp3b`, deleted | `# tests 262` · `# pass 261` · `# fail 0` · `# skipped 1` |
| `tests/e2e/offline.js` | `offline chromium: pass` · `offline webkit: pass` |
| `improve-r3.js` / `improve-r2.js` / `improve-r1.js` (scratch shots) | PASS 118 (item 5 now also reads `/about`'s course dates) / PASS 262 / PASS 97 |
| `itinerary-trip.js`, `courses-flow.js`, `client-ready.js` | pass, ok, passed |
| `a11y.js` | `{}` · PASS 0 serious/critical |
