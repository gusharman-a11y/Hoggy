# Itinerary build, round 10: slice 5 (lifecycle and matching)

Internal. Engineering note for the PM. Branch `feature/itinerary`, after merging `origin/data-combined` (a fast-forward: improve round 1 and the latest data were already in). Slice 6 has not started.

Mail is still not live (`HOGGY_MAIL_LIVE` off in production; hoggy.app is not registered). The webhook path was built and tested end to end locally with fixtures.

`app.js` changed in three lines only, because feature/improve-2 is working in it:
- one action prefix routed to the doors module;
- the two "to check" counts.

## What was built

| Part | Where | What it does |
|---|---|---|
| Lifecycle | `lib/itinerary-lifecycle.js` (new, pure) | Matches a reading to the bookings held, then decides link, fill, change, older or new; history and the S5 buttons |
| Dedupe and change (4.3) | `findMatch()`, `compare()`; applied in `ingest()` | See "Dedupe and change" below |
| Cancellations (4.3) | Readers report what a cancellation names; `cancelMatches()` | See "Cancellations" below |
| Trip matching (4.6) | `matchTrip()` | See "Trip matching" below |
| History and buttons | `PATCH /api/itinerary/items/:id` | `undo`, `useEmail`, `keep`. `confirm` (Looks right) is also Keep change and Keep mine |
| S5 | `itin-doors.js` | Each reason has its pair of buttons, and the why lines show what changed (see "S5 buttons") |
| Sender list (5.8, Q7, S8) | `GET`/`POST`/`DELETE /api/itinerary/senders` | See "Sender list" below |
| Webhook (4.8) | `server.js` `itineraryFromMail()` | See "The webhook" below |

### Dedupe and change (4.3)

- **Matching:**
  - by dedupe key;
  - for flights, a different reference or a different passenger surname is a different booking (two travellers are never merged);
  - a reschedule is the same reference **and the same route**.
- **What a match does:**
  - Equal fields: the source is linked.
  - Empty fields only (a reminder, a boarding pass): they are filled, with no review.
  - A changed field from a later email: the field is updated, the old value goes into `history`, and the booking gets `Changed` and waits.
  - A field the doctor typed is never overwritten. The email's value goes into history, with `Typed by you`.
  - An older email changes nothing.
  - A stay under a second reference (the agent's and then the hotel's) keeps both, in `providerRef` and `details.agent_ref`.

### Cancellations (4.3)

- **What the readers report:**
  - text notices ("has been cancelled", "we've cancelled", "will no longer operate", "cancellation confirmed", or a cancel subject);
  - `.ics` `METHOD:CANCEL` and `STATUS:CANCELLED`;
  - schema.org `ReservationCancelled`.
- **Not a cancellation:** "Free cancellation until…" and cancellation-policy lines.
- **When it names a booking held:** that booking becomes `cancelled`, waits in review with `Cancelled`, and stays listed.
- **When it names nothing held:** nothing is created and nothing is kept.

### Trip matching (4.6)

Rules, first match wins:
1. The `+tag`, `MailboxHash` or `#tag` names a trip.
2. A conference registration names a Hoggy conference (`RV.mentions`) with dates inside that edition.
3. Exactly one trip whose window holds the date, with:
   - flights, rail and car hire: one end within 150 km of the conference;
   - stays: in the conference city, or within 50 km;
   - stays with no coordinates: the window alone, if only one trip overlaps.
4. Otherwise unfiled, with `Which trip?`.

A trip the doctor picked in the app still wins. Unfiled bookings are matched again on every `GET /api/itinerary`.

### S5 buttons

| Reason | Buttons |
|---|---|
| `Changed` | `Keep change` / `Undo` |
| `Cancelled` | `Remove` / `Keep` |
| `Typed by you` | `Keep mine` / `Use email` |
| `New sender` | `Add <address>` (one tap) |

The why lines show "Was start: Tue 16 Feb 2027 10:00" for a change, and "The email says …" for a typed value. A cancelled booking waiting in review now shows in Needs review and in the "N to check" count.

### Sender list (5.8, Q7, S8)

- The account email is always on it; the list holds up to 20 more addresses.
- Mail from any other address never files itself: `New sender`.
- Adding the address clears `New sender` from the bookings that came from it.
- The list sits in the Add sheet's forwarding row, so it shows only when mail is live.

### The webhook (4.8)

- **Addresses:** `dr-<hex>+<tag>@` is accepted, and so are `MailboxHash` and a `#tag` in the subject.
- **Message:** `RawEmail` is used when present; otherwise the message is rebuilt from `TextBody`, `HtmlBody` and the attachments (`buildMessage()` in `lib/mime.js`).
- **Reading:** deterministic readers only, with the 5 s ceiling, the same caps as an upload, and the sender list.
- **Receipts:** `ingest()` runs before the receipt code, which is untouched. Its answer is the same, and a failure is logged by name only.

## Gate 5.2

Every row is a test in `tests/itinerary.test.js` (the three `Gate 5.2:` tests):

