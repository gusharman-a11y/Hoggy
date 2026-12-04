# Improve build, round 2b

Internal. Fixes M1 and M2 from `docs/pm/improve-review-r2.md`, three of its small edges, and backlog item 19 (language),
on `feature/improve-2`, merged with `origin/data-combined` first (`7050ded`: new data, itinerary slice 4 fixes).
Shots: `docs/pm/shots/improve-r2/` (deviceScaleFactor 1, prefixes `m1-`, `19-` for this round). Browser checks:
`tests/e2e/improve-r2.js` sections `m1 m2 x 19`; unit checks: `tests/improve-r2.test.js` (r2b tests at the end).

| Item | Commit | What changed |
|---|---|---|
| M1 CPD by country | `42c2b2b` | Type totals (and "No type") only for a doctor in Australia. Themes: New Zealand the six, Australia the four general ones restored (cultural safety, health equity, professionalism, ethical practice; no Māori rows), elsewhere none. Signed out, only an Australian or NZ time zone names a country (London: none) |
| M2 college follows Settings | `42c2b2b` | A specialty or country change moves a college Hoggy set (or none) to the new one: "Saved · College: ANZCA". A typed college (now or before) stays. "Check college and home airport" ticks only on a save that did not just change the college |
| "mar 27", bad address | `42c2b2b` | A two-digit year after a month is that year. Bad `from`/`to`/`when` in the address are ignored (no "undefined"); a range written backwards is labelled in order |
| One count | `edad592` | Home, Discover and `/about` count on Australia's eastern date (`stats.js countDay`) |
| 19 Language | `edad592` | `lib/lang.js` (server only): the name's script (Japanese, Chinese; kanji in Japan = Japanese; Korean, Cyrillic, Greek, Arabic, Hebrew, Thai), else words only one language uses, else letters (ß, ı, ø, ä …) in a name with no English word. The slim list carries `lang` only on non-English rows (a row's own `lang` wins; `data/shards` untouched). Default "English or not stated" on Home and Discover (`upcoming()`), a switch in Filters, "+N in other languages" under a search that hid some; AU/NZ rows always show. Coordinates in the list go to 2 places (about 1 km; a conference page gets the exact row), which pays for the field |
| Tests | last commit | improve-r2 starts a server per run (sign-ups are limited to 10 an hour from one address; m2 adds four) and prints a line when the axe re-read fires (S5); improve-r1 item 4 expects English-or-not-stated |

## Done-checks

| Fix | Done-check | Evidence |
|---|---|---|
| M1 | NZ and UK, before and after an entry: none of "Educational", "Reviewing performance", "Measuring outcomes", "No type". AU unchanged | `[m1] NZ (Auckland): no CPD type words before or after an entry; 6 theme rows; no Type field`, `UK (London): … 0 theme rows`, `AU (Sydney): Type and the four general themes (no Māori rows); type totals shown`, 4 runs. `item 7` e2e unchanged and passing. `*-m1-cpd-nz.png`, `*-m1-cpd-uk.png` |
| M2 | EM QLD → Anaesthesia → Save: ANZCA; typed ACRRM survives; unit test over the map | `[m2] EM -> Anaesthesia, Save: the college is ANZCA ("College: ANZCA"); the checklist is not ticked yet`, `saved again …: the checklist ticks`, `a typed college (ACRRM) survives a specialty change`; unit test `r2b M2` (7 cases and all 71 specialties through the map) |
| One count | Home = Discover = `/about` | `[x] one count: Home, Discover and /about agree, whatever the time zone` (browser in Pacific/Kiritimati, a day ahead of Sydney) |
| "mar 27" | = the Mar 2027 filter | `[x] "mar 27" = the Mar 2027 filter` (same ids); unit test |
| Bad address | no "undefined" | `[x] a bad address: no "undefined", reads "Any time"`; `ends the wrong way round: the label is in order` |
| 19 | Default shows English or not stated, switch for all, AU/NZ never hidden | Unit: CJK rows all `ja`/`zh`, 0 AU/NZ rows marked, 0 rows marked in US/GB/IE/AU/NZ/SG/IN/ZA, >800 found. e2e: list carries `lang` (no AU/NZ), London Home and the first 240 Discover cards none in another language, "Kongresi" offers "+N in other languages" and one tap shows them, the switch remembers, Australia's count identical with and without. `*-19-language-note.png`, `*-19-filter-switch.png` |

## Checks on the final commit (merged)

| Check | Result |
|---|---|
| `npm test` | `# tests 237` · `# pass 235` · `# fail 0` · `# skipped 2`; validator, experiences, itinerary score gates pass |
| Postgres 16, throwaway cluster `/var/tmp/pg-imp2b` :5439, deleted | `# tests 224` · `# pass 223` · `# fail 0` · `# skipped 1` |
| `tests/e2e/improve-r2.js` (4 runs, phone and desktop, light and dark) | `PASS: 234 checks`: 0 console errors, no sideways scroll, axe serious/critical 0; the axe re-read never fired |
| `tests/e2e/improve-r1.js` (scratch folder) | Full run 95 of 97: item 4's "Anywhere" list still expected French and Japanese-titled rows. Test updated to English or not stated; item 4 rerun `PASS: 20 checks` (items 1 to 3, 5, 6 passed in the full run) |
| `tests/e2e/itinerary-trip.js` | pass, 4 size and theme runs, console errors 0, axe 0 |
| `tests/e2e/a11y.js` | `{}` · PASS 0 serious/critical |
| `tests/e2e/client-ready.js` | passed |
| `tests/e2e/perf.js`, local, 5 runs | median h1 **2,344 ms** · first card **3,150 ms** (2,996 to 3,191) · **488 KB** · second visit 4 KB. The same data before r2b (`7050ded`, measured alongside): 2,383 / 3,265 / **489 KB**. Weight did not grow |

## Merged again before push

`origin/data-combined` at `d85810e` (itinerary slice 5, reviews r10/r11) merged; one conflict, the `npm test` line in
`package.json` (kept data-combined's r10 gate and added `tests/improve-r2.test.js`). Their `app.js`, `server.js` and
`styles.css` changes touch the itinerary only. On the merged commit: `npm test` `# tests 248` · `# pass 246` · `# fail 0` ·
`# skipped 2` (all gates through r10 pass); `tests/e2e/itinerary-trip.js` pass. The browser suites above ran on `14bb6c5`,
before this merge.

## Notes

- Language guesses are deliberately cautious: a name with any English meeting word stays "not stated" (shown). About
  1,117 of 5,824 upcoming rows are marked; Brazilian "Jornada" rows read as Spanish (still hidden as not English). A curated
  `lang` in the data, when the desk adds one, overrides the guess.
- Not done from the review's next-round list: S1's past-dates message and the search sheet's Where/scope control, S3
  (currency, hour target outside Australia), S4 (24-hour question), S6, S7.
