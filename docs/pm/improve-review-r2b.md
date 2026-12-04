# Improve review, round 2b

Internal. PM re-review of `feature/improve-2` at `68ee47a` (M1, M2, small edges, one count, backlog item 19 language),
5 Dec 2026. Build note: `docs/pm/improve-build-r2b.md`.

## Verdict

**Not yet. Three small fixes (round 2c, each size S), then live.** M1, M2, the date edges and the one count are
confirmed. The language default is right and its guesses are safe. What stops it:

1. **A real contrast failure sits behind the axe "flake".** `improve-r2.js` failed in my run (233 of 234): low contrast on
   the desktop nav, found, re-read 1 s later, found again. It is not a cross-fade. The desktop header is 80% see-through
   and its grey labels (`#6B645A`) sit over whatever poster has scrolled beneath: 3.62:1 against a pink or green plate,
   where 4.5:1 is needed. Reproduced on Discover at 2 of 41 scroll positions, light theme, signed out. My round 2
   acceptance of the re-read was wrong on the cause: I tested at the top of the page, where no poster is under the bar.
2. **"+1,117 in other languages" is the wrong number.** It is every hidden row in the database, shown under any search.
   "cardiology germany" hides 6. "rheumatology" hides 25. Read as written, it promises 1,117 more results.
3. **Browsing hides rows without saying so.** Discover's header says "4,928 conferences"; "Anywhere" lists "4,100 results".
   The note appears only under a search. And a meeting searched by its own name is replaced by a guess:
   "Deutscher Krebskongress" → "No exact match. Showing: deutscher" and three other meetings.

## What was run

Fresh pull at `68ee47a`. `data-combined` fully merged (0 behind), including itinerary slice 5. The build's browser runs
were made before that merge; mine are after it.

| Check | Result |
|---|---|
| `npm test` | 248 tests, 246 pass, 0 fail, 2 skipped |
| Postgres 16, throwaway cluster under `/var/tmp`, deleted | 235 tests, 234 pass, 0 fail, 1 skipped |
| `tests/e2e/improve-r2.js` | **FAIL 1 of 234**: `desktop · axe serious/critical 0 · home after sign-up: color-contrast a[href$="#/trips"] > span`. The log prints `axe re-read used` for the same finding |
| `tests/e2e/improve-r1.js` | PASS 97 |
| `tests/e2e/itinerary-trip.js` | pass |
| `tests/e2e/a11y.js` | `{}` · PASS (it reads each page at the top) |
| `tests/e2e/client-ready.js` | pass |
| `tests/e2e/perf.js`, two sets of 5 | h1 **2,298 ms** median (2,224 to 2,412) · first card **3,072 ms** (2,994 to 3,186) · **489 KB** · repeat 4 KB |
| `git status` after the runs | clean |

The engineer's perf numbers hold. 11 KB are left under the 500 KB line.

## The language filter

### Is hiding 19% by default right?

**Yes.** For an Australian or NZ doctor it changes nothing in the default view: no AU or NZ row is ever hidden, and the
Australia & NZ list is the same 277 rows either way. It only acts on "Anywhere" and on searches, where it removes the
rows a doctor here cannot use: 319 German, 221 Spanish, 167 Japanese, 120 Turkish, 93 French, 91 Portuguese. By country:
Germany 267, Japan 167, Turkey 123, Brazil 96. Of conferences alone it hides 828 of 4,928 (17%).

### Sample: 76 hidden rows

60 at random plus the 16 hidden rows that contain an English meeting word.

| Result | Count |
|---|---|
| Correctly hidden (the title is in another language) | **76 of 76** |
| English meeting wrongly hidden | 0 |
| International society or European congress with an English title hidden | **0** (0 of 1,117 hidden rows carry European, International, World, ESC, ESMO, EULAR and the like) |
| Hidden in US, UK, Ireland, Australia, NZ, Singapore, India, South Africa | 0 |

Typical hidden rows: "39e Congrès Français de Rhumatologie", "16. Ulusal Geriatrik Hematoloji Kongresi",
"第55回日本関節病学会", "ÄK Baden-Württemberg: Palliativmedizin Fallseminare Modul I", "Congresso Brasileiro de Urologia 2027".

The three cases asked about:

| Case | Finding | Acceptable? |
|---|---|---|
| English meeting, foreign-language title | None in the sample. The nearest: "Turkish Cardiology Congress (TKD Ulusal Kardiyoloji Kongresi)" and "Lääkäripäivät 2027 (Finnish Medical Congress)", both national meetings held in the local language | Yes |
| International congress in Europe with an English title | None hidden. ESCMID, ESOT, ESICM, EADV, ESGO, IRCAD all show | Yes |
| Portuguese read as Spanish | 7 rows in Brazil carry `es`; one Finnish row carries `de`. All are still correctly hidden. The code is never shown to the doctor | Yes while the code stays internal. Fix before any language is named in the UI |

### Sample: 80 shown rows

60 at random from non-English-speaking countries (1,866 shown there), 20 at random overall.

| Result | Count |
|---|---|
| Overall 20: English | 19 of 20 (one Colombian row, "Asocolnef Nefrooncología 2027") |
| Non-English countries, 60: English or an English title | 33 |
| Non-English countries, 60: **still in another language** | **27** |

