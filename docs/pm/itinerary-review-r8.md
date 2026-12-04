# Itinerary review, round 8: slice 4 (vendor templates and generic rules)

Internal. PM review under Angus's delegation. 4 Dec 2026. Branch `feature/itinerary` at eeaf3bc. Spec: `docs/pm/itinerary-spec.md`. Engineer's note: `docs/pm/itinerary-build-r8.md`.

**Verdict: safe to go live; the done-check is not yet met. Slice 4 stays open.**

- **Held-out score: 76.1% of critical fields** (143 of 188), on 38 fixtures the engineer had not seen. The target is 80%.
- **Wrong-and-filed: 0.** The one booking that filed itself was a calendar file, and it was right.
- **Negatives that made a booking: 1 of 12.** A respite stay at an aged-care home waits in review. It did not file.
- The misses are all "nothing read": eight bookings answered `No booking found`. Nothing was read wrongly into a different booking.

So the slice is short on reach, not on safety. What is live today reads less than this does, so **slice 4 may go live now**. It closes when fixes 1 to 8 are in and a fresh unseen set scores 80% or more.

**Slice 5 may start once fixes 1 to 8 are in and the suites are green.** I will score the fresh set at the slice 5 review.

## How this was checked

- Read the registry, the spec change and the worker change. Skimmed the reader diff.
- Built a new held-out set: `/var/tmp/pm-heldout8`, from `/var/tmp/pm-probes/heldout8.js`. All synthetic, with made-up people.
  - 26 booking fixtures holding 36 bookings, across Qantas, Virgin Australia, Air New Zealand, Jetstar, Booking.com, Expedia and Wotif, Airbnb, hotel groups and an independent hotel, two conference registrations, car hire, rail, and a calendar file.
  - Wrappers: raw, Gmail, Outlook, Apple Mail, forwarded as an attachment, a forward of a forward, and two pastes.
  - 7 negatives and 5 clinical fixtures.
- Scored it with `tools/itinerary-score.js --dir`, then read every item to see what filed.
- Ran the suites, the browser journeys, the a11y run and the hostile gate.
- **Not done:**
  - Real vendor mail. None exists yet, so every figure here is on synthetic mail.
  - A walk of the screens. This slice changes no screen but one why line.
  - Production. I did not look at hoggy.vercel.app myself.

### Runs (at eeaf3bc)

```
NO_PROXY=localhost,127.0.0.1 npm test   (five score gates)
# tests 190
# pass 188
# fail 0
exit 0

node tests/run-pg.js   (throwaway Postgres 16, port 5434; stopped and deleted after each run)
# tests 177
# pass 176
# fail 0
# skipped 1
exit 0

node tests/e2e/itinerary-trip.js
phone 390x844 light: trip page passed, console errors 0, axe serious/critical 0
desktop 1280x900 light: trip page passed, console errors 0, axe serious/critical 0
phone-dark 390x844 dark: trip page passed, console errors 0, axe serious/critical 0
desktop-dark 1280x900 dark: trip page passed, console errors 0, axe serious/critical 0
itinerary-trip: pass

node tests/e2e/a11y.js            PASS: 0 serious/critical
node tests/e2e/snap-flow.js       passed, console errors: 0
node tests/e2e/hospital-flow.js   passed, console errors: 0
node tests/e2e/mail-hidden.js     mail-hidden: pass
node tools/itinerary-hostile.js --gate
58 inputs; over 20 s or died: 0 []; 2 to 20 s: 0 []; threw out of read(): 0 []
```

**The Postgres suite took four runs to come up clean.** The first three each failed one test, a different one each time:
- `reviews` › `admin receipt approval…`: `fetch failed`;
- `two instances on one Postgres`: `listen EADDRINUSE 127.0.0.1:37578`;
- `List your event…`: `fetch failed`.

None is an itinerary test. During one of those runs I saw an `npm test` on this machine that I had not started, so another session was testing at the same time. The test servers pick a random port and do not check that it is free. That explains the port clash, and probably the start-up `fetch failed` flakes seen in rounds 5b, 6 and 7. Fix 9 below.

## 1. Scope and what was built

**Pass.** Everything is M1, requirements A to D, or slice 4.

