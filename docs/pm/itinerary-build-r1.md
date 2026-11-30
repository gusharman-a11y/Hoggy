# Itinerary build, round 1: slices 0 and 1

Internal. Engineering note for the PM review. Branch `feature/itinerary` (from `data-combined` at 94ba4d0). Spec: `docs/pm/itinerary-spec.md`.

| Slice | Commit |
|---|---|
| 0. Safety and scaffolding | a0f1c0e |
| 1. Model and time | f470788 |

Slice 2 was not started.

## Slice 0: what was built

- `/api/me` returns `mail: { live }`. It is true only when `HOGGY_MAIL_LIVE=1`.
- `app.js` reads the address only through `fwdAddr()`, which is empty unless mail is live. It is the only `.inbox` read in the app.
- When mail is not live:
  - Receipts shows the panel `Email import` / `Coming soon` instead of the address. The `Check inbox` button is hidden too.
  - The Home "How it works" tile reads `Photo or PDF.` instead of `Photo, PDF or forwarded email.`
- The server start-up log says when the address is hidden.
- Trip tags:
  - `lib/trip.js` has `tripTag(conf, taken)` and `validTag()`.
  - A tag is 3–12 characters `[a-z0-9]`: the conference short name plus the two-digit year (`csanz27`, `isah26`, `gp26`). A clash gets `b`, `c`, ….
  - `app.js ensureTags()` tags every trip on save and on boot, and re-tags duplicates after a two-device merge.
- Fixture corpus:
  - `tests/fixtures/itinerary/README.md` sets the layout and the `<case>.expected.json` format. That includes the critical keys for each kind, from spec 4.2.
  - There are two synthetic sample cases: a Qantas return as a Gmail forward, and a sale email as a negative.
- `tools/itinerary-score.js`:
  - Prints the per-fixture table and the totals against the 5.1 targets.
  - Takes `--dir` (for `HOGGY_CORPUS_DIR`), `--json` and `--gate`.
  - Exits 1 on a malformed fixture.
  - It runs at the end of `npm test`.

### Slice 0 done-checks

| Check | Evidence |
|---|---|
| No server page shows a forwarding address without `HOGGY_MAIL_LIVE` | `tests/itinerary.test.js` › `mail not live: /api/me says so, and no server page shows a forwarding address`. It registers, then fetches 12 pages and files (`/`, `/privacy`, `/terms`, `/about`, a conference page, a course page, robots, sitemap, manifest, a 404, `/app.js`, `/index.html`) and greps each for the inbox and the mail domain. |
| No app page shows it | `tests/itinerary.test.js` › `app: every page reads the address through fwdAddr()…`. This is a source and vm check. `tests/e2e/mail-hidden.js` drives a real browser at 390×844 through 11 routes: with no flag, none shows the address. With `HOGGY_MAIL_LIVE=1` (the control), only Receipts shows it. Output: `mail not live: pages with the address: none; trip tag rsna26` / `mail live: pages with the address: receipts; trip tag rsna26` / `mail-hidden: pass`, with 0 console errors. |
| `mail.live` with the flag | `mail live: HOGGY_MAIL_LIVE=1 turns the address on` |
| Score tool runs in CI | It is the last step of `npm test`, plus `itinerary-score: runs on the committed corpus…`. The output is below. |
| Existing suites untouched and green | Slice 0 changed no existing test file. `npm test`: 129 tests, 127 pass, 0 fail, 2 skipped (Postgres-only). PG suite: 116 tests, 115 pass, 0 fail, 1 skipped (SQLite-only). |

```
Itinerary score · reader: none yet · tests/fixtures/itinerary
Fixture                 Type       Expected  Found   Critical  Wrong+filed  Extra
negatives/airline-sale  negative          0      0        0/0            0      0
qantas/return-gmail     booking           2      0       0/12            0      0
Total                                     2      0       0/12            0
Critical fields right 0% (target 95) · item count right 50% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)
```

## Slice 1: what was built

- **Migration and schema:**
  - `db/postgres/005_itinerary.sql` follows the pattern of 003 and 004: idempotent, RLS on, no policies, nothing for PUBLIC, anon or authenticated.
  - The same tables are in the SQLite schema in `server.js`: `itin_sources`, `itin_items`, `itin_shares` (only one active link per trip, by a partial unique index) and `itin_senders`.
  - `users.itin_reader` is added and checked: null, `on` or `off`.
  - Every column in spec 4.1 is there. JSON fields are TEXT, as elsewhere in Hoggy.
  - The new tables are in `lib/db.js` TABLES.
