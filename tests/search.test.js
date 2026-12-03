'use strict';
/* Search (improve backlog item 1, lib/search.js): words matched field by field over the bundled data, typo help, ranking
   AU/NZ first for an Australian doctor, and a fallback that never leaves the page empty. Run: node --test tests/search.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs'), vm = require('node:vm');
const HS = require('../lib/search.js'), HC = require('../courses.js');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const DAY = '2026-11-30'; /* the audit's date: fixed so the tests do not change as events finish */
const ALL = (() => { const ctx = { window: {} }; vm.runInNewContext(read('data/conferences.js'), ctx); return ctx.window.HOGGY_CONFERENCES; })();
const UP = ALL.filter(c => c.end >= DAY);
const CAT = JSON.parse(read('data/courses/catalogue.json')), SUM = HC.courseSummary(JSON.parse(read('data/courses/sessions.json')).sessions, DAY);
const AU = { country: 'Australia', specialty: 'General Practice' };
const find = (q, o = AU) => HS.search(UP, q, o);
const courses = (q, o = AU) => HC.searchCourses(CAT, q, SUM, o);
const anz = c => c.countryCode === 'AU' || c.countryCode === 'NZ';
const initials = s => HS.words(s).filter(w => !['the', 'of', 'and', 'in', 'at', 'for', 'on', 'a', 'an', 'to'].includes(w)).map(w => w[0]).join('');

test('"ASM": the top 10 all say ASM or Annual Scientific Meeting, AU/NZ first; never "plasma" or "neoplasm"', () => {
  const r = find('ASM'), top = r.rows.slice(0, 10);
  assert.equal(top.length, 10);
  for (const c of top) assert.match(c.name, /\bASM\b|annual scientific meeting/i, c.name);
  assert.ok(top.every(anz), 'AU/NZ rows first: ' + top.map(c => c.countryCode).join(','));
  for (let i = 1; i < r.rows.length; i++) if (r.scores[i] === r.scores[i - 1]) assert.ok(anz(r.rows[i - 1]) || !anz(r.rows[i]), 'no overseas row ahead of an AU/NZ row with the same match: ' + r.rows[i].name);
  for (const c of r.rows) assert.ok(/\bASM\b|annual scientific meeting/i.test([c.name, c.organiser, c.blurb].join(' ')) || initials(c.organiser) === 'asm', 'matched only inside a word: ' + c.name);
});

test('"APLS Brisbane" returns the APLS course (the Brisbane session is in its places)', () => {
  const cm = courses('APLS Brisbane');
  assert.equal(cm[0] && cm[0].id, 'apls');
  assert.ok(SUM.apls.places.some(p => /^Brisbane, QLD$/.test(p)));
  assert.deepEqual(courses('APLS Queensland').map(c => c.id), ['apls'], 'a state name works too');
});

test('"emergency sydney" returns SWAN 2027; "RANZCOG ASM" both meetings', () => {
  assert.equal(find('emergency sydney').rows[0].id, 'swan-trauma-conference-2027');
  const r = find('RANZCOG ASM').rows.map(c => c.id);
  for (const id of ['ranzcog-asm', 'ranzcog-aotearoa-nz-asm-2027']) assert.ok(r.includes(id), id);
  assert.ok(!r.includes('ranzcog-regional-symposium'), 'the symposium is not an ASM');
});

test('"cardiolgy" (typo) returns Cardiology rows; typo help only on words of 5+ letters', () => {
  const r = find('cardiolgy');
  assert.ok(r.rows.length >= 20, String(r.rows.length));
  for (const c of r.rows.slice(0, 20)) assert.equal(c.specialty, 'Cardiology', c.name);
  assert.ok(HS.oneEdit('cardiolgy', 'cardiology') && HS.oneEdit('sydeny', 'sydney') && HS.oneEdit('melborne', 'melbourne'));
  assert.ok(!HS.oneEdit('cardilgy', 'cardiology'), 'two slips are too many');
  assert.equal(find('sydeny').rows[0].city, 'Sydney', 'city typo');
  assert.equal(HS.search([{ name: 'X', specialty: 'Oncology', city: 'Perth' }], 'onco').rows.length, 0, 'short words: whole words only, no prefix');
});

