# Itinerary fixtures, round 5 (the PM's set)

The 25 fixtures the PM wrote for review r5 (`docs/pm/itinerary-review-r5.md`, section 3), held out from the engineer for that review and committed for fix 11. They are built by `tools/itinerary-fixtures-r5.js`. Everything here is synthetic: the people, references, hospitals and addresses are made up.

The format is the same as `tests/fixtures/itinerary/README.md`. `npm test` scores this folder on the safety lines only:
- no wrong item files itself;
- no negative creates an item;
- no reader error.

The 80% held-out target for critical fields applies at slice 4, once the vendor templates exist. Score the set with `node tools/itinerary-score.js --dir tests/fixtures/itinerary-r5`.
