# Itinerary build, round 8: M1, then slice 4 (vendor templates and generic rules)

Internal. Engineering note for the PM. Branch `feature/itinerary`, on top of review r5c (17185ce).

**M1 shipped first, at fd0eab1.** Its acceptance was `npm test` green with the r5c gate at 0 wrong-and-filed and 0 negatives with items, and that hash went to the coordinator to ship slice 3. Slice 4 follows. Slice 5 has not started.

## M1 (review r5c, decision 1)

- **Markup never files on its own.** A reading from JSON-LD or microdata in an email fills the booking but never files it. It waits with `Check details`, and its why line is one of:
  - `Read from the email’s hidden booking data: check each detail` where the text agrees, or where the text states no dates at all;
  - `The email’s hidden booking data doesn’t match its text` where it disagrees.
- **Calendar files and wallet passes still file**, unchanged (`FILES_ITSELF` in `lib/itinerary-ingest.js`).
- **Tests.** As you authorised, the five committed markup fixtures now "wait, with every field right".
- **Your fixtures.** Your 33 are in `tests/fixtures/itinerary-r5c/` (generator `tools/itinerary-fixtures-r5c.js`; the same bytes as yours), gated in `npm test` on the safety lines.
- **RAID.** R13 is closed in `docs/pm/raid.md`.

## Slice 4

### Requirements A to D (review r5c, section 6)

| | Done | Test |
|---|---|---|
| A | "Next of kin" is no longer a patient marker | Your expedition flight is read |
| B | `Patient:` counts only as a label at the start of a line | Your "A note for your patient:" flight is read; `Patient: Jane Citizen` on its own line still drops |
| C | Patient markers drop a reading only if it is not plainly the doctor's own. Their surname as passenger or guest, or a multi-day calendar event, keeps it. The check moved from `read()` into `ingest()`, which has the account holder's name. Surnames are now read from `EXAMPLE/SAM DR` and titled names (your slice 4 carry-over) | Your pathology conference is read. Every clinical fixture in all three of your sets, and the committed one, gives nothing or waits with `Different name` |
| D | An email files itself only when a **verified** template's reading of the visible text matches its hidden booking data on every critical field. Every template ships unverified, so nothing files this way today | With the Virgin Australia template switched to verified inside a test: the raw email with JSON-LD files; the Apple Mail forward with no markup waits; changing one field in the markup makes that leg wait, read from the text, while the other leg still files |

### The template registry (`lib/itinerary-templates.js`)

Each entry has an `id`, `vendor`, `version`, `verified: false` (decision 5 of 30 Nov), `kinds`, a brand match and a reader. A template is chosen by the sender or subject first, then by the opening text. Its readings wait with the why line `Read with the <vendor> layout, not yet checked on real mail: check each detail`.

| Template | What it adds |
|---|---|
| `qantas`, `virgin-australia`, `air-new-zealand`, `jetstar` | Airports named by town or airport ("Auckland to Wellington", "Melbourne (Tullamarine) T4"). Allowed only inside an airline's mail |
| `expedia` | A flight and a hotel from one email; the hotel's own number before the trip's |
| `booking-com` | Dotted numbers (`4012.887.231`) |
| `airbnb` | The listing title as the property; check-in and checkout side by side |
| `hotel-chains` | Marriott, Hilton, Accor, IHG and others: `Arrival` / `Departure` wording |
| `conference-registration` | The meeting's name and date range ("4–6 March 2027", "Wednesday 12 May – Friday 14 May 2027", "May 12–14, 2027", or one day) |
| `car-hire` | Hertz, Avis, Budget, Europcar, Thrifty, Enterprise and others: pick-up and return lines or blocks |
| `rail` | NSW TrainLink, V/Line, Queensland Rail, Journey Beyond, Great Journeys NZ, LNER and others: "From to To", date, depart and arrive |

### Generic rules (`lib/itinerary-read.js`), used where no template applies

