# Itinerary build, round 4: review r3 fixes 1–10

Internal. Engineering note for the PM. Branch `feature/itinerary`, on top of the review at 9064a8e (`docs/pm/itinerary-review-r3.md`). Slice 3 has not started.

Before the fixes I merged `origin/data-combined` (37fd320): the dedupe data, the `listing` tag and the seed changes. Git resolved it with no conflicts, so both sides are kept.

## The fixes

| # | Fix | Where | Check |
|---|---|---|---|
| 1 | The `N to check` badge wraps on the ticket instead of being cut off | `styles.css` `.ticket .card-meta` | e2e `inView(.it-badge)`: right edge inside the viewport at 390 and 360 px; text `1 to check` |
| 2 | The day chip is the trip conference's day. A typed one-day event prints no `Day 1 of 1`. On the same day the conference row comes first | `lib/itinerary.js timeline()`, `app.js rowHtml` | Unit test `r3 fix 2`: a one-day `Faculty dinner` on the third day of a four-day conference gives `Day 3 of 4`, and the rows are conference, then dinner, whatever the ids |
| 3 | Edit keeps a picked zone: the picker opens with the stored zone selected | `editSheet` `picker()` (`data-stored`), `itForm` | e2e: edit `Darwin Hotel Sydney`, add the reference `DH4455`, save without touching the picker. The API then gives `['DH4455', 'Australia/Sydney', 0]` (reference, zone, review) |
| 4 | The picker ends with `Not listed`. Choosing it saves the item with no zone, in review with `Check` | `app.js` picker; `lib/itinerary.js validate()` now flags a stay or event whose place has no zone (`problems.zone`) | e2e: a stay `Halekulani, Honolulu` on the Brisbane trip saves with `startTz null` and `review 1`, and its row shows `Check`. Unit test `r3 fixes 3 and 4 at the model` |
| 5 | The flight's From and To boxes search by town and airport name from two characters, and a choice fills the code | `lib/itinerary.js searchAirports()`, now also behind `/api/airports`; the form's list uses it | e2e: `Sydney` offers `SYD`; `sunshine` offers only `MCY`. `Atlantis` gives `Unknown airport`. A town not chosen from the list gives `Choose an airport from the list`. Both block the save. Unit test: the app and `/api/airports` give the same answers for four searches |
| 6 | Tap targets of 44 px or more | `.it-seg a`, the trip page's `.btn.sm` and `.chip.sm`, `Add venue` | e2e at 390 px measures `Itinerary` and `Plan & costs`, `Set transport`, `Google Maps` and `Apple Maps`, `Directions`, `Add venue`, and every sheet button including `Move`; all are 44 px or taller |
| 7 | `Pick dates` is visible on Plan & costs without a sideways scroll | `.tplan .mt-chips` wraps | e2e `inView([data-act=tpick])` at 390 and 360 px |
| 8 | Removing a trip removes its bookings, after a confirm that names the count | `app.js` `rmtrip` | e2e: the dialog reads exactly `Remove this trip and its 6 bookings? Receipts stay, unlinked.`, and afterwards `GET /api/itinerary?trip=<id>` returns `[]` |
| 9 | Each message is tied to its input | `inp()` and `timed()`: `aria-describedby="<id>-e"`; `say()` sets `aria-invalid="true"` and the reset clears it; the zone picker points at the form message | e2e: after `Arrives before it leaves`, `#f_end` has `aria-invalid="true"` and a `aria-describedby` that includes `f_end-e`; once fixed, the attribute is gone; every input in the sheet has `aria-describedby` |
| 10 | This note | | |

More on fix 8:
- Signed-out (local) bookings for the trip are removed too.
- If a delete fails, the trip is kept and the doctor is told: `Can’t connect. Trip kept; try again`.
- Signed out with server bookings: `Sign in to remove its bookings`.

From the notes, taken because they were cheap:
- The day mark now sits straight after the time: `3:55 pm −1 GMT−10`.
- Two date-only rows on one day put the trip's conference first.

## Test runs (final state)

```
NO_PROXY=localhost,127.0.0.1 npm test
# tests 164
# pass 162
# fail 0
# cancelled 0
# skipped 2          (the two Postgres-only tests)
npm exit 0

node tests/run-pg.js   (throwaway Postgres 16 under /var/tmp/pg-itin, port 5433; stopped and deleted afterwards)
# tests 151
# pass 150
# fail 0
# cancelled 0
# skipped 1          (the SQLite-only migration test)
pg exit 0

node tests/e2e/a11y.js
axe violations by impact (route x size): {}
PASS: 0 serious/critical
```

The first `npm test` run of the round failed one test: `client-ready` › `database down: …`, with `fetch failed` while starting its server against an unreachable database. That test does not touch the itinerary. It then passed three times on its own, and the full run above is clean. I noted it as a flake to watch, not a fault in this round.

`NO_PROXY=localhost,127.0.0.1 NODE_PATH=/opt/node-tools/node_modules node tests/e2e/itinerary-trip.js docs/pm/shots/r4`

```
signed out: typed item kept on the device, moved to the account at sign-up
phone 390x844 light: trip page passed, console errors 0, axe serious/critical 0
desktop 1280x900 light: trip page passed, console errors 0, axe serious/critical 0
phone-dark 390x844 dark: trip page passed, console errors 0, axe serious/critical 0
desktop-dark 1280x900 dark: trip page passed, console errors 0, axe serious/critical 0
itinerary-trip: pass · screenshots in docs/pm/shots/r4
```

The screenshots in `docs/pm/shots/r4/` have the same names as in round 3 (deviceScaleFactor 1): 12 views × phone and desktop × light and dark.

## Open points

- `Not listed` stays and events wait in review with `Check`. The detail sheet's reason reads `Check details`. S5 in slice 3 should say why: "Time zone not known".
- The airport list is a native `<datalist>`. Browsers show it differently: Chrome and Android list the matches, and Safari shows them above the keyboard. The code-or-choose rule makes the saved value the same on every browser.
