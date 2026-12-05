'use strict';
/* Back goes back (improve backlog item 5): a conference has its own address, Discover keeps its search and filters in the
   address. The browser behaviour (Back, scroll, reload) is checked in tests/e2e/improve-r1.js 5; this pins the wiring.
   Run: node --test tests/back.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

test('opening a conference pushes #/conference/<id>; closing goes back; Back closes without re-rendering', () => {
  assert.match(app, /history\.pushState\(null, '', h\)/, 'openConf pushes the conference address');
  assert.match(app, /if \(a === 'open'\) \{[^\n]*return openConf\(id\); \}/, 'a card opens through openConf');
  for (const w of ["if (a === 'close') return dismissSheet();", "if (e.target === ov && md === ov) return dismissSheet();", "if (e.key === 'Escape' && !$('#overlay').hidden) dismissSheet();"]) assert.ok(app.includes(w), w);
  assert.match(app, /if \(SHEET\.hash && location\.hash === SHEET\.hash && !\$\('#overlay'\)\.hidden\) history\.back\(\); else closeOverlay\(\);/);
  assert.match(app, /if \(SHEET\.hash && location\.hash !== SHEET\.hash && location\.hash === SHEET\.under && !\$\('#overlay'\)\.hidden\) \{ const back = \{ hash: SHEET\.hash, under: SHEET\.under \}; SHEET\.hash = null; closeOverlay\(true\); SHEET\.back = back; return; \}/, 'Back to the page underneath: no render, no scroll to top');
  assert.match(app, /if \(m\[1\] === 'conference'\) return openConf\(id\);/, 'a loaded #/conference/<id> opens over Discover, with Back to it');
  assert.match(app, /const curHash = \(\) => SHEET\.hash && location\.hash === SHEET\.hash && SHEET\.under \? SHEET\.under : location\.hash;/, 'the page underneath stays the route while the sheet is open');
});

test('Discover search and filters round-trip through the address', () => {
  assert.match(app, /const DISC_KEYS = \['q', 'spec', 'region', 'country', 'city', 'when', 'from', 'to', 'hol', 'cpd', 'confirmed', 'sort', 'do'\];/);
  assert.match(app, /history\.replaceState\(null, '', discHash\(\)\)/, 'replaceState: typing does not add history entries');
  /* the encoder, run on its own */
  const src = app.match(/const DISC_KEYS[^\n]*\nconst DISC_DEF[^\n]*\nfunction discHash\(\)[^\n]*\nfunction readDiscHash[^\n]*/)[0];
  const make = new Function('UI', src + '\nreturn { discHash, readDiscHash };');
  const UI = { q: ' ANZCA Annual ', spec: 'All', region: 'Europe', country: '', city: '', when: '', from: '2027-02', to: '2027-04', hol: '', cpd: 0, confirmed: '', sort: 'date', do: '' };
  const f = make(UI);
  assert.equal(f.discHash(), '#/discover?q=ANZCA%20Annual&region=Europe&from=2027-02&to=2027-04');
  const UI2 = { ...UI, q: 'x', region: '', from: '', to: '' }, g = make(UI2);
  g.readDiscHash(new URLSearchParams('q=ANZCA%20Annual&region=Europe&from=2027-02&to=2027-04'));
  assert.deepEqual([UI2.q, UI2.region, UI2.from, UI2.to, UI2.cpd], ['ANZCA Annual', 'Europe', '2027-02', '2027-04', 0]);
  assert.equal(make({ ...UI, q: '', region: '', from: '', to: '' }).discHash(), '#/discover', 'defaults: a bare address');
  /* an old link (?month=2, before item 9) opens on the next March */
  const UI3 = { ...UI, from: '', to: '' }; make(UI3).readDiscHash(new URLSearchParams('month=2'));
  assert.ok(/^\d{4}-03$/.test(UI3.from) && UI3.to === UI3.from, UI3.from);
});

test('F9 and F10: no-hash pages, Forward, odd addresses; Back closes the filter sheet, search sheet and sign-in', () => {
  assert.match(app, /SHEET\.under = location\.hash; history\.pushState/, 'the bare address is a page too');
  assert.match(app, /if \(SHEET\.back && location\.hash === SHEET\.back\.hash && \$\('#overlay'\)\.hidden\)/, 'Forward reopens without a new entry');
  assert.match(app, /\(\[A-Za-z0-9-\]\{1,80\}\)\(\?:\[\?&\]\.\*\)\?\$/, 'capitals and a query string');
  assert.match(app, /history\.pushState\(\{ hoggySheet: kind \}, '', location\.href\)/);
  assert.match(app, /if \(on && !FS\.open\) pushModal\('filters'\);/);
  assert.match(app, /pushModal\('search'\);/); assert.match(app, /if \(fromPage\) pushModal\('signin'\);/);
});
