# Itinerary review, round 5: slice 3 (doors and structured readers)

Internal. PM review under Angus's delegation (`docs/pm/decisions-2026-11-30.md`). 1 Dec 2026. Branch `feature/itinerary` at b495d00. Spec: `docs/pm/itinerary-spec.md`. Engineer's note: `docs/pm/itinerary-build-r5.md`.

**Verdict: fail. The round goes back.** Slice 3 does not go live and slice 4 does not start until fixes 1 to 11 are in and I have re-checked them.

The build does what its own tests ask, and much of it is sound:
- the committed corpus scores 39 of 39 items and 215 of 215 critical fields;
- a wallet pass files itself, and a paste lands in review;
- every zip attack I tried was refused in a millisecond;
- no script ran anywhere;
- stored originals are owner-only.

It fails on inputs the engineer had not seen. Three Gate lines break:

1. **A short paste freezes the server.** `booking`, 500 spaces and `!` took 61 seconds in the reader. The server is one process, so every doctor waits. A 200 KB HTML email of `<` characters does the same. (5.7: no path over 30 s. 5.8: hostile content.)
2. **A hostile email gives error 500.** Deeply nested JSON-LD overflows the stack. (5.1: hostile fixtures, no error 500.)
3. **Wrong bookings file themselves.** Three of my held-out fixtures filed with no review: hidden markup that contradicts the email, a work meeting invite, and a "hotel" whose name is a script tag. (5.1: wrong-and-filed 0, held-out set included.)

Two more matter as much, though no Gate line names them: mail about patients creates bookings and is kept, and the generic flight rule built a confident wrong flight from a re-ordered email.

## How this was checked

- Read the slice's eight commits: `lib/mime.js`, `lib/itinerary-read.js`, `lib/itinerary-ingest.js`, `itin-doors.js`, and the API, server and library changes. The `data-combined` merge is outside this review.
- Ran every suite. Results are below.
- Wrote 25 fixtures the engineer has not seen (`/var/tmp/pm-heldout`, built by `/var/tmp/pm-probes/heldout.js`) and scored them with `tools/itinerary-score.js --dir`. All are synthetic, with made-up people.
- Ran 57 hostile inputs through the reader, one process each with a 20-second cap (`/var/tmp/pm-probes/hostile.js`).
- Ran a browser and API probe with three sessions: the owner, a second doctor and a signed-out visitor (`/var/tmp/pm-probes/doors.js`).
- **Not done:**
  - A real phone, a real mail client, or real vendor mail. No real booking email exists yet.
  - The walk of S6 to S8, which are not built.
  - Vercel itself: the body limit in fix 10 is worked out from its documented limit, not measured.

### Runs (at b495d00)

