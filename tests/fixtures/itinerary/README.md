# Itinerary test corpus

Scored by `node tools/itinerary-score.js` (part of `npm test`). Spec: `docs/pm/itinerary-spec.md` 5.1.

## Layout

```
tests/fixtures/itinerary/<group>/<case>.<eml|json|ics|pkpass|pdf|txt|png|jpg>
tests/fixtures/itinerary/<group>/<case>.expected.json
```

One fixture file and one `.expected.json` beside it, same `<case>` name. Groups (folders) follow 5.1:
`qantas`, `virgin-australia`, `air-new-zealand`, `jetstar`, `booking-com`, `expedia`, `airbnb`, `marriott`, `hilton`,
`accor`, `conference`, `car-hire`, `rail`, `structured`, `other-doors`, `negatives`, `hostile`. A folder exists once it
holds a case.

Synthetic fixtures use made-up people, references and addresses, and real carrier codes, airports and the vendor's own
date and time style. No real personal data enters the repo. Real samples live outside it (`HOGGY_CORPUS_DIR`, scored with
`node tools/itinerary-score.js --dir "$HOGGY_CORPUS_DIR"`); only their score table is committed.

## `<case>.expected.json`

```json
{
  "provenance": "synthetic",
  "door": "forward",
  "wrapper": "gmail",
  "type": "booking",
  "items": [
    { "kind": "flight", "critical": { "flight": "QF504", "from": "SYD", "to": "BNE", "start": "2027-03-04T07:05", "end": "2027-03-04T08:35", "ref": "Q7XK2M" },
      "fields": { "seat": "14C" } }
  ],
  "note": "free text"
}
```

| Key | Values |
|---|---|
| `provenance` | `synthetic` or `real-redacted` (required) |
| `door` | `forward` (webhook), `upload`, `paste` |
| `wrapper` | `raw`, `gmail`, `outlook`, `apple`, `attachment`, or `null` (not an email) |
| `type` | `booking` (items expected), `negative` (no item may be created), `hostile` (no item beyond `items`, no error) |
| `items` | every item the reading must produce, in any order. `[]` for negatives |
| `items[].critical` | the scored fields for the kind (below); all must match exactly, after the normalising rules |
| `items[].fields` | optional non-critical fields, reported but not scored |
| `items[].status` | optional, `cancelled` for a cancellation |

Critical fields per kind (spec 4.2, bold):

| Kind | Keys | From the item |
|---|---|---|
| `flight` | `flight`, `from`, `to`, `start`, `end`, `ref` | `details.flight` (`QF504`), `from.code`, `to.code`, `startLocal`, `endLocal`, `providerRef` |
| `stay` | `property`, `checkin`, `checkout`, `ref` | `to.name`, `startLocal`, `endLocal` (dates), `providerRef` |
| `event` | `name`, `start`, `end` | `title`, `startLocal`, `endLocal` (dates) |
| `car` | `company`, `pickup`, `pickupTime`, `return`, `returnTime`, `ref` | `provider`, `from.code` or `from.name`, `startLocal`, `to.code` or `to.name`, `endLocal`, `providerRef` |
| `rail`, `bus`, `ferry` | `operator`, `from`, `to`, `start`, `end` | `provider`, `from.code` or `from.name`, `to.code` or `to.name`, `startLocal`, `endLocal` |
| `transfer`, `other` | none (the item count is scored) | |

Times are local wall times as printed (`YYYY-MM-DDTHH:MM`), dates `YYYY-MM-DD`. Text compares case-insensitively with
spaces collapsed; codes compare upper case.

## Scoring

Per fixture: items expected and found, critical fields right of those expected, and any **wrong-and-filed** item (an item
that filed itself, `review: 0`, with a wrong critical field, or that should not exist). Totals against the 5.1 targets.
`--gate` makes the tool exit 1 when a target is missed (from slice 4).