| Item | Result | Evidence |
|---|---|---|
| M1: hidden booking data never files | **Pass** | My r5c set: 100%, 0 wrong-and-filed. It is gated in `npm test` |
| A: `next of kin` is not a marker | **Pass** | r5c set at 100% |
| B: `Patient:` only as a line label | **Pass** | Same |
| C: no drop for the doctor's own booking | **Pass** | New fixture: the doctor's escort flight with a `Patient:` line is read, 6 of 6 |
| D: a verified template may file when text and markup agree | **Pass, unused** | Tested with one template switched on inside a test. All 11 ship `verified: false` |
| 11 templates, 61 committed fixtures, the wrapper matrix | **Pass** | Committed corpus: 71 of 71 items, 376 of 376 fields |
| Spec 4.4 rule 1 wording | **Accepted** | It says what r5c decision 1 decided |

My three earlier sets, re-scored: r5 99.2%, r5b 100%, r5c 100%; 0 wrong-and-filed and 0 negatives with items in each. As the engineer says, those are seen sets.

## 2. The held-out set

```
Fixture                                   Type       Expected  Found   Critical  Wrong+filed  Extra
air-new-zealand/date-first-outlook        booking           2      2      12/12            0      0
air-new-zealand/towns-yearless-gmail      booking           2      0       0/12            0      0
airbnb/date-range-paste                   booking           1      0        0/4            0      0
airbnb/hobart-gmail                       booking           1      1        4/4            0      0
booking-com/two-column-apple              booking           1      1        4/4            0      0
booking-com/us-date-name-first-gmail      booking           1      1        4/4            0      0
car-hire/europcar-collection-outlook      booking           1      0        0/6            0      0
car-hire/hertz-at-times-gmail             booking           1      1        6/6            0      0
clinical/doctors-escort-flight            booking           1      1        6/6            0      0
clinical/mdt-list                         negative          0      0        0/0            0      0
clinical/patient-travel-subsidy           booking           1      1        6/6            0      0
clinical/respite-booking                  negative          0      1        0/0            0      1
clinical/retrieval-tasking                negative          0      0        0/0            0      0
conference/one-day-invoice-outlook        booking           1      1        3/3            0      0
conference/racp-congress-raw              booking           1      1        3/3            0      0
expedia/package-yearless-gmail            booking           3      2      12/16            0      0
expedia/wotif-hotel-raw                   booking           1      0        0/4            0      0
hotels/crowne-plaza-hyphen-dates-outlook  booking           1      0        0/4            0      0
hotels/hilton-updated-gmail               booking           1      1        3/4            0      0
hotels/independent-prose-gmail            booking           1      1        3/4            0      0
hotels/novotel-slash-dates-raw            booking           1      0        0/4            0      0
jetstar/arrows-two-passengers-gmail       booking           2      2      12/12            0      0
jetstar/towns-as-attachment               booking           1      1        6/6            0      0
negatives/bag-receipt                     negative          0      0        0/0            0      0
negatives/check-in-open                   negative          0      0        0/0            0      0
negatives/conference-marketing            negative          0      0        0/0            0      0
negatives/flight-cancelled-rebook         negative          0      0        0/0            0      0
negatives/hotel-quote                     negative          0      0        0/0            0      0
negatives/price-alert                     negative          0      0        0/0            0      0
negatives/stay-survey                     negative          0      0        0/0            0      0
qantas/forward-of-a-forward               booking           2      2      12/12            0      0
qantas/html-table-raw                     booking           2      2      12/12            0      0
qantas/time-change-outlook                booking           1      1        6/6            0      0
rail/northern-explorer-gmail              booking           1      1        5/5            0      0
rail/nsw-trainlink-text-raw               booking           1      0        0/5            0      0
structured/jetstar-utc                    booking           1      1        6/6            0      0
virgin-australia/app-share-paste          booking           1      1        6/6            0      0
virgin-australia/pipe-rows-apple          booking           2      2      12/12            0      0
Total                                                      36     28    143/188            0
Critical fields right 76.1% (target 95) · item count right 76.3% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 1 (target 0)
```