test('"ACEM": no row matched only inside another word ("replacement")', () => {
  const r = find('ACEM').rows;
  assert.ok(r.length >= 3);
  for (const c of r) assert.ok(/\bACEM\b/i.test(c.name + ' ' + c.organiser) || initials(c.organiser) === 'acem' || initials(c.name) === 'acem', c.name);
  for (const c of find('EMST').rows) assert.match(c.name + ' ' + c.organiser, /\bEMST\b/i);
});

test('every query from the audit table finds something (conferences or courses)', () => {
  const qs = ['ASM', 'cardiology Melbourne 2027', 'APLS Brisbane', 'emergency sydney', 'RANZCOG ASM', 'cardiolgy', 'March 2027', 'ACEM', 'EMST', 'ESC Congress', 'skiing', 'ultrasound course', 'Queenstown', 'Noosa', 'ANZCA', 'RACGP'];
  for (const q of qs) {
    const r = find(q), cm = courses(r.exact ? q : r.used.join(' '));
    assert.ok(r.rows.length + cm.length > 0, `"${q}" found nothing`);
  }
  assert.equal(find('ESC Congress').rows[0].name.replace(/ \d{4}$/, ''), 'ESC Congress', 'the event itself first, not date order');
  assert.ok(courses('ultrasound course').length >= 20, '"course" is not a word a course must contain');
  assert.equal(courses('ultrasound course')[0].countries[0], 'AU');
});

test('cross-field words: city, state, country, year and month names', () => {
  const m = find('March 2027').rows;
  assert.ok(m.length > 50 && m.slice(0, 50).every(c => [c.start, c.end].some(d => d.startsWith('2027-03'))), 'March 2027: dated March 2027 first');
  assert.ok(!m.some(c => c.city === 'Marco Island'), 'no typo help for a word that matches as typed');
  assert.ok(find('qld').rows.every(c => c.countryCode === 'AU' && HS.auState(c) === 'QLD' || /\bqld\b/i.test(c.name + c.organiser)));
  assert.equal(HS.auState({ city: 'Cairns', countryCode: 'AU' }), 'QLD');
  assert.equal(HS.auState({ city: 'Somewhere', countryCode: 'AU', lat: -31.95, lng: 115.86 }), 'WA', 'from the map pin');
  assert.equal(HS.auState({ city: 'Somewhere', countryCode: 'AU', lat: -37.8, lng: 144.9 }), 'VIC');
  assert.ok(find('cardiology uk').rows.every(c => c.countryCode === 'GB'), 'country aliases');
  assert.ok(find('skiing').rows.length > 0 && find('ski').rows.length === find('skiing').rows.length, 'ski = skiing = snow');
  assert.ok(find('pediatric').rows.length > 0 && find('pediatric').rows.length === find('paediatric').rows.length, 'US spelling');
});

test('no exact match: the weakest word is dropped and reported', () => {
  const r = find('cardiology Atlantis 2027');
  assert.equal(r.exact, false); assert.deepEqual(r.dropped, ['atlantis']); assert.deepEqual(r.used, ['cardiology', '2027']);
  assert.ok(r.rows.length > 0 && r.rows.every(c => HS.wordScore(c, 'cardiology') > 0 && HS.wordScore(c, '2027') > 0));
  assert.equal(find('zzqx').rows.length, 0, 'one word that matches nothing stays empty');
});

test('ranking: a UK doctor sees UK rows first; the doctor\'s specialty breaks ties', () => {
  const uk = HS.search(UP, 'ASM', { country: 'United Kingdom' }).rows.slice(0, 3);
  assert.ok(uk.every(c => c.countryCode === 'GB') || !UP.some(c => c.countryCode === 'GB' && /\bASM\b|annual scientific meeting/i.test(c.name)));
  const L = [{ id: 'a', name: 'Winter Meeting', specialty: 'Surgery', countryCode: 'US', country: 'United States', start: '2027-01-01' },
    { id: 'b', name: 'Winter Meeting', specialty: 'Anaesthesia', countryCode: 'US', country: 'United States', start: '2027-02-01' },
    { id: 'c', name: 'Winter Meeting', specialty: 'Surgery', countryCode: 'NZ', country: 'New Zealand', start: '2027-03-01' }];
  assert.deepEqual(HS.search(L, 'winter', { country: 'Australia', specialty: 'Anaesthesia' }).rows.map(c => c.id), ['c', 'b', 'a']);
  assert.deepEqual(HS.search(L, 'winter meeting surgery', {}).rows.map(c => c.id), ['c', 'a'], 'every word must match; AU/NZ first on a tie');
});

