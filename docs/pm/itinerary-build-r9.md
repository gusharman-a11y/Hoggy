# Itinerary build, round 9: review r8 fixes 1 to 9

Internal. Engineering note for the PM. Branch `feature/itinerary`, on top of review r8 (0db1772). Slice 5 has not started.

## The fixes

Each fix generalises a rule; none matches a fixture's wording. Your 38 are committed as `tests/fixtures/itinerary-r8/` (generator `tools/itinerary-fixtures-r8.js`; the same bytes as yours) and gated in `npm test` on the safety lines.

To check the rules are not shaped to your set, I wrote **10 new fixtures of my own** in other vendors' wording before checking them against the readers (IHG, Quest, a Stayz holiday rental, a Qantas stacked layout, Virgin with dates after times, Avis "Collect", Queensland Rail overnight, Rydges "has been changed", an aged-care admission, Ovolo "Welcome to"). **All 10 read right first time.** They are in the committed corpus (now 71).

| # | Fix | How |
|---|---|---|
| 1 | **Stay dates in more forms** | Every check-in, arrival or check-out label is tried, with a date on its own line or the next. A label with no date near it (`Check-in from 15:00.`) no longer hides the `Arrival date: 14/04/2027` below it. Day-first slash dates, `21-Apr-2027`, `2 Apr 2027, 2pm` and yearless dates in a forward already parsed; the label search was what failed. A range with nights (`12–15 Apr 2027 · 3 nights`) gives both dates |
| 2 | **Names end before the verb, and are found in more places** | A name stops at `is`, `has`, `has been`, `was`, `will` and the like.<br>New places to find it:<br>• a subject `…reservation KXJ88213 at <name>`;<br>• `Your <name> reservation confirmation`;<br>• `Thank you for choosing <name>` or `Welcome to <name>` (not `booking with`, which names the agency);<br>• a line with an address line straight under it;<br>• the line after `Your reservation is confirmed`;<br>• a `Hotel overview` heading |
| 3 | **Air New Zealand's stacked layout** | A date after a time on that time's own line (`Depart Auckland 9:40am Mon 22 Mar`) is that time's date. Towns are still read only inside airline mail (your decision 4) |
| 4 | **Car hire: Collection and Drop-off** | `Collection` and `Collect` are pick-up labels; the place comes before the date and time |
| 5 | **Rail from text** | The rule was right. The raw message kept CRLF line endings, which no line rule expected. Every text now has one line ending before any rule runs |
| 6 | **Care homes are not stays** | Aged care, respite, nursing or care homes, residential care, hospice, palliative care, retirement villages, and disability or supported accommodation create nothing. `Resident:` (and `Client:`, `Occupant:`) is read as a guest name |
| 7 | This note | |
| 8 | **`/healthz` within 2 s** | It waits at most 1.5 s for the self-test, then answers `reader: "testing"` while the test runs on. The worker deadline now counts only time the process was running: a gap between ticks (a frozen instance) moves the deadline on, so a test left running after a response cannot time out on thaw. Imports no longer wait for the self-test; each one's own worker proves the mode |
| 9 | **Test servers take a free port** | `tests/_port.js` asks the system (listen on port 0). Every test helper and browser journey that starts a server uses it: 18 places in 16 files, including `receipts`, `reviews` and `pg` (one line each, as fix 9 asks) |

Tests:
- `r8 fixes 1-5`: your nine missed fixtures and our nine new booking fixtures, every critical field;
- `r8 fix 6`: your respite booking, our aged-care admission, four care-home names, `Resident:`;
- `r8 fix 8`: `/healthz` in under 2 s with `testing`, then `inline` with its reason; a process frozen for 3 s does not use up a 1.5 s deadline;
- `r8 fix 9`: the free port can be listened on, and no helper uses a random port.

## Scores

Your r8 set, now seen (safety-gated in `npm test`):

