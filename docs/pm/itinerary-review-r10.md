# Itinerary review, round 10: slice 5 (lifecycle and matching), and slice 4 closed

Internal. PM review under Angus's delegation. 4 Dec 2026. Branch `feature/itinerary` at 770fd55. Spec: `docs/pm/itinerary-spec.md`. Engineer's note: `docs/pm/itinerary-build-r10.md`.

**Slice 4: done-check met. Closed.** A fresh unseen set of 41 fixtures scores **84.8% of critical fields** (189 of 223) against a target of 80%, with **0 wrong-and-filed**.

**Slice 5: pass with fixes.** Every Gate 5.2 row passes, and so did my own chains: confirm, change and cancel; out-of-order mail; duplicates; overlapping trips; tags; an unknown sender. One thing is wrong: **the cancellation rule fires on mail that is not a cancellation.**
- Of seven decoys that are not cancellations, three marked a held booking `Cancelled`.
- A fourth swallowed a new booking whose subject said "free cancellation".
- The other three were handled correctly.

Slice 5 does not go live until fixes 1 to 7 are in. They need no PM round: my sequences become tests, and a green `npm test` is the acceptance. **Slice 6 (Share) may start once they are in.**

## How this was checked

- Read `lib/itinerary-lifecycle.js` and the webhook path in `server.js`.
- Built a new unseen booking set: `/var/tmp/pm-heldout10`, from `/var/tmp/pm-probes/heldout10.js`. 34 booking fixtures holding 43 bookings, and 7 negatives. All synthetic.
- Ran 34 forwarded emails through the webhook on a live local server with mail switched on, as two doctors with three trips (`/var/tmp/pm-probes/life.js`). Then a further 9 as a third doctor, for decoys and a stranger's change.
- Pressed every Needs review button at 390×844 and checked the stored result after each.
- Ran the suites, the browser journeys, the a11y run and the hostile gate.
- **Not done:**
  - A real mail provider. Mail is not live; the webhook was driven by my own posts.
  - Real vendor mail.
  - Desktop width for the Needs review buttons. The engineer's journey covers it.

### Runs (at 770fd55)

```
NO_PROXY=localhost,127.0.0.1 npm test   (six score gates)
# tests 231
# pass 229
# fail 0
exit 0

node tests/run-pg.js   (throwaway Postgres 16, port 5434; stopped and deleted afterwards)
# tests 218
# pass 217
# fail 0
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
node tests/e2e/courses-flow.js    ok; no outside requests
node tools/itinerary-hostile.js --gate
58 inputs; over 20 s or died: 0 []; 2 to 20 s: 0 []; threw out of read(): 0 []
```

Both suites passed first time. The free-port fix from round 8 has ended the start-up flakes.

## 1. Slice 4: the fresh held-out set

```
Fixture                                    Type       Expected  Found   Critical  Wrong+filed  Extra
air-new-zealand/regional-raw               booking           1      1        6/6            0      0
air-new-zealand/route-heading-towns-gmail  booking           2      2      12/12            0      0
air-new-zealand/trans-tasman-apple         booking           2      2      12/12            0      0
airbnb/queenstown-gmail                    booking           1      0        0/4            0      0
airbnb/room-arrow-outlook                  booking           1      0        0/4            0      0
booking-com/dates-changed-outlook          booking           1      1        3/4            0      0
booking-com/langham-gmail                  booking           1      0        0/4            0      0
booking-com/sudima-html-raw                booking           1      0        0/4            0      0
car-hire/avis-date-time-labels-apple       booking           1      0        0/6            0      0
car-hire/budget-nz-one-way-gmail           booking           1      1        6/6            0      0
car-hire/thrifty-table-raw                 booking           1      1        6/6            0      0
conference/badge-with-ics-raw              booking           1      1        3/3            0      0
conference/cross-month-raw                 booking           1      1        3/3            0      0
conference/ticket-order-gmail              booking           1      0        0/3            0      0
expedia/package-with-years-gmail           booking           2      2      10/10            0      0
expedia/wotif-wellington-apple             booking           1      1        4/4            0      0
hotels/hyatt-hyphen-apple                  booking           1      0        0/4            0      0
hotels/marriott-us-dates-raw               booking           1      1        4/4            0      0
hotels/motel-sentence-outlook              booking           1      0        0/4            0      0
hotels/pullman-gmail                       booking           1      1        4/4            0      0
jetstar/arrow-times-gmail                  booking           1      1        6/6            0      0
jetstar/flight-1-of-2-outlook              booking           2      2      12/12            0      0
jetstar/nz-domestic-raw                    booking           1      1        6/6            0      0
negatives/hotel-newsletter                 negative          0      0        0/0            0      0
negatives/insurance-certificate            negative          0      0        0/0            0      0
negatives/outpatient-booking               negative          0      0        0/0            0      0
negatives/points-earned                    negative          0      0        0/0            0      0
negatives/refund-processed                 negative          0      1        0/0            0      1
negatives/roster                           negative          0      0        0/0            0      0
negatives/seat-selected                    negative          0      0        0/0            0      0
qantas/date-heading-html-raw               booking           2      2      12/12            0      0
qantas/one-line-paste                      booking           1      1        6/6            0      0
qantas/qantaslink-labelled-gmail           booking           2      2      12/12            0      0
qantas/travel-agent-apple                  booking           2      2      12/12            0      0
rail/queensland-rail-overnight-gmail       booking           1      1        5/5            0      0
rail/vline-one-line-outlook                booking           1      1        5/5            0      0
structured/air-nz-pass                     booking           1      1        6/6            0      0
structured/hotel-stay                      booking           1      1        4/4            0      0
virgin-australia/column-table-raw          booking           2      2      12/12            0      0
virgin-australia/departing-flight-gmail    booking           2      2      12/12            0      0
virgin-australia/was-now-outlook           booking           1      1        6/6            0      0
Total                                                       43     36    189/223            0
Critical fields right 84.8% (target 95) · item count right 78% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 1 (target 0)
```

