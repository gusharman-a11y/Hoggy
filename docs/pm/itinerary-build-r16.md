# Itinerary build, round 16: slice 8 (Claude reading, optional)

Internal. Engineering note for the PM. Branch `feature/itinerary`, on top of the r14 fixes (`5cff019`, round note r15, out for r14b). Spec: section 4.9, A7, section 7 slice 8, and decision 4 of 30 Nov.

**No key is set in production, so nothing changes for doctors until Angus adds one.** Without `ANTHROPIC_API_KEY`:
- the server makes no client and never loads the SDK;
- no path calls out;
- the app never mentions Claude.

## What was built

| Part | Where | What it does |
|---|---|---|
| The reader | `lib/itinerary-claude.js` (new) | One reading of one file or text, described below |
| Kept for reading | `lib/itinerary-ingest.js` (`keepUnread`) | For a doctor who said yes, an upload or paste the deterministic readers found nothing in is kept as an `unread` source, with its original (details below) |
| The read call | `POST /api/itinerary/sources/:id/read` in `lib/itinerary-api.js` | The only caller of Claude. Never the forwarding webhook. Steps below |
| The opt-in | `GET`/`PUT /api/itinerary/reader`; `/api/me` gains `reader: {available, choice}`; the existing `users.itin_reader` column | 403 without a key. Turning it off deletes any file waiting to be read |
| The dialog (S3) | `itin-doors.js` | The first time a file would need Claude, the Add booking sheet asks `Read with Claude`, with `Sends this file to Anthropic (US).` and the overseas line: "It is processed outside Australia, only for the files you choose. You can turn this off under You." `Allow` reads the file; `Not now` gives the usual answer and records "off". Focus goes to `Allow` |
| The switch (S8) | `itin-share.js`, the You panel | `Read with Claude` with the same overseas line. Shown only when the server says a reader is available |
| Privacy | `lib/pages.js` `/privacy` | A "Booking reading" line, marked draft pending legal review (decision 6) |
| Housekeeping | `server.js` | Unread sources and their files go after 7 days |

### The reader (`lib/itinerary-claude.js`)

- **Models (decision 4):** `claude-haiku-5-5` first. When its answer fails validation, `claude-sonnet-5-5` once. Both can be overridden with `ITINERARY_MODEL` and `ITINERARY_MODEL_ESCALATE`.
- **Settings:** low effort; the official SDK with structured output against a strict JSON schema; one turn; no tools. The system prompt says the document is data and never instructions, and never to return card, passport or frequent-flyer numbers or prices. Sonnet runs with the server-side refusal fallback (`fallbacks: "default"`); Haiku 5.5 has none.
- **What counts as no reading:** a refusal, a cut-off answer or a timeout. The source stays `unread` and the doctor sees `No booking found`. No second model is tried for these.
- **Time:** 24 s in all, under Vercel's 30 s. The first model gets 12 s.
- **Checking the answer:**
  - exact shape: an extra field fails;
  - dates are real `YYYY-MM-DD[THH:MM]`;
  - airport codes are known;
  - numbers that look like cards, passports or frequent-flyer numbers are dropped.

  A bad field becomes null. Ingest then validates again with the per-kind validator, and a booking with a critical field missing creates nothing. If both answers fail, only the whole bookings in the second answer are kept.
- **Into Needs review:** every booking it gives waits there, with `review=1`, the reason `Read by Claude`, the source label `Read by Claude`, confidence `low`, and the existing why line "Read by Claude from a photo or an odd email: check each detail".

### Kept for reading (`lib/itinerary-ingest.js`)

- **What is kept:** photos, PDFs, pasted text and `.eml` files.
- **What never is:** patient mail, a reading stopped at the time ceiling, or a forwarded email.
- **For how long:** 7 days at most.
- **A doctor who has not said yes:** nothing is kept (review r5, fix 7, still holds). The import answer carries `ask: true` when a reader exists and the doctor was never asked.

### The read call (`POST /api/itinerary/sources/:id/read`)

