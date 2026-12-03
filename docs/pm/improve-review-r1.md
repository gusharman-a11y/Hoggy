# Improve review, round 1

Internal. PM review of `feature/improve-1` at `be10320` (items 1 to 5 of `docs/pm/improve-backlog.md`), 1 Dec 2026.
Build note: `docs/pm/improve-build-r1.md`.

## Verdict

**Not yet. One more short round (1b), then live.** The five items do what they set out to do and the gain is large.
Three things stop it going live as it stands:

1. The branch does not merge with `origin/data-combined` (conflicts in `app.js` and `server.js`), and the naive
   resolution breaks the trip page.
2. A new uncaught page error ("Transition was skipped") fails `tests/e2e/client-ready.js` 2 runs in 3. `data-combined` passes 4 in 4.
3. On a slow line a tapped conference does nothing until its row arrives, and shows "Checked —" and an empty quote if the request fails.

| Item | Result |
|---|---|
| 1 Search | **Pass with fixes** (F5 to F7) |
| 2 Curator notes | **Pass** |
| 3 First load | **Pass on h1, bytes and caching. First card misses by about 0.1 s** (F4) |
| 4 Local first | **Pass for Australia. Fail for a signed-out New Zealander** (F8) |
| 5 Back | **Pass for the conference sheet, with three defects** (F3, F9, F10) |
| Merge with slice 2 | **Fail** (F1) |

## What was run

Fresh clone, `npm ci`. "Branch" = `be10320`. "Merged" = my local trial merge of the branch with `origin/data-combined`
at `481b1de` (itinerary slice 2), conflicts resolved by hand and not pushed. `data-combined` has since moved to `5e92b2d`.

| Check | Branch | Merged (trial) |
|---|---|---|
| `git merge origin/data-combined` | **3 conflicts**: `app.js` x2, `server.js` x1 | resolved locally |
| `npm test` | 181 tests, 179 pass, 0 fail, 2 skipped | 188 tests, 186 pass, 0 fail, 2 skipped |
| Postgres 16 (throwaway cluster under `/var/tmp`, deleted) | 168: 166 pass, **1 fail**, 1 skipped. The fail is `itinerary.test.js` "item API" with `fetch failed`; the file alone passes 3 in 3. A flake, not a logic fault | 175: 174 pass, 0 fail, 1 skipped |
| `tests/e2e/improve-r1.js` | PASS 72 | 71 of 72, then PASS 72 on rerun (a race in the check, F11) |
| `tests/e2e/itinerary-trip.js` | not on the branch | **pass**, 4 size and theme runs, 0 console errors, axe 0 serious |
| `tests/e2e/a11y.js` | not rerun | `{}` · PASS 0 serious or critical |
| `tests/e2e/client-ready.js` | **fail 2 of 3** | **fail 1 of 1** |
| `courses-flow`, `hospital-flow`, `snap-flow`, `mail-hidden` | not rerun | pass |
| `tests/e2e/perf.js`, 5 runs, slow 4G + 4x CPU | h1 2,161 ms · card **4,016** · 409 KB · repeat 3 KB | h1 2,320 ms · card **4,122** · 458 KB · repeat 3 KB |

My walk: 390x844 and 1280x900, light and dark, ten time zones, a signed-in NZ GP, 120 search queries, every course
page (473), slow and failing network, a simulated deploy. 0 console errors and no sideways scroll in the walk itself.
Shots: `/var/tmp/pmaudit-shots/r1-*`.

## Item by item

### 1. Search: pass with fixes

Every query in the audit table now works. "ASM" 195 results, AU first, none matched inside a word. "RANZCOG ASM" both
meetings. "emergency sydney" SWAN first. "cardiolgy" Cardiology rows. "ACEM" the four ACEM meetings. "ESC Congress" first
is ESC Congress. "cardiology Melbourne 2027" says "No exact match. Showing: cardiology 2027" (`r1-m-phone-search-cardiology-Melbourne-2027.png`).
An NZ doctor gets NZ rows first. 12 to 23 ms a search over 5,178 rows. Script injection in the query or the address: nothing runs.

Found in 120 real queries:

| Typed | Got | Want |
|---|---|---|
| anaesthetics | **0 conferences**, 3 ultrasound courses | The 210 Anaesthesia rows. It is what Australians call it |
| womens health | "No exact match. Showing: health", 346 rows, Closing the Gap first. With the apostrophe: 26 right rows | Same result with or without the apostrophe |
| derm, psych, rheum, geri | US "Internal Medicine for Primary Care: Derm/ID/Neuro/Psych" first, ahead of every Australian meeting | The specialty, AU/NZ first |
| haem | 0 | Haematology |
| obs and gynae | Drops "obs" | O&G rows; "O&G" finds 3 of 211 |
| ALS | A German surgery course first ("…als Beginner-Eingriff"). Courses: ACCCN, an instructor course, two UK courses and ERC ahead of ALS1 and ALS2, which hold over 400 of the Australian sessions | ALS1 and ALS2 first; for NZ, CORE Immediate and Advanced |
| cardiology + place filter Melbourne | "No conferences match" | The fallback covers typed words only. Offer "Cardiology anywhere" |

