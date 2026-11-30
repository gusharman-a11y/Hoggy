# Improve backlog: live-site audit

Internal. PM audit of https://hoggy.vercel.app on 30 Nov 2026 (live `app.js` byte-identical to `data-combined` at `301979e`).
Runs beside the itinerary build (`docs/pm/itinerary-spec.md`); nothing here repeats it, and the trip-length chips
(+3 days, steppers to 7) are left to slice 2.

## How it was done

- Playwright, headless Chromium, 390x844 and 1280x900, light and dark, signed out and signed in.
- Two throwaway `@example.com` accounts, both deleted afterwards (re-login returns "Wrong email or password").
- Screenshots: `/var/tmp/pmaudit-shots/` (prefix `p-` phone, `d-` desktop, `pd-`/`dd-` dark).
- Not walked: a hospital past the set-up form (creating one would leave a record in production). Receipts were not
  uploaded. Snap receipt reading and email import are off on live.

## Measurements

| What | Result |
|---|---|
| Home, cold, phone, fast line | First paint 1.2 s. **Headline and content at 9.4 s** (LCP 9.4 s) |
| Discover, cold, phone, fast line | First paint 1.0 s. **First card at 8.1 s** |
| Same, slow 4G + 4x CPU | Home 11.5 s, Discover 11.7 s |
| Page weight | 1,746 KB on the wire, 11.2 MB unpacked, 25 requests |
| Biggest files | `data/conferences.js` 748 KB + `/api/conferences` 712 KB (the same list twice), `app.js` 84 KB |
| Caching | Every static file `Cache-Control: no-cache`; `/api/conferences` `no-store` |
| Console errors | 0 on all 12 routes, 4 size/theme runs |
| Horizontal scroll | None on any route |
| axe-core | 0 violations: 12 routes, conference, filter and search sheets, sign-in, sign-up, 4 public pages |
| Tap targets (phone) | Text links 16 px high ("All conferences", "Courses", "Edit target"); most buttons 36 px |

## Search checks (Discover, desktop)

| Typed | Got | Verdict |
|---|---|---|
| ASM | 32 results. First: IMARI Las Vegas, ESH Prague (matches "pl**asm**a", "neopl**asm**"). 93 AU/NZ ASMs exist | Bad |
| cardiology Melbourne 2027 | 0, "No conferences match" | Bad |
| APLS Brisbane | 0 (APLS has a Brisbane session, 16 Mar 2027) | Bad |
| emergency sydney | 0 (SWAN Sydney exists) | Bad |
| RANZCOG ASM | 0 (two RANZCOG Annual Scientific Meetings exist) | Bad |
| cardiolgy | 0, no suggestion | Bad |
| March 2027 | 2 (title matches only) | Bad |
| ACEM | 2nd and 3rd are Cincinnati and Nuremberg renal meetings ("repl**acem**ent") | Poor |
| EMST | EMST, then a Norwegian hormone course and a Curaçao knee meeting | Poor |
| ESC Congress | EACVI first; ESC Congress itself further down (date order) | Poor |
| skiing | 0, though "Ski & snow" is a category | Poor |
| ultrasound course | 57 courses, AU first | Good |
| Queenstown, Noosa, ANZCA, RACGP | Right rows, date order | Good |

Cause: `results()` in `app.js` does one substring test of the whole phrase against name, city, country, organiser,
specialty and blurb, then sorts by date.

## Ranked backlog

Sizes: S under half a day, M 1 to 2 days, L 3 to 5 days.

### 1. Search finds what was typed · next · M

