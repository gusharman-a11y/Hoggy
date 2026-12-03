# Improve build, round 1

Internal. Items 1 to 5 of `docs/pm/improve-backlog.md` (the five marked "next"), on `feature/improve-1`, built from
`data-combined` at `1aa973b` and merged with `origin/data-combined` at `9d797d0` (data dedupe, `listing` tag, seed
retires removed rows). One commit per item. Nothing in the trip page, Trips, `lib/itinerary.js` or the trip-dates picker
changed; no data shard changed.

| Item | Commit | Tests added |
|---|---|---|
| 1 Search | `5d48c19` | `tests/search.test.js` (10), `tests/e2e/improve-r1.js 1` |
| 2 Curator notes | `a67a7c7` | 3 in `tests/courses.test.js`, `tests/e2e/improve-r1.js 2` |
| 3 First load | `eea6cb1` | `tests/load.test.js` (4), `tests/e2e/improve-r1.js 3`, `tests/e2e/perf.js` |
| 4 Local first | `ac85782` | `tests/local.test.js` (5), `tests/e2e/improve-r1.js 4` |
| 5 Back button | `ec5467f` | `tests/back.test.js` (2), `tests/e2e/improve-r1.js 5` |

## Checks run on the last commit

| Check | Result |
|---|---|
| `NO_PROXY=localhost,127.0.0.1 npm test` | 179 pass, 0 fail; validator, experiences and itinerary-score steps pass |
| Postgres suite (`tests/run-pg.js`, PG 16 on :5436) | 168 tests: 167 pass, 0 fail, 1 skipped (SQLite-only legacy migration, as before) |
| `node tests/e2e/improve-r1.js` (390x844 and 1280x900) | `PASS: 72 checks`, 0 console errors, no sideways scroll at either size |
| `node tests/e2e/a11y.js` | `axe violations by impact (route x size): {}` · `PASS: 0 serious/critical` |
| `tests/e2e/client-ready.js`, `tests/e2e/courses-flow.js` | pass (one moderate heading-order note on the admin desk, unchanged) |

Screenshots: `docs/pm/shots/improve-r1/`, deviceScaleFactor 1, `phone-` 390x844, `desktop-` 1280x900.

## 1. Search finds what was typed

**Changed.** New `lib/search.js` (browser and Node). The query is split into words; every word must match a field:
name or an acronym in it, organiser or its initials ("Australasian College for Emergency Medicine" = ACEM), specialty,
city, Australian state (from the city, else the map pin), country (plus UK, USA, NZ aliases), year, month name, tags,
blurb. Words under 5 letters match whole words only. Longer words also match the start of a word. One-slip typo help on
specialty and city, used only for a word that matches nothing as typed ("march" never finds "Marco Island").
Synonyms: ASM = annual scientific meeting, ski = skiing = snow, US spellings. Ranking: name, acronym or specialty, then
organiser, then place, then year or month (wherever written), then blurb; ties go to the doctor's country, then AU/NZ,
then their specialty, then date. No exact match: the weakest word is dropped and Discover says
"No exact match. Showing: cardiology 2027". Courses use the same matcher, including every city with a session
(`courseSummary` now carries `places`), on Discover and on the course list; on Discover a course sits among the
conferences by score.

One deliberate change from the fix text: specialty ranks with the name (the fix lists name, organiser, city, blurb).
Without it "cardiology" put US "Cardiology for Primary Care" rows ahead of every CSANZ meeting.

**Done-check.**

| Check | Evidence |
|---|---|
| "ASM" top 10 all ASM / Annual Scientific Meeting, AU/NZ first | `search.test.js` "ASM": top 10 all AU/NZ; on equal scores no overseas row ahead of an AU/NZ one; no row matched inside a word |
| "APLS Brisbane" returns the APLS course | test 2; e2e `"APLS Brisbane" shows the APLS course · 0 results · 1 course`; `phone-1-search-apls-brisbane.png` |
| "emergency sydney" returns SWAN 2027 | test 3; e2e `shows SWAN 2027 first`; `phone-1-search-emergency-sydney.png` |
| "RANZCOG ASM" returns both meetings | test 3 (and not the Regional Symposium); e2e `2 results` |
| "cardiolgy" returns Cardiology rows | test 4: top 20 all Cardiology; e2e `297 results`; `phone-1-search-cardiolgy.png` |
| "ACEM" no row matched inside another word | test 5 (every row has ACEM as a word or as organiser initials) |
| No query in the audit table returns an empty page | test 6, all 16 queries; "ESC Congress" first is ESC Congress |
| Fallback | test 8, e2e `No exact match. Showing: cardiology 2027`; `phone-1-search-fallback.png` |

## 2. Curator notes are not shown

