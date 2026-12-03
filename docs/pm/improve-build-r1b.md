# Improve build, round 1b

Internal. Fixes F1 to F11 from `docs/pm/improve-review-r1.md` (commit `18a5549`), on `feature/improve-1`. All eleven are
in, the gating four first. Shots: `docs/pm/shots/improve-r1b/` (deviceScaleFactor 1; `phone-` 390x844, `desktop-` 1280x900).

| Fix | Commit | What changed |
|---|---|---|
| F1 merge | `3ede50e` | `origin/data-combined` merged (`31f121c`: itinerary slice 2, data rounds). `knownRoute` keeps slice 2's `trips/<id>` and `trips/<id>/plan` and reads the route through `curHash`; `AFTER` keeps slice 2's `trips()` and `home()`, with the `DATA.ready` guard on the experiences fetch; `PUBLIC` lists `lib/search.js` and `lib/itinerary.js`; both the asset-hash and the `itinData` blocks kept. `lib/itinerary.js` is in the bundle. Merged again before this note: already up to date (`data-combined` has not moved since; slice 3 is still on `feature/itinerary`) |
| F2 page error | `6006939` | Root cause: two route changes inside one 220 ms cross-fade started a second view transition; the browser skipped the first and its promises rejected with nobody listening. `motion.js swap()` now runs one transition at a time: a second change is drawn at once inside the running one (`render()` reads the address when it runs, so both draw the same page). A transition skipped because the tab is hidden is ignored; any other rejection is re-thrown, so it still surfaces |
| F3 instant sheet | `6006939` | A tapped conference draws at once from the list row; the dates quote, source link, blurb and Official site fill in when `?ids=` answers ("Loading details…" until then). If it fails: "Can't load details · Try again", never "Checked —" or an empty quote. Try again refetches |
| F4 first card | `6006939` | The list comes in two parts, asked for together at start-up: the AU/NZ rows (11 KB) and the rest (no row twice). Home (scope Australia & NZ, no trips to check) draws its shelves from the first part. The bundle drops comments that stand on their own lines (19 KB brotli; the acorn token stream of the bundle is identical before and after). The list parts get quality-11 brotli in the background 2 s after start-up |
| F5 to F7 search | `6703c3a` | Everyday specialty words (anaesthetics, derm, psych, paeds, obs, gynae, O&G, haem, rheum, geri, ortho, ophthal, eyes, ICU, ED, GP, ENT) score as the specialty; apostrophes ignored (womens = women's = women’s), O&G = O & G; courses with more upcoming sessions in the doctor's country first on an equal match; "ALS2" answers to ALS; als, der, die, und and other common foreign words match a name only as a capital acronym |
| F8 New Zealand | `bd11cd6` | Signed out, the time zone stands in for country and state (`stats.js tzHome`): Auckland and Chatham = New Zealand, Perth = WA, Brisbane = QLD and so on; unknown names no state. Shelves, course place, search ranking and the school-holiday shelf follow it |
| F9 Back | `bd11cd6` | The bare site address is a page (scroll held on Back); Forward into a conference just closed reopens it on its own entry; `#/conference/<id>` with capitals or a query opens it |
| F10 Back | `bd11cd6` | The filter sheet, the search sheet and sign-in add a same-address history entry: Back closes them and stays on the page; X, Escape, the scrim and Show results go back the same way |
| F11 tests | `6006939`, last commit | `improve-r1.js` takes a screenshot folder (nothing tracked is written over); "APLS Brisbane" waits for the course catalogue; item 6 covers F2, F3, F8, F9, F10 |

## Checks on the final commit

| Check | Result |
|---|---|
| `NO_PROXY=localhost,127.0.0.1 npm test` | `# pass 192` · `# fail 0`; validator, experiences and itinerary score steps pass |
| Postgres 16, throwaway cluster under `/var/tmp/pg-imp` on :5436, deleted afterwards | `tests/run-pg.js` 4 runs: 179 of 181 pass each, 1 skipped, and 1 `fetch failed` per run in a different file each time (`courses`, `client-ready`, `hoggy`, `reviews`, `pg`). Each of those files alone passes. Serial (`node --test --test-concurrency=1`, same database): `# tests 181` · `# pass 180` · `# fail 0` · `# skipped 1`. A server that is not up within 5 to 8 s while three test files start servers at once on 4 cores (the B40 flake). Startup time to /healthz is unchanged against `data-combined` (643 to 743 ms vs 621 to 847 ms) |
| `tests/e2e/improve-r1.js docs/pm/shots/improve-r1b` | `PASS: 97 checks` (items 1 to 6, both sizes, 0 console errors, no sideways scroll). Earlier full runs into a scratch folder: PASS 82 (before the F8 to F10 lines), PASS 97; `git status` clean after each |
| `tests/e2e/itinerary-trip.js` | pass at phone, desktop, phone-dark, desktop-dark: console errors 0, axe serious/critical 0 |
| `tests/e2e/client-ready.js` | 5 runs in 5 pass (`exit 0` each), also 5 in 5 after the F2 fix alone |
| `tests/e2e/a11y.js` | `{}` · `PASS: 0 serious/critical` |
| F2 e2e line | `F2: 10 cold loads of Home (and two quick route changes each): 0 page errors`, phone and desktop |
| F3 e2e lines | sheet open in 35 ms (phone) and 41 ms (desktop) with `?ids=` held 3 s, timed in the page from the tap; aborted: "Can't load details" shown, no "Checked —", no empty quote; Try again refetches and fills (`phone-6-sheet-loading.png`, `phone-6-sheet-failed.png`) |
| F5 to F7 | `tests/search.test.js`: each everyday word's top 10 are that specialty, AU/NZ first; "anaesthetics" 209 rows; womens = women's = women’s; AU "ALS": ALS1, ALS2 first; NZ: CORE Advanced, CORE Immediate first; no German "als" |
| F8 | e2e: Auckland, first shelf `NZ,AU,…` (its one NZ row first), no "NSW" on the page (`phone-6-home-auckland.png`); Perth: "Near WA school holidays"; `tests/local.test.js` for the zone map |
| F9 | e2e: no hash, Home at 480 px, open, Back: 480 px; Back, Forward, Back, Back: history length 4 before and after Forward, ends on the bare address; both odd addresses open ANZCA ASM |
| F10 | e2e (phone): filter sheet, search sheet, sign-in: Back closes each on Discover, a second Back goes to Home |

## Item 3: `tests/e2e/perf.js`, merged build

390x844, slow 4G (562.5 ms latency, 1.47 Mbps) and 4x CPU, local server, 5 runs:

| Run | h1 | First card | Cold KB | Second visit KB |
|---|---|---|---|---|
| 1 | 2,358 | 3,141 | 467 | 4 |
| 2 | 2,268 | 3,136 | 449 | 4 |
| 3 | 2,269 | 3,178 | 449 | 4 |
| 4 | 2,258 | 3,039 | 449 | 4 |
| 5 | 2,246 | 3,055 | 449 | 4 |
| **Median** | **2,268** | **3,136** | **449** | **4** |

Targets: every run under 4,000 ms and median under 3,800 for the first card; h1 under 2,500; cold under 500 KB; repeat
under 50 KB. All met. The list is fetched once, as two parts (`listParts: 2`, no row in both). Before 1b on the merged
build: h1 2,418, first card 4,291 (review: 2,320 / 4,122). Not measured: the live site (needs a deploy; then
`node tests/e2e/perf.js https://hoggy.vercel.app`).

## Notes

- `server.js` builds `/bundle.js` from the scripts in `index.html` and drops only comments that stand on their own lines
  after a line that ends code; `tests/load.test.js` checks a template literal with comment-looking lines is untouched and
  the bundle still parses. The token-identity check used acorn from `/opt/node-tools` once; it is not a dependency.
- A new script in `index.html` must be in `PUBLIC` to be bundled (unchanged rule). When slice 3 lands, `itin-doors.js` loads
  on demand and is not in `index.html`, so it is not bundled; if it is added to `index.html` it must join `PUBLIC`.
- Not done from the review's findings table (outside F1 to F11): "cardiology" with the Melbourne city filter still says
  "No conferences match" (the fallback covers typed words only).
