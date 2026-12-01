# Itinerary build, round 3: slice 2 (trip page) and Angus's trip dates

Internal. Engineering note for the PM. Branch `feature/itinerary`. Brief: spec section 7, slice 2, screens S1, S2 and S4, plus review r1b section 3 and Angus's trip-length request. Slice 3 has not started.

Before starting I merged `origin/data-combined`; it was a fast-forward, which brought in the new data and the seed fix.

## What was built

### Trips list (S1)
- The whole ticket opens the trip page; the name is a link stretched over the card.
- `Details`, `Mark attended` and `Remove` stay on the ticket.
- New **Next up** line, for example `QF 504 · Tue 16 Feb · 7:05 am AEDT`. It shows nothing until the trip has an item.
- New **`N to check`** badge when items wait in review.
- What used to sit under each ticket has moved, unchanged, to the trip page's **Plan & costs** segment: the hospital box, the review prompt, flights and hotels search, the booking log, the plan, costs and the checklist.
- Home's Next trip card links to the trip page and carries the same Next up line.

### Trip page, Itinerary segment (S2): `#/trips/<id>`
- **Header:** a back link to Trips, the plate, the name, dates and city, and `Itinerary | Plan & costs` (`#/trips/<id>/plan`). The action row has `Add booking`.
- **Timeline** (`lib/itinerary.js timeline()`): one section per local day, with `Day n of N` and `Personal` chips. It is a list with day headings as `h2`.
- **Row types:** flight, rail, bus and ferry; stay check-in, staying and check-out; conference day (venue, or `Add venue`, which the doctor can type onto the trip); hire car pick-up and return; transfer and other; connector; zone note (`Brisbane −1 h`).
- **How rows show:**
  - Times are in the place's own zone: `7:05 am AEDT`, or `local time` when the zone is unknown.
  - `+1` and `−1` (U+2212) mark a different arrival day.
  - A row waiting in review has a dashed left rule and `Check`. A cancelled row is struck through and labelled `Cancelled`.
- **Banner** `N to check`: it opens the first item waiting. Its detail sheet has `Looks right`; S5 comes in slice 3.
- **Connectors** come from `lib/itinerary.js` and read `Brisbane Airport → Hotel name`.
  - The mode chip reads `Set transport`, or the mode once set, such as `Hire car`.
  - A hire car picked up at the arrival airport presets the mode to `Hire car`.
  - The mode, or a dismissal, is stored as `t.legs[key]` in client state.
- **Directions** (spec 5.5): `lib/itinerary.js directions()` and `placeQuery()`.
  - Links go to Google and Apple Maps, every part URL-encoded, with no API key.
  - The place used is coordinates when the source gave them, else `name, address`, else `<Airport name> (<IATA>)`.
  - `From here` leaves out the origin. There is no button when either end is unknown, and a city never stands in for a venue.
  - Links open in a new tab with `rel="noopener noreferrer"`. Apple Maps comes first on iOS and macOS.
  - The Directions sheet (flow 6) lists `From <airport> Airport`, `From the venue`, `From <hotel>` and `From here`, each with both maps.
- **Empty state:** the conference days still show, with `No bookings yet` and `Add booking` above them. The `+tag` forwarding address appears only when mail is live.
- **States:**
  - **Offline**, or a saved copy in use: banner `Offline · saved copy`. `Add booking` and the edit controls are disabled, not hidden.
  - **Error** with no saved copy: `Can’t load this trip` + `Try again`.
  - **Loading:** `Loading`.
- **Signed out:** typed items are kept on this device (`hoggy.itin.local.v1`) and move to the account at the next sign-in or sign-up.
- **Data:**
  - Items come from one `GET /api/itinerary`, cached for 30 s, with a saved copy on the device for a bad connection.
  - The airport and place tables load only when a trip page or edit sheet opens. They are gzipped, ETagged and cached for a day.
  - `GET /api/airports?q=` (spec 4.8) is added.
  - First-load cost: about 30 KB gzipped added (`lib/itinerary.js` 14.9 KB, `app.js` +14.2 KB, CSS about 1.5 KB). The budget is 40 KB.

