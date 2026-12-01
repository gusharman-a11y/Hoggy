# Itinerary build, round 5: slice 3 (doors and structured readers)

Internal. Engineering note for the PM. Branch `feature/itinerary`, built on the cleared slice 2 (review r3b, 20d795f). Before starting I merged `origin/data-combined`. There were no conflicts. Slice 4 has not started.

## What was built

| Piece | Where | Notes |
|---|---|---|
| In-house MIME, HTML and zip | `lib/mime.js` | Raw MIME: headers, encoded words, quoted-printable and base64, nested `message/rfc822` and `.eml` attachments. Gmail, Outlook and Apple Mail inline forwards are unwrapped. HTML becomes text. JSON-LD is read with `JSON.parse` only. Microdata is read. Zip uses the central directory and `zlib.inflateRawSync` with `maxOutputLength`. No eval, no network, no new dependencies |
| Limits (5.9) | `LIMITS` in `lib/mime.js`; API | Message 4 MB; header block 256 KB, longer header lines skipped (over 8 KB); 50 parts; nesting depth 3; 5 attachments; zip 20 entries and 2 MB unpacked; text 200,000 chars. API limits: paste 50,000 chars; 30 imports an hour; 200 bookings a trip (also on a move); 50 bookings without a trip |
| Readers | `lib/itinerary-read.js` | `.ics` handles TZID, UTC, all-day and cancelled events. `.pkpass` reads `pass.json` semantics. schema.org reads Flight, Lodging, RentalCar, Train/Bus and Event reservations. PDF text uses the existing pdf.js path. Generic flight and stay rules (see Deviations). The file type is sniffed by its magic bytes; HEIC, DOCX and other zips are refused |
| ingest() | `lib/itinerary-ingest.js` | Same content gives `duplicate`. One transaction stores the original, the source (purge after 90 days) and the items, with `fieldsSrc` labels. Filing follows 4.4: structured, no problems, trip decided, sender OK, and none of Outside trip dates, Different name or Clashes. Generic readings never file. A dedupe-key match links the new source to the existing booking instead of making a new one |
| API | `POST /api/itinerary/import`, `GET /api/itinerary/sources/:id/file` | Answers 413, 415, 429 and 409 with plain messages. The original is owner only, served as `application/octet-stream`, `attachment`, `nosniff` |
| Add booking (S3) | `itin-doors.js`, loaded on demand | Forward (only when mail is live, otherwise "Email import: coming soon"), Upload a file, Paste text, Type it in. Signed out: "Sign in to import" |
| Needs review (S5) | `itin-doors.js` | One card per booking, in time order. Each card has reason chips, why lines, the ledger, Source with an Original link, and a trip picker for unfiled bookings. Buttons: Looks right, Edit, Not mine (with a confirm). The Trips page shows "N bookings without a trip" |
| Vercel | `vercel.json` | `itin-doors.js` added to `includeFiles`; the existing home test caught it |

### PM requirements A–D

| | Done | Check |
|---|---|---|
| A | Editing a Not-listed booking opens on "Not listed" | e2e: edit Halekulani, picker value `none`, add ref HK2290, save keeps no zone |
| B | A typed event never goes to review for lacking a zone (`problems.zone` is for stays only) | Unit test; e2e "Hospital tour" review 0 |
| C | "Choose an airport: SYD, WSI" (up to 3); a single match fills in on blur | e2e: `sunshine` + Tab gives MCY |
| D | "Time zone not known" on the detail sheet and S5; stored reason stays `Check details` | Unit test on `whyLines`; e2e why line |

## Done-check

- **Structured, wrapper, negative and hostile fixtures meet 5.1.** All 32 fixtures are synthetic and marked so in each `meta.json`, with no real people. `npm test` runs the score with `--gate`. Output:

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

- **An uploaded .pkpass files itself.** API test and e2e: QF 527 BNE→SYD gives the toast "Added · QF 527", review 0, confidence high, Source "Wallet pass".
- **A pasted itinerary lands in review, filled in.** API test and e2e: two cards, QF 520 and QF 535, with from, to, times, zones and ref L2MQ9X. Not mine removes QF 520; Looks right files QF 535.
- **The 5.9 limits are tested** in `tests/itinerary.test.js`:
  - a zip bomb, 21 zip entries, a bad archive, nesting that stops at 3 levels, 50 parts, a sixth attachment, and a 120 KB header (hostile fixture);
  - a 4.1 MB file (413, "File too large (4 MB max)");
  - a 50,001-character paste (413);
  - 31 imports in an hour (429);
  - 51 unfiled bookings (429);
  - a 201st booking on a trip, and a move into a full trip (409).
- **Untrusted content.** The reader tests stub `fetch`, `http`, `https` and `net` so that any use throws. The hostile fixtures cover:
  - injected instructions, which are ignored because structured data wins;
  - `<script>`, which is escaped in the UI;
  - a bad-magic attachment, which is refused.
- **Card, passport and frequent-flyer numbers are dropped,** as in slice 1. Booking references keep their code-and-digits form (for example AC2847561). `QF 1234567` is still dropped.
- **Receipts are unchanged.** `tests/receipts.test.js` and `tests/reviews.test.js` were not touched and pass.

## Test runs (final, at the hash in the report)

| Run | Result |
|---|---|
| `npm test` (includes `itinerary-score --gate`) | 172 tests: 170 pass, 0 fail, 2 skipped; gate passes |
| Postgres suite (throwaway PG 16 under `/var/tmp/pg-itin`, deleted afterwards) | 159 tests: 158 pass, 0 fail, 1 skipped |
| e2e `tests/e2e/itinerary-trip.js` | Pass at 390×844 and 1280×900, light and dark; 0 console errors; axe serious/critical 0 |
| `tests/e2e/a11y.js` | 0 serious/critical |

## Screenshots (`docs/pm/shots/r5/`)

- `r5-add-sheet-{phone,desktop}{,-dark}.png`: the Add booking sheet (S3)
- `r5-needs-review-{phone,desktop}{,-dark}.png`: Needs review (S5) after the paste
- The slice 2 journey shots were re-taken in the same folder (`r3-*`)

## Deviations and open points

1. **The generic flight and stay rules were built in this slice.** The paste done-check needs them. They are narrow:
   - A flight needs a booking reference, a known airline code, two airports, a date and a time.
   - A stay needs check-in, check-out, a property and a reference.
   - Generic readings always go to review.
   Vendor templates (car hire, train, conference, Airbnb inline forwards) remain slice 4.
2. **Screenshot and photo reading is not built** (slice 8). Photos get "Photos aren’t read here" and the Type it in option.
3. **Dedupe goes as far as linking only.** A second source for the same booking links to it. Changes and cancellations from a later email are slice 5.
4. **The forwarded-message date** (e.g. "Thu, 11 Feb 2027 at 21:02") is parsed without a zone. It is used only for the year of yearless dates and for ordering, so a few hours either way does not matter. It should be tightened when the slice 4 templates use it.
5. **One test flaked once:** the "mail live" API test, while the server was starting. It passed on the re-run and in every run since.
6. **First-load budget:** `itin-doors.js` loads only on demand. The e2e checks that it is absent from the first load.