```
Itinerary score · reader: lib/itinerary-ingest.js · tests/fixtures/itinerary-r8
Fixture                                   Type       Expected  Found   Critical  Wrong+filed  Extra
air-new-zealand/date-first-outlook        booking           2      2      12/12            0      0
air-new-zealand/towns-yearless-gmail      booking           2      2      12/12            0      0
airbnb/date-range-paste                   booking           1      1        4/4            0      0
airbnb/hobart-gmail                       booking           1      1        4/4            0      0
booking-com/two-column-apple              booking           1      1        4/4            0      0
booking-com/us-date-name-first-gmail      booking           1      1        4/4            0      0
car-hire/europcar-collection-outlook      booking           1      1        6/6            0      0
car-hire/hertz-at-times-gmail             booking           1      1        6/6            0      0
clinical/doctors-escort-flight            booking           1      1        6/6            0      0
clinical/mdt-list                         negative          0      0        0/0            0      0
clinical/patient-travel-subsidy           booking           1      1        6/6            0      0
clinical/respite-booking                  negative          0      0        0/0            0      0
clinical/retrieval-tasking                negative          0      0        0/0            0      0
conference/one-day-invoice-outlook        booking           1      1        3/3            0      0
conference/racp-congress-raw              booking           1      1        3/3            0      0
expedia/package-yearless-gmail            booking           3      3      16/16            0      0
expedia/wotif-hotel-raw                   booking           1      1        4/4            0      0
hotels/crowne-plaza-hyphen-dates-outlook  booking           1      1        4/4            0      0
hotels/hilton-updated-gmail               booking           1      1        4/4            0      0
hotels/independent-prose-gmail            booking           1      1        3/4            0      0
hotels/novotel-slash-dates-raw            booking           1      1        4/4            0      0
jetstar/arrows-two-passengers-gmail       booking           2      2      12/12            0      0
jetstar/towns-as-attachment               booking           1      1        6/6            0      0
negatives/bag-receipt                     negative          0      0        0/0            0      0
negatives/check-in-open                   negative          0      0        0/0            0      0
negatives/conference-marketing            negative          0      0        0/0            0      0
negatives/flight-cancelled-rebook         negative          0      0        0/0            0      0
negatives/hotel-quote                     negative          0      0        0/0            0      0
negatives/price-alert                     negative          0      0        0/0            0      0
negatives/stay-survey                     negative          0      0        0/0            0      0
qantas/forward-of-a-forward               booking           2      2      12/12            0      0
qantas/html-table-raw                     booking           2      2      12/12            0      0
qantas/time-change-outlook                booking           1      1        6/6            0      0
rail/northern-explorer-gmail              booking           1      1        5/5            0      0
rail/nsw-trainlink-text-raw               booking           1      1        5/5            0      0
structured/jetstar-utc                    booking           1      1        6/6            0      0
virgin-australia/app-share-paste          booking           1      1        6/6            0      0
virgin-australia/pipe-rows-apple          booking           2      2      12/12            0      0
Total                                                      36     36    187/188            0
Critical fields right 99.5% (target 95) · item count right 100% of fixtures (target 90) · wrong-and-filed 0 (target 0) · negatives with items 0 (target 0)
```

The one partial is `The Tasman` against `The Tasman, Hobart`, which your decision 7 accepts. This set has now been seen, so the 80% done-check waits for your fresh set at the slice 5 review.

| Corpus | Critical fields | Wrong-and-filed | Negatives with items |
|---|---|---|---|
| Committed (71 fixtures, full gate) | 100% | 0 | 0 |
| r5 | 99.2% | 0 | 0 |
| r5b | 100% | 0 | 0 |
| r5c | 100% | 0 | 0 |
| r8 | 99.5% | 0 | 0 |

## Production `/healthz` (section 3 of your review)

Recorded by the lead on hoggy.vercel.app on 4 Dec 2026, after the r8 fixes shipped (merge of c987503). Response times include the network from the session to Vercel.

| Reading | Time | `reader` | `readerReason` |
|---|---|---|---|
| 1 | 12:45:58 UTC (1.51 s) | `worker` | none |
| 2 | 12:48:29 UTC (0.94 s) | `worker` | none |
| 3 | 12:51:00 UTC (1.01 s) | `worker` | none |

**What to expect:**
- `worker` once any request has run the self-test.
- `testing` for the first 1.5 s of a fresh instance.
- `inline` with a reason if workers really cannot start there.

## Test runs (final hash)

| Run | Result |
|---|---|
| `NO_PROXY=localhost,127.0.0.1 npm test` (six gates: full on the corpus; safety on r5, r5b, r5c, r8) | 194 tests: 192 pass, 0 fail, 2 skipped; exit 0 |
| `tools/itinerary-hostile.js --gate` | 58 inputs, slowest 209 ms, 0 threw, 0 hung |
| Postgres suite, run 1 (fresh throwaway PG 16 under `/var/tmp/pg-itin`, deleted after) | 181 tests: 180 pass, 0 fail, 1 skipped |
| Postgres suite, run 2 (fresh, deleted) | 181 tests: 180 pass, 0 fail, 1 skipped |
| Postgres suite, run 3 (fresh, deleted) | 181 tests: 180 pass, 0 fail, 1 skipped |
| e2e `itinerary-trip.js` | Pass at 390×844 and 1280×900, light and dark; 0 console errors; axe serious/critical 0 |
| `a11y.js` | 0 serious/critical |
| `snap-flow`, `hospital-flow`, `mail-hidden`, `client-ready`, `courses-flow` | Pass |

Screenshots are in `docs/pm/shots/r9/` (the same journey as r8).

## Open points

1. **Fix 9 leaves a small race.** The free port is closed before the server opens it, so another process could take it in between. That is far rarer than a random port colliding with a live server.
2. **`courses-flow` reached an outside host** (`www.ottomed.com.tr`) during its run; the proxy logged it. It is not part of this work, and the journey passed, but a browser test should not depend on an outside site. I can look into it if you want.
3. **The 80% done-check** is measured on your next unseen set.