So the filter is precise and cautious, as the build says, and it misses about half of what it could catch. Examples
still showing: "FOMF Neurologie Refresher", "DGAV: Cholezystektomie und Gallengangsrevision", "61. DEGAM-Kongress 2027",
"Congresso Nazionale SIMG 2028", "Grunnkurs C, del 2 - Helsefremmende arbeid", "SFAR Urgences en réanimation",
"Landelijke jNVMO-onderwijsdag 2028". Germany: 393 of 660 rows still show. The misses fall on the safe side (too much
shown, as before the filter), so they do not block. Japanese society meetings with translated English titles (about 330)
show as "not stated"; correct by the rule, and a case for a curated `lang` from the data desk.

### Is the disclosure clear enough?

**No. This is the must-fix.**

| Where | Now | Want |
|---|---|---|
| Under a search | "+1,117 in other languages" whatever was typed (`/var/tmp/pmaudit-shots/r2b-phone-syd-cardiology-germany.png`: 5 results, "+1,117") | The number hidden for this search: "+6 in other languages". Nothing when it is 0 |
| Discover, Anywhere, no search | Header "4,928 conferences", list "4,100 results", no note | The same note under the count: "+828 in other languages" |
| A meeting typed by name that is hidden | Fallback to other meetings ("Showing: deutscher") | Offer the hidden match before any fallback |
| `/about` | No word on language | One line: "Shown by default: English or not stated" |

Working well: one tap on the note shows the rows; the choice survives a reload; "Kongresi", "Jahrestagung" and "Congreso"
say "0 results" with the note; the Filters switch reads "English or not stated".

## The rest

| Item | Result | Evidence |
|---|---|---|
| M1 CPD by country | **Pass** | NZ GP: no type words before or after an entry, six theme rows. UK: no types, no themes. AU: Type required, four general themes, no Māori rows, totals add up |
| M2 college follows | **Pass** | EM → Anaesthesia: "Saved · College: ANZCA", checklist back to "(to do)". Typed ACRRM survives a specialty change and a country change. NZ GP → Anaesthesia: ANZCA |
| "mar 27" | **Pass** | 460 results, the Mar 2027 window |
| Bad address | **Pass** | `from=garbage&to=2027-13` reads "Any time". Reversed range reads "Feb 2027 – Apr 2027" |
| One count | **Pass in Australia** | Home, Discover and `/about` all say 4,928 · 896 in Sydney and in London. In London the list itself counts 4,958 on the local date; fine for now |
| Test change: `improve-r1.js` item 4 expects English or not stated | **Justified** | Follows item 19 |
| Test change: a server per e2e run | **Justified** | The sign-up limit is 10 an hour |

Small, not blocking: an entry made without a type shows as "No type 2 h" after the doctor moves to Australia; NZ and UK
accounts still get AUD and "of 50 hrs" (S3, stated as not done); a past month typed still says "No conferences match".

## Fixes

**Round 2c, before go-live**

| # | Fix | Done-check |
|---|---|---|
| A1 | Desktop header: readable over any poster. Make the bar opaque enough (about 94%) or set its labels in `--text`. Then delete the axe re-read from `improve-r2.js` | New e2e: desktop, light and dark, Home and Discover, scroll 0 to 2,400 px in 60 px steps, axe `color-contrast` on `.side` at each: 0 findings. `improve-r2.js` passes 3 runs in 3 with no re-read in the file |
| L1 | The note counts what this list hid, and shows wherever rows were hidden: under a search and under a browse | e2e: "cardiology germany" note reads "+6" (computed in the test from the list); "ASM" shows no note; Anywhere with no search shows a note equal to header minus results |
| L2 | A search whose exact matches are all hidden offers them ("1 in other languages: Deutscher Krebskongress 2028") before any "No exact match" fallback. `/about` gains the one line | e2e: "Deutscher Krebskongress" shows the offer and no "Showing: deutscher" |

**Next round**

| # | Fix |
|---|---|
| L3 | Catch more: German (Refresher, Fallseminare, -chirurgie, -medizin, Kongress with a number and a full stop), Italian (Convegno, Nazionale), Norwegian and Swedish course words, French (Urgences, réanimation). Target: under 10 foreign-language rows in a 60-row sample from non-English countries, and still 0 wrong in a 76-row hidden sample |
| L4 | Data desk: a curated `lang` on rows from Japan, Germany, France, Spain, Italy, Brazil and Turkey, which overrides the guess |
| L5 | Portuguese against Spanish ("Jornada" with -ção, -logia without accent, Brazil or Portugal as the country), Finnish |
| S3, S4, S6, S7 | Carried from round 2 |

Round 3's five "next" items stand as written in `docs/pm/improve-review-r2.md`. Item 1 (hold the weight line) is more
urgent now: 489 KB of 500.

## Round record

Round improve-2b, 5 Dec 2026. Claimed: M1, M2, three edges, one count, item 19. Gates: scope ✔, automated ✘
(`improve-r2.js` 233 of 234, a real contrast finding), journeys ✔ with L1 and L2. No decision needed from Angus.
