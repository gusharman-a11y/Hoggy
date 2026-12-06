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

test('item 2: Settings in sections that save on change; change password on the server; no confirm() or prompt() anywhere', () => {
  const app = read('app.js'), srv = read('server.js');
  assert.equal((app.match(/(?<![\w.])(confirm|prompt)\(/g) || []).length, 0, 'no browser pop-ups (backlog 16 done-check)');
  assert.match(app, /const SETTINGS_SECTIONS = \['profile', 'cpd', 'travel', 'claims', 'password'\];/);
  assert.match(app, /if \(t\.matches\('\[data-pf\]'\)\) \{ profileField\(t\); return; \}/, 'a field saves as it changes');
  assert.match(app, /if \(a === 'theme'\) \{ S\.profile\.theme = /, 'the theme applies at once');
  assert.match(app, /function ask\(text, ok = 'OK', danger = false, no = 'Cancel'\)/);
  assert.match(app, /'Keep trips from this device\?\\n\\nTrips or receipts from before you signed in\.', 'Add to account', false, 'Remove'\)\) !== false/, 'closing the sheet keeps the data');
  assert.match(app, /say\(r\.status === 403 \? 'Wrong password'/);
  assert.match(srv, /if \(p === '\/api\/password' && m === 'POST'\) \{/);
  assert.match(srv, /DELETE FROM sessions WHERE user_id=\? AND sid<>\?/, 'other sessions are signed out');
});

test('item 2: POST /api/password: wrong current 403, short new 400, then the new one signs in and other sessions end', async (t) => {
  const { spawn } = require('node:child_process'), os = require('node:os'), TDB = require('./_db.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-pw-')), port = require('./_port.js').freePort();
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT: String(port), HOGGY_DATA: dir, HOST: '127.0.0.1', ...TDB.isolate(t) }, stdio: 'ignore' });
  t.after(() => srv.kill());
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(B + '/healthz')).ok) break; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  const call = async (p, body, cookie) => { const r = await fetch(B + p, { method: 'POST', headers: { 'X-Requested-With': 'hoggy', 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) }); return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], body: await r.json().catch(() => ({})) }; };
  const email = `pw-${Date.now()}@example.com`, a = await call('/api/register', { email, password: 'first-password-1', name: 'P' });
  assert.equal(a.status, 201); const b = await call('/api/login', { email, password: 'first-password-1' });
  assert.equal((await call('/api/password', { current: 'nope-nope-nope', password: 'second-password-2' }, a.cookie)).status, 403);
  assert.equal((await call('/api/password', { current: 'first-password-1', password: 'short' }, a.cookie)).status, 400);
  assert.equal((await call('/api/password', { current: 'first-password-1', password: 'second-password-2' }, a.cookie)).status, 200);
  assert.equal((await call('/api/login', { email, password: 'first-password-1' })).status, 401);
  assert.equal((await call('/api/login', { email, password: 'second-password-2' })).status, 200);
  const me = async c => (await (await fetch(B + '/api/me', { headers: { Cookie: c } })).json()).user;
  assert.ok(await me(a.cookie), 'this session stays'); assert.equal(await me(b.cookie), null, 'the other session ended');
});

