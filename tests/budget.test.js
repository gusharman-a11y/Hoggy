'use strict';
/* The weight line (improve round 3, item 1): a first visit to Home, signed out in Australia, costs under 385 KB on the wire (the 400 KB Gate A less the offline worker's 15, which this cannot see; perf.js with the
   worker on is the judge).
   Fails the build when it does not. Sums what that visit asks for, compressed as the server sends it: the page, its script,
   styles and fonts, the AU/NZ part of the list (with the whole list's counts), the course catalogue, the make-a-trip-of-it
   file and the small account calls. The rest of the world is not part of it (the app asks for it when a page needs it:
   tests/e2e/improve-r3.js checks the browser never does on that visit). The browser timing gate is
   `node tests/e2e/perf.js <url> --budget 400,4000`. Run: node --test tests/budget.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), http = require('node:http');
const TDB = require('./_db.js');
const ROOT = path.join(__dirname, '..'), BUDGET = 385 * 1024; /* 400 less the offline worker's 15 KB, which this check cannot see (docs/pm/improve-review-r3.md) */

async function server(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-budget-')), port = require('./_port.js').freePort();
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT: String(port), HOGGY_DATA: dir, HOST: '127.0.0.1', ...TDB.isolate(t) }, stdio: 'ignore' });
  t.after(() => srv.kill());
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(B + '/healthz')).ok) break; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  return B;
}
/* bytes on the wire for one GET with Accept-Encoding: br (as a browser asks), headers included roughly */
const wire = url => new Promise((res, rej) => http.get(url, { headers: { 'Accept-Encoding': 'br, gzip', 'X-Requested-With': 'hoggy' } }, r => { let n = 0; r.on('data', d => n += d.length); r.on('end', () => res({ status: r.statusCode, bytes: n + 400, enc: r.headers['content-encoding'] || '' })); }).on('error', rej));

test('first visit to Home: under 385 KB, and the rest of the world is not part of it', async (t) => {
  const B = await server(t);
  const html = await (await fetch(B + '/')).text();
  const assets = [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="(\/?[^"]+\.(?:js|css|woff2)[^"]*)"/g)].map(m => '/' + m[1].replace(/^\//, ''));
  const calls = ['/api/conferences?view=slim&part=anz', '/api/courses', '/data/experiences/experiences.json', '/api/me', '/api/ratings', '/api/top-rated?limit=12'];
  const got = [];
  for (const u of ['/', ...new Set(assets), ...calls]) { const r = await wire(B + u); got.push([u, r.bytes, r.status]); }
  const total = got.reduce((a, x) => a + x[1], 0), kb = Math.round(total / 1024);
  const line = got.map(([u, b]) => `${u.split('?')[0]} ${Math.round(b / 1024)} KB`).join(' · ');
  assert.ok(assets.some(u => /bundle\.js|app\.js/.test(u)) && assets.some(u => /\.css/.test(u)), 'the page names its script and styles: ' + assets.join(', '));
  assert.ok(got.every(x => x[2] === 200), line);
  assert.ok(total < BUDGET, `first visit ${kb} KB, budget 385 KB: ${line}`);
  console.log(`# budget: first visit to Home ${kb} KB of 385 (${line})`);
  /* the AU/NZ part carries the whole list's counts, so Home needs nothing more for its numbers */
  const anz = await (await fetch(B + '/api/conferences?view=slim&part=anz', { headers: { 'X-Requested-With': 'hoggy' } })).json();
  assert.ok(anz.counts && anz.counts.conferences > anz.conferences.length && anz.counts.courseDates > 0, 'counts of the whole list');
  const rest = await wire(B + '/api/conferences?view=slim&part=rest');
  assert.ok(rest.bytes > 100 * 1024, 'the rest of the world is the weight this visit no longer pays (' + Math.round(rest.bytes / 1024) + ' KB)');
});
