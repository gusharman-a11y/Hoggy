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

test('item 6: every one of the 71 specialties has a college entry (AU and NZ); states give the capital and airport', () => {
  const SP = require('../lib/specialties.js'), canon = SP.DATA.canonical;
  assert.equal(canon.length, 71);
  const NONE = new Set(['Allied Health', 'Dentistry', 'Health Informatics', 'Health Services Research', 'Medical Education', 'Medical Ethics', 'Medical Physics', 'Medical Research', 'Nursing', 'Nutrition', 'Optometry', 'Pharmacy', 'Wound Care']);
  const KNOWN = new Set(['RACP', 'RACS', 'ANZCA', 'ACEM', 'CICM', 'RACGP', 'RNZCGP', 'ACRRM', 'RANZCOG', 'RANZCP', 'RANZCR', 'RCPA', 'RANZCO', 'ACD', 'NZDS', 'RACMA', 'ACSEP']);
  for (const s of canon) {
    assert.ok(Object.prototype.hasOwnProperty.call(SP.COLLEGE, s), 'no entry for ' + s);
    for (const c of ['Australia', 'New Zealand']) {
      const v = SP.collegeFor(s, c);
      if (NONE.has(s)) assert.equal(v, '', s); else assert.ok(KNOWN.has(v), `${s} (${c}): ${v}`);
    }
  }
  assert.equal(Object.keys(SP.COLLEGE).length, 71, 'no stray names');
  assert.deepEqual(['Emergency Medicine', 'Anaesthesia', 'Cardiology', 'Surgery', 'General Practice', 'Obstetrics & Gynaecology', 'Psychiatry', 'Critical Care', 'Pain Medicine'].map(s => SP.collegeFor(s, 'Australia')),
    ['ACEM', 'ANZCA', 'RACP', 'RACS', 'RACGP', 'RANZCOG', 'RANZCP', 'CICM', 'ANZCA']);
  assert.equal(SP.collegeFor('General Practice', 'New Zealand'), 'RNZCGP');
  assert.equal(SP.collegeFor('General Practice', 'NZ'), 'RNZCGP');
  assert.equal(SP.collegeFor('Emergency Medicine', 'New Zealand'), 'ACEM');
  assert.equal(SP.collegeFor('Emergency Medicine', 'United Kingdom'), '', 'no AU/NZ college named abroad');
  assert.equal(SP.collegeFor('Anaesthesiology', 'Australia'), 'ANZCA', 'variant names go through canon()');
  assert.deepEqual(SP.homeFor('Australia', 'QLD'), { city: 'Brisbane', airport: 'BNE' });
  assert.deepEqual(['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'].map(r => SP.homeFor('Australia', r).airport), ['SYD', 'MEL', 'BNE', 'PER', 'ADL', 'HBA', 'CBR', 'DRW']);
  assert.deepEqual(SP.homeFor('New Zealand', 'Canterbury'), { city: 'Christchurch', airport: 'CHC' });
  assert.equal(SP.homeFor('Australia', ''), null); assert.equal(SP.homeFor('United Kingdom', 'QLD'), null);
  const app = read('app.js');
  assert.match(app, /cpdTarget: 50, cpdBody: '', cpdYear:/, 'signed out: no college named');
  assert.match(app, /CPD \$\{esc\(p\.cpdYear\)\} · \$\{esc\(p\.cpdBody \|\| 'set your college'\)\}/);
  assert.match(app, /'Check college and home airport'/);
  assert.match(app, /region: prof\.region \}, profileFrom\(prof\)\)/, 'sign-up sets college, city and airport');
});

