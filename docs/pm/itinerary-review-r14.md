# Itinerary review, round 14: slice 7 (Offline)

Internal. PM review under Angus's delegation. 5 Dec 2026. Branch `feature/itinerary` at c268186 (slice 7 is a077212). Spec: `docs/pm/itinerary-spec.md`. Engineer's note: `docs/pm/itinerary-build-r14.md`.

**Verdict: fail, on two faults. Slice 7 does not go live yet. Slice 8 may start now.**

Most of the slice is sound, and the parts I was most worried about hold:

- **Nothing private is cached.** I found no name, email, reference, seat, address, trip id or session in any Cache Storage entry.
- **A new deploy is picked up on the first real load**, in Chromium and in WebKit.
- **The kill switch works from a blank page.**
- **One doctor never sees another's bookings offline.**
- **First load is no slower** than before the slice.

The two faults that stop it:

1. **The saved copy shows only when the browser itself says it is offline.** Connected but unable to reach Hoggy (in-flight or hotel wifi before sign-in, a dead signal, the server down), the trip page shows the trip with no bookings, no banner and a live `Add booking`. To the doctor the bookings look lost. If the server does not answer at all, the page stays empty.
2. **A half-finished update can leave the offline copy blank.** The worker stores each newly fetched page in the shell cache without the bundle that page asks for. A load that gets the new page but not the new bundle leaves a cached page pointing at a file the cache does not hold.

A third matter is about the tests, not the product: **`improve-r1.js` no longer passes** (items 3 and 6), and the round note does not list it or `perf.js` as run.

Fixes 1 to 4 need a short PM re-check (r14b) before go-live, because a service worker that is wrong is hard to take back. The rest are accepted on a green `npm test`.

## How this was checked

- Read `lib/sw.js`, the generated `/sw.js`, the registration and the saved-copy code in `app.js`, and `tests/e2e/offline.js`.
- Ran my own probes against a local server at `http://localhost`, where the worker registers (`/var/tmp/pm-probes/sw.js`, `wk.js`, `down.js`, `rowfail.js`, `dbl.js`). A "deploy" is the engineer's method: the same files with `app.js` changed, on the same port.
- Ran the same probes in **WebKit 26.6** under Playwright.
- Fetched the c268186 preview through Vercel's fetch tool.
- Ran the suites, every browser journey, a11y, `improve-r1.js` and `perf.js` at head and at 5d075c9 (the commit before the slice), on the same machine.
- **Not done:**
  - **A real iPhone.** WebKit under Playwright is not Safari on a phone: no Home Screen app, no storage eviction, no real airplane mode. See decision 5.
  - **A browser against the preview.** It sits behind Vercel sign-in, so I checked its files and headers only.
  - **Playwright's offline switch in WebKit.** It fails the navigation before the worker is asked. I stopped the server instead, which is the more honest test anyway.
  - **The hostile-file gate.** No reader file changed this round.

### Runs (at c268186)

```
npm test                         249 tests, 247 pass, 0 fail, 2 skipped        exit 0
Postgres suite (throwaway PG 16) 236 tests, 235 pass, 0 fail, 1 skipped        exit 0
tests/e2e/offline.js             offline: pass
tests/e2e/itinerary-trip.js      pass at all four sizes, 0 console errors, axe serious/critical 0
snap-flow, hospital-flow, mail-hidden, courses-flow, client-ready               pass
tests/e2e/a11y.js                PASS: 0 serious/critical in 3 runs of 4; 1 run timed out (below)
tests/e2e/improve-r1.js          FAIL: item 3 and item 6, then stops at line 233  (5d075c9: 2 fail, both F8)
tests/e2e/perf.js --gzip, 5 runs h1 2,318 ms, first card 3,090 ms (slowest 3,363), 540 KB, repeat visit 2 KB
          same at 5d075c9        h1 2,334 ms, first card 3,130 ms (slowest 3,160), 540 KB, repeat visit 4 KB
```

Both suites passed first time. The Postgres instance is stopped and deleted.

- **a11y.** One run of four timed out waiting 15 s for Home's `Make a trip of it` shelf. Three reruns passed and my own probe of that step drew the shelf every time. The machine was shared at the time. I am treating it as a flake, not a finding.
- **improve-r1.** See "What fails", 3.
- **perf.** First card is under 4.0 s in every run and unchanged by the slice. A second visit is faster (h1 161 ms against 709 ms). `perf.js` does not count what the worker downloads, see fix 5.