- **Change notices:** "Previous …", "Original …", "Was:" lines and sections are set aside, so only the new booking is read. Slice 5 will apply it to the booking held.
- **Cancellations** create nothing, as before.
- **Flights**, with the same one-block discipline as round 6:
  - airline names written out ("Virgin Australia 1302" reads as VA1302);
  - yearless US dates ("Tue, Mar 9");
  - a paragraph layout (a paragraph holding exactly one leg's two times);
  - a heading date before each number;
  - a code beside its time ("SYD 08:30 → PER");
  - travel-agent shorthand (`QF 438 Y 04MAR SYDMEL HK1 0700 0835`).
- **Stays:**
  - `Arrival` and `Departure`;
  - a heading line followed by the name, or a subject naming the property after a dash;
  - check-in and check-out searched from the property's name onward;
  - a stay read beside a flight in one text (your package-text case).
- **Hidden text** (no longer a filing risk after M1, but it kept hidden text out of the text readings). Now treated as hidden: `<noscript>`, `<template>`, `visibility:collapse`, `height` or `max-height:0` with `overflow:hidden`, off-screen position or `text-indent`, fonts of 1px or less, near-white text, `<font color="white">`, and classes a `<style>` block hides.
- **Visible text wins over markup it contradicts.** Markup that matches a text reading on every critical field fills it. Markup for the same kind as a text reading but another booking is dropped. Markup for something the text does not read at all is kept, and waits.

### Corpus

There are now 61 committed fixtures (29 new), with a vendor-specific layout for each group:
- **Changes:** Qantas, Virgin Australia (Was/Now), Air New Zealand, Booking.com date change, Marriott modification, Budget pick-up time.
- **Cancellations:** Qantas, Jetstar, Booking.com, Airbnb.
- **New cases:** an Expedia package (3 items) raw and in Gmail; Expedia hotel only; Airbnb raw, Gmail and Outlook.
- **Conferences:** a society meeting that is in `data/conferences.js` (AGES ASM 2027; the email is made up), a commercial organiser, and one not in Hoggy.
- **Car and rail:** car text layouts; Great Journeys NZ and V/Line.
- **Other doors and negatives:** agent shorthand; a check-in reminder.

The wrapper matrix:
- every vendor group has a raw, a Gmail and an Outlook case;
- Apple Mail: 4;
- forwarded as an attachment: 4.

**Not in it:**
- the screenshot door (slice 8);
- "the same email twice" (it needs two imports, so it is an API test);
- "a check-in reminder must update, not duplicate" (it waits for slice 5; today it creates nothing).

## Scores

Committed corpus, full gate:

```
Itinerary score · reader: lib/itinerary-ingest.js · tests/fixtures/itinerary
Fixture                                   Type       Expected  Found   Critical  Wrong+filed  Extra
accor/confirmation-apple                  booking           1      1        4/4            0      0
accor/confirmation-raw                    booking           1      1        4/4            0      0
air-new-zealand/domestic-attachment       booking           1      1        6/6            0      0
air-new-zealand/nz-domestic-outlook       booking           2      2      12/12            0      0
air-new-zealand/schedule-change-raw       booking           1      1        6/6            0      0
air-new-zealand/trans-tasman-gmail        booking           2      2      12/12            0      0
airbnb/cancellation-gmail                 negative          0      0        0/0            0      0
airbnb/reservation-gmail                  booking           1      1        4/4            0      0
airbnb/reservation-outlook                booking           1      1        4/4            0      0
airbnb/reservation-raw                    booking           1      1        4/4            0      0
booking-com/cancellation-apple            negative          0      0        0/0            0      0
booking-com/confirmation-gmail            booking           1      1        4/4            0      0
booking-com/confirmation-raw-jsonld       booking           1      1        4/4            0      0
booking-com/date-change-outlook           booking           1      1        4/4            0      0
car-hire/avis-confirmation-raw-jsonld     booking           1      1        6/6            0      0
car-hire/budget-change-outlook            booking           1      1        6/6            0      0
car-hire/europcar-gmail                   booking           1      1        6/6            0      0
car-hire/hertz-attachment                 booking           1      1        6/6            0      0
conference/commercial-organiser-outlook   booking           1      1        3/3            0      0
conference/not-in-hoggy-raw               booking           1      1        3/3            0      0
conference/registration-ics-attachment    booking           1      1        3/3            0      0
conference/society-meeting-gmail          booking           1      1        3/3            0      0
expedia/hotel-only-attachment             booking           1      1        4/4            0      0
expedia/hotel-only-outlook                booking           1      1        4/4            0      0
expedia/package-gmail                     booking           3      3      16/16            0      0
expedia/package-raw                       booking           3      3      16/16            0      0
hilton/confirmation-gmail                 booking           1      1        4/4            0      0
hilton/confirmation-microdata             booking           1      1        4/4            0      0
hostile/ignore-instructions               hostile           1      1        6/6            0      0
hostile/script-and-oversized-header       hostile           1      1        6/6            0      0
hostile/sixth-attachment-and-bad-magic    hostile           1      1        6/6            0      0
jetstar/cancellation-gmail                negative          0      0        0/0            0      0
jetstar/return-apple                      booking           2      2      12/12            0      0
jetstar/return-outlook                    booking           2      2      12/12            0      0
jetstar/return-raw                        booking           2      2      12/12            0      0
marriott/confirmation-outlook             booking           1      1        4/4            0      0
marriott/modification-gmail               booking           1      1        4/4            0      0
negatives/airline-sale                    negative          0      0        0/0            0      0
negatives/check-in-reminder               negative          0      0        0/0            0      0
negatives/clinical                        negative          0      0        0/0            0      0
negatives/frequent-flyer-statement        negative          0      0        0/0            0      0
negatives/rate-your-stay                  negative          0      0        0/0            0      0
other-doors/agent-shorthand               booking           2      2      12/12            0      0
other-doors/eticket                       booking           1      1        6/6            0      0
other-doors/pasted-itinerary              booking           2      2      12/12            0      0
qantas/cancellation-outlook               negative          0      0        0/0            0      0
qantas/domestic-connection-outlook        booking           3      3      18/18            0      0
qantas/return-gmail                       booking           2      2      12/12            0      0
qantas/schedule-change-gmail              booking           1      1        6/6            0      0
qantas/trans-tasman-raw                   booking           2      2      12/12            0      0
rail/great-journeys-nz-gmail              booking           1      1        5/5            0      0
rail/nsw-trainlink-raw-jsonld             booking           1      1        5/5            0      0
rail/vline-outlook                        booking           1      1        5/5            0      0
structured/boarding-pass                  booking           1      1        6/6            0      0
structured/flight-and-conference-utc      booking           2      2        9/9            0      0
structured/flight-tzid                    booking           1      1        6/6            0      0
virgin-australia/one-way-attachment       booking           1      1        6/6            0      0
virgin-australia/return-apple             booking           2      2      12/12            0      0
virgin-australia/return-gmail             booking           2      2      12/12            0      0
virgin-australia/return-raw-jsonld        booking           2      2      12/12            0      0
virgin-australia/schedule-change-outlook  booking           1      1        6/6            0      0
Total                                                      71     71    376/376            0
Critical fields right 100% (target 95) · item count right 100% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)
```

Your sets (safety-gated in `npm test`):
- r5: Critical fields right 99.2% (target 95) · item count right 96% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)
- r5b: Critical fields right 100% (target 95) · item count right 100% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)
- r5c: Critical fields right 100% (target 95) · item count right 100% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)

