# Itinerary review, round 12: slice 6 (Share)

Internal. PM review under Angus's delegation. 5 Dec 2026. Branch `feature/itinerary` at 6a96d8b. Spec: `docs/pm/itinerary-spec.md`. Engineer's note: `docs/pm/itinerary-build-r12.md`.

**Verdict: pass with fixes.**

The link itself is sound. I could not guess it, tell a revoked link from an unknown one, or find a private field on the page. Every Gate 5.4 row passes under my own probes but two, and those two are narrow:

- **Content with defaults.** An account named `Dr Exampleson` shares as `Exampleson’s trip`: the surname shows with `Full name` off.
- **Options.** `Hotel address` off still gives the hotel's coordinates in the map links when the booking has them, and it also strips the address of a dinner venue.

Two faults are about the page, not privacy: a typed dinner loses its title on the shared page, and the page is thin for a screen reader.

**Slice 6 does not go live until fixes 1 to 8 are in.** They need no PM round: each has a test, and a green `npm test` is the acceptance. **Slice 7 (offline) may start then.**

**The calendar-app check needs a person with a phone, and it does not block go-live** (decision 1).

## How this was checked

- Read `lib/itinerary-share.js`, the `/t/` route in `server.js` and the owner API.
- Ran one probe against a live local server, as five doctors and a visitor with no session (`/var/tmp/pm-probes/share.js`). The trip held ten bookings seeded with 22 values that must never show.
- Opened the shared page in a browser at 390×844 light, 390×844 dark with script off, and 1280×900.
- Printed the shared page and the owner's trip page to A4 PDF, and read both, with the engineer's PDF.
- Ran the suites, the browser journeys and the a11y run.
- **Not done:**
  - Import into Apple Calendar or Google Calendar. I cannot run either (decision 1).
  - A real screen reader. I stepped through the page's headings, list items and links as one would, from the page's own structure.
  - axe on the shared page in my own browser: the page's CSP blocks an injected script, which is as it should be. The engineer's journey runs axe on it with the CSP bypassed, and it passes.

### Runs (at 6a96d8b)

```
NO_PROXY=localhost,127.0.0.1 npm test   (seven score gates)
# tests 239
# pass 237
# fail 0
exit 0

node tests/run-pg.js   (throwaway Postgres 16, port 5434; stopped and deleted afterwards)
# tests 226
# pass 225
# fail 0
exit 0

node tests/e2e/itinerary-trip.js
phone 390x844 light: trip page passed, console errors 0, axe serious/critical 0
desktop 1280x900 light: trip page passed, console errors 0, axe serious/critical 0
phone-dark 390x844 dark: trip page passed, console errors 0, axe serious/critical 0
desktop-dark 1280x900 dark: trip page passed, console errors 0, axe serious/critical 0
itinerary-trip: pass

node tests/e2e/a11y.js            PASS: 0 serious/critical
node tests/e2e/snap-flow.js       passed, console errors: 0
node tests/e2e/hospital-flow.js   passed, console errors: 0
node tests/e2e/mail-hidden.js     mail-hidden: pass
node tests/e2e/courses-flow.js    ok; no outside requests
```

The hostile gate was still running when I wrote this. This slice changes none of the reader files (`lib/mime.js`, `lib/itinerary-read.js`, `lib/clinical.js`, `lib/itinerary-worker.js`: no diff since slice 5), so I do not hold the note for it.

## 1. Gate 5.4