| Case | Expect | Result |
|---|---|---|
| Same email forwarded twice | 1 item, second call `duplicate` | Pass |
| Airline confirmation, then its check-in reminder | 1 item per leg; seat filled; no review | Pass |
| Booking.com confirmation, then the hotel's own | 1 stay; both references kept | Pass |
| Schedule change (same reference, new time) | 1 item, new time, history has the old time, `Changed`; `Undo` restores it | Pass |
| Reschedule to another flight number and date | 1 item, updated, not 2 | Pass |
| Older email arrives after a newer one | Item unchanged | Pass |
| Doctor edited the time, then a confirmation with another time | Doctor's value kept; `Typed by you` (and `Use email` applies the email's) | Pass |
| Cancellation | `cancelled`, in review, still listed; `Keep` restores `active`; `Remove` deletes | Pass |
| Cancellation for an unknown booking | No item | Pass |
| Two travellers on one reference, different surnames | Not merged; `Different name` on the other | Pass |
| Two flights overlapping in time | Both kept; `Clashes` | Pass |
| Return flight for trip A arrives with `+tagB` | Filed to B; `Outside trip dates` | Pass (through the webhook) |

**The webhook journey (60 s):**
- **Unit test:** a posted email is in the trip at once, through `MailboxHash` and through `#tag`, with `RawEmail` or the rebuilt message. Mail from a new sender waits, and adding the address clears it. The receipt inbox still gets the mail, and a wrong secret is still refused.
- **Browser journey** (`itinerary-trip.js`, all four viewports):
  - a forwarded email posted to `/api/inbound/email` shows on the trip page within 60 s;
  - a later schedule change shows its card with `Keep change`, `Undo`, `Edit` and "Was start: …", and Undo restores the time;
  - a cancellation shows `Cancelled` on the row, its card has `Remove` and `Keep`, and Remove deletes it.

`tests/receipts.test.js`, `tests/reviews.test.js` and `tests/hoggy.test.js` are unchanged in this slice (0 lines of diff since the merge) and green.

## The boarding-pass finding (your question)

During the journey, the boarding-pass upload stopped showing `Added · QF 527`. **It was a bug, not the dedupe working.**
- The doctor had typed QF 504 Sydney to Brisbane under reference Q7XK2M. The pass is QF 527 Brisbane to Sydney under the same reference: the return leg.
- My first reschedule rule allowed "one booking under this reference, whatever the route", so the return leg was treated as a reschedule of the outbound one.
- **Fixed:** a reschedule must keep its route. Another route under the reference is another leg.
- The e2e keeps its `Added · QF 527` check unchanged, and a unit test pins the rule (`a return leg under the same reference is a second leg`).

One test had to change for real. In the r5b fallback test, a synthetic pass and a synthetic Qantas email share a reference and route on different dates, which is now correctly a reschedule. The pass is imported into its own account there, and the comment says why.

## Also fixed (the r9 open point, and one more)

- **`courses-flow`** stubs every request that is not to the local server, turns off Chromium's network prediction, and lists any outside host it stubbed. It now reports "no outside requests".
- **`a11y.js`** had the same problem, and worse: `bypassCSP` let organisers' images through, and one run sent 25 connections to med-gakkai.jp and others. One earlier run also ended oddly. It now has the same stub, and passes with no outside requests.

## Runs (final hash)

| Run | Result |
|---|---|
| `NO_PROXY=localhost,127.0.0.1 npm test` (six score gates) | 231 tests: 229 pass, 0 fail, 2 skipped; exit 0 |
| `tools/itinerary-hostile.js --gate` | 58 inputs, slowest 217 ms, 0 threw, 0 hung |
| Postgres suite (throwaway PG 16 under `/var/tmp/pg-itin`, stopped and deleted) | 218 tests: 217 pass, 0 fail, 1 skipped |
| e2e `itinerary-trip.js` | Pass at 390×844 and 1280×900, light and dark; 0 console errors; axe serious/critical 0 |
| `a11y.js` | 0 serious/critical (three runs after the stub) |
| `snap-flow`, `hospital-flow`, `mail-hidden`, `client-ready`, `courses-flow` | Pass |

Scores are unchanged: committed corpus 100%, r5 99.2%, r5b 100%, r5c 100%, r8 99.5%; 0 wrong-and-filed and 0 negatives with items in each.

Screenshots are in `docs/pm/shots/r10/`:
- `r10-changed-*`: the S5 card for a schedule change, with before and after;
- `r10-cancelled-*`: the card for a cancellation.

## Deviations and open points

1. **A cancellation for an unknown booking keeps nothing.** Spec 4.3 says it is kept as a source. I followed your r5 decision 6 (no original without a booking).
2. **`New trip` for a registration with no trip** (rule 2's offer) is not built. The booking waits unfiled with `Which trip?`, and is filed once the trip is added. I'd add it in slice 6 or 9.
3. **The sender list lives in the Add sheet**, not under You → Itinerary, to keep `app.js` changes small while improve-2 works there. It shows only when mail is live.
4. **The `+tag` address now reaches the receipt inbox too.** The address pattern change means `dr-<hex>+<tag>@` mail, refused before with "no matching inbox", now also goes to receipts. The spec asks for that address; receipts for plain addresses are unchanged.
5. **A changed booking's card can show "Read from an import: check each detail"** next to its change lines: the change replaced the start field's source and its stored why lines. It is harmless, but it is noise.
6. **Re-matching unfiled bookings** runs on each list fetch, 50 at a time.
