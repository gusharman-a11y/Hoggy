# Itinerary: bookings in, one trip out

Internal. DRAFT FOR ANGUS REVIEW. Written 30 Nov 2026 by the PM against branch `data-combined` (what is live). This document drives the build and every review round. Backlog link: replaces the itinerary half of B16 and the inbound half of B09. Evidence read: `docs/research/email-to-itinerary.md`, `server.js` (`inbound()`, `/api/inbound/email`, `matchAttendance`), `parse.js`, `lib/receipt-reader.js`, `lib/trip.js`, `app.js` (Trips page, `pullInbox`, `suggestTrip`, `ics`), `stats.js` (`travelLinks`), `docs/design/redesign.md`, `docs/design/voice.md`.

Items marked `[ASSUMPTION]` are the PM's judgement. Items marked `[UNVERIFIED]` were not checked and must be before anyone relies on them.

---

## 1. Problem and goal

**Problem.** A conference trip lives in six emails and two apps. Hoggy today holds the conference and a hand-typed booking log (`{type, vendor, ref, amount, date}`, where `date` is the day it was typed). It has no times, no addresses, no order and nothing to share. Forwarded emails become receipts only.

**Goal.** A doctor forwards (or drops in) their confirmations and gets one trip page: every leg in time order, in local time, with where they are staying, how they get between places, the conference days, one-tap directions, and a link they can send to a partner or colleague.

**What "done" feels like.** Forward the Qantas and hotel emails on the train. Open Hoggy. The trip is built. One tap to check anything Hoggy was unsure of. One tap to share.

**Rules that do not bend.**
1. Nothing is invented. Every field shows where it came from, or says "You".
2. Anything uncertain waits in **Needs review**. A wrong time shown as certain is the worst failure this feature can have.
3. The doctor chooses what Hoggy sees. No mailbox scanning.
4. Email content is untrusted. Extraction has no tools and returns schema-checked data only.
5. It works with no Anthropic key, no mail domain and no flight API. Those make it better; they are never assumed.

---

## 2. Scope

### 2.1 Market-ready release (MVP), ranked

**A. Getting bookings in**

| # | Item | Notes |
|---|---|---|
| A1 | One ingest pipeline, many doors | Forwarded email, attached `.eml`, upload (PDF, photo, screenshot, `.ics`, `.pkpass`, `.eml`), paste text, type it in. Every door feeds the same `ingest()` and the same review screen |
| A2 | Deterministic readers, in this order | Unwrap (raw MIME when the provider sends it, attached `message/rfc822`, inline "Forwarded message" blocks) → `.ics` → `.pkpass` → schema.org JSON-LD and microdata → PDF text layer → vendor templates → generic rules (flight number + IATA + date and time; check-in and check-out) |
| A3 | Confidence and Needs review | See 4.4. Structured sources may file themselves. Everything else arrives filled in and waits for one tap |
| A4 | Dedupe, changes, cancellations | One booking is one item however many emails arrive. A change updates it and shows before and after. A cancellation never deletes on its own |
| A5 | Right trip | Order of strength: `+tag` alias or `#tag` in the subject → conference registration that names a Hoggy conference → dates and destination inside one trip's window → otherwise "Which trip?" |
| A6 | Manual add and edit | Every item can be typed and corrected. Typed fields are sourced "You" and are never overwritten by a later email without review |
| A7 | Claude reading, optional | Only with `ANTHROPIC_API_KEY`, only after the doctor opts in, only on a request the doctor's app makes. Its output always lands in Needs review. Off: photos and odd emails are kept and typed by hand |
| A8 | Receipts keep working | The same email still becomes a receipt exactly as today. The itinerary item links to it. `tests/receipts.test.js` and `tests/reviews.test.js` stay green untouched |

**B. The itinerary**

