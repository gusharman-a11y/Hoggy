# Itinerary build, round 14: slice 7 (Offline)

Internal. Engineering note for the PM. Branch `feature/itinerary`, after the r12 fixes (round note r13) and the merge of `data-combined` 5d075c9 (the `includeFiles` fix). Spec: section 7, B9, U10 and risk Q10.

## What was built

| Part | Where | What it does |
|---|---|---|
| Service worker | `lib/sw.js` (new), served at `/sw.js` by `server.js` | The smallest worker that does the job (Q10), described below |
| Kill switch | `/sw-off`, with its script at `/sw-off.js` | Unregisters every worker on the origin and deletes Hoggy's caches. The app stops registering on that browser. `/sw-off?on` turns it back on. Trips and bookings in local storage are not touched |
| Registration | `app.js`, one line on `load` | Registers `/sw.js` with `updateViaCache: 'none'`, then asks for an update on every load. Skipped after `/sw-off`, and when the page is not a secure context |
| Saved copy, read-only | `itLoad` in `app.js` | Offline before the account can be checked, the trip page reads the saved itinerary copy. It was already kept since slice 2. The banner says `Offline · saved copy`. `Add booking`, `Share` and edit controls are disabled, not hidden. `Share` now shows in this state too, disabled |

### The worker

- **Its version** is a hash of `index.html` as served, which names the bundle and the stylesheet by their content hashes. Every deploy therefore changes `/sw.js`. The new worker caches the new shell, deletes the old one and takes over.
- **What it answers:**

| Request | How |
|---|---|
| The app page (`/`) | Network first with a 4-second limit, then the cached copy |
| `/bundle.js?v=`, `/styles.css?v=`, fonts, icons, the manifest | From the cache. Their URLs change when their contents do |
| `GET /api/conferences` (the list and the full rows) | Network first; the last answer is kept for offline. This is public listing data only |
| `/data/airports.json`, `/data/place-tz.json` | Network first; the last copy is kept |

- **Never cached:** every other `/api` request, so private data stays out of Cache Storage; the app's own saved copy covers offline reading. `/t/` share links, the server pages, admin and `/sw-off` are not touched.
- **Vercel:** the worker is a server route built from `lib/sw.js`, which `lib/**` already ships. `includeFiles` is unchanged and keeps the 163-character form from 5d075c9.

## Tests

| Test | Checks |
|---|---|
| `slice 7: /sw.js is built from the shell…` | Covers the following: |
| | The shell list and its version, which changes with the bundle hash. |
| | The worker run in a sandbox: what it answers, and that it never answers private `/api`, `/t/`, `/sw-off`, the unhashed files or `data/conferences.js`. |
| | `/sw.js` is served `no-cache` and precaches the bundle the page loads. |
| | `/sw-off` has no inline script under the CSP, and its script leaves trips and bookings alone. |
| `slice 7: the app registers…` | Registration and the kill-switch flag; the saved copy marked stale (banner, disabled controls) |
| `tests/e2e/offline.js` (new, Playwright, 390×844) | The three steps below |

The three steps in `tests/e2e/offline.js`:

1. **Offline.** Load once and go offline, then reload. The trip page renders all times and zones (`7:05 am AEDT`, `8:35 am AEST`, `9:15 am AEST`), the hotel address, the three references and the conference. The banner shows, `Add booking` and `Share` are disabled, and axe finds nothing.
2. **Deploy.** The server restarts with a changed `app.js`. The first load installs the new worker. The second load runs the new code, and only the new shell is in the cache. Offline, the page still opens with the new code.
3. **Kill switch.** `/sw-off` unregisters the worker and deletes the caches, and the app does not register it again. Trips and the saved copy stay. Offline, nothing answers. `/sw-off?on` brings the worker back.

The run fails on any page error, or on a console error while online.

## Runs

| Run | Result |
|---|---|
| `npm test` | 249 tests: 247 pass, 0 fail, 2 skipped (Postgres). One earlier run had a `fetch failed` in `receipts.test.js` under load. That test passes on its own, and the full suite passed when run again |
| Postgres suite (throwaway PG 16, `/var/tmp/pg-itin13b`, deleted) | 236 tests: 235 pass, 1 skipped |
| e2e: `offline`, `itinerary-trip`, `a11y`, `snap-flow`, `hospital-flow`, `mail-hidden`, `courses-flow` | All pass. a11y: 0 serious/critical |
| Vercel preview of a077212 | **READY**. `/sw.js` served from the root, `no-cache`, with the page's bundle and stylesheet in its shell. The previews of 6a96d8b, f236d8f and a495f78 had failed on the `includeFiles` length; 5d075c9 is merged and keeps the 163-character form |
| First load (`tools/itinerary-weight.js`) | The itinerary adds 33.3 KB gzipped, within the 40 KB budget |

The hostile gate was not re-run: no reader file changed since r13, when it passed.

Screenshot: `docs/pm/shots/r14/r14-offline-trip-phone.png`.

## Open points

1. **Two banners offline.** The app's own `Offline. Changes sync when you’re back.` shows above the trip's `Offline · saved copy`. The first is older, app-wide wording. Should the trip page hide it, or should it read differently?
2. **Only what was seen online is kept.** The worker keeps the conference list and the airport tables once they have been fetched online. A trip page never opened online still opens offline from the saved copy. Its zone labels need the tables, which the first trip page visit fetches.
3. **The calendar check** (r13) still waits for Angus.