| Measure | Target (held-out) | Result |
|---|---|---|
| Critical fields exactly right | ≥ 80% | **84.8%. Pass** |
| Item count right per fixture | ≥ 75% | 78%. Pass |
| Wrong-and-filed | 0 | **0. Pass** |
| Negatives creating an item | 0 | 1. It waits in review (below) |
| Every wrong or partial reading in review | all | Pass. Three items filed themselves: a wallet pass and two calendar files, all right |

The done-check in the build order is "at least 80%, 0 wrong-and-filed". It is met, so slice 4 closes.

**Read correctly: 26 of 34 booking fixtures.**
- All 13 flight fixtures, including:
  - a travel agent's itinerary with two references;
  - Air New Zealand route headings with towns;
  - a one-line paste;
  - an HTML column table;
  - a "new flight" and "original flight" notice.
- Both rail fixtures, one of them overnight.
- Two of the three car fixtures.
- Two of the three conference fixtures.
- The pass and the stay calendar file.
- Marriott, Pullman, Wotif, and the Expedia package (flight and hotel both).

**Missed, each `No booking found`: 8.**

| Fixture | What it could not read |
|---|---|
| Airbnb, check-in and checkout stacked | The date on the line under the label |
| Airbnb, dates joined by an arrow | `Sat 26 Jun 2027 → Mon 28 Jun 2027` |
| Booking.com, The Langham | `Check-in  Wednesday, 9 June 2027 (14:00 - 00:00)` after the name and address |
| Booking.com, Sudima, HTML table | Label and value in separate cells |
| Hyatt | `Check-in Date: 12-Jul-2027` |
| A motel writing a sentence | `from Friday 9 July 2027 to Sunday 11 July 2027` |
| Avis | `Pick-Up Date/Time:` on its own line, apart from the place |
| A ticketing site's order for a conference | No "registration" wording |

One partial: the Booking.com date change read the right dates and number with the name `The Langham`, where I expected `The Langham, Melbourne`. By r8 decision 7 either is acceptable; the tool counts it as a miss, so the true figure is a little above 84.8%.

**The negative that made a booking.** A refund notice says a flight "was removed from your booking at your request" and names the whole flight. It was read as an active flight that waits in review. That is a cancellation of one leg, so it belongs to the lifecycle rules: fix 2.

Stays are still the weak kind: 6 of the 8 misses. They go to slice 9's hardening list, not back into slice 4.

## 2. Slice 5: Gate 5.2

Every row is a committed test, and all pass in `npm test` and on Postgres. I re-ran each case with my own mail through the webhook.

