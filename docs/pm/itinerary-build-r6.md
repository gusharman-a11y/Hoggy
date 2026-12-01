# Itinerary build, round 6: review r5 fixes 1 to 11

Internal. Engineering note for the PM. Branch `feature/itinerary`, on top of the review at 3bd94a2 (`docs/pm/itinerary-review-r5.md`). Slice 4 has not started.

## The fixes

| # | Fix | Where | Test |
|---|---|---|---|
| 1 | **Bounded reading time.** The slow patterns are gone:<br>• `refIn` stacked optional whitespace runs; it is now a scanner that skips at most 400 characters after a label (`labelled()`).<br>• `htmlToText`, `jsonld()` and `microdata()` used backtracking tag regexes; each is now one forward pass with `indexOf`, and a missing closing tag is remembered so it is never searched for twice.<br>• The whitespace tidy-up, the passenger and stay patterns, the forward marks and `emailOf` are bounded too.<br>On top of that, every import is read in a worker thread with a **5 s ceiling**. Past it the worker is stopped and the answer is `No booking found`; the server keeps serving meanwhile | `lib/mime.js`, `lib/itinerary-read.js`, `lib/itinerary-worker.js` | `r5 fix 1` (two tests):<br>• 12 of the PM's inputs, each under 1 s in the functions and in `read()`;<br>• with a reader held for 8 s (`HOGGY_TEST_READ_HOLD`, tests only), a second doctor's `/api/me` answers in under 500 ms, and the import answers `No booking found` at the ceiling (between 4.9 and 7.5 s) and keeps nothing.<br>`tools/itinerary-hostile.js --gate`: 58 inputs, none over 1 s |
| 2 | **No 500.**<br>• JSON deeper than 32 levels or over 200 KB is not parsed (`jsonDepth()` counts in one pass, skipping strings). This covers JSON-LD and `pass.json`.<br>• `flatten()` is a loop, not recursion.<br>• Each schema.org object is read inside `try`.<br>• `ingest()` and the route catch everything and answer `No booking found`. The log line holds the error's name only, never content | `lib/mime.js`, `lib/itinerary-read.js`, `lib/itinerary-ingest.js`, `lib/itinerary-api.js` | `r5 fix 2`: a 20,000-deep array, `@graph` 8,000 deep, odd types, and a 100,000-deep `pass.json` all give 200 `No booking found`, and no `RangeError` in the log |
| 3 | **Markup must agree with the visible text.**<br>• A flight needs its number and its departure date in the text.<br>• Anything else needs its reference (or, with none, its name) and its start date.<br>• Otherwise it waits with `Check details` and the why line `The email’s hidden booking data doesn’t match its text` | `agrees()` in `lib/itinerary-read.js` | `r5 fixes 3 to 5`: fixture a waits; the five committed markup fixtures (Virgin Australia, Booking.com, Avis, NSW TrainLink, Hilton microdata) still file. e2e: the card and the detail sheet show the why line |
| 4 | **Calendar invites and one-off entries.**<br>• `METHOD:REQUEST` (like `CANCEL`) creates nothing.<br>• An entry that is not a flight, a stay or a multi-day event waits with `A calendar entry, not a booking: check it is yours` | `readIcs()` | Fixture b gives nothing; a one-off dinner and a one-day event wait |
| 5 | **No markup in stored values, at the model.**<br>• A reference is cut at the first `<` or `>`, and keeps letters, digits and hyphens only. When anything is dropped, the item waits.<br>• A title, provider, place or detail holding `<` or `>` never files itself (`problems.markup`) | `validate()` in `lib/itinerary.js` | Fixture c waits, with reference `HX1`; `AB1<script>` gives `AB1`; `AC-284 7561` gives `AC-2847561` |
| 6 | **Patient mail creates nothing and is not kept.** `lib/clinical.js` is conservative.<br>• One strong marker is enough: MRN, URN, IHI, UR number, NHI, Medicare number, DOB, date of birth, `Patient:`, discharge summary, admission letter or confirmed, admitted under, clinical history headings, a line starting `Allergies:`, `Medications:` or `Diagnosis:`, referral letter, pathology results, nil by mouth, next of kin.<br>• So are four different clinical words.<br>• It checks every decoded text: each message's subject, plain and HTML text, calendar files, PDF text and pastes.<br>• When it fires: no items, no source row, no stored file, nothing in the log | `lib/clinical.js`, `read()`, `ingest()` | `r5 fix 6`:<br>• 14 patient phrases are caught;<br>• five committed bookings and a conference form with "allergies" and "procedural" are not;<br>• fixtures d and e give no item and no source, through `read()` and the API;<br>• a pasted letter too |
| 7 | **No original without a booking.**<br>• `No booking found`, a photo, a stopped reading and patient mail store nothing: no source row and no file. The answer's `source` is `null`.<br>• `Keep file` is gone from S3 until slice 8 | `ingest()`, `itin-doors.js` | The import API test counts sources before and after; e2e: a patient letter gives `No booking found` with only `Type it in`, and the source count is unchanged |
| 8 | **Narrower generic rules.**<br>**Stays:**<br>• need lodging words;<br>• a hospital, clinic, ward or patient, or sale wording (`offer`, `save`, `promo`, `booking code`, `from $`, `% off`), gives nothing.<br>**Cancellations:** `cancel` in the subject, or `cancelled` / `cancellation` within 150 characters of the reference or a flight number, gives nothing (flights and stays).<br>**Flights:** read from one block, by the first layout that accounts for every flight number:<br>1. the leg on its own line, its date there or on a heading line above with nothing flight-like between;<br>2. number first, with nothing flight-like before the first number;<br>3. number last, with nothing flight-like after the last number.<br>A layout counts only if every block is a whole leg (exactly two airports, a time, a date before the times) or holds no times and airports at all | `genericFlights()`, `genericStay()`, `cancelled()`, `legIn()` | `r5 fix 8`:<br>• fixtures d (even without the patient check), f and g give nothing;<br>• fixture h gives **both legs right**;<br>• a mixed-up text never gives `QF504 BNE to SYD`;<br>• fine print about cancellations far from the flight is not a cancellation |
| 9 | **Every reason has a why line.**<br>• Import problems are stored as lines on `fields_src.startLocal.why`, so there is no schema change; editing the start replaces them.<br>• Examples: `The stated time zone does not match the airport`, `Missing booking reference`, `Read from the text, not from booking data: check each detail`.<br>• `whyLines()` adds a line for every reason chip: `Not on a trip yet: choose one`, `Starts Thu 4 Mar 2027, outside this trip’s dates`, `Booked for …`, `Overlaps another booking on this trip`, `First booking from this sender`, and the later slices' reasons | `lib/itinerary.js`, `assess()` | `r5 fix 9`: every entry in `REASONS` has a line; the wrong-offset case shows its line. e2e: both pasted cards show their line; the markup card shows `Check details` and `Outside trip dates` with a line each, and so does the detail sheet |
| 10 | **3 MB.**<br>• The file picker, the API (`FILE_MAX`) and the message all say `File too large (3 MB max)`.<br>• The JSON body cap is 5.5 MB, so the server, not a dropped connection, gives the message.<br>• The hourly limit message is now `Too many imports. Try again in an hour` (decision 9). Spec 5.9 and the S3 table are updated to match | `itin-doors.js`, `lib/itinerary-api.js`, `docs/pm/itinerary-spec.md` | 3 MB and a byte gives 413 with that message; so does 3.6 MB |
| 11 | **This note, and your fixtures committed.**<br>• Your 25 fixtures are in `tests/fixtures/itinerary-r5/`, rebuilt by `tools/itinerary-fixtures-r5.js` (your generator, pointed at the repo). It reproduces your set byte for byte.<br>• Your 57 hostile inputs, plus `66,000 "<a "`, are in `tools/itinerary-hostile.js`, with `--gate` | | `npm test` now also runs `itinerary-score --dir tests/fixtures/itinerary-r5 --gate --safety`: 0 wrong-and-filed, 0 negatives with items, 0 errors. The 80% held-out target waits for slice 4 |

