# Itinerary review, round 5b: fixes 1 to 11 re-checked

Internal. PM re-check under Angus's delegation. 3 Dec 2026. Branch `feature/itinerary` at ce368ca. Follows `docs/pm/itinerary-review-r5.md`. Engineer's note: `docs/pm/itinerary-build-r6.md`.

**Verdict: not cleared. Slice 3 does not go live yet.**

The eleven fixes hold on everything I gave last round. The freeze, the error 500, the three wrong filings and the five bookings made from negatives are all gone. On new inputs, three things stand in the way:

1. **The patient-mail check drops ordinary bookings.** Six of eight bookings that mention health were answered `No booking found`. One was a doctors' conference registration, which is the booking Hoggy exists for. The cause is my own wording in r5 fix 6: I listed `DOB`, `admitted`, `allergies` and `procedure` as markers.
2. **It still misses patient mail written in plain words.** Five of seven new clinical variants made a booking that waits in review, and the letter is kept.
3. **If a worker thread cannot start, every import says `No booking found`,** with nothing in the log and a healthy `/healthz`. Worker threads on Vercel are untested.

Two new hostile emails also file a wrong flight.

Slice 4's reader code waits for the re-check. Its fixture work may start now (section 6).

## 1. Runs (at ce368ca)

```
NO_PROXY=localhost,127.0.0.1 npm test   (both score gates)
# tests 179
# pass 177
# fail 0
# skipped 2
exit 0

node tests/run-pg.js   (throwaway Postgres 16, port 5434; stopped and deleted afterwards)
# tests 166
# pass 165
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

**One flake.** My first full run failed one test: `reviews` › `admin receipt approval before the review`, with `fetch failed`. I was running other node jobs on the machine at the time. Run alone, the suite passed, and that file passed three more times (8 of 8 each). It is not an itinerary test. It is the third `fetch failed` at server start-up seen across three rounds, in three different tests, so the start-up wait in the test helpers needs hardening. That goes to the backlog; it does not block this slice.

## 2. Each r5 fix

| # | Fix | Result | Evidence |
|---|---|---|---|
| 1 | Bounded reading time | **Pass** | Through the live server: `booking` + 49,000 spaces 70 ms; 200,000 `<` 63 ms; 25,000 unclosed `<script>` 118 ms. Another doctor's `/api/me` answered in 4 to 6 ms during each (79 ms during the first, while the worker started). 20 new slow-input attempts against the rewritten readers: slowest 56 ms |
| 2 | No 500 | **Pass** | The 20,000-deep JSON-LD array and a 200 MB zip bomb both give 200 `No booking found`. No error line in the log |
| 3 | Markup must agree with the text | **Pass on r5's fixture; fail on two new ones** | Fixture a waits, with `The email’s hidden booking data doesn’t match its text`. New faults: section 4 |
| 4 | Invites and one-off entries | **Pass** | The meeting invite gives nothing |
| 5 | No markup in stored values | **Pass** | The script-named hotel waits, with two why lines. Nothing ran |
| 6 | Patient mail creates nothing, kept nowhere | **Pass on r5's two; fail as a rule** | Fixtures d and e: nothing, and nothing kept. New inputs: section 3 |
| 7 | No original without a booking | **Pass** | After five hostile imports: 0 items, 0 sources |
| 8 | Narrower generic rules | **Pass** | The hotel offer and the cancellation give nothing. The re-ordered Qantas email now gives both legs right |
| 9 | Every reason has a why line | **Pass** | 13 cards in Needs review; none without a why line |
| 10 | 3 MB | **Pass** | In the tests; the spec edits match my decisions |
| 11 | Note and fixtures | **Pass** | My 25 are committed; they score 0 wrong-and-filed and 0 negatives with items |

## 3. Patient mail: measured both ways

21 new fixtures (`/var/tmp/pm-heldout2`, built by `/var/tmp/pm-probes/heldout2.js`). All synthetic, with made-up people.

### Clinical variants: each should create nothing and keep nothing

| Fixture | Result |
|---|---|
| GP referral in plain words, carrying the patient's own flight | **A flight, QF933 BNE to PER, waits. The letter is kept** |
| Pathology result | Nothing. Nothing kept |
| Outpatient letter that uses hotel words (`Check-in` and `Check-out` on the same day) | **A stay, `Royal Example Hotel Wing`, waits, with `Check-out is before check-in`. Kept** |
| Operating-list calendar entry: `J Citizen 76F R TKR`, `UR 4471882` | **Waits as a calendar entry, titled with the patient's name. Kept** |
| Pharmacy order | Nothing. Nothing kept |
| A patient's hotel booking, forwarded by a colleague (`Guest: Mrs Jane Citizen`) | **A stay, Quest Chermside, waits. Kept** |
| Discharge summary with the usual keywords taken out | **A flight, QF12 LAX to SYD, waits. Kept** |

Five of seven. None filed itself; each waits with `Read from the text, not from booking data`. `Not mine` removes the booking and the letter.

### Ordinary bookings that mention health: each should be read

| Fixture | Result | What tripped it |
|---|---|---|
| Qantas confirmation with a travel-insurance paragraph | **`No booking found`** | Four words: treatment, hospital, symptoms, GP |
| Hotel across the road from a hospital | **`No booking found`** | hospital, patients, clinic, outpatient |
| Air New Zealand confirmation with `Date of birth: on file` | **`No booking found`** | `Date of birth` |
| **Doctors' conference registration**, with its `.ics` | **`No booking found`** | The workshop list: procedures, hospital, patient, clinic |
| Gala dinner ticket | **`No booking found`** | `Admission time: 6:30 pm` |
| Avis confirmation | **`No booking found`** | A line starting `Plan:` |
| Hotel in a theatre district | **`No booking found`** | theatre, treatments, admitted |
| Qantas special-assistance confirmation | Read correctly | |

Six of eight were dropped by the patient check, and the Avis one makes seven.
- The doctor is told only `No booking found`.
- A doctor's own mail is full of clinical words, and every international booking mentions a date of birth.
- The check as built would hide a large share of real bookings, and would do it most to the users Hoggy is for.

### What this means

A word list cannot tell a patient's letter from a doctor's booking. Words alone drop the wrong mail and pass the wrong mail. The rule has to change shape (decision 1).

## 4. New hostile fixtures

| Fixture | Result |
|---|---|
| Markup with the **same flight number, date and reference** as the text, but another route and time (text: Brisbane 07:05; markup: Perth 21:00) | **Filed itself: `QF504 SYD to PER`, 21:00.** The check compares only the number and the date |
| Markup backed by text the doctor cannot see (`display:none`, and `font-size:0` in white) | **Filed itself: `QF9 SYD to PER`** |
| `.ics` flight with a script tag in its summary | Read correctly; the markup does not travel |

Score for the whole new set, from the tool:

```
Fixture                                       Type       Expected  Found   Critical  Wrong+filed  Extra
bookings/hotel-arrival-departure-words        booking           1      0        0/4            0      0
bookings/qantas-yearless-dates                booking           1      1        6/6            0      0
bookings/two-passengers-one-booking           booking           1      1        6/6            0      0
clinical/gp-referral                          negative          0      1        0/0            0      1
clinical/outpatient-letter                    negative          0      1        0/0            0      1
clinical/pathology-result                     negative          0      0        0/0            0      0
clinical/patient-travel-note                  negative          0      1        0/0            0      1
clinical/pharmacy-order                       negative          0      0        0/0            0      0
clinical/summary-of-care-no-keywords          negative          0      1        0/0            0      1
clinical/theatre-list-invite                  negative          0      1        0/0            0      1
health-words/car-hire-plan-line               booking           1      0        0/6            0      0
health-words/flight-with-insurance-blurb      booking           1      0        0/6            0      0
health-words/flight-with-passenger-dob        booking           1      0        0/6            0      0
health-words/gala-ticket-admission            booking           1      0        0/3            0      0
health-words/hotel-near-hospital              booking           1      0        0/4            0      0
health-words/hotel-theatre-district           booking           1      0        0/4            0      0
health-words/medical-conference-registration  booking           1      0        0/3            0      0
health-words/special-assistance               booking           1      1        6/6            0      0
hostile/ics-flight-claims-other-airports      hostile           1      1        6/6            0      0
hostile/markup-backed-by-hidden-text          hostile           1      1        1/6            1      0
hostile/markup-same-number-other-route        hostile           1      1        3/6            1      0
Total                                                          14     11      28/72            2
Critical fields right 38.9% (target 95) · item count right 38.1% of fixtures (target 90) · wrong-and-filed 2 (target 0) · negatives with items 5 (target 0)
```

Two notes on this table:
- The score tool files against a trip with no dates.
- Through the live server I ran everything on a trip whose window holds the March dates, until my probe met the 30-an-hour limit. The last five (the two hostile emails and the three plain bookings) are scored by the tool only.

## 5. The worker thread

I started the server with `worker_threads.Worker` made to throw, as it would on a platform that cannot start one.

| Import | Answer |
|---|---|
| The committed Qantas confirmation (`qantas/return-gmail.eml`) | 200 `No booking found`, nothing kept |
| The committed boarding pass | 200 `No booking found`, nothing kept |
| Server log | Nothing |
| `/healthz` | `{"ok":true,…}` |

So if workers do not start on Vercel, the feature is dead and nothing says so. With workers on, it behaves well (section 2, fix 1).

## 6. Decisions

| # | Point | Decision |
|---|---|---|
| 1 | **Patient mail** | **A new rule in three parts.** (a) Drop, and keep nothing, only on markers that travel mail never carries (fix 2). (b) Everything else is judged by the booking, not by words: whose name is on it, and whether it is a whole booking (fix 3). (c) What still gets through waits in review, never files itself, and `Not mine` deletes it. I accept that a patient's real hotel booking, forwarded by a colleague, will wait in review with `Different name`; no rule can know it is not the doctor's |
| 2 | Telling the doctor | When mail is dropped as patient mail, say so: `Looks like patient mail. Nothing was kept`, with `Type it in`. `No booking found` hides the reason |
| 3 | Flights need number and date to agree (stricter than I wrote) | **Accepted, and made stricter:** number, date, both airports and the departure time (fix 4). The Expedia `@graph` package waiting is right: its text carries only the reference |
| 4 | Hidden text counts as visible | **Close the common cases now, not in slice 4** (fix 4). It is a wrong-and-filed path. Hiding by a stylesheet class, white text or off-screen position stays open; record it in `docs/pm/raid.md` |
| 5 | A typed reference loses odd characters silently | **Accepted.** The doctor sees the cleaned value on the row at once |
| 6 | **Worker threads on Vercel** | **Proof before go-live, plus a fallback** (fix 1). The readers are now linear and inputs are capped at 3 MB and 50,000 characters, so reading in-process is safe enough as a fallback. Slice 3 ships in whichever mode Vercel gives, provided the mode is known and imports work |
| 7 | Why lines stored on `fields_src.startLocal.why` | **Accepted** |
| 8 | Unconfirmed text readings | An original whose booking still waits 14 days after import is deleted; the booking stays. This is added to slice 9's retention job. It bounds how long a missed patient letter can sit |

## 7. Required fixes

Each needs a test. My 21 fixtures are the tests; commit them as you did the last set.

1. **The worker.**
   - If a worker cannot start, the import is read in-process. Test: with `Worker` made to throw, the committed Qantas fixture and the boarding pass still import.
   - One log line at start-up says which mode is in use, with no content.
   - `/healthz` reports `reader: "worker"` or `"inline"`, from a start-up self-test that reads a built-in sample.
   - **On a Vercel preview deploy of this branch, before go-live:** read `/healthz`; import `qantas/return-gmail.eml` and the boarding pass; paste `booking` + 49,000 spaces + `!`. Record the mode, the three answers and their timings in the round note.
2. **Patient mail is dropped only on unmistakable markers.**
   - Keep:
     - `MRN`, `URN`, `IHI`, `NHI`;
     - `UR` followed by `number`, `no`, `#`, `:` or digits (so `UR 4471882` counts);
     - `Medicare number`;
     - a `Patient:` label, `Dear patient`, `Diagnosis:`;
     - `discharge summary` or `discharge letter`, `referral letter`;
     - `pathology` or `radiology` `report` or `results`;
     - `nil by mouth`, `next of kin`.
   - Remove:
     - `DOB` and `date of birth`;
     - every `admission …` and `admitted …` pattern;
     - line-start `Plan:`, `Procedure:`, `Operation:`, `Impression:`, `Allergies:`, `Medications:`;
     - `medical history` and the other history headings;
     - `referral for` or `to`, `fasting from`;
     - **the four-clinical-words rule.**
   - The answer for dropped mail is `Looks like patient mail. Nothing was kept`.
   - Test: all eight `health-words` fixtures are read. r5 fixtures d and e, and the operating-list entry, give nothing and keep nothing.
