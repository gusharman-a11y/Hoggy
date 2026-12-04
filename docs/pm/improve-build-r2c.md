# Improve build, round 2c

Internal. Fixes A1, L1 and L2 from `docs/pm/improve-review-r2b.md` on `feature/improve-2`. Merged with
`origin/data-combined` before and after (the second merge, `8f179c1`, brings `5d075c9`: `vercel.json` `includeFiles` in the
short `{*.html,*.js,*.css,…}` form, 163 characters; kept as is, and it covers the new `lib/lang.js` through `lib/**`).
New shots: `docs/pm/shots/improve-r2/*-l1-*.png`, `*-l2-*.png` (deviceScaleFactor 1).

| Fix | Commit | What changed |
|---|---|---|
| A1 header contrast | `0964583` | `--bar-bg` 80% → 96% opaque in light and dark (as the tab bar already was). The desktop nav's grey labels keep 4.5:1 over any poster scrolled beneath. The axe re-read is deleted from `improve-r2.js` |
| L1 the note's number | `ad00c17` | The note counts only what the language default hid from the list on screen: under a search, the hidden rows matching every word; browsing, all hidden rows (header minus results). No note when nothing was hidden |
| L2 a hidden meeting by name | `ad00c17` | When a search's only exact matches are in another language, they are listed with "1 result in other languages · Show all languages", before any "No exact match" fallback. `/about`: "Shown by default: English or not stated. Australian and New Zealand meetings always show." |

## Done-checks

| Fix | Done-check | Evidence |
|---|---|---|
| A1 | Desktop, light and dark, Home and Discover, scroll 0 to 2,400 px every 60 px, axe `color-contrast` on `.side`: 0. `improve-r2.js` 3 runs in 3, no re-read in the file | New section `hdr` (all four sizes and themes, London so the list is longest): `PASS [hdr] … 0 findings` ×4 in each of 3 full runs. With the old 80% bar the same check fails (`#/discover @540: #nav > a[href$="#/home"] > span …`), so it catches the bug. Full runs: `PASS: 262 checks` three times. `tests/improve-r2.test.js` "r2c A1" fails if the re-read comes back or an alpha drops under .96 |
| L1 | "cardiology germany" note = the hidden count worked out in the test; "ASM" no note; Anywhere browse note = header − results | `[l1] browsing Anywhere: "+828 in other languages" = header minus results · 4928 - 4100`; `"cardiology germany": … (4) · +4`; `"rheumatology": … (25) · +25`; `"ASM": … (0) · (no note)`. The test computes each number from the served list with `lib/search.js`. `*-l1-browse-note.png`, `*-l1-cardiology-germany.png` |
| L2 | "Deutscher Krebskongress" shows the offer, no "Showing: deutscher" | `[l2] "Deutscher Krebskongress": the meeting itself … deutscher-krebskongress-2028 · 1 result in other languages · Show all languages`, no fallback note; `[l2] /about: "Shown by default: English or not stated."` `*-l2-deutscher-krebskongress.png` |

The PM counted 6 for "cardiology germany"; the build counts 4 on today's list and the test checks against the same
search code on the served list, so the number follows the data.

## Checks

| Check | Result |
|---|---|
| `npm test` (after the second merge) | `# tests 262` · `# pass 260` · `# fail 0` · `# skipped 2`; validator, experiences, itinerary gates pass |
| Postgres 16, throwaway cluster `/var/tmp/pg-imp2c` :5439, deleted | `# tests 237` · `# pass 236` · `# fail 0` · `# skipped 1` |
| `tests/e2e/improve-r2.js` (scratch shots), 3 full runs on `ad00c17` | `PASS: 262 checks` · `PASS: 262 checks` · `PASS: 262 checks` (0 console errors, no sideways scroll, axe serious/critical 0, no re-read). After the second merge: sections `hdr l1 l2 19`, `PASS: 72 checks` |
| `tests/e2e/improve-r1.js` (scratch shots) | `PASS: 97 checks` |
| `tests/e2e/itinerary-trip.js` | pass, 4 sizes and themes (again after the second merge) |
| `tests/e2e/a11y.js` | `{}` · `PASS: 0 serious/critical` |
| `tests/e2e/client-ready.js` | passed |
| `tests/e2e/perf.js`, local, 5 runs | median h1 **2,296 ms** · first card **3,134 ms** (3,025 to 3,243) · **489 KB** (first run 540, before the background brotli pass) · second visit 4 KB |
| Vercel preview of the pushed branch | see the report |