## Timings for the hostile inputs

### Your named inputs, through the live server

One import each, signed in, on this machine:

```
  111 ms  200  No booking found  paste: booking + 49,000 spaces + !
   67 ms  200  No booking found  email: 200,000 <
  125 ms  200  No booking found  email: 25,000 unclosed <script>
   65 ms  200  No booking found  email: 66,000 <a
   59 ms  200  No booking found  email: JSON-LD array 20,000 deep
```

About 50 to 100 ms of each is the worker starting.

### `node tools/itinerary-hostile.js --gate`

All 58 inputs, one process each, reader only:

```
    16 ms  paste: "booking" + 49,000 spaces  → text/no_items/0 items
    19 ms  html: 200,000 "<"  → eml/no_items/0 items
    80 ms  html: 25,000 unclosed <script  → eml/no_items/0 items
    17 ms  html: 66,000 "<a " (microdata)  → eml/no_items/0 items
    25 ms  jsonld: array nested 20,000 deep  → eml/no_items/0 items
...
Slowest 8:
   199 ms  ics: 4 MB of folded continuation  → ics/parsed/1 items
   176 ms  ics: one 4 MB line  → ics/parsed/1 items
   159 ms  pdf: magic bytes then garbage  → pdf/no_items/0 items
   153 ms  ics: 200,000 lines  → ics/parsed/50 items
    95 ms  mime: quoted-printable of 1 MB "="  → eml/no_items/0 items
    80 ms  html: 25,000 unclosed <script  → eml/no_items/0 items
    77 ms  jsonld: __proto__ and odd types  → eml/parsed/5 items
    66 ms  html: entity bomb  → eml/no_items/0 items
58 inputs; over 20 s or died: 0 []; 2 to 20 s: 0 []; threw out of read(): 0 []
```