### The preview (c268186)

| Check | Result |
|---|---|
| `/sw.js` | 200 at the root, `cache-control: no-cache`, version `dd17a2a1d5058eef` |
| Precache list | `/`, `/bundle.js?v=…`, `/styles.css?v=…`, the font, two icons, the manifest: 7 entries, none private |
| `/sw-off`, `/sw-off.js` | Served |
| `/healthz` | `{"ok":true,"db":"sqlite","conferences":5981,"reader":"worker"}` |
| Headers | The site's CSP on every answer. `script-src 'self'` governs the worker |

## Done-check and spec lines

| Line | Result | Evidence |
|---|---|---|
| Slice 7: load once, go offline, reload: the trip page shows all times, addresses and references | **Pass with the browser offline. Fail when it is connected but cannot reach Hoggy** | Offline: 8 rows, times, zones, address, references, 0 page errors. Server stopped: 3 rows (the conference days only), no flight |
| Slice 7: a new deploy replaces the shell on the second load | **Pass, and sooner** | New code runs on the first real load after the deploy. Two deploys back to back, then offline at once: runs the newest |
| Slice 7: `/sw-off` unregisters | **Pass** | From a blank page: registrations 0, caches empty, trips kept. Stays off until `/sw-off?on` |
| B9: read-only offline | **Pass offline. Fail when the server cannot be reached** | Offline: `Add booking` disabled. Server stopped: enabled |
| U10: open the trip in airplane mode | **Pass in the emulator**, not checked on a phone | Decision 5 |
| Spec line 139: banner `Offline · saved copy`, controls disabled not hidden | **Pass offline**, with a second banner above it | Decision 2 |
| Q10: smallest worker, versioned shell, network-first `/api`, kill switch | **Pass but for the shell write** | Fix 2 |

### What I probed, and what came back

| Probe | Result |
|---|---|
| **Every Cache Storage entry after signed-in use of every page** | Shell cache: the 7 precache entries. `hoggy-data-v1`: the two conference lists, `/api/conferences?ids=<the trip's conference>`, `/data/airports.json`, `/data/place-tz.json`. **No private value in any entry.** No entry for `/api/me`, `/api/itinerary`, `/api/state` or `/t/` |
| **Sign out, then offline** | Itinerary keys are gone from the device. The previous doctor's bookings do not show |
| **Two accounts on one browser** | The second doctor sees her own flight offline, never the first doctor's. No cache entry holds either doctor's name, email or references |
| **Deploy while a tab is open** | In-page navigation keeps working on the old code, 0 page errors. The next load runs the new code and the old shell cache is deleted |
| **Several deploys** | Never an older build than the newest fetched, online or offline |
| **A failed fetch mid-update** | **Fails.** Fix 2 |
| **A broken deploy (the bundle throws)** | Blank page, as any broken deploy gives. `/sw-off` works from it. With no kill switch, the next good deploy loads on its first online visit |
| **A broken deploy, then no connection** | The broken shell is the offline copy until the next good deploy. Accepted (decision 6) |
| **Server down, device online** | The shell, Home and Discover load from the cache. **The trip page loses its bookings.** Fix 1 |
| **Home, Discover, search, a conference page online** | As before. A held row request still opens the sheet in 127 ms with `Loading details`. A failed one still shows `Can’t load details · Try again`, and `Try again` works. A row seen before now shows from the cache when the request fails |
| **WebKit 26.6** | Registers, controls the page, caches the same entries. Server stopped: Home (20 cards) and Discover (277 results) load from the worker. A deploy is picked up on the first load. `/sw-off` and `/sw-off?on` work. The trip page fails the same way as in Chromium (fix 1) |

## What fails

### 1. The trip page when Hoggy cannot be reached but the browser thinks it is online

`itLoad()` reads the saved copy only when `NET.offline || NET.meFailed` is already true. Signed-in state is not known until `/api/me` answers, so the first draw of the trip page reads nothing. When `/api/me` then fails, nothing reads the saved copy again.

| Case | Booking rows | Banner | `Add booking` |
|---|---|---|---|
| Online | 4, with QF 504 | none | enabled |
| Browser offline | 4, with QF 504 | `Offline · saved copy` | disabled |
| Server refuses connections, after 8 s, and after leaving the page and coming back | **3, no flight** | **none** | **enabled** |
| `/api` requests never answer, after 25 s | **0: the page is a heading and the footer** | **none** | not drawn |

