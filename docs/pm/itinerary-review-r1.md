# Itinerary review, round 1: slices 0 and 1

Internal. PM review under Angus's delegation (`docs/pm/decisions-2026-11-30.md`). 30 Nov 2026. Branch `feature/itinerary` at 9789ac8. Spec: `docs/pm/itinerary-spec.md`. Engineer's note: `docs/pm/itinerary-build-r1.md`.

**Verdict: pass with fixes.**

- **Slice 0: pass.** It stays live.
- **Slice 1: every written done-check passes, and the security checks pass.** My own probes found three things the done-checks did not cover, and each one breaks a rule in spec section 4:
  - wrong time zones given with no warning, from place names, from the country field and for five airports (4.5);
  - a typed card number and bare ticket numbers that get stored (4.2);
  - rows with an unknown zone sorted into the wrong place in a day (S2).
- Wrong times are what the spec says doctors forgive least, so slice 1 does not go live until fixes 1 to 9 are in.
- **Slice 2 may start once fixes 1 to 9 are in and the suites are green.** I will re-run the probes below; no full round is needed.

## How this was checked

- Read the whole diff `origin/data-combined...origin/feature/itinerary` (13 files, 2,855 lines added) against the scope of slices 0 and 1.
- Ran the suites myself. Results are below.
- Wrote about 450 probes against `lib/itinerary.js`, and ran them under eight process zones.
- Ran a two-user probe against a live server, once on SQLite and once on a throwaway Postgres 16.
- Checked the two data files: headers, size, and the source licences fetched from the source repositories.
- **Not done:**
  - The walk of S1 to S8 and the a11y run: slice 1 has no screens.
  - Held-out fixtures: they start at slice 4.
  - The copy-lint beyond what `npm test` already runs.

### Test runs (at f470788 and 9789ac8)

```
NO_PROXY=localhost,127.0.0.1 npm test
# tests 149
# pass 147
# fail 0
# skipped 2          (the two Postgres-only tests)
validate-data: errors: 0, warnings: 1574
check-experiences: 356 experiences, 0 errors, 0 warnings
Itinerary score · reader: none yet · tests/fixtures/itinerary
Total                                     2      0       0/12            0
Critical fields right 0% (target 95) · item count right 50% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)
exit 0

node tests/run-pg.js   (local Postgres 16, port 5434, fresh database)
# tests 136
# pass 135
# fail 0
# skipped 1          (the SQLite-only migration test)
ok 81 - 001_init.sql: runs on a fresh database, runs again, RLS on with no policies, nothing for anon/authenticated
ok 82 - two instances on one Postgres: accounts, sessions, reviews, files, inbound secret and rate limits are shared

node tests/e2e/mail-hidden.js   (Chromium, 390×844)
mail not live: pages with the address: none; trip tag rsna26
mail live: pages with the address: receipts; trip tag rsna26
mail-hidden: pass

tests/itinerary-time.test.js, one run per process zone
TZ=UTC:                  # tests 14 # pass 14 # fail 0
TZ=Pacific/Auckland:     # tests 14 # pass 14 # fail 0
TZ=Australia/Brisbane:   # tests 14 # pass 14 # fail 0
TZ=America/Los_Angeles:  # tests 14 # pass 14 # fail 0
TZ=Australia/Lord_Howe:  # tests 14 # pass 14 # fail 0
TZ=Pacific/Chatham:      # tests 14 # pass 14 # fail 0
TZ=Asia/Kathmandu:       # tests 14 # pass 14 # fail 0
TZ=Pacific/Kiritimati:   # tests 14 # pass 14 # fail 0
```

My probe output was byte-identical in all eight zones, so nothing in the library reads the process zone.

## 1. Scope

**Pass.** Nothing is outside slices 0 and 1.

| File | In scope because |
|---|---|
| `db/postgres/005_itinerary.sql`, `server.js` (schema, mount), `lib/db.js` | Migration 005 and the SQLite schema |
| `lib/itinerary.js`, `lib/itinerary-api.js` | Model, time, and item CRUD with `version` |
| `data/airports.json`, `data/place-tz.json`, `tools/build-airports.js` | The two data files and how one is built |
| `tests/itinerary-time.test.js`, `tests/itinerary.test.js`, `package.json` | The 5.3 tests and their place in `npm test` |
| `tests/pg.test.js` | 005 added to the schema lists; items added to the two-instance test, which the done-check asks for. No existing assertion was weakened |

Slice 2 was not started. `app.js` and `index.html` do not load `lib/itinerary.js` or either data file.

## 2. Done-checks

