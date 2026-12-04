# Improve review, round 2

Internal. PM review of `feature/improve-2` at `975f2c7` (r1b follow-ups N1 to N4, backlog items 6 to 10), 4 Dec 2026.
Build note: `docs/pm/improve-build-r2.md`.

## Verdict

**Go live after two small fixes (round 2b, both size S).** Everything claimed works and every suite is green. The two
fixes are wrong information this round introduced, so they should not ship:

1. **A New Zealand doctor sees Australia's CPD types.** The CPD page shows "Educational 0 h · Reviewing performance 0 h ·
   Measuring outcomes 0 h" to an NZ GP, whose form has no Type field. After one entry it adds "No type 509 h". Same for a UK doctor.
2. **Change specialty in Settings and the college stays.** Emergency Medicine → Anaesthesia, Save: the profile reads
   "Anaesthesia · ACEM", and Get started ticks "Check college and home airport ✓ (done)".

| Item | Result |
|---|---|
| N1 place filter | **Pass** |
| N2 NZ first shelf | **Pass** |
| N3 Back after reload | **Pass** (build e2e) |
| N4 Trips, no list | **Pass** (build e2e) |
| 6 College and airport | **Pass at sign-up. Fail on a later specialty change** (M2) |
| 7 Add CPD entry | **Pass for Australia. Fail for the NZ totals row** (M1) |
| 8 Course dates out | **Pass**, with a data follow-up |
| 9 Real dates | **Pass**, three small edges |
| 10 Conference page | **Pass** |

## What was run

Fresh clone at `975f2c7`. `data-combined` is fully merged (0 behind).

| Check | Result |
|---|---|
| `npm test` | 233 tests, 231 pass, 0 fail, 2 skipped |
| Postgres 16, throwaway cluster under `/var/tmp`, deleted | 220 tests, 219 pass, 0 fail, 1 skipped. No flake |
| `tests/e2e/improve-r2.js` | PASS 162 checks |
| `tests/e2e/improve-r1.js` | PASS 97 checks |
| `tests/e2e/itinerary-trip.js` | pass |
| `tests/e2e/a11y.js` | `{}` · PASS 0 serious or critical |
| `tests/e2e/client-ready.js` x2 | pass, pass |
| `git status` after all e2e | clean |
| `tests/e2e/perf.js`, 7 runs, slow 4G + 4x CPU | h1 **2,296 ms** median (2,259 to 2,431) · first card **3,183 ms** (3,097 to 3,798) · **477 KB** · repeat 4 KB |

The engineer's numbers hold. My walk: 390x844 and 1280x900, light and dark; signed out in Sydney, Auckland and London;
signed in as EM in Queensland, GP in Canterbury NZ, dermatologist in NZ, nurse in WA, GP in the UK. 0 console errors, no
sideways scroll. Shots: `/var/tmp/pmaudit-shots/r2-*`.

## The test changes

| Change | Verdict |
|---|---|
| `client-ready.js` expects "1 of 5 done" and "ACEM · BNE" | **Justified.** Get started has a fifth step; the test got stricter |
| `improve-r1.js` item 3 waits for the quote | **Justified.** The sheet now draws before its details (F3) |
| `improve-r1.js` item 4 compares conferences only; F8 works out how many NZ rows can lead | **Justified.** Follows item 8 and N2, and no longer breaks as dates pass |
| `improve-r2.js` re-reads an axe finding after 1 s | **Accepted, hides nothing I can find.** I ran axe 250 ms after sign-up, with no wait and no retry, in five sign-ups across both sizes and themes: 0 findings each time. The settled pages are clean too. The re-read never fired in my run. Ask: print a line when it does fire, so a rising count is seen |
| `tests/_port.js` free ports | **Justified** |

**The h1 time.** Not a regression in the code path: 7 of 7 runs under 2.5 s, median 2,296 against 1b's 2,296 on my
machine. What has moved is weight: 449 KB → 477 KB. The list grew with the data (about 187 KB → 241 KB compressed) and h1 on
slow 4G tracks bytes. There are 23 KB left under the 500 KB line and the data adds rows every day. That is the first
item for round 3.