- **Problem.** See the table above. Any two-word query that crosses fields returns nothing. Short acronyms match inside words. No typo help. Shots: `d-search-ASM.png`, `d-search-cardiology-Melbourne-2027.png`, `d-search-APLS-Brisbane.png`.
- **Impact.** Search is the first thing on Home. A doctor who types "APLS Brisbane" and sees "No conferences match" leaves.
- **Fix.** Split the query into words; every word must match some field (name, city, state, country, organiser, specialty, year, month name). Rank: whole-word hit in the name or acronym, then organiser, then city, then blurb; AU/NZ and the doctor's specialty break ties; date last. Words under 5 letters match whole words only. One-edit typo tolerance on specialty and city. Synonyms: ASM = annual scientific meeting, ski = skiing. On zero results, drop the weakest word and show "No exact match. Showing: …". Apply the same matcher to course search.
- **Done-check.** Unit test over the bundled data: "ASM" top 10 all contain the word ASM or "Annual Scientific Meeting" and AU/NZ rows come first; "APLS Brisbane" returns the APLS course; "emergency sydney" returns SWAN 2027; "RANZCOG ASM" returns both meetings; "cardiolgy" returns Cardiology rows; "ACEM" returns no row matched only inside another word; no query in the table returns an empty page.

### 2. Curator notes are showing to doctors · next · S

- **Problem.** `#/courses/apls`, Fees: "Each 2027 event in the Arlo feed advertises $3,300 … the course text still says $1,920. **Check before showing a nurse price.**" That is a note to us. 35 `feeNote` / `cpdNote` / `sessionNote` strings in `/api/courses` read like this ("Arlo template lists…", "Session rows give the first day only…", "See cpdByCollege"). Courses footer: "RACS courses (EMST, CCrISP, ASSET) not yet listed." Courses list carries a full Resuscitation Council UK quote. Shot: `p-course-apls.png`.
- **Impact.** Looks unfinished. Breaks the voice rule (never explain where data came from).
- **Fix.** Stop rendering `feeNote`, `cpdNote`, `sessionNote`. Show the fee, then the source link. Move the notes to an internal field. Remove the footer sentence and the quote. Add a lint for "feed", "row", "Arlo", "check before", "not yet listed", "see cpdBy" in any rendered course string.
- **Done-check.** `tests/courses.test.js` fails if any rendered course field matches the lint list; APLS Fees reads "Doctors $3,300 · apls.org.au ↗" and nothing else.

### 3. First screen in under 2.5 s · next · M

- **Problem.** Home shows a blank cream page for about 8 s after first paint. The 748 KB conference file is a blocking script, then the app fetches the same list again from `/api/conferences` (712 KB). Nothing is cached between visits.
- **Impact.** Phone-first product, 9 s to content. Airbnb and Spotify show a skeleton in under 1 s.
- **Fix.** Render the shell, search pill and skeleton shelves before data arrives. Load one copy of the data: fetch `/api/conferences` (cache it, ETag, `stale-while-revalidate`), keep the bundle only as the offline fallback loaded on failure. Hash file names and serve static files `immutable`. Ship a slim list payload (id, name, city, country, dates, specialty, status) and fetch the rest per conference.
- **Done-check.** Playwright, cold, 390x844, slow 4G + 4x CPU: h1 visible under 2.5 s, first card under 4 s, transfer under 500 KB, conference list requested once. Second visit: transfer under 50 KB.

### 4. Home and Discover start local · next · M

- **Problem.** Signed out, "Coming up, dates confirmed" on Home is Chicago, Birmingham, Glasgow, Toronto, Bonn. Discover opens on 5,215 rows in date order: 1,823 US, 609 UK, 226 Australian, 42 NZ. Signed in as an Emergency Medicine doctor in Queensland: "Coming up in Emergency Medicine" row 5 onward is ATLS in Glasgow, Dublin, Cambridge and an airway course in Diamond Valley, Canada; "Near school holidays" is the American Pancreatic Association and a congress in Ahmedabad; "Make a trip of it: Food & wine" opens with a German on-call course; CPD → "Upcoming CPD" is Liverpool, Chicago, Birmingham, Glasgow. Shots: `p-home.png`, `d-home.png`, `p-in-home-full.png`, `pd-cpd.png`.
- **Impact.** The product is for AU/NZ doctors and the first screen says otherwise.
- **Fix.** Default region "Australia & NZ" on Home shelves and Discover (signed out: from time zone, else AU). One visible switch: "Australia & NZ · Anywhere". Shelves order: home country, then NZ/AU, then the rest. Signed in: shelves and Upcoming CPD filter to the doctor's specialty. "Near school holidays" uses the doctor's state.
- **Done-check.** Fresh browser, AU time zone: every card in the first Home shelf and the first 12 Discover cards are AU or NZ. "Anywhere" restores today's list. Signed-in EM doctor: no card on Home outside Emergency Medicine except in shelves labelled otherwise.

