# Itinerary build, round 15: review r14 fixes (slice 7, Offline)

Internal. Engineering note for the PM, for the r14b re-check. Branch `feature/itinerary`, after merging `origin/data-combined` (improve round 2). Review: `docs/pm/itinerary-review-r14.md`.

## The fixes

| # | Fix | Where | Test |
|---|---|---|---|
| **1** | **The saved copy shows whenever the account cannot be confirmed**: when `/api/me` fails, or has not answered within 4 s. The `Offline · saved copy` banner shows and the actions are disabled. When the answer arrives, live data replaces the copy, the banner goes and the actions come back. The copy shows only to the device's last signed-in doctor (it is removed at sign-out) | `app.js`: `boot0` starts a 4-second timer; `itLoad` reads the copy on `meFailed` or `meSlow`. `lib/sw.js`: the conference lists and tables are network first with a 4-second limit, so a held connection does not hold the page | `tests/e2e/offline.js` in **Chromium and WebKit**, with the server taken away by a proxy (not the offline switch). See "The e2e journey" below |
| **2** | **The shell cache is written at install only, as one piece** | `lib/sw.js`: a navigation never stores `/`; offline it gets the page cached at install, with its own bundle. Hashed files and icons are read from the shell and never written later. The install fetches the page and every file; it writes nothing unless all arrive and the page names this worker's bundle, otherwise it fails and is tried again | Unit test, `r14 fixes 2 and 5`: no `put` into the shell cache outside `install`; offline the page is the installed one; a page naming another bundle, or one missing file, writes nothing. e2e step 4 |
| **3** | **`HOGGY_SW=off`, a switch on our side** | `server.js` and `lib/sw.js`: `/sw.js` becomes a worker with no fetch handler that deletes every `hoggy-*` cache and unregisters. The page carries `<meta name="hoggy-sw" content="off">`, so the app registers nothing and removes any worker and caches it finds. **Runbook:** `docs/pm/runbook.md` (new), next to `/sw-off` | Unit test, `r14 fix 3`: the worker run in a sandbox; the server with and without the variable; the runbook entry. e2e step 7: after one load, no worker and no `hoggy-*` cache, in both browsers |
| **4** | **`improve-r1.js` items 3 and 6** | Routes moved from the page to the browser context, with `PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS=1`, so held and failed requests reach the worker's requests. **Service workers are not blocked**, as the review asks. `improve-r2.js` section N4 needed the same change | `improve-r1.js`: **97 of 97** (F8 passes after improve round 2). `improve-r2.js`: **262 checks pass** |
| 5 | **No second download** | The install takes the hashed files (bundle, CSS, font, icons, manifest) from the browser's cache (`cache: 'force-cache'`; their URLs are content hashes). Only `/` is fetched fresh. `perf.js` now counts the worker's requests and bytes, and how often the bundle reached the server | e2e step 1: the server is asked for the bundle once, in both browsers. Unit test: the cache mode of each install fetch. `perf.js` figures below |
| 6 | **One banner on the trip page** | `netBanner()` returns nothing on a trip page that shows its own `Offline · saved copy`. Other pages keep theirs | e2e: exactly one `.net-banner`, reading `Offline · saved copy`, in every offline state and in both browsers |
| 7 | **The data cache is bounded and cleared** | `lib/sw.js`: at most 50 `?ids=` rows, oldest out first; the two lists are kept apart. `app.js`: sign-out deletes the `?ids=` entries | Unit test, `r14 fix 7`: 60 opened, 50 kept, the ten oldest gone. e2e step 5: a row opened before sign-out is gone after it |
| 8 | **`offline.js` runs in WebKit too** | `tests/e2e/offline.js`, rewritten (below) | Passes in Chromium and WebKit 26.6 |
| 9 | F8 | Improve track | Passes now: `improve-r1.js` 97/97 |
| 10 | This note | | |

### The e2e journey (`tests/e2e/offline.js`)

