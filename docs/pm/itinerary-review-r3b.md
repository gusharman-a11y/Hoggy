# Itinerary review, round 3b: fixes 1 to 10 re-walked

Internal. PM re-check under Angus's delegation. 1 Dec 2026. Branch `feature/itinerary` at afadf80. Follows `docs/pm/itinerary-review-r3.md`. Engineer's note: `docs/pm/itinerary-build-r4.md`.

**Verdict: pass. Slice 2 is cleared to go live. Slice 3 may start.**

All ten fixes hold under my own walk. Three small faults remain, none of them a written gate line and none stopping a doctor. They are carried into slice 3 as its first three requirements (section 4).

## 1. Runs (at afadf80)

```
NO_PROXY=localhost,127.0.0.1 npm test
# tests 164
# pass 162
# fail 0
# skipped 2
exit 0

node tests/run-pg.js   (throwaway Postgres 16, port 5434; stopped and deleted afterwards)
# tests 151
# pass 150
# fail 0
# skipped 1
exit 0

node tests/e2e/itinerary-trip.js
signed out: typed item kept on the device, moved to the account at sign-up
phone 390x844 light: trip page passed, console errors 0, axe serious/critical 0
desktop 1280x900 light: trip page passed, console errors 0, axe serious/critical 0
phone-dark 390x844 dark: trip page passed, console errors 0, axe serious/critical 0
desktop-dark 1280x900 dark: trip page passed, console errors 0, axe serious/critical 0
itinerary-trip: pass

node tests/e2e/a11y.js
axe violations by impact (route x size): {}
PASS: 0 serious/critical

node tests/e2e/snap-flow.js       desktop 1280x900: snap flow passed, console errors: 0
node tests/e2e/hospital-flow.js   desktop 1280x900: flow passed, console errors: 0
node tests/e2e/mail-hidden.js     mail-hidden: pass
```

**The flake.** `client-ready` › `database down` did not fail for me: the full run passed, and the file passed three more times on its own (5 of 5 each). The test file was last changed by the data merge, not by this round. Watch it; if it fails again it goes to whoever owns the seed change.

**The merge.** The branch now holds `data-combined` (37fd320). I reviewed the four fix commits only. The data, dedupe and seed changes are outside this review.

## 2. Each fix

My walk ran at 390×844 and 1280×900, with the browser in Los Angeles time for the new probes.

| # | Fix | Result | Evidence |
|---|---|---|---|
| 1 | `N to check` badge visible on the phone ticket | **Pass** | Right edge at 220 px of 390 (was 445). Seen in my screenshot: `Planned`, `CPD: check organiser` and `2 to check` each on its own line |
| 2 | Day chip is the conference's day | **Pass** | With a typed dinner on the third day: `Tue 5 Oct · Day 3 of 4` (was `Day 1 of 1`), phone and desktop |
| 3 | Edit keeps a picked zone | **Pass** | `Darwin Hotel Sydney`: on edit the picker opens on `Australia/Sydney`; a reference saves with no second pick; `review 0`. Renamed to a Perth address, the zone shown is `AWST` and `Australia/Perth` is saved, so a zone Hoggy works out still beats an old pick |
| 4 | `Not listed` | **Pass, with one fault** | A Honolulu stay first asks `Pick a time zone`; with `Not listed` it saves with no zone, `review 1`, and the row shows `Check`. Fault: carried fix A |
| 5 | Airport boxes search by town and name | **Pass** | `Sydney` offers SYD and WSI; `sunshine` offers MCY; `Kingsford` offers SYD; `auck` offers AKL. `Atlantis` gives `Unknown airport`. Hostile text in the box offers nothing and runs nothing |
| 6 | Tap targets 44 px | **Pass** | No control under 44 px on the trip page or in the sheet at 390 px. The `Hide from shared link` box is 20 px inside a 44 px label, which is fine |
| 7 | `Pick dates` visible on a phone | **Pass** | The chips wrap: `Pick dates` sits at 122–215 px (was 425–518) |
| 8 | Removing a trip removes its bookings | **Pass** | Confirm read `Remove this trip and its 8 bookings? Receipts stay, unlinked.` Afterwards the API returned 0 items |
| 9 | Messages tied to inputs | **Pass** | With `Arrives before it leaves`, `#f_end` has `aria-invalid="true"` and `aria-describedby="f_end-e z_end"`. Once fixed, `aria-invalid` is gone. Every input and select in the sheet has `aria-describedby` |
| 10 | Round note | **Pass** | `docs/pm/itinerary-build-r4.md` |

Unchanged from round 3 and re-checked:
- hostile text shows as text in the page and both sheets;
- no sideways scroll;
- the 30-day date limits and their messages;
- `Match my flights` changes nothing until `Set dates`;
- 0 console errors over the walk.

The two notes taken up are right: the day mark now follows the time (`3:55 pm −1 GMT−10`), and the trip's conference comes first among a day's date-only rows.

## 3. Decisions

### The two changes beyond my wording

| Change | Decision | Why |
|---|---|---|
| A town typed in a flight box but not chosen blocks the save (`Choose an airport from the list`) | **Accepted**, with carried fix C | A flight with no airport has no zone and no map. Blocking at the form is better than a row in review |
| A typed stay or event with no known zone goes to review | **Accepted for stays. Changed for events** (carried fix B) | A stay can carry a check-in time, so its zone matters, and its form has the picker. An event is dates only: its zone changes nothing but a zone note, and its form has no picker. I typed `Hospital tour` at `St Elsewhere` and it landed in `Check` with nothing asked and nothing to fix. That is the silent review that r1b 3.2 rules out |

### The engineer's two open points

| Point | Decision |
|---|---|
| The reason shown for `Not listed` is only `Check details` | **Agreed: say why.** The stored reason stays `Check details` (the S5 list does not grow). The detail sheet and S5 show the specific line under it: `Time zone not known`, and likewise `That time falls in a clock change`. This is a slice 3 requirement, with S5 |
| The native `<datalist>` looks different in each browser | **Accepted for launch.** No custom list is to be built. One condition: the form must still work where the browser shows no list at all, so the message itself names the matches (carried fix C) |

## 4. Carried into slice 3, as its first three requirements

Each needs a test. They are due in the slice 3 round, not before slice 2 goes live.

- **A. Editing a `Not listed` booking does not ask again.** Today the picker opens empty and the save is refused with `Pick a time zone` until `Not listed` is chosen a second time. A saved item with a place and no zone opens with `Not listed` selected. Test: add a reference to the Honolulu stay and save without touching the picker.
- **B. A typed event never goes to review for lacking a zone.** Test: `Hospital tour` at `St Elsewhere` saves with `review 0`. A stay keeps today's behaviour.
- **C. The airport message names the matches.** When a town is typed and not chosen, the line under the box reads `Choose an airport: SYD, WSI` (up to three codes). When exactly one airport matches, leaving the box fills its code. Test: `sunshine`, then Tab, gives `MCY`; `Sydney`, then Tab, shows both codes in the message.

Also for slice 3, unchanged from round 3:
- replace the kind picker with the S3 sheet, and the banner opens S5;
- S5 lists unfiled items;
- importers pass the country the document states, else the trip's;
- everything new loads on demand (9 KB of first-load budget is left).

## 5. Notes, none blocking

- Typing `lon` offers Long Beach first, by code order. London's airports are in the list. Order by town match first when convenient.
- `Looks right` on a `Not listed` stay clears the flag and leaves `local time`. That is the doctor's call.
- Back with a sheet open still goes to Trips, as every Hoggy sheet does. Backlog.

Recommended reviewer: Angus, on his return.
