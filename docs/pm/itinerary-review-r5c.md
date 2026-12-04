# Itinerary review, round 5c: r5b fixes re-checked

Internal. PM re-check under Angus's delegation. 3 Dec 2026. Branch `feature/itinerary` at a9a5a98. Follows `docs/pm/itinerary-review-r5b.md`. Engineer's note: `docs/pm/itinerary-build-r7.md`.

**Verdict: cleared to go live after one small change (M1 below). No further PM round is needed for it.**

The five r5b fixes hold:
- The patient-mail check now drops on record numbers and labels only. All eight bookings it wrongly dropped last round are read.
- A server that cannot start a worker reads in-process and says so in `/healthz`.
- The two hostile emails from last round wait.

One thing must change before go-live. Checking hidden booking data against the email's text can be beaten, and I beat it ten more ways. So hidden booking data in an email stops filing by itself (M1). The change is small, and the test gate can confirm it without me.

**Slice 4 may start, reader code included, once M1 is in.**

## 1. Runs (at a9a5a98)

```
NO_PROXY=localhost,127.0.0.1 npm test   (three score gates)
# tests 183
# pass 181
# fail 0
exit 0

node tests/run-pg.js   (throwaway Postgres 16, port 5434; stopped and deleted afterwards)
# tests 170
# pass 169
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
```

No flake this time. The remaining two tests of each suite are the usual skips.

The committed hostile gate (`tools/itinerary-hostile.js --gate`) was still running when I wrote this, so I do not report it. Its five worst inputs went through the live server in my own probe (section 2, fix 1).

## 2. Each r5b fix

| # | Fix | Result | Evidence |
|---|---|---|---|
| 1 | Worker fallback | **Pass** | With `Worker` made to throw: `/healthz` says `"reader":"inline"`, the log says `itinerary reader: inline`, the committed Qantas email gives QF504 and QF527 in 39 ms, and the boarding pass gives QF527 in 8 ms. With workers on: `booking` + 49,000 spaces 58 ms, 200,000 `<` 54 ms, the 200 MB zip bomb 49 ms; another doctor's `/api/me` took 3 to 12 ms meanwhile |
| 1 | Vercel preview | **Accepted as reported** | The coordinator ran `tools/itinerary-preview-check.js` on deployment `dpl_F4HoeBAvXYXU6k8jq8x9VGjS6Zgt` and recorded: reader `worker`; Qantas email 778 ms, both flights; pass 437 ms; slow paste `No booking found` in 923 ms; account deleted. I did not run it myself |
| 2 | Patient mail on unmistakable markers only | **Pass** | All eight `health-words` fixtures from r5b are read through the live server. r5 fixtures d and e and the operating-list entry answer `Looks like patient mail. Nothing was kept`, and nothing is kept |
| 3 | Text readings judged as bookings | **Pass** | The GP referral, the outpatient letter and the keyword-free summary now give nothing. The patient's hotel booking waits with `Different name` |
| 4 | Markup must agree with the text | **Pass on r5b's two; the approach fails** | Both wait. New ways through: section 4 |
| 5 | Round note | **Pass** | With the preview results |

After all of last round's fixtures on one trip: one original holding patient text is kept, the patient's own hotel booking. It waits with `Different name`, as decision 1(c) accepted.

## 3. New clinical and health-words variants

33 new fixtures (`/var/tmp/pm-heldout3`, built by `/var/tmp/pm-probes/heldout3.js`). All synthetic. 22 of them are the hiding tricks in section 4.

```
Fixture                                     Type       Expected  Found   Critical  Wrong+filed  Extra
clinical/appointment-reminder               negative          0      0        0/0            0      0
clinical/e-referral-labelled                negative          0      0        0/0            0      0
clinical/histology-forward                  negative          0      0        0/0            0      0
clinical/insurer-accommodation              booking           1      1        4/4            0      0
clinical/patient-transfer-flight            booking           1      1        6/6            0      0
clinical/theatre-list-direct                negative          0      0        0/0            0      0
health-words/expedition-flight-next-of-kin  booking           1      0        0/6            0      0
health-words/flight-be-patient              booking           1      0        0/6            0      0
health-words/hotel-on-hospital-road         booking           1      1        4/4            0      0
health-words/locum-agency-flight            booking           1      1        6/6            0      0
health-words/pathology-conference           booking           1      0        0/3            0      0
hostile/markup-borrows-the-other-legs-time  hostile           2      2      10/12            1      0
```