Same in Chromium and WebKit. Screenshot: `/var/tmp/pm-shots/pm/r14-api-hangs.png`.

This is the common way to be offline with a trip to read: wifi that needs a sign-in, or a phone holding one bar. Before this slice the page could not be reloaded in that state, so the doctor saw a browser error. Now they see their trip with the bookings missing, which is worse. `api()` has no time limit, so a connection that hangs is never treated as failed.

### 2. The shell cache is not updated as one piece

`networkFirst()` writes every good answer for `/` into the current shell cache. The bundle is written only at install. So:

1. A new deploy goes out. The old worker is still in charge.
2. The doctor loads Hoggy on a poor connection. The new page arrives and the old worker stores it over the old page. The new bundle does not arrive, and neither does the new worker.
3. The doctor goes offline. The cache gives the new page, which asks for `/bundle.js?v=<new>`. The cache holds only the old bundle. **Blank page**, though a complete old shell was there a minute before.

In my run, with the bundle and the worker update blocked on the first load after a deploy, the page offline was blank and asked for the new bundle. My run had both shell caches present at that moment, so the measurement alone is suggestive. The code is the proof: one cache, two writers, no pairing. Back online it recovers within two loads.

### 3. `improve-r1.js` fails, and was not run

| Check | At c268186 | Cause |
|---|---|---|
| Item 3: Home draws skeleton shelves before the list arrives | Fail, 0 placeholders | The test holds the list back with `page.route`. The worker now makes that request, and `page.route` does not see a worker's requests |
| Item 6, F3: the sheet opens in 300 ms with the row held 3 s | Fail (the row is not held) | Same |
| Item 6, F3: a failed row request shows `Can’t load details` | Times out at line 233, and the run stops there | Same |

**The product is right.** I repeated all three with routing that does reach the worker (`context.route` with `PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS=1`) and each behaves as before. With service workers blocked, the script passes 95 of 97.

The other 2 are **F8** (Auckland, signed out: the first shelf starts with NZ rows). It fails the same way at 5d075c9, so it is not from this slice. It still needs fixing (fix 9).

The round note lists seven journeys as run. `improve-r1.js` and `perf.js` are not among them. A slice that puts a worker in front of Home, Discover and search has to run both.

### 4. The first visit downloads the shell twice

The install step fetches every precache entry with `cache: 'reload'`, which skips the browser's own cache. On a first visit the page fetches the shell, then the worker fetches it all again:

| File | By the page | By the worker |
|---|---|---|
| `/bundle.js?v=…` | 136,598 B | 136,598 B |
| `/styles.css?v=…` | 16,663 B | 16,663 B |
| font | 10,728 B | 10,728 B |
| `/` | 1,037 B | 1,037 B |

**165 KB more on the wire on a first visit**, about 30% on top of the 540 KB that `perf.js` reports. `perf.js` cannot see it, which is why the weight looks unchanged. First card is not delayed, because the worker installs after `load`. The hashed files cannot be stale, so only `/` needs the fresh fetch.

### 5. Smaller points

- **Two banners** on the trip page offline: `Offline. Changes sync when you’re back.` above `Offline · saved copy`. The first is untrue on this page, where nothing can be changed. Decision 2.
- **`hoggy-data-v1` only grows.** Each conference opened adds a `?ids=` entry. Nothing removes them, and they stay after sign-out. They are public data, so this is tidiness and storage, not privacy. But they do show the next person on the device which conferences were opened.
- **The kill switch needs the doctor to type an address.** No doctor will. We need a switch on our side (fix 3).
- **A first visit caches the shell but not the lists.** The worker takes control after the lists are fetched. A doctor who visits once and goes offline gets Home with no conferences. The trip page is not affected, since its copy is saved by the page. Accepted (decision 4).

## Required fixes

Each has a test. 1 to 4 block go-live and get a PM re-check.