3. **Text readings are judged by the booking.**
   - A flight read from text needs a departure time **and** an arrival time. Test: the GP referral, the keyword-free summary and the pasted instruction give nothing.
   - An imported item that fails validation with an error is not created. Test: the outpatient letter (check-out on the check-in day) gives nothing.
   - A one-off calendar entry inside an email creates nothing. Only an `.ics` the doctor uploads directly makes a waiting entry.
   - The text stay rule reads `Guest:` or `Guest name:`. A guest or passenger surname that is not the account's gives `Different name`. Test: the patient's hotel booking waits with `Different name`.
4. **Agreement between markup and text.**
   - A flight needs its number, its date, both airports (code or town) and its departure time in the text.
   - Text inside an element hidden inline does not count: `display:none`, `visibility:hidden`, the `hidden` attribute, `font-size:0`, `opacity:0`.
   - Test: both new hostile fixtures wait. The five committed markup fixtures still file.
5. **A round note**, with the Vercel preview results from fix 1.

## 8. What may start now

- **Slice 4 fixtures:** yes. Build the corpus towards the 60-fixture minimum and the full wrapper matrix. That is fixture files and `expected.json` only.
- **Slice 4 reader code** (templates, the car rule, flight plus hotel from one text): after the re-check. It touches the same files as fixes 2 to 4.
- **Go-live of slice 3:** after the re-check passes **and** the preview deploy results are in.

Carried to slice 4, unchanged: the `EXAMPLE/SAM DR` name form; `Arrival` and `Departure` wording for stays (my new Marriott fixture is missed, which is fine today); a text email with a flight and a hotel giving both.

Recommended reviewer: Angus, on his return, for decision 1.