### Slice 0

| Done-check | Result | Evidence |
|---|---|---|
| Without `HOGGY_MAIL_LIVE`, no page shows a forwarding address | **Pass** | `mail-hidden.js`: `pages with the address: none` across 11 routes. `/api/me` gives `mail: {live: false}`. The server test checks 12 pages and files |
| With the flag, Receipts shows it (the control) | **Pass** | `mail live: pages with the address: receipts` |
| Score tool runs in CI | **Pass** | It is the last step of `npm test`. The table is printed above |
| Existing suites untouched and green | **Pass** | 147 pass, 0 fail |

One gap, which is a decision and not a failure: `/api/me`, register and login still return the address. See decision 1 and fix 1.

### Slice 1

| Done-check | Result | Evidence |
|---|---|---|
| Every row of 5.3, in three process zones | **Pass** | 14 of 14 in eight zones. I re-derived the rows by hand in my probes and got the same answers (table in section 3) |
| Cross-user 404 | **Pass** | Suite test, plus my probe on both databases: user B gets an empty list, and 404 on PATCH, confirm and DELETE of A's item |
| Two-instance Postgres test covers items | **Pass** | `ok 82`. My own probe on Postgres: 8 edits sent at once from one version gave one 200 and seven 409 |

## 3. Gate lines that apply this round

| Line | Result | Evidence |
|---|---|---|
| 5.3, all 16 rows | **Pass** | As above |
| 4.5 Times stored as printed; maths through `Intl` only | **Pass** | No date library. Output identical in eight process zones |
| 4.5 Clock-change times never resolved silently | **Pass** | Sydney 02:00 and 02:30 on 3 Oct 2027 are `gap`; 02:00 and 02:59 on 4 Apr 2027 are `fold`; 03:00 is fine. Lord Howe's half-hour change (02:15 gap, 01:45 fold) and Chatham (02:50 gap, 03:00 fold) are right. An arrival into Auckland at 02:30 on 26 Sep 2027 goes to review |
| 4.5 Stay and conference dates never become timestamps | **Pass** | A stay 2–5 Oct 2027 across the Sydney change: 3 nights, `startUtc` null, rows on 2, 3, 4 and 5 Oct |
| 4.5 Zone lookup gives the right zone or none | **Fail** | Fixes 2, 3 and 4 |
| 4.5 Unknown zone is shown as `local time` and goes to review | **Pass, with one fault** | Unknown airport: review, no conversion, `.ics` floating time. The fault is ordering: fix 5 |
| 4.2 Card, passport, date of birth, frequent flyer and ticket numbers are dropped | **Fail** | Fixes 6 and 7 |
| 4.1 Tables and columns; RLS on; no grants | **Pass** | `ok 81`. Every 4.1 column is present in both schemas |
| 4.8 Session and CSRF rules | **Pass** | Signed out: 401 on all four routes. No `X-Requested-With`: 403 |
| 4.8 `version`, 409 on mismatch | **Pass** | No version or a string version: 400. Stale: 409 with the current item. Race: one winner |
| 5.8 Other users get 404 | **Pass** | As above. Odd ids (`' OR 1=1--`, `../state`) get 404; a bad `trip` gets 400 |
| 5.8 Logs carry no names, references or addresses | **Pass** | Server log after my probe: start-up lines only |
| 5.7 `GET /api/itinerary`, 30 items, under 300 ms on Postgres | **Pass** | Median 4.5 ms, worst 17.9 ms over 25 calls, local Postgres 16 |
| 5.7 Airport data never in the first load | **Pass** | Not referenced by `index.html` or `app.js`. Slice 2 must keep it that way |
| 5.9 200 items per trip | **Fail** | Fix 8 |
| Q14 Data licences allow commercial use | **Pass** | Section 5 |

### Further cases from my probes, all correct

| Case | Result |
|---|---|
| BNE 06:00 → SYD 08:35, 15 Jan 2027 | AEST → AEDT, 1 h 35 min, 20:00Z → 21:35Z |
| SYD 21:30 25 Sep → AKL 03:30 26 Sep 2027 (NZ clocks change that night) | 3 h, AEST → NZDT, accepted |
| SYD 22:00 3 Apr → AKL 03:30 4 Apr 2027 (NZ clocks go back) | 4 h 30 min, AEDT → NZST, accepted |
| PER 23:55 → SYD 07:05 next day, January | 4 h 10 min, AWST → AEDT, `+1`, under the departure day |
| SYD → Lord Howe, January and July | LHDT (+11) and LHST (+10:30), 1 h 50 min both |
| WLG → Chatham Islands (CHT), January | `GMT+13:45`, 1 h 45 min |
| ADL → DRW January; DRW → BNE July | ACDT → ACST, 4 h 10 min; ACST → AEST, 3 h 50 min |
| AKL 10:00 16 Jan → RAR 15:00 15 Jan (arrives the day before) | accepted, 4 h, `plus` is −1. Slice 2 must show `−1`, not `+-1` |
| Hire car in Hobart 2 → 4 Oct 2027, 10:00 both | 47 h, which is right across the change |
| Unknown code `XQZ` | review, `Unknown airport`, no instant |