- **`lib/itinerary.js`** (UMD, like `lib/trip.js`, so it can be used by the app in slice 2):
  - Validation per kind. `details` is a whitelist from spec 4.2.
    - Card numbers (Luhn, 13–19 digits), passport, frequent flyer and ticket numbers are dropped.
    - **Errors** block a save: `Arrives before it leaves`, `Check-out is before check-in`, malformed dates, required fields.
    - **Problems** keep the item but send it to review with `Check details`: `Unknown airport`, `That time falls in a clock change. Check it`, unknown zone, a flight outside 20 min–20 h, a stay over 60 nights, a start more than 400 days ahead or 30 days back, a missing critical field (imports only).
  - Zone lookup, in this order:
    1. airport code;
    2. the `place-tz` table, with aliases ("Tāmaki Makaurau Auckland"), names found inside the text, and a parenthesis removed ("Queensland (city not stated)");
    3. an AU state and postcode in an address (NSW 2880 is Broken Hill);
    4. the nearest airport in the same country within 100 km, but only when every airport that close has the same zone. A point on the Tweed border with only coordinates is unknown, not guessed.
  - Local ↔ instant goes through `Intl` only. A time in a clock-change gap or fold is returned as `gap` or `fold` with no instant.
  - Zone labels are the `en-AU` letters (AEDT, NZDT) or `GMT+8`.
  - Duration, `+N` days, ordering and day grouping follow the S2 rules: check-out, then conference, then timed rows, then `Staying`, then check-in. A printed check-in time makes the row timed.
  - Zone notes (`Brisbane −1 h`), connectors from spec 4.7 with stable keys and modes (preset to `Hire car`, dismissible), personal days from `lib/trip.js days()`, dedupe keys from spec 4.3, and `.ics` export.
- **Data:**
  - `data/airports.json` has 1,343 airports in 131 KB (47 KB gzipped):
    - all 157 AU and 28 NZ airports with scheduled services;
    - 93 in the Pacific, including Norfolk, Christmas and Cocos;
    - the world's large airports with scheduled services.
  - Sources:
    - OurAirports `airports.csv` is public domain. I checked the repository's LICENSE: it is the Unlicense.
    - IANA tz `zone.tab` states it is in the public domain.
  - Built by `tools/build-airports.js`, which records how each zone is chosen:
    - AU and NZ by state;
    - the US and Canada by state or province, with code overrides where a state is split;
    - Spain, Papua New Guinea and Brazil by region;
    - otherwise the nearest zone.tab location in the same country.
    - The build stops if any of 45 known airports gets the wrong zone.
  - `data/place-tz.json` has 195 AU and NZ places, compiled by hand from IANA zone assignments (CC0). It includes the border towns on purpose: Tweed Heads and Kingscliff are on Sydney time next to OOL, which is on Brisbane time. Both files carry a `source` and `licence` header.
- **`lib/itinerary-api.js`**, mounted in `server.js` after the session check:
  - `GET /api/itinerary[?trip=]` returns `{items, sources, review}`.
  - `POST /api/itinerary/items` adds a typed item. Every field is sourced `user` in `fieldsSrc`. The limit is 200 per trip.
  - `PATCH /api/itinerary/items/:id` needs `version`. A stale one gets 409 with the current item. The check is a compare-and-set in SQL, so it holds across instances. It accepts `set`, `confirm`, `tripId` and `hideShared`.
  - `DELETE /api/itinerary/items/:id` also removes the stored original once no other item uses it.
  - Another user's id gets 404 on every route.

### Slice 1 done-checks

| Check | Evidence |
|---|---|
| Every row of 5.3, in three process zones | `tests/itinerary-time.test.js` has one test per 5.3 row (14 tests). `tests/itinerary.test.js` › `Gate 5.3 in four process zones (UTC, Los Angeles, Brisbane, Auckland)…` runs that file under `TZ=UTC`, `America/Los_Angeles` (the spec's list), `Australia/Brisbane` and `Pacific/Auckland` (the brief's list). It checks each run reports `# pass 14 # fail 0`, checks the four processes really had different offsets, and checks a digest of every computed value is byte-identical across the four. |
| Cross-user 404 | `item API: … cross-user 404 …` (SQLite and PG). Another user gets an empty list, and 404 on PATCH and DELETE. |
| Two-instance Postgres test covers items | `tests/pg.test.js` › `two instances on one Postgres…`. An item is created on A and read field for field on B. An edit on B makes A's version stale (409). Two edits from the same version at once, one per instance, give exactly one 200 and one 409. A stranger gets 404 on both instances. A stay made on B is deleted on A. Deleting the account removes the items. `001_init.sql …` also runs 005 twice on a fresh database and checks its constraints (kinds, statuses, one source per content hash, one active share per trip, `itin_reader`), RLS and grants, and the cascade. |

