'use strict';
/* First load (improve backlog item 3): one copy of the conference list (the slim view), full rows on demand, content-hashed
   static URLs cached for a year, everything else revalidated by ETag (never stale after a deploy), text compressed.
   Run: node --test tests/load.test.js. The browser timings are measured by tests/e2e/perf.js. */
const test = require('node:test'), assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), vm = require('node:vm'), crypto = require('node:crypto'), zlib = require('node:zlib');
const TDB = require('./_db.js');
const HS = require('../stats.js');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ALL = (() => { const ctx = { window: {} }; vm.runInNewContext(read('data/conferences.js'), ctx); return ctx.window.HOGGY_CONFERENCES; })();

async function server(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-load-')), port = 20000 + Math.floor(Math.random() * 20000);
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT: String(port), HOGGY_DATA: dir, HOST: '127.0.0.1', ...TDB.isolate(t) }, stdio: 'ignore' });
  t.after(() => srv.kill());
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(B + '/healthz')).ok) break; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  return B;
}

test('slim list: what cards, filters and search read, with the date status worked out on the server', () => {
  const S = ALL.map(HS.slimConference);
  for (let i = 0; i < ALL.length; i++) {
    const c = ALL[i], s = S[i];
    assert.equal(s.ev, HS.dateEvidence(c), c.id); assert.equal(HS.dateEvidence(s), HS.dateEvidence(c), 'the app reads the same status from a slim row');
    for (const k of Object.keys(s)) assert.ok(HS.SLIM_KEEP.includes(k) || ['ev', 'datesConfirmed', 'cpdVerified', 'cpdHours', 'cpdBody', 'priceFrom', 'priceSourceUrl', 'attendees', 'attendeesSourceUrl'].includes(k), k);
    assert.equal(s.blurb, undefined); assert.equal(s.datesQuote, undefined); assert.equal(s.url, undefined);
  }
  const full = JSON.stringify(ALL).length, slim = JSON.stringify(S).length;
  assert.ok(slim < full * 0.5, `slim list ${slim} vs full ${full}`);
  assert.equal(HS.exampleConfs(S, '2026-12-01', 6).length, 6, 'Home examples work from slim rows');
});