test('item 7: Add CPD entry: checkbox rows, NZ themes only in New Zealand, a required Type for Australia, totals by type', () => {
  const app = read('app.js'), css = read('styles.css');
  assert.match(app, /const themeBoxes = \(\) => NZ && nzDoc\(\) \? '<fieldset class="checks">/, 'NZ themes only for a doctor in New Zealand, in .checks rows');
  assert.doesNotMatch(app, /<fieldset class="field"[^>]*><legend[^>]*>Counts toward/, 'not the old inline boxes that ran off the sheet');
  assert.match(app, /const CPD_TYPES = \[\['edu', 'Educational'\], \['review', 'Reviewing performance'\], \['outcome', 'Measuring outcomes'\]\];/);
  assert.match(app, /auDoc\(\) \? field\('c4', 'Type', `<select id="c4" name="type" required>/);
  assert.match(app, /\.\.\.\(CPD_TYPES\.some\(t => t\[0\] === ty\) \? \{ type: ty \} : \{\}\)/);
  assert.match(app, /<dl class="cpd-types">/);
  assert.match(app, /\['Date', 'Activity', 'Type', 'Source', 'Hours'\]/, 'the export carries the type');
  assert.match(css, /\.checks label\{display:flex;align-items:center;gap:12px;min-height:44px/);
  /* the totals logic: parts add up to the year's total, entries without a type under "No type" */
  const src = app.slice(app.indexOf('function cpdByType()'), app.indexOf('\n}\n', app.indexOf('function cpdByType()')) + 2);
  const S = { profile: { cpdYear: 2026 }, cpd: [{ date: '2026-03-01', hours: 2, type: 'edu' }, { date: '2026-04-01', hours: 1.5, type: 'review' }, { date: '2026-05-01', hours: 3 }, { date: '2025-05-01', hours: 9, type: 'edu' }, { date: '2026-06-01', hours: 1, type: 'odd' }] };
  const by = new Function('S', 'CPD_TYPES', src + '; return cpdByType();')(S, [['edu', 'Educational'], ['review', 'Reviewing performance'], ['outcome', 'Measuring outcomes']]);
  assert.deepEqual(by.map(t => [t.l, t.h]), [['Educational', 2], ['Reviewing performance', 1.5], ['Measuring outcomes', 0], ['No type', 4]]);
  assert.equal(by.reduce((a, t) => a + t.h, 0), 7.5);
});

test('item 8: listing "course" rows are course dates: counted apart, never a shelf example, out of Discover\'s list', () => {
  const HS = require('../stats.js'), vm = require('node:vm'), ctx = { window: {} };
  vm.runInNewContext(read('data/conferences.js'), ctx);
  const ALL = ctx.window.HOGGY_CONFERENCES, up = ALL.filter(c => c.end >= DAY), cd = up.filter(c => c.listing === 'course');
  assert.ok(cd.length > 500, 'the data team tagged the course dates');
  const st = HS.homeStats(ALL, DAY);
  assert.equal(st.conferences, up.length - cd.length); assert.equal(st.courseDates, cd.length);
  assert.equal(st.confirmed + st.unchecked + st.estimated, st.conferences, 'date labels count conferences only');
  for (const L of [ALL, ALL.filter(HS.isANZ), ALL.map(HS.slimConference)]) assert.ok(!HS.exampleConfs(L, DAY, 12, 'AU').some(HS.isCourseDate), 'no course date in a shelf');
  assert.ok(HS.isCourseDate(HS.slimConference(cd[0])), 'the slim list keeps listing');
  const app = read('app.js');
  assert.match(app, /UPC\.list = UPC\.all\.filter\(c => !isCourseDate\(c\)\)/, 'upcoming() is conferences only');
  assert.match(app, /const CD = L\.filter\(isCourseDate\); L = L\.filter\(c => !isCourseDate\(c\)\);/, 'Discover lists conferences; course dates only through a search');
  assert.match(app, /const into = cm\.find\(c => HC\.shortName\(c\) === g\.key\);/, 'a group folds into the catalogue course of the same short name');
  assert.match(read('lib/pages.js'), /\$\{s\.courseDates \? ` · \$\{n\(s\.courseDates\)\} course dates` : ''\}/, '/about uses the same counts');
});

test('item 9: When as a date window; Feb 2027 to Apr 2027 returns exactly the rows that overlap it; "March 2027" typed = the Mar 2027 filter', () => {
  const HS = require('../stats.js'), HSR = require('../lib/search.js'), vm = require('node:vm'), ctx = { window: {} };
  vm.runInNewContext(read('data/conferences.js'), ctx);
  const up = ctx.window.HOGGY_CONFERENCES.filter(c => c.end >= DAY && c.listing !== 'course');
  const w = HS.dateWindow({ from: '2027-02', to: '2027-04' }, DAY);
  assert.deepEqual(w, { from: '2027-02-01', to: '2027-04-30' });
  const inn = up.filter(c => HS.inWindow(c, w)), out = up.filter(c => !HS.inWindow(c, w));
  assert.ok(inn.length > 100);
  assert.ok(inn.every(c => c.start <= '2027-04-30' && c.end >= '2027-02-01'), 'only rows overlapping the window');
  assert.ok(out.every(c => c.end < '2027-02-01' || c.start > '2027-04-30'), 'every overlapping row is in');
  assert.deepEqual(HS.dateWindow({ from: '2027-04', to: '2027-02' }, DAY), w, 'ends the wrong way round are swapped');
  /* the quick choices */
  assert.deepEqual(HS.dateWindow({ when: 'n3' }, '2026-12-04'), { from: '2026-12-04', to: '2027-03-04' });
  assert.deepEqual(HS.dateWindow({ when: 'n6' }, '2026-08-31'), { from: '2026-08-31', to: '2027-02-28' }, 'month ends clamp');
  assert.deepEqual(HS.dateWindow({ when: 'ty' }, '2026-12-04'), { from: '2026-12-04', to: '2026-12-31' });
  assert.deepEqual(HS.dateWindow({ when: 'ny' }, '2026-12-04'), { from: '2027-01-01', to: '2027-12-31' });
  assert.equal(HS.dateWindow({}, DAY), null); assert.equal(HS.dateWindow({ from: '2027-13' }, DAY), null, 'a bad month is ignored');
  /* typed dates */
  const typed = HSR.dateQuery('March 2027', DAY);
  assert.equal(typed.rest, ''); assert.deepEqual(typed.window, { from: '2027-03', to: '2027-03' });
  const a = up.filter(c => HS.inWindow(c, HS.dateWindow(typed.window, DAY))).map(c => c.id), b = up.filter(c => HS.inWindow(c, HS.dateWindow({ from: '2027-03', to: '2027-03' }, DAY))).map(c => c.id);
  assert.ok(a.length > 50); assert.deepEqual(a, b, '"March 2027" typed = the Mar 2027 filter');
  assert.deepEqual(HSR.dateQuery('mar 2027', DAY).window, typed.window);
  assert.deepEqual(HSR.dateQuery('cardiology March 2027', DAY), { rest: 'cardiology', window: { from: '2027-03', to: '2027-03' }, said: 'march 2027' });
  assert.deepEqual(HSR.dateQuery('2027', DAY).window, { from: '2027-01', to: '2027-12' });
  assert.deepEqual(HSR.dateQuery('feb to apr 2027', DAY).window, { from: '2027-02', to: '2027-04' });
  assert.deepEqual(HSR.dateQuery('march', '2027-05-10').window, { from: '2028-03', to: '2028-03' }, 'a month alone is the next one');
  assert.deepEqual(HSR.dateQuery('ESC Congress', DAY), { rest: 'ESC Congress', window: null, said: '' });
  const app = read('app.js');
  assert.match(app, /const WHEN = \[\['', 'Any time'\], \['n3', 'Next 3 months'\], \['n6', 'Next 6 months'\], \['ty', 'This year'\], \['ny', 'Next year'\]\];/);
  assert.match(app, /const ymLabel = ym => \{ const \[y, m\] = String\(ym\)\.split\('-'\); return MONTHS\[\+m - 1\] \+ \(\+y === new Date\(\)\.getFullYear\(\) \? '' : ' ' \+ y\); \};/, 'months show the year unless it is this one');
  assert.match(app, /const dq = HSR\.dateQuery\(UI\.q, today\(\)\), q = dq\.rest\.trim\(\)/);
});

test('item 10: conference page: the poster keeps its shape on phones; gaps are one line; one reviews line; no empty "Covered in"', () => {
  const app = read('app.js'), css = read('styles.css');
  assert.match(css, /\.dt-hero\{height:auto;min-height:0;max-height:none;aspect-ratio:400\/320\}/, 'the phone poster at the plate\'s own 400:320');
  assert.match(read('lib/art.js'), /hero: \[400, 320\]/, 'and that is the hero plate\'s shape');
  const det = app.slice(app.indexOf('function detail(id'), app.indexOf('/* ---------- reviews section'));
  assert.ok(det.length > 2000);
  assert.doesNotMatch(det, /Accreditation: check organiser|'Not confirmed'|: 'Check organiser'\}<\/dd>|'<p class="note">Check organiser<\/p>'/, 'no rows that only say "check organiser"');
  assert.match(app, /gaps\.join\(' and '\)\.replace\(\/\^\.\/, x => x\.toUpperCase\(\)\)\}: <a class="u" target="_blank" rel="noopener noreferrer" href="\$\{esc\(orgUrl\)\}">organiser ↗<\/a>/);
  assert.match(app, /<p class="note rv-empty">No reviews yet · <button type="button" class="linkbtn" data-act="review"/);
  assert.match(app, /if \(!items\) return `<section id="covsec" class="cov" data-id="\$\{esc\(c\.id\)\}" hidden><\/section>`;/);
  assert.match(app, /data-act="covsuggest" data-id="\$\{esc\(id\)\}">Suggest a link<\/button>/, '"Suggest a link" by Report');
});