**Changed.** `courses.js` lists the internal fields (`feeNote`, `cpdNote`, `sessionNote`, `priceNote`, `bookingNote`,
`notes`, `notInScopeYet`, provider `feed` / `bookingPlatform` / `note`, source refs and kinds, and others) and
`publicCourse` / `publicSession` / `publicCatalogue` take them out. The server strips them once when it reads the course
files, so `/api/courses`, the static `data/courses/*.json` fallback and the `/courses/<id>` pages never carry them; the
app strips them again on its static fallback and no longer reads any note field. Fees show the fee, then the source link.
Removed: the courses footer sentence ("RACS courses … not yet listed") and the recognition quotes on the courses list
(they stay on a course page). A session's source link goes to the provider's course page, not its booking API
(`apls.arlo.co/api/…`). The source data files keep every note for the data team.

One data edit: APLS `feeRange` in `data/courses/catalogue.json` is now `Doctors $3,300` (min and max 3300). The curator
note said not to show the nurse price until checked; `feeQuote` and the note are kept.

**Done-check.**

| Check | Evidence |
|---|---|
| `tests/courses.test.js` fails if a rendered course field matches the lint list | "curator notes: the lint catches them in the raw files, and nothing a doctor sees matches it" (lint: feed, row, Arlo, check before, not yet listed, see cpdBy, template, scrape); it also asserts the lint still finds 20+ notes in the raw catalogue, so a leak cannot pass silently |
| Nothing served carries them | "server: /api/courses, the static course files and the course pages carry no curator notes" (`/api/courses`, `?course=apls`, `?all=1`, both static files, `/courses/apls`, `/courses/als2`, `/courses/emst`) |
| APLS Fees reads "Doctors $3,300 · apls.org.au ↗" and nothing else | test "APLS fees"; e2e `APLS Fees: … · Doctors $3,300 · apls.org.au ↗`; `phone-2-course-apls-fees.png` |

## 3. First screen

**Changed.**

- `index.html` no longer loads `data/conferences.js` (5 MB) as a blocking script. The app draws the shell (title, search,
  skeleton shelves) at once, and asks for `/api/conferences?view=slim` once, as it starts: the fields cards, filters,
  search and sorting read (`stats.js slimConference`; 1.9 MB raw, about 175 KB brotli). A conference page fetches its
  full row (`?ids=`); a doctor's trips and saved conferences are fetched together after the list. The bundled file loads
  only if the API fails.
- Trips and saved ids are checked against the list when it arrives. They were filtered at start-up, which with an empty
  list would have dropped every trip.
- `server.js`: every public file gets a content hash and an ETag. `index.html` is served with its 17 scripts joined in
  order into `/bundle.js?v=<hash>` (on HTTP/1.1 the browser fetched them one after another, 0.6 s each on slow 4G) and
  `/styles.css?v=<hash>`. A request whose `v=` matches is `public, max-age=31536000, immutable`; anything else, including
  `index.html`, is `no-cache` with ETag and 304. A deploy changes the hash and so the URL, and the page asking for it is
  always revalidated, so nothing stale is served after a deploy. Text goes out brotli or gzip, compressed once per process
  (a large body at quality 6 at once, quality 11 in the background).
- The list is `no-cache` + ETag (a second visit costs a 304), not `stale-while-revalidate`: SWR would show the old list
  for one visit after every data change or deploy, which the brief rules out.
- Experiences load after the list is drawn; `upcoming()` is worked out once per list and day.