### 5. Back goes back · next · M

- **Problem.** Open a conference from Discover: the address stays `#/discover`. Press Back (Android back, iOS edge swipe, browser button): Hoggy leaves Discover for the previous page and the search is lost. Steps: Home → Discover → type "ANZCA Annual" → open the card → Back → lands on Home. The sheet's own link is `/conferences/anzca-asm`, a different page.
- **Impact.** The most-used gesture on a phone does the wrong thing. No way to refresh or share the screen you are on.
- **Fix.** Opening a conference pushes `#/conference/<id>`; Back closes the sheet and restores the list, query, filters and scroll position. Same for the filter sheet, search sheet and sign-in. Put query and filters in the hash (`#/discover?q=…&region=…`).
- **Done-check.** Playwright: Discover → search → open → `goBack()` → Discover with the same query, same scroll offset, sheet closed. Reload on `#/conference/anzca-asm` opens that conference.

### 6. Profile follows the doctor · S

- **Problem.** Sign up as Emergency Medicine, Australia, QLD. Home says "CPD 2026 · RACGP · 0 of 50 h". Home city is Sydney, flights search "from SYD", Settings shows "State or region: From home city (NSW)". Signed out, the CPD page also says RACGP.
- **Impact.** A wrong college on the first screen. Doctors notice.
- **Fix.** Map specialty to college at sign-up (EM → ACEM, Anaesthesia → ANZCA, Physician specialties → RACP, Surgery → RACS, GP → RACGP or ACRRM, O&G → RANZCOG, Psychiatry → RANZCP, and so on; NZ GPs → RNZCGP). Map state to capital and airport (QLD → Brisbane, BNE). Signed out: show "CPD · set your college", no body named. One line in the Get started list: "Check college and home airport".
- **Done-check.** Unit test for the map over all 71 specialties. E2E: sign up EM + QLD → Home shows ACEM, flights link contains "from BNE".

### 7. Add CPD entry is broken on phones · S

- **Problem.** `#/cpd` → Add entry at 390 px: the six "Counts toward" boxes sit mid-sheet and the labels run off the right edge ("Cult / safe", "Heal / equi", "Prof"). The list includes "Māori health" and "Te reo Māori" for an Australian doctor. There is no activity type, yet the Medical Board of Australia's CPD rules split hours into educational activities, reviewing performance and measuring outcomes. Shot: `p-cpd-add.png`.
- **Impact.** The CPD log is one of three promises on the landing line and its only form is visibly broken.
- **Fix.** Checkbox rows: box left, full label right, 44 px rows. Show NZ themes only when the country is New Zealand. Add "Type" (Educational / Reviewing performance / Measuring outcomes) for Australia and show the three sub-totals under the dial.
- **Done-check.** At 390 px every label is fully inside the sheet (bounding-box test). AU profile: no Māori themes, Type required. Totals by type add up to the dial.

### 8. Courses out of the conference list · M

- **Problem.** About 627 of 5,215 "conferences" are single course sessions ("CAEP AIME Airway Course (Diamond Valley, 2 Dec 2026)" appears twice, on 2 and 3 Dec; "RCS England ATLS Provider Course (Glasgow…)", "(Cambridge…)"). 1,216 names end in "(City, date)". They fill Home shelves and Discover. The count "5,215 conferences" includes them.
- **Impact.** Repeated near-identical cards push real meetings down and make the headline number look padded.
- **Fix.** Add `kind: conference | course` to rows; fold course-kind rows into the Courses catalogue as sessions of one course; Discover's Conferences tab and Home shelves show `conference` only. Counts say "4,588 conferences · 627 course dates" (computed).
- **Done-check.** Validator: no row with `kind: conference` matches the course-name pattern without an allow-list entry. Discover search "ATLS" shows one course card with a session count, not a card per date.

