'use strict';
/* Improve round 4 (docs/pm/improve-build-r4.md): "Round 4: the next five" from docs/pm/improve-review-r3.md.
   Browser checks: tests/e2e/improve-r4.js. Run: node --test tests/improve-r4.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('item 1: the AU/NZ list draws without the rest of the world; Anywhere waits for it; the heart at the row edge', () => {
  const app = read('app.js'), css = read('styles.css');
  assert.match(app, /const anzView = \(\) => !UI\.q\.trim\(\) && !UI\.country && !UI\.city && \(UI\.region \? UI\.region === 'AU' \|\| UI\.region === 'NZ' : scope\(\) === 'ANZ'\);/);
  assert.match(app, /if \(!DATA\.ready \|\| \(!haveRest\(\) && !anzView\(\)\)\) \{ drawTopList\(\);/);
  assert.match(app, /\|\| \(scope\(\) !== 'ANZ' && !haveRest\(\)\) \? skelShelf\('Coming up', 'exH'\)/);
  assert.match(css, /#results\.rows>article\.card>\.art\{position:static\}/);
});
