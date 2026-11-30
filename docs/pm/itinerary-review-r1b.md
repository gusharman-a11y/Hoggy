# Itinerary review, round 1b: fixes 1 to 9 re-checked

Internal. PM re-check under Angus's delegation. 30 Nov 2026. Branch `feature/itinerary` at 774d6ec. Follows `docs/pm/itinerary-review-r1.md`. Engineer's note: `docs/pm/itinerary-build-r2.md`.

**Verdict: pass. Slices 0 and 1 are cleared to go live. Slice 2 may start.**

All nine fixes hold under my own probes, not only the engineer's tests. Slice 2 gains three requirements (section 3).

## 1. Runs

```
NO_PROXY=localhost,127.0.0.1 npm test
# tests 155
# pass 153
# fail 0
# skipped 2
exit 0

node tests/run-pg.js   (throwaway Postgres 16, port 5434, fresh database; stopped and deleted afterwards)
# tests 142
# pass 141
# fail 0
# skipped 1
ok 72 - fix 8: 200 items per trip, on create and on a move into the trip
exit 0

node tests/e2e/mail-hidden.js
mail not live: pages with the address: none; trip tag rsna26
mail live: pages with the address: receipts; trip tag rsna26
mail-hidden: pass

tests/itinerary-time.test.js: 14 pass, 0 fail under UTC, Pacific/Auckland, Australia/Brisbane, America/Los_Angeles and Pacific/Chatham
```

The diff since the review touches only what the fixes need. The three older suites (`hoggy`, `reviews`, `pg`) changed by one environment variable each (`HOGGY_MAIL_LIVE: '1'`) and no assertion, as fix 1 allowed.

## 2. Each fix

I wrote a new probe (`/var/tmp/pm-probes/recheck.js`) with more cases than the review listed, and re-ran the two API probes on Postgres. The probe output is identical under three process zones.

| # | Fix | Result | Evidence |
|---|---|---|---|
| 1 | No address from the API while mail is off | **Pass** | Register and `/api/me` return `inbox: null` with `mail: {live: false}` |
| 2 | State and postcode decide; conflicting names give unknown | **Pass** | The six rows: Brisbane, Perth, Brisbane, Sydney, Melbourne, null. Tweed Heads, Kingscliff, Coolangatta, Broken Hill and Lord Howe still right. `190 Adelaide St, Brisbane City QLD 4000` is Brisbane |
| 3 | No AU or NZ zone for overseas namesakes; no cut country names | **Pass** | The seven names give null, and so do eight more I added (`Wellington, Somerset`, `Perth Amboy`, `Sydney Mines`, `Launceston, Cornwall` and others). `New Zealand` stores `NZ` and gives Auckland; `Austria` and `United Kingdom` store nothing; `GB` + Perth gives no zone. All 275 AU and NZ conference rows, passed as stored, get a zone. No overseas conference gets an AU or NZ zone |
| 4 | Five airports | **Pass** | AMQ `Asia/Jayapura`, FKI `Africa/Lubumbashi`, PMC `America/Santiago`, FGU and HOI `Pacific/Tahiti`. The three other changed rows (BTH, BTJ, KNO) keep the same offset |
| 5 | Rows with no instant sort by printed time | **Pass** | Unknown-airport 10:00 before SYD 14:00. SYD 02:30 on 3 Oct 2027 before 06:00. Two unknown rows at 06:00 and 18:00 sit either side of a Perth 09:00 |
| 6 | Flight-number field holds a flight number or nothing | **Pass** | A card typed there leaves `title: ""`, `details: {}`, key `flight||SYD|2027-01-16`, and the problem `Check the flight number`. Same through the API |
| 7 | Wider check for numbers never stored | **Pass** | 22 values (cards with every separator, full-width digits, Amex, ticket numbers, Velocity, Airpoints, KrisFlyer, `QF 1234567`, Medicare, licence, known traveller, `Born …`, passport, DOB, CVV) in 13 fields: 286 cases, 0 kept. Nothing wrongly dropped among 22 ordinary values, including phone numbers, `Room 1204`, a 10-digit booking number, `Born Free Lodge` and `Velocity Gold lounge` |
| 8 | 200-per-trip limit on a move | **Pass** | `ok 72` on Postgres and the same test on SQLite; the check is in the PATCH path |
| 9 | Round note | **Pass** | `docs/pm/itinerary-build-r2.md`, with the changed airport rows listed |

Security is unchanged: 401 signed out, 403 without the header, 404 for another user, one winner in an 8-way race, client-set `status`, `version` and `review` ignored. `GET /api/itinerary` with 30 items: median 4.1 ms on Postgres.

The engineer's two additions (CVV, CVC and CSC dropped; Norfolk, Christmas and Cocos islands in the place table) are within the fixes' intent. Accepted.

## 3. Decision on the open question

**Question.** Without a country, some places that used to resolve now go to review. The engineer proposes that the slice 2 edit form sends the trip's country with each place.

**Decision: accepted, with two additions.** It is now a slice 2 requirement.

Why it matters more than the engineer's two examples suggest: without a country, ordinary hotel and venue names are now unknown. `Hotel Grand Chancellor Hobart`, `Sofitel Brisbane Central`, `Adelaide Oval`, `Te Pae Christchurch Convention Centre` and `Pullman Melbourne on the Park` all give null. With `country: 'AU'`, `Pullman Melbourne on the Park` gives Melbourne. Unknown is the right answer when Hoggy cannot tell, but a doctor typing a hotel on an Australian trip should not be sent to review each time.

Slice 2 requirements, added to its done-check:

1. **The form sends a country with every place that has no airport code.** The default is the trip's conference `countryCode`. It is a default only: where the doctor or the address gives another country, that one is sent. Airports are never affected.
   - Test: on an Australian trip, typing the stay `Sofitel Brisbane Central` gives `Australia/Brisbane` and no review.
   - Test: on a trip to a UK conference, typing `Station Hotel, Perth` does not give `Australia/Perth`.
2. **When the zone is still unknown, the form asks at once.** The edit sheet shows `Pick a time zone` under the field, with a short list (the trip's zone first). The item is saved with the zone the doctor picks. It does not go to review silently.
   - Test: `Darwin Hotel Sydney` on an Australian trip shows the picker; picking Sydney saves the item with `Australia/Sydney` and `review: 0`.
3. **A conflict still wins over the default.** Names in two zones stay unknown even with a country (`Hotel Sydney Road, Melbourne` with `AU` gives null today, which is right). Requirement 2 covers them.

The same rule applies to the importers in slices 3 and 4: pass the country the document states, else the matched trip's.

The `ambiguous` list (Hamilton, Newcastle, Richmond, Victoria) stays as it is. Add a name only when a real case turns up.

## 4. Carried into slice 2

From the first review, unchanged:
- Escape every item field on render.
- Show `problems` under the field in the edit sheet.
- Show `−1` for an arrival on the day before.
- Keep the airport file out of the first load.
- Pass the conference to `timeline()` as stored.

New: the three requirements in section 3.

Recommended reviewer: Angus, on his return.