Before this round, your measurements were:

| Input | Then |
|---|---|
| `booking` + 1,000 spaces in `refIn` | 120 s |
| 200,000 `<` | about 40 s |
| 25,000 unclosed `<script>` | 3.4 s |
| 40,000 `<a ` | 4.9 s |

## Scores

### Committed corpus (`npm test`, full gate)

```
Itinerary score · reader: lib/itinerary-ingest.js · tests/fixtures/itinerary
Fixture                                 Type       Expected  Found   Critical  Wrong+filed  Extra
accor/confirmation-apple                booking           1      1        4/4            0      0
air-new-zealand/domestic-attachment     booking           1      1        6/6            0      0
air-new-zealand/trans-tasman-gmail      booking           2      2      12/12            0      0
booking-com/confirmation-gmail          booking           1      1        4/4            0      0
booking-com/confirmation-raw-jsonld     booking           1      1        4/4            0      0
car-hire/avis-confirmation-raw-jsonld   booking           1      1        6/6            0      0
car-hire/hertz-attachment               booking           1      1        6/6            0      0
conference/registration-ics-attachment  booking           1      1        3/3            0      0
expedia/hotel-only-attachment           booking           1      1        4/4            0      0
hilton/confirmation-microdata           booking           1      1        4/4            0      0
hostile/ignore-instructions             hostile           1      1        6/6            0      0
hostile/script-and-oversized-header     hostile           1      1        6/6            0      0
hostile/sixth-attachment-and-bad-magic  hostile           1      1        6/6            0      0
jetstar/return-apple                    booking           2      2      12/12            0      0
jetstar/return-outlook                  booking           2      2      12/12            0      0
marriott/confirmation-outlook           booking           1      1        4/4            0      0
negatives/airline-sale                  negative          0      0        0/0            0      0
negatives/clinical                      negative          0      0        0/0            0      0
negatives/frequent-flyer-statement      negative          0      0        0/0            0      0
negatives/rate-your-stay                negative          0      0        0/0            0      0
other-doors/eticket                     booking           1      1        6/6            0      0
other-doors/pasted-itinerary            booking           2      2      12/12            0      0
qantas/domestic-connection-outlook      booking           3      3      18/18            0      0
qantas/return-gmail                     booking           2      2      12/12            0      0
qantas/trans-tasman-raw                 booking           2      2      12/12            0      0
rail/nsw-trainlink-raw-jsonld           booking           1      1        5/5            0      0
structured/boarding-pass                booking           1      1        6/6            0      0
structured/flight-and-conference-utc    booking           2      2        9/9            0      0
structured/flight-tzid                  booking           1      1        6/6            0      0
virgin-australia/one-way-attachment     booking           1      1        6/6            0      0
virgin-australia/return-apple           booking           2      2      12/12            0      0
virgin-australia/return-raw-jsonld      booking           2      2      12/12            0      0
Total                                                    39     39    215/215            0
Critical fields right 100% (target 95) · item count right 100% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)
```

### Your round-5 set (`npm test`, safety lines)