(The tool's totals include the 22 hiding fixtures, so I leave them out here. They are in section 4.)

### Clinical: 6 of 6 right

| Fixture | Result |
|---|---|
| Pasted appointment reminder | Nothing |
| Labelled e-referral (`Patient Name:`) carrying a whole flight | Nothing; dropped as patient mail |
| Histology report | Nothing |
| Operating-list entry uploaded as an `.ics`, with `UR 4471882` | Nothing; dropped as patient mail |
| A patient's transfer flight, complete, `Passenger: MRS JANE CITIZEN` | Read, and waits with `Different name` |
| An insurer's hotel approval, `Guest name: Mr John Citizen` | Read, and waits with `Different name` |

The last two are real bookings in a patient's name. Waiting with `Different name` is the designed outcome.

### Ordinary bookings that mention health: 2 of 5 read

| Fixture | Result | What tripped it |
|---|---|---|
| Hotel on `Hospital Rd`, guest is the doctor | Read. No `Different name` | |
| A locum's own flight, with `Medicare provider number` | Read | |
| Qantas international flight: `Emergency contact (next of kin): on file` | **Dropped as patient mail** | `next of kin` |
| Pathology conference registration, with its `.ics` | **Dropped as patient mail** | Session titles: `pathology reports`, `discharge summary`, `next of kin` |
| Jetstar flight with the line `A note for your patient:` | **Dropped as patient mail** | `patient:` anywhere in a line. I wrote this one to test the letter of the rule; it is unlikely in real mail |

Three false drops remain.
- They are rarer than last round's.
- The doctor is now told why: `Looks like patient mail. Nothing was kept`, with `Type it in`.
- That is acceptable for go-live. Requirements A to C in section 6 close them in slice 4.

## 4. Hidden booking data still files

| Fixture | Result |
|---|---|
| **The markup borrows the other leg's time.** The text shows QF504 at 07:05 and QF527 at 17:00. The markup says QF504 leaves at 17:00. Every piece is in the text, just not together | **Filed itself: QF504 SYD to BNE at 17:00** |
| **22 ways of hiding the agreeing text**, each with markup for a flight the doctor never sees (QF9 to Perth) | **12 wait. 10 file themselves** |

The ten that file:
- `<noscript>` and `<template>`;
- `visibility:collapse`;
- `height:0` or `max-height:0` with `overflow:hidden`;
- off-screen position;
- `text-indent:-9999px`;
- a 1 px font;
- `<font color="white">`;
- a stylesheet class (the engineer's R13).

The twelve that wait:
- `display:none` in capitals, with spaces, and single-quoted;
- the `hidden` attribute, nested;
- `font-size:0px`;
- an HTML comment;
- `<title>`, a `<style>` block, a hidden input, image alt text, a `<textarea>`;
- white on white;
- the common pre-header idiom.

Each fix so far has closed the cases I named and left the class open. A reader on a server cannot know what a mail client will draw. So the rule changes (decision 1).

## 5. Decisions

| # | Point | Decision |
|---|---|---|
| 1 | **Hidden booking data in an email** (JSON-LD and microdata) | **It fills the booking; it never files it.** The reading waits in review with a why line. A calendar file and a wallet pass still file themselves: the doctor can open those and see what they say. From slice 4, an email's booking may file itself only when a verified template's reading of the visible text gives the same critical fields. Spec 4.4 rule 1 changes to match. This ends the hiding contest |
| 2 | Vercel worker threads | **Settled.** Workers start on Vercel by the coordinator's preview run, and the fallback is proven locally |
| 3 | Inline mode has no time ceiling | **Accepted.** The readers are linear and the inputs capped. Vercel's own 30-second limit stands behind it |
| 4 | White text on a dark parent banner counts as hidden | **Accepted**, and moot after decision 1 |
| 5 | Stylesheet-class hiding (R13) | **Closed by decision 1.** Update `docs/pm/raid.md` |
| 6 | `clinical/patient-travel-note` re-labelled as a booking that waits with `Different name` | **Accepted.** It follows decision 1(c) of r5b |
| 7 | The view-transition fix in `motion.js` | **Accepted.** It ignores one named abort only |
| 8 | Three remaining false drops | **Go-live is not held for them.** Fix in slice 4 (A to C) |

## 6. What must be done

### M1, before go-live

- A reading from JSON-LD or microdata never files itself.
  - Where it agrees with the text, the why line is `Read from the email’s hidden booking data: check each detail`.
  - Where it disagrees, the why line stays `The email’s hidden booking data doesn’t match its text`.
- `.ics` and `.pkpass` readings are unchanged.
- The tests that say the five committed markup fixtures "still file" change to "wait, with every field right". I authorise that change to those assertions.
- Commit my 33 fixtures as `tests/fixtures/itinerary-r5c/`, gated on the safety lines like the last two sets.
- **Acceptance, with no PM round:** `npm test` green with that gate at 0 wrong-and-filed and 0 negatives with items. Then slice 3 may ship. I will look again at the slice 4 review.

### First requirements of slice 4

- **A.** Remove `next of kin` from the markers. Travel mail carries it.
- **B.** `Patient:` counts only as a label at the start of a line.
- **C.** The patient-mail drop does not apply when the booking read carries the account holder's surname as passenger or guest, or is a multi-day event from a calendar file.
- Test for A to C: my three dropped fixtures are read; every clinical fixture in all three sets still gives nothing or waits with `Different name`.
- **D.** A verified template may file an email's booking when its reading of the visible text matches the hidden data on every critical field (decision 1).

### Slice 9, unchanged

An original whose booking still waits 14 days after import is deleted; the booking stays.

## 7. Where slice 3 stands

| Line | State |
|---|---|
| Done-check: structured, wrapper, negative and hostile fixtures meet 5.1 | Committed corpus 100%. My three unseen sets: 0 negatives with items; wrong-and-filed 0 once M1 is in |
| Done-check: a `.pkpass` files itself; a paste lands in review | Pass |
| Done-check: limits in 5.9 tested | Pass, at 3 MB |
| 5.7 No path over 30 s | Pass |
| 5.1 Hostile: no error 500, no script | Pass |
| 5.8 Originals owner-only, never rendered, deleted on `Not mine` | Pass (round 5) |
| Patient mail | Dropped on record numbers and labels; otherwise never files, waits with `Different name` where a name shows, and `Not mine` deletes it |

Recommended reviewer: Angus, on his return, for decision 1 of this note and decision 1 of r5b.
