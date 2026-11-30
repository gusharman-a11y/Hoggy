'use strict';
/* Itinerary (docs/pm/itinerary-spec.md). Slice 0: the forwarding address stays hidden unless mail is live, trip tags, and the
   fixture score tool. Run: node --test tests/itinerary.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), vm = require('node:vm');
const TDB = require('./_db.js');
const T = require('../lib/trip.js');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

async function startServer(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-it-')), port = 20000 + Math.floor(Math.random() * 30000);
  const env = { ...process.env, PORT: String(port), HOGGY_DATA: dir, HOST: '127.0.0.1', ...TDB.isolate(t), ...extra };
  for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', d => out += d); srv.stderr.on('data', d => out += d);
  t.after(() => srv.kill());
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(B + '/healthz')).ok) break; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  return { B, dir, env, log: () => out };
}
function client(B) {
  let cookie = '';
  const call = async (p, o = {}, h = {}) => { const r = await fetch(B + p, { ...o, headers: { 'X-Requested-With': 'hoggy', 'Content-Type': 'application/json', ...h, cookie } }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; let j = null; try { j = await r.clone().json(); } catch (e) { } return [r.status, j, r]; };
  return { call, register: (email, name) => call('/api/register', { method: 'POST', body: JSON.stringify({ email, password: 'correct-horse-battery', name }) }) };
}

/* ---------- slice 0: the forwarding address ---------- */
test('mail not live: /api/me says so, and no server page shows a forwarding address', async (t) => {
  const S = await startServer(t, { HOGGY_MAIL_LIVE: undefined, HOGGY_MAIL_DOMAIN: undefined }), c = client(S.B);
  const [s0, anon] = await c.call('/api/me'); assert.equal(s0, 200); assert.deepEqual(anon.mail, { live: false }); assert.equal(anon.user, null);
  const [s1, reg] = await c.register(`it${Date.now()}@example.com`, 'Sam'); assert.equal(s1, 201);
  const [, me] = await c.call('/api/me'); assert.deepEqual(me.mail, { live: false });
  const local = reg.user.inbox.split('@')[0], domain = reg.user.inbox.split('@')[1];
  assert.match(local, /^dr-[a-f0-9]{20}$/); assert.equal(domain, 'receipts.hoggy.app', 'the default domain, which may not be ours (spec 5.10 row 1)');
  const confs = (await (await fetch(S.B + '/api/conferences')).json()).conferences;
  const pages = ['/', '/privacy', '/terms', '/about', '/conferences/' + confs[0].id, '/courses/als2', '/robots.txt', '/sitemap.xml', '/manifest.webmanifest', '/no-such-page', '/app.js', '/index.html'];
  for (const p of pages) {
    const body = await (await fetch(S.B + p, { headers: { cookie: '' } })).text();
    assert.ok(!body.includes(local), p + ' shows the inbox'); assert.ok(!body.includes('@' + domain), p + ' shows the mail domain');
  }
  assert.match(S.log(), /address hidden in the app: HOGGY_MAIL_LIVE is not 1/);
});

test('mail live: HOGGY_MAIL_LIVE=1 turns the address on', async (t) => {
  const S = await startServer(t, { HOGGY_MAIL_LIVE: '1' }), c = client(S.B);
  assert.deepEqual((await c.call('/api/me'))[1].mail, { live: true });
});

