# Itinerary review, round 3: slice 2 (trip page) and trip dates

Internal. PM review under Angus's delegation (`docs/pm/decisions-2026-11-30.md`). 30 Nov 2026. Branch `feature/itinerary` at 7dcfdee. Spec: `docs/pm/itinerary-spec.md`. Engineer's note: `docs/pm/itinerary-build-r3.md`.

**Verdict: pass with fixes.**

- The slice 2 done-check passes, and so do the three r1b requirements, the maps gate and the a11y run.
- The page is safe: hostile text in every field shows as text, in the page and in both sheets.
- Times do not move with the phone's zone: the timeline text was identical in four browser zones.
- My walk found nine faults. Two break written lines (S1's review badge on a phone; the 44 px tap-target line in 5.6). Two stop a doctor finishing a task (editing a booking whose zone they picked; a place outside the picker's eleven zones).
- **Slice 2 does not go live until fixes 1 to 10 are in. Slice 3 may start once they are in and the suites are green.** I will re-run the walk; no full round is needed.

**The trip-dates addition.** The coordinator relayed Angus's words ("the dates you can only select 3+ days") and the scope built from them. I did not hear it from Angus, so it is recorded here as relayed. It fits the product, I have judged it like the rest of the slice, and it works. One fault: on a phone, `Pick dates` sits off-screen (fix 7).

## How this was checked

- Read the slice's three commits (15 files, 1,147 lines added, screenshots aside). The other commits on the branch are the `data-combined` merge and are not part of this review.
- Ran every suite myself. Results are below.
- Walked the trip page with four scripts of my own (`/var/tmp/pm-probes/walk*.js`):
  - 390×844 and 1280×900, light and dark, signed in and signed out;
  - browser zones Sydney, Los Angeles, Kiritimati and London;
  - a Sydney conference on 3–6 Oct 2027, where the clocks change on Day 1.
- Looked at the engineer's screenshots and my own by eye.
- **Not done:**
  - Print on paper: that is checked at slice 6.
  - A real phone: the walk is headless Chromium.
  - VoiceOver or TalkBack.

### Runs (at 7dcfdee)