## Item by item

### 6. College and airport

| Sign up as | College | Home | Flights | Verdict |
|---|---|---|---|---|
| Emergency Medicine, QLD | ACEM | Brisbane, BNE | "from BNE" | ✔ |
| General Practice, Canterbury NZ | RNZCGP | Christchurch, CHC | "from CHC" | ✔ |
| Dermatology, NZ, no region | NZDS | none ("No airport") | no "from" | ✔ airport. College: see below |
| Nursing, WA | none ("set your college") | Perth, PER | "from PER" | ✔ |
| General Practice, United Kingdom | none | none | no "from" | ✔ |
| Signed out | "set your college" | | | ✔ |

All 71 specialties map. Found:

- **M2.** Settings: pick another specialty and Save. The college field is untouched and the checklist step ticks as done.
- NZ Dermatology → "NZDS". The app's own NZ requirements list names the Australasian College of Dermatologists and no NZDS. One of the two is wrong. `[UNVERIFIED]`, for the NZ desk.
- NZ and UK accounts get currency AUD.
- Every non-Australian gets "0 of 50 hrs". 50 is the Medical Board of Australia's figure.

### 7. Add CPD entry

Fixed at 390 px: 0 labels outside the sheet in all five accounts (`r2-phone-em-qld-cpd-add.png`,
`r2-phone-dark-derm-nz-cpd-add.png`). Australia: Type is required, the three sub-totals add up (506 + 1.5 + 0 = 507.5),
entries dated 2025 and 2027 stay out of the 2026 total. NZ: six theme rows, 44 px.

- **M1.** The type totals row shows for every country (`r2-desktop-dark-nz-gp-cpd.png`).
- Australia lost all four general themes (cultural safety, health equity, professionalism, ethical practice) along with the two Māori ones. My fix text said NZ themes for NZ only; it meant the two Māori rows. The Medical Board's standard names those four for every Australian doctor `[UNVERIFIED from memory: check the standard before restoring]`.
- One entry of 500 hours saves. Cap at 24 a day, or ask "500 hours?".
- A nurse gets the Medical Board's three types.

### 8. Course dates

Home shelves, Discover's list and Upcoming CPD carry no course date. "ATLS" is two course cards, not a card per date.
Counts are computed: "4,703 conferences · 884 course dates" in Sydney.