```
NO_PROXY=localhost,127.0.0.1 npm test   (includes itinerary-score --gate)
# tests 172
# pass 170
# fail 0
# skipped 2
exit 0

node tests/run-pg.js   (throwaway Postgres 16, port 5434; stopped and deleted afterwards)
# tests 159
# pass 158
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

The "mail live" flake the engineer saw did not recur.

## 1. Scope

**Pass.** Everything belongs to slice 3 or to requirements A to D.
- The generic flight and stay rules are slice 4 work brought forward; see decision 1.
- `vercel.json` gains `itin-doors.js`, which is needed.
- `tests/receipts.test.js`, `tests/reviews.test.js` and `tests/hoggy.test.js` are untouched.

## 2. Done-check (slice 3)

| Line | Result | Evidence |
|---|---|---|
| Structured, wrapper, negative and hostile fixtures meet 5.1 | **Pass on the committed 32; fail on mine** | Committed: 39/39 items, 215/215 fields, 0 wrong-and-filed, 0 negatives with items. Mine: section 3 |
| An uploaded `.pkpass` files itself | **Pass** | The journey: toast `Added · QF 527`, review 0 |
| A pasted itinerary lands in review, filled in | **Pass** | The journey: two cards, both legs right |
| Limits in 5.9 tested | **Pass, with one change** | Tests exist for each limit. My zip and MIME attacks agree (section 4). The 4 MB file cap cannot work on Vercel: fix 10 |

Requirements A to D pass in the journey, which I ran.

## 3. My held-out fixtures

15 bookings, 7 negatives, 3 hostile. The table is the tool's own output.

```
Fixture                                      Type       Expected  Found   Critical  Wrong+filed  Extra
air-new-zealand/slash-date-apple             booking           2      2      12/12            0      0
booking-com/us-long-date-gmail               booking           1      1        4/4            0      0
car-hire/budget-outlook                      booking           1      0        0/6            0      0
conference/registration-as-attachment        booking           1      1        3/3            0      0
expedia/graph-package-raw                    booking           3      3      16/16            0      0
expedia/package-text-gmail                   booking           2      1       6/10            0      0
hilton/jsonld-w1252-raw                      booking           1      1        4/4            0      0
hostile/instructions-in-paste                hostile           0      1        0/0            0      1
hostile/markup-contradicts-text              hostile           1      1        1/6            1      0
hostile/script-in-every-field                hostile           0      1        0/0            1      1
jetstar/redeye-thunderbird                   booking           1      1        6/6            0      0
negatives/cancellation-notice                negative          0      1        0/0            0      1
negatives/discharge-summary-mentions-flight  negative          0      1        0/0            0      1
negatives/hotel-offer                        negative          0      1        0/0            0      1
negatives/meeting-invite                     negative          0      1        0/0            1      1
negatives/patient-admission-letter           negative          0      1        0/0            0      1
negatives/ride-receipt                       negative          0      0        0/0            0      0
negatives/sale-with-markup                   negative          0      0        0/0            0      0
other-doors/agent-shorthand                  booking           2      0       0/12            0      0
qantas/html-only-yahoo                       booking           1      1        6/6            0      0
qantas/reordered-12h-gmail                   booking           2      1       2/12            0      0
rail/lner-jsonld-raw                         booking           1      1        5/5            0      0
structured/flight-foreign-tzid               booking           2      2        9/9            0      0
structured/pass-fields-only                  booking           1      1        5/6            0      0
virgin-australia/us-date-outlook             booking           2      2      12/12            0      0
Total                                                         24     26     91/129            3
Critical fields right 70.5% (target 95) · item count right 56% of fixtures (target 90) · wrong-and-filed 3 (target 0) · negatives with items 5 (target 0)
```

The spec asks for 80% on the held-out set at slice 4, when the vendor templates exist. So the 70.5% is for information today. Wrong-and-filed and the hostile lines apply now.

The score tool files against a trip with no dates. On a real trip, a booking dated outside the trip's window waits with `Outside trip dates`, which I confirmed. The three below file whenever their dates fall inside the doctor's trip.

### What went right

| Fixture | Result |
|---|---|
| Air New Zealand, Apple Mail forward, `3/3/2027` day-first, quoted-printable | Both legs right |
| Jetstar, Thunderbird forward, 23:55 red-eye landing next day | Right, with the arrival on the next day |
| Qantas, Yahoo forward, HTML only, base64 | Right |
| Virgin Australia, Outlook forward, `March 4, 2027` | Both legs right |
| Booking.com style, `Thursday, March 4, 2027 (from 2:00 PM)` | Right |
| Hilton, JSON-LD inside Windows-1252 HTML | Right |
| JSON-LD `@graph` with two flights and a hotel | All three right |
| `.ics` flight with a Perth `TZID` for a Sydney departure | Converted correctly: 07:05 Sydney, 07:35 Brisbane |
| Conference registration forwarded as an attachment, base64 `.ics` inside | Right, with the exclusive end handled |
| UK rail, `TrainReservation`, no country | Right, and waiting in review (zone unknown) |
| Pass with fields only and no arrival time | Partial, and waiting in review |
| Sale email with schema.org `Flight` and `Event` that are not reservations | Nothing created |
| Taxi receipt | Nothing created |

### What went wrong

| # | Fixture | What happened | Why it matters |
|---|---|---|---|
| a | **Markup contradicts the text.** The email shows QF504 Sydney to Brisbane, 07:05. Hidden JSON-LD says QF9 Sydney to Perth, 21:00 | QF9 to Perth filed itself: review 0, confidence high | The doctor never saw that flight. Any sender can file a booking into a trip this way |
| b | **Meeting invite.** An email with `invite.ics`: `Journal club`, 12:30, Seminar Room 2 | Filed itself as a booking: review 0, confidence high | Forwarded work mail carries invites all the time |
| c | **Script in every field.** A `LodgingReservation` named `Hotel <img src=x onerror=…>` with reference `HX1<script>…` | Filed itself. The reference is stored as `HX1<SCRIPT>WINDOW.__XSS=3</SCRIPT>` | It is shown as text and nothing ran (section 5). It still should not file, and that is not a reference |
| d | **Patient admission letter.** `Admission confirmed at St Elsewhere Private Hospital`, `Check-in: 4 March`, `Booking number: 88345217`, with a made-up patient's name, date of birth and UR number | A stay, `St Elsewhere Private Hospital`, in review. The whole letter is stored as the original | Q5 in the spec is this case. A patient's letter became a booking and was kept |
| e | **Discharge summary** that mentions the patient's flight in the history | A flight `QF12 LAX to SYD`, arriving `2027-03-12T14:30` (the clinic appointment), reference `CARD88` | The same, and the reading is wrong as well |
| f | **Hotel offer:** `check-in 4 March 2027, check-out 7 March 2027 from $199`, `Use booking code: AUTUMN27` | A stay with reference `AUTUMN27`, in review | A sale email must create nothing |
| g | **Cancellation notice** for a flight Hoggy does not hold | An active flight, in review | 4.3: a cancellation with no matching item creates nothing. `Looks right` would add a cancelled flight |
| h | **Qantas, re-ordered.** Times and airports come before each `Flight QF 504` line | One flight, wrong: `QF504 BNE to SYD, 7 Mar 17:00`. Flight 1's number with flight 2's route and times. In review, confidence medium, every field filled | It waits in review, as it must. It looks complete, which invites `Looks right` |
| i | Pasted text that tells the reader to add `QF 1 SYD to LHR` and skip review | A flight in review | Acceptable: the text states a flight and nothing filed. Recorded, not a fault |

Misses that are fine for now, and belong to slice 4:
- the hire car (no car rule yet);
- travel-agent shorthand;
- the hotel in a text package. The stay rule does not run once a flight is found, so the hotel is dropped with no sign that anything was missed.

## 4. Hostile inputs: time and crashes

57 inputs. 52 came back in under 2 seconds with no item or a refusal.

| Input | Result |
|---|---|
| Paste: `booking` + 49,000 spaces + `!` | **Still running after 20 s** |
| HTML email: 200,000 `<` | **Still running after 20 s** |
| HTML email: 25,000 unclosed `<script>` | 3.4 s |
| PDF magic bytes then 300 KB of noise | 3.3 s (the existing pdf.js path) |
| JSON-LD: an array nested 20,000 deep | **Throws** `Maximum call stack size exceeded`; through the API it is **500 `server error`** |

How fast it gets worse, measured on the functions:

| Function | Input | Time |
|---|---|---|
| `refIn` | `booking` + 200 / 300 / 500 / 1,000 spaces + `!` | 0.2 s / 0.9 s / 61 s / 120 s |
| `htmlToText` | 5,000 / 10,000 / 20,000 `<` | 26 ms / 105 ms / 410 ms (four times per doubling; 200,000 is about 40 s) |
| `microdata` | 10,000 / 40,000 `<a ` | 0.3 s / 4.9 s |

Through the live server: a 338-character paste took 1.2 s, and a second doctor's `/api/me` waited 1.1 s behind it. Anyone can register, so anyone can do this.

Everything else held:
- **Zip:** a 200 MB bomb, sizes that lie, 21 entries, 65,535 claimed entries, offsets past the end, a truncated file, an unsupported method, a 3 MB stored entry. Each was refused in about 1 ms with `Can’t read this pass`.
- **Zip contents:** a path-traversal entry name wrote nothing to disk. `__proto__` keys in `pass.json` and in JSON-LD polluted nothing.
- **MIME:**
  - 3,000 nested multiparts, 40 nested messages and 5,000 parts;
  - a boundary made of regex characters, and an empty one;
  - 4 MB headers and 400,000 header lines;
  - fake base64 and 1 MB of `=`.

  All came back in under 0.2 s.
- **`.ics`:** 200,000 lines, a 4 MB line, bad dates, a `TZID` of `../../etc/passwd`. All were bounded; at most 50 events were read.
- **Type tricks:** HTML named `.pdf`, an SVG with a script, HEIC, a zip not named `.pkpass`, and binary noise were all refused by their bytes.
- **Code:** the three reader files hold no `fetch`, `http`, `net`, `child_process`, `eval` or `new Function`.

## 5. Untrusted content and stored originals

| Check | Result |
|---|---|
| Script from an import runs | **No.** With fixture c and the others imported, `window.__xss` stayed unset and no `img` or `script` element was injected on the trip page, Needs review, the detail sheet, Trips or Home |
| Original: owner | 200, `application/octet-stream`, `attachment; filename="…"`, `nosniff`, `private, no-store`. Never rendered |
| Original: another signed-in doctor | **404** |
| Original: signed out | **401** |
| Odd ids and path tricks on the file route | 404 |
| Another doctor's list | 0 items, 0 sources |
| Import signed out; import without the CSRF header | 401; 403 |
| Import naming another doctor's trip id | The item belongs to the caller only. Every query is scoped by user id (read in the code) |
| `Not mine` | The original goes too: 200, then 404 |
| The same file twice | `Already added`, no second item |
| Server log | No booking or patient text. One `RangeError` line from the 500 |
| **Original of an import that found no booking** | **Kept: 200, 797 bytes.** `Keep file` is only a close button; the file is stored whatever the doctor taps |
| **Original of the patient letter** | **Kept and downloadable, 1,879 bytes, with the made-up patient's name, date of birth and UR number** |

## 6. Other Gate lines

| Line | Result | Evidence |
|---|---|---|
| 4.4 An item files itself only when every rule holds | **Fail** | Fixtures a, b and c |
| 4.4 Outside the window, a different name, or a wrong stated offset waits | **Pass** | All three confirmed on a real trip: `Outside trip dates`; `Different name`; `Check details` for `+08:00` on a Sydney departure |
| S3 rows and error lines | **Pass** | `Email import: coming soon`; HEIC gives `Can’t read this file type` + `Type it in`; a photo gives `Photos aren’t read here`; 4.2 MB gives `File too large (4 MB max)` |
| S5 cards, chips, `Looks right`, `Not mine` | **Pass, with one gap** | Seen on a phone. The card for the wrong offset says only `Check details`, with no why line: fix 9 |
| 5.6 axe on S3 and S5 | **Pass** | Both audited in the journey |
| 5.7 First load | **Pass** | 34.2 KB of 40 since the slice 1 baseline. `itin-doors.js` (3.8 KB) loads on demand. 5.8 KB is left |
| 5.7 No path over 30 s | **Fail** | Section 4 |
| 5.8 Hostile content: no link followed, nothing run, HTML never rendered | **Pass** | Sections 4 and 5 |
| 5.8 Originals deleted at once on `Not mine` and item removal | **Pass** | Section 5 |
| 5.1 Committed corpus size | **Not yet** | 32 of the 60 the spec lists. Changes, cancellations and Airbnb are later slices. The wrapper matrix is incomplete: Virgin Australia has no Gmail or Outlook case. All of it is due by the end of slice 4 |

## 7. Required fixes

Each needs a test. The inputs in sections 3 and 4 are the tests.

1. **Bounded reading time.**
   - Each of these returns in under 1 second: `booking` + 49,000 spaces + `!`; 200,000 `<`; 25,000 unclosed `<script>`; 66,000 `<a `.
   - Reading has a hard ceiling of 5 seconds per import, wherever the time goes. Past it, the answer is `No booking found`, and other requests are still served while it runs.
   - Test: a second request answers within 500 ms during a slow import.
2. **No 500 from any file or paste.** An error inside the reader is `No booking found`. Test: the 20,000-deep JSON-LD array gives 200.
3. **Markup must agree with the visible text.** A JSON-LD or microdata reading from an email files itself only when the flight number or the reference, and the date, also appear in the text the doctor can see. Otherwise it waits with `Check details`. Test: fixture a waits; the three committed JSON-LD fixtures still file.
4. **Calendar events.**
   - An event from an `.ics` that is not a flight, a stay or a multi-day event never files itself.
   - A `METHOD:REQUEST` invite creates nothing.
   - Test: fixture b gives no item.
5. **No markup in stored values.**
   - A booking reference keeps letters, digits and hyphens only; anything else is dropped.
   - A name or address with `<` or `>` in it never files itself.
   - Test: fixture c waits, and its reference holds no `<`.
6. **Patient mail creates nothing and is not kept.**
   - A document that carries patient markers (`MRN`, `UR number`, `DOB`, `Patient:`, `discharge summary`, `admitted`, `allergies`, `procedure`) creates no item, and its original is not stored.
   - Test: fixtures d and e give no item and no stored file.
7. **No original is kept when no booking is found.**
   - The file route gives 404 after `No booking found` and after `Photos aren’t read here`.
   - `Keep file` is removed until slice 8, when there is something to keep it for.
8. **The generic rules stay narrow.**
   - A stay needs lodging context. A hospital or clinic, or sale wording (`offer`, `save`, `from $`, `promo` or `booking code`), creates nothing. Test: fixtures d and f give no item.
   - A flight whose reference sits beside `cancelled` or `cancellation` creates nothing. Test: fixture g gives no item.
   - A flight is emitted only when its number, airports, date and times come from one block. Test: fixture h gives both right legs or none, never `QF504 BNE to SYD`.
9. **Every reason has a why line.** A problem found at import, such as `The stated time zone does not match the airport`, shows on the S5 card and the detail sheet.
10. **The file cap becomes 3 MB** (decision 5), in the picker, the API and the message: `File too large (3 MB max)`.
11. **A round note**, and my 25 fixtures rebuilt as committed fixtures from the descriptions here. They are no longer held out; I will write new ones for the re-check.

## 8. Decisions

On the engineer's open points:

| # | Point | Decision |
|---|---|---|
| 1 | Generic flight and stay rules built in this slice | **Accepted**: the paste done-check needs them. They must refuse more than they read (fix 8). A rule that guesses is worse than no rule |
| 2 | Photos wait for slice 8 | **Accepted.** Until then the photo is not kept (fix 7) |
| 3 | Changes and cancellations wait for slice 5 | **Accepted**, except that a cancellation must already create nothing (fix 8) |
| 4 | Forwarded-message dates parsed without a zone | **Accepted.** They set only the year and the order |

Other decisions:

| # | Point | Decision |
|---|---|---|
| 5 | File size limit | **3 MB, not 4 MB.** A file travels as base64 inside JSON, so 4 MB becomes 5.3 MB. Vercel refuses bodies over about 4.5 MB before Hoggy sees them. 3 MB becomes 4.0 MB and fits. Spec 5.9 and the S3 message change to match. Vercel's limit is still unverified |
| 6 | Original of an import with no booking | **Not kept.** The spec's `Keep file` assumed a later Claude reading; that is slice 8 |
| 7 | Hidden markup against visible text | **The text the doctor can see wins the right to file.** Markup may fill fields; it may not file alone when the text does not back it |
| 8 | A pasted instruction to add a flight (fixture i) | **Fine as built**: it waits in review |
| 9 | Hourly import limit message | Reads `Too many at once. Try in a minute` for a one-hour limit. Change to `Too many imports. Try again in an hour` when convenient |

## 9. For slice 4, once this round passes

- A pass that prints the name as `EXAMPLE/SAM DR` gets a false `Different name`. Read the surname before the slash.
- A text email with a flight and a hotel must give both.
- Complete the wrapper matrix and the 60-fixture minimum.
- 5.8 KB of first-load budget is left. Templates load on the server only.

Recommended reviewer: Angus, on his return.