```
NO_PROXY=localhost,127.0.0.1 npm test
# tests 159
# pass 157
# fail 0
# skipped 2
exit 0

node tests/run-pg.js   (throwaway Postgres 16, port 5434; stopped and deleted afterwards)
# tests 146
# pass 145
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

## 1. Scope

**Pass.** Everything in the three commits belongs to slice 2, the r1b requirements or the trip-dates addition.

Changes to existing tests, each justified:

| File | Change | Verdict |
|---|---|---|
| `tests/trip.test.js` | `normPlan({before: 99})` caps at 30, not 7 | Justified: the cap moved. One value, same assertion |
| `tools/experiences.test.js` | Cap check moves from 7 to 30 days; adds a 17-day case and `before` / `after` windows | Justified, and stronger: the refusal is still tested (Vivid 37 days out) |
| `tests/e2e/snap-flow.js`, `hospital-flow.js` | Open the trip page's Plan & costs before the checklist and the approval box | Justified: S1 moves them. No assertion changed |
| `tests/e2e/a11y.js` | Also audits the trip page; the trip builder is reached through Plan & costs | Justified |

## 2. Done-check (slice 2)

| Line | Result | Evidence |
|---|---|---|
| Playwright at 390×844 and 1280×900: type in a flight, a stay and a hire car | **Pass** | Four runs pass |
| Order and zones right | **Pass** | Engineer's run, plus my Sydney trip below |
| Directions URLs match expected strings | **Pass** | Exact Google and Apple strings asserted. With hostile text as the origin, every character is percent-encoded |
| 0 console errors | **Pass** | 0 in the engineer's runs. In my walk the only one was a 409 I caused on purpose |
| No horizontal scroll | **Pass for the page; one clipped element** | No page scrolls sideways at 390. The `N to check` badge on the ticket is cut off (fix 1) |
| axe clean | **Pass** | `{}` at every impact |

### My Sydney trip, 3–6 Oct 2027 (browser zone made no difference)

| Row | Shown | Right? |
|---|---|---|
| PER 23:55 Sat → SYD 07:05 Sun, across the change | `11:55 pm AWST Perth PER → 7:05 am AEDT +1 Sydney SYD`, then `Sydney +3 h`, under Saturday | Yes |
| SYD 02:30 on 3 Oct (does not exist) | In place, `Check`, sorted before the 8:00 am pick-up | Yes. The sheet says only `Check details`; see note |
| Unknown airport `XQZ` 10:00 | `10:00 am local time XQZ`, `Check`, after 8:00 am and before `Staying` | Yes |
| SYD 18:00 → AKL 23:05 | `6:00 pm AEDT … 11:05 pm NZDT`, `Auckland +2 h` | Yes |
| AKL 10:00 Thu → RAR 15:55 Wed | `3:55 pm GMT−10 −1 Avarua RAR` | Yes; `−1` with U+2212. See note on reading order |
| LAX 22:30 → SYD 08:15 two days on | `8:15 am AEDT +2`, 15 h 45 min | Yes |
| Stay 2–6 Oct across the change | Check in, Staying ×3, Check out; 4 nights | Yes |
| 61 rows on one trip | Renders in 20 ms on a desktop CPU; no sideways scroll | Yes |

## 3. Gate lines and carried requirements

| Line | Result | Evidence |
|---|---|---|
| r1b 3.1 Country sent with every place that has no airport code | **Pass** | `Sofitel Brisbane Central` on the Brisbane trip: AEST, no picker. `Station Hotel, Perth` on the Birmingham trip: not AWST |
| r1b 3.2 Unknown zone asks at once | **Pass, with two faults** | `Darwin Hotel Sydney`: picker shows, save refused until picked, saved `Australia/Sydney`, `review 0`. Faults: fixes 3 and 4 |
| r1b 3.3 A conflict still wins | **Pass** | Same case, with `AU` sent |
| r1: escape every field | **Pass** | 12 hostile values (`<img onerror>`, `<script>`, `<svg onload>`, quotes) in title, provider, reference, place name, address, note, seat, service, venue, and in client state (venue, connector key and mode). No script ran and no element was injected, in the page, the detail sheet or the edit sheet. A hostile trip id in the URL gives `Trip not found` |
| r1: problems under the field | **Pass** | Clock change, `Arrives before it leaves`, `Check the times`, `Unknown airport` each under its own box |
| r1: `−1` for the day before | **Pass** | As above |
| r1: airport file out of the first load | **Pass** | Asserted in the journey. Fetched only by `itData()` |
| r1: conference passed as stored | **Pass** | `confOfTrip` spreads the row |
| S1 Next up on the ticket and Home | **Pass** | `Next up QF 1 · Sat 2 Oct · 11:55 pm AWST`; nothing before any item |
| S1 Review badge `N to check` | **Fail on a phone** | Fix 1 |
| S1 The whole ticket opens the trip page | **Pass** | A tap on the plate opens `#/trips/<id>` |
| S2 Day chip `Day n of N` | **Fail in one case** | Fix 2 |
| S2 Offline: banner, controls disabled not hidden | **Pass** | `Offline · saved copy`; Add booking, Edit and Remove disabled; 61 rows still shown |
| S2 Signed out: typed items kept on the device | **Pass** | Kept across a reload; moved to the account at sign-up (1 on the account, 0 left) |
| S2 Error state | **Pass** | Engineer's run: `Can’t load this trip`, then `Try again` loads it |
| S4 Read view, actions, edit form | **Pass, with faults** | Fixes 3, 4 and 5 |
| S4 A change made elsewhere | **Pass** | `Changed on another device. Check it and save again` |
| 5.5 Maps, all five lines | **Pass** | Strings exact; `From here` has no origin; no button for an unknown end; `rel="noopener noreferrer"`, new tab |
| 5.6 Keyboard: every action reachable; sheets trap focus and return it | **Pass** | Enter on the ticket link opens the trip. Enter on a row opens its sheet. 25 Tabs never left the sheet. Escape put focus back on the row |
| 5.6 Timeline is a list with day headings | **Pass** | `ol` with `h2` per day |
| 5.6 Status never colour alone | **Pass** | Dashed rule + `Check`; strike-through + `Cancelled` |
| 5.6 Tap targets 44 px or more | **Fail** | Fix 6 |
| 5.6 Inputs 17 px | **Pass** | Every input and select in the edit sheet is 17 px |
| 5.6 Looks like the rest of Hoggy | **Pass** | Ruled rows, one accent, no new card style, in light and dark |
| 5.7 First load: no more than 40 KB gzipped added | **Pass** | 30.8 KB: `lib/itinerary.js` 14.8, `app.js` +14.2, CSS +1.0, `lib/trip.js` +0.8. That leaves 9 KB for slices 3 to 8 |
| 5.7 Trip page render, 30 items, under 100 ms | **Pass on desktop** | 61 rows in 20 ms. Not measured on a phone profile; slice 9 does that |
| Back button | **Pass** | Plan & costs → Back → Itinerary → Back → Trips → Forward → Itinerary. See note on sheets |
| Trip dates: exact dates, 30-day limit, chips, folded days, `Match my flights`, ideas window | **Pass, with one fault** | 30 + 30 days stored as `[30, 30]` and shown as `30 personal days · 3 Sept – 2 Oct`, four conference days, `30 personal days · 7 Oct – 5 Nov`. Day 31 gives `At most 30 days after` and stores nothing. `Match my flights` shows `Arrive Sat 2 Oct · leave Thu 7 Oct`, changes nothing on Escape, and sets `[1, 1]` on `Set dates`. Fault: fix 7 |

