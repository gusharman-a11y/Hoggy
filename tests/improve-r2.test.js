'use strict';
/* Improve round 2 (docs/pm/improve-build-r2.md): the r1b follow-ups N1 to N4 and backlog items 6 to 10, over the bundled
   data where it matters. Browser checks: tests/e2e/improve-r2.js. Run: node --test tests/improve-r2.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const HC = require('../courses.js');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const DAY = '2026-12-01';
const CAT = HC.publicCatalogue(JSON.parse(read('data/courses/catalogue.json'))), SUM = HC.courseSummary(JSON.parse(read('data/courses/sessions.json')).sessions, DAY);

test('N1: courses obey Discover\'s place filter', () => {
  const card = HC.searchCourses(CAT, 'cardiology', SUM, { country: 'Australia' });
  assert.ok(card.length > 0, 'cardiology matches some courses anywhere');
  assert.deepEqual(card.filter(c => HC.courseInPlace(SUM[c.id], { city: 'Melbourne' })).map(c => c.id), [], 'none of them has a Melbourne session');
  assert.ok(HC.courseInPlace(SUM.apls, { city: 'Brisbane' }) && HC.courseInPlace(SUM.apls, { city: 'brisbane' }));
  assert.ok(!HC.courseInPlace(SUM.apls, { city: 'Glasgow' }));
  assert.ok(HC.courseInPlace(SUM.apls, { codes: new Set(['NZ']) }) && !HC.courseInPlace(SUM.apls, { codes: new Set(['DE']) }));
  assert.ok(HC.courseInPlace(SUM.apls, {}) && HC.courseInPlace(undefined, null), 'no place: everything');
  const app = read('app.js');
  assert.match(app, /cm = COURSES\.cat \? coursesInPlace\(HC\.searchCourses\(COURSES\.cat, q, COURSES\.summary, o\)\) : \[\];/);
  assert.match(app, /<h2>None in \$\{esc\(whereLabel\(\)\)\}<\/h2>/);
  assert.match(app, /data-act="anywhere">\$\{esc\(q\.charAt\(0\)\.toUpperCase\(\) \+ q\.slice\(1\)\)\} anywhere<\/button>/);
});

test('N3: a sheet\'s history entry keeps the page\'s filters, and a stale one is stepped over after a reload', () => {
  const app = read('app.js');
  assert.match(app, /history\.replaceState\(history\.state, '', discHash\(\)\)/, 'results() keeps the sheet entry marked');
  assert.match(app, /if \(history\.state && history\.state\.hoggySheet && history\.length > 1\) \{ MODAL\.stale = location\.href; history\.back\(\); \}/);
  assert.match(app, /if \(MODAL\.stale\) \{ const h = MODAL\.stale; MODAL\.stale = null; history\.replaceState\(null, '', h\); return; \}/);
});

test('N4: Trips with no list draws "Can\u2019t load trips" and Try again, never a bare heading or a crash', () => {
  const app = read('app.js');
  assert.match(app, /const ts = S\.trips\.filter\(t => ofTrip\(t\)\)\.sort\(/);
  assert.match(app, /<h2>Can\\u2019t load trips<\/h2><p style="margin-top:16px"><button class="btn primary" data-act="retry">Try again<\/button>/);
  assert.match(app, /trips = S\.trips\.filter\(t => t\.status === 'planned' && ofTrip\(t\)\)/, 'Home skips a trip it cannot draw');
});