| Measure | Target (held-out) | Result |
|---|---|---|
| Critical fields exactly right | ≥ 80% | **76.1%. Miss** |
| Item count right per fixture | ≥ 75% | 76.3%. Pass |
| Wrong-and-filed | 0 | 0. Pass |
| Negatives creating an item | 0 | **1. Miss** (it waits) |
| Every wrong or partial reading in review | all | Pass: 27 of the 28 items wait; the 28th is the calendar file, which is right |

### Read correctly: 18 of 26 booking fixtures

- **Qantas:** a forward of a forward (Outlook inside Gmail); an HTML table with 12-hour times and an overnight leg; a time change, new time only.
- **Virgin Australia:** pipe-separated rows in Apple Mail; a paste shared from the app.
- **Air New Zealand:** date-first rows in Outlook.
- **Jetstar:** towns with terminals in base64 HTML inside a forwarded attachment; arrow rows with two passengers.
- **Booking.com:** a US date with the name first; a two-column check-in and check-out.
- **Airbnb:** the Hobart confirmation.
- **Hertz**, with `at 11:45 AM` times.
- **Great Journeys New Zealand.**
- **Both conference registrations**, one a one-day event from a tax invoice.
- **The UTC calendar file**, converted to Queenstown and Sydney time.
- **Two clinical cases that are bookings:** the doctor's own escort flight, and a patient's flight that waits with `Different name`.

### Missed or partial: 10

| Fixture | Result | What it could not read |
|---|---|---|
| Air New Zealand, towns, no year | Nothing (0 of 12) | The number on its own line, then `Depart Auckland 9:40am Mon 22 Mar` |
| Expedia package, no year | Both flights right; **hotel missed** (12 of 16) | `Check-in Sat, 27 Mar`, with no year |
| Wotif hotel | Nothing | `Check-in: 2 Apr 2027, 2pm` under a `Wotif itinerary:` number |
| Novotel | Nothing | `Arrival date: 14/04/2027` |
| Crowne Plaza | Nothing | `Check In: Wed 21-Apr-2027` |
| Airbnb paste | Nothing | `12–15 Apr 2027 · 3 nights` |
| Europcar | Nothing | `Collection:` and `Drop-off:` |
| NSW TrainLink, text | Nothing | Route line, date line, then `Departs` and `Arrives` |
| Hilton, dates updated | Dates and number right; **name wrong**: `Hilton Brisbane has been updated` (3 of 4) | Where the name ends |
| The Tasman, an independent hotel in a sentence | Dates and number right; name read as `The Tasman`, where I expected `The Tasman, Hobart` (3 of 4) | Either name is fair. I count it as the tool does |

Six of the ten are stays. The stay rule knows too few ways to write a date. The same email with `Check-in: 14 April 2027` would have been read.

### Negatives and clinical: 11 of 12 right

| Fixture | Result |
|---|---|
| Check-in reminder; price alert with three whole flights; hotel quote; conference marketing; bag receipt; a cancellation that says "will no longer operate"; stay survey | Nothing, all seven |
| Retrieval tasking with a `Patient:` label and a whole flight | Nothing |
| MDT list with record numbers, uploaded as a calendar file | Nothing |
| A patient's flight from the travel office, no marker | Read; waits with `Different name` |
| The doctor's own escort flight with a `Patient:` line | Read |
| **Respite booking at an aged-care home**, `Resident: Mrs Jane Citizen` | **A stay, `Example Aged Care Residence`, waits with `Check details`.** No `Different name`, because `Resident:` is not read as a name |

## 3. The production `"reader":"inline"` finding

The coordinator reported `inline` on hoggy.vercel.app. The engineer's diagnosis: the self-test started when the module loaded, Vercel froze the instance after the first request, and the test's timer ran out during the freeze.

**My judgement: the fix is sound, and the diagnosis is unproven.**

- The diagnosis fits the facts given: the bundle was right, the preview said `worker`, and only some instances said `inline`. The engineer says plainly that the freeze was not reproduced.
- The fix is right whatever the cause:
  - the self-test now runs inside a request, so nothing can freeze it;
  - `inline` is permanent only when a worker cannot be constructed;
  - an import that a worker answers restores `worker`;
  - `/healthz` gives the reason.
- Either mode reads bookings. I confirmed the inline path in round 5c. So this was never a correctness fault, only a missing time ceiling on those instances.
- One gap: `/healthz` now waits for the self-test, which can take 25 seconds on a slow cold start. A health check must answer fast (fix 8).