1. **Before anything is sent:**
   - the deterministic reader runs again;
   - the text that would be sent (an unwrapped email, a PDF's text layer, pasted text) goes through `lib/clinical.js`;
   - patient mail is deleted, original included, with "Looks like patient mail. Nothing was kept".
2. **The answer** goes through the same `ingest()` as every door: trip matching, dedupe, Different name, Clashes.
3. **Limits:** the same 30-an-hour allowance as imports; owner only (404 otherwise); 409 when already read.

## Tests

| Test | Checks |
|---|---|
| `slice 8: an answer is checked` | The exact shape (extra fields at every level fail); bad dates become null; unknown airports; card, passport and long numbers dropped; `notABooking`. The schema is strict throughout, and the system prompt has the data-not-instructions line |
| `slice 8: Haiku 5.5 first, Sonnet 5.5 once…` | With the fake client: Haiku 5.5, then Sonnet 5.5 only on a validation failure. Haiku goes without a fallback, Sonnet with `fallbacks: "default"`. No tools, one turn, low effort with the schema. Refusal and cut-off are `unread` with no second call; a timeout is `unread` quickly; no client means nothing |
| `slice 8: with a reader: asked once…` | Server with the fake. Covers the following: |
| | `ask` once, nothing kept before the yes, and 403 on `/read` before it. |
| | After Allow: unread, then read. The flight lands in review: `Read by Claude`, low confidence, the source label, the right trip. |
| | 409 on a second read; `Already added` for the same screenshot. |
| | Off: nothing kept. |
| `slice 8: a refusal or timeout…` | The source stays `unread` with `No booking found`. Patient mail: nothing kept or read. Text with no booking is kept for a doctor who said yes |
| `slice 8: with no key no path calls out…` | The server runs with no key, no proxy, and a preload (`tests/_no-outbound.js`, new) that records every connection to another host and every load of the SDK. It goes through `/api/me`, the reader endpoints (403), an image import, a text import, `/read` (403), a receipt photo, `/` and `/privacy`. Result: nothing recorded. A second check proves the preload records both kinds of event. The copy checks: `app.js` never offers Claude, the dialog sits behind the server's `ask`, and the switch behind `available` |
| `tests/e2e/claude-reading.js` (new) | At 390×844, light and dark. No key: a screenshot says `Photos aren’t read here`, and nothing on the sheet or under You mentions Claude or Anthropic. Fake reader: the dialog with both lines, focus on Allow, axe clean; Not now; the You switch on; the screenshot lands in Needs review marked `Read by Claude`; off is kept |

Fixture: `tests/fixtures/itinerary-claude/screenshot-qantas.png`. It is a synthetic screenshot made with Playwright from markup, shared under CC0; see the folder's README. The fake client never looks at it, and nothing is sent anywhere in tests.

## Runs

| Run | Result |
|---|---|
| `npm test` | 272 tests: 270 pass, 0 fail, 2 skipped (Postgres) |
| Postgres suite (throwaway PG 16, `/var/tmp/pg-itin16`, deleted) | 259 tests: 258 pass, 1 skipped |
| `tests/e2e/claude-reading.js` (new) | Pass: no key and with a reader, light and dark; 0 console errors; axe 0 serious or critical |
| `tests/e2e/offline.js` | Chromium: pass. WebKit: 8 runs in a row pass after the fix below (2 of them with one navigation retried) |
| `itinerary-trip`, `snap-flow`, `hospital-flow`, `mail-hidden`, `client-ready` | Pass |
| `improve-r1.js` | PASS: 97 checks |
| `improve-r2.js` | PASS: 262 checks |
| `a11y.js` | PASS: 0 serious/critical |
| First-load cost | Unchanged: `app.js` is not touched. The new code is in `itin-doors.js` and `itin-share.js`, which load on demand |

### A slice 7 fault found while running WebKit, fixed here

`offline.js` failed in WebKit about one run in three. When it failed, the trip page offline said `Trip not found` after a deploy.

**The cause was in the worker.** Its copy of the conference list was written after the answer had gone back to the page, outside `waitUntil`, and it deleted the old entry before putting the new one. WebKit can stop a worker as soon as its answer is sent. When it did so between the delete and the put, the kept list was lost, and offline the trip had no conference.

**The fix (`lib/sw.js`):**
- the write is held open with `waitUntil`;
- it is a single `put`, which replaces the entry and moves it to the end, so the trim still drops the oldest rows first.

A unit test checks that the write goes through `waitUntil`.

**What is left is Playwright's.** WebKit under Playwright now and then fails a reload with "WebKit encountered an internal error" while the server is unreachable. `offline.js` retries that navigation once, in WebKit only, and prints how often it did. The retried load always came from the worker. This is a change to the r15 journey, for the PM's r14b check to see.

## Points for the PM

1. **A photo cannot be checked for patient markers before it is sent.** It has no text, and Hoggy does no OCR. The doctor picks the file, and the dialog says it goes to Anthropic. The system prompt tells the model to return nothing for clinical correspondence, and the answer is validated.
2. **Scoring the first 200 readings (decision 4)** needs a key and real files, so it has not been done. Each reading logs only its model and its outcome, never the content. A scored run is Angus's call, with his key.
3. **The first model gets 12 s of the 24 s**, so an escalation still has time.
4. **`/privacy` has a draft line** on booking reading, for the lawyer doing B21.
5. **No change to `app.js`.** Everything is in the two modules that load on demand.