- **The conference count is still soft.** 895 rows are tagged `course`. Of the 4,733 left, 256 have a course word in the name, 124 of them "Course" itself ("Mayo Clinic Simulation Instructor Development: Basic Course - April 20, 2027", "Banff Common Fractures & Dislocations Course 2027", "Airway Management EMPT Course (ICLO Verona)"). A further 97 rows are 13 commercial seminar series repeated by date (Northwest Seminars "Critical Care: The Team Approach" x15). The build's "6 untagged" is the validator's narrow rule. Australia and NZ are clean: 3 of 279. Data desk.
- Home says 4,703 and `/about` says 4,733 at the same moment. Home counts from the viewer's date (5 Dec in Sydney), `/about` from the server's (4 Dec). Backlog item 17.
- Two course numbers sit side by side on Home: "884 course dates" and "Course sessions 5,562". The 884 can only be reached by search (the build's stated gap).

### 9. Dates

Quick choices, From and To with years, the pill ("Feb 2027 – Apr 2027"), an old `?month=2` (opens Mar 2027) and typed
"March 2027" (31 results in Australia & NZ, the same 31 as the filter) all work. Estimates ("Usually March 2027") are
included and labelled.

| Edge | Got | Want |
|---|---|---|
| `from=2027-04&to=2027-02` | Right rows, pill reads "Apr 2027 – Feb 2027" | Swap the label too |
| `from=garbage&to=2027-13` | Pill reads "undefined garbage – undefined 2027" | Ignore bad values |
| "mar 27" | "0 results · 9 courses", a German course first | A two-digit year after a month is a year |
| "january 2026", `from=2026-01&to=2026-06` | "No conferences match" | "That's in the past" |
| Search sheet | "Anywhere" is lit under Where while the button says "Show 277 results" (the Australia & NZ switch is on) | One control, or show the switch here |

### 10. Conference page

Phone poster uncropped: numeral, coordinates and stamp inside (`r2-phone-syd-conf.png`). "check organiser" 0 times, one
line "CPD and fees: organiser ↗", one "No reviews yet", no empty "Covered in". Desktop mosaic reads well in dark
(`r2-desktop-dark-akl-conf.png`); the stated crop is cosmetic. axe on the sheet: 0. "Official site" still opens the home
page (item 11, not this round).

### N1, N2

`?q=cardiology&city=Melbourne`: "None in Melbourne · Cardiology anywhere", no course listed. Auckland: six NZ cards lead
the first shelf, "Near NZ school holidays".

## Fixes

**Round 2b, before go-live**

| # | Fix | Done-check |
|---|---|---|
| M1 | Show the three type totals only for a doctor in Australia. Never show "No type" to anyone who was not asked for a type | e2e: NZ and UK accounts, CPD page before and after an entry: none of "Educational", "Reviewing performance", "Measuring outcomes", "No type". AU account unchanged |
| M2 | In Settings, when the specialty (or country) changes and the college is still the one Hoggy set, set the new one and say so ("College: ANZCA"). A college the doctor typed is left alone. The checklist step ticks only when the doctor has seen the college and airport fields after the last such change | e2e: EM QLD → Anaesthesia → Save: profile ANZCA; typed "ACRRM" survives a specialty change; unit test over the map |

**Next round, not blocking**

| # | Fix |
|---|---|
| S1 | Dates: the five edges in the table above |
| S2 | Australia: restore the four general "Counts toward" rows once checked against the Medical Board standard |
| S3 | Sign-up sets currency from country (NZD for NZ). No hour target named outside Australia until one is sourced |
| S4 | CPD hours: question an entry over 24 hours |
| S5 | `improve-r2.js`: print a line whenever the axe re-read is used |
| S6 | NZ desk: source the dermatology college for NZ |
| S7 | Data desk: tag the remaining course rows (about 250) and the repeated seminar series; widen the validator rule to match |

## Round 3: the next five

| # | Item | Why now | Size |
|---|---|---|---|
| 1 | **Hold the weight line.** First visit under 400 KB with room to grow: load the rest-of-world list after the first shelf draws, trim the list row (short keys, coordinates to 2 places), move trip, receipt and CPD code out of the first bundle. `perf.js` fails the build over 450 KB or h1 over 2.4 s | 23 KB of headroom and the data grows daily | M |
| 2 | **Results you can scan** (backlog 12): compact rows on phone, 5 or more per screen, specialty on each | Discover is still one card a screen | M |
| 3 | **"Event page" and the trip card** (backlog 11 and 13): the button opens the stored event page; before the event the trip's main action is Book flights, the checklist says "To book", "In trips" becomes "View trip" | Both are small and sit on the path to booking | S + S |
| 4 | **CPD for the doctor's country** (backlog 25 with S2, S3): one requirements block, the right themes, target and currency per country; no NZ block for an Australian | M1 shows the page still assumes one country | M |
| 5 | **One number, and course dates in Courses** (backlog 17 and the rest of 8): the same count on Home, Discover and `/about`; the 884 course dates listed under Courses so one "courses" number remains | Two counts disagree on the same day; 884 dates are search-only | M |

After that: Settings in sections (15), no browser pop-ups (16), tap targets (23).

## Round record

Round improve-2, 4 Dec 2026. Claimed: N1 to N4, items 6 to 10. Gates: scope ✔, automated ✔, journeys ✔ with M1 and M2.
No decision needed from Angus.