**After deploy:** read `/healthz` on production three times, a few minutes apart, and record `reader` and `readerReason` in the round note. `worker` settles it. `inline` with a reason tells us what to fix; it does not hold the release.

## 4. Other lines

| Line | Result | Evidence |
|---|---|---|
| 5.7 First load | **Pass** | 35.5 KB of 40 since the slice 1 baseline. The templates and readers are server-side. 4.5 KB is left |
| 5.7 No path over 30 s | **Pass** | Hostile gate: 58 inputs, none over 2 s |
| 5.1 Committed corpus minimum | **Pass for this slice** | 61 fixtures. The screenshot door is slice 8; "same email twice" is an API test; the check-in reminder that updates is slice 5 |
| 5.1 Real mail | **Open** | No template can be verified without real samples (Q3). Until then every email and paste reading waits |

## 5. Required fixes

Each needs a test. My 38 fixtures are the tests; commit them gated on the safety lines, like the earlier sets.

1. **Stay dates in more forms.** The Novotel, Crowne Plaza, Wotif, Expedia-hotel and Airbnb-paste fixtures are read. That covers:
   - `Arrival date:` and `Departure date:`;
   - `Check In:` and `Check Out:` as two words;
   - day-first slash dates (`14/04/2027`) and `21-Apr-2027`;
   - a time after a comma (`2 Apr 2027, 2pm`);
   - a yearless date in a forward (`Sat, 27 Mar`), with the year from the forwarded date;
   - a range (`12–15 Apr 2027`).
2. **A property name ends before the verb.** `Hilton Brisbane has been updated` reads as `Hilton Brisbane`.
3. **Air New Zealand's stacked layout:** the number on its own line, then `Depart <town> <time> <date>` and `Arrive <town> <time> <date>`, with no year. Both legs of my fixture are read.
4. **Car hire:** `Collection` and `Drop-off`, with the place before the date and time. The Europcar fixture is read.
5. **Rail from text:** a route line, a date line, then `Departs` and `Arrives`. The NSW TrainLink fixture is read.
6. **Care homes are not stays.**
   - A property named as aged care, respite or a nursing home creates nothing.
   - `Resident:` is read as a name, like `Guest:`.
   - Test: the respite fixture gives nothing.
7. **A round note** with the production `/healthz` readings from section 3.
8. **`/healthz` answers within 2 seconds.** While the self-test runs it reports `reader: "testing"`.
9. **Test servers take a free port.** Ask the system for one (listen on port 0), or retry on `EADDRINUSE`. This is for every test helper that starts a server, not only the itinerary ones.

## 6. Decisions

| # | Point | Decision |
|---|---|---|
| 1 | Go-live of slice 4 with the done-check at 76.1% | **Go live now.** Both safety lines hold and it reads more than what is live. No accuracy is claimed anywhere in the app, and every reading waits for the doctor. The done-check stays open until a fresh set reaches 80% |
| 2 | No template is verified | **Accepted**, as decided on 30 Nov. Real samples are still the biggest lift, and they need Angus (Q3) |
| 3 | Changes and cancellations are read but not applied | **Accepted.** That is slice 5 |
| 4 | Towns are read only inside airline mail | **Accepted.** A pasted itinerary with towns and no sender is missed; that is the safe side. Fix 3 is inside Air New Zealand's own mail, so it does not widen this |
| 5 | Spec 4.4 rule 1 and the confidence line | **Accepted as written** |
| 6 | The reader-mode fix | **Accepted**, with fix 8 and the production readings |
| 7 | `The Tasman` against `The Tasman, Hobart` | **Either is acceptable.** I will not hold a point on it next time |
| 8 | How slice 4 closes | The engineer makes fixes 1 to 8. I write a new unseen set at the slice 5 review. At 80% or more, with 0 wrong-and-filed and 0 negatives with items, slice 4 is done |

## 7. For slice 5

Start when fixes 1 to 8 are in and the suites are green. Carry these:

- A change notice updates the booking held; today only the new booking is read.
- The check-in reminder for a known leg updates and never duplicates.
- The 14-day rule for unconfirmed text readings is slice 9's, unchanged.
- 4.5 KB of first-load budget is left.

Recommended reviewer: Angus, on his return, for decision 1.