### 9. Pick real dates · M

- **Problem.** Filters offer 12 month chips with no year, one at a time. The list runs to December 2028, so "Mar" mixes 2027 and 2028. No range, no "next 3 months", no "July school holidays 2027". Typing "March 2027" finds 2 rows. Shot: `p-filters.png`.
- **Impact.** Doctors plan around leave blocks and rosters, not single calendar months.
- **Fix.** "When" becomes: Any time · Next 3 months · Next 6 months · This year · Next year, plus a from/to month-year picker. Chips show the year when it is not the current one. The search box understands "march 2027" and "2027".
- **Done-check.** Selecting Feb 2027 to Apr 2027 returns only rows overlapping that window (unit test). "March 2027" in search equals the Mar 2027 filter.

### 10. Conference page tidy · S

- **Problem.** Phone, any conference: the poster date numeral, coordinates and country stamp are cut off at both edges ("4.93°S", half a "30", half the AU stamp). Below: "Accreditation: check organiser", "CPD: Not confirmed, Check organiser", "Registration (indicative): Check organiser", three rows that say nothing. "No reviews yet" is printed twice. "Covered in: None yet". Shots: `p-conf-top.png`, `p-conf-full.png`.
- **Impact.** The most-viewed page opens on cropped artwork and reads as a list of gaps.
- **Fix.** Fit the plate to the phone width. Hide CPD, fee and accreditation rows when there is no sourced value; one line at the end: "CPD and fees: organiser ↗". One empty reviews line with "Write review". Hide "Covered in" when empty (keep "Suggest a link" under Report).
- **Done-check.** At 390 px the numeral, coordinates and stamp bounding boxes are inside the poster. A row with no CPD, fee or reviews shows the phrase "check organiser" at most once.

### 11. "Official site" opens the event page · S

- **Problem.** ANZCA ASM: "Official site" → `https://www.anzca.edu.au/` although the stored source is the event page (`…/2027-anzca-annual-scientific-meeting-(asm)`). 1,668 upcoming rows have a site root in `url`; all 5,215 have `sourceUrl`.
- **Impact.** The doctor's next step is to register; we drop them on a home page.
- **Fix.** Button uses `sourceUrl` when `url` is a root. Label "Event page".
- **Done-check.** Test: for every row, the button href path is longer than "/" whenever `sourceUrl` has a path.

### 12. More than one result per screen · M

- **Problem.** Phone Discover shows one card per screen; the page is 19,588 px tall for 48 cards. The 4:3 plate carries the date only; specialty is not on the card. Shot: `p-search-anzca.png`.
- **Impact.** Scanning 30 cardiology meetings takes 30 swipes. Airbnb earns its big cards with photos; the plates are decoration.
- **Fix.** Compact row as the phone default for lists: 72 px plate thumbnail, name, dates · city, specialty, status dot. Keep big plates on Home shelves. A list/grid toggle remembers the choice.
- **Done-check.** At 390x844, at least 5 results visible without scrolling after a search; each row shows specialty.

### 13. Trip card: right action, right time · S

- **Problem.** A trip 151 days away has "Mark attended" as its orange primary button. Its receipt checklist already says "Registration Missing · Flights Missing · Accommodation Missing" with "Add reason". On the conference page, after adding one activity, the sticky button turns into a disabled "In trips" with no way to the trip. Shots: `p-trip-full.png`, `p-conf-intrips.png`.
- **Impact.** Reads as nagging and as a dead end.
- **Fix.** Before the start date the primary action is "Book flights" (then "Book hotel", then "Add receipt"); "Mark attended" appears from day one of the event. Checklist rows say "To book" until the event ends, "Missing" after. "In trips" becomes "View trip".
- **Done-check.** E2E with a future trip: no "Missing", no "Mark attended"; "View trip" opens `#/trips` at that trip.

### 14. Ask where they fly from · S

