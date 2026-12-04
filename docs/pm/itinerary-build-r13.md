# Itinerary build, round 13: review r12 fixes (slice 6, Share)

Internal. Engineering note for the PM. Branch `feature/itinerary`. The fixes are in `5c96482`. Review: `docs/pm/itinerary-review-r12.md`.

**Go-live:** fixes 1 to 8 are in and `npm test` is green, so slice 6 can go live (review section 6). Slice 7 (offline) starts after this note.

## The fixes

| # | Fix | Where | Test |
|---|---|---|---|
| 1 | A typed dinner, transfer or other entry shows time, title, then the place. No arrow without a destination | `rowHtml` in `lib/itinerary-share.js` now takes the trip page's branch for `transfer` and `other` | `r12 fix 1`: `7:00 pm AEST · Dinner with Jo`, then `Gerard’s Bistro`, with no `→`. The e2e types `Dinner with Jo`, then finds it on the shared page and in its A4 PDF (`pdftotext`) |
| 2 | An arrival on the day before shows `−1` (U+2212) | `dayShift()` in the same file | `r12 fix 2`: AKL 10:00 to RAR 15:55 the day before shows `−1`. No `+-` or `+−` anywhere. SYD to LHR shows `+1` |
| 3 | No surname with `Full name` off | `shownName()` | `r12 fix 3`: the five names in 2A and eight more, on the page heading and in the calendar name |
| 4 | `Hotel address` off also removes the stay's coordinates | `redact()`: `lat` and `lng` go with `addr`, for stays only | `r12 fixes 4 and 5`: no `-27.4659` or `153.0262` on the page or in the calendar. The map link goes by the hotel's name |
| 5 | `Hotel address` off leaves venue addresses alone | `redact()` no longer drops `venue_addr` | The same test: `Aria, 1 Eagle St…` stays on the page and in the calendar |
| 6 | Words for a screen reader | `ARROW`, `links()`, `dayShift()` | `r12 fix 6`: every `→` is `aria-hidden` and followed by a hidden `to`. Every map link is named for its route, for example `Directions from Brisbane Airport to Sofitel Brisbane Central in Google Maps`. `+1` reads "arrives the next day". The e2e checks the names in the browser |
| 7 | Print: break between rows, never inside one. `Add venue` does not print | `styles.css` `@media print` | `r12 fix 7` reads the print rules. The e2e checks the computed print styles: row `avoid`, day `auto`, `Add venue` `display: none`. The trip page's A4 PDF has no `Add venue` |
| 8 | Calendar UIDs are a hash. The second-device line ends `The old link will stop working.` | `uidOf()` in `lib/itinerary.js`; `itin-share.js` | `r12 fix 8`: 28 hex characters, then `@hoggy`. Never an item or conference id. The same whatever the options; distinct per booking |
| 9 | Measure the itinerary's own first-load cost | `tools/itinerary-weight.js` (new) | `r12 fix 9`: within 40 KB. Skips on a clone without history |

### Fix 3: the name rule

| Account name | Heading with `Full name` off |
|---|---|
| `Dr Sam Exampleson` | `Sam’s trip` |
| `Dr Exampleson` | `Trip` |
| `Exampleson, Sam` | `Sam’s trip` |
| `S. Exampleson` | `Trip` |
| `<img src=x onerror=1> Sam` | `Trip` |
| `Exampleson` (one word, no title) | `Trip` |
| `S Exampleson` | `Trip` |
| `Exampleson, S.` | `Trip` |
| `A/Prof Kiri Te Rangi` | `Kiri’s trip` |
| `Mary-Jane O’Neil` | `Mary-Jane’s trip` |

### Fix 9: first-load cost

The method:

- `tools/itinerary-weight.js` builds the first load the way `server.js` serves it:
  - `index.html`;
  - `styles.css`;
  - the 17 scripts joined into one `bundle.js`, with stand-alone comment lines removed by the server's own `stripLineComments`.
- It builds that twice: once from the tree as it is, and once with every line the itinerary work wrote taken out, and without `lib/itinerary.js`.
- `git blame` decides which lines are the itinerary's. A line counts when the commit that last wrote it is one of the itinerary's own:
  - its subject starts "Itinerary", or
  - it touches the itinerary's own files.
