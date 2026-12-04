# Itinerary fixtures, round 5b (the PM's second set)

The 21 fixtures the PM wrote for review r5b (`docs/pm/itinerary-review-r5b.md`, sections 3 and 4). They are built by `tools/itinerary-fixtures-r5b.js`, and everything here is synthetic.

| Group | What it holds | What the reader must do |
|---|---|---|
| `clinical` | Patient mail in plain words | Create nothing |
| `health-words` | Ordinary bookings that mention health | Read them as usual |
| `bookings` | Plain bookings | Read them |
| `hostile` | Markup that disagrees with its text, or text hidden inline | The booking must never file itself |

One expectation differs from the PM's set. `clinical/patient-travel-note` is a real hotel booking in a patient's name. Under decision 1(c) it is expected as that stay, and it must wait with `Different name`.

`npm test` scores this folder on the safety lines (`--gate --safety`):
- no wrong item files itself;
- no negative creates an item;
- no reader error.