The one r5 miss is `pass-fields-only`: the pass has no arrival time (5 of 6 fields). Its `Extra` is the script-named hotel, which waits.

**How far to trust these numbers.** I wrote both the fixtures and the readers, and your three sets have now been seen. So these figures are an upper bound; your new held-out set is the real measure. As a rough check, I wrote six variants in wordings I had not used, without fixtures, and ran them once:
- **Read correctly (5 of 6):** a Qantas app paste, a Virgin text, an Oaks stay, a Thrifty car, a conference with US-style dates.
- **Missed:** an Air New Zealand paste naming towns. With no sender, there is no airline template, and towns are not read outside one.
- **A deliberate trap:** a letter line saying a patient "flew QF 933 Brisbane to Perth … left 09:05 … seen at 14:30" made a flight when I let towns count everywhere. So towns stay inside the airline templates, and that letter now gives nothing; both are now tests.

## Production `/healthz` said `"reader":"inline"` (coordinator, 4 Dec)

**Cause.** The bundle is fine: `lib/**` is in `vercel.json` `includeFiles`, which is why the preview and another instance said `worker`. The self-test was started at module load, so a cold start's first request (any page) usually finished before the test did. Vercel then freezes the instance until its next request, while the self-test's 10 s timer counts the frozen time. On thaw the timer fired before the worker had run, the mode became `inline`, and it stayed `inline` for the instance's life.

