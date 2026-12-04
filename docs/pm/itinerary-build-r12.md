# Itinerary build, round 12: slice 6 (Share)

Internal. Engineering note for the PM. Branch `feature/itinerary`, after the r10 fixes (round note r11). Slice 7 has not started.

## What was built

| Part | Where | What it does |
|---|---|---|
| Share links | `lib/itinerary-share.js` (new), `itin_shares` (already in the schema) | Token, options, redaction, the page and its calendar file (details below) |
| Owner API | `GET`/`POST /api/itinerary/shares`, `DELETE /api/itinerary/shares/:id` | One active link per trip. Changing an option or the expiry updates the same link. Only the owner can list, change or revoke; another user's id is 404. 30 new links an hour |
| The shared page (S7) | `/t/<token>` and `/t/<token>.ics` in `server.js` | No session and no cookie. Headers: `private, no-store`, `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`. Rate-limited to 60 a minute per network (/24, or /48 for IPv6) |
| The Share sheet (S6) | `itin-share.js` (new, loaded on demand), a `Share` button on the trip page | Details below |
| Shared links under You (S8) | The same module, a panel on You | Every active link, with views, its expiry and `Turn off` |
| Print | `styles.css` `@media print` | The shared page and the trip page print on A4 without the app's chrome |
| robots | `lib/pages.js` | `Disallow: /t/`. The sitemap never lists `/t/` |

### Share links (`lib/itinerary-share.js`)

- **The token:** 144 random bits (`crypto.randomBytes(18)`), base64url, 24 characters. Only its SHA-256 is stored, and it is never logged.
- **Options**, per decision 7: booking references (off), hotel address (on), full name (off: first name only).
- **Expiry:** 14 days after the trip's last day (the conference end plus the days after it), 7 days, or a date. It is checked on read; there is no cron job.
- **What is filtered out:**
  - references, unless that option is on;
  - the surname, unless that option is on;
  - the stay address and venue address, if that option is off;
  - always: passengers, seats, notes, `agent_ref`, `reg_ref`, items waiting in review, items hidden from the link, cancelled bookings, the personal/work split, and the doctor's email and forwarding address.
  - Only the details listed in `SAFE_DETAILS` pass.
  - Prices and receipts are never in itinerary items.
- **The page** is the trip timeline from `timeline()`, the function the app's trip page uses. It shows the same order, the same local times and zone labels, connectors with directions links, `Add to calendar`, `Updated …` and `Made with Hoggy`. It has no script and loads only the site's own stylesheet.
- **Unknown, malformed, revoked and expired links** get one 404, identical in body and headers.
- **Every answer takes at least 80 ms,** so a miss costs what a hit does.
- **The calendar file** comes from the same `ics()` as the app, with the same redaction.

### The Share sheet (S6, `itin-share.js`)

- **No link yet:** `Create link` with the three options and `Expires`.
- **A link exists:** the URL with `Copy` and `Share…` (`navigator.share`, falling back to copy); `Views · last … · expires …`; `Turn off link`; the options, each of which updates the same link.
- **Below:** `Add to calendar` (the trip's `.ics`, made on the device, the doctor's own references kept), `Print or save PDF`, and a line saying what is never shared.

## Gate 5.4

| Check | Result | Test |
|---|---|---|
| Token: at least 128 bits, URL-safe, only its SHA-256 stored, never in logs | **Pass**: 144 bits | `Gate 5.4: the token…`: the stored row does not hold the token and does hold its hash; the server log does not hold it |
| Unknown, revoked, expired: identical 404 body and headers; revoke takes effect on the next request | **Pass** | `Gate 5.4: unknown, revoked and expired…`: malformed, unknown `.ics`, revoked and expired are compared with the unknown answer, body and headers (less `Date`) |
| Enumeration: 60 a minute per network; a 404 costs what a hit does | **Pass** | The same test: average hit and miss times within 40 ms (both have the 80 ms floor); the limit answers 429 within 70 requests |
| Indexing | **Pass** | Meta robots and `X-Robots-Tag` on both answers; `Disallow: /t/`; the sitemap has no `/t/` |
| Caching and leakage | **Pass** | `private, no-store`, `no-referrer`, no `Set-Cookie`; no `<script>`, no `<img>`, no outside `src`; the only outside URLs are map links (`href`) |
| Content with defaults | **Pass** | The HTML and the `.ics` are checked for every seeded value: the references (flight and stay), the review item and its reference, the hidden item, the surname (both cases), the email, the forwarding address, the seat, a note, and `$` |
| Options: each changes only its own field | **Pass** | `Gate 5.4: each option…`: with references on, the page is identical once the reference fragments are removed; address off removes the address only; full name shows the surname only |
| Ownership | **Pass** | Another doctor lists nothing, cannot revoke (404), and cannot make a link for a trip that is not theirs (404) |
| Account deletion kills links | **Pass** | After `DELETE /api/account`, the link is 404 |
| Escaping | **Pass** | A hotel named `<script>alert(1)</script> Hotel` renders as text on S7 (escaped in the HTML). S2 escaping is in the journey since slice 2. Print uses the same HTML |
| Expiry: 14 days after the trip, checked on read | **Pass** | The default lands on the 20th for a trip ending on the 6th; a link with a past expiry is 404 |