### 2. Curator notes: pass

`/api/courses`, `?all=1`, both static course files and all 473 course pages scanned with a wider lint than the build's: no
note field is served, no note text is on any page. APLS reads "Fees · Doctors $3,300 · apls.org.au ↗". The courses footer
is counts only. Four pages show a host such as `resuscitationmatters.arlo.co ↗`; that is the provider's real booking
address used as a source link, not a note. Accepted.

One thing for the course desk, not a blocker: APLS says "Doctors $3,300" at the top and "From $2,120.00" on every session.

### 3. First load: pass, first card 0.1 s over

| | Audit (live) | Branch | Merged | Target |
|---|---|---|---|---|
| h1 | 9.4 to 14 s | 2.16 s | 2.32 s | 2.5 s ✔ |
| First card | 8 to 16 s | 4.02 s | 4.12 s | 4.0 s ✘ |
| Cold transfer | 1,746 KB | 409 KB | 458 KB | 500 KB ✔ |
| Repeat visit | 1,618 KB | 3 KB | 3 KB | 50 KB ✔ |
| List requested | twice | once | once | once ✔ |

The engineer's numbers hold on the branch. Merged with slice 2 it is slower by 0.1 s and heavier by about 50 KB
(`lib/itinerary.js` joins the bundle). The skeleton shows at 113 ms with the list held back 6 s
(`r1-m-skeleton-real.png`). List fails with 500 or no connection: the bundled list loads, cards appear, a conference
opens. Trips survive a reload with no list at all.

Simulated deploy (code and one conference name changed, server restarted, same browser profile): the next visit got the
new bundle hash, new code and the new name. An old `?v=` is served `no-cache`, never a 404 and never cached as immutable.
A tab left open keeps its old list until reloaded, as before this branch.

A cold server answers `/` in 14 ms, the bundle in 20 ms, the list in 115 ms. On Vercel the background quality-11 pass may
never finish, so budget for the first-request sizes (bundle 152 KB, list 216 KB): still under 500 KB.

### 4. Local first: pass for Australia, fail for New Zealand signed out

| Who | Home, first shelf | Discover | Verdict |
|---|---|---|---|
| Signed out, Sydney / Perth / UTC | 12 of 12 AU | 268 results, AU and NZ | ✔ |
| Signed out, **Auckland** | **12 of 12 AU, no NZ**; shelf "Near **NSW** school holidays" | AU and NZ by date | ✘ |
| Signed out, Perth | "Near **NSW** school holidays" | | ✘ small |
| Signed out, London / New York / Singapore / Fiji | Opens on Anywhere; US, GB, CA first | 5,178 results | ✔ as specified |
| Signed in, NZ GP | "Coming up in General Practice": NZ, NZ, then AU. "Courses in New Zealand". Upcoming CPD NZ first | NZ first | ✔ |
| Switch | Sticks across reload | | ✔ |

Cause: signed out, the home country is the default profile (Australia, Sydney). The time zone picks the scope but not the country or state.

Shots: `r1-m-home-Auckland.png`, `r1-m-phone-nz-home.png`, `r1-m-home-London.png`.

### 5. Back: pass for the conference sheet, three defects

Works: Discover → search → scroll → open → Back returns to the same list, query and scroll (2,217 px held). Reload on
`#/conference/anzca-asm` opens it; Back goes to Discover. Unknown id goes to Discover. Query and filters survive a reload
(`#/discover?q=cardiology&city=Melbourne`). Typing adds no history. Plan trip from the sheet → Trips → Back → Discover, sheet
closed. Report and Request leave inside the sheet: one Back closes the lot. On the trial merge the trip page
(`#/trips/<id>`, `/plan`, reload, Back) works.

Defects:

| # | Steps | Got | Want |
|---|---|---|---|
| a | Open `hoggy.vercel.app/` (no hash), scroll Home, open a card, Back | Home at the top (485 px → 0). From `#/home` the scroll holds | Hold the scroll |
| b | Discover → open → Back → Forward → Back → Back | The second Back stays on Discover. Forward into a conference adds a history entry (length 4 → 5) | One Back per screen |
| c | Phone, Discover → Filters (or the search sheet, or sign-in) → Back | Leaves Discover for Home | Closes the sheet. This is the build's stated gap |
| d | `#/conference/anzca-asm?x=1`, `#/conference/ANZCA-ASM` | Home, silently | Open the conference |

## Required fixes

Round 1b. F1 to F4 gate going live. F5 to F10 ship in the same round if they fit, else straight after.