## 4. What fails

### A. Wrong zones with no warning (spec 4.5)

1. **Place names inside a street or hotel name win over the state and postcode.**

   | Input | Zone given | Right zone |
   |---|---|---|
   | addr `100 Melbourne St, South Brisbane QLD 4101` | Melbourne | Brisbane |
   | name `Brisbane St Apartments`, addr `12 Brisbane St, Perth WA 6000` | Brisbane | Perth |
   | name `The Adelaide Hotel`, addr `1 Ann St, Brisbane QLD 4000` | Adelaide | Brisbane |
   | addr `Wellington NSW 2820` | Auckland | Sydney |
   | addr `Hamilton VIC 3300` | Auckland | Melbourne |
   | name `Queenstown, Tasmania` | Auckland | Hobart |

   The first row is a real street beside the Brisbane convention centre. None of these goes to review.

2. **With no country, overseas places that share a name get an Australian or NZ zone.** `Sydney, Nova Scotia`, `Perth, Scotland`, `Newcastle upon Tyne`, `Hamilton, Bermuda`, `Melbourne, Florida`, `Brisbane, California` and `Auckland Park, Johannesburg` all resolve. Each should be unknown.

3. **A country written in full is cut to its first two letters.**
   - `New Zealand` becomes `NE`, `Austria` becomes `AU`, `United Kingdom` becomes `UN`.
   - A stay in Auckland with country `New Zealand` loses its zone.
   - `data/conferences.js` holds `country: "Australia"` and `countryCode: "AU"`. A conference row passed to `timeline({conf})` as stored gets a null zone. That is so for all 275 AU and NZ rows (36 cities).
   - The 5.3 test passes only because it hands in `countryCode`.

4. **Five airports in `data/airports.json` have the wrong zone.** I found them by eye in countries with more than one zone; the "nearest zone.tab location" rule causes them.

   | Code | Place | In the file | Right |
   |---|---|---|---|
   | AMQ | Ambon | `Asia/Makassar` (+8) | `Asia/Jayapura` (+9) |
   | FKI | Kisangani | `Africa/Kinshasa` (+1) | `Africa/Lubumbashi` (+2) |
   | PMC | Puerto Montt | `America/Coyhaique` (−3 all year) | `America/Santiago` (−4 in winter) |
   | FGU | Fangatau | `Pacific/Marquesas` (−9:30) | `Pacific/Tahiti` (−10) |
   | HOI | Hao | `Pacific/Gambier` (−9) | `Pacific/Tahiti` (−10) |

   The rest held up. All 157 AU and 28 NZ rows agree with their state. About 85 other airports I checked by offset were right, including ELP, PNS, CUN, TIJ, DPS, DJJ, PDL, TFS, IPC, YYT, YXE and KTM.

### B. Ordering (S2, 4.5)

5. **A timed row with an unknown zone, or a clock-change time, sorts by its wall time read as UTC, against real instants for the other rows.**
   - On one day, an unknown-airport flight at 10:00 lists after a Sydney flight at 14:00.
   - A 02:30 clock-change departure lists after an 06:00 one.
   - In Australia every such row drops to the end of its day.

### C. Privacy (4.2: never stored)

6. **A card number typed into the flight-number field is stored.** `details.flight: "4111111111111111"` is saved as `411111111111` (the first 12 digits) and copied into the title: `411111111111 SYD to MEL`. I confirmed this through the API. The field falls back to raw text when the value is not a flight number.