The 5.3 rows, as asserted:

| Row | Result |
|---|---|
| BNE 10:00 → SYD 12:35, 15 Jan 2027 | AEST → AEDT, `1 h 35 min`, 00:00Z → 01:35Z |
| SYD 10:00 → BNE 10:30 | AEDT → AEST, `1 h 30 min`, note `Brisbane −1 h` |
| SYD → BNE, 15 Jul 2027 | +600 both, AEST both, no note |
| Tweed Heads conference + MEL → OOL, January | OOL `Australia/Brisbane`, venue `Australia/Sydney`; notes `Gold Coast −1 h`, `Tweed Heads +1 h` |
| SYD → AKL, Jan / Jul / 28 Sep 2027 | `Auckland +2 h` / `+2 h` / `+3 h` |
| AKL 19:30 → LAX 12:30 same day | accepted, 12 h |
| LAX 22:30 → SYD 08:15 two days later | accepted, `+2`, under the departure day |
| PER, ADL, DRW, HBA, Jan / Jul | 480/480, 630/570, 570/570, 660/600 (AWST, ACDT, ACST, AEDT) |
| SYD 02:30, 3 Oct 2027 / 4 Apr 2027 | `gap` / `fold` (two candidates); review; no instant |
| Stay 14–17 Mar | 3 nights; dates kept; check-in, Staying ×2, check-out |
| Unknown airport | review; `local time`; no conversion |
| `.ics` of BNE → SYD | `DTSTART:20270115T000000Z`, `DTEND:20270115T013500Z`; stay and conference `VALUE=DATE` with an exclusive end; lines folded at 75 octets |
| AU/NZ conference cities | all 36 cities resolve, every one from the explicit table, 0 unknown; the named cities are correct |
| SYD → AKL → SYD order | exact sequence asserted, including connectors and zone notes |

### Test runs (final state, f470788)

- `NO_PROXY=localhost,127.0.0.1 npm test`: **149 tests, 147 pass, 0 fail, 2 skipped** (the Postgres-only tests). Then `validate-data` (0 errors), `check-experiences` (0 errors) and the score table above.
- `node tests/run-pg.js` on a local Postgres 16: **136 tests, 135 pass, 0 fail, 1 skipped** (`migration: old per-conference reviews …`, which is SQLite-only).
- `node --check` passes on `server.js`, `app.js`, `parse.js`, `lib/itinerary.js`, `lib/itinerary-api.js` and both tools.
- `tests/e2e/mail-hidden.js`: pass. It was run after slice 0; slice 1 does not touch `app.js`.

## Deviations from the spec, and why

1. **The API still returns `user.inbox`** in `/api/me`, register and login when mail is not live. No page renders it, as the tests above show. The existing suites (`hoggy`, `pg`, `reviews`) address the webhook through it, and slice 0 had to leave them untouched. Taking it out of the API is a one-line change in `pub()` plus those tests; say if you want it.
2. **Process zones:** the spec lists UTC, Los Angeles and Auckland, and the brief lists UTC, Brisbane and Auckland. The test runs all four.
3. **`reader: {available, choice}` on `/api/me`** (spec 4.8) is not added yet. It belongs to slice 8.
4. **`GET /api/airports?q=`** (spec 4.8) is not built. The edit form arrives in slice 2, which will need it.
5. **Not built in slice 1:** PATCH actions that belong to lifecycle (slice 5): keep or undo a change, keep or remove a cancellation. `history` is stored but not yet written.
6. **Trip ids are not checked against the synced state** on create or move. Only their format is checked. An item can name a trip the server has not seen yet (Q11: the app's sync is debounced). It is still scoped to the user.
7. **Flight number** is stored as `details.flight` (`QF504`). Spec 4.2 names "carrier + flight number" but gives no field for it. `provider` holds the carrier name.
8. **`.ics` stay end:** the end is exclusive, the day after check-out, so the event shows on the check-out day too (14–17 Mar gives `DTEND 20270318`). If you want the check-out day left off, it is one line to change.
9. **Russia:** only SVO, DME, VKO and LED are in the airport table. The regional zones elsewhere in Russia cannot be placed reliably by the build rule.

## Open questions

1. Should `/api/me` stop returning `user.inbox` while mail is not live (deviation 1)?
2. Is the airport set the right size? It is 1,343 rows and 131 KB, never in the first load. A smaller cut would be AU, NZ, the Pacific, and international hubs only (about 500 rows).
3. Is the `place-tz` source acceptable to you? It is my own compilation of public-domain IANA facts, released as CC0.
4. For the Home tile I changed `Photo, PDF or forwarded email.` to `Photo or PDF.` while mail is off. Do you agree with that wording?
