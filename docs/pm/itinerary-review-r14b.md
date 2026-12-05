# Itinerary review, round 14b: slice 7 (Offline), the r14 fixes

Internal. PM re-check under Angus's delegation. 5 Dec 2026. Branch `feature/itinerary` at 5cff019. Review being closed: `docs/pm/itinerary-review-r14.md`. Engineer's note: `docs/pm/itinerary-build-r15.md`. Runbook: `docs/pm/runbook.md`.

**Verdict: pass. Slice 7 may go live.**

All ten r14 fixes are in and hold under my own probes, not only the engineer's tests. Both faults that stopped the slice are gone:

- **Hoggy unreachable while the browser says it is online:** the trip page now shows every booking from the saved copy, one banner, and `Add booking` disabled. Server down: at once. Server silent: after 4 s.
- **A half-finished update:** offline, the previous build draws whole. No blank page.

Nothing required remains. Four small items go to slice 9. The weight line is decided below (decision 1) and needs Angus's nod, because it changes a line the improve track set.

## How this was checked

- Read the new `lib/sw.js`, the generated `/sw.js`, the `app.js` changes (the 4-second timer, the one-banner rule, the off switch, the sign-out clear) and the runbook.
- Re-ran every r14 probe at 5cff019 against a local server: `sw.js`, `down.js`, `wk.js`, `dbl.js` under `/var/tmp/pm-probes/`. Added two: `swoff.js` (the server switch, both engines) and `slow.js` (lists slow to answer).
- Fetched the 5cff019 preview through Vercel's fetch tool (`hoggy-qlm5vyg74-…`, READY).
- Ran the suites and the journeys asked for.
- **Not done:**
  - **A real iPhone.** Still Angus's check (r14 decision 5).
  - **A browser against the preview.** It sits behind Vercel sign-in.
  - **My own "server silent" probe in WebKit.** Playwright's request routing does not hold a request there once the worker is in charge. The engineer's journey does this case in WebKit through a proxy, which is the sounder method, and it passed in my run.

### Runs (at 5cff019)

```
npm test                          267 tests, 265 pass, 0 fail, 2 skipped       exit 0
Postgres suite (throwaway PG 16)  254 tests, 253 pass, 0 fail, 1 skipped       exit 0
tests/e2e/offline.js chromium     offline chromium: pass
tests/e2e/offline.js webkit       offline webkit: pass
tests/e2e/improve-r1.js           PASS: 97 checks
tests/e2e/improve-r2.js           PASS: 262 checks
tests/e2e/itinerary-trip.js       pass at all four sizes, 0 console errors, axe serious/critical 0
tests/e2e/a11y.js                 PASS: 0 serious/critical
tests/e2e/perf.js --gzip, 5 runs  h1 2,336 ms, first card 3,118 ms (slowest 3,180), 556 KB (worker 10 KB),
                                  bundle from the server 1x, second visit 4 KB, first card 443 ms
tests/e2e/courses-flow.js         FAIL, not from this slice (below)
```

Every run passed first time. The Postgres instance is stopped and deleted. My figures match the engineer's.

**`courses-flow.js`** fails on one assertion: it expects `… conferences · … countries` and Discover now reads `4,928 conferences · 896 course dates · 84 countries`. That wording came from improve round 2. It is the test that is out of date. The engineer was right not to edit another track's test, and has passed it on.

### The preview (5cff019)

| Check | Result |
|---|---|
| `/sw.js` | 200, `cache-control: no-cache`, version `7793a3839bce637d`. The new worker: install as one piece, no shell write outside install |
| Precache list | The same 7 public entries |
| `/healthz` | `{"ok":true,"db":"sqlite","conferences":5981,"reader":"worker"}` |
| `HOGGY_SW` | Not set: the worker is on |

## The r14 fixes

| # | Fix | Result | My evidence |
|---|---|---|---|
| **1** | Saved copy whenever the account cannot be confirmed | **Pass** | Table below |
| **2** | Shell written at install only | **Pass** | Deploy with its bundle and worker blocked, then offline: the previous build draws (`deploy-4`, heading and trips). In r14 this was a blank page. Back online: the new build within two loads |
| **3** | `HOGGY_SW=off` | **Pass**, both engines | One load: 0 registrations, shell cache gone. Second load: no caches at all. Trips kept. Variable removed: the worker is back after two loads. 0 page errors |
| **4** | Journeys pass with the worker on | **Pass** | 97 of 97 and 262 of 262. Workers are not blocked in either script. F8 passes too |
| 5 | No second download | **Pass** | Worker's requests for the bundle, CSS and font are served from the browser's cache. `perf.js`: bundle from the server once, worker traffic 10 KB |
| 6 | One banner on the trip page | **Pass** | `["Offline · saved copy"]` in every offline state. Other pages keep `Offline. Changes sync when you’re back.` |
| 7 | Data cache bounded and cleared | **Pass** | Unit test (60 opened, 50 kept) and the journey's sign-out step. Read the code for both |
| 8 | `offline.js` in WebKit | **Pass** | Ran it |
| 9 | F8 | **Pass** | `improve-r1.js` 97 of 97 |
| 10 | Round note | Done | Its numbers match mine |