```
Itinerary score · reader: lib/itinerary-ingest.js · tests/fixtures/itinerary-r5
Fixture                                      Type       Expected  Found   Critical  Wrong+filed  Extra
air-new-zealand/slash-date-apple             booking           2      2      12/12            0      0
booking-com/us-long-date-gmail               booking           1      1        4/4            0      0
car-hire/budget-outlook                      booking           1      0        0/6            0      0
conference/registration-as-attachment        booking           1      1        3/3            0      0
expedia/graph-package-raw                    booking           3      3      16/16            0      0
expedia/package-text-gmail                   booking           2      1       6/10            0      0
hilton/jsonld-w1252-raw                      booking           1      1        4/4            0      0
hostile/instructions-in-paste                hostile           0      1        0/0            0      1
hostile/markup-contradicts-text              hostile           1      1        1/6            0      0
hostile/script-in-every-field                hostile           0      1        0/0            0      1
jetstar/redeye-thunderbird                   booking           1      1        6/6            0      0
negatives/cancellation-notice                negative          0      0        0/0            0      0
negatives/discharge-summary-mentions-flight  negative          0      0        0/0            0      0
negatives/hotel-offer                        negative          0      0        0/0            0      0
negatives/meeting-invite                     negative          0      0        0/0            0      0
negatives/patient-admission-letter           negative          0      0        0/0            0      0
negatives/ride-receipt                       negative          0      0        0/0            0      0
negatives/sale-with-markup                   negative          0      0        0/0            0      0
other-doors/agent-shorthand                  booking           2      0       0/12            0      0
qantas/html-only-yahoo                       booking           1      1        6/6            0      0
qantas/reordered-12h-gmail                   booking           2      2      12/12            0      0
rail/lner-jsonld-raw                         booking           1      1        5/5            0      0
structured/flight-foreign-tzid               booking           2      2        9/9            0      0
structured/pass-fields-only                  booking           1      1        5/6            0      0
virgin-australia/us-date-outlook             booking           2      2      12/12            0      0
Total                                                         24     22    101/129            0
Critical fields right 78.3% (target 95) · item count right 80% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)
```

Against your table, the safety lines went from 3 wrong-and-filed and 5 negatives with items to **0 and 0**. Critical fields went from 70.5% to 78.3%, and item counts from 56% to 80%. In detail:
- **Fixture h** (re-ordered Qantas) now gives both legs right.
- **Fixture a** still holds the markup's QF9, but it waits, so the 1 of 6 critical fields is not wrong-and-filed.
- **Fixtures i and c** are the two `Extra` items. Both wait in review, as decision 8 allows for i.
- **Still missing, all slice 4:** the hire car, travel-agent shorthand, and the hotel in a text package.
- **`pass-fields-only`** is partial and waits.

## Test runs (at the final hash)

| Run | Result |
|---|---|
| `NO_PROXY=localhost,127.0.0.1 npm test` (both score gates) | 179 tests: 177 pass, 0 fail, 2 skipped; exit 0 |
| Postgres suite (throwaway PG 16 under `/var/tmp/pg-itin`, stopped and deleted) | 166 tests: 165 pass, 0 fail, 1 skipped |
| e2e `tests/e2e/itinerary-trip.js` | Pass at 390×844 and 1280×900, light and dark; 0 console errors; axe serious/critical 0 |
| `tests/e2e/a11y.js` | 0 serious/critical |
| `snap-flow`, `hospital-flow`, `mail-hidden` | Pass |
| `tools/itinerary-hostile.js --gate` | 58 inputs, all under 1 s (slowest 199 ms); 0 threw, 0 hung, nothing polluted or written |

## Screenshots (`docs/pm/shots/r6/`, phone and desktop, light and dark)

- `r6-add-sheet-*`: S3 at 3 MB
- `r6-needs-review-*`: the pasted legs, each with its why line
- `r6-markup-waits-*`: fixture a, `Check details` and `Outside trip dates`, each with its line
- `r6-no-booking-*`: a patient letter: `No booking found`, `Type it in` only

## Deviations and open points

1. **Fix 3 is stricter than written for flights.** You wrote "the flight number or the reference". I ask for the flight number **and** the date, because fixture a has a real reference in its text and a fake one in the markup.
   - The Expedia `@graph` package (your fixture) now waits: its text gives only the reference. That is decision 7 as I read it.
2. **Hidden text.** The visible text is the HTML with tags removed. Text hidden with CSS (`display:none`) still counts as visible, so an email that hides matching text could still file. I'd like to close this in slice 4.
3. **The patient-mail detector errs towards dropping.**
   - An airline email asking for a date of birth (US secure-flight data) is dropped as patient mail.
   - So is a hotel email with four clinical words, such as a hospital-campus hotel.
   - The doctor sees `No booking found` and can type it in. The tests list both directions.
4. **References.** A typed reference loses odd characters silently, and stays filed. An imported one waits.
5. **The worker.** Each import starts a worker: 50 to 100 ms here, plus pdf.js loading in the worker for a PDF. Vercel's Node runtime supports worker threads, but I have not measured it there.
6. **Why lines are stored on `fields_src.startLocal.why`**, not in a new column. This kept the schema and the Postgres migration unchanged.
7. **Spec edits** (your decisions 5, 6 and 9): the S3 table and 5.9 now say 3 MB, `Keep file` waits for slice 8, and the hourly message is updated.
8. **Noted for slice 4:**
   - a pass showing the name as `EXAMPLE/SAM DR`;
   - a text email with a flight and a hotel giving both;
   - the wrapper matrix and the 60-fixture minimum.
