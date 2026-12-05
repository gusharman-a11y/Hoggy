# Improve review, round 3

Internal. PM review of `feature/improve-3` at `140de06` (round 3's five, S1, L3), 5 Dec 2026.
Build note: `docs/pm/improve-build-r3.md`. Itinerary slice 7 (the offline worker) went live on `data-combined` while this
was in review, so the branch is judged twice: as built, and merged with the worker.

## Verdict

**Go live, on two conditions.**

1. **Merge `origin/data-combined` (`61b0be1`, 7 commits ahead, the worker included) and measure again with the worker on.**
   It merges clean. On my trial merge (not pushed) everything held: see "Merged with the worker" below. The engineer
   repeats it on the real merge and records the numbers.
2. **One line on `/about`.** It still says "896 course dates" while Home and Courses say 6,418. Item 5's claim is one
   course number everywhere.

Nothing else blocks. The lazy load never shows a half-empty Discover.

| Item | Result |
|---|---|
| 1 Weight line | **Pass.** 286 KB and first card 3,031 ms, with a gate that fails the build |
| 2 Compact phone rows | **Pass.** 6 in view, specialty on each |
| 3 Event page, trip card | **Pass** |
| 4 CPD by country | **Pass** |
| 5 One count, course dates under Courses | **Pass except `/about`** |
| S1 past dates, one Where | **Pass** |
| L3 language | **Pass** (build's sample: 8 of 60 still foreign, was 27; not re-sampled by me) |
| r2c fixes (header contrast, language note) | **Hold**: improve-r2 PASS 262 with no re-read; "cardiology germany" reads "+4 in other languages"; "Deutscher Krebskongress" finds it |

## What was run

| Check | Branch `140de06` | Trial merge with `data-combined` (worker on) |
|---|---|---|
| Merge | 7 behind, **clean** | — |
| `npm test` | 270 tests, 268 pass, 0 fail | 275 tests, 273 pass, 0 fail |
| `tests/budget.test.js` | 303 KB of 400 | 303 KB of 400 (it does not see the worker) |
| Postgres 16, throwaway cluster under `/var/tmp`, deleted | 257 tests, 256 pass, 0 fail, 1 skipped | not run |
| `improve-r3.js` / `improve-r2.js` / `improve-r1.js` | PASS 118 / 262 / 97 | not run |
| `itinerary-trip.js`, `courses-flow.js`, `client-ready.js` | pass, ok, pass | not run |
| `a11y.js` | `{}` · PASS | not run |
| `tests/e2e/offline.js` | not on the branch | **pass**, Chromium and WebKit |
| `perf.js --budget 400,4000`, 5 runs | h1 2,301 ms · first card 3,031 ms · **286 KB** · repeat 3 KB · PASS | h1 2,320 ms · first card 3,038 ms (2,968 to 3,050) · **297 KB, worker 11 KB in 8 requests** · repeat 3 KB, first card 366 ms |
| `git status` after the runs | clean | — |

The engineer's numbers hold. Round 2 was 489 KB.

## Merged with the worker

- First visit to Home: **297 KB in all**. The worker adds 11 KB and does not fetch the rest of the world.
- The worker's data cache takes the list in its two parts as they are used: `part=anz` on Home, `part=rest` once
  Discover has asked for it. Online twice, then offline: Home 20 cards, Discover "277 results".
- One Home visit, then offline: Home has no cards and Discover says "Can't load the list · Try again". This is the
  itinerary review's accepted limit (its decision 4), unchanged by round 3.

## The budget rule

The itinerary PM's r14b rule and round 3's gate measure different journeys. Both stand, as two lines. Worker traffic
counts in both. Pending Angus's confirmation of the 600, as in the decisions log.

| Gate | Journey | Counts | Cap | Now |
|---|---|---|---|---|
| **A. Home** | Cold first visit to Home, signed out, Australia & NZ, until the network is quiet for 2 s | Every byte on the wire: the page's and the worker's | **400 KB** · h1 2.5 s · first card 4.0 s | 297 KB · 2.3 s · 3.0 s |
| **B. Whole app** | The same visit, then Discover | The same, cumulative | **600 KB** (the r14b cap) | about 503 KB (297 + 206 rest of world) |
| Second visit | Home again, same profile | The same | 50 KB | 3 KB |
| Sub-lines | | Code (bundle and styles) 200 KB · worker 15 KB | | 158 KB · 11 KB |

Rules that follow:

1. **Nothing on a first visit to Home fetches the rest of the world**: not the page, not the worker, not an idle
   warm-up. That would put Gate A back at 503 KB. The worker caches what the page asked for and no more.
2. **`perf.js` is the judge, with the worker on.** `--budget 400,4000` is Gate A (the merged `perf.js` already adds the
   worker's bytes). Add a second journey, Home then Discover, for Gate B at 600.
3. **`budget.test.js` stays in `npm test` as the quick check.** It cannot see the worker, so its line drops to 385 KB
   (400 less the worker's 15).
4. **Whichever branch merges second runs both gates on the merged build** and puts the numbers in its note. For round 3
   that is condition 1 above.
5. **When Gate B nears 600, split the rest of the world by region.** Do not raise the line, and do not move bytes back onto Home.

## Walk

390x844 and 1280x900, light and dark; signed out in Sydney, Auckland and London; signed in as EM in Queensland, GP in
Canterbury NZ, GP in the UK. 0 console errors, no sideways scroll, axe 0 on the new rows. Shots: `/var/tmp/pmaudit-shots/r3-*`.

### The lazy load

I held the rest-of-world request for 5 s, and failed it.

| Case | Shown | Verdict |
|---|---|---|
| Home, Sydney | 30 cards from the AU/NZ part. One list request. Counts already whole ("4,928") | ✔ |
| Home → Discover while the rest loads | Skeleton rows and "Loading…", then "277 results". Never a partial list | ✔ not half-empty. See F1 |
| Hero search "ESC Congress" before the rest arrives | "Loading…", then 3 results, ESC Congress first. Never "0 results" | ✔ |
| London (opens on Anywhere) | Skeleton, counts blank, then 3,915 results | ✔ |
| Home, switch to Anywhere while the rest loads | The Australian shelf stays, with no sign of loading, then swaps to US, JP, IT | F2 |
| A doctor with an overseas trip or saved conference | Home is a full skeleton until the rest arrives, then "Next trip · ESC Congress · Milan". Saved and trips intact | ✔ |
| Rest fails | "Can't load the list · Try again". One request, no loop in 5 s. Try again loads it | ✔ |
| `#/conference/esc-congress`, `#/discover?q=…`, a date range | Each asks for the rest and opens correctly | ✔ |

### Counts

| Where | Conferences | Course dates |
|---|---|---|
| Home, Sydney, Auckland, London | 4,928 | 6,418 |
| Discover header | 4,928 | — |
| Courses footer | — | 6,418 |
| `/about` | 4,928 | **896** |

Discover's result count explains itself: "259 results · 7 courses" with "+67 in other languages" under it
(`r3-phone-rows-cardiology.png`). `/about` now says "Shown by default: English or not stated".

### The rest

- **Rows.** 72 px, six fully in view at 390x844, heart 44x44, List/Grid remembered, desktop keeps the grid. The heart sits on top of the 72 px poster and covers most of it (F3).
- **Event page.** ANZCA opens `anzca.edu.au/events-and-courses/2027-anzca-annual-scientific-meeting-(asm)`, not the home page.
- **Trip card.** 146 days out: "Details · Book flights · Remove". No "Mark attended", no "Missing". The sheet says "View trip" and opens `#/trips/<id>`.
- **CPD.** AU: "0 of 50 hrs", types, four themes, no NZ block. NZ: "0 hrs this year · No target set", NZD, the NZ block, six themes. UK: no target, GBP, no block. 30 hours: "30 hours in one entry? Save again to keep it."

## Fixes

**Before go-live**

| # | Fix | Done-check |
|---|---|---|
| G1 | Merge `origin/data-combined`; run both gates with the worker on, plus `offline.js`, `improve-r3.js`, `itinerary-trip.js` | In the build note: Gate A under 400 KB and 4.0 s, Gate B under 600 KB, worker under 15 KB, all three e2e pass |
| G2 | `/about` shows the same course-dates number as Home and Courses | `improve-r3.js` item 5 also reads the course number on `/about` |

**Round 4, small**

| # | Fix |
|---|---|
| F1 | Discover on Australia & NZ with no search draws its list at once from the part already loaded; the rest loads behind it. Today it waits for 206 KB it does not need (about 2 s on slow 4G) |
| F2 | Home → Anywhere while the rest loads: show the shelves as loading, not the Australian ones |
| F3 | Rows: move the heart to the row's right edge so the poster's date shows |
| F4 | `budget.test.js` line to 385; `perf.js` Home-then-Discover journey for Gate B |

## Round 4: the next five

| # | Item | Size |
|---|---|---|
| 1 | **Discover opens at once** (F1, F2, F4): the AU/NZ list straight away, the rest behind it, Gate B in `perf.js` | S |
| 2 | **Account and Settings** (backlog 15, 16): Settings in sections that save on change, change password, no browser `confirm` or `prompt` anywhere | M |
| 3 | **Course pages start where the doctor is** (backlog 18): the doctor's state first, places before waitlists | S |
| 4 | **Shorter forms and bigger targets** (backlog 24, 23): Add receipt at 6 fields then "More", type-ahead certificate picker, show-password, 44 px targets | M |
| 5 | **Small honesty fixes** (backlog 20, 21, 22): "During conference" only when the dates overlap, sign-up saves in one write, `/conferences` and `/courses` index pages, unknown address goes Home | M |

Desks, alongside: tag the remaining course-like rows (S7), curated `lang` for Japan, Germany, France, Spain, Italy,
Brazil, Turkey (L4), the NZ dermatology college (S6).

## Round record

Round improve-3, 5 Dec 2026. Claimed: items 1 to 5, S1, L3. Gates: scope ✔, automated ✔, journeys ✔.
Open for Angus: confirm the 600 KB whole-app cap (decisions log).
