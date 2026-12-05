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
  assert.match(app, /if \(DATA\.ready && CONFS\.length && !haveRest\(\) && !REST\.failed && restNeeded\(\)\) ensureRest\(\);/, 'any page that needs it asks, once; after a failure only Try again');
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

test('item 3: "Event page" is the event\'s own page for every row whose source has a path; future trips book first', () => {
  const HS = require('../stats.js'), vm = require('node:vm'), ctx = { window: {} }; vm.runInNewContext(read('data/conferences.js'), ctx);
  const pathOf = u => { try { return new URL(u).pathname.replace(/\/+$/, ''); } catch (e) { return null; } };
  let n = 0;
  for (const c of ctx.window.HOGGY_CONFERENCES) if (c.sourceUrl && pathOf(c.sourceUrl)) { n++; assert.ok(pathOf(HS.eventUrl(c)), c.id + ': ' + HS.eventUrl(c)); }
  assert.ok(n > 4000, 'rows checked: ' + n);
  assert.equal(HS.eventUrl({ url: 'https://www.anzca.edu.au', sourceUrl: 'https://www.anzca.edu.au/events/asm' }), 'https://www.anzca.edu.au/events/asm');
  assert.equal(HS.eventUrl({ url: 'https://x.org/asm-2027', sourceUrl: 'https://x.org/news' }), 'https://x.org/asm-2027', 'a url with a path stays');
  const app = read('app.js');
  assert.doesNotMatch(app, /Official site|'In trips'/);
  assert.match(app, /if \(!c \|\| c\.start <= today\(\)\) return `<button class="btn sm primary" data-act="attend"/, '"Mark attended" from day one only');
  assert.match(app, /\$\{tripOver\(t\) \? 'Missing' : 'To book'\}/);
});

test('item 4: CPD by country: a target only where sourced or set, the NZ block for NZ, currency at sign-up, 24 hours asked once', () => {
  const app = read('app.js');
  assert.match(app, /const cpdGoal = \(\) => auDoc\(\) \|\| S\.profile\.cpdTargetSet \? \+S\.profile\.cpdTarget \|\| 0 : 0;/);
  assert.doesNotMatch(app, /of \$\{esc\(p\.cpdTarget\)\} h/, 'no "of 50" from the default profile');
  assert.match(app, /\$\{nzDoc\(\) \? nzPanel\(\) : ''\}/);
  assert.match(app, /currency: CURRENCY_OF\[HC\.countryCodeOf\(pr\.country\)\] \|\| S\.profile\.currency/);
  assert.match(app, /if \(h > 24 && w && w\.hidden\) \{ w\.hidden = false; w\.textContent = `\$\{h\} hours in one entry\? Save again to keep it\.`;/);
  assert.match(app, /if \(tg !== \+p\.cpdTarget\) p\.cpdTargetSet = true;/, 'a target typed in Settings counts');
});

test('item 5: one count (the server\'s, on the counting day) on Home, Discover and /about; one course-dates number; listed dates under Courses', () => {
  const app = read('app.js'), srv = read('server.js');
  assert.match(app, /st = HS \? NET\.counts \|\| HS\.homeStats\(CONFS, HS\.countDay\(\)\) : null/);
  assert.match(app, /ds = HS && HS\.discoverSummary \? NET\.counts \|\| HS\.discoverSummary\(CONFS, HS\.countDay\(\)\) : null/);
  assert.match(srv, /PAGES\.about\(req, n\)/); assert.match(read('lib/pages.js'), /function about\(req, counts\) \{\n  const s = counts \|\|/);
  assert.match(app, /<dt>Course dates<\/dt><dd>\$\{count\(ct\.sessions \+ \(st\.courseDates \|\| 0\)\)\}/);
  assert.match(app, /\$\{n0\(tot\.sessions \+ cdN\)\} course dates · /);
  assert.match(app, /<h2 id="cdH2">Listed course dates/);
});

test('S1: a past window says "That\'s in the past"; Where and the Australia & NZ switch are one choice', () => {
  const app = read('app.js');
  assert.match(app, /past = wins\.some\(w => w\.to < today\(\)\)/);
  assert.match(app, /<h2>That\\u2019s in the past<\/h2>/);
  assert.match(app, /\[\['anz', 'Australia & NZ', 'Region', 'globe'\], \['', 'Anywhere', 'All regions', 'globe'\]\]/);
  assert.match(app, /const whereOn = v => \{ const wk = whereKey\(\); return v === 'anz' \? !wk && scope\(\) === 'ANZ' : v === '' \? !wk && scope\(\) !== 'ANZ' : wk === v; \};/);
});

test('L3: the language guess catches more (the PM\'s misses), still nothing English, international or AU/NZ', () => {
  const { guessLang } = require('../lib/lang.js'), vm = require('node:vm'), ctx = { window: {} }; vm.runInNewContext(read('data/conferences.js'), ctx);
  const miss = [['FOMF Neurologie Refresher', 'DE', 'de'], ['DGAV: Cholezystektomie und Gallengangsrevision', 'DE', 'de'], ['61. DEGAM-Kongress 2027', 'DE', 'de'], ['Congresso Nazionale SIMG 2028', 'IT', 'it'],
    ['Grunnkurs C, del 2 - Helsefremmende arbeid', 'NO', 'no'], ['SFAR Urgences en réanimation', 'FR', 'fr'], ['Landelijke jNVMO-onderwijsdag 2028', 'NL', 'nl'], ['Österreichischer Impftag 2027', 'AT', 'de'], ['Dni Nadciśnienia Tętniczego i Cukrzycy 2027', 'PL', 'pl']];
  for (const [n, cc, l] of miss) assert.equal(guessLang({ name: n, countryCode: cc }), l, n);
  for (const [n, cc] of [['ESC Congress 2027', 'ES'], ['International Congress on Neurology', 'DE'], ['Neurologie 2027', 'US'], ['World Congress of Dermatology', 'IT'], ['Cardiology Update 2027', 'DE'], ['Lung Cancer Summit', 'DE']]) assert.equal(guessLang({ name: n, countryCode: cc }), '', n);
  const up = ctx.window.HOGGY_CONFERENCES.filter(c => c.end >= '2026-12-05' && c.listing !== 'course'), hid = up.filter(c => guessLang(c));
  assert.equal(hid.filter(c => ['US', 'GB', 'IE', 'AU', 'NZ', 'SG', 'IN', 'ZA'].includes(c.countryCode)).map(c => c.name).join(' | '), '', 'none in an English-speaking country (AU/NZ never)');
  assert.equal(hid.filter(c => /\b(European|International|World|Global|ESC|ESMO|EULAR)\b/.test(c.name)).map(c => c.name).join(' | '), '', 'no international meeting');
  assert.ok(hid.length > 950, 'more found than round 2 (828 conferences): ' + hid.length);
});
