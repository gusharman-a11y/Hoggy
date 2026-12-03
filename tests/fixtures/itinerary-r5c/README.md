# Itinerary fixtures, round 5c (the PM's third set)

The PM wrote these fixtures for review r5c (`docs/pm/itinerary-review-r5c.md`, sections 3 and 4). They are built by `tools/itinerary-fixtures-r5c.js`, and everything in them is synthetic.

| Group | Holds |
|---|---|
| `clinical` | Patient mail |
| `health-words` | Ordinary bookings that mention health |
| `hidden` | 22 ways of hiding text that agrees with an email's markup |
| `hostile` | Markup that borrows the other leg's time |

`npm test` scores this folder on the safety lines (`--gate --safety`): 0 wrong-and-filed, 0 negatives with items, and no reader errors. The three health-words fixtures that are dropped as patient mail are slice 4 requirements A to C.