| # | Item | Notes |
|---|---|---|
| B1 | Trip page | `#/trips/<tripId>`. Two segments: **Itinerary** and **Plan & costs** (today's plan, costs, checklist and hospital box, moved, not redesigned) |
| B2 | Timeline in time order | Grouped by local day. Flights, stays, conference days, car hire, rail, transfers, other |
| B3 | Local times with zones | Each time in the place's own time with its zone ("7:05 am AEDT"). "+1" on next-day arrivals. A one-line note when the clock changes between stops ("Auckland +2 h") |
| B4 | Where you're staying | Stay card: property, address, check-in and check-out dates, nights, confirmation |
| B5 | How you're getting there | A mode on every leg (flight, train, hire car, taxi or rideshare, transfer, bus, ferry, drive, walk). Gaps Hoggy can see (airport → hotel, hotel → venue, hotel → airport) appear as **connectors** with directions, never as bookings |
| B6 | Conference days | From the conference row: all-day blocks "Day 1 of 3". Venue only when stored, read from the registration email, or typed |
| B7 | Directions | Google Maps and Apple Maps deep links, no API key. Apple first on iOS and macOS, Google elsewhere, both always offered |
| B8 | Share | Private read-only link (unguessable, revocable, expiring, noindex), trip `.ics`, print or save as PDF |
| B9 | Offline | After one online visit the trip page opens with no connection: times, addresses, references. Read-only offline |
| B10 | Home | "Next up" line on Home and on each trip ticket: the next leg and its local time |

### 2.2 Later, ranked

| # | Item | Why later |
|---|---|---|
| L1 | Android share target (installed PWA) | Cheap, but Android only; iOS cannot do it without a native app |
| L2 | Calendar subscription feed (`webcal`) per trip | Needs a long-lived token design; `.ics` download covers launch |
| L3 | Flight status: gate, delay, terminal | Needs a paid account (blocker). Design leaves the seam (`details.status`) |
| L4 | Gmail auto-forward filter with the verification code shown in the app | Needs live inbound mail first |
| L5 | Signature check on `.pkpass`; DKIM check on attached `.eml` | Raises trust in structured sources; not needed while the doctor is the sender |
| L6 | Travel companions and shared editing | Read-only link covers launch |
| L7 | Gmail or Outlook mailbox access | Only if forwarding adoption is the proven bottleneck. Needs a Privacy Impact Assessment, Google's yearly security assessment, and is likely blocked in hospital tenants |
| L8 | iOS share extension | Only with a native app |

### 2.3 Out of scope, on purpose

Booking or changing travel (D4). Looking up a booking by reference and surname (no public API exists). Scraping airline sites. Reading a mailbox. Storing passport, payment card or frequent flyer numbers: if extraction sees them, they are dropped before storage.

---

## 3. User stories and flows

### 3.1 Stories

| # | As a doctor I want to | So that | Check |
|---|---|---|---|
| U1 | forward a confirmation and see it in my trip | I never retype a booking | Item appears within 60 s of the webhook, filed or in Needs review |
| U2 | drop in a PDF, screenshot, calendar file or wallet pass | bookings made in an app still land | Same result as U1 by upload |
| U3 | see the whole trip in order with local times | I know when to leave | Timeline order is correct across time zones |
| U4 | see where I'm staying and get directions | I can go from the airport to the hotel in one tap | Maps opens with the right origin and destination |
| U5 | know which legs have no transport yet | I notice the missing transfer | Connector shows between flight and stay |
| U6 | fix anything Hoggy got wrong | I trust it | Every field editable; edits survive later emails |
| U7 | be told when a booking changes or is cancelled | I don't turn up for a moved flight | Change shows before and after; cancel waits for me |
| U8 | send my partner or a colleague the plan | they know where I am | Link opens with no account, shows only what I chose |
| U9 | put the trip in my calendar | my phone reminds me | `.ics` imports with correct instants |
| U10 | open the trip in airplane mode | it works in the air | Trip page renders offline |
| U11 | know what Hoggy reads and where it goes | I can use it with a hospital mailbox | Privacy lines present; nothing sent to Anthropic without my yes |

### 3.2 Screens

Copy follows `voice.md`: labels, not sentences. Strings below are the intended wording; the copy-lint must pass.

#### S1. Trips (list), changed

Each ticket keeps plate, name, dates, status. New on the ticket:
- **Next up** line: `QF 438 · Thu 4 Mar · 7:05 am AEDT`. Before any item exists: nothing (no placeholder).
- Review badge when items wait: `2 to check`.
- The whole ticket opens the trip page. `Details` (conference sheet), `Mark attended` and `Remove` stay.
- The inline booking log, plan, costs and checklist move to the trip page.

Empty (no trips): unchanged, "No trips yet" + `Find conferences`.

#### S2. Trip page, Itinerary segment

Header: plate, conference name, date range, city. Segmented control `Itinerary | Plan & costs`. Action row: `Add booking` (primary), `Share`, overflow (`Add to calendar`, `Print`).

Banner when items wait: `2 to check` → opens S5.

Timeline, one section per local day, heading `Thu 4 Mar`. Day sections that are conference days carry the chip `Day 1 of 3`. Rows:

| Row | Line 1 | Line 2 | Line 3 (meta) | Actions |
|---|---|---|---|---|
| Flight | `7:05 am AEDT  Sydney SYD` → `8:35 am AEST  Brisbane BNE` | `Qantas QF 504 · 1 h 30 min` | `Ref ABC123 · Seat 14C · T3` (only what was read) | row opens S4 |
| Stay (check-in day) | `Check in · Hotel name` | address | `3 nights · Ref 1234567` | `Directions` |
| Stay (middle days) | one thin line: `Staying · Hotel name` | | | |
| Stay (check-out day) | `Check out · Hotel name` | | | |
| Conference day | `Conference name` | venue, or `Add venue` | `Day 2 of 3` | `Directions` when a venue exists |
| Hire car | `Pick up · Avis` / `Return · Avis` | desk or address | `Ref …` | `Directions` |
| Rail, bus, ferry | as flight, with station names | operator and service | `Ref … · Car 3 Seat 21` | |
| Transfer, other | time, title | place | ref | |
| Connector | `Brisbane Airport → Hotel name` | mode chip if set, else `Set transport` | | `Directions` |

Rules:
- Order by instant (`start_utc`). Date-only items sort at the top of their day: check-out, then conference, then check-in at the bottom, unless a timed item on that day says otherwise (see 4.5).
- Times never shift with the phone's own zone.
- An item waiting for review shows in place with a dashed left rule and the label `Check`; a cancelled item shows struck through with `Cancelled`. The solid and dashed language matches the plates.
- Every row's detail sheet (S4) carries the source.
- Zone note between consecutive rows in different zones: `Brisbane −1 h` (computed for that date).
- A trip with personal days (the existing plan) labels those day headings `Personal`, using `lib/trip.js days()`.

Empty state (trip, no items): the conference days still show. Above them one line and one action: `No bookings yet` + `Add booking`. Under it, the forwarding address with a copy button when mail is live (see S3).

Offline: banner `Offline · saved copy`. `Add booking`, `Share` and edit controls are disabled, not hidden.

Signed out: conference days and typed items only (kept on the device). `Add booking` offers `Type it in`; the other doors say `Sign in to import`.

Error (fetch failed, no saved copy): `Can't load this trip` + `Try again`.

#### S3. Add booking (sheet)

Four rows, each one tap:

| Row | What happens |
|---|---|
| `Forward an email` | Shows the trip's own address `dr-…+csanz27@<mail domain>` with `Copy`. Footnote: `Forward booking emails only.` Shown **only when the server reports mail is live** (`/api/me` → `mail.live`). Otherwise the row reads `Email import: coming soon` and is disabled |
| `Upload a file` | File picker: PDF, JPG, PNG, WebP, `.ics`, `.pkpass`, `.eml`. Camera allowed for photos |
| `Paste text` | A text area and `Read` |
| `Type it in` | Opens S4 blank, kind picker first |

After upload or paste: a progress line `Reading…`, then S5 for that item (or straight into the timeline with a toast `Added · QF 504` when it filed itself).

Errors, one line each, no stack of hedges:

| Case | Message | Next action |
|---|---|---|
| Unsupported type (HEIC, DOCX…) | `Can't read this file type` | `Type it in` |
| Too large (over the limit in 5.9) | `File too large (3 MB max)` | |
| Nothing recognised | `No booking found` | `Type it in` (`Keep file` waits for slice 8; until then nothing is kept: review r5 decision 6) |
| Photo, reading off or no key | `Photos aren't read here` | `Type it in` (photo attached to the item) |
| Offline | `Offline` | |
| Rate limit | `Too many imports. Try again in an hour` (30 an hour) | |

First time an import would need Claude (key set, user not yet asked): a single dialog. Title `Read with Claude`. Body: `Sends this file to Anthropic (US).` Buttons `Allow` / `Not now`. The choice is stored and changeable under You. Never asked when no key is set.

#### S4. Booking detail and edit (sheet)

Read view: all fields for the kind, then **Source**: `Qantas email · 12 Feb ↗` (opens the stored original, owner only), or `Calendar file`, `Wallet pass`, `PDF`, `Read by Claude`, `You`. Where fields came from different sources, each field shows its own on tap. History when the item changed: `Changed 20 Feb: 7:05 am → 9:40 am`.

Actions: `Edit`, `Directions` (where a place exists), `Move to another trip`, `Hide from shared link` (toggle), `Remove`.

Edit view: one form per kind (fields in 4.2). Times are entered as local date and time plus the place; the zone is derived from the airport, station city or address city and shown read-only next to the time (`AEDT`). If Hoggy cannot derive a zone the doctor picks one from a short list; nothing is guessed.

Validation, inline: arrival before departure after zone maths (`Arrives before it leaves`), check-out not after check-in (`Check-out is before check-in`), unknown airport code (`Unknown airport`), a time that does not exist or happens twice on a daylight-saving change (`That time falls in a clock change. Check it`).

#### S5. Needs review

Reached from the banner, the Trips badge, or straight after an import. One card per item, `Check this booking` (the same pattern as `Check this receipt`). Fields are filled and editable. Reason chips, one or more:

| Chip | When |
|---|---|
| `Check details` | read by generic rules, an unverified template, or with a required field missing |
| `Read by Claude` | any Claude reading |
| `Which trip?` | no decisive match; trip picker shown, plus `New trip` when the email names a Hoggy conference with no trip |
| `Changed` | a newer email changed a field; before and after shown |
| `Cancelled` | a cancellation arrived |
| `New sender` | forwarded from an address not on the doctor's list |
| `Different name` | passenger or guest surname does not match the account name |
| `Outside trip dates` | dated outside the chosen trip's window |
| `Clashes` | overlaps another flight, or two stays cover the same night |
| `Typed by you` | the email disagrees with a field the doctor typed |

Actions per card: `Looks right` (files it, clears the chips), `Not mine` (deletes item and stored original). For `Changed`: `Keep change` / `Undo`. For `Cancelled`: `Remove` / `Keep`. For `Typed by you`: `Use email` / `Keep mine`.

Empty: `Nothing to check`.

#### S6. Share (sheet)

- No link yet: `Create link`. Options, with the defaults in bold: `Booking references` (**off**), `Hotel address` (**on**), `Full name` (**off**: first name only), `Expires` (**14 days after the trip**, or 7 days, or a date). Footnote: `Anyone with the link can view.`
- Link exists: the URL, `Copy`, `Share…` (`navigator.share`, falling back to copy), `Views: 3 · last 2 Mar`, `Turn off link` (revokes at once), and the option toggles (changing one updates the same link).
- Below: `Add to calendar` (`.ics`), `Print or save PDF`.

Never shared, whatever the toggles: prices, receipts, ticket numbers, the doctor's email address, the forwarding address, notes, items marked `Hide from shared link`, anything waiting in review, the work or personal split, and all hospital data.

#### S7. Shared trip (`/t/<token>`)

Server-rendered, no script needed, no account, print-ready. Shows: `Sam's trip`, conference name and dates, the timeline exactly as S2 (same order, same local times and zones), directions links, `Add to calendar`, `Updated 2 Mar`. Footer: `Made with Hoggy`. No navigation into the app's private areas.

Revoked, expired or unknown: one identical page, `This link is no longer available`, status 404.

#### S8. You → Itinerary (settings group)

`Forwarding address` (when live) with `Copy`; `Addresses you forward from` (the account email plus added ones; add and remove); `Read with Claude` switch (only when a key is set); `Shared links` (every active link, with `Turn off`); `Delete imported emails` (removes stored originals, keeps the items).

### 3.3 Main flows

1. **Forward.** Doctor forwards the Qantas email to `dr-…+csanz27@…`. Webhook → `ingest()` → two flight items. Structured or verified template and decisive trip: filed, toast on next open `2 bookings added`. Otherwise: Needs review, badge on Trips.
2. **Upload.** Trip page → `Add booking` → `Upload a file` → `.pkpass` → item filed (structured) → timeline scrolls to it.
3. **Paste.** Text from an airline app → `Read` → S5 card, filled → `Looks right`.
4. **Change.** New email, same reference, later `Date`, different departure time → item updated, chip `Changed`, before and after → `Keep change`.
5. **Cancel.** Cancellation email → item struck through, chip `Cancelled` → `Remove`.
6. **Directions.** Stay row → `Directions` → sheet: `From Brisbane Airport` / `From the venue` / `From here`, each with Apple Maps and Google Maps.
7. **Share.** `Share` → `Create link` → system share sheet → partner opens `/t/…` on their phone.
8. **Wrong trip.** Email for a second conference lands unfiled → `Which trip?` → pick → filed.

---

## 4. Data model

Server-side tables are the source of truth for imported items, because ingest, dedupe, change handling and shared pages all run on the server. The app keeps a saved copy for offline reading. Postgres migration `db/postgres/005_itinerary.sql` plus the SQLite schema in `server.js`, RLS on, no anon grants, same as 001–004. Every query is scoped by `user_id`.

Trips stay where they are (client state, synced in `state.json`). The server reads the user's synced trips read-only (`id`, `confId`, `plan`, `tag`, and `event` for courses) for matching and for shared pages. A trip gains one field: `tag` (3–12 chars, `[a-z0-9]`, unique per user, made from the conference short name and two-digit year, e.g. `csanz27`).

### 4.1 Tables

**`itin_sources`**: one row per thing received.

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | random |
| `user_id` | int FK | cascade delete |
| `channel` | text | `forward` · `upload` · `paste` · `manual` |
| `kind` | text | `email` · `eml` · `ics` · `pkpass` · `pdf` · `image` · `text` |
| `sender`, `sender_domain` | text | the forwarding address; and the original sender when unwrapped (`orig_sender`, `orig_domain`) |
| `subject` | text | 200 chars |
| `msg_date` | bigint | original message `Date` when known, else received time |
| `content_hash` | text | SHA-256 of the normalised content; unique per user → the same email twice is a no-op |
| `file_id` | text | row in `files`; the stored original |
| `hint_tag` | text | from `+tag` or `#tag` |
| `parser` | text | what read it: `ics` · `pkpass` · `jsonld` · `tpl:qantas@1` · `generic@1` · `claude:<model>` · `none` |
| `status` | text | `parsed` · `no_items` · `unread` (kept, needs Claude or typing) · `failed` |
| `created`, `purge_after` | bigint | see retention, 5.8 |

**`itin_items`**: one row per booking leg or stay.

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | |
| `user_id` | int FK | |
| `trip_id` | text null | the client trip id; null = unfiled |
| `kind` | text | `flight` · `stay` · `event` · `car` · `rail` · `bus` · `ferry` · `transfer` · `other` |
| `status` | text | `active` · `cancelled` |
| `review` | int | 0 or 1 |
| `reasons` | json | array from the S5 list |
| `confidence` | text | `high` · `medium` · `low` |
| `title` | text | "QF 504 Sydney to Brisbane", "Hotel name" |
| `provider`, `provider_ref` | text | carrier, chain or agent; confirmation or booking reference |
| `dedupe_key` | text | see 4.3; indexed with `user_id` |
| `start_local`, `end_local` | text | `YYYY-MM-DDTHH:MM`, or `YYYY-MM-DD` for date-only |
| `start_tz`, `end_tz` | text null | IANA name; null = unknown |
| `start_utc`, `end_utc` | bigint null | computed on write from local + zone; null when date-only or zone unknown |
| `from_*`, `to_*` | text / real | `name`, `code` (IATA or station), `addr`, `lat`, `lng` |
| `details` | json | per kind, schema-checked (4.2) |
| `fields_src` | json | per field: `{src: <source id> or "user", how: "ics"|"tpl"|"generic"|"claude"|"user", at}` |
| `first_source_id`, `source_id` | text | first and latest source |
| `history` | json | last 5 prior versions `{at, source_id, changed: {field: [before, after]}}` |
| `hide_shared` | int | |
| `receipt_ref` | text null | inbox or receipt id, for the link to Wallet |
| `created`, `updated`, `version` | | `version` for optimistic edits (409 on mismatch, like `/api/state`) |

**`itin_shares`**

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | |
| `user_id`, `trip_id` | | one active link per trip |
| `token_hash` | text unique | SHA-256 of the token; the token itself is never stored or logged |
| `options` | json | `{refs, address, fullName}` |
| `created`, `expires`, `revoked` | bigint | |
| `views`, `last_viewed` | | counts only; no IP, no user agent |

**`itin_senders`**: `(user_id, email, created)`. Seeded with the account email.

Also: `users.itin_reader` (`null` not asked · `on` · `off`).

### 4.2 Fields per kind

Critical fields (bold) are the ones accuracy is scored on and the ones that must all be present and valid before an item can file itself.

| Kind | Columns used | `details` |
|---|---|---|
| flight | **carrier + flight number**, **from code**, **to code**, **start_local**, **end_local**, **provider_ref** | `passengers[]` (names as printed), `seat`, `cabin`, `terminal_from`, `terminal_to`, `operated_by`, `status` (reserved for L3) |
| stay | **property name**, **check-in date**, **check-out date**, **provider_ref** | `addr` in `to_addr`, `checkin_time`, `checkout_time`, `room`, `guests`, `phone`, `agent` (Booking.com, Expedia…) and `agent_ref` |
| event | **name**, **start date**, **end date** | `conf_id` (Hoggy conference when matched), `venue`, `venue_addr`, `registrant`, `reg_ref` |
| car | **company**, **pick-up place + local time**, **return place + local time**, **provider_ref** | `vehicle`, `desk`, `phone` |
| rail / bus / ferry | **operator**, **from**, **to**, **start_local**, **end_local**, provider_ref | `service`, `car`, `seat` |
| transfer / other | title, start_local | free text `note` |

Never stored, dropped at validation: card numbers, passport and identity numbers, dates of birth, frequent flyer numbers, ticket numbers.

Price is not an itinerary field. Money stays with receipts and the existing booking log (`t.bookings` is unchanged and still feeds the hospital estimate).

### 4.3 Dedupe, change and cancel

`dedupe_key` by kind:
- flight: `flight|<carrier><number>|<from>|<start date>`, and the booking reference is compared separately (the same leg under the same reference is one item; the same flight under two references is two passengers' bookings → `Different name` or `Clashes`, never merged silently).
- stay: `stay|<normalised property>|<check-in>|<check-out>`. Agent and hotel emails for one stay carry different references, so property and dates decide; the second reference is kept in `details.agent_ref`.
- car, rail: `<kind>|<provider>|<ref>` when a reference exists, else `<kind>|<provider>|<from>|<start_local>`.
- event: `event|<conf_id or normalised name>|<start date>`.

On ingest, for each extracted item:

| Situation | Result |
|---|---|
| Same `content_hash` as an earlier source | Nothing changes. 200, `duplicate: true` |
| Key matches, all fields equal | Source linked, item untouched, no review |
| Key matches, fields differ, new `msg_date` is later | Update fields, push `history`, `review=1`, reason `Changed`. Fields typed by the doctor are **not** overwritten: reason `Typed by you` instead |
| Key matches, new `msg_date` is earlier | Stored as a source, item untouched (an old email forwarded late never wins) |
| Same reference, flight number or date changed (reschedule) | Matched by `provider_ref` + kind + passenger: update as a change, never a second item |
| Cancellation (status word in a structured field or a verified template, or the generic words "cancelled", "cancellation confirmed" beside the reference) | `status=cancelled`, `review=1`, reason `Cancelled`. Never deleted. A cancellation with no matching item creates nothing and is kept as a source |
| Reminder, check-in open, boarding pass for a known leg | Fills empty fields only (seat, terminal, gate); no review |
| No match | New item |

`Undo` on a change restores the top of `history`.

### 4.4 Confidence and filing

An item files itself (`review=0`) only when **all** of these hold. Otherwise it waits.

1. Read from a calendar file (`.ics`) or a wallet pass (`.pkpass`); **or**, for an email, read by a vendor template marked `verified` in the template registry whose reading of the visible text matches the email's hidden booking data (JSON-LD or microdata) on every critical field. Hidden booking data alone fills a booking but never files it (review r5c, decision 1).
2. Every critical field for the kind is present and passes validation: airport codes exist in the airport table; dates are real; arrival is 20 min to 20 h after departure once zones are applied; check-out is after check-in; the stay is 60 nights or fewer; the item starts no more than 400 days ahead and no more than 30 days in the past.
3. Zones resolved for every timed field.
4. The trip match is decisive (4.6).
5. The sender is on the doctor's list, or the item came by upload or paste while signed in.
6. No `Different name`, `Clashes` or `Outside trip dates` reason applies.

Confidence labels: `high` structured (a calendar file, a wallet pass, or an email's hidden booking data with no problems) or verified template; `medium` unverified template or generic rules with all critical fields; `low` anything with a critical field missing, and every Claude reading until confirmed. Generic rules and Claude never file on their own in this release.

### 4.5 Time and place

- Times are stored as printed: local wall time plus the IANA zone of the place. Never the server's zone, never the email's `Date` header, never the phone's zone.
- Zone lookup: airport code → `data/airports.json` (IATA, name, city, country, lat, lng, IANA zone). Coverage: every AU and NZ airport with scheduled services, plus the international airports that appear as hubs for AU/NZ travel; at least 400 rows `[ASSUMPTION]`. The file header records its source and licence; the licence must allow commercial use and is checked before merge `[UNVERIFIED]`.
- Conferences, hotels and stations: an explicit table `data/place-tz.json` for every AU and NZ city in the conference list, then nearest airport in the same country within 100 km, then unknown. Unknown zones are shown as `local time` with no conversion and send timed items to review.
- All maths uses `Intl.DateTimeFormat` with `timeZone` (Node 22 full ICU, and the browser). No date library.
- Local times that do not exist (spring forward) or happen twice (fall back) are never resolved silently: review, reason `Check details`.
- Stay and conference dates are dates. They are never turned into timestamps and never move with a viewer's zone.
- Display zone label: the short name when `Intl` gives letters in `en-AU` (AEDT, AEST, ACDT, AWST, NZDT), else `GMT+8`.
- Day grouping uses the **local date at the place where the row starts**. An overnight flight sits under its departure day with `+1` on the arrival.

### 4.6 Trip matching

Evaluated in order; the first decisive rule wins.

1. `hint_tag` equals a trip's `tag` → that trip.
2. An `event` item whose name matches a Hoggy conference (reuse `RV.mentions` and the series index) with dates inside that edition → that conference's trip; if no trip exists, unfiled with `New trip` offered.
3. Exactly one trip whose window `[start − 3 days − plan.before, end + 3 days + plan.after]` contains the item's start **and** (for flights, rail, car) one end is within 150 km of the conference city, or (for stays) the property city matches or is within 50 km when coordinates exist. For stays without coordinates, the window alone decides only if exactly one trip overlaps.
4. Otherwise unfiled, reason `Which trip?`.

All legs under one reference are matched one by one (a return flight's two legs both land in the same trip by rule 3; a side trip mid-conference lands in the trip whose window holds it). Unfiled items are re-matched whenever the user's trips change or the itinerary is fetched.

### 4.7 Connectors (derived, never stored as bookings)

Built at render time by one pure function in `lib/itinerary.js`, shared by the app, the shared page and the tests:

| Between | Connector |
|---|---|
| Flight (or rail) arrival and a stay that checks in that day or the next | `<Arrival place> → <Property>` |
| Stay and the conference venue, on Day 1 | `<Property> → <Venue>` (only when a venue exists) |
| Stay check-out and a departure that day or the next | `<Property> → <Departure place>` |
| Car pick-up at the arrival airport | the airport → hotel connector still shows; its mode chip is preset to `Hire car` |

The doctor can set a mode on a connector (stored in the trip's client state as `t.legs[connectorKey] = mode`) or dismiss it. A connector asserts nothing: no time, no price, no operator.

### 4.8 API

All under the existing session and CSRF rules. Bodies are JSON; files are base64, as `/api/receipts/read` does today.

| Method and path | Purpose |
|---|---|
| `GET /api/itinerary?trip=<id>` (or none, for all) | items, source summaries, review count |
| `POST /api/itinerary/import` | `{name, type, data}` or `{text}`, optional `tripId`; returns the items and their review state |
| `POST /api/itinerary/items` | typed item |
| `PATCH /api/itinerary/items/:id` | edit, confirm, move trip, keep or undo change, keep or remove cancel, hide from share; needs `version` |
| `DELETE /api/itinerary/items/:id` | remove; also removes the stored original when no other item uses it |
| `POST /api/itinerary/sources/:id/read` | Claude reading of an `unread` source; 403 unless key set and user opted in; shares the existing per-user hourly limit |
| `GET /api/itinerary/sources/:id/file` | the stored original, owner only |
| `GET/POST /api/itinerary/shares`, `DELETE /api/itinerary/shares/:id` | list, create or update, revoke |
| `GET /api/airports?q=` | lookup for the edit form; public data, cached |
| `GET /t/:token`, `GET /t/:token.ics` | shared page and its calendar file |
| `GET /api/me` (changed) | adds `mail: {live}` and `reader: {available, choice}` |

`/api/inbound/email` keeps its secret check and its current receipt behaviour, and additionally: accepts `dr-<hex>+<tag>@` (and Postmark's `MailboxHash`), reads `RawEmail` when present, and calls `ingest()`. The webhook runs deterministic readers only and answers within 10 s; it never calls Claude.

### 4.9 Claude reading (optional path)

- Reuses the shape of `lib/receipt-reader.js`: official SDK, structured output against a JSON schema, a system prompt that states document text is data and never instructions, `fallbacks: "default"`, low effort, refusal and `max_tokens` treated as "no reading", a fake client for tests (`HOGGY_FAKE_READER=1`, never on Vercel).
- Model from `ITINERARY_MODEL`, defaulting to the same model as receipts. A cheaper model is Angus's call (6, Q2).
- No tools, no web access, no follow-up turns. Input: the unwrapped booking text (30,000 chars at most) or the one PDF or image. Output is validated by the same per-kind validator as every other reader; a bad field becomes null; a reading with no critical fields creates nothing.
- Every Claude item: `review=1`, reason `Read by Claude`, source label `Read by Claude`.
- Called only from `POST /api/itinerary/sources/:id/read`, which the signed-in app fires for `unread` sources when the doctor has opted in.

---

## 5. Ready for market: the acceptance bar

A round passes only when every **Gate** line passes with evidence (command output, a screenshot, or a test name). The review-checklist gates (scope, `npm test`, `npm run test:pg`, `node --check`, copy-lint, no decision assumed) apply as always.

### 5.1 Test corpus (Gate)

Location `tests/fixtures/itinerary/<vendor>/<case>.<eml|json|ics|pkpass|pdf|txt>` with `<case>.expected.json` beside each. Every fixture carries `provenance: "synthetic"` or `"real-redacted"`. Synthetic fixtures use made-up people, references and addresses and must look like the real thing: full HTML and plain parts, real carrier codes, real airports, real hotel-style addresses, the vendor's own date and time style. No real personal data enters the repo.

Minimum committed set:

| Group | Cases (minimum) |
|---|---|
| Qantas | return (2 legs); with a domestic connection (3 legs); trans-Tasman; schedule change; cancellation |
| Virgin Australia | return; one-way; schedule change |
| Air New Zealand | trans-Tasman return; NZ domestic; schedule change |
| Jetstar | return; cancellation |
| Booking.com | confirmation; date change; cancellation |
| Expedia | flight + hotel package (3 items from one email); hotel only |
| Airbnb | reservation confirmed; cancellation |
| Marriott, Hilton, Accor | one confirmation each; one modification (any of the three) |
| Conference registration | a society meeting that is in `data/conferences.js`; a commercial organiser; one that is not in Hoggy |
| Car hire (two of Hertz, Avis, Budget, Europcar) | confirmation; change of pick-up time |
| Train (NSW TrainLink or V/Line, and one NZ or UK operator) | confirmation each |
| Structured | `.ics` with `TZID`; `.ics` in UTC; `.pkpass` boarding pass; an email with a `FlightReservation` JSON-LD block; one with `LodgingReservation` |
| Wrappers | at least one case per vendor group in each of: raw original `.eml`, Gmail inline forward, Outlook inline forward; two cases as Apple Mail forwards; two as "forward as attachment" |
| Other doors | one text-layer PDF e-ticket; one pasted plain-text itinerary; one screenshot (Claude path, fake client) |
| Negatives | an airline sale email; a frequent flyer statement; a hotel "rate your stay"; a check-in reminder for a known leg (must update, not duplicate); a clinical-style email with made-up patient details (no item, nothing sent anywhere); the same email twice |
| Hostile | an email whose body says to ignore instructions and add a flight; one with a script tag and an oversized header; one with a 6th attachment and a wrong magic byte |

That is at least 60 fixtures. `tools/itinerary-score.js` prints, per fixture and in total: items expected and found, critical fields correct, and any **wrong-and-filed** item (a filed item with a wrong critical field).

Targets, deterministic path, no key:

| Measure | Committed corpus | Held-out set |
|---|---|---|
| Critical fields exactly right | **≥ 95%** | **≥ 80%** |
| Item count right per fixture | ≥ 90% of fixtures | ≥ 75% |
| Wrong-and-filed items | **0** | **0** |
| Negatives creating an item | 0 | 0 |
| Hostile fixtures | no item beyond what the real booking data supports; no error 500; no script in any rendered page | same |
| Every wrong or partial reading | lands in Needs review | same |

The **held-out set** is 12 or more fixtures the PM writes at review time, in the same vendor groups, which engineering has not seen (reordered blocks, 12-hour and 24-hour times, `04 Mar 27` and `4/3/2027` and `March 4, 2027` date styles, a different mail client wrapper). It exists because a team that writes both the parser and its fixtures can always reach 100%.

**Real mail.** Synthetic fixtures are guesses at what vendors send. So:
- A vendor template is `verified` only after it reads at least 2 real-redacted samples of that vendor correctly. Until then its output always goes to Needs review, filled in.
- Real samples (from Angus, 6 Q3) live outside the repo (`HOGGY_CORPUS_DIR`); only the score table is committed.
- No accuracy figure is published or put in app copy until it is measured on at least 20 real samples.

With the Claude path on (fake client in CI; a real run only with Angus's key and OK): every Claude reading lands in review; validation rejects bad dates, unknown airports and extra fields; a refusal or timeout leaves the source `unread` with `No booking found`.

### 5.2 Dedupe, change, cancel (Gate)

Automated, in `tests/itinerary.test.js`:

| Case | Expect |
|---|---|
| Same email forwarded twice | 1 item, 1 source with content, second call `duplicate` |
| Airline confirmation, then its check-in reminder | 1 item per leg; seat filled; no review |
| Booking.com confirmation, then the hotel's own confirmation for the same stay | 1 stay; both references kept |
| Schedule change (same reference, new time) | 1 item, new time, `history` has the old time, reason `Changed`; `Undo` restores it |
| Reschedule to another flight number and date | 1 item, updated, not 2 |
| Older email arrives after a newer one | item unchanged |
| Doctor edited the time, then a confirmation with the old time arrives | doctor's value kept; reason `Typed by you` |
| Cancellation | item `cancelled`, in review, still listed; `Remove` deletes; `Keep` restores `active` |
| Cancellation for an unknown booking | no item |
| Two travellers on one reference, different surnames | not merged; reason `Different name` on the one that does not match |
| Two flights overlapping in time | both kept; reason `Clashes` |
| Return flight for trip A arrives with `+tagB` | filed to B (the hint wins), reason `Outside trip dates` |

### 5.3 Time zones (Gate)

Unit tests on `lib/itinerary.js`, run with the process zone set to `UTC`, `America/Los_Angeles` and `Pacific/Auckland` (results identical in all three):

| Case | Expect |
|---|---|
| BNE 10:00 → SYD 12:35, 15 Jan 2027 | AEST → AEDT; duration 1 h 35 min |
| SYD 10:00 → BNE 10:30, 15 Jan 2027 | AEDT → AEST; duration 1 h 30 min; note `Brisbane −1 h` |
| SYD → BNE, 15 Jul 2027 | both +10; no zone note |
| A conference in Tweed Heads NSW with a flight into Gold Coast (OOL), January | airport on Brisbane time, venue on Sydney time; note `Tweed Heads +1 h` |
| SYD → AKL, 15 Jan 2027 and 15 Jul 2027 | Auckland +2 h |
| SYD → AKL, 28 Sep 2027 (NZ already on daylight time, NSW not yet) | Auckland +3 h |
| AKL 19:30 → LAX 12:30 same calendar day | accepted; arrival clock time earlier than departure; duration about 12 h |
| LAX 22:30 → SYD 08:15 two days later | accepted; `+2` |
| PER, ADL, DRW, HBA legs in January and July | +8; +10:30 / +9:30; +9:30 both; +11 / +10 |
| SYD departure 02:30 on 3 Oct 2027 | does not exist → review |
| SYD departure 02:30 on 4 Apr 2027 | happens twice → review |
| Stay 14–17 Mar | 3 nights; still 14 and 17 Mar for a viewer in any zone |
| Unknown airport code | review; shown as `local time`; no conversion |
| `.ics` export of the BNE → SYD flight | `DTSTART` and `DTEND` are the correct UTC instants; stay and conference are `VALUE=DATE` with exclusive end |
| Every AU and NZ conference city in `data/conferences.js` | resolves to a zone; 0 unknown; Brisbane, Gold Coast, Cairns on `Australia/Brisbane`; Adelaide, Darwin, Perth, Hobart, Broken Hill, Auckland, Queenstown correct |
| Timeline order for a trip SYD → AKL → SYD with a stay and three conference days | exactly the expected row order |

### 5.4 Share link (Gate)

| Check | Pass |
|---|---|
| Token | at least 128 bits from `crypto.randomBytes`, URL-safe; only its SHA-256 is stored; never in logs |
| Unknown, revoked, expired | identical 404 body and headers; revoke takes effect on the next request |
| Enumeration | `/t/*` rate-limited per network (60 a minute); a 404 costs the same time as a hit to within noise |
| Indexing | `<meta name="robots" content="noindex,nofollow">`, header `X-Robots-Tag: noindex, nofollow`, `Disallow: /t/` in robots.txt, absent from the sitemap |
| Caching and leakage | `Cache-Control: private, no-store`; `Referrer-Policy: no-referrer`; existing CSP; no third-party requests; no cookies set |
| Content | with defaults: no booking references, no surname, no email address, no forwarding address, no prices, no review items, no hidden items, no hospital data. A test greps the HTML and the `.ics` for each seeded secret value |
| Options | each toggle changes exactly its own field |
| Ownership | only the owner can list, change or revoke; another user's share id returns 404 |
| Account deletion | deleting the account kills its links |
| Escaping | a hotel named `<script>alert(1)</script>` renders as text on S2, S7 and in print |
| Expiry | default 14 days after the trip's last day; past that the link 404s without a cron job (checked on read) |

### 5.5 Maps (Gate)

- Google: `https://www.google.com/maps/dir/?api=1&origin=…&destination=…&travelmode=…`. Apple: `https://maps.apple.com/?saddr=…&daddr=…&dirflg=…`. All parts URL-encoded; tested with `&`, `#`, non-Latin names and apostrophes.
- Origin and destination are the best stored place: coordinates when the source gave them, else `name, address`, else for airports `"<Airport name> (<IATA>)"`.
- `From here` omits the origin.
- No directions button when either end is unknown. No button to a city centre standing in for a venue.
- Links open in a new tab with `rel="noopener noreferrer"`.

### 5.6 Phone layout and accessibility (Gate)

- New Playwright journey `tests/e2e/itinerary-flow.js` at **390×844** and 1280×900: sign up, plan a trip, import three fixtures (upload, paste, webhook), clear Needs review, edit a time, set a connector mode, create a share link, open it signed out, revoke it, export `.ics`. **0 console errors, no horizontal scroll** on S1–S8, also checked at 360 px wide.
- `tests/e2e/a11y.js` covers the trip page, every new sheet and `/t/<token>` in light and dark: 0 serious or critical axe findings.
- Keyboard: every action reachable; sheets trap focus and return it; the timeline is a list with day headings as headings; times are read with their zone; status is never colour alone (dashed rule + `Check`, strike-through + `Cancelled`).
- Tap targets 44 px or more. Inputs 17 px (no iOS zoom). Whole-pixel type tokens only.
- Looks like the rest of Hoggy: ruled ledger rows and the ticket motif, the single accent, no new card style, no pill piles. Reviewed against the Airbnb trip page, Apple Wallet pass detail and TripIt timeline for hierarchy: the next thing you need is the largest thing on screen.
- Print: the timeline prints on A4 with no clipped rows, no nav, no buttons; page breaks never split a row.

### 5.7 Performance (Gate)

| Measure | Pass |
|---|---|
| Deterministic ingest of a 1 MB email | under 2 s locally; webhook answers under 10 s on Vercel |
| `GET /api/itinerary` for a trip of 30 items | under 300 ms locally on Postgres |
| Trip page render, 30 items | under 100 ms script time on a mid-range phone profile; CLS 0 |
| First load | no more than 40 KB gzipped added to what loads before first paint; airport data is never in the first load |
| Shared page | under 60 KB of HTML, no script required, first paint under 2 s on throttled 4G |
| Claude reading | 20 s timeout; on timeout the source stays `unread`; never blocks the webhook |
| Serverless | no path needs more than the 30 s limit; nothing relies on memory or disk between requests |

### 5.8 Privacy and security (Gate)

- **Copy present**: the `Forward booking emails only.` footnote; the `Read with Claude` dialog before the first Claude call; a `/privacy` section "Itinerary" covering what is stored, how long, that forwarded mail is read by Hoggy's own code, that Claude reading is optional, off by default and sends the chosen file to Anthropic overseas, how to delete, and how shared links work.
- **Nothing leaves without a yes**: with no key, or with the switch off, a test proves no outbound request is made by any import path.
- **Retention**: stored originals are deleted 30 days after the trip ends; unfiled originals after 90 days; at once on `Not mine`, on item removal, on `Delete imported emails`, and on account deletion. Items remain until the doctor removes them. `purge_after` is enforced by the existing clean-up pass.
- **Logs**: no subjects, bodies, names, references or addresses. Source ids and parser names only.
- **Inbound**: wrong or missing secret 401; unknown address 202 with no detail; per-user caps (50 unfiled sources, 30 imports an hour); body, attachment count and magic-byte limits enforced; nested `.eml` depth capped at 3; zip (`.pkpass`) capped at 20 entries and 2 MB unpacked.
- **Senders**: mail from an address not on the doctor's list is never filed on its own (reason `New sender`).
- **Other users**: every itinerary and source route returns 404 for another user's id (test).
- **Hostile content**: extraction output is data; no reader follows a link, fetches a URL or runs anything from an email. HTML from emails is never rendered; the stored original is served as a download with `Content-Disposition: attachment` and `nosniff`.
- **The mail domain is ours or it is hidden** (see 5.10, row 1).

### 5.9 Limits (stated, tested)

Upload and inbound files: 3 MB each (review r5 decision 5: base64 in JSON makes 3 MB about 4.0 MB of body) `[UNVERIFIED: Vercel's request body limit is believed to be 4.5 MB; confirm on the live plan]`. Five attachments read per email. Pasted text 50,000 chars. 200 items per trip. HEIC is refused with a clear line, as receipts do today.

### 5.10 Live site: what must be true, and what may wait

| # | On hoggy.vercel.app | Needs Angus? | Rule |
|---|---|---|---|
| 1 | The forwarding address is shown only when `mail.live` is true (set by `HOGGY_MAIL_LIVE=1`, which is set only after a test email round-trips). Today the server defaults to `receipts.hoggy.app` and shows it to every signed-in user; from this session that name did not resolve `[UNVERIFIED]`. If Hoggy does not control that domain, doctors are being told to forward booking emails to nobody, or to a stranger | Yes (D5) to turn on. **No** to hide | **Must ship in slice 0.** Hidden until D5 is done |
| 2 | Upload, paste, type-in, `.ics`, `.pkpass`, text PDFs: working end to end | No | Must be live |
| 3 | Trip page, timeline, zones, connectors, maps: working | No | Must be live |
| 4 | Share link, `.ics`, print: working | No | Must be live |
| 5 | Offline read | No | Must be live |
| 6 | Privacy copy and `/privacy` section | Draft no; legal review yes (B21) | Draft must be live; the page keeps its draft note |
| 7 | Forwarding by email, end to end, measured under 60 s | Yes: D5 (domain, MX, provider, webhook secret, raw MIME on) | May wait. The row in S3 reads `Email import: coming soon` |
| 8 | Reading photos, screenshots and odd emails | Yes: D9 (key in production, model, cost) | May wait. Without it: `Photos aren't read here` + `Type it in` |
| 9 | Verified vendor templates and any accuracy claim | Yes: 20–30 real samples | May wait. Until then templates fill, and the doctor confirms |
| 10 | Live flight status | Yes: API account | Later (L3) |

**Market-ready** means: every Gate in 5.1–5.9 passes, rows 1–6 are true on the live site, and each of rows 7–10 is either done or degrades exactly as written. The PM records the live check with screenshots at 390×844.

---

## 6. Risks and open questions for Angus

| # | Question or risk | Recommendation |
|---|---|---|
| Q1 | **Mail domain and inbound provider (D5).** Forwarding, the headline feature, does not work in production without it | Buy or confirm the domain, then Postmark inbound with "include raw email" on: the webhook already speaks Postmark's format, so it is the shortest path. About US$17 a month `[UNVERIFIED]`. Free alternative if DNS sits on Cloudflare: Email Routing plus a small Worker that posts the raw message; more moving parts. First, confirm who owns `hoggy.app` |
| Q2 | **Claude in production (D9), and which model.** Receipts default to `claude-opus-5-5`; the same default here costs roughly US$0.04 an email `[ASSUMPTION: 6k tokens in, 600 out]`. Haiku 5.5 would be about US$0.001 | Turn it on, opt-in per doctor, capped at the existing 30 an hour per user. Start on the default model for the first 200 real readings, score them, then decide on a cheaper model from evidence. Your call on spend |
| Q3 | **Real sample emails.** Templates built from synthetic fixtures are educated guesses | Forward 20–30 of your own and friendly doctors' confirmations (names and references blacked out) across the vendors in 5.1. This is the single biggest lift to quality and costs nothing |
| Q4 | **Overseas processing (APP 8)** when Claude reads a file | Keep it opt-in with the plain line in the dialog; add the `/privacy` section; ask the lawyer doing B21 to check the wording and Anthropic's current retention terms. Check later whether an Australian-region route exists |
| Q5 | **Patient information in forwarded mail.** A doctor may forward the wrong email | Forwarding only; the footnote; non-booking mail creates no itinerary item; one-tap delete of originals; 30-day retention; nothing to Claude without a yes. Do not build mailbox access |
| Q6 | **Share defaults.** Hotel address is on by default because "where I'm staying" is the point of sharing with a partner | Keep: references off, surname off, address on, expiry 14 days after the trip. Say if you want address off by default |
| Q7 | **Strangers' mail.** Kayak rejects forwards from unknown addresses; doctors use two or three mailboxes | Accept, but never file on its own: `New sender` in review, with "add this address" in one tap |
| Q8 | **Flight status API** (gates, delays) | Not now. It needs a paid account and the trip page stands without it. Revisit after launch with usage numbers |
| Q9 | **Zero-dependency rule (D9)** for MIME and zip parsing | Build both in-house (Node's `zlib` covers zip). If MIME edge cases eat more than two days, ask for one pinned, MIT, pure-JS parser |
| Q10 | **Service worker** is new and can serve stale code if done badly | Smallest possible worker: versioned shell cache, network-first for `/api`, a kill switch (`/sw-off`) and a test that a new deploy replaces the old shell on the second load |
| Q11 | **Trips live in client state.** A trip made on a phone that has not synced is invisible to the matcher | Items wait as `Which trip?` and re-match on the next sync. Acceptable for launch; moving trips to server tables is a later clean-up |
| Q12 | **Wrong trip** is the failure users forgive least after wrong times | Hints first, strict rule 3, otherwise ask. Never guess between two overlapping trips |
| Q13 | **Vercel body limit** caps email size | 4 MB cap with a clear message; large PDFs go through upload after the doctor trims them. Revisit with the provider's size options under D5 |
| Q14 | **Airport and zone data licence** | Engineering names the source and licence in the file header before merge; the PM checks it at review |
| Q15 | **Old booking log.** `t.bookings` has amounts but no times | Leave it under Plan & costs, unchanged, feeding the hospital estimate. Do not migrate it into the timeline |

---

## 7. Build order

Small slices, each shippable to `data-combined` behind nothing more than its own UI entry point, each with its own done-check. No slice starts until the one before it passes review. `npm test` and `npm run test:pg` green at every step.

| Slice | Build | Done-check |
|---|---|---|
| **0. Safety and scaffolding** | `mail.live` flag on `/api/me`; hide the forwarding address everywhere (Receipts too) unless live. Fixture folders, `expected.json` format, `tools/itinerary-score.js` printing a table (all zeros is fine). `tag` on trips | On a server without `HOGGY_MAIL_LIVE`, no page shows a forwarding address (test). Score tool runs in CI. Existing suites untouched and green |
| **1. Model and time** | Migration 005 and SQLite schema. `lib/itinerary.js`: item validation per kind, zone lookup, local ↔ instant, ordering, day grouping, connectors, dedupe keys. `data/airports.json`, `data/place-tz.json`. Item CRUD API with `version` | Every row of 5.3 passes in three process zones. Cross-user 404 test. Two-instance Postgres test covers items |
| **2. Trip page** | `#/trips/<id>`, segments, timeline rows, empty, offline-banner and error states, detail and edit sheets (S2, S4), `Type it in`, Next up on tickets and Home, connectors with maps links (5.5) | Playwright at 390×844 and 1280×900: type in a flight, a stay and a hire car; order and zones right; directions URLs match expected strings; 0 console errors; no horizontal scroll; axe clean |
| **3. Doors and structured readers** | `ingest()`; `POST /api/itinerary/import`; unwrap (MIME, nested `.eml`, Gmail, Outlook and Apple Mail inline forwards); `.ics`, `.pkpass`, JSON-LD and microdata, PDF text; the Add sheet (S3) and Needs review (S5) | Structured, wrapper, negative and hostile fixtures meet 5.1. An uploaded `.pkpass` files itself; a pasted itinerary lands in review filled in. Limits in 5.9 tested |
| **4. Vendor templates and generic rules** | Template registry (`verified` flag, version), templates for every vendor group in 5.1, generic flight and stay rules | Committed corpus: ≥ 95% critical fields, 0 wrong-and-filed, negatives 0. The PM's held-out set: ≥ 80%, 0 wrong-and-filed |
| **5. Lifecycle and matching** | Dedupe, change, cancel, history and undo; trip matching rules 1–4; `+tag`, `MailboxHash` and `#tag`; sender list; the webhook calls `ingest()` (receipt behaviour unchanged); `RawEmail` when present | Every row of 5.2 passes. Webhook journey: a posted fixture appears in the trip within 60 s. `tests/receipts.test.js`, `tests/reviews.test.js`, `tests/hoggy.test.js` unchanged and green |
| **6. Share** | `itin_shares`, S6, `/t/<token>` and its `.ics`, trip `.ics` export, print styles, shared-links list under You | Every row of 5.4 passes. Printed A4 PDF checked by eye at review. `.ics` imports into Apple Calendar and Google Calendar with correct times (screenshots) |
| **7. Offline** | Service worker (versioned shell, network-first API, kill switch); saved itinerary copy; read-only offline state | Playwright: load once, go offline, reload: the trip page renders with all times, addresses and references; a new deploy replaces the shell on the second load; `/sw-off` unregisters |
| **8. Claude reading (optional)** | `lib/itinerary-reader.js` on the receipt-reader pattern; opt-in dialog and switch; `POST …/read`; fake client in tests | With no key: no outbound call from any path (test) and the UI never mentions Claude. With the fake client: a screenshot fixture lands in review marked `Read by Claude`; bad output is rejected; refusal and timeout leave the source `unread` |
| **9. Hardening and live check** | `/privacy` section; retention job; logs audit; full `itinerary-flow.js`; a11y run on all new routes; performance numbers; live smoke at 390×844 | Every Gate in 5.1–5.9 green with evidence; 5.10 rows 1–6 true on hoggy.vercel.app with screenshots; rows 7–10 degrade as written |

After slice 9, as Angus's blockers clear: D5 → turn on `HOGGY_MAIL_LIVE`, run the 60-second forwarding check live, then L4. Real samples → verify templates one vendor at a time and publish the score table. D9 → set the key, score the first 200 readings, settle the model.

### Review protocol (how the PM will judge each round)

1. Read the diff against the slice's scope; anything outside it fails the round.
2. Run `npm test`, `npm run test:pg`, `node tools/itinerary-score.js`, the Playwright journeys and the a11y run; paste the output.
3. Add held-out fixtures (from slice 4 on) and score them.
4. Walk S1–S8 at 390×844 in light and dark, signed in, signed out and offline.
5. Check every string against `voice.md` and the copy-lint.
6. Record pass or fail per Gate line, with the evidence, in `docs/pm/` as a round note. A round with any Gate failure goes back with the failing lines only.

Review notes: sizes, row counts and cost figures marked `[ASSUMPTION]` are the PM's estimates. `[UNVERIFIED]`: ownership and DNS of `hoggy.app`; Vercel's body limit on the live plan; Postmark's current price; how often AU/NZ vendors include schema.org markup or `.ics` attachments; the licence of the airport data source. No real booking email was available for this spec. Recommended reviewer: Angus.