| Case | Result | My own run |
|---|---|---|
| Same email forwarded twice | **Pass** | Same bytes twice, then the same booking in a Gmail wrapper: 1 item |
| Confirmation, then its check-in reminder | **Pass** | Seat 14C filled on the right traveller; no new item, no new reason |
| Agent's confirmation, then the hotel's own | **Pass** | Committed test only |
| Schedule change | **Pass** | 07:05 became 09:10; history holds the old times; `Changed` |
| `Undo` | **Pass** | Pressed on a phone: the booking went back to QF560 on the 19th |
| Reschedule to another number and date | **Pass** | QF560 on the 19th became QF562 on the 20th: 1 item. The outbound leg under the same reference stayed a second item |
| Older email after a newer one | **Pass** | The change (5 Feb) arrived first, the confirmation (1 Feb) second: the time stayed 10:30 |
| Doctor's typed time, then an email | **Pass** | Typed 07:05 kept; `Typed by you`. `Use email` then set 07:35 |
| Cancellation | **Pass** | `Cancelled`, in review, still listed. `Keep` restored it; `Remove` deleted it after a confirm |
| Cancellation for an unknown booking | **Pass** | Nothing created |
| Two travellers on one reference | **Pass** | 2 items; `Different name` on the other traveller's |
| Two flights overlapping | **Pass** | `Clashes` on both, worked out across time zones |
| Return flight with `+tagB` | **Pass** | A flight dated June sent with another trip's `#tag`: filed there, `Outside trip dates` |

A confirmation forwarded again after its cancellation did not bring the booking back.

## 3. Trip matching and the webhook

Three trips: Brisbane 17–19 Feb, Auckland 3–6 Mar, Wellington 4–7 Mar. The last two overlap.

| Mail | Expected | Result |
|---|---|---|
| SYD to AKL, 2 Mar | Auckland trip | **Right** |
| A stay at Rydges Wellington, 4–7 Mar | Wellington trip | **Right** |
| A stay with no place, 4–6 Mar, inside both windows | No trip, `Which trip?` | **Right** |
| AKL to WLG, 4 Mar, touching both cities | No trip, `Which trip?` | **Right**. It did not guess |
| MEL to PER with the Brisbane trip's `+tag` | Brisbane trip | **Right** |
| `MailboxHash` naming the Wellington trip | Wellington trip | **Right** |
| A `+tag` that names no trip | Falls back to the rules | **Right**: Brisbane, by rule 3 |
| A `+tag` and two `#tags` that disagree | The `+tag` wins | **Right** |
| Wrong secret; unknown address | 401; 202 with no detail | **Right** |
| Mail from an address not on the list | Waits, `New sender` | **Right**, including a calendar file that would otherwise file |
| Adding that address | `New sender` clears | **Right**. The calendar-file flight then filed |
| A bad address, or markup, added to the list | Refused | **Right**: 400 |

The receipt path still runs: every forward also made a row in the receipt inbox.

The server log held no booking or patient text.

## 4. What fails

### A. The cancellation rule fires on mail that is not a cancellation

Nine cases. Seven are decoys, one is a real cancellation, and one is a refund notice from the held-out set.

| # | Mail | Result |
|---|---|---|
| 1 | A confirmation with a "Free cancellation until 14 February" paragraph | Right: the stay is created |
| 2 | "Your flight is unaffected by the cancellations at Sydney today" | Right: nothing changes |
| 3 | "You can change or cancel your booking in the app. Cancellation fees may apply" | Right: nothing changes |
| 4 | A real cancellation | Right: `Cancelled` |
| 5 | **Subject `Reminder: free cancellation ends soon`**; body "You can still cancel free of charge until 14 February" | **The stay is marked `Cancelled`** |
| 6 | **"We could not process your cancellation request. Your booking remains confirmed"** | **The flight is marked `Cancelled`** |
| 7 | **A cancellation-policy email**: "cancel before 6 pm on 15 February for a full refund. If cancelled later, the first night is charged" | **The stay is marked `Cancelled`** |
| 8 | **A new booking whose subject is `Booking confirmation (free cancellation)`** | **Nothing is created.** The doctor is told nothing |
| 9 | A refund notice: a flight "was removed from your booking at your request" | An active flight is created (section 1) |

- In cases 5 to 7 the booking shows struck through with `Cancelled`, and waits in review. `Keep` restores it and nothing is deleted. But a doctor who sees `Cancelled` on a flight they hold will believe it.
- Case 8 is already live. The "cancel in the subject" rule dates from round 6, and it applies to an uploaded `.eml` today.

### B. A stranger can change or cancel a held booking

- Mail from an address not on the doctor's list cancelled a held flight. The reasons were `Check details` and `Cancelled`, with no `New sender`.
- A change notice from a stranger was applied: the flight moved from 09:05 to 21:00, with `Changed` and no `New sender`.
- Both wait in review and both can be undone. But the card does not say the mail came from an address the doctor has never used.

### C. A patient letter still lands in the receipt inbox