test('app wiring: Discover and the course list use the matcher; the script ships', () => {
  const app = read('app.js'), html = read('index.html'), srv = read('server.js');
  assert.match(app, /HSR\.search\(L, q, o\)/);
  assert.match(app, /No exact match\. Showing: /);
  assert.match(app, /HC\.searchCourses\(COURSES\.cat, q, COURSES\.summary/);
  assert.doesNotMatch(app, /\.join\(' '\)\.toLowerCase\(\)\.includes\(q\)/, 'no whole-phrase substring search left');
  assert.ok(html.indexOf('lib/search.js') > 0 && html.indexOf('lib/search.js') < html.indexOf('courses.js'));
  assert.match(srv, /'lib\/search\.js'/);
});

/* ---------- round 1b (docs/pm/improve-review-r1.md F5 to F7) ---------- */
test('F5: everyday words score as the specialty: top 10 all that specialty, AU/NZ first', () => {
  const MAP = { anaesthetics: 'Anaesthesia', anaesthetic: 'Anaesthesia', anaes: 'Anaesthesia', derm: 'Dermatology', psych: 'Psychiatry', paeds: 'Paediatrics',
    obs: 'Obstetrics & Gynaecology', gynae: 'Obstetrics & Gynaecology', 'O&G': 'Obstetrics & Gynaecology', obgyn: 'Obstetrics & Gynaecology', haem: 'Haematology',
    rheum: 'Rheumatology', geri: 'Geriatrics', ortho: 'Orthopaedics', ophthal: 'Ophthalmology', eyes: 'Ophthalmology', ICU: 'Critical Care', ED: 'Emergency Medicine', GP: 'General Practice', ENT: 'Otolaryngology (ENT)' };
  for (const [q, spec] of Object.entries(MAP)) {
    const top = find(q).rows.slice(0, 10);
    assert.equal(top.length, 10, q);
    assert.ok(top.every(c => c.specialty === spec), `${q}: ${top.map(c => c.specialty).join(', ')}`);
    const k = top.map(anz); assert.ok(k.indexOf(false) === -1 || k.lastIndexOf(true) < k.indexOf(false), `${q}: AU/NZ first ${top.map(c => c.countryCode)}`);
  }
  assert.ok(find('anaesthetics').rows.length >= 200, String(find('anaesthetics').rows.length));
  assert.equal(find('obs and gynae').exact, true);
});

test('F6: apostrophes and joins: womens = women\'s = women’s; O&G = O & G', () => {
  const ids = q => find(q).rows.map(c => c.id).join();
  assert.equal(find('womens health').exact, true);
  assert.equal(ids('womens health'), ids("women's health")); assert.equal(ids('womens health'), ids('women’s health'));
  assert.ok(find('womens health').rows.length >= 10);
  assert.equal(ids('O&G'), ids('O & G'));
});

test('F7: "ALS": ALS1 and ALS2 first in Australia, CORE first in New Zealand, no German "als" in the conferences', () => {
  assert.deepEqual(courses('ALS').slice(0, 2).map(c => c.id).sort(), ['als1', 'als2']);
  assert.deepEqual(courses('ALS', { country: 'New Zealand' }).slice(0, 2).map(c => c.id).sort(), ['nzrc-core-advanced', 'nzrc-core-immediate']);
  assert.ok(!find('ALS').rows.some(c => /\bals\b/.test(c.name)), 'a lower-case "als" in a name is German, not ALS');
  for (const w of ['die', 'der', 'und']) assert.ok(!find(w).rows.some(c => new RegExp('\\b' + w + '\\b').test(c.name)), w);
});