The browser reaches Hoggy through a small proxy on `http://localhost`. The proxy can drop every connection (server down), hold every `/api` request open, drop chosen files, and count what reaches the server, including the worker's requests. Each browser uses a persistent profile, as a phone's browser does (see note 1 below).

1. **First visit:** the bundle reaches the server once.
2. **Server down, browser "online":** reload the trip page. It shows:
   - every booking and time;
   - the hotel address;
   - all three references;
   - one banner;
   - `Add booking` and `Share` disabled.

   axe finds nothing. Chromium then repeats this with its offline switch.
3. **`/api` held:**
   - the same within 5 s (measured, including the reload);
   - released: the banner goes and `Add booking` is enabled.
4. **A deploy whose bundle and `/sw.js` never arrive, then server down:**
   - the previous build draws, whole;
   - then the deploy arrives: the new code runs on the second load, only its shell is cached, and offline shows the new code.
5. **Sign-out:**
   - a conference row opened earlier is gone from the cache;
   - with the server down, and with it held, the trip page shows no bookings.
6. **`/sw-off` and `/sw-off?on`:** as before.
7. **`HOGGY_SW=off`:** after one load, no worker and no caches.

The journey fails on any page error, or on a console error while Hoggy can be reached.

Screenshots: `docs/pm/shots/r15/r15-offline-chromium.png`, `r15-offline-webkit.png`.

## First visit, with the worker's bytes

`perf.js --gzip`, 5 runs, slow 4G with 4x CPU slowdown, local server:

| | r14 (PM, worker not counted) | Now (worker counted) |
|---|---|---|
| h1 | 2,318 ms | 2,359 ms |
| First card | 3,090 ms | 3,149 ms |
| First visit on the wire | 540 KB, plus 165 KB by the worker that was not counted | **556 KB in all**: the worker's share is 10 KB in 8 requests (`/`, icons, manifest, the lists) |
| Bundle requests that reached the server | 2 | **1** |
| Second visit | 2 KB, h1 161 ms | 4 KB, h1 156 ms, first card 372 ms |

The itinerary's first-load cost (`tools/itinerary-weight.js`) is 33.7 KB gzipped, within the 40 KB budget.

## Runs

| Run | Result |
|---|---|
| `npm test` | 267 tests: 265 pass, 0 fail, 2 skipped (Postgres) |
| Postgres suite (throwaway PG 16, `/var/tmp/pg-itin15`, deleted) | 254 tests: 253 pass, 1 skipped |
| `tests/e2e/offline.js` | Pass in Chromium and in WebKit |
| `tests/e2e/improve-r1.js` | PASS: 97 checks |
| `tests/e2e/improve-r2.js` | PASS: 262 checks |
| `tests/e2e/perf.js --gzip --runs 5` | As in the table above |
| `itinerary-trip`, `snap-flow`, `hospital-flow`, `mail-hidden`, `client-ready` | Pass |
| `tests/e2e/a11y.js` | PASS: 0 serious/critical |
| `tests/e2e/courses-flow.js` | **Fails**, and not from this slice (note 2) |
| Hostile gate | Not run: no reader file changed |

## Notes

1. **WebKit and the second download.** In a Playwright incognito-style WebKit context, the worker cannot see the page's cache, so it fetched the bundle again. In a persistent profile, as on a phone, the bundle reaches the server once. `offline.js` uses persistent profiles for both browsers.
2. **`courses-flow.js` fails on improve round 2's copy** (57f19c2, item 8). The Discover line now reads `4,928 conferences · 896 course dates · 84 countries`, and the test still expects `… conferences · … countries`. The improve track should change the test's expectation; I did not edit their test.
3. **New in `app.js`:**
   - the 4-second timer and its flags;
   - the one-banner rule;
   - the server off switch at registration;
   - the sign-out cache clear.

   It stays small, for the engineer on the improve branch.
4. **`HOGGY_SW` is not set anywhere.** Setting it is a production decision; the runbook names who makes it.