test('server: one hashed script, immutable when the hash matches, revalidated otherwise, compressed', async (t) => {
  const B = await server(t);
  const r = await fetch(B + '/'), html = await r.text();
  assert.equal(r.headers.get('cache-control'), 'no-cache'); assert.ok(r.headers.get('etag'));
  assert.doesNotMatch(html, /data\/conferences\.js/, 'the 5 MB list is not a blocking script any more');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.equal(scripts.length, 1, 'one script: ' + scripts.join(', '));
  const m = scripts[0].match(/^\/bundle\.js\?v=([0-9a-f]{16})$/); assert.ok(m, scripts[0]);
  /* the hash is the content's: a deploy that changes any script changes the URL, so a year-long cache is safe */
  const src = read('index.html'), parts = [...src.matchAll(/<script src="([^"]+)"><\/script>/g)].map(x => read(x[1]));
  const { stripLineComments } = require('../server.js');
  assert.equal(crypto.createHash('sha256').update(stripLineComments(parts.join('\n;\n'))).digest('hex').slice(0, 16), m[1]);
  const b = await fetch(B + scripts[0], { headers: { 'Accept-Encoding': 'br' } });
  assert.equal(b.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(b.headers.get('content-encoding'), 'br');
  const stale = await fetch(B + '/bundle.js?v=0000000000000000');
  assert.equal(stale.headers.get('cache-control'), 'no-cache', 'an old hash is never cached for long');
  const css = html.match(/href="(\/styles\.css\?v=[0-9a-f]{16})"/); assert.ok(css, 'stylesheet hashed');
  const app = await fetch(B + '/app.js'), tag = app.headers.get('etag');
  assert.equal(app.headers.get('cache-control'), 'no-cache');
  assert.equal((await fetch(B + '/app.js', { headers: { 'If-None-Match': tag } })).status, 304);
  assert.equal((await fetch(B + '/', { headers: { 'If-None-Match': r.headers.get('etag') } })).status, 304, 'index.html: 304 when unchanged');
  assert.equal((await fetch(B + '/fonts/plex-sans-condensed-700.woff2')).headers.get('cache-control'), 'public, max-age=31536000, immutable');
});

test('server: /api/conferences?view=slim once, ETag 304, compressed; ?ids= gives full rows', async (t) => {
  const B = await server(t);
  const r = await fetch(B + '/api/conferences?view=slim', { headers: { 'Accept-Encoding': 'gzip, br' } });
  assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-cache'); assert.equal(r.headers.get('content-encoding'), 'br');
  const j = await r.json(), full = await (await fetch(B + '/api/conferences')).json();
  assert.equal(j.conferences.length, full.conferences.length);
  assert.ok(j.conferences.every(c => c.ev && c.blurb === undefined && c.datesQuote === undefined));
  const wire = +r.headers.get('content-length');
  assert.ok(wire > 0 && wire < 260e3, `slim list on the wire: ${wire} bytes`);
  assert.equal((await fetch(B + '/api/conferences?view=slim', { headers: { 'If-None-Match': r.headers.get('etag') } })).status, 304, 'second visit: 304');
  /* the two parts are the list split: every row once */
  const pa = await (await fetch(B + '/api/conferences?view=slim&part=anz')).json(), pb = await (await fetch(B + '/api/conferences?view=slim&part=rest')).json();
  assert.ok(pa.conferences.length > 50 && pa.conferences.every(c => c.countryCode === 'AU' || c.countryCode === 'NZ'));
  assert.ok(pb.conferences.every(c => c.countryCode !== 'AU' && c.countryCode !== 'NZ'));
  assert.deepEqual(pa.conferences.concat(pb.conferences).map(c => c.id).sort(), j.conferences.map(c => c.id).sort(), 'no row twice, none missing');
  const one = await (await fetch(B + '/api/conferences?ids=ranzcog-asm,swan-trauma-conference-2027,nope')).json();
  assert.deepEqual(one.conferences.map(c => c.id).sort(), ['ranzcog-asm', 'swan-trauma-conference-2027']);
  assert.ok(one.conferences.every(c => c.datesQuote && c.sourceUrl), 'full rows');
});

test('app: the list is requested once at start-up, the bundled file only as a fallback; trips wait for the list', () => {
  const app = read('app.js'), html = read('index.html');
  assert.doesNotMatch(html, /data\/conferences\.js/);
  assert.equal((app.match(/fetch\('\/api\/conferences\?view=slim&part=' \+ p/g) || []).length, 1, 'one place asks for the list');
  assert.match(app, /const LIST = DATA\.ready \? null : listPart\('anz'\);/, 'the AU/NZ part at start-up (r3 item 1)');
  assert.match(app, /if \(restNeeded\(\)\) ensureRest\(\);/, 'the rest alongside it when the page needs it, else when one does (ensureRest)');
  assert.match(app, /loadScript\('\/data\/conferences\.js'\)/);
  assert.match(app, /return !CONFS\.length \|\| !!byId\(t\.confId\)/, 'trips are never dropped because the list has not arrived');
  assert.doesNotMatch(app, /S\.trips = S\.trips\.filter\(keepTrip\); S\.saved = S\.saved\.filter\(id => CONFS\.some\(c => c\.id === id\)\);\nNET\.offline/, 'not filtered at start-up');
  assert.match(app, /const rs = rowState\(id\), full = rs === 'ok'; if \(rs === 'loading' && !FULL\.has\(id\)\) fillRow\(id\);/, 'a conference page draws at once and fetches its full row');
});

test('bundle: only comments on their own lines are taken out; strings and templates are untouched', () => {
  const { stripLineComments } = require('../server.js');
  const src = ["'use strict';", '/* a comment', '   over two lines */', 'const a = 1; /* kept: after code */', '// a line comment', 'const t = `<p>', '/* inside a template */', '// also inside', '</p>`;', '/* a */ const b = 2;', 'const s = "/* in a string */";'].join('\n');
  const out = stripLineComments(src);
  // the line comment after the kept trailing comment stays too: that line does not end in code, so the rule stays safe
  assert.equal(out, ["'use strict';", 'const a = 1; /* kept: after code */', '// a line comment', 'const t = `<p>', '/* inside a template */', '// also inside', '</p>`;', '/* a */ const b = 2;', 'const s = "/* in a string */";'].join('\n'));
  const html = read('index.html'), all = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => read(m[1])).join('\n;\n');
  const stripped = stripLineComments(all);
  assert.doesNotThrow(() => new vm.Script(stripped), 'the bundle still parses');
  assert.ok(stripped.length < all.length * 0.95);
});
