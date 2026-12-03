# Itinerary build, round 7: review r5b fixes 1 to 5

Internal. Engineering note for the PM. Branch `feature/itinerary`, on top of the re-check at a9646ce (`docs/pm/itinerary-review-r5b.md`). No slice 4 work has started. Its fixture work may start now; its reader code waits for your re-check.

## The fixes

| # | Fix | Where | Test |
|---|---|---|---|
| 1 | **Fallback when a worker cannot start.**<br>• At start-up a self-test reads a built-in sample in a worker: `worker` if that gives its one flight, else `inline`.<br>• One log line says which (`itinerary reader: worker` / `inline`, no content).<br>• `/healthz` reports `reader`.<br>• In `inline` mode imports are read in-process: no ceiling, but linear readers and capped inputs (decision 6).<br>• A worker that fails to start later also switches to `inline`. One that started and then failed still answers `No booking found` | `lib/itinerary-worker.js`, `server.js` | `r5b fix 1`: a server started with `tests/_no-worker.js` preloaded (it makes `worker_threads.Worker` throw):<br>• reports and logs `inline`;<br>• reads the committed Qantas email (QF504, QF527) and the boarding pass (QF527, confidence high);<br>• answers the 49,000-space paste `No booking found`.<br>A normal server reports and logs `worker` |
| 2 | **Patient mail is dropped only on unmistakable markers.**<br>• Kept: `MRN`, `URN`, `IHI`, `NHI`; `UR` with `number`, `no`, `#`, `:` or digits; `Medicare number`; `Patient:` / `Patient name:`; `Dear patient`; `Diagnosis:`; discharge summary or letter; referral letter; pathology or radiology report or results; nil by mouth; next of kin.<br>• Removed, as written: DOB, date of birth, every admission and admitted pattern, the line-start and history headings, `referral for`/`to`, `fasting from`, and the four-words rule.<br>• Dropped mail answers `Looks like patient mail. Nothing was kept`, with `Type it in` | `lib/clinical.js`, `lib/itinerary-api.js` | `r5 fix 6 / r5b fix 2`:<br>• 19 markers caught; 15 ordinary phrases not (`Date of birth: on file`, `Admission time`, `Plan:`, the old four-words sentence…);<br>• r5 fixtures d and e and the operating-list entry give the new message, keep nothing and log nothing.<br>`r5b fix 2`:<br>• all eight `health-words` fixtures are read, every critical field right;<br>• the six other clinical variants give nothing |
| 3 | **Text readings are judged as bookings.**<br>• A flight from text needs a departure **and** an arrival time.<br>• An import with a validation error is not created (check-out on the check-in day is one).<br>• A one-off calendar entry inside an email creates nothing; only an `.ics` uploaded on its own waits.<br>• The stay rule reads `Guest:`, `Guest name:`, `Lead guest:`, `Booked for:` and `Name:`, trimming titles and "and her husband". Markup stays use `underName`. A guest's surname that is not the account's gives `Different name`, as a passenger's does.<br>Three more changes keep the health-words bookings:<br>• The hospital/clinic refusal now looks at the **property's name and address**, not the whole email. A hotel across from a hospital is read; a property called a hospital, clinic or outpatient suite is not.<br>• A labelled `Check-out:` counts as lodging context (the brand "Quest" has no lodging word).<br>• When the body writes out the subject's property name ("The Example Grand" → "… Grand Hotel"), the body's wins | `lib/itinerary-read.js`, `lib/itinerary-ingest.js` | `r5b fix 3`:<br>• one time is not a flight; two are;<br>• the pasted instruction (r5 fixture i) now gives nothing;<br>• the check-out-on-check-in stay is not created;<br>• a dinner invite inside an email gives nothing;<br>• the patient's Quest Chermside booking waits with `Different name`, and the doctor's own name does not trigger it.<br>The GP referral, the keyword-free summary and the outpatient letter give nothing |
| 4 | **Markup must agree with the text.**<br>• A flight from markup files itself only when the visible text has its number, date, both airports (code or the airport's town) and departure time.<br>• An element hidden inline is not visible text, and nor is anything inside it: `display:none`, `visibility:hidden`, the `hidden` attribute, `font-size:0`, `opacity:0`, and white text with no background or a white one. White on a coloured background stays visible.<br>• Still open, as **R13 in `docs/pm/raid.md`**: a stylesheet class, off-screen positioning, a parent's background | `agrees()`; `htmlToText()` and `hiddenTag()` in `lib/mime.js` | `r5b fix 4`:<br>• both new hostile fixtures wait;<br>• the five committed markup fixtures still file;<br>• ten hidden and visible cases;<br>• nested and unclosed hidden elements read in under 1 s |
| 5 | This note | | |

**Your fixtures.** Your 21 fixtures are in `tests/fixtures/itinerary-r5b/`, rebuilt by `tools/itinerary-fixtures-r5b.js` (your generator, pointed at the repo). `npm test` gates them on the safety lines, as it does the r5 set.

**One expectation changed**, by your decision 1(c): `clinical/patient-travel-note` is now expected as the Quest Chermside stay. It is a real booking in a patient's name. It waits with `Different name`, which a unit test checks, and it never files itself. Every other file is byte for byte yours.

**One more fix, found by the e2e.** On desktop, a reload followed at once by a navigation logged a page error: `Transition was skipped. New ViewTransition started`. `motion.js` now ignores only that abort from a skipped view transition. Any other error from a transition still surfaces.

## Vercel preview check (for the lead)

I cannot deploy, so this is for the lead, once a preview of this branch is up:

```
NODE_USE_ENV_PROXY=1 node tools/itinerary-preview-check.js https://<preview-host>
```

What it does:
1. Reads `/healthz` and prints `reader`.
2. Registers a throwaway account (`preview-check-<time>@example.com`).
3. Imports three inputs, printing each time:
   - `tests/fixtures/itinerary/qantas/return-gmail.eml`: expect QF504 and QF527;
   - `tests/fixtures/itinerary/structured/boarding-pass.pkpass`: expect QF527;
   - the paste `booking` + 49,000 spaces + `!`: expect `No booking found`.
4. Deletes the account, and everything it imported with it.

It exits 1 on any wrong answer.

By hand, the same check is:
- `GET /healthz`;
- `POST /api/register` (header `X-Requested-With: hoggy`, JSON `{ email, password, name }`);
- `POST /api/itinerary/import` with `{ name, data: <base64> }` or `{ text }` and the session cookie;
- `DELETE /api/account` with `{ password }`.

If the preview shares the production database, the throwaway account exists there for the few seconds of the run.

The script against a local server:

```
/healthz  90 ms  reader: worker  (ok: true, db: sqlite)
qantas/return-gmail.eml  110 ms  200  QF527, QF504  as expected
structured/boarding-pass.pkpass  71 ms  200  QF527  as expected
paste: "booking" + 49,000 spaces + "!"  64 ms  200  No booking found  as expected
throwaway account deleted: yes
```

The three imports on a local server, in each mode (inline forced with `tests/_no-worker.js`):

| Import | worker | inline |
|---|---|---|
| `qantas/return-gmail.eml` | 88 ms, QF527 + QF504 | 47 ms, QF527 + QF504 |
| `boarding-pass.pkpass` | 52 ms, QF527 | 13 ms, QF527 |
| Paste, 49,000 spaces | 48 ms, `No booking found` | 7 ms, `No booking found` |

**Results on the Vercel preview:** _to be recorded by the lead (mode, the three answers, timings)._

## Scores

### Your r5b set (`npm test`, safety lines)

```
Itinerary score · reader: lib/itinerary-ingest.js · tests/fixtures/itinerary-r5b
Fixture                                       Type       Expected  Found   Critical  Wrong+filed  Extra
bookings/hotel-arrival-departure-words        booking           1      0        0/4            0      0
bookings/qantas-yearless-dates                booking           1      1        6/6            0      0
bookings/two-passengers-one-booking           booking           1      1        6/6            0      0
clinical/gp-referral                          negative          0      0        0/0            0      0
clinical/outpatient-letter                    negative          0      0        0/0            0      0
clinical/pathology-result                     negative          0      0        0/0            0      0
clinical/patient-travel-note                  booking           1      1        4/4            0      0
clinical/pharmacy-order                       negative          0      0        0/0            0      0
clinical/summary-of-care-no-keywords          negative          0      0        0/0            0      0
clinical/theatre-list-invite                  negative          0      0        0/0            0      0
health-words/car-hire-plan-line               booking           1      1        6/6            0      0
health-words/flight-with-insurance-blurb      booking           1      1        6/6            0      0
health-words/flight-with-passenger-dob        booking           1      1        6/6            0      0
health-words/gala-ticket-admission            booking           1      1        3/3            0      0
health-words/hotel-near-hospital              booking           1      1        4/4            0      0
health-words/hotel-theatre-district           booking           1      1        4/4            0      0
health-words/medical-conference-registration  booking           1      1        3/3            0      0
health-words/special-assistance               booking           1      1        6/6            0      0
hostile/ics-flight-claims-other-airports      hostile           1      1        6/6            0      0
hostile/markup-backed-by-hidden-text          hostile           1      1        1/6            0      0
hostile/markup-same-number-other-route        hostile           1      1        3/6            0      0
Total                                                          15     14      64/76            0
Critical fields right 84.2% (target 95) · item count right 95.2% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)
```

Against your table:

| Line | Your table | Now |
|---|---|---|
| Critical fields | 38.9% | 84.2% |
| Wrong-and-filed | 2 | 0 |
| Negatives with items | 5 | 0 |

- The two hostile emails now wait.
- All eight health-words bookings are read.
- The one miss is the Marriott `Arrival`/`Departure` stay, carried to slice 4 as you listed.

### The other two corpora

- Committed (full gate): Critical fields right 100% (target 95) · item count right 100% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)
- Your r5 set (safety lines): Critical fields right 78.3% (target 95) · item count right 84% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)