## 4. What fails

1. **The `N to check` badge is cut off on a phone.** On the Trips ticket at 390 px the badge's right edge is at 445 px. The row does not wrap and hides what overflows, so the badge cannot be seen at all, and `CPD: check organiser` is clipped.
2. **A typed event takes over the day's chip.** With a one-day `Faculty dinner` on the conference's third day, the heading reads `Tue 5 Oct · Day 1 of 1`, not `Day 3 of 4`. The dinner row also prints `Day 1 of 1`.
3. **A booking whose zone the doctor picked cannot be edited without picking again.** I saved `Darwin Hotel Sydney` with Sydney picked, opened Edit and added a reference. The picker was empty and the save was refused: `Pick a time zone`.
4. **A place outside the picker's eleven zones cannot be saved at all.** The list is the trip's zone, eight AU and NZ zones, Singapore, London and Los Angeles. A stopover hotel in Honolulu or Tokyo on a Sydney trip has no entry, and the save stays blocked.
5. **The airport boxes take a code only.**
   - Typing `Sydney` offers nothing; only `syd` offers Sydney.
   - Typing `Sunshine Coast` shows `Required`, not help.
   - `GET /api/airports?q=sunshine` already answers `MCY`; the form does not use it.
6. **New controls are under 44 px on a phone** (Gate 5.6). All measured at 390 px.

   | Control | Size |
   |---|---|
   | `Itinerary` and `Plan & costs` links | 85×36 and 109×36 |
   | `Set transport` chip | 106×36 |
   | `Google Maps`, `Apple Maps` | 36 high |
   | `Directions` | 114×36 |
   | `Add venue` | 76×22 |
   | `Move`, in the sheet | 59×36 |

7. **`Pick dates` is off-screen on a phone.** On Plan & costs at 390 px the chip row scrolls sideways and `Pick dates` sits at 425–518 px. The control Angus asked for cannot be seen without a sideways swipe. In the Make-a-trip sheet the same chips wrap and it is visible.
8. **Removing a trip leaves its bookings on the server, unseen.**
   - The confirm says only `Remove this trip? Receipts stay, unlinked.`
   - Afterwards the trip's flight was still returned by the API under the dead trip id, and shown nowhere.
   - The doctor cannot see or delete it short of deleting the account.
9. **Messages are not tied to their inputs.** In the edit sheet, 0 of 8 inputs carry `aria-describedby` or `aria-invalid`, so a screen reader does not read `Arrives before it leaves` with the field. axe does not catch this.

## 5. Required fixes

Each needs a check in `tests/e2e/itinerary-trip.js` or a unit test.