- **Problem.** Every flight link assumes Sydney ("Flights to Adelaide from SYD"), signed out or signed in from Queensland. The trip card pre-fills "SYD".
- **Impact.** Wrong for most doctors; they find out on Google Flights.
- **Fix.** First tap on any flight link asks "Flying from?" (city or airport, suggestions from state), saves it, then opens the link. Item 6 sets it at sign-up.
- **Done-check.** Fresh browser: the first flight tap shows the prompt; the link carries the chosen airport; no "SYD" unless chosen.

### 15. Settings in sections · M

- **Problem.** "You" is one 3,480 px form: 22 fields, one Save button at the very bottom. There is no change password or change email. Shot: `p-in-settings-full.png`.
- **Impact.** Change the theme, forget to scroll to Save, lose it.
- **Fix.** Apple-style grouped rows: Profile, CPD, Travel, Employer, Hospital, Account, Your data. Each opens its own short page and saves on change. Add Change password (current + new). Theme as a three-way control that applies at once.
- **Done-check.** No settings page taller than two phone screens; changing theme applies with no Save; change password works and is tested.

### 16. No browser pop-ups · S

- **Problem.** Delete account uses `confirm()` then `prompt("Password")`, which shows the password in plain text. A wrong or empty password fails with no message. Signing in with guest data on the device uses `confirm()` with "OK: add them… Cancel: remove them".
- **Impact.** Looks like a 2005 website at the moment the doctor is trusting us with deletion.
- **Fix.** Hoggy sheets: "Delete account" with a masked password field, a red "Delete" button and an inline error; "Keep trips from this device?" with "Add to account" and "Remove".
- **Done-check.** `grep -c "confirm(\|prompt(" app.js` is 0. E2E: wrong password shows "Wrong password".

### 17. One number everywhere · S