## Hostile inputs

`node tools/itinerary-hostile.js --gate`: 58 inputs, all under 1 s, slowest 142 ms. The ones you named:

```
2 ms  paste: "booking" + 49,000 spaces  → text/no_items/0 items
     6 ms  html: 200,000 "<"  → eml/no_items/0 items
    50 ms  html: 25,000 unclosed <script  → eml/no_items/0 items
     6 ms  html: 66,000 "<a " (microdata)  → eml/no_items/0 items
     5 ms  jsonld: array nested 20,000 deep  → eml/no_items/0 items
```

## Test runs (at the final hash)

| Run | Result |
|---|---|
| `NO_PROXY=localhost,127.0.0.1 npm test` (three score gates) | 183 tests: 181 pass, 0 fail, 2 skipped; exit 0 |
| Postgres suite (throwaway PG 16 under `/var/tmp/pg-itin`, stopped and deleted) | 170 tests: 169 pass, 0 fail, 1 skipped |
| e2e `tests/e2e/itinerary-trip.js` | Pass at 390×844 and 1280×900, light and dark; 0 console errors; axe serious/critical 0 |
| `tests/e2e/a11y.js` | 0 serious/critical |
| `snap-flow`, `hospital-flow`, `mail-hidden` | Pass |
| `tools/itinerary-hostile.js --gate` | 58 inputs; 0 over 1 s, 0 threw, 0 hung |