- I forwarded a discharge summary through the webhook. The itinerary kept nothing, as designed.
- The receipt path, which is older and unchanged, made its usual row: subject `Fwd: Discharge summary`, sender, date. Had the letter been an attached PDF, the file would be stored there too.
- The app then showed a toast: `15 receipts arrived by email`.
- Mail is not live, so no doctor can reach this today. It must be closed before mail is switched on.

### D. Smaller faults

- **`Original` is 19 px tall** on every Needs review card. The Gate 5.6 line is 44 px.
- **A changed card shows `Read from an import: check each detail`** beside its change lines. The engineer listed this as noise; it is.
- **`Time zone not known` on `Sofitel Brisbane Central`**, whose email gave `249 Turbot St, Brisbane City QLD 4000, Australia`. The address under the property name was not read, and the trip's country was not applied after the trip was matched.

## 5. Required fixes

Each needs a test. The nine cases in 4A and the two stranger cases are the tests.

1. **A cancellation is a statement, not a word.**
   - It needs "has been cancelled", "we've cancelled", "cancellation confirmed", "will no longer operate" or "was removed from your booking", beside the reference or the flight.
   - These never count:
     - "cancel" or "cancellation" in a subject alone;
     - "free cancellation", "can still cancel", "to cancel", "cancellation policy", "cancellation fees", "if cancelled";
     - a cancellation that is refused or "remains confirmed".
   - Test: decoys 5, 6 and 7 leave the booking active. Decoy 8 creates the stay.
2. **A notice that one flight was removed cancels that leg**, when it is held, and creates nothing when it is not. Test: decoy 9, both ways.
3. **Mail from an address not on the list that changes or cancels a held booking carries `New sender`,** with the why line `From an address you have not forwarded from`. Test: both stranger cases.
4. **Patient mail keeps nothing anywhere.** When the reader flags patient mail, the receipt path makes no row and stores no file. Test: the forwarded discharge summary leaves the receipt inbox count unchanged. This is due before mail goes live, and is cheap enough to do now.
5. **`Original` has a 44 px tap height** on a phone.
6. **A changed card shows its change lines only**, not `Read from an import`.
7. **A stay reads the address line under its name, and takes the trip's country once a trip is matched.** Test: the Sofitel stay shows AEST and no `Time zone not known`.
8. **A round note.**

## 6. Decisions

On the engineer's deviations:

| # | Deviation | Decision |
|---|---|---|
| 1 | A cancellation for an unknown booking keeps nothing, though spec 4.3 says it is kept as a source | **Accepted.** My r5 decision 6 stands: no original without a booking. Spec 4.3 changes to match |
| 2 | No `New trip` offer from a registration with no trip | **Accepted for now.** It waits with `Which trip?` and files once the trip is added. Build the offer in slice 9 |
| 3 | The sender list lives in the Add sheet, not under You → Itinerary | **Accepted for now.** S8 still asks for it under You; move it in slice 9, when improve-2 is out of `app.js` |
| 4 | `+tag` mail now also reaches the receipt inbox | **Accepted.** The spec asks for that address, and a booking email is often a receipt too |
| 5 | The redundant line on changed cards | **Not accepted:** fix 6 |
| 6 | Unfiled bookings are matched again on each fetch, 50 at a time | **Accepted** |

Other decisions:

| # | Point | Decision |
|---|---|---|
| 7 | Slice 4's done-check | **Met and closed** at 84.8%, 0 wrong-and-filed |
| 8 | The stay misses | Go to slice 9's hardening list, with the eight fixtures above. No further held-out round for slice 4 |
| 9 | A stranger's change or cancellation | **Applied, flagged and undoable**, not blocked. Blocking would lose a real change sent from a second mailbox. The flag is the fix |
| 10 | Every forward also becomes a receipt row, and the toast counts them | **Kept** for bookings. Review the toast wording before mail goes live |
| 11 | Reasons pile up on one card (`Check details`, `Changed`, `Cancelled`) | **Accepted.** Each has its why line |

## 7. Where things stand

| Line | State |
|---|---|
| Slice 4 done-check | **Met** |
| Slice 5 done-check: every row of 5.2 | **Pass** |
| Slice 5 done-check: a posted fixture in the trip within 60 s | **Pass.** At once in my runs and in the journey |
| Slice 5 done-check: receipts, reviews and hoggy tests unchanged and green | **Pass** by the engineer's diff claim and the green suites. I did not re-diff those files |
| 5.8 Mail from an address not on the list never files itself | **Pass** for new bookings. Fix 3 for changes and cancellations |
| 5.6 Tap targets | Fix 5 |

**Go-live:** after fixes 1 to 7, on a green `npm test` that includes my sequences. **Slice 6:** may start then.

Recommended reviewer: Angus, on his return.