test('item 3: a course page starts in the doctor\'s state; places before waitlists on a day; no "0 courses" after a family', () => {
  const app = read('app.js');
  assert.match(app, /const st0 = q\.has\('state'\) \? q\.get\('state'\) \|\| '' : \(c0 === homePlace\(\) && myRegion\(\)\) \|\| '';/);
  assert.match(app, /if \(!L\.length && CUI\.stateAuto && CUI\.state && haveSessions\(CUI\.course\)\) \{ CUI\.state = '';/, 'a state with no session falls back to all states');
  assert.match(app, /const SEAT_RANK = \{ waitlist: 1, full: 2, closed: 3 \};/);
  assert.match(app, /\[\[my, my\], \['', 'All states'\]\]/);
  assert.match(app, /cards \|\| !\(q && fams\) \?/);
});

test('item 4: Add receipt folds the rest under More; certificate type-ahead; Show on passwords; 44 px on phones', () => {
  const app = read('app.js'), css = read('styles.css');
  assert.match(app, /<details class="rmore" id="rmore"/);
  assert.match(app, /form\.querySelectorAll\('\.rtax'\)\.forEach\(x => \{ x\.hidden = !aud; \}\); form\.querySelectorAll\('\.rnights'\)\.forEach\(x => \{ x\.hidden = !acc; \}\);/);
  assert.match(app, /<input id="ce1q" type="search"/); assert.doesNotMatch(app, /<select id="ce1" name="courseId"/);
  assert.match(app, /if \(a === 'pwshow'\)/);
  assert.match(css, /#main \.btn,#main \.segc button,#main \.segc a,#main \.seg a,#main \.subnav a\{min-height:44px\}/);
});

test('item 5a: "During conference" only when the dates truly overlap; one month alone is "dates to come"; beyond 150 km is further out', () => {
  const HT = require('../lib/trip.js'), HX = require('../lib/experiences.js'), vm = require('node:vm'), ctx = { window: {} };
  vm.runInNewContext(read('data/conferences.js'), ctx);
  const confs = ctx.window.HOGGY_CONFERENCES.filter(c => c.end >= '2026-12-06' && ['AU', 'NZ'].includes(c.countryCode) && c.datesConfirmed !== false);
  let during = 0, checked = 0;
  for (const c of confs) for (const e of HX.experiencesFor(c, { extraDays: 2 })) {
    checked++; const d = e.match.dates, label = HT.fitLabel(e, c);
    if (label !== 'During conference') continue; during++;
    assert.ok(d.start <= c.end && d.end >= c.start, `${c.id} · ${e.id}: labelled during but ${d.start}–${d.end}`);
    if (HT.monthOnly(e)) assert.ok(!HT.singleMonth(e) && d.start < c.start && d.end > c.end, `${c.id} · ${e.id}: a month-precision season must run on both sides`);
  }
  assert.ok(checked > 300 && during > 50, `${during} during of ${checked}`);
  /* the audit's cases: ANZCA ASM, Adelaide, 30 Apr to 4 May 2027 */
  const anzca = confs.find(c => c.id === 'anzca-asm'), items = HX.experiencesFor(anzca, { extraDays: 2 }), by = t => items.find(e => e.title.startsWith(t));
  if (by('McLaren Vale harvest')) assert.notEqual(HT.fitLabel(by('McLaren Vale harvest'), anzca), 'During conference', 'a season that ends as the meeting starts');
  if (by('Clare Valley Gourmet Week')) { assert.ok(HT.singleMonth(by('Clare Valley Gourmet Week'))); assert.notEqual(HT.fitLabel(by('Clare Valley Gourmet Week'), anzca), 'During conference'); }
  if (by('Flinders Ranges')) assert.ok(HT.farOut(by('Flinders Ranges')), 'Flinders Ranges is further out');
  const app = read('app.js');
  assert.match(app, /const near = list\.filter\(e => !HT\.farOut\(e\)\), far = list\.filter\(e => HT\.farOut\(e\)\), ordered = near\.concat\(far\)/, 'nothing over 150 km in the first list');
  assert.match(app, /if \(HT\.singleMonth\(e\)\) return fmtD\(d\.start, \{ month: 'long' \}\) \+ ', dates to come';/);
  assert.equal(HT.FAR_KM, 150); assert.equal(HT.driveHours(380), 6);
});

test('live h1 (r4): Server-Timing on responses; the page and the AU/NZ list cached at the edge; the bundle only at quality 11', () => {
  const srv = read('server.js');
  assert.match(srv, /'Server-Timing': `app;dur=\$\{appMs\(req\)\.toFixed\(1\)\}`/);
  assert.match(srv, /'Vercel-CDN-Cache-Control': 'public, max-age=300, stale-while-revalidate=86400'/, 'index.html at the edge (a deploy purges it)');
  assert.match(srv, /'Vercel-CDN-Cache-Control': 'public, max-age=60, stale-while-revalidate=600'/, 'the list part a minute at the edge');
  assert.match(srv, /\/immutable\/\.test\(cache\) && big \? \{ 'Vercel-CDN-Cache-Control': 'no-store' \} : \{\}/, 'the edge never keeps the quality-6 bundle');
  assert.match(srv, /pk\.q11 = true;/);
});