### Fix 1: the r14 table again

Trip with one flight. Chromium, and WebKit where marked.

| Case | r14 | Now |
|---|---|---|
| Online | 4 rows, no banner, `Add booking` enabled | Same |
| Browser offline | 4 rows, two banners, disabled | 4 rows, **one banner**, disabled |
| Server refuses connections, after 2 s, after 8 s, and after leaving the page and coming back (Chromium and WebKit) | 3 rows, no flight, no banner, enabled | **4 rows with QF 504, `Offline · saved copy`, disabled** |
| `/api` never answers (Chromium) | Heading and footer only, for 25 s | Heading and footer for the first 4 s. **Then 4 rows, the banner, disabled** |
| The same, then the server answers | | Banner gone, `Add booking` enabled |
| Signed out, then either case | No bookings | No bookings |

### The rest of the r14 probes, re-run

| Probe | Result |
|---|---|
| Every Cache Storage entry after signed-in use | The 7 shell entries, the two lists, one `?ids=` row, the two tables. **No private value.** No `/api/me`, `/api/itinerary`, `/api/state` or `/t/` entry |
| Sign out, then offline | The previous doctor's bookings do not show |
| Two accounts on one browser | Each sees only her own flight offline |
| Deploy while a tab is open | In-page navigation keeps working. New code on the next load |
| Two deploys back to back, then offline | Runs the newest |
| Broken deploy | `/sw-off` works from the blank page. The next good deploy loads with no switch |
| WebKit 26.6 | Registers, serves Home and Discover with the server stopped, picks up a deploy on the first load, `/sw-off` and `/sw-off?on` work |
| Lists slow to answer (6 s, past the worker's 4 s limit, nothing in the worker's cache) | Home still draws its 30 cards and Discover its count. The new limit costs nothing visible |

## Decisions

| # | Question | Decision |
|---|---|---|
| **1** | **Does worker traffic count toward the first-visit weight, and what is the cap?** | **It counts. The cap for the merged build is 600 KB, in three parts.** See below. For Angus to confirm |
| 2 | `HOGGY_SW` | Left unset. The worker is on in production. Setting it is Angus's call, as the runbook says |
| 3 | The 4 seconds of heading-only page when the server is silent | **Accept for go-live.** It is the same wait a signed-in doctor had before the slice, and it ends in the bookings. Slice 9 improves it |

### Decision 1: the weight line

**Worker traffic counts.** The doctor's phone pays for every byte, whoever in the browser asked for it. `perf.js` counts it now, and that stays.

**The 500 KB line cannot simply carry over.** It was set on the improve branch, before the itinerary and before offline. Two things were agreed after it:

- the itinerary's own first-load budget of 40 KB gzipped (it uses 33.7 KB);
- a service worker, which must fetch `/` fresh and revalidate what it keeps.

**Where the 556 KB goes** (brotli, as `perf.js` measures):

| Part | KB | Grows with |
|---|---|---|
| Code: page, bundle, CSS, font, worker | about 180 | Features |
| Conference lists (AU/NZ 12, rest of world 250) | 262 | Data, daily |
| Experiences and courses | 113 | Data |

Two thirds of a first visit is data, and the data grows every day. A single total with 4 KB to spare would fail next week for a reason no engineer caused. So the line is split:

| Line | Cap | Now |
|---|---|---|
| **First visit, everything on the wire, worker included** | **600 KB** | 556 KB |
| of which code (page, bundle, CSS, font, `/sw.js`) | 200 KB | about 180 KB |
| of which the worker's own traffic | 15 KB | 10 KB |
| First card, slow 4G with 4x CPU | under 4.0 s, every run (unchanged) | 3.1 s |
| Second visit | under 50 KB (unchanged) | 4 KB |

600 is 500, plus the 40 already granted to the itinerary, plus 15 for the worker, plus 45 of room for data.

**When data reaches the cap, the answer is to fetch less at start-up, not to raise the line again.** The rest-of-world list is 250 KB and Home does not draw from it. Fetching it when Discover or search first needs it, or when the page is idle, would take a first visit to about 300 KB.

## Slice 9 list (added this round)

- **Show the saved copy at once**, marked read-only, while the account check is pending, then swap in live data. Today the doctor on a silent connection looks at a bare heading for 4 s.
- **A server error on the page itself** (a 5xx for `/`) is passed through as it is. Serve the cached shell instead, so the saved copy can show.
- **The Trips list says nothing** when the server is down and the browser is online. Only the trip page has a banner. One line there too.
- **`perf.js` prints the code and data split and fails on the caps** in decision 1, if Angus confirms them. Then defer the rest-of-world list.
- Carried from r14: `Open this trip once before you fly`; Angus's iPhone check, with Safari's seven-day deletion; the calendar-app check.

One note on the runbook, no change needed: after `HOGGY_SW=off`, the worker and the shell cache go on a browser's first online load, and the public list cache on its second.

Recommended reviewer: Angus, on his return.