### Detail and edit sheets (S4)
- **Read view:** the fields for the kind and the Source (`You` for typed items).
- **History:** shown when an item has one.
- **Actions:** `Looks right` (only when the item waits in review), `Edit`, `Directions`, `Move to another trip` (or no trip), `Hide from shared link`, `Remove` (after a confirm).
- **Add booking:** opens a kind picker (Flight, Stay, Hire car, Conference or event, Train, Bus, Ferry, Transfer, Other), then that kind's form. The other three doors in S3 arrive in slice 3.
- **The form:**
  - Times are local date and time inputs (`datetime-local`).
  - The zone is worked out live from the airport, place or address and shown beside the time (`AEDT`).
  - Messages appear under the field, both errors and problems: `Arrives before it leaves`, `Check-out is before check-in`, `Unknown airport`, `That time falls in a clock change. Check it`, `Check the times`.
  - Server field errors land under the same boxes. A 409 conflict reloads the item and says so.
- **Review r1b requirements:**
  1. **Country default (3.1).** Every place without an airport code is sent with the form's `Country`. That defaults to the trip's conference `countryCode`, and the doctor can change it. Airports are never affected.
  2. **Zone picker (3.2).** As soon as a place is filled and no zone comes from it, `Pick a time zone` appears under it. The list is a short one with the trip's zone first. Saving is blocked, with the message `Pick a time zone`, until one is picked, so the item never goes to review silently.
  3. **Conflicts still win (3.3).** That comes from the library: a conflict gives no zone even with a country, and the form then asks as in 3.2.

### Trip length (Angus: "the dates you can only select 3+ days")
1. **Exact dates.**
   - On the trip page (Plan & costs): the chips `Conference only`, `+1 day`, `+2 days` and `+3 days`, plus **`Pick dates`**.
   - `Pick dates` shows native `Arrive` and `Leave` date inputs, from 30 days before the conference to 30 days after.
   - A valid pair sets the trip's before and after days at once. Otherwise a message sits under the box: `Arrive by the first conference day`, `Leave after the last conference day`, `At most 30 days before` or `after`, `Check the date`.
   - The Make-a-trip sheet has the same chips and `Pick dates`. Its dates set the ideas window, and also the trip when one exists.
   - The old steppers are replaced by these.
2. **`MAX_EXTRA` is now 30** in `lib/trip.js`, and `MAX_EXTRA_DAYS` is 30 in `lib/experiences.js`.
   - I checked every user: `normPlan`, `span`, `days()` (its loop cap is now 2 × 30 + 60), `nights`, `split` and `fareRule`, `widenFor`, `pinExp`, the `tplan` handler, `suggestTrips` (still 3 days by default for Discover with no trip), `bestTrips` and `experiencesFor`.
   - The day list folds three or more plain personal days in a row (nothing pinned, not marked Travel) into one row, for example `12 personal days · 5 Feb – 16 Feb`, which opens on tap.
3. **`Match my flights`** shows when the trip has flights.
   - It takes the local date of the first departure and of the last arrival.
   - It shows `Arrive Tue 16 Feb · leave Fri 19 Feb` and `1 day before, 0 days after` in a dialog, and changes nothing until the doctor taps `Set dates`.
   - Cancelled flights are ignored. A flight inside the conference never shortens it.
4. **Ideas follow the trip window.** `experiencesFor` takes `before` and `after`, and the plan's ideas use the trip's own window, not a fixed 3 days.

## Done-check

`NO_PROXY=localhost,127.0.0.1 NODE_PATH=/opt/node-tools/node_modules node tests/e2e/itinerary-trip.js docs/pm/shots/r3`

```
signed out: typed item kept on the device, moved to the account at sign-up
phone 390x844 light: trip page passed, console errors 0, axe serious/critical 0
desktop 1280x900 light: trip page passed, console errors 0, axe serious/critical 0
phone-dark 390x844 dark: trip page passed, console errors 0, axe serious/critical 0
desktop-dark 1280x900 dark: trip page passed, console errors 0, axe serious/critical 0
itinerary-trip: pass · screenshots in docs/pm/shots/r3
```

Each of the four runs (390×844 and 1280×900, light and dark) does the following:
- **Before any booking:**
  - It checks the airport tables are not in the first load.
  - It plans the trip and opens it from the ticket.
  - It checks the empty state with the conference days.
