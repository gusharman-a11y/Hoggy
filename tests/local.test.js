'use strict';
/* Local first (improve backlog item 4): the scope (Australia & NZ or Anywhere), local ordering, and what Home and Discover
   show by default, over the bundled data. Browser checks: tests/e2e/improve-r1.js 4. Run: node --test tests/local.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs'), vm = require('node:vm');
const HS = require('../stats.js');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const DAY = '2026-12-01';
const ALL = (() => { const ctx = { window: {} }; vm.runInNewContext(read('data/conferences.js'), ctx); return ctx.window.HOGGY_CONFERENCES; })().map(HS.slimConference);
const UP = ALL.filter(c => c.end >= DAY).sort((a, b) => a.start.localeCompare(b.start));
const anz = c => c.countryCode === 'AU' || c.countryCode === 'NZ';

test('default scope: the doctor\'s country when known, else the time zone (unknown counts as AU)', () => {
  assert.equal(HS.defaultScope({ known: false, timeZone: 'Australia/Sydney' }), 'ANZ');
  assert.equal(HS.defaultScope({ known: false, timeZone: 'Australia/Perth' }), 'ANZ');
  assert.equal(HS.defaultScope({ known: false, timeZone: 'Pacific/Auckland' }), 'ANZ');
  assert.equal(HS.defaultScope({ known: false, timeZone: '' }), 'ANZ');
  assert.equal(HS.defaultScope({ known: false, timeZone: 'Europe/London' }), '');
  assert.equal(HS.defaultScope({ known: false, timeZone: 'America/Chicago' }), '');
  assert.equal(HS.defaultScope({ known: true, country: 'New Zealand', timeZone: 'Europe/London' }), 'ANZ', 'a doctor abroad keeps home');
  assert.equal(HS.defaultScope({ known: true, country: 'United Kingdom', timeZone: 'Australia/Sydney' }), '');
});

test('local order: home country, then AU/NZ, then the rest; otherwise unchanged', () => {
  const L = [{ id: 'us', countryCode: 'US' }, { id: 'nz', countryCode: 'NZ' }, { id: 'gb', countryCode: 'GB' }, { id: 'au', countryCode: 'AU' }, { id: 'au2', countryCode: 'AU' }];
  assert.deepEqual(HS.localOrder(L, 'AU').map(c => c.id), ['au', 'au2', 'nz', 'us', 'gb']);
  assert.deepEqual(HS.localOrder(L, 'NZ').map(c => c.id), ['nz', 'au', 'au2', 'us', 'gb']);
  assert.deepEqual(HS.localOrder(L, 'GB').map(c => c.id), ['gb', 'nz', 'au', 'au2', 'us']);
});

test('bundled data: Home\'s first shelf and the first 12 Discover cards are AU/NZ in scope; Anywhere is today\'s list', () => {
  const home = HS.localOrder(HS.exampleConfs(ALL.filter(HS.isANZ), DAY, 12), 'AU');
  assert.ok(home.length >= 8 && home.every(anz), home.map(c => c.countryCode).join(','));
  assert.equal(home[0].countryCode, 'AU', 'home country first');
  const disc = UP.filter(HS.isANZ).slice(0, 12);
  assert.ok(disc.length === 12 && disc.every(anz));
  const before = HS.exampleConfs(ALL, DAY, 12);
  assert.ok(before.some(c => !anz(c)), 'Anywhere: the unfiltered shelf (what the audit saw)');
});

test('bundled data: an Emergency Medicine doctor\'s shelf in scope is EM and AU/NZ', () => {
  const em = UP.filter(c => c.specialty === 'Emergency Medicine'), inScope = HS.localOrder(em.filter(HS.isANZ), 'AU');
  assert.ok(inScope.length >= 3, 'enough AU/NZ EM meetings to fill the shelf');
  assert.ok(inScope.slice(0, 10).every(c => c.specialty === 'Emergency Medicine' && anz(c)));
});

test('app wiring: one switch, scope in Discover and Home, Upcoming CPD by specialty, no cross-specialty fill for a known doctor', () => {
  const app = read('app.js');
  assert.match(app, /\['ANZ', 'Australia & NZ'\], \['', 'Anywhere'\]/);
  assert.match(app, /else if \(!q && !UI\.country && !UI\.city && scope\(\) === 'ANZ'\) L = L\.filter\(isANZ\);/);
  assert.doesNotMatch(app, /c\.specialty === p\.specialty \|\| true/, 'Upcoming CPD filters by specialty');
  assert.match(app, /if \(r\.length < 4 && spec && !profileKnown\(\)\)/);
  assert.match(app, /SCOPE_KEY = 'hoggy\.scope'/);
});

test('F8: signed out, the time zone sets the country and state; unknown names none', () => {
  assert.deepEqual(HS.tzHome('Pacific/Auckland'), { country: 'New Zealand', code: 'NZ', state: '' });
  assert.deepEqual(HS.tzHome('Pacific/Chatham'), { country: 'New Zealand', code: 'NZ', state: '' });
  assert.equal(HS.tzHome('Australia/Perth').state, 'WA'); assert.equal(HS.tzHome('Australia/Brisbane').state, 'QLD');
  assert.equal(HS.tzHome('Australia/Hobart').state, 'TAS'); assert.equal(HS.tzHome('Australia/Darwin').state, 'NT');
  assert.equal(HS.tzHome('Australia/Adelaide').state, 'SA'); assert.equal(HS.tzHome('Australia/Melbourne').state, 'VIC');
  assert.equal(HS.tzHome('Australia/Sydney').state, 'NSW');
  assert.equal(HS.tzHome('Europe/London'), null); assert.equal(HS.tzHome(''), null);
  const nz = HS.localOrder(HS.exampleConfs(ALL.filter(HS.isANZ), DAY, 12), 'NZ'), k = nz.map(c => c.countryCode);
  assert.ok(k.includes('NZ') && k.lastIndexOf('NZ') < k.indexOf('AU'), 'NZ rows first for a New Zealander: ' + k.join(','));
  const app = read('app.js');
  assert.match(app, /const myRegion = \(\) => \{ if \(profileKnown\(\)\) return HC\.regionOf\(S\.profile\); const t = tzHome\(\); return t \? t\.state : ''; \};/);
});

test('N2 (r2): a home country leads the first shelf with up to 6 of its own rows, however many others come sooner', () => {
  const nzSpecs = d => new Set(ALL.filter(c => c.countryCode === 'NZ' && c.end >= d && c.listing !== 'course' && ['confirmed', 'unchecked'].includes(HS.dateEvidence(c))).map(c => c.specialty)).size;
  for (const d of ['2026-12-01', '2027-02-01', '2027-05-01', '2027-08-01', '2027-11-01']) {
    const k = HS.localOrder(HS.exampleConfs(ALL.filter(HS.isANZ), d, 12, 'NZ'), 'NZ').map(c => c.countryCode), lead = Math.min(6, nzSpecs(d));
    assert.ok(k.slice(0, lead).every(c => c === 'NZ'), d + ': ' + k.join(','));
    assert.ok(k.length >= 8, d + ': the shelf still fills');
  }
  /* a synthetic list where every Australian row is sooner: NZ still leads */
  const mk = (id, cc, start, specialty) => ({ id, countryCode: cc, start, end: start, specialty, ev: 'confirmed' });
  const L = [...Array(12)].map((_, i) => mk('au' + i, 'AU', '2027-01-' + String(10 + i), 'S' + i)).concat([mk('nz1', 'NZ', '2027-09-01', 'S1'), mk('nz2', 'NZ', '2027-10-01', 'S20')]);
  const out = HS.localOrder(HS.exampleConfs(L, '2027-01-01', 12, 'NZ'), 'NZ').map(c => c.id);
  assert.deepEqual(out.slice(0, 2), ['nz1', 'nz2']);
  assert.equal(out.length, 12);
  assert.deepEqual(HS.exampleConfs(L, '2027-01-01', 4).map(c => c.id), ['au0', 'au1', 'au2', 'au3'], 'no home: as before');
  assert.match(read('app.js'), /HS\.exampleConfs\(CONFS\.filter\(isANZ\), today\(\), 12, homePlace\(\)\)/);
});