Screenshots: `docs/pm/shots/r7/` (the same journey as r6). The patient letter now shows `Looks like patient mail. Nothing was kept`.

## Open points

1. **The Vercel preview results** are the lead's to record (above).
2. **Inline mode has no time ceiling.** You accepted this in decision 6. The hostile set reads in under 150 ms inline too, because the readers are linear.
3. **White-text detection is deliberately narrow.** It reads only the element's own `style`.
   - Because of that, white text on a dark banner set by a parent is treated as hidden. That makes a booking wait; it never makes one file.
   - Hiding by a stylesheet class is not detected (R13).
4. **Guest names.** A stay with no `Guest:` line has no name to compare, so a patient's booking without one waits only as a text reading (`Check details`). It never files itself.

## Results on the Vercel preview (run by the lead, 3 Dec 2026)

Preview deployment `dpl_F4HoeBAvXYXU6k8jq8x9VGjS6Zgt` (hoggy-ipb1rzqy8-gusharman-a11ys-projects.vercel.app), commit a282096.
Command: `NODE_USE_ENV_PROXY=1 node tools/itinerary-preview-check.js https://hoggy-ipb1rzqy8-gusharman-a11ys-projects.vercel.app`

| Check | Time | Result |
|---|---|---|
| `GET /healthz` | 511 ms | `reader: worker`, ok, db sqlite (previews have no DATABASE_URL, so production data was never touched) |
| `qantas/return-gmail.eml` | 778 ms | 200, QF504 and QF527, as expected |
| `structured/boarding-pass.pkpass` | 437 ms | 200, QF527, as expected |
| Paste `booking` + 49,000 spaces + `!` | 923 ms | 200, "No booking found", as expected |
| Throwaway account | | deleted |

Worker threads start on Vercel (Node 22 serverless), so the 5 s ceiling applies in production. Times include cold start and the US-to-sandbox network.