- **Types in a flight, a stay and a hire car:**
  - SYD 07:05 → BNE 07:35 on 16 Feb 2027. The zones beside the times read `AEDT` and `AEST`. `Arrives before it leaves` blocks a bad time.
  - `Sofitel Brisbane Central`, 249 Turbot St. The country defaults to `AU`, the zone is AEST, and no picker shows.
  - Avis from BNE at 08:15.
- **Order and zones on 16 Feb:** `leg, zone, connector, pickup, checkin`.
  - Flight: `7:05 am AEDT Sydney SYD → 7:35 am AEST Brisbane BNE`, `Qantas QF 504 · 1 h 30 min`, `Ref Q7XK2M · Seat 14C`.
  - Zone note: `Brisbane −1 h`.
  - Connector: `Brisbane Airport → Sofitel Brisbane Central`, preset to `Hire car`.
  - Pick-up: `8:15 am AEST · Pick up · Avis`. Check-in: `3 nights · Ref 7712345`.
  - On 19 Feb: `checkout, confday, return`.
- **Exact directions URLs:**
  - `https://www.google.com/maps/dir/?api=1&origin=Brisbane%20International%20Airport%20(BNE)&destination=Sofitel%20Brisbane%20Central%2C%20249%20Turbot%20St%2C%20Brisbane%20City%20QLD%204000&travelmode=driving`
  - `https://maps.apple.com/?saddr=Brisbane%20International%20Airport%20(BNE)&daddr=…&dirflg=d`
  - Both with `target=_blank` and `rel="noopener noreferrer"`.
  - The stay's Directions sheet: `From Brisbane Airport` and `From here`, where `From here` has no origin.
- **The sheets and the r1b requirements:**
  - The detail sheet shows the fields and `Source: You`.
  - **3.2:** `Darwin Hotel Sydney` shows the picker at once, with the trip's zone first. Save is refused with `Pick a time zone`. Picking Sydney saves `Australia/Sydney` with `review: 0`, checked through the API. All four items have `review 0`.
  - **3.1:** on the Birmingham trip the country defaults to `GB`, and `Station Hotel, Perth` is not AWST; the picker shows.
- **Escaping:** a title of `<img src=x onerror="window.__xss=1">Dinner` shows as text in the row and the sheet and never runs.
- **Next up:** on the ticket, `Next up QF 504 · Tue 16 Feb · 7:05 am AEDT`, and on Home.
- **Offline and error:**
  - With the API blocked and a reload: `Offline · saved copy`, Add booking disabled, and the bookings still shown.
  - With no saved copy: `Can’t load this trip`. `Try again` then loads it.
- **Trip dates:** arriving 5 Feb (12 days before) gives the folded `12 personal days · 5 Feb – 16 Feb`. Leaving 25 Mar gives `At most 30 days after`. `Match my flights` changes nothing (`before` stays 12) until `Set dates`, then gives `[1, 0]`.
- **Every view:** no horizontal scroll at the viewport width, and also at 360 px on the phone runs. 0 console errors, and axe serious or critical is 0 on the empty trip page, the edit sheet, the timeline, the directions sheet, the detail sheet, Trips, and Plan & costs.
- **The signed-out journey** runs once, at 390×844.

### Screenshots (deviceScaleFactor 1), `docs/pm/shots/r3/`

Each name below exists as `<name>-phone.png`, `<name>-desktop.png`, `<name>-phone-dark.png` and `<name>-desktop-dark.png`: 48 files, 3.9 MB.

| File | Shows |
|---|---|
| `r3-trips-empty` | Trips, before any booking |
| `r3-trip-empty` | Trip page, empty state with conference days |
| `r3-edit-flight` | Add flight sheet, zones beside the times |
| `r3-timeline`, `r3-timeline-day1` | The timeline; 16 Feb with flight, zone note, connector, pick-up, check-in |
| `r3-directions` | Directions sheet for the hotel |
| `r3-detail` | Booking detail (S4) |
| `r3-zone-picker` | `Pick a time zone` blocking a save (r1b 3.2) |
| `r3-trips` | Trips with Next up |
| `r3-offline`, `r3-error` | Saved copy offline; can't load |
| `r3-plan-long` | Plan & costs, a 12-days-before trip with folded days and the 30-day limit message |

## Test runs (final state)