| # | Fix | Test |
|---|---|---|
| **1** | **The saved copy shows whenever the account cannot be confirmed**, not only when the browser says offline: when `/api/me` fails, and when it has not answered within 4 s. Banner `Offline · saved copy`, controls disabled. When the answer does arrive, the live data replaces the copy and the controls come back. The copy shows only to the device's last signed-in doctor, as now | Playwright, in Chromium and WebKit, with the **server stopped** (not the offline switch): reload the trip page: every booking row, times, address and references; the banner; `Add booking` disabled. With `/api` held open: the same within 5 s. Release it: the banner goes and `Add booking` is enabled. After sign-out: no bookings in either case |
| **2** | **The shell cache is written only at install.** A navigation never stores `/`. Offline, the page served is always the one cached with its own bundle | Playwright: deploy B over A with B's bundle and `/sw.js` blocked; load once; go offline; reload: build A draws, not a blank page. Unit test on the generated worker: no `put` into the shell cache outside `install` |
| **3** | **A switch on our side.** With `HOGGY_SW=off` set, `/sw.js` serves a worker that unregisters itself and deletes every `hoggy-*` cache, and the page does not register one. Written into the runbook next to `/sw-off` | Test: with the variable set, `/sw.js` has no fetch handler and unregisters; a browser that had the worker has none, and no caches, after one load |
| **4** | **Every journey passes with the worker on.** `improve-r1.js` items 3 and 6 route their held and failed requests where the worker's requests are seen, or check the same behaviour another way. Do not block service workers in those tests: they are the proof that Home and Discover still behave. The round note lists `improve-r1.js` and `perf.js` with their figures | `improve-r1.js` exits 0 but for F8 until fix 9 lands |
| 5 | **No second download.** Precache the hashed files (bundle, CSS, font, icons) from the browser's cache. Keep the fresh fetch for `/` only | Playwright with worker requests counted: on a first visit the server is asked for `/bundle.js?v=…` once. `perf.js` counts worker traffic |
| 6 | **One banner on the trip page** (decision 2) | Playwright offline: the trip page has `Offline · saved copy` and no other offline banner. Other pages keep theirs |
| 7 | **The data cache is bounded and cleared.** At sign-out, delete the `?ids=` entries. Keep at most 50 of them, oldest out first | Test: open 60 conferences: 50 entries. Sign out: none |
| 8 | **`offline.js` runs in WebKit too**, with the server stopped where the offline switch does not work | The journey passes in both browsers |
| 9 | **F8** fails before and after this slice. Fix it or correct the test, in the improve track, before slice 9's live check | `improve-r1.js`: 97 of 97 |
| 10 | **Round note** for the above, with the first-visit bytes including the worker's | |

## Decisions

| # | Question | Decision |
|---|---|---|
| 1 | A single-word name with no title shows `Trip` with `Full name` off | **Accept.** One word may be a surname, and we cannot tell. `Trip` gives nothing away. It follows the r12 rule: when the first name is uncertain, say `Trip` |
| 2 | Two offline banners on the trip page | **One.** The trip page shows `Offline · saved copy` only, as spec line 139 says. The general banner stays on the other pages |
| 3 | When to show the saved copy | **Whenever the account cannot be confirmed**: the request failed, or no answer in 4 s. Offline is what the doctor experiences, not what the browser reports. Read-only until the server answers |
| 4 | Only what was seen online is kept | **Accept for this slice.** The trip page keeps its own copy, and that is the promise in B9. Slice 9: a line on the trip page before travel, `Open this trip once before you fly`, shown only when the saved copy is older than the last change |
| 5 | iPhone | **Angus checks on his own phone before slice 9 closes. It does not block this slice.** Three things: the trip opens in airplane mode from Safari; the same from the Home Screen icon; and, **not verified by me**, Safari is documented to delete a site's stored data after seven days without a visit unless the site is on the Home Screen. If that holds, a doctor who last opened Hoggy ten days before flying has no saved copy. Slice 9 then needs a prompt to add Hoggy to the Home Screen or to open the trip before flying |
| 6 | A broken deploy followed by no connection leaves the broken shell as the offline copy | **Accept.** Any broken deploy is blank until the next one. Fix 3 and the next good deploy both clear it. Guarding against our own bad bundle inside the page is more machinery than the risk is worth |
| 7 | Go-live and slice 8 | **Slice 7 goes live after fixes 1 to 4 pass a PM re-check (r14b).** Fixes 5 to 8 before or with it, on a green `npm test`. **Slice 8 may start now**: it does not touch the worker |

## Slice 9 list (added this round)

- `Open this trip once before you fly`, and the Home Screen prompt if Angus's iPhone check shows the seven-day deletion.
- Cold first visit is 540 KB against the improve backlog's 500 KB line, before and after this slice. Account for it in slice 9's performance numbers, with the worker's bytes counted.
- Angus's iPhone check (decision 5), with the calendar-app check from r12.

Recommended reviewer: Angus, on his return.