**Measurement.** `node tests/e2e/perf.js <url>`: cold Home at 390x844, Lighthouse "slow 4G" (562.5 ms request latency,
1.47 Mbps down) and 4x CPU slowdown, then a second visit in the same profile. Local server (HTTP/1.1). "Before" is the
same local server at `a67a7c7` behind a compressing proxy (`--gzip`, as Vercel's edge compresses the live site).

| | Before, local (median of 3) | Before, live hoggy.vercel.app (median of 2) | After, local (median of 5) | Target |
|---|---|---|---|---|
| h1 visible | 14,464 ms | 16,691 ms | **2,121 ms** | under 2,500 |
| First card | 14,480 ms | 16,700 ms | **3,910 ms** | under 4,000 |
| Transfer, cold | 1,233 KB | 1,689 KB | **407 KB** | under 500 |
| Requests | 26 | 25 | 10 | |
| Conference list requested | 2x | 2x | **1x** | once |
| Second visit transfer | 1,171 KB | 1,618 KB | **3 KB** | under 50 |
| Second visit first card | 14,168 ms | 16,148 ms | 1,598 ms | |

After, per run (cold h1 / card / KB): 2,196 / 4,019 / 450 · 2,256 / 4,033 / 407 · 2,121 / 3,876 / 407 · 2,074 / 3,838 /
407 · 2,085 / 3,910 / 407. The first card is at the limit: 2 of 5 runs were 19 and 33 ms over. Run 1 is the first
request to a fresh server, which gets the quality-6 list (450 KB). Unthrottled: h1 137 ms, first card 196 ms.
A `<link rel=preload>` for the list was tried and dropped: it shared the line with the script and moved h1 to 2.9 s.
Live after-numbers need a deploy; live is HTTP/2, so the bundle matters less there and the rest the same.

**Done-check.** `tests/load.test.js`: one hashed script, immutable when the hash matches and `no-cache` otherwise, the
hash equals sha256 of the joined scripts (so it changes with any deploy that changes them), 304s for `index.html`,
`app.js` and the list, brotli, slim list under 260 KB on the wire, `?ids=` full rows. e2e item 3: skeleton before the list
(`phone-3-home-skeleton.png`, `phone-3-home-loaded.png`), list requested once, the conference page has the dates quote
from its full row, a planned trip survives a reload, the bundled list is used when the API is down.

## 4. Home and Discover start local

**Changed.** One switch, "Australia & NZ · Anywhere", on Home and on Discover above the results, remembered on the
device. Default (`stats.js defaultScope`): a known doctor's country (AU or NZ = Australia & NZ); signed out, the time zone
(Australia/*, Pacific/Auckland, unknown or UTC = Australia & NZ, others Anywhere). Shelves keep date order but put the
doctor's country first, then AU/NZ, then the rest (`localOrder`). In scope, Discover lists AU/NZ only until a search or a
place filter is used (search ranks AU/NZ first itself). Signed in: "Coming up in <specialty>" is in scope (the world
only when it has fewer than 3), the trip shelf no longer fills with other specialties, the school-holiday shelf uses the
doctor's state and specialty ("Near QLD school holidays"), CPD > Upcoming CPD is the doctor's specialty (the filter
was `|| true`), in scope, published CPD hours first.

**Done-check.**

| Check | Evidence |
|---|---|
| Fresh browser, AU time zone: first Home shelf all AU/NZ | e2e `AU,AU,AU,AU,AU,AU,AU,AU,AU,AU`; `phone-4-home-anz-shelf.png`; `local.test.js` over the bundled data |
| First 12 Discover cards AU/NZ | e2e `NZ,AU,AU,AU,AU,AU,NZ,AU,AU,AU,AU,AU`; `phone-4-discover-anz.png` |
| "Anywhere" restores today's list | e2e: Discover's first 12 ids equal the date-ordered upcoming list; Home shows US, GB, CA, DE…; `phone-4-discover-anywhere.png` |
| Signed-in EM doctor (QLD): no card outside EM except in shelves labelled otherwise | e2e: "Coming up in Emergency Medicine" (6) and "Make a trip of it" (4) all EM; Coming up all AU/NZ; Upcoming CPD all EM and AU/NZ; `phone-4-home-signed-in-em.png` |
| London time zone opens on Anywhere | e2e |

## 5. Back goes back

**Changed** (app.js only, self-contained: `openConf`, `dismissSheet`, `SHEET`, a guard at the top of the hashchange
handler, `discHash` / `readDiscHash`). Opening a conference pushes `#/conference/<id>` over the page it came from. Back
closes the sheet and leaves that page untouched (no re-render): same list, search, filters and scroll. X, Escape, the
scrim and drag-to-dismiss go back the same way, so Back afterwards never reopens it. Code that closes the sheet and
navigates (Plan trip) swaps the entry for the page underneath. Loading or reloading `#/conference/<id>` opens it over
Discover with Back to Discover. While a sheet is open the page underneath stays the route, so a background refresh
redraws the right page. Discover's search and filters are in the address (`#/discover?q=…&region=…`, replaceState, so
typing adds no history), read back on load.

Not done from the fix text: Back for the filter sheet, the search sheet and sign-in (they still close with X or Escape).

**Done-check.** e2e item 5 at both sizes: Home → Discover → "ANZCA Annual" → open → address `#/conference/anzca-asm`
→ `goBack()` → `#/discover?q=ANZCA%20Annual`, same query, sheet closed, same scroll; "ASM" scrolled to 2,400 px → open →
Back → 2,400 px; X then Back goes to Home, not the sheet; `#/discover?q=cardiology&region=Europe` restores both; loading and
reloading `#/conference/anzca-asm` opens it, Back goes to Discover. `tests/back.test.js` pins the wiring and round-trips
the address encoder. Shots: `phone-5-conference-open.png`, `phone-5-back-to-discover.png`, `phone-5-reload-conference.png`.

## For the reviewer

- Item 3's first-card time is at the 4 s line locally; a deploy and a live run of `tests/e2e/perf.js https://hoggy.vercel.app`
  will give the real number.
- `server.js` now builds `/bundle.js` from the scripts in `index.html` at serve time. A new script added to `index.html`
  must also be in `PUBLIC` to be bundled (as before, to be served).
- `tests/receipts.test.js` failed once with `fetch failed` during one full run and passed on rerun and in every later run.