| Check | Result | Evidence |
|---|---|---|
| Token | **Pass** | 24 URL-safe characters (144 bits). The stored row holds a 64-character hash and not the token. The server log does not hold it, and has no line for `/t/` at all |
| Unknown, revoked, expired | **Pass** | Byte-identical body and headers for: unknown, too short, too long, trailing slash, `.ICS`, `.json`, a case-flipped token, a percent-encoded token, bare `/t/`, the token as a query, unknown `.ics`, revoked, revoked `.ics`, and expired (expiry set in the database). Revoke took effect on the next request |
| Enumeration: 60 a minute per network | **Pass** | The 61st guess from one network got 429. The real link from that network then got 429 too; from another network, 200. A made-up first hop in `X-Forwarded-For` did not escape the limit |
| A 404 costs what a hit does | **Pass** | Median of 25 requests each: live page 82.2 ms, unknown 82.1 ms, revoked 81.7 ms, expired 82.0 ms |
| Indexing | **Pass** | `X-Robots-Tag: noindex, nofollow` on the page, the calendar, the 404 and the 429; the meta tag on the page. `Disallow: /t/` is tested in the suite |
| Caching and leakage | **Pass** | `private, no-store`; `Referrer-Policy: no-referrer`; the site's CSP; `nosniff`; `X-Frame-Options: DENY`. No `Set-Cookie`. In a browser the page made two requests, itself and `/styles.css`, and set no cookie. It renders with script off |
| Third-party requests | **Pass** | No `<script>`, `<img>`, `<form>` or `<iframe>`. The only outside URLs are map links to google.com and maps.apple.com, each with `rel="noopener noreferrer"` and a new tab. No link leads into the app |
| Content with defaults | **Fail in one case** | None of the 22 seeded values is in the page: surname, email, forwarding address, three booking references, the agent's and the registration's references, seat, passenger line, note, phone, room, the hidden item, the item in review with its reference and airport, the trip id, the share id, an item id, and the `Personal` chip. The failure is the name rule: fix 3 |
| Options: each changes only its own field | **Fail in two cases** | `Booking references` on: only the three `Ref` lines appear, on the page and in the calendar. `Full name` on: only the heading and title change. `Hotel address` off: fixes 4 and 5 |
| Ownership | **Pass** | Another doctor lists 0 links, gets 404 revoking mine, and 404 sharing my trip id. Signed out: 401. Junk options are ignored, and an expiry in 2099 is cut to 400 days |
| A link opened with another doctor's session cookie | **Pass** | Same bytes as with no cookie, and as with the owner's. The route does not read cookies |
| Account deletion | **Pass** | 200, then the same 404 as an unknown link |
| The doctor removes the trip | **Pass** | The link gives 404 |
| Escaping | **Pass** | A hotel named `<script>alert(1)</script> Hotel <img src=x onerror=alert(2)>` and an address starting `"><svg onload=…` show as text on the page and in the PDF. No dialog fired; no console error |
| Expiry | **Pass** | The default landed 14 days after the conference's last day (19 Feb gives 5 Mar). An expired link gives 404 and leaves the owner's list |

## 2. What fails

### A. The name (Gate 5.4, content)

| Account name | Heading with `Full name` off |
|---|---|
| `Dr Sam Exampleson` | `Sam’s trip`. Right |
| `Dr Exampleson` | **`Exampleson’s trip`.** The surname |
| `Exampleson, Sam` | **`Exampleson,’s trip`.** The surname, and a stray comma |
| `S. Exampleson` | `S.’s trip` |
| `<img src=x onerror=1> Sam` | `&lt;img’s trip`. Safe, and nonsense |

The rule takes the first word after any title. Doctors often give a title and a surname.

### B. `Hotel address` off (Gate 5.4, options)

- **Coordinates still go out.** A stay that has a latitude and longitude keeps them in the map links: `destination=-27.4659,153.0262`. That is the hotel's exact position with the address switched off. Typed bookings rarely carry coordinates, so few doctors would hit this, but the option then does not do what it says.
- **It does more than its name.** It also removes the address of a typed dinner venue (`Aria, 1 Eagle St…` became `Aria`). The option is called `Hotel address`.

### C. The shared page is not the trip page (S7)

- **A typed dinner or transfer loses its title.** `Dinner with Jo` at `Gerard’s Bistro`, 7:00 pm, shows on the trip page as `7:00 pm AEST · Dinner with Jo`. On the shared page it is `7:00 pm AEST Gerard's Bistro →`: no title, and an arrow to nowhere. It is the same in the PDF.
- **An arrival the day before will print `+-1`.** The shared page writes `+` in front of the day difference whatever its sign. I read this in the code (`rowHtml` in `lib/itinerary-share.js`); the trip page fixed the same thing in round 3.

### D. A screen reader gets less than the eye does (Gate 5.6)

Stepping through headings, list items and links:

```
[h1] Sam’s trip
[link] Add to calendar
[h2] Tue 16 Feb
[item] 7:05 am AEDT Sydney SYD → 7:35 am AEST Brisbane BNE Qantas QF504 · 1 h 30 min
[item] Brisbane −1 h
[item] Brisbane → Sofitel Brisbane Central Google Maps · Apple Maps
[item] Check in · Sofitel Brisbane Central 249 Turbot St, Brisbane City QLD 4000 3 nights
[h2] Wed 17 Feb Day 1 of 3
```

- The structure is right: one `main`, `lang="en-AU"`, one `h1`, a labelled list, a heading per day.
- The arrow between two places is a bare `→`. The trip page says "to" for it.
- Every map link is named `Google Maps` or `Apple Maps`, with nothing to say where it goes.
- `+1` on an overnight arrival is a bare number.

### E. Print

**The A4 PDF passes.** I read the engineer's file and printed my own, harder trip.
- Two clean pages. Day headings, ruled rows, the two-line header.
- No navigation and no buttons; `Add to calendar` is gone.
- No row is cut by a page break.
- Hostile names print as text.

Two smaller things:
- **Whole days are kept together**, so a page can end with a third of it blank, and the owner's trip page put one short day alone on page 2. A long trip will waste paper. Rows must not split; days may.
- **The owner's trip page prints `Add venue`**, a control, under each conference day.

### F. Smaller points