The browser journey (`itinerary-trip.js`, all four viewports):
1. Share opens the sheet with the decision 7 defaults, and Create link shows the URL.
2. A fresh browser with no session opens it: 200, no cookie, `Sam’s trip`, no surname, no references, no script, and the same "7:05 am AEDT Sydney SYD → 7:35 am AEST Brisbane BNE" as the trip page. axe: 0 serious or critical. No console errors.
3. Turning references on shows `Ref Q7XK2M` on the same link.
4. Turn off link gives the 404 page.
5. `itin-share.js` is not in the first load.

### The other done-check lines

- **The printed A4 PDF:** `docs/pm/shots/r12/r12-shared-page-A4.pdf`, from Chromium's print engine with print styles. I checked it by eye: two clean pages, dates as headings, nothing cut. It needs your eye at review.
- **`.ics` into Apple Calendar and Google Calendar:** **not done.** I cannot run either here. Instead, a test reads the shared calendar file back with our own `.ics` reader:
  - the flight comes back at 07:05 to 08:35 local, from UTC instants;
  - the stay is an all-day range with an exclusive end;
  - references appear only when that option is on.
  Real-calendar screenshots need a person with a phone.

## Screenshots (`docs/pm/shots/r12/`)

- `r12-share-sheet-*`: S6 before a link exists;
- `r12-share-link-*`: S6 with the link;
- `r12-shared-page-*`: S7, full page;
- `r12-shared-page-A4.pdf`: the print.

## Runs (final hash)

| Run | Result |
|---|---|
| `NO_PROXY=localhost,127.0.0.1 npm test` (seven score gates) | 239 tests: 237 pass, 0 fail, 2 skipped; exit 0 |
| `tools/itinerary-hostile.js --gate` | 58 inputs, all under 1 s |
| Postgres suite (throwaway PG 16 under `/var/tmp/pg-itin`, stopped and deleted) | 226 tests: 225 pass, 0 fail, 1 skipped |
| e2e `itinerary-trip.js` | Pass at 390×844 and 1280×900, light and dark; 0 console errors; axe serious/critical 0 (S6 and S7 included) |
| `a11y.js` | 0 serious/critical |
| `snap-flow`, `hospital-flow`, `mail-hidden`, `client-ready`, `courses-flow` | Pass |

## Deviations and open points

1. **The link is shown once.** Because only the hash is stored, the server cannot show a link again. The device that made it keeps it (localStorage) for `Copy` and `Share…`. On another device the sheet says so and offers `New link`, which turns the old one off and makes a new one. The spec's S6 assumes the URL can always be shown; this is the cost of "only its SHA-256 is stored".
2. **Cancelled bookings are left off the shared page.** S2 shows them struck through, but a partner reading a cancelled flight as live is the worse mistake.
3. **Typed events are shared,** for example the doctor's own "Hospital tour" at "St Elsewhere". "Hospital data" in 5.4 means the hospital module (allowances, claims, approvals), none of which is in an itinerary. A typed title is the doctor's own words; the `Hide from shared link` switch covers it.
4. **`app.js` changes are small**, because improve-2 is working there:
   - the Share button;
   - the action route and the lazy loader;
   - the You panel and its after-render hook;
   - `confOf` on the bridge.
5. **First-load budget.** `app.js` grew by about 0.6 KB; the sheet itself loads on demand. Please re-measure against the 4.5 KB left at r8.
6. **Updated date.** "Updated" is the latest change to a shared booking. A change to the trip itself (the conference dates) does not move it.
