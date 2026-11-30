# Itinerary build, round 2: review r1 fixes 1–9

Internal. Engineering note for the PM. Branch `feature/itinerary`, on top of the review at 27d2e67. Review: `docs/pm/itinerary-review-r1.md`. Slice 2 has not started.

## The fixes

| # | Fix | Where | Test |
|---|---|---|---|
| 1 | While mail is not live, `/api/me`, register and login return `user.inbox: null` | `server.js` `pub()` | `tests/itinerary.test.js` › `mail not live: …`: the three response bodies contain neither the `dr-…` local part (read from the database) nor the mail domain. `mail live: …`: with the flag, the full address comes back. `tests/e2e/mail-hidden.js` now reads the address from the database. The existing suites (`hoggy`, `reviews`, `pg`) now start their servers with `HOGGY_MAIL_LIVE=1`; I changed only their environment and no assertion |
| 2 | An Australian state and postcode decide the zone before any name. If the names in the name and address fields disagree, the zone is unknown | `lib/itinerary.js` `zoneOf()` | `fix 2: …`: the six rows from section 4A.1 of the review come out right. `Queenstown, Tasmania` is unknown, never Auckland. These still work: Tweed Heads, Kingscliff, Coolangatta, `Broken Hill NSW 2880`, `Lord Howe Island NSW 2898`, `1 Hobart St, Tweed Heads NSW 2485` |
| 3 | No Australian or NZ zone for overseas namesakes, and country names are never cut | `ccOf()`, `placesIn()`, `zoneOf()`, `place()`, `timeline()` | `fix 3: …`: the seven names give null in city, name and address. `Hamilton` alone gives null. `Auckland` + `New Zealand` gives `Pacific/Auckland` with `NZ` stored. `Vienna` + `Austria` stores no country and gets no zone. `Perth` + `United Kingdom` gets no zone. All 275 AU and NZ conference rows, passed to `timeline({conf})` exactly as stored, get a zone, including one with only `country: "New Zealand"` |
| 4 | AMQ, FKI, PMC, FGU and HOI fixed | `tools/build-airports.js`: Indonesia, DR Congo and Chile by region; French Polynesia by code (Marquesas, Gambier, otherwise Tahiti); an unknown region stops the build; the five codes added to `SPOT` | `fix 4: …` checks 69 airports against a reference table of January and July UTC offsets, written independently of the build tool |
| 5 | A row with no instant sorts by its printed time | `timeline()`: such a row is read in its own zone, at the offset that applied the day before any overnight change, or in the zone of the day's other rows | `fix 5: …`: on one day, the unknown-airport 10:00 row comes before SYD 14:00. SYD 02:30 on 3 Oct 2027 comes before 06:00. SYD 01:00 on 4 Apr 2027 comes before 02:30 |
| 6 | `details.flight` holds a valid flight number or nothing | `details()` | `fixes 6 and 7: …`: `4111111111111111` in that field leaves nothing of the card in `details`, `title` or the dedupe key, and the item shows `Check the flight number` |
| 7 | Wider check for numbers that are never stored | `secret()` | Same test. These 19 values are dropped: every "Kept" row in review 4C.7, plus `TKT …`, `KrisFlyer`, `Drivers license`, `Member no` and `Membership #`. They are dropped from every free-text field I tried: title, provider, reference, seat, cabin, passengers, terminal, and place name and address. These are kept: `QF504`, `ABC123`, `12A`, `Terminal 3`, `+61 2 9876 5432`, `0412 345 678`, `XXXX XXXX XXXX 1111`, `Q7XK2M`, `Room 1204`, and a 10-digit booking number |
| 8 | The 200-per-trip limit applies to `PATCH {tripId}` | `lib/itinerary-api.js` | `fix 8: …` writes 200 rows straight into the database (SQLite, and Postgres in the PG run). POST into the full trip gets 409. A move into it gets 409 and the item stays where it was. Unfiling is never refused. An item already in the full trip can still be edited |
| 9 | This note | | |

Additions beyond the nine fixes:
- `CVV`, `CVC` or `CSC` followed by digits is now dropped. Your probe listed `CVV 123` as kept.
- `Norfolk Island`, `Christmas Island` and `Cocos (Keeling) Islands` are now in the place table, as your review's notes suggested.

### How the place lookup works now (`zoneOf`)

1. Airport code.
2. An Australian state and postcode anywhere in the address, name or city. This wins over every name. NSW 2880 is Broken Hill; NSW 2898 is Lord Howe.
3. The city field.
4. Names found in the name and address. If they disagree, the zone is unknown.
5. The nearest airport within 100 km, in the same country, and only when every airport that close agrees.

The country comes from `countryCode` or `country`. A full name other than Australia or New Zealand rules out the AU and NZ table rather than being cut to two letters.

When no country is given, a name counts only in one of three cases:
- the field is that name alone, and the name is not on the new `ambiguous` list (Hamilton, Newcastle, Richmond, Victoria);
- the only other words beside it are numbers or words like `Airport`, `Central`, `Station` or `Terminal`;
- the text also says Australia, New Zealand, or a state.

