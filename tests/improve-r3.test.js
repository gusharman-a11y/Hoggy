'use strict';
/* Improve round 3 (docs/pm/improve-build-r3.md): "Round 3: the next five" from docs/pm/improve-review-r2.md and extras.
   Browser checks: tests/e2e/improve-r3.js; the weight gate: tests/budget.test.js. Run: node --test tests/improve-r3.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('item 1: Home asks for the AU/NZ part only; the rest of the world when a page needs it; the list is checked only whole', () => {
  const app = read('app.js');
  assert.match(app, /const restNeeded = \(\) => route\(\) !== 'home' \|\| scope\(\) !== 'ANZ' \|\| S\.trips\.length > 0 \|\| S\.saved\.length > 0 \|\| !!NET\.user/);
  assert.match(app, /function listChecks\(\) \{ if \(!CONFS\.length \|\| !haveRest\(\) \|\| DATA\.checked\) return;/, 'saved ids and trips never dropped against half a list');
  assert.match(app, /if \(DATA\.ready && !haveRest\(\) && restNeeded\(\)\) ensureRest\(\);/, 'any page that needs it asks');
  assert.match(read('server.js'), /\.\.\.\(part === 'rest' \? \{\} : \{ counts: listCounts\(cc\) \}\)/);
  assert.match(read('package.json'), /tests\/budget\.test\.js/, 'the weight gate runs in npm test');
});

test('item 2: compact rows on phones with the specialty and a status dot; a remembered List/Grid switch', () => {
  const app = read('app.js'), css = read('styles.css');
  assert.match(app, /<p class="card-spec">\$\{esc\(c\.specialty\)\}<\/p>/);
  assert.match(app, /const listView = \(\) => \{ let v = null; try \{ v = localStorage\.getItem\(VIEW_KEY\); \} catch \(e\) \{ \} return v === 'grid' \? 'grid' : 'rows'; \};/);
  assert.match(app, /rowsNow \? 'mini' : 'card'/, 'rows draw the small poster');
  assert.match(css, /#results\.rows>article\.card\{display:grid;grid-template-columns:72px minmax\(0,1fr\)/);
  assert.match(css, /#results\.rows>article\.card\[data-ev=confirmed\] \.card-when::before\{background:var\(--ok\)\}/);
});