- **Calendar UIDs are the bookings' internal ids** (`UID:8b0f6d16…@hoggy`). They unlock nothing, since every item route checks the owner. They are still internal ids in a public file.
- **`New link` on a second device turns the old link off** and the sheet does not say so: "This link was made on another device. Make a new one to copy it here."
- **First-load size needs measuring.** `app.js` is 106.5 KB gzipped against 99.7 KB at round 8, and other work (the improve rounds) landed in the same file. Since the slice 1 baseline the first load has grown 43.6 KB in all, against the itinerary's budget of 40 KB. I cannot split the itinerary's share from the rest by reading sizes.

## 3. Decisions

| # | Point | Decision |
|---|---|---|
| 1 | **Calendar import on a real phone** | **It waits for a person, and it does not block go-live.** The file is plain: flights as UTC instants, stays and conference days as all-day entries with the end day exclusive, and it reads back correctly through our own reader. The risk left is how each app draws it, which only a phone shows. Angus can do it on 5 Dec (steps in section 5). The done-check line stays open until then. If either app shows a wrong time, that becomes the first fix |
| 2 | The link is shown once, and only on the device that made it | **Accepted.** That is what "only the hash is stored" costs. The sheet must say that a new link ends the old one (fix 8) |
| 3 | Cancelled bookings are left off the shared page | **Accepted.** A partner reading a struck-through flight as live is the worse mistake. Spec S7 changes to say so |
| 4 | Typed events are shared | **Accepted.** They are the doctor's own words, and `Hide from shared link` covers them |
| 5 | `Hotel address` | **It covers the hotel only**: its street address and its coordinates. Venue addresses stay; they are public places |
| 6 | The name with `Full name` off | **When Hoggy cannot tell which word is the first name, the page says `Trip`.** Showing nothing beats showing a surname |
| 7 | `Updated` does not move when the conference's own dates change | **Accepted** |
| 8 | 60 requests a minute per network, so a whole hospital behind one address shares the allowance | **Accepted.** A shared page is opened a few times, not sixty |

## 4. Required fixes

Each needs a test.

1. **The shared page shows a typed dinner, transfer or other entry as the trip page does:** time, title, then the place. No arrow without a destination. Test: `Dinner with Jo` shows by name on the page and in the PDF.
2. **An arrival on the day before shows `−1`** (U+2212), never `+-1`. Test: AKL 10:00 to RAR 15:55 the day before.
3. **The surname never shows with `Full name` off.**
   - A title and one word (`Dr Exampleson`): the page says `Trip`.
   - `Surname, Given`: the given name.
   - A first word that is an initial, or holds anything but letters, hyphens and apostrophes: `Trip`.
   - Test: the five names in 2A.
4. **`Hotel address` off removes the stay's coordinates** from the map links and the calendar, as well as its street address. Test: no `-27.4659` on the page.
5. **`Hotel address` off leaves venue addresses alone.** Test: `Aria, 1 Eagle St…` stays.
6. **Words for a screen reader:**
   - a visually hidden "to" for each arrow;
   - each map link named for its route, for example `Directions from Brisbane Airport to Sofitel Brisbane Central in Google Maps`;
   - `+1` read as "arrives the next day".
7. **Print:** a page may break between rows inside a day, never inside a row. `Add venue` does not print.
8. **Small things:**
   - calendar UIDs are a hash, stable for each booking, not the internal id;
   - the second-device line ends: `The old link will stop working.`
9. **Measure the itinerary's own first-load cost** (build with and without it), and report the figure against the 40 KB budget.
10. **A round note**, with the result of Angus's calendar check when he has done it.

## 5. The calendar check, for Angus

About five minutes, on an iPhone with a Google account signed in.

1. Open a trip with a flight and a stay. Tap `Share`, then `Create link`.
2. Open the link in Safari. Tap `Add to calendar`. Add every event to the iPhone calendar.
3. Check three things:
   - the flight shows at its printed local times when the phone is on Sydney time (for SYD 7:05 am to BNE 7:35 am AEST, the calendar shows 7:05 am to 8:35 am Sydney time);
   - the stay runs from the check-in day to the check-out day as an all-day entry;
   - the conference shows on each of its days.
4. In Google Calendar on a computer, import the same file (Settings, Import and export). Check the same three things.
5. Send a screenshot of each calendar.

## 6. Where slice 6 stands

| Done-check line | State |
|---|---|
| Every row of 5.4 passes | Two rows fail in narrow cases: fixes 3, 4 and 5 |
| Printed A4 PDF checked by eye | **Pass**, with fix 7 for paper |
| `.ics` imports into Apple Calendar and Google Calendar with correct times (screenshots) | **Open**, waiting for a person (decision 1) |

**Go-live:** after fixes 1 to 8, on a green `npm test`. **Slice 7:** may start then.

Recommended reviewer: Angus, on his return.