| # | Fix | Done-check |
|---|---|---|
| **F1** | **Merge `origin/data-combined` (now `5e92b2d`) into the branch.** Three conflicts. `knownRoute` must keep both the conference-sheet `curHash` and slice 2's `trips/<id>` and `trips/<id>/plan` pattern (taking the branch side breaks every trip page). `AFTER` needs slice 2's `trips()` and its `home()` with the branch's `DATA.ready` guard. `PUBLIC` in `server.js` needs both `lib/search.js` and `lib/itinerary.js`, and both the `itinData` block and the asset-hash block | Clean merge. `npm test`, the Postgres suite, `improve-r1.js`, `itinerary-trip.js`, `a11y.js` all pass on the merged commit. `lib/itinerary.js` is in the bundle |
| **F2** | **"Transition was skipped" page error.** Two renders close together (shell, then list) start a second view transition and the first one's promise rejects unhandled. Catch it in `motion.js` (`finished`/`ready`) or skip the transition while one is running | `client-ready.js` passes 5 runs in 5 on the merged commit. A new e2e line: 0 page errors over Home cold load at both sizes, 10 loads |
| **F3** | **Open the sheet at once.** Tapping a card draws the sheet from the list row straight away, then fills When, the quote, the blurb and links when `?ids=` answers. If it fails: no "Checked —", no “”; one line "Can't load details" with "Try again" | e2e with `?ids=` held 3 s: the sheet is open within 300 ms of the tap. With `?ids=` aborted: the text "Checked —" and an empty quote are absent, "Try again" refetches |
| **F4** | **First card under 4.0 s on the merged build.** Options: load `lib/itinerary.js` only when a trip page opens (as its airport tables already are), draw the first shelf before the rest of Home | `perf.js`, 5 runs, merged: every run under 4,000 ms, median under 3,800 |
| F5 | **Everyday words map to specialties**: anaesthetics, anaesthetic, anaes → Anaesthesia; derm; psych; paeds; obs, gynae, O&G, obgyn; haem; rheum; geri; ortho; ophthal, eyes; ICU; ED; GP; ENT. A mapped word scores as the specialty, not as a blurb or prefix hit | Unit test: each word's top 10 for an AU doctor are all that specialty and AU/NZ first. "anaesthetics" returns at least 200 rows |
| F6 | **Apostrophes and joins**: "womens" = "women's" = "women’s"; "O&G" = "O & G" | "womens health" and "women's health" return the same rows, exact |
| F7 | **Course ranking**: on equal match, more upcoming sessions in the doctor's country first. A word under 5 letters must not match a non-English common word in a name ("als", "die", "der") | AU: "ALS" lists ALS1 and ALS2 first and no German row in the conferences. NZ: CORE Immediate and CORE Advanced first |
| F8 | **Signed out, the time zone sets country and state**, not only the scope: Pacific/Auckland and Chatham → New Zealand; Australia/Perth → WA, Brisbane → QLD, and so on. Unknown → no state named ("Near school holidays") | e2e, Auckland time zone, signed out: first Home shelf starts with every NZ row it has; no "NSW" on the page. Perth: "Near WA school holidays" |
| F9 | **Back, three small ones**: hold Home's scroll when the address has no hash; Forward into a conference must not add an entry; accept a conference address with a query string or capitals | e2e: 5a, 5b and 5d in the table above |
| F10 | **Back closes the filter sheet, the search sheet and sign-in** (deviation 4) | e2e on phone: open each, `goBack()`, still on Discover with the sheet closed; a second Back goes to Home |
| F11 | Tests: `improve-r1.js` "APLS Brisbane" waits for the course catalogue (it read the page before `/api/courses` answered and failed once). `improve-r1.js` must not write over `docs/pm/shots/improve-r1/` when given another folder (my run dirtied 5 tracked PNGs). Note the `fetch failed` flake against Postgres (seen in `receipts` by the build, in `itinerary` by me) for B40 | Rerun 5 times: 0 failures; `git status` clean after a run with a folder argument |

## Decisions on the deviations

| # | Deviation | Decision |
|---|---|---|
| 1 | Specialty ranks with the name in search | **Accepted.** The evidence is right: without it "cardiology" leads with US primary-care courses. F5 extends the same idea to the short forms |
| 2 | APLS `feeRange` changed to "Doctors $3,300" | **Accepted for now.** It follows the curator's own note. Course desk to settle $3,300 against the $2,120 on each session and show one story; logged for the data loop, not for 1b |
| 3 | ETag + `no-cache` on the list, not `stale-while-revalidate` | **Accepted, and better than my fix text.** A repeat visit costs 3 KB and never shows an old list |
| 4 | Back does not close the filter, search or sign-in sheets | **Accepted for go-live, not as final.** The audit's failure was the conference sheet and that is fixed; filters are now in the address so nothing is lost. F10 closes it |
| 5 | (found, not listed) A tab left open keeps its list until reloaded | **Accepted.** Same as before. Later: revalidate on focus after 10 minutes (a 304) |
| 6 | (found, not listed) Discover's search ignores the Australia & NZ switch | **Accepted.** Search ranks AU/NZ first and a doctor typing "ESC Congress" wants Milan |

## Can it go live?

After F1 to F4, on the merged commit, with the checks above green: yes. Then run `node tests/e2e/perf.js https://hoggy.vercel.app`
and put the live numbers in the round note. As it stands: no. It cannot be merged without breaking the trip page that
has since gone live, and it adds a page error the last release did not have.

Round record: round improve-1, 1 Dec 2026, items 1 to 5 claimed. Gates: scope ✔ (no unrelated edits), automated ✘
(merge conflicts, `client-ready` flake), journeys ✔ with defects listed. No new decision needed from Angus.