test('app: every page reads the address through fwdAddr(), which is empty unless mail is live', () => {
  const src = read('app.js');
  /* the only read of a user's inbox address in the whole app */
  assert.deepEqual([...src.matchAll(/\.inbox\b/g)].length, 1, 'one read of .inbox');
  const fn = src.match(/const mailLive = [^\n]+\nconst fwdAddr = [^\n]+/); assert.ok(fn, 'mailLive and fwdAddr in app.js');
  const run = (NET) => { const ctx = { NET }; vm.runInNewContext(fn[0] + '\nthis.a = mailLive(); this.b = fwdAddr();', ctx); return [ctx.a, ctx.b]; };
  const user = { inbox: 'dr-0123456789abcdef0123@receipts.hoggy.app' };
  assert.deepEqual(run({ user, mail: { live: false } }), [false, '']);
  assert.deepEqual(run({ user, mail: undefined }), [false, ''], 'an old server without mail: hidden');
  assert.deepEqual(run({ user: null, mail: { live: true } }), [true, '']);
  assert.deepEqual(run({ user, mail: { live: true } }), [true, user.inbox]);
  /* Receipts: the forwarding panel only when live; otherwise the spec's line */
  const i = src.indexOf('  receipts() {'), body = src.slice(i, src.indexOf('  claims() {', i));
  assert.match(body, /addr = fwdAddr\(\)/);
  assert.match(body, /\$\{!mailLive\(\) \? '<div class="panel"><h2>Email import<\/h2><p style="color:var\(--muted\)">Coming soon<\/p><\/div>' : `<div class="panel"><h2>Forwarding address<\/h2>/);
  assert.match(src, /mailLive\(\) \? 'Photo, PDF or forwarded email\.' : 'Photo or PDF\.'/, 'the home page does not promise forwarding');
  assert.match(src, /NET\.mail = me\.mail \|\| \{ live: false \}/);
});

/* ---------- slice 0: trip tags ---------- */
test('trip tag: 3-12 [a-z0-9], conference short name plus two-digit year, unique per user', () => {
  const tag = (name, start, taken) => T.tripTag({ name, start }, taken);
  assert.equal(tag('CSANZ Annual Scientific Meeting 2027', '2027-08-05'), 'csanz27');
  assert.equal(tag('International Subarachnoid Haemorrhage Conference (ISAH26)', '2026-05-01'), 'isah26');
  assert.equal(tag('GP26', '2026-10-01'), 'gp26');
  assert.equal(tag('Engineering and Physical Sciences in Medicine Conference (EPSM 2026)', '2026-11-01'), 'epsm26');
  assert.equal(tag('Melanoma and Skin Cancer Trials Scientific Meeting 2026', '2026-03-01'), 'msctsm26');
  assert.equal(tag('Société française de cardiologie', '2027-01-01'), 'sfc27');
  assert.equal(tag('CSANZ 2027', '2027-01-01', new Set(['csanz27'])), 'csanz27b');
  assert.equal(tag('CSANZ 2027', '2027-01-01', ['csanz27', 'csanz27b']), 'csanz27c');
  assert.equal(tag('Royal Australasian College of Surgeons Annual Scientific Congress', '2027-05-01').length <= 12, true);
  /* every conference in the bundled list makes a valid tag */
  const ctx = { window: {} }; vm.runInNewContext(read('data/conferences.js'), ctx);
  for (const c of ctx.window.HOGGY_CONFERENCES) assert.ok(T.validTag(T.tripTag(c)), c.id + ' -> ' + T.tripTag(c));
  assert.equal(T.validTag('ab'), false); assert.equal(T.validTag('Csanz27'), false); assert.equal(T.validTag('csanz-27'), false); assert.equal(T.validTag('abcdefghijklm'), false);
  /* the app tags every trip on save and on boot, and fixes duplicates from a merge */
  const src = read('app.js');
  assert.match(src, /const save = \(\) => \{ ensureTags\(\);/);
  assert.match(src, /if \(ensureTags\(\)\) save\(\);/);
});

/* ---------- slice 0: the fixture score tool ---------- */
test('itinerary-score: runs on the committed corpus, prints the table, rejects malformed fixtures', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'itinerary-score.js')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^Itinerary score · reader: /); assert.match(r.stdout, /qantas\/return-gmail\s+booking\s+2/); assert.match(r.stdout, /wrong-and-filed 0 \(target 0\)/);
  const S = require('../tools/itinerary-score.js');
  assert.equal(S.checkExpected({ provenance: 'synthetic', type: 'booking', items: [] }), null);
  assert.match(S.checkExpected({ type: 'booking', items: [] }), /provenance/);
  assert.match(S.checkExpected({ provenance: 'real', type: 'booking', items: [] }), /provenance/);
  assert.match(S.checkExpected({ provenance: 'synthetic', type: 'negative', items: [{ kind: 'other', critical: {} }] }), /negative expects no items/);
  assert.match(S.checkExpected({ provenance: 'synthetic', type: 'booking', items: [{ kind: 'flight', critical: { flight: 'QF1' } }] }), /missing from, to, start, end, ref/);
  assert.match(S.checkExpected({ provenance: 'synthetic', type: 'booking', items: [{ kind: 'boat', critical: {} }] }), /unknown kind boat/);
  /* scoring: a filed item with a wrong critical field is wrong-and-filed; the same item waiting in review is not */
  const fx = { id: 'x/y', expected: { type: 'booking', items: [{ kind: 'flight', critical: { flight: 'QF504', from: 'SYD', to: 'BNE', start: '2027-03-04T07:05', end: '2027-03-04T08:35', ref: 'Q7XK2M' } }] } };
  const item = (over) => ({ kind: 'flight', review: 0, details: { flight: 'QF504' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-03-04T07:05', endLocal: '2027-03-04T08:35', providerRef: 'q7xk2m', ...over });
  assert.deepEqual([S.scoreOne(fx, [item()]).critOk, S.scoreOne(fx, [item()]).wrongFiled], [6, 0], 'references compare without case');
  assert.equal(S.scoreOne(fx, [item({ endLocal: '2027-03-04T09:35' })]).wrongFiled, 1);
  assert.equal(S.scoreOne(fx, [item({ endLocal: '2027-03-04T09:35', review: 1 })]).wrongFiled, 0);
  assert.equal(S.scoreOne({ id: 'n', expected: { type: 'negative', items: [] } }, [item()]).wrongFiled, 1, 'an item on a negative that filed itself');
  /* a malformed fixture folder makes the tool exit 1 */
  const bad = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-fx-')); fs.mkdirSync(path.join(bad, 'g'));
  fs.writeFileSync(path.join(bad, 'g', 'a.eml'), 'x'); fs.writeFileSync(path.join(bad, 'g', 'b.expected.json'), '{}');
  const rb = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'itinerary-score.js'), '--dir', bad], { encoding: 'utf8' });
  assert.equal(rb.status, 1); assert.match(rb.stdout, /g\/a\.eml: no a\.expected\.json/); assert.match(rb.stdout, /g\/b\.expected\.json: no fixture beside it/);
});