```
NO_PROXY=localhost,127.0.0.1 npm test
# tests 159
# pass 157
# fail 0
# cancelled 0
# skipped 2          (the two Postgres-only tests)
validate-data: errors 0 · check-experiences: 0 errors · itinerary score table unchanged
exit 0

node tests/run-pg.js   (throwaway Postgres 16 under /var/tmp/pg-itin, port 5433; stopped and deleted afterwards)
# tests 146
# pass 145
# fail 0
# cancelled 0
# skipped 1          (the SQLite-only migration test)
exit 0

node tests/e2e/a11y.js            (every route, plus the new trip page and Plan & costs, 4 sizes and schemes)
PASS: 0 serious/critical
node tests/e2e/snap-flow.js       phone 390x844 and desktop 1280x900: passed, console errors 0
node tests/e2e/hospital-flow.js   phone 390x844 and desktop 1280x900: passed, console errors 0
node tests/e2e/mail-hidden.js     mail-hidden: pass
```

The first a11y run also reported one moderate `heading-order` item on Plan & costs (`.ideas > h3` with no `h2`). A visually hidden `h2 Plan & costs` now heads that segment. The a11y run after the fix reports `axe violations by impact (route x size): {}`, which is none at any impact.

New unit tests in `tests/itinerary.test.js`:
- `directions (5.5): …`: encoding with `&`, `#`, apostrophes and Japanese; coordinates first; `From here`; no button for an unknown end or a bare city.
- `r1b 3.1 and 3.2 at the model: …`: `Sofitel Brisbane Central` + AU gives Brisbane with no review; it is null without a country; `Station Hotel, Perth` + GB is null; `Darwin Hotel Sydney` + AU is null, and with a picked Sydney it is saved with no review. A picked zone never overrides a derived one.
- `trip length (Angus): …`: 30-day cap, `planFromDates` and all its messages, a 63-day trip listed in full, the claim split on a 25-day trip, Travel days, `foldDays`, and `matchFlights` (an overnight return, cancelled flights ignored, a flight inside the conference, more than 30 days refused).
  - Claim split on the 25-day trip: 3 work days and 22 personal. Fares are apportioned 300 / 2,200. Nights are 3 of 24 work. Meals follow their day.
- `trip page wiring: …`: the script order in `index.html`; the tables are fetched only by `itData()`; the routes; the click hook; no raw item field in the templates; the tables served gzipped and cached; `/api/airports`.

## Changes to existing tests (each one is a change of behaviour that was asked for)

| File | Change | Why |
|---|---|---|
| `tests/trip.test.js` | `normPlan({ before: 99 })` now caps at 30, not 7 | Angus: `MAX_EXTRA` 30 |
| `tools/experiences.test.js` | The cap check moves from 7 to 30 days (Vivid 37 days out still refused). Added: 17 days reaches Vivid; `before` and `after` windows | Same |
| `tests/e2e/snap-flow.js`, `tests/e2e/hospital-flow.js` | Open the trip page's Plan & costs before the checklist and the approval box | S1: those moved to the trip page |
| `tests/e2e/a11y.js` | Also audits the trip page; the trip builder is now under Plan & costs | Same |

## Deviations and open points

1. **`Add booking` opens the kind picker directly.**
   - The S3 sheet with its four doors (forward, upload, paste, type) arrives with the importers in slice 3.
   - The `N to check` banner opens the first item's detail sheet, which has `Looks right`, rather than S5.
2. **`Share` and the overflow menu (`Add to calendar`, `Print`)** are not on the action row yet; they belong to slice 6. Print styles for the timeline are in place.
3. **The hospital box moved with Plan & costs**, as S2 lists. S1 doesn't mention it either way.
4. **Signed-out items move to the account automatically at sign-in.** The spec says only "kept on the device", so I chose this. Say if it should ask first.
5. **The zone picker's list** is the trip's zone first, then eight AU and NZ zones plus Singapore, London and Los Angeles. A wider list is easy to add.
6. **`Add venue`** stores the venue on the trip (`t.venue`) in client state. A conference row's own `venue`, when it has one, wins.
7. **`Match my flights`** uses the flights in the itinerary only, not the old booking log (Q15).
8. **Offline after a full reload** works only while the page itself is still cached. Real offline loading of the page is slice 7 (the service worker). The saved copy, its banner and the disabled controls are in place now.

Recommended reviewer: Angus, for the trip-dates part.