- **Problem.** Discover's header says "5,241 conferences", then flips to "5,215" a moment later. Home "By the numbers" says 5,241; About says 5,215. Bundled count vs server count.
- **Impact.** A number that changes while you look at it undoes the "numbers speak" idea.
- **Fix.** One source for counts (the server's, cached); render the header after it is known. Falls out of item 3.
- **Done-check.** E2E: the count on Home, Discover and `/about` is identical and never changes after first render.

### 18. Course pages start where the doctor is · S

- **Problem.** APLS, Queensland profile: 74 sessions in date order across all states; the first is waitlisted; the first Queensland one is tenth. Course search "APLS" shows the match, then "Courses matching 'APLS' · 0 courses · No other courses here".
- **Impact.** The doctor wants "next APLS near me with places".
- **Fix.** Default the state filter to the profile's state with a chip "QLD · All states". Sort available before waitlisted within a date. Remove the "0 courses" block when a family already matched.
- **Done-check.** QLD profile on `#/courses/apls`: first session is in QLD and not waitlisted; search "APLS" shows no "0 courses" text.

### 19. English by default · M

- **Problem.** About 564 upcoming conference titles are not in English ("DGAV Kurs: Aktuelle Leberchirurgie", "DSKO I-kursus: Stråleterapi", "69.º Congresso Português de Oftalmologia"). Courses have a language filter that defaults to English; conferences have none.
- **Impact.** An Australian doctor cannot use a German-language liver surgery course, and it sits on Home.
- **Fix.** Add `lang` to conference rows (data team, from the source page). Default filter "English or not stated", as courses do; switch to show all.
- **Done-check.** Validator requires `lang` on rows outside AU, NZ, UK, US, CA, IE. Default Discover shows no row with `lang` other than `en`.

### 20. "Make a trip of it" suggestions that fit · S

- **Problem.** ANZCA ASM, Adelaide, 30 Apr to 4 May: "McLaren Vale harvest season · Feb to Apr · During conference" (it ends as the meeting starts), "Flinders Ranges · 380 km", "Clare Valley Gourmet Week · In May · During conference" (no dates).
- **Impact.** One wrong "During conference" and the doctor stops trusting the label.
- **Fix.** "During conference" only when the stored date range overlaps the conference days; otherwise show the dates. Month-only items say "May, dates to come". Beyond 150 km goes under "Further out" with drive time.
- **Done-check.** Unit test on `lib/trip.js`: no item labelled "During conference" whose range does not overlap; nothing over 150 km in the first list.

### 21. Sign-up saves at once · S

- **Problem.** After "Create account" the app first uploads the default profile (General Practice, Sydney), and sends the chosen specialty and state about 3 s later. Close the tab in that window and the account is a Sydney GP for good. Reproduced: account 1 chose Emergency Medicine, server kept "General Practice".
- **Impact.** Rare, silent, wrong.
- **Fix.** Send specialty, country and state with the first state write (or in the register call).
- **Done-check.** E2E: close the page 500 ms after submit; sign in again; specialty is the one chosen.

### 22. Unknown addresses · S

- **Problem.** `#/anything-unknown` shows whatever page was open before. `/conferences` and `/courses` return "Page not found" although every conference page lives under `/conferences/…`.
- **Impact.** Trimmed or mistyped links land on a 404; search engines get no list page.
- **Fix.** Unknown hash → Home with a "Page not found" toast. Server-render `/conferences` (by specialty, AU/NZ first) and `/courses`, linked from the public header and the sitemap.
- **Done-check.** `/conferences` and `/courses` return 200 with links to at least 50 listings; unknown hash never shows another page's content.

### 23. Bigger tap targets · S

- **Problem.** Phone: "All conferences", "Courses", "Edit target" and source links are 16 px high; "Create account", "How it works" 24 px; the Conferences/Courses switch, Wallet tabs and most buttons 36 px.
- **Impact.** Apple's own bar is 44 pt. Mis-taps on the first screen.
- **Fix.** 44 px minimum hit area on phones (padding, not bigger type).
- **Done-check.** Playwright at 390 px: no visible link or button in `#main` under 44 px high on Home, Discover, Trips, CPD.

### 24. Shorter forms · M

- **Problem.** Add receipt is 16 fields in one sheet (ABN, GST, "Says Tax invoice", rate, nights, personal portion, reason, note). Add certificate is a native select of 298 courses with no search. Password fields have no "Show".
- **Impact.** The manual path is the only path on live (Snap reading is off), and it is long.
- **Fix.** Receipt: Vendor, Amount, Date, Category, Trip, then "More" for the rest; show tax fields only when currency is AUD and nights only for Accommodation. Certificate: type-ahead with the six life-support courses first. Add a Show toggle to passwords.
- **Done-check.** Add receipt shows at most 6 fields before "More". Typing "apl" in Add certificate lists APLS first.

### 25. CPD page for the doctor's country · S

- **Problem.** An Australian doctor's CPD page carries a long "New Zealand requirements" section (15 colleges). A new account's Home has five empty tiles ($0.00, 0, 0).
- **Impact.** Scrolling past another country's rules; a first screen of zeros.
- **Fix.** Show the requirements block for the profile's country only (link "Other countries"). Hide money tiles until there is a receipt; Get started covers the empty state.
- **Done-check.** AU profile: no "New Zealand requirements" on `#/cpd`. New account Home: no tile showing 0 or $0.00.

## Needs Angus (money or accounts; not ranked above)

| Gap seen on live | Needs |
|---|---|
| No "Forgot password", no email verification; certificate reminders "In-app only. No email yet" | Outbound email provider and sender domain (D3) |
| Receipts → "Email import · Coming soon" | `hoggy.app` domain and inbound mail (D5) |
| Snap receipt saves the photo unread | Anthropic key set in production (D9) |
| Privacy and Terms headed "Draft · review by a lawyer before launch" | Legal review |
| "You book with Google Flights and Booking.com" (links only, no booking, no prices) | Affiliate or partner accounts (D4) |
| Site lives on `hoggy.vercel.app` | Domain purchase |

## Already good (keep)

- 0 console errors, 0 axe violations, no sideways scroll anywhere.
- Dark mode is complete. Plates, date status dots and the source quote on a conference read well.
- 404 page, About, public conference and course pages work without an account.
- Delete account works and really deletes.