So `Christchurch Airport` and `Sydney Central` still resolve, and `Auckland Park, Johannesburg` does not.

A consequence: some texts that used to be right are now unknown rather than guessed. Examples are `Hotel Sydney Road, Melbourne` (two places) and `Darwin Hotel Sydney`. Each now goes to review. That follows the rule "the right zone or none".

### Airport rows whose zone changed (fix 4)

| Code | Airport | Before | After | Offset change |
|---|---|---|---|---|
| AMQ | Pattimura, Ambon | Asia/Makassar | Asia/Jayapura | +8 → +9 |
| FKI | Bangoka, Kisangani | Africa/Kinshasa | Africa/Lubumbashi | +1 → +2 |
| PMC | El Tepual, Puerto Montt | America/Coyhaique | America/Santiago | −3 all year → −3 / −4 |
| FGU | Fangatau | Pacific/Marquesas | Pacific/Tahiti | −9:30 → −10 |
| HOI | Hao | Pacific/Gambier | Pacific/Tahiti | −9 → −10 |
| BTH | Hang Nadim, Batam | Asia/Pontianak | Asia/Jakarta | none (+7) |
| BTJ | Sultan Iskandar Muda, Banda Aceh | Asia/Pontianak | Asia/Jakarta | none (+7) |
| KNO | Kualanamu, Medan | Asia/Pontianak | Asia/Jakarta | none (+7) |

The file still has 1,343 rows (131,112 bytes) and no codes were added or removed.

One thing the reference test turned up: Node's tz data has Vancouver (YVR) at −7 all year from 2026, because British Columbia is staying on daylight time. That matches the tz database, not a fault in our file. The reference records it with a comment.

## Test runs (final state)

```
NO_PROXY=localhost,127.0.0.1 npm test
# tests 155
# pass 153
# fail 0
# cancelled 0
# skipped 2          (the two Postgres-only tests)
validate-data: errors: 0 · check-experiences: 0 errors
Itinerary score · reader: none yet · Total 2 0 0/12 0 · wrong-and-filed 0 · negatives with items 0
exit 0

node tests/run-pg.js   (throwaway Postgres 16, port 5433, fresh database)
# tests 142
# pass 141
# fail 0
# cancelled 0
# skipped 1          (the SQLite-only migration test)
ok 66 - item API: typed items, version (409), edit and confirm, move, hide, cross-user 404, delete, account deletion
ok 72 - fix 8: 200 items per trip, on create and on a move into the trip
ok 87 - 001_init.sql: runs on a fresh database, runs again, RLS on with no policies, nothing for anon/authenticated
ok 88 - two instances on one Postgres: accounts, sessions, reviews, files, inbound secret and rate limits are shared

node tests/e2e/mail-hidden.js   (Chromium, 390×844)
mail not live: pages with the address: none; trip tag rsna26
mail live: pages with the address: receipts; trip tag rsna26
mail-hidden: pass
```

`Gate 5.3 in four process zones` is still green: 14 of 14 under UTC, Los Angeles, Brisbane and Auckland, with identical digests.

## The PM's probes, re-run

I copied the scripts from `/var/tmp/pm-probes` and pointed them at this checkout.

**`probe2.js`** (place lookup): every row in section 4A is now right or null.
- A1 Brisbane, A2 Perth, A3 Brisbane, A15 Sydney, A16 `[null, null, Melbourne]`.
- A8 `Pacific/Auckland` with `NZ` stored, A9 no country, A10 no zone.
- A12 (Coolangatta & Tweed Heads) null, A13 Brisbane, A14 null.
- C7 (`Queenstown Airport` to `Christchurch Airport`) and C8 (`Sydney Central` to `Melbourne Southern Cross`) still resolve.

**`probe.js`**: compared with your `probe.out`, every change is a fix.
- The seven namesakes, bare `Hamilton` and `Victoria`, `Queenstown, Tasmania` and the conflicting street-name rows now give null.
- Norfolk, Christmas and Cocos now resolve.
- The card rows with `.`, `/` and `_` separators are now dropped in every field.
- Three kinds of row still print `KEPT`, but they are all false positives of the probe's check (`includes(digits.slice(0, 8))`), or kept on purpose:
  - Full-width cards: JavaScript's `\D` does not treat full-width digits as digits, so the check looks for `''`, which every string includes. The stored item holds no card; the field is empty.
  - `CVV 123`: the field is dropped, but `123` appears inside the item's `startUtc`.
  - Masked cards (`XXXX XXXX XXXX 1111`): kept on purpose, as fix 7 asks.

**`api.js` and `api2.js`**, on SQLite and on Postgres:
- register and `/api/me` return `inbox: null`.
- Every route is 401, 403 or 404 as before.
- Eight edits from one version at once give `200,409,409,409,409,409,409,409`.
- A card typed into the flight-number box gives `{"title":"","details":{}}`.
- `GET /api/itinerary` with 30 items: median 4.0 ms on Postgres, 1.9 ms on SQLite.

## Open points

- Without a country, some texts that were right before are now unknown (above). If the edit form in slice 2 always sends the trip's country with the place, almost none of them reach the doctor.
- The `ambiguous` list is short on purpose. Tell me if you want more names on it.