1. **The `N to check` badge is fully visible on the ticket at 390 and 360 px.** Test: its right edge is inside the viewport.
2. **The day chip is the trip conference's day**, whatever else is on that day. A typed one-day event prints no `Day 1 of 1`. Test: the case in 4.2 reads `Day 3 of 4`.
3. **Edit keeps a picked zone.** The picker opens with the stored zone selected. Test: add a reference to `Darwin Hotel Sydney` and save without touching the picker.
4. **The picker ends with `Not listed`.** Choosing it saves the item with no zone: shown as `local time`, in review with `Check`. Test: a stay `Halekulani, Honolulu` on the Sydney trip can be saved.
5. **The flight's From and To boxes search by city and airport name** from two characters, and fill the code on choice. A non-code that matches nothing says `Unknown airport`. Test: `Sydney` offers SYD; `sunshine` offers MCY.
6. **Every control in 4.6 has a tap height of 44 px or more at 390 px.** Test: the journey measures them.
7. **`Pick dates` is visible on Plan & costs at 390 and 360 px without a sideways scroll.** Test: its right edge is inside the viewport.
8. **Removing a trip removes its bookings** (decision 7). The confirm names the count: `Remove this trip and its 3 bookings? Receipts stay, unlinked.` Test: afterwards the API returns none for that trip id.
9. **Each message is tied to its input** with `aria-describedby`, and `aria-invalid="true"` while an error shows.
10. **A round note** with the run lines.

## 6. Decisions

On the engineer's six points:

| # | Point | Decision |
|---|---|---|
| 1 | `Add booking` opens the kind picker | **Accepted for now.** Slice 3 replaces it with the S3 sheet; the picker becomes its `Type it in` door |
| 2 | The `N to check` banner opens the first item | **Accepted for now.** S5 arrives in slice 3 |
| 3 | `Share`, `Add to calendar` and `Print` wait for slice 6 | **Accepted.** That is the build order |
| 4 | The hospital box moved to Plan & costs | **Accepted.** S1 moves everything under the ticket. If hospital users miss it, a status pill on the ticket is a later backlog item |
| 5 | Signed-out bookings move to the account at sign-in with no question | **Accepted.** The doctor typed them on this device moments before, and the toast says what happened. A question at sign-up would be one more step for no gain |
| 6 | A full offline reload waits for slice 7 | **Accepted.** The saved copy, the banner and the disabled controls are in place |

Other decisions:

| # | Point | Decision |
|---|---|---|
| 7 | What happens to a trip's bookings when the trip is removed | **They go with it**, after a confirm that names the count. A booking the doctor cannot see must not stay stored. Receipts are different: they are money records and stay |
| 8 | The picker's list | **Keep the short list**, add `Not listed` (fix 4). No full list of the world's zones |
| 9 | `Match my flights` uses the last arrival date as the leave date | **Accepted.** An overnight flight home counts as part of the trip |
| 10 | `Match my flights` reads itinerary flights only, not the old booking log | **Accepted** (Q15) |
| 11 | `Add venue` is kept on the trip in client state | **Accepted** |
| 12 | Trip dates: 30 days either side, chips plus `Pick dates`, folded day list | **Accepted as built**, with fix 7 |

## 7. Notes, none blocking

- **Back with a sheet open** goes to Trips and closes the sheet. On a phone, Back is how people close a sheet. This is how every Hoggy sheet behaves today, so it is not a slice 2 fault. Backlog.
- **`3:55 pm GMT−10 −1`:** the day mark follows the zone and reads oddly beside a `GMT−10` label. Put the mark straight after the time: `3:55 pm −1 GMT−10`. Take it with the fixes if cheap.
- **A clock-change time** shows `Check details` in the sheet but not why. S5 in slice 3 should say `That time falls in a clock change`.
- **Two date-only rows on one day** are ordered by item id, which is random. Put the trip's conference first.
- **`Looks right` on an unknown-airport flight** clears the flag and leaves `local time`. That is the doctor's call; fine.
- **First-load budget:** 9 KB is left for slices 3 to 8. Importers and readers must load on demand.

## 8. For slice 3

Start when fixes 1 to 10 are in. Carry these into the build:

- Replace the kind picker with the S3 sheet; the banner opens S5.
- S5 lists unfiled items, so nothing stored is ever out of sight.
- Importers pass the country the document states, else the matched trip's (r1b).
- Everything new loads on demand.

Recommended reviewer: Angus, on his return, for the trip-dates part.