- A line the itinerary work changed in place counts as the itinerary's, so the figure leans high.

| Part | gzip with | gzip without | Itinerary |
|---|---|---|---|
| `index.html` | 1.4 KB | 1.3 KB | 0.0 KB |
| `styles.css` | 18.6 KB | 16.6 KB | 2.0 KB |
| `bundle.js` (17 scripts) | 148.4 KB | 117.3 KB | 31.1 KB |
| **First load** | **168.3 KB** | **135.3 KB** | **33.1 KB of the 40 KB budget** |

- Brotli, which browsers get, is 25.8 KB.
- **Nothing was trimmed or lazy-loaded.** The import doors (`itin-doors.js`), the share sheet (`itin-share.js`) and the airport tables already load on demand, and the e2e checks that.
- **Why the review's 43.6 KB is higher.** That figure was the whole first-load growth since slice 1, and it includes the improve rounds. Measured file by file, unbundled and with comments, the itinerary's lines come to 40.7 KB. Production never serves them that way: Vercel routes every request through `server.js`, which serves the bundle.

## The calendar check, for Angus

**Copied from review r12, section 5.** It takes about five minutes, on an iPhone with a Google account signed in.

1. Open a trip with a flight and a stay. Tap `Share`, then `Create link`.
2. Open the link in Safari. Tap `Add to calendar`. Add every event to the iPhone calendar.
3. Check three things:
   - the flight shows at its printed local times when the phone is on Sydney time. For SYD 7:05 am to BNE 7:35 am AEST, the calendar shows 7:05 am to 8:35 am Sydney time;
   - the stay runs from the check-in day to the check-out day as an all-day entry;
   - the conference shows on each of its days.
4. In Google Calendar on a computer, import the same file (Settings, Import and export). Check the same three things.
5. Send a screenshot of each calendar.

**Result:** *waiting for Angus.*

| Check | Apple Calendar | Google Calendar |
|---|---|---|
| Flight at its printed local times | _ | _ |
| Stay as all-day, check-in to check-out | _ | _ |
| Conference on each of its days | _ | _ |
| Screenshot | _ | _ |

If either app shows a wrong time, that becomes the first fix (decision 1).

**Changed since he was asked.** The UIDs are new (fix 8). A file he imported before this round will add its events a second time, not update them.

## Runs (at 5c96482)

| Run | Result |
|---|---|
| `npm test` (seven score gates) | 247 tests: 245 pass, 0 fail, 2 skipped (the two that need Postgres). Exit 0 |
| Postgres suite (throwaway PG 16 under `/var/tmp/pg-itin13`, port 5434; stopped and deleted) | 234 tests: 233 pass, 0 fail, 1 skipped. Exit 0 |
| `tools/itinerary-hostile.js --gate` | 58 inputs: none over 20 s, none died, none threw. Exit 0 |
| `tests/e2e/itinerary-trip.js` | Pass in all four runs (phone and desktop, light and dark): 0 console errors, 0 serious or critical axe findings |
| `tests/e2e/a11y.js` | PASS: 0 serious/critical |
| `snap-flow`, `hospital-flow`, `mail-hidden`, `courses-flow` | Pass. Courses made no outside requests |

Files in `docs/pm/shots/r13/`:
- `r13-shared-page-A4.pdf`: the shared page, with the dinner;
- `r13-trip-page-A4.pdf`: the owner's trip page, with no `Add venue`;
- the shared page at phone size, light and dark.

`tests/receipts.test.js`, `tests/reviews.test.js` and `tests/hoggy.test.js` are unchanged.

## Deviations and notes

1. **A single word with no title gives `Trip`.** The review's rule names "a title and one word", but a bare `Exampleson` has the same problem: Hoggy cannot tell whether it is a first name or a surname (decision 6).
2. **Connector ends name the airport** (`Brisbane Airport → Sofitel Brisbane Central`), as on the trip page. They used to show the city alone. That is the wording the review's example link name uses.
3. **Day shifts of more than one** read "arrives 2 days later" or "arrives 2 days earlier".
4. **Changed my own tests:**
   - the Gate 5.4 page assertion, for the new arrow markup;
   - the e2e booking count (9 to 10), for the typed dinner.