7. **Numbers the spec lists get through in free-text fields** (title, provider, reference, seat, cabin, passenger names, place names).

   | Kept | Example |
   |---|---|
   | Bare 13-digit ticket number | `0812345678901`, `ETKT 081 2345678901` |
   | Card with other separators | `4111.1111.1111.1111`, `4111/1111/1111/1111`, `4111_1111_1111_1111`, full-width digits |
   | Loyalty numbers by programme name | `Velocity 2101234567`, `Airpoints 12345678`, `QF 1234567` in the seat field |
   | Other identity numbers | `Medicare 2123 45670 1`, `Driver licence 12345678`, `Known traveller 12345678`, `Born 1 Feb 1980` |

   What already works:
   - Plain, spaced and dashed cards, and Amex, are dropped in 12 of the 13 fields I tried. The thirteenth is the flight-number field (item 6).
   - Labelled passport, frequent flyer, ticket and date-of-birth values are dropped.
   - Keys not on the whitelist never land (`details.passport`, `details.dob`, `details.price`).

### D. Limits (5.9)

8. **Moving an item into a trip skips the 200-per-trip limit.** `POST` checks it; `PATCH {tripId}` does not (read from the code, `lib/itinerary-api.js`). No test covers the limit on either route.

## 5. Data files

| | `data/airports.json` | `data/place-tz.json` |
|---|---|---|
| Rows | 1,343 airports, 221 countries, no duplicate codes | 195 places, 22 aliases |
| Size | 131,121 bytes; 46,047 gzipped | 11,973 bytes; 2,422 gzipped |
| Source in header | OurAirports `airports.csv`; IANA `zone.tab` | Hand-compiled from IANA `zone.tab` |
| Licence in header | Public domain | Public domain (CC0 1.0) |
| Licence checked | **Yes.** The `LICENSE` in `davidmegginson/ourairports-data` is the Unlicense ("free and unencumbered software released into the public domain … for any purpose, commercial or non-commercial"). `zone.tab` states "This file is in the public domain" | The facts come from the same public-domain file. A list of place-to-zone facts compiled by us carries no third-party right |
| Zones valid in Node 22 | All 1,343 | All 11 zones used |
| Commercial use | Allowed | Allowed |

Q14 is closed: both files may ship. Accuracy is a separate matter (fix 4).

## 6. Security and privacy

| Check | Result |
|---|---|
| Signed out | 401 on GET, POST, PATCH and DELETE |
| No CSRF header | 403 |
| Another user's item | 404 on PATCH, confirm and DELETE; not in their list, with or without `?trip=` |
| Fields a client must not set (`userId`, `id`, `version`, `status`, `review`, `confidence`, `startUtc`, `fieldsSrc`, `history`, `receiptRef`, `sourceId`) | All ignored on create. `kind`, `status` and `id` are ignored on edit |
| A zone sent by the client for a known airport (`startTz: America/New_York` on SYD) | Ignored; the airport's zone is used |
| Version conflicts | 400 without an integer version; 409 with the current item when stale; one winner in an 8-way race on Postgres and on SQLite |
| Bad input | Bad JSON 400; array body 400; bad trip id 400; `24:00`, a space for `T`, and seconds are refused; 30 Feb is refused; `Arrives before it leaves` 400 on edit |
| Write rate | 429 after 120 writes a minute |
| Fields not on the whitelist | Dropped (section 4C lists the gaps) |
| HTML in a title | Stored as text (`<img src=x onerror=…>`). Slice 2 must escape every item field on render; I will test it |
| `.ics` | A line break in a title or id is escaped; it cannot add a property |
| Delete | 200, then 404. Account deletion removes items (suite test) |

Notes, none blocking:

- A body over 20 KB closes the socket and sends no 413. This is the existing `readJson` behaviour, not new.
- A typed flight of 49 hours, or one from SYD to SYD, is saved without review. The API does return the problem, so the edit form can show it. Slice 2 must show `problems` under the field.
- A stay's printed check-in time is not checked against a clock change. This is rare; leave it.
- `Norfolk Island`, `Christmas Island` and `Cocos (Keeling) Islands` resolve by airport code only, not by name. Add them to the place table when convenient.
- `itin_senders` is not yet seeded with the account email. That belongs to slice 5.

## 7. Required fixes

Each needs a test. The cases in section 4 are the tests.

1. **Stop returning the address while mail is not live** (decision 1).
   - When `mail.live` is false, `/api/me`, register and login return `user.inbox: null`.
   - Test: with no flag, the bodies of those three responses contain neither the `dr-…` local part nor the mail domain.
   - Existing suites that need the address may start their server with `HOGGY_MAIL_LIVE=1`. Change the environment only; no assertion changes.
2. **State and postcode decide an Australian address before any name scan; conflicting names give unknown.**
   - Test: the six rows in 4A.1 give the right zone or null, never the wrong one.
   - `Tweed Heads`, `Kingscliff`, `Coolangatta`, `Broken Hill NSW 2880` and `Lord Howe Island NSW 2898` keep working.
