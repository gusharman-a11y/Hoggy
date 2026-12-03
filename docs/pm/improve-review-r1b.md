# Improve review, round 1b

Internal. PM re-review of `feature/improve-1` at `830fd99` (fixes F1 to F11 from `docs/pm/improve-review-r1.md`),
1 to 3 Dec 2026. Build note: `docs/pm/improve-build-r1b.md`.

## Verdict

**Go live.** F1 to F11 are confirmed. Nothing found that should hold it.

One step first: `data-combined` has moved 14 commits since the branch merged it (`31f121c` → `fbbfc24`, data and
research notes only: 6 files, no app code). It merges clean. Merge it, run `npm test` and `itinerary-trip.js` once more,
ship, then run `node tests/e2e/perf.js https://hoggy.vercel.app` and add the live numbers to the build note.

## What was run

Fresh pull, `npm ci`, at `830fd99`.

| Check | Result |
|---|---|
| Merge with `origin/data-combined` (`fbbfc24`) | Clean (`git merge-tree`), 14 commits behind, data and docs only |
| `npm test` | 194 tests, 192 pass, 0 fail, 2 skipped. Validator and experiences steps pass |
| Postgres 16, throwaway cluster under `/var/tmp`, deleted | Parallel, 2 runs: 181 tests, 180 pass, 0 fail, 1 skipped, both times. Serial: the same. **No flake seen** |
| `tests/e2e/improve-r1.js` (scratch folder) | PASS 97 checks. `git status` clean afterwards |
| `tests/e2e/itinerary-trip.js` | pass, 4 size and theme runs |
| `tests/e2e/client-ready.js` x5 | 5 of 5, no page error in any log (round 1: 2 of 3 failed) |
| `tests/e2e/a11y.js` | `{}` · PASS 0 serious or critical |
| `tests/e2e/perf.js`, 5 runs, slow 4G + 4x CPU | h1 **2,296 ms** (2,233 to 2,348) · first card **3,029 ms** (3,013 to 3,145) · **449 KB** · repeat visit **4 KB** |

The engineer's numbers hold. Round 1 on the merged build was 2,320 / 4,122 / 458 KB.

## The failing lines, walked again

Phone 390x844, my own scripts, not the build's e2e.

| Fix | Round 1 | Now |
|---|---|---|
| F1 merge | 3 conflicts | Merged. Trip page, `/plan`, reload and Back all work |
| F2 page error | `client-ready` 2 of 3 failed | 5 of 5; 0 console errors in every walk |
| F3 slow line | Dead tap for 3 s; "Checked —" and “” on failure | Sheet opens at once with "Loading details…", fills in when the row arrives. On failure: "Can't load details · Try again" |
| F4 first card | 4,122 ms | 3,029 ms, slowest run 3,145 |
| F5 words | "anaesthetics" 0 conferences | 209 Anaesthesia rows. derm, psych, haem, rheum, geri, paeds, ED, ICU, GP: the specialty, AU first |
| F6 apostrophes | "womens health" fell back to "health" | Same 26 rows with or without. "O&G" and "obs and gynae" 215 rows |
| F7 ALS | German row first; ALS1 and ALS2 seventh | ALS1, ALS2 first, no conference row. NZ doctor: CORE Advanced, CORE Immediate, then ALS1 |
| F8 New Zealand | 12 Australian cards, "Near NSW school holidays" | Auckland and Chatham: NZ row first, "Near NZ school holidays". Perth: "Near WA". London: "Near school holidays" |
| F9 Back | Home scroll lost; Forward added an entry; odd addresses went Home | Scroll held at 485 px from the bare address; history length steady at 4 through Back, Forward, Back, Back; `?x=1` and capitals open the conference |
| F10 sheets | Back with filters open left Discover | Filter sheet, search sheet and sign-in each close on Back and stay on Discover |
| F11 tests | Race and overwritten shots | Passed first time; nothing tracked was touched |

Still fine from round 1: all 16 audit queries, script injection in the query or address (nothing runs), bundled-list
fallback when the API fails, trips surviving a reload, 12 to 21 ms a search.

## The three questions

| Question | Decision |
|---|---|
| The Postgres "fetch failed" flake | **Does not block.** I could not reproduce it in two parallel runs and one serial run. Every file passes alone, a serial run is clean, and start-up time is the same as `data-combined`. It is test servers starting at once, not the product. Keep it on B40: start the servers one at a time or wait longer for `/healthz` |
| "cardiology" + the Melbourne place filter | **Does not block.** It was a note in round 1, not a numbered fix, and the page offers "Clear filters". It now reads "0 results · 3 courses" and the three are German cardiology courses, which is wrong under a Melbourne filter. Next round (N1) |
| Anything else | Three small things below. None blocks |

## Next round (not blockers)

| # | Item | Done-check |
|---|---|---|
| N1 | A place filter with no match: say "None in Melbourne" and offer "Cardiology anywhere". Courses obey the place filter too | `#/discover?q=cardiology&city=Melbourne` shows the offer; no course outside Melbourne is listed |
| N2 | Auckland, signed out: the first shelf is 1 NZ card then 11 Australian. The shelf picks the 12 soonest, then reorders. Pick home-country rows first (up to 6), then fill | Auckland time zone: at least 4 NZ cards lead the first shelf when 4 confirmed NZ rows exist |
| N3 | After choosing a place in the search sheet and reloading, the first Back shows the same search without the place; the next Back leaves Discover | One Back leaves Discover after a reload |
| N4 | With no list at all (API and bundled file both fail) Trips is a bare heading | "Can't load. Try again" with a button |
| N5 | A tab left open keeps its list until reloaded (accepted in round 1) | Revalidate on focus after 10 minutes |

Then the backlog carries on at item 6 (the doctor's college and home airport): an NZ GP still sees "RACGP · 50 h".

## Round record

Round improve-1b, 3 Dec 2026, F1 to F11 claimed, all confirmed. Gates: scope ✔, automated ✔, journeys ✔.
North-star UX evidence to add after the live perf run. No decision needed from Angus.