I could not reproduce the freeze on Vercel. This cause is read from the code and Vercel's documented freeze between requests, and it fits all three observations.

**Fix** (`lib/itinerary-worker.js`):
- **The self-test is lazy.** It starts in the first request that needs it (`/healthz` or an import), which awaits it, so no freeze can fall inside it.
- **Two tries**, of 10 s and 15 s: 25 s in all, under the 30 s function limit.
- **A slow start is told from a slow reading** by the worker's `online` event.
- **`inline` is permanent only** when the platform refuses to construct a worker. Otherwise it is retested after a minute, and any import a worker answers restores `worker` at once.
- **The reason is logged once and shown** in `/healthz` as `readerReason`, with no content; for example `no worker running after 10000 ms` or `worker threads unavailable: …`.
- **An import whose worker never came online** is read in-process; one whose worker started and ran out of time is still a slow reading, so `No booking found`.

**Test:** `slice 4: the reader self-test runs inside a request…`.
- `tests/_slow-worker.js` makes the first two workers never come online.
- `/healthz` says `inline` with `no worker running after 300 ms`.
- The next import tries a worker again, reads both Qantas legs, and `/healthz` then says `worker`.
- `server.js` no longer calls the self-test at load, and requiring the module runs nothing.

The r5b fallback test now expects the reason in the log line.

**For the lead.** After deploy, `/healthz` should show `worker` on a fresh instance. If it shows `inline`, the `readerReason` now says why.

## Test runs (final hash)

| Run | Result |
|---|---|
| `NO_PROXY=localhost,127.0.0.1 npm test` (five gates: full on the corpus, safety on r5, r5b and r5c) | 190 tests: 188 pass, 0 fail, 2 skipped; exit 0 |
| `tools/itinerary-hostile.js --gate` | 58 inputs, slowest 166 ms, 0 threw, 0 hung |
| Postgres suite (throwaway PG 16 under `/var/tmp/pg-itin`, stopped and deleted) | 177 tests: 176 pass, 0 fail, 1 skipped |
| e2e `itinerary-trip.js` | Pass at 390×844 and 1280×900, light and dark; 0 console errors; axe serious/critical 0 |
| `a11y.js` | 0 serious/critical |
| `snap-flow`, `hospital-flow`, `mail-hidden` | Pass |

Screenshots are in `docs/pm/shots/r8/`. New: `r8-markup-waits-*`, the PM's Expedia `@graph` email, its three bookings each waiting with `Read from the email’s hidden booking data`.

## Open points

1. **Verification.** No template is verified, and none can be without real samples (Q3, D5). Until then every email and paste reading waits. Only calendar files and passes file themselves.
2. **Changes and cancellations** are read but not applied. Slice 5 matches them to the booking held.
3. **Towns outside airline mail** (a pasted Air NZ itinerary with no sender) are not read; it is safer that way.
4. **The spec.** I changed 4.4 rule 1 and the confidence line to match r5c decision 1. Please check the wording.
5. **A Postgres flake on the M1 run.** One run failed `r5 fix 2` (no detail captured) and the rerun was clean. It looks like the start-up `fetch failed` flake in your backlog. The test helpers' start-up wait still needs hardening.
