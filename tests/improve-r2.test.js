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
  assert.match(app, /const themeBoxes = \(\) => themeList\(\)\.length \? '<fieldset class="checks">/, 'themes by country (r2b), in .checks rows');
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
  assert.match(read('lib/pages.js'), /\$\{n\(s\.courseSessions \+ \(s\.courseDates \|\| 0\)\)\} course dates/, '/about counts course dates as Home and Courses do (r3 G2)');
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

/* ---------- round 2b (docs/pm/improve-review-r2.md M1, M2 and the extras) ---------- */
test('r2b M1: CPD types for Australia only; themes follow the country (NZ six, AU the four general, elsewhere none)', () => {
  const app = read('app.js');
  assert.match(app, /\$\{auDoc\(\) \? `<dl class="cpd-types">/, 'no type totals (and no "No type") outside Australia');
  assert.match(app, /const GENERAL_THEMES = \['cultural-safety', 'health-equity', 'professionalism', 'ethics'\];/);
  assert.match(app, /const themeList = \(\) => !NZ \? \[\] : nzDoc\(\) \? NZ\.themes : auDoc\(\) \? NZ\.themes\.filter\(t => GENERAL_THEMES\.includes\(t\[0\]\)\) : \[\];/);
  const ctx = { window: {} }; require('node:vm').runInNewContext(read('data/cpd-nz.js'), ctx);
  const keys = ctx.window.HOGGY_CPD_NZ.themes.map(t => t[0]);
  for (const k of ['cultural-safety', 'health-equity', 'professionalism', 'ethics']) assert.ok(keys.includes(k), k);
});

test('r2b M2: the college follows a specialty or country change unless the doctor typed one', () => {
  const app = read('app.js'), src = app.slice(app.indexOf('function collegeFollows('), app.indexOf('function migrateCollege('));
  const window = { HoggySpecialties: require('../lib/specialties.js') }, follow = new Function('window', src + '; return collegeFollows;')(window);
  const run = (was, now) => { const p = { ...was, ...now }; return [follow(was, p), p.cpdBody]; };
  assert.deepEqual(run({ specialty: 'Emergency Medicine', country: 'Australia', cpdBody: 'ACEM' }, { specialty: 'Anaesthesia' }), ['ANZCA', 'ANZCA']);
  assert.deepEqual(run({ specialty: 'General Practice', country: 'Australia', cpdBody: 'ACRRM' }, { specialty: 'Emergency Medicine' }), [null, 'ACRRM'], 'a typed college stays');
  assert.deepEqual(run({ specialty: 'Emergency Medicine', country: 'Australia', cpdBody: 'ACEM' }, { specialty: 'Anaesthesia', cpdBody: 'RACS' }), [null, 'RACS'], 'typed in the same save');
  assert.deepEqual(run({ specialty: 'Nursing', country: 'Australia', cpdBody: '' }, { specialty: 'Emergency Medicine' }), ['ACEM', 'ACEM']);
  assert.deepEqual(run({ specialty: 'General Practice', country: 'Australia', cpdBody: 'RACGP' }, { country: 'New Zealand' }), ['RNZCGP', 'RNZCGP']);
  assert.deepEqual(run({ specialty: 'Emergency Medicine', country: 'Australia', cpdBody: 'ACEM' }, { country: 'United Kingdom' }), ['', ''], 'no AU college named abroad');
  assert.deepEqual(run({ specialty: 'Emergency Medicine', country: 'Australia', cpdBody: 'ACEM' }, {}), [null, 'ACEM'], 'nothing changed');
  /* every specialty pair through the map: a Hoggy-set college always moves to the new one */
  const SP = window.HoggySpecialties;
  for (const a of SP.DATA.canonical) { const b = SP.DATA.canonical[(SP.DATA.canonical.indexOf(a) + 7) % 71]; const p = { specialty: b, country: 'Australia', cpdBody: SP.collegeFor(a, 'Australia') }; follow({ specialty: a, country: 'Australia', cpdBody: p.cpdBody }, p); assert.equal(p.cpdBody, SP.collegeFor(b, 'Australia'), a + ' -> ' + b); }
  assert.match(app, /if \(S\.onboard\) S\.onboard\.checked = col == null;/, 'the checklist ticks only when the college was not just changed');
});

test('r2b extras: one counting day, "mar 27", bad addresses ignored', () => {
  const HS = require('../stats.js'), HSR = require('../lib/search.js');
  assert.match(HS.countDay(), /^\d{4}-\d{2}-\d{2}$/);
  assert.match(read('lib/pages.js'), /HS\.homeStats\(bundledConfs\(\), HS\.countDay\(\)\)/);
  assert.match(read('app.js'), /HS\.homeStats\(CONFS, HS\.countDay\(\)\)/); assert.match(read('app.js'), /HS\.discoverSummary\(CONFS, HS\.countDay\(\)\)/);
  assert.deepEqual(HSR.dateQuery('mar 27', DAY).window, { from: '2027-03', to: '2027-03' });
  assert.deepEqual(HSR.dateQuery('cardiology march 27', DAY), { rest: 'cardiology', window: { from: '2027-03', to: '2027-03' }, said: 'march 2027' });
  const app = read('app.js');
  assert.match(app, /for \(const k of \['from', 'to'\]\) if \(!\/\^\\d\{4\}-\(0\[1-9\]\|1\[0-2\]\)\$\/\.test\(UI\[k\]\)\) UI\[k\] = '';/);
});

test('item 19 (r2b): a language for rows named in another language; English, unknown and AU/NZ rows carry none', () => {
  const { guessLang, langOf } = require('../lib/lang.js'), vm = require('node:vm'), ctx = { window: {} };
  vm.runInNewContext(read('data/conferences.js'), ctx);
  const up = ctx.window.HOGGY_CONFERENCES.filter(c => c.end >= DAY);
  const cases = { '第22回日本乳癌学会関東地方会 (Yokohama, Dec 2026)': 'ja', '55. Jahrestagung der Sektion Schilddrüse der DGE 2026': 'de', 'Jornada NefroPrimaria SEMG Galicia': 'es', '8. Ulusal Cerrahi Onkoloji Kongresi': 'tr', '39e Congrès Français de Rhumatologie': 'fr', '69.º Congresso Português de Oftalmologia': 'pt', 'KEPAN 2027 Klinik Nütrisyon Kongresi': 'tr',
    'ANZCA Annual Scientific Meeting 2027': '', '67th Annual Meeting of the Japan Lung Cancer Society': '', 'ESC Congress 2027': '', 'International Congress São Paulo 2027': '', 'Congress of the European Society of Cardiology': '' };
  for (const [n, l] of Object.entries(cases)) assert.equal(guessLang({ name: n, countryCode: /[\u4e00-\u9fff]/.test(n) ? 'JP' : '' }), l, n);
  assert.equal(guessLang({ name: '中华医学会第十五次全国会议', countryCode: 'CN' }), 'zh');
  assert.equal(langOf({ name: 'Jahrestagung', lang: 'en' }), 'en', 'a row\'s own lang wins');
  assert.equal(up.filter(c => ['AU', 'NZ'].includes(c.countryCode) && guessLang(c)).map(c => c.name).join(' | '), '', 'no AU/NZ row is marked');
  const flagged = up.filter(c => guessLang(c)), en = new Set(['US', 'GB', 'IE', 'AU', 'NZ', 'SG', 'IN', 'ZA']);
  assert.ok(flagged.length > 800, 'German, Turkish, Spanish, Japanese … rows are found: ' + flagged.length);
  assert.ok(up.filter(c => /[぀-ヿ一-鿿]/.test(c.name)).every(c => ['ja', 'zh'].includes(guessLang(c))), 'every CJK-titled row');
  assert.equal(flagged.filter(c => en.has(c.countryCode)).map(c => c.name).join(' | '), '', 'none in an English-speaking country');
  const srv = read('server.js'), app = read('app.js');
  assert.match(srv, /const slimRow = c => \{ const o = HSTATS\.slimConference\(c\), l = LANG\.langOf\(c\); if \(l && l !== 'en'\) o\.lang = l; if \(typeof o\.lat === 'number'\) o\.lat = r2\(o\.lat\); if \(typeof o\.lng === 'number'\) o\.lng = r2\(o\.lng\); return o; \};/, 'lang only when not English; coordinates to 2 places pay for it');
  assert.match(srv, /conferences: L\.map\(slimRow\)/);
  assert.match(app, /const inLang = c => !c\.lang \|\| c\.lang === 'en' \|\| isANZ\(c\);/, 'AU/NZ rows always show');
  assert.match(app, /const upcoming = \(\) => \{ upcomingAll\(\); return \(langAll\(\) \? UPC\.list : UPC\.en\)\.slice\(\); \};/, 'Home shelves and Discover follow it');
});

/* ---------- round 2c (docs/pm/improve-review-r2b.md A1, L1, L2) ---------- */
test('r2c A1: the bars behind text are near-opaque (labels keep 4.5:1 over any poster); the e2e has no axe re-read', () => {
  const css = read('styles.css'), m = [...css.matchAll(/--bar-bg:rgba\(\d+,\d+,\d+,([\d.]+)\)/g)].map(x => +x[1]);
  assert.ok(m.length === 3 && m.every(a => a >= 0.96), m.join(','));
  const e2e = read('tests/e2e/improve-r2.js');
  assert.doesNotMatch(e2e, /re-read|waitForTimeout\(1000\); v = await run\(\)/);
  assert.match(e2e, /include: \[\['\.side'\]\]/, 'header contrast checked at every scroll position');
});

test('r2c L1, L2: the language note counts what this list hid; a meeting typed by name is shown, never a guess', () => {
  const app = read('app.js');
  assert.match(app, /hr = HL\.length && !TM \? HSR\.search\(HL, q, o\) : null;\n    hidLang = hr && hr\.exact \? hr\.rows\.length : 0;/);
  assert.match(app, /else if \(hidLang\) \{ L = hr\.rows; langOnly = true; \}/, 'before any "No exact match" fallback');
  assert.match(app, /\} else \{ L\.sort\(srt\[UI\.sort\]\); hidLang = TM \? 0 : HL\.length; \}/, 'browsing says it too');
  assert.match(read('lib/pages.js'), /Shown by default: English or not stated\./);
});