3. **No Australian or NZ zone for a place that names somewhere else, and no cutting of country names.**
   - The seven names in 4A.2 give null when no country is passed.
   - `country` is kept only when it is exactly two letters. `Australia` and `New Zealand` map to `AU` and `NZ`; any other longer string is dropped, not cut.
   - `timeline({conf})` reads `countryCode` when present.
   - Test: every AU and NZ row of `data/conferences.js`, passed as stored, gets a zone.
   - Test: `{city: 'Auckland', country: 'New Zealand'}` is `Pacific/Auckland`.
   - Test: `{city: 'Vienna', country: 'Austria'}` does not store `AU`.
4. **Fix AMQ, FKI, PMC, FGU and HOI.**
   - Add them to `SPOT` in `tools/build-airports.js`.
   - Replace the nearest-location rule with a rule by region for Indonesia, the Democratic Republic of the Congo, Chile and French Polynesia.
   - Rebuild, and list in the round note every row whose zone changed.
5. **Order rows with no instant by their printed time.**
   - Test: on one day, unknown-airport 10:00 comes before SYD 14:00.
   - Test: SYD 02:30 on 3 Oct 2027 comes before SYD 06:00.
6. **`details.flight` holds a valid flight number or nothing.**
   - Test: `4111111111111111` in that field leaves no digits in `details`, `title` or `dedupe_key`.
7. **Widen the dropped-numbers check.**
   - Normalise full-width digits.
   - Treat `.`, `/` and `_` as card separators.
   - Drop a bare 13-digit ticket number, and `ETKT` or `TKT` followed by digits.
   - Drop a two-letter airline code followed by six or more digits (`QF 1234567`).
   - Drop a value that pairs `Velocity`, `Airpoints`, `KrisFlyer`, `Medicare`, `licence` or `license`, `known traveller`, `member` or `membership` (with `no`, `number` or `#`), or `born`, with a run of four or more digits.
   - Test: every "Kept" row in 4C.7 is dropped.
   - Test: `QF504`, `ABC123`, `12A`, `Terminal 3`, a phone number, and `XXXX XXXX XXXX 1111` are kept.
8. **Apply the 200-per-trip limit on `PATCH {tripId}`**, and test the limit on both routes. Write rows straight to the database in the test, so the write-rate limit does not get in the way.
9. **A new round note** with the test lines and the list from fix 4.

## 8. Decisions on the open questions

| # | Question | Decision | Why |
|---|---|---|---|
| 1 | Should `/api/me` stop returning the address while mail is not live? | **Yes.** Register and login too. This is fix 1 | `hoggy.app` is not registered (decision 1 of 30 Nov), so an address that anyone can read from the API is an address a stranger could one day receive. Hiding it in the page only is not enough for rule 5.10 row 1 |
| 2 | Airport file size | **Keep all 1,343 rows.** It is 46 KB gzipped, never in the first load, and capped by a test at 200 KB | The conference list covers 83 countries, and an unknown airport sends a flight to review. Size is fine; accuracy is the issue (fix 4). Slice 2 must load it only when the edit form opens, or through `GET /api/airports?q=` |
| 3 | Hand-compiled CC0 place list | **Accepted** | Facts from a public-domain source, with source and licence in the header. The list is fine; the lookup around it needs fixes 2 and 3 |
| 4 | Home tile `Photo or PDF.` while mail is off | **Agreed** | It is true, and the full line returns with the flag |

Deviations in the build note:

| # | Deviation | Decision |
|---|---|---|
| 1 | API still returns `user.inbox` | Not accepted: fix 1 |
| 2 | Four process zones, not three | Accepted. Keep all four |
| 3, 4, 5 | `reader` on `/api/me`, `GET /api/airports`, lifecycle PATCH actions not built | Accepted. They belong to slices 8, 2 and 5 |
| 6 | Trip ids checked for format only | Accepted (Q11). The item is still scoped to the user |
| 7 | Flight number in `details.flight` | Accepted. The spec's 4.2 row will name the field at its next edit |
| 8 | `.ics` stay ends the day after check-out, so check-out day shows | Accepted. The doctor should see the check-out day in the calendar |
| 9 | Russia: Moscow and St Petersburg only | Accepted |

## 9. For slice 2

Start when fixes 1 to 9 are in. Carry these into the build:

- Escape every item field on render.
- Show `problems` under the field in the edit sheet.
- Show `−1` for an arrival on the day before.
- Keep the airport file out of the first load.
- Pass the conference to `timeline()` as stored.

Recommended reviewer: Angus, on his return.
