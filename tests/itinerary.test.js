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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-it-')), port = require('./_port.js').freePort();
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
  const email = `it${Date.now()}@example.com`, [s1, reg, r1] = await c.register(email, 'Sam'); assert.equal(s1, 201);
  const [, me, r2] = await c.call('/api/me'); assert.deepEqual(me.mail, { live: false });
  const [s3, lg, r3] = await client(S.B).call('/api/login', { method: 'POST', body: JSON.stringify({ email, password: 'correct-horse-battery' }) }); assert.equal(s3, 200);
  /* the address itself, from the database: the API no longer hands it out (review r1, fix 1) */
  const local = TDB.PG ? (await TDB.pgQuery(`SELECT inbox FROM ${S.env.HOGGY_PG_SCHEMA}.users WHERE email=$1`, [email]))[0].inbox
    : (() => { const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(path.join(S.dir, 'hoggy.db')); const v = d.prepare('SELECT inbox FROM users WHERE email=?').get(email).inbox; d.close(); return v; })();
  const domain = 'receipts.hoggy.app'; /* the default domain, which may not be ours (spec 5.10 row 1) */
  assert.match(local, /^dr-[a-f0-9]{20}$/);
  for (const [name, j, r] of [['register', reg, r1], ['/api/me', me, r2], ['login', lg, r3]]) {
    assert.equal(j.user.inbox, null, name + ': inbox is null while mail is not live');
    const body = JSON.stringify(j); assert.ok(!body.includes(local) && !body.includes(domain), name + ' body has no address'); void r;
  }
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
  const [, reg] = await c.register(`live${Date.now()}@example.com`, 'Sam'); assert.match(reg.user.inbox, /^dr-[a-f0-9]{20}@receipts\.hoggy\.app$/);
  assert.equal((await c.call('/api/me'))[1].user.inbox, reg.user.inbox);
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

/* ---------- slice 1: model and time ---------- */
const I = require('../lib/itinerary.js');
const NOW = Date.parse('2026-12-01T00:00:00Z');

test('Gate 5.3 in four process zones (UTC, Los Angeles, Brisbane, Auckland): every row passes and the results are identical', () => {
  const zones = ['UTC', 'America/Los_Angeles', 'Australia/Brisbane', 'Pacific/Auckland'], digests = [], offsets = new Set();
  for (const tz of zones) {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-tz-')), 'digest.json');
    const env = { ...process.env, TZ: tz, HOGGY_TZ_DIGEST: f }; delete env.NODE_TEST_CONTEXT; /* a plain run, not a subtest of this one */
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', path.join(__dirname, 'itinerary-time.test.js')], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, `TZ=${tz}:\n${r.stdout.split('\n').filter(l => /^not ok|error|expected|actual/.test(l.trim())).join('\n')}`);
    assert.match(r.stdout, /# pass 14\n# fail 0/, tz);
    digests.push(fs.readFileSync(f, 'utf8'));
    offsets.add(spawnSync(process.execPath, ['-e', 'console.log(new Date(Date.UTC(2027,0,15)).getTimezoneOffset())'], { env: { ...process.env, TZ: tz }, encoding: 'utf8' }).stdout.trim());
  }
  assert.equal(offsets.size, 4, 'the four processes really ran in four different zones');
  for (let i = 1; i < digests.length; i++) assert.equal(digests[i], digests[0], `${zones[i]} differs from UTC`);
  assert.ok(JSON.parse(digests[0]).length >= 15);
});

test('data: airports.json and place-tz.json name their source and licence, every zone is real, sized for a serverless bundle', () => {
  const air = require('../data/airports.json'), pl = require('../data/place-tz.json');
  for (const d of [air, pl]) { assert.match(d.source, /IANA tz/); assert.match(d.licence, /[Pp]ublic domain/); }
  assert.match(air.source, /OurAirports/); assert.deepEqual(air.fields, ['iata', 'name', 'city', 'country', 'lat', 'lng', 'tz']);
  assert.ok(air.rows.length >= 400, 'at least 400 airports (spec 4.5)');
  assert.ok(fs.statSync(path.join(ROOT, 'data', 'airports.json')).size < 200e3, 'under 200 KB');
  const codes = new Set(); for (const r of air.rows) { assert.match(r[0], /^[A-Z]{3}$/); assert.ok(!codes.has(r[0]), 'duplicate ' + r[0]); codes.add(r[0]); assert.ok(I.zoneOk(r[6]), r[0] + ' ' + r[6]); }
  for (const r of pl.rows) assert.ok(I.zoneOk(r[3]), r[0] + ' ' + r[3]);
  assert.ok(air.rows.filter(r => r[3] === 'AU').length >= 100 && air.rows.filter(r => r[3] === 'NZ').length >= 20, 'AU and NZ airports with scheduled services');
  for (const c of ['SYD', 'MEL', 'BNE', 'PER', 'ADL', 'HBA', 'DRW', 'CBR', 'OOL', 'CNS', 'TSV', 'AKL', 'WLG', 'CHC', 'ZQN', 'DUD', 'NAN', 'SIN', 'HKG', 'DXB', 'LAX', 'LHR', 'HND', 'DPS']) assert.ok(I.airport(c), c);
  assert.equal(I.airport('BHQ').tz, 'Australia/Broken_Hill'); assert.equal(I.airport('bne').tz, 'Australia/Brisbane'); assert.equal(I.airport('ZZZ'), null);
});

test('validate: kinds, fields kept, card, passport and frequent flyer numbers dropped, hard errors and problems', () => {
  const v = I.validate({ kind: 'flight', details: { flight: 'qf 0504', seat: '14C', passport: 'PA1234567', ff_number: '1234567', passengers: ['MR SAM EXAMPLE'], terminal_from: 'T3' }, from: { code: 'syd' }, to: { code: 'BNE' }, startLocal: '2027-03-04T07:05', endLocal: '2027-03-04T08:35', providerRef: ' q7xk2m ', title: 'Card 4111 1111 1111 1111' }, { now: NOW });
  assert.deepEqual(v.errors, {}); assert.deepEqual(v.problems, {});
  assert.deepEqual(v.item.details, { flight: 'QF504', passengers: ['MR SAM EXAMPLE'], seat: '14C', terminal_from: 'T3' });
  assert.equal(v.item.providerRef, 'Q7XK2M'); assert.equal(v.item.title, 'QF504 SYD to BNE', 'a card number in the title is dropped'); assert.equal(v.item.from.code, 'SYD');
  assert.equal(I.validate({ kind: 'other', title: 'Passport number E1234567', startLocal: '2027-03-04' }, { now: NOW }).errors.title, 'Required', 'a passport line never lands');
  assert.equal(I.secret('Visa 4111-1111-1111-1111'), true); assert.equal(I.secret('Booking 1234567890'), false, 'a 10-digit booking number stays');
  assert.equal(I.validate({ kind: 'boat' }).errors.kind, 'Pick a kind');
  assert.equal(I.validate({ kind: 'flight', details: { flight: 'QF1' }, from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-02-30T07:00' }, { now: NOW, typed: true }).errors.startLocal, 'Check the date and time');
  assert.equal(I.validate({ kind: 'flight', details: { flight: 'QF1' }, from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-03-04T10:00', endLocal: '2027-03-04T09:00' }, { now: NOW, typed: true }).errors.endLocal, 'Arrives before it leaves');
  /* imports: a critical field missing, or a flight of 25 h, waits; a typed one with only the doctor's own gaps does not */
  const imp = I.validate({ kind: 'flight', details: { flight: 'QF1' }, from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-03-04T07:00', endLocal: '2027-03-04T08:30' }, { now: NOW });
  assert.equal(imp.review, true); assert.match(imp.problems.critical, /ref/);
  assert.equal(I.validate(imp.item, { now: NOW, typed: true }).review, false);
  assert.equal(I.validate({ kind: 'flight', details: { flight: 'QF1' }, from: { code: 'SYD' }, to: { code: 'LHR' }, startLocal: '2027-03-04T07:00', endLocal: '2027-03-05T08:30', providerRef: 'A' }, { now: NOW }).problems.endLocal, 'Check the times');
  assert.equal(I.validate({ kind: 'stay', title: 'X', startLocal: '2027-03-01', endLocal: '2027-05-15', providerRef: 'A' }, { now: NOW }).problems.endLocal, 'Over 60 nights');
  assert.equal(I.validate({ kind: 'stay', title: 'X', to: { addr: 'Sydney' }, startLocal: '2028-06-01', endLocal: '2028-06-03', providerRef: 'A' }, { now: NOW }).problems.startLocal, 'Check the dates', 'more than 400 days ahead');
  /* a zone the doctor picked counts only where none can be derived */
  const z = I.validate({ kind: 'transfer', title: 'Shuttle', from: { name: 'Somewhere unknown' }, startLocal: '2027-03-04T10:00', startTz: 'Pacific/Fiji' }, { now: NOW, typed: true });
  assert.equal(z.item.startTz, 'Pacific/Fiji'); assert.equal(z.review, false);
  assert.equal(I.validate({ kind: 'transfer', title: 'Shuttle', from: { name: 'Somewhere unknown' }, startLocal: '2027-03-04T10:00' }, { now: NOW, typed: true }).problems.startLocal, 'Pick a time zone');
  assert.equal(I.validate({ kind: 'flight', details: { flight: 'QF1' }, from: { code: 'BNE' }, to: { code: 'SYD' }, startLocal: '2027-03-04T10:00', startTz: 'Pacific/Fiji' }, { now: NOW, typed: true }).item.startTz, 'Australia/Brisbane');
  assert.equal(I.validate({ kind: 'transfer', title: 'x', startLocal: '2027-03-04T10:00', startTz: 'Not/AZone' }, { now: NOW, typed: true }).item.startTz, null);
});

test('dedupe keys (4.3) and critical fields', () => {
  const k = x => I.dedupeKey(I.validate(x, { now: NOW, typed: true }).item);
  assert.equal(k({ kind: 'flight', details: { flight: 'QF 504' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-03-04T07:05' }), 'flight|QF504|SYD|2027-03-04');
  assert.equal(k({ kind: 'stay', title: 'The Harbour View Hotel', startLocal: '2027-03-14', endLocal: '2027-03-17' }), k({ kind: 'stay', title: 'Harbour View', startLocal: '2027-03-14', endLocal: '2027-03-17' }), 'agent and hotel emails name the property differently');
  assert.equal(k({ kind: 'car', provider: 'Avis', providerRef: 'ab12', startLocal: '2027-03-04T09:00' }), 'car|avis|AB12');
  assert.equal(k({ kind: 'rail', provider: 'NSW TrainLink', from: { name: 'Central' }, startLocal: '2027-03-04T09:00' }), 'rail|nsw trainlink|central|2027-03-04T09:00');
  assert.equal(k({ kind: 'event', title: 'CSANZ ASM', details: { conf_id: 'csanz-2027' }, startLocal: '2027-08-05' }), 'event|csanz-2027|2027-08-05');
  assert.deepEqual(Object.keys(I.criticalOf({ kind: 'car', from: {}, to: {} })), I.CRITICAL.car);
  assert.deepEqual(require('../tools/itinerary-score.js').checkExpected({ provenance: 'synthetic', type: 'booking', items: [{ kind: 'car', critical: Object.fromEntries(I.CRITICAL.car.map(k => [k, 'x'])) }] }), null, 'the score tool reads CRITICAL from lib/itinerary.js');
});

test('connectors: airport -> hotel (hire car preset), hotel -> venue on Day 1, hotel -> airport; a dismissed one stays gone', () => {
  const t = x => ({ ...I.validate(x, { now: NOW, typed: true }).item, status: 'active' });
  const items = [
    { ...t({ kind: 'flight', details: { flight: 'VA920' }, from: { code: 'MEL' }, to: { code: 'BNE' }, startLocal: '2027-05-01T21:00', endLocal: '2027-05-01T23:20' }), id: 'f1' },
    { ...t({ kind: 'stay', title: 'River Hotel', to: { name: 'River Hotel', addr: '1 Eagle St, Brisbane QLD 4000' }, startLocal: '2027-05-02', endLocal: '2027-05-05' }), id: 's1' },
    { ...t({ kind: 'car', provider: 'Avis', from: { code: 'BNE' }, to: { code: 'BNE' }, startLocal: '2027-05-01T23:45', endLocal: '2027-05-05T10:00' }), id: 'c1' },
    { ...t({ kind: 'flight', details: { flight: 'VA931' }, from: { code: 'BNE' }, to: { code: 'MEL' }, startLocal: '2027-05-05T13:00', endLocal: '2027-05-05T15:25' }), id: 'f2' }];
  const conf = { id: 'x', name: 'Update', start: '2027-05-02', end: '2027-05-04', city: 'Brisbane', country: 'AU', venue: 'Brisbane Convention Centre' };
  const cons = legs => I.timeline(items, { conf, legs }).flatMap(d => d.rows).filter(r => r.type === 'connector').map(r => [r.key, `${r.fromLabel} -> ${r.toLabel}`, r.mode]);
  assert.deepEqual(cons({}), [['arr:f1:s1', 'Brisbane -> River Hotel', 'car'], ['venue:s1', 'River Hotel -> Brisbane Convention Centre', null], ['dep:s1:f2', 'River Hotel -> Brisbane', null]]);
  assert.deepEqual(cons({ 'venue:s1': 'dismissed', 'dep:s1:f2': 'taxi' }).map(c => c[0] + ':' + c[2]), ['arr:f1:s1:car', 'dep:s1:f2:taxi']);
  /* no venue stored: no hotel -> venue connector, never a city centre standing in */
  assert.deepEqual(I.timeline(items, { conf: { ...conf, venue: '' } }).flatMap(d => d.rows).filter(r => r.type === 'connector').map(r => r.key), ['arr:f1:s1', 'dep:s1:f2']);
  /* a cancelled flight gets no connector but is still listed */
  const cx = items.map(x => x.id === 'f2' ? { ...x, status: 'cancelled' } : x), rows = I.timeline(cx, { conf }).flatMap(d => d.rows);
  assert.ok(rows.some(r => r.id === 'f2')); assert.ok(!rows.some(r => r.key === 'dep:s1:f2'));
  /* personal days from the trip plan */
  const days = I.timeline(items, { conf, plan: { after: 1 } });
  assert.equal(days.find(d => d.date === '2027-05-05').personal, true); assert.equal(days.find(d => d.date === '2027-05-03').personal, false);
});

/* ---------- slice 1: item API ---------- */
test('item API: typed items, version (409), edit and confirm, move, hide, cross-user 404, delete, account deletion', async (t) => {
  const S = await startServer(t), a = client(S.B), b = client(S.B);
  await a.register(`ia${Date.now()}@example.com`, 'A'); await b.register(`ib${Date.now()}@example.com`, 'B');
  const post = (c, body) => c.call('/api/itinerary/items', { method: 'POST', body: JSON.stringify(body) });
  const patch = (c, id, body) => c.call('/api/itinerary/items/' + id, { method: 'PATCH', body: JSON.stringify(body) });
  assert.equal((await client(S.B).call('/api/itinerary'))[0], 401, 'signed in only');
  assert.equal((await a.call('/api/itinerary/items', { method: 'POST', body: '{}' }, { 'X-Requested-With': '' }))[0], 403, 'CSRF header');

  /* a flight, typed */
  const fl = { kind: 'flight', tripId: 't1', details: { flight: 'QF504', seat: '14C' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-01-15T10:00', endLocal: '2027-01-15T10:30', providerRef: 'Q7XK2M' };
  const [s1, j1] = await post(a, fl); assert.equal(s1, 201, JSON.stringify(j1));
  const it = j1.item;
  assert.match(it.id, /^[a-f0-9]{24}$/); assert.equal(it.version, 1); assert.equal(it.review, 0); assert.deepEqual(it.reasons, []);
  assert.deepEqual([it.startTz, it.endTz, it.startUtc, it.endUtc], ['Australia/Sydney', 'Australia/Brisbane', Date.parse('2027-01-14T23:00:00Z'), Date.parse('2027-01-15T00:30:00Z')]);
  assert.equal(it.fieldsSrc.startLocal.src, 'user'); assert.equal(it.fieldsSrc.details.how, 'user');
  /* hard errors are 400 with the field */
  const [s2, j2] = await post(a, { ...fl, endLocal: '2027-01-15T08:00' }); assert.equal(s2, 400); assert.equal(j2.fields.endLocal, 'Arrives before it leaves');
  assert.equal((await post(a, { kind: 'stay', title: 'H', startLocal: '2027-01-17', endLocal: '2027-01-15' }))[1].error, 'Check-out is before check-in');
  assert.equal((await post(a, { ...fl, tripId: '../x' }))[0], 400);
  /* problems save the item in review */
  const [, j3] = await post(a, { ...fl, to: { code: 'ZZZ' }, tripId: 't1' });
  assert.equal(j3.item.review, 1); assert.deepEqual(j3.item.reasons, ['Check details']); assert.equal(j3.problems.to, 'Unknown airport'); assert.equal(j3.item.endUtc, null);
  const [, j4] = await post(a, { ...fl, startLocal: '2027-10-03T02:30', endLocal: '2027-10-03T04:00', tripId: 't2' });
  assert.equal(j4.item.review, 1); assert.equal(j4.problems.startLocal, 'That time falls in a clock change. Check it');

  /* list: by trip and all, review count */
  const [, l1] = await a.call('/api/itinerary?trip=t1'); assert.equal(l1.items.length, 2); assert.equal(l1.review, 1);
  const [, l2] = await a.call('/api/itinerary'); assert.equal(l2.items.length, 3); assert.equal(l2.review, 2); assert.deepEqual(l2.sources, []);

  /* edit needs the version; a stale one is 409 with the current item */
  assert.equal((await patch(a, it.id, { set: { endLocal: '2027-01-15T10:45' } }))[0], 400, 'version required');
  const [s5, j5] = await patch(a, it.id, { version: 1, set: { endLocal: '2027-01-15T10:45' } }); assert.equal(s5, 200);
  assert.equal(j5.item.version, 2); assert.equal(j5.item.endUtc, Date.parse('2027-01-15T00:45:00Z')); assert.equal(j5.item.details.seat, '14C', 'unsent fields stay');
  const [s6, j6] = await patch(a, it.id, { version: 1, set: { endLocal: '2027-01-15T11:00' } }); assert.equal(s6, 409); assert.equal(j6.version, 2); assert.equal(j6.item.endLocal, '2027-01-15T10:45');
  assert.equal((await patch(a, it.id, { version: 2, set: { endLocal: '2027-01-15T08:00' } }))[1].fields.endLocal, 'Arrives before it leaves');
  /* fixing the unknown airport clears "Check details" on a typed item; "Looks right" clears review */
  const [, j7] = await patch(a, j3.item.id, { version: 1, set: { to: { code: 'BNE' } } }); assert.equal(j7.item.review, 0); assert.deepEqual(j7.item.reasons, []); assert.equal(j7.item.endTz, 'Australia/Brisbane');
  const [, j8] = await patch(a, j4.item.id, { version: 1, confirm: true }); assert.equal(j8.item.review, 0); assert.equal(j8.item.version, 2);
  /* move to another trip, unfile, hide from the shared link */
  const [, j9] = await patch(a, it.id, { version: 2, tripId: 't9', hideShared: true }); assert.equal(j9.item.tripId, 't9'); assert.equal(j9.item.hideShared, true);
  assert.equal((await patch(a, it.id, { version: 3, tripId: null }))[1].item.tripId, null);
  assert.equal((await patch(a, it.id, { version: 4, tripId: 'bad trip' }))[0], 400);

  /* another user: 404 on every route, nothing listed */
  assert.deepEqual((await b.call('/api/itinerary'))[1].items, []);
  assert.equal((await b.call('/api/itinerary?trip=t1'))[1].items.length, 0);
  assert.equal((await patch(b, it.id, { version: 4, confirm: true }))[0], 404);
  assert.equal((await b.call('/api/itinerary/items/' + it.id, { method: 'DELETE' }))[0], 404);
  assert.equal((await patch(b, 'not-an-id', { version: 1 }))[0], 404);
  assert.equal((await a.call('/api/itinerary/items/' + it.id))[0], 404, 'no GET on one item');
  assert.equal((await a.call('/api/itinerary/nope'))[0], 404);

  /* delete */
  assert.equal((await a.call('/api/itinerary/items/' + it.id, { method: 'DELETE' }))[0], 200);
  assert.equal((await a.call('/api/itinerary/items/' + it.id, { method: 'DELETE' }))[0], 404);
  assert.equal((await a.call('/api/itinerary'))[1].items.length, 2);

  /* account deletion takes the items with it */
  const [, bi] = await post(b, { kind: 'other', title: 'Dinner', startLocal: '2027-01-16T19:00', from: { name: 'Sydney' } }); assert.equal(bi.item.startTz, 'Australia/Sydney');
  assert.equal((await b.call('/api/account', { method: 'DELETE', body: JSON.stringify({ password: 'correct-horse-battery' }) }))[0], 200);
  if (TDB.PG) assert.equal((await TDB.pgQuery(`SELECT COUNT(*)::int n FROM ${S.env.HOGGY_PG_SCHEMA}.itin_items WHERE id=$1`, [bi.item.id]))[0].n, 0);
  else { const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(path.join(S.dir, 'hoggy.db')); assert.equal(d.prepare('SELECT COUNT(*) n FROM itin_items WHERE id=?').get(bi.item.id).n, 0); d.close(); }
});

/* ---------- review r1 (docs/pm/itinerary-review-r1.md), fixes 2 to 8 ---------- */
test('fix 2: an Australian state and postcode decide the zone before any name; conflicting names give unknown', () => {
  const z = p => (I.zoneOf(p) || {}).tz || null;
  const rows = [
    [{ addr: '100 Melbourne St, South Brisbane QLD 4101' }, 'Australia/Brisbane'],
    [{ name: 'Brisbane St Apartments', addr: '12 Brisbane St, Perth WA 6000' }, 'Australia/Perth'],
    [{ name: 'The Adelaide Hotel', addr: '1 Ann St, Brisbane QLD 4000' }, 'Australia/Brisbane'],
    [{ addr: 'Wellington NSW 2820' }, 'Australia/Sydney'],
    [{ addr: 'Hamilton VIC 3300' }, 'Australia/Melbourne']];
  for (const [p, tz] of rows) assert.equal(z(p), tz, JSON.stringify(p));
  assert.ok([null, 'Australia/Hobart'].includes(z({ name: 'Queenstown, Tasmania' })), 'Queenstown, Tasmania: Hobart or unknown, never Auckland');
  assert.equal(z({ name: 'Coolangatta & Tweed Heads Golf Club' }), null, 'two places on two clocks: unknown');
  /* these keep working */
  assert.equal(z({ city: 'Tweed Heads', country: 'AU' }), 'Australia/Sydney'); assert.equal(z({ city: 'Kingscliff', country: 'AU' }), 'Australia/Sydney');
  assert.equal(z({ city: 'Coolangatta', country: 'AU' }), 'Australia/Brisbane'); assert.equal(z({ addr: 'Broken Hill NSW 2880' }), 'Australia/Broken_Hill');
  assert.equal(z({ addr: 'Lord Howe Island NSW 2898' }), 'Australia/Lord_Howe'); assert.equal(z({ addr: '1 Hobart St, Tweed Heads NSW 2485' }), 'Australia/Sydney');
  assert.equal(z({ name: 'Darwin Convention Centre', addr: '10 Stokes Hill Rd, Darwin City NT 0800' }), 'Australia/Darwin');
  assert.equal(z({ addr: '12 Sydney Rd, Brunswick VIC 3056' }), 'Australia/Melbourne');
});

test('fix 3: no AU or NZ zone for overseas namesakes; countries in full are mapped or dropped, never cut; conference rows as stored keep their zone', () => {
  const z = p => (I.zoneOf(p) || {}).tz || null;
  for (const t of ['Sydney, Nova Scotia', 'Perth, Scotland', 'Newcastle upon Tyne', 'Hamilton, Bermuda', 'Melbourne, Florida', 'Brisbane, California', 'Auckland Park, Johannesburg'])
    for (const k of ['city', 'name', 'addr']) assert.equal(z({ [k]: t }), null, `${k}: ${t}`);
  assert.equal(z({ addr: 'Perth, Scotland', country: 'GB' }), null);
  assert.equal(z({ city: 'Hamilton' }), null, 'a bare name shared with places overseas, no country: unknown');
  assert.equal(z({ city: 'Hamilton', country: 'NZ' }), 'Pacific/Auckland');
  assert.deepEqual([I.ccOf('New Zealand'), I.ccOf('Australia'), I.ccOf('Austria'), I.ccOf('United Kingdom'), I.ccOf('nz'), I.ccOf('')], ['NZ', 'AU', null, null, 'NZ', null]);
  const stay = (to) => I.validate({ kind: 'stay', title: 'Hotel', to, startLocal: '2027-03-14', endLocal: '2027-03-17' }, { now: NOW, typed: true }).item;
  assert.equal(stay({ city: 'Auckland', country: 'New Zealand' }).startTz, 'Pacific/Auckland');
  assert.equal(stay({ city: 'Auckland', country: 'New Zealand' }).to.country, 'NZ');
  assert.equal(stay({ city: 'Vienna', country: 'Austria' }).to.country, undefined, 'Austria is not stored as AU');
  assert.equal(stay({ city: 'Vienna', country: 'Austria' }).startTz, null);
  assert.equal(stay({ city: 'Perth', country: 'United Kingdom' }).startTz, null);
  /* every AU and NZ conference row, passed to timeline() exactly as stored */
  const ctx = { window: {} }; vm.runInNewContext(read('data/conferences.js'), ctx);
  const rows = ctx.window.HOGGY_CONFERENCES.filter(c => c.countryCode === 'AU' || c.countryCode === 'NZ'), none = [];
  assert.ok(rows.length > 200);
  for (const c of rows) { const r = I.timeline([], { conf: c })[0].rows[0]; if (!r.tz) none.push(c.id + ' ' + c.city); }
  assert.deepEqual(none, []);
  assert.equal(I.timeline([], { conf: { ...rows.find(c => c.city === 'Auckland'), countryCode: undefined } })[0].rows[0].tz, 'Pacific/Auckland', 'country "New Zealand" in full');
});

test('fix 4: airport zones against a reference of UTC offsets (January and July 2027)', () => {
  /* offsets in minutes, from each place's legal time, written down independently of tools/build-airports.js */
  const REF = { SYD: [660, 600], MEL: [660, 600], CBR: [660, 600], BNE: [600, 600], OOL: [600, 600], CNS: [600, 600], ADL: [630, 570], BHQ: [630, 570], PER: [480, 480], DRW: [570, 570], ASP: [570, 570],
    HBA: [660, 600], LDH: [660, 630], AKL: [780, 720], ZQN: [780, 720], CHC: [780, 720], CHT: [825, 765], NLK: [720, 660], NAN: [720, 720], NOU: [660, 660], POM: [600, 600], BUA: [660, 660], RAB: [600, 600],
    PPT: [-600, -600], FGU: [-600, -600], HOI: [-600, -600], NHV: [-570, -570], GMR: [-540, -540], AMQ: [540, 540], DJJ: [540, 540], DPS: [480, 480], UPG: [480, 480], CGK: [420, 420], KNO: [420, 420],
    SIN: [480, 480], KUL: [480, 480], HKG: [480, 480], PVG: [480, 480], NRT: [540, 540], ICN: [540, 540], BKK: [420, 420], MNL: [480, 480], DEL: [330, 330], DXB: [240, 240], DOH: [180, 180],
    LHR: [0, 60], CDG: [60, 120], FRA: [60, 120], MAD: [60, 120], LPA: [0, 60], JFK: [-300, -240], ORD: [-360, -300], DEN: [-420, -360], PHX: [-420, -420], ELP: [-420, -360], LAX: [-480, -420],
    HNL: [-600, -600], YVR: [-420, -420], /* British Columbia stays on daylight time all year from 2026 (IANA tzdata) */ YYZ: [-300, -240], MEX: [-360, -360], GRU: [-180, -180], SCL: [-180, -240], PMC: [-180, -240], PUQ: [-180, -180], IPC: [-300, -360], FIH: [60, 60], FKI: [120, 120],
    GOM: [120, 120], JNB: [120, 120] };
  const bad = [];
  for (const [code, [jan, jul]] of Object.entries(REF)) {
    const a = I.airport(code); if (!a) { bad.push(code + ' missing'); continue; }
    const got = [I.offsetMin(a.tz, Date.parse('2027-01-15T12:00:00Z')), I.offsetMin(a.tz, Date.parse('2027-07-15T12:00:00Z'))];
    if (got[0] !== jan || got[1] !== jul) bad.push(`${code} ${a.tz} ${got} want ${jan},${jul}`);
  }
  assert.deepEqual(bad, []);
  assert.deepEqual(['AMQ', 'FKI', 'PMC', 'FGU', 'HOI'].map(c => I.airport(c).tz), ['Asia/Jayapura', 'Africa/Lubumbashi', 'America/Santiago', 'Pacific/Tahiti', 'Pacific/Tahiti']);
  assert.match(read('tools/build-airports.js'), /AMQ: 'Asia\/Jayapura', FKI: 'Africa\/Lubumbashi', PMC: 'America\/Santiago', FGU: 'Pacific\/Tahiti', HOI: 'Pacific\/Tahiti'/, 'in SPOT');
});

test('fix 5: rows with no instant sort by their printed time', () => {
  const t = (x, id) => ({ ...I.validate(x, { now: NOW, typed: true }).item, id, status: 'active' });
  const unk = t({ kind: 'flight', details: { flight: 'QF1' }, from: { code: 'ZZZ' }, to: { code: 'SYD' }, startLocal: '2027-03-04T10:00', endLocal: '2027-03-04T13:00' }, 'unknown');
  const syd = t({ kind: 'flight', details: { flight: 'QF2' }, from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-03-04T14:00', endLocal: '2027-03-04T15:35' }, 'syd14');
  assert.equal(unk.startUtc, null);
  assert.deepEqual(I.timeline([syd, unk])[0].rows.filter(r => r.type === 'item').map(r => r.id), ['unknown', 'syd14']);
  const gap = t({ kind: 'flight', details: { flight: 'QF3' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-10-03T02:30', endLocal: '2027-10-03T04:00' }, 'gap0230');
  const six = t({ kind: 'flight', details: { flight: 'QF4' }, from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-10-03T06:00', endLocal: '2027-10-03T07:35' }, 'syd0600');
  const fold = t({ kind: 'flight', details: { flight: 'QF5' }, from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-04-04T02:30', endLocal: '2027-04-04T04:00' }, 'fold0230');
  const one = t({ kind: 'flight', details: { flight: 'QF6' }, from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-04-04T01:00', endLocal: '2027-04-04T02:30' }, 'syd0100');
  assert.equal(gap.startUtc, null);
  assert.deepEqual(I.timeline([six, gap])[0].rows.filter(r => r.type === 'item').map(r => r.id), ['gap0230', 'syd0600']);
  assert.deepEqual(I.timeline([fold, one])[0].rows.filter(r => r.type === 'item').map(r => r.id), ['syd0100', 'fold0230']);
});

test('fixes 6 and 7: card, ticket, loyalty and identity numbers never stored, in any field', () => {
  const v = I.validate({ kind: 'flight', from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-01-16T10:00', details: { flight: '4111111111111111' } }, { now: NOW, typed: true });
  assert.ok(!JSON.stringify(v.item.details).includes('4111') && !String(v.item.title).includes('4111') && !v.item.dedupeKey.includes('4111'), 'nothing of the card in details, title or dedupe key');
  assert.equal(v.item.details.flight, undefined); assert.equal(v.problems.flight, 'Check the flight number');
  const DROP = ['0812345678901', 'ETKT 081 2345678901', 'TKT 0812345678901', '4111 1111 1111 1111', '4111.1111.1111.1111', '4111/1111/1111/1111', '4111_1111_1111_1111', '４１１１ １１１１ １１１１ １１１１',
    'Velocity 2101234567', 'Airpoints 12345678', 'KrisFlyer 8812345678', 'QF 1234567', 'Medicare 2123 45670 1', 'Driver licence 12345678', 'Drivers license 12345678', 'Known traveller 12345678', 'Membership # 12345678', 'Member no 12345678', 'Born 1 Feb 1980'];
  const KEEP = ['QF504', 'ABC123', '12A', 'Terminal 3', '+61 2 9876 5432', '0412 345 678', 'XXXX XXXX XXXX 1111', 'Q7XK2M', 'Room 1204', 'Booking 1234567890'];
  for (const s of DROP) assert.equal(I.secret(s), true, 'drop: ' + s);
  for (const s of KEEP) assert.equal(I.secret(s), false, 'keep: ' + s);
  /* through every free-text field of a typed item */
  for (const s of DROP) {
    const it = I.validate({ kind: 'flight', title: s, provider: s, providerRef: s, details: { flight: 'QF504', seat: s, cabin: s, passengers: [s], terminal_from: s }, from: { code: 'SYD', name: s, addr: s }, to: { code: 'MEL', name: s }, startLocal: '2027-01-16T10:00' }, { now: NOW, typed: true }).item;
    const all = JSON.stringify(it), digits = s.normalize('NFKC').replace(/\D/g, '');
    assert.ok(!all.includes(digits.slice(0, 8)), `${s} kept somewhere: ${all}`);
  }
  const kept = I.validate({ kind: 'flight', title: 'Terminal 3', providerRef: 'Q7XK2M', details: { flight: 'QF504', seat: '12A' }, from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-01-16T10:00' }, { now: NOW, typed: true }).item;
  assert.deepEqual([kept.title, kept.providerRef, kept.details.seat, kept.details.flight], ['Terminal 3', 'Q7XK2M', '12A', 'QF504']);
});

test('fix 8: 200 items per trip, on create and on a move into the trip', async (t) => {
  const S = await startServer(t), a = client(S.B); await a.register(`lim${Date.now()}@example.com`, 'L');
  const uid = (await a.call('/api/me'))[1].user.id;
  /* 200 rows straight into the database, so the write rate limit does not get in the way */
  const cols = 'id,user_id,trip_id,kind,start_local,created,updated', vals = Array.from({ length: 200 }, (_, i) => [require('node:crypto').randomBytes(12).toString('hex'), uid, 'full', 'other', '2027-03-04', 1, 1]);
  if (TDB.PG) for (const v of vals) await TDB.pgQuery(`INSERT INTO ${S.env.HOGGY_PG_SCHEMA}.itin_items(${cols}) VALUES($1,$2,$3,$4,$5,$6,$7)`, v);
  else { const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(path.join(S.dir, 'hoggy.db')), st = d.prepare(`INSERT INTO itin_items(${cols}) VALUES(?,?,?,?,?,?,?)`); for (const v of vals) st.run(...v); d.close(); }
  const item = { kind: 'other', title: 'Dinner', startLocal: '2027-03-04T19:00', from: { name: 'Sydney' } };
  const [s1, j1] = await a.call('/api/itinerary/items', { method: 'POST', body: JSON.stringify({ ...item, tripId: 'full' }) }); assert.equal(s1, 409); assert.match(j1.error, /200 bookings per trip/);
  const [s2, j2] = await a.call('/api/itinerary/items', { method: 'POST', body: JSON.stringify({ ...item, tripId: 'other' }) }); assert.equal(s2, 201);
  const [s3, j3] = await a.call('/api/itinerary/items/' + j2.item.id, { method: 'PATCH', body: JSON.stringify({ version: 1, tripId: 'full' }) }); assert.equal(s3, 409); assert.match(j3.error, /200 bookings per trip/);
  assert.equal((await a.call('/api/itinerary?trip=other'))[1].items.length, 1, 'the refused move left it where it was');
  assert.equal((await a.call('/api/itinerary/items/' + j2.item.id, { method: 'PATCH', body: JSON.stringify({ version: 1, tripId: null }) }))[0], 200, 'unfiling is never refused');
  const one = (await a.call('/api/itinerary?trip=full'))[1].items[0];
  assert.equal((await a.call('/api/itinerary/items/' + one.id, { method: 'PATCH', body: JSON.stringify({ version: 1, tripId: 'full', confirm: true }) }))[0], 200, 'an item already in the full trip can still be edited');
});

/* ---------- slice 2: trip page ---------- */
test('directions (5.5): Google and Apple URLs, every part encoded, the best stored place, "From here" leaves the origin out', () => {
  const hotel = { name: "O'Reilly's Hotel & Spa #2", addr: '1 Ann St, Brisbane QLD 4000' };
  const d = I.directions({ code: 'BNE' }, hotel, 'taxi');
  assert.equal(d.google, "https://www.google.com/maps/dir/?api=1&origin=Brisbane%20International%20Airport%20(BNE)&destination=O'Reilly's%20Hotel%20%26%20Spa%20%232%2C%201%20Ann%20St%2C%20Brisbane%20QLD%204000&travelmode=driving");
  assert.equal(d.apple, "https://maps.apple.com/?saddr=Brisbane%20International%20Airport%20(BNE)&daddr=O'Reilly's%20Hotel%20%26%20Spa%20%232%2C%201%20Ann%20St%2C%20Brisbane%20QLD%204000&dirflg=d");
  assert.equal(I.directions(null, { name: '東京国際フォーラム' }, 'walk').google, 'https://www.google.com/maps/dir/?api=1&destination=%E6%9D%B1%E4%BA%AC%E5%9B%BD%E9%9A%9B%E3%83%95%E3%82%A9%E3%83%BC%E3%83%A9%E3%83%A0&travelmode=walking');
  assert.equal(I.directions(null, { lat: -27.4698, lng: 153.0251, name: 'Venue' }, 'train').apple, 'https://maps.apple.com/?daddr=-27.4698%2C153.0251&dirflg=r', 'coordinates win when the source gave them');
  assert.equal(I.directions({ code: 'SYD' }, hotel).google.includes('travelmode'), false, 'no mode: none sent');
  assert.equal(I.directions({ city: 'Brisbane' }, hotel), null, 'an unknown origin: no button');
  assert.equal(I.directions({ code: 'BNE' }, { city: 'Brisbane', country: 'AU' }), null, 'no city centre standing in for a venue');
  assert.equal(I.directions({ code: 'BNE' }, {}), null);
});

test('r1b 3.1 and 3.2 at the model: the country default resolves a hotel; a conflict stays unknown and the picked zone is kept with no review', () => {
  const stay = (to, extra) => I.validate({ kind: 'stay', title: to.name, to, startLocal: '2027-02-16', endLocal: '2027-02-19', ...extra }, { now: NOW, typed: true });
  assert.equal(stay({ name: 'Sofitel Brisbane Central' }).item.startTz, null, 'without a country: unknown');
  const sof = stay({ name: 'Sofitel Brisbane Central', country: 'AU' }); assert.deepEqual([sof.item.startTz, sof.review], ['Australia/Brisbane', false]);
  for (const n of ['Hotel Grand Chancellor Hobart', 'Pullman Melbourne on the Park']) assert.ok(stay({ name: n, country: 'AU' }).item.startTz, n);
  assert.equal(stay({ name: 'Station Hotel', addr: 'Perth', country: 'GB' }).item.startTz, null, 'a UK trip: not Perth, Australia');
  assert.equal(stay({ name: 'Darwin Hotel Sydney', country: 'AU' }).item.startTz, null, 'a conflict wins over the default');
  const picked = stay({ name: 'Darwin Hotel Sydney', country: 'AU' }, { startTz: 'Australia/Sydney', endTz: 'Australia/Sydney' });
  assert.deepEqual([picked.item.startTz, picked.review], ['Australia/Sydney', false]);
  assert.equal(stay({ name: 'Sofitel Brisbane Central', country: 'AU' }, { startTz: 'Australia/Perth' }).item.startTz, 'Australia/Brisbane', 'a picked zone never overrides one Hoggy can work out');
});

test('trip length (Angus): up to 30 days either side, exact dates, the claim split on a long trip, folded days, Match my flights', () => {
  const C = { id: 'c', name: 'C', city: 'Brisbane', countryCode: 'AU', start: '2027-02-17', end: '2027-02-19' };
  assert.equal(T.MAX_EXTRA, 30);
  assert.deepEqual(T.normPlan({ before: 12, after: 30 }), { before: 12, after: 30, travel: [], pins: [], fares: 'auto' });
  assert.equal(T.normPlan({ after: 31 }).after, 30);
  /* exact dates -> before and after; validation */
  assert.deepEqual(T.planFromDates(C, '2027-02-05', '2027-03-01'), { before: 12, after: 10 });
  assert.deepEqual(T.planFromDates(C, '2027-02-17', '2027-02-19'), { before: 0, after: 0 });
  assert.deepEqual(T.planFromDates(C, '2027-02-18', '2027-02-19'), { error: 'Arrive by the first conference day', field: 'arrive' });
  assert.deepEqual(T.planFromDates(C, '2027-02-16', '2027-02-18'), { error: 'Leave after the last conference day', field: 'leave' });
  assert.deepEqual(T.planFromDates(C, '2027-01-17', '2027-02-19'), { error: 'At most 30 days before', field: 'arrive' });
  assert.deepEqual(T.planFromDates(C, '2027-02-17', '2027-03-22'), { error: 'At most 30 days after', field: 'leave' });
  assert.equal(T.planFromDates(C, '2027-02-30', '2027-03-01').error, 'Check the date');
  assert.equal(T.planFromDates(C, '', '2027-03-01').field, 'arrive');
  /* the longest trip: 30 + 3 + 30 days, all listed */
  const long = T.days(C, { before: 30, after: 30 }); assert.equal(long.length, 63); assert.equal(long[0].date, '2027-01-18'); assert.equal(long[62].date, '2027-03-21');
  /* the claim split on a long trip: 3 work days of 25, fares apportioned, conference nights work */
  const plan = { before: 10, after: 12 }, s = T.split(C, plan, [{ category: 'Flights', amount: 2500 }, { category: 'Accommodation', amount: 2400 }, { category: 'Meals', amount: 100, date: '2027-02-10' }, { category: 'Meals', amount: 50, date: '2027-02-18' }]);
  assert.deepEqual(s.counts, { work: 3, personal: 22, travel: 0 });
  assert.equal(s.fare.mode, 'apportion'); assert.equal(s.lines[0].work, 300); assert.equal(s.lines[0].personal, 2200);
  assert.deepEqual(s.nights, { work: 3, total: 24 }); assert.equal(s.lines[1].work, 300);
  assert.deepEqual([s.lines[2].work, s.lines[2].personal, s.lines[3].work], [0, 100, 50]);
  assert.equal(s.work, 650); assert.equal(s.personal, 4400);
  const travel = T.split(C, { before: 10, after: 12, travel: ['2027-02-07', '2027-03-03'] }, [{ category: 'Flights', amount: 2500 }]);
  assert.equal(travel.counts.travel, 2);
  /* the day list folds runs of three or more plain personal days */
  const f = T.foldDays(T.days(C, { before: 12, after: 2, pins: [{ id: 'x', day: '2027-02-10' }] }));
  assert.deepEqual(f.map(d => d.run ? `run ${d.days.length} ${d.from}..${d.to}` : `${d.kind} ${d.date}`), ['run 5 2027-02-05..2027-02-09', 'personal 2027-02-10', 'run 6 2027-02-11..2027-02-16', 'work 2027-02-17', 'work 2027-02-18', 'work 2027-02-19', 'personal 2027-02-20', 'personal 2027-02-21']);
  /* Match my flights: first departure and last arrival, local dates; cancelled flights ignored; nothing without flights */
  const fl = (s, e, st) => ({ kind: 'flight', startLocal: s, endLocal: e, status: st || 'active' });
  assert.deepEqual(T.matchFlights(C, [fl('2027-02-16T07:05', '2027-02-16T07:35'), fl('2027-02-20T22:30', '2027-02-21T06:10'), fl('2027-02-10T09:00', '2027-02-10T11:00', 'cancelled'), { kind: 'stay', startLocal: '2027-02-01', endLocal: '2027-02-28' }]),
    { arrive: '2027-02-16', leave: '2027-02-21', before: 1, after: 2 }, 'an overnight return lands the next day: that day counts');
  assert.equal(T.matchFlights(C, [{ kind: 'stay', startLocal: '2027-02-16', endLocal: '2027-02-19' }]), null);
  assert.deepEqual(T.matchFlights(C, [fl('2027-02-18T10:00', '2027-02-18T11:00')]), { arrive: '2027-02-17', leave: '2027-02-19', before: 0, after: 0 }, 'a flight inside the conference never shortens it');
  assert.equal(T.matchFlights(C, [fl('2026-12-01T10:00', '2026-12-01T12:00')]).error, 'At most 30 days before');
  /* ideas use the trip window: the experience matcher takes before and after */
  const X = require('../lib/experiences.js');
  assert.equal(X.MAX_EXTRA_DAYS, 30);
});

test('trip page wiring: the itinerary library loads, the airport tables do not (first load), routes and the app hooks', async (t) => {
  const idx = read('index.html'), src = read('app.js');
  assert.match(idx, /<script src="lib\/trip\.js"><\/script>\n<script src="lib\/itinerary\.js"><\/script>/);
  assert.doesNotMatch(idx + src.slice(0, src.indexOf('function itData')), /airports\.json|place-tz\.json/, 'the tables are fetched only by itData()');
  assert.match(src, /r === 'trips' && \/\^\[A-Za-z0-9_-\]\{1,40\}\$\/\.test\(parts\[1\] \|\| ''\)/, '#/trips/<id> and #/trips/<id>/plan');
  assert.match(src, /if \(a\.startsWith\('it-'\) && await itAct\(a, el\)\) return;/);
  /* every item field reaches the page through esc(): no ${i.…} or ${d.…} interpolated raw in the row and sheet templates */
  const block = src.slice(src.indexOf('/* ---------- itinerary: the trip page'), src.indexOf('/* ---------- trip length'));
  assert.deepEqual([...block.matchAll(/\$\{(?:i|d|r|it)\.(?:title|provider|providerRef|from|to|details|startLocal|endLocal|venue|seat|addr|name)\b/g)].map(m => m[0]), [], 'item fields always go through esc()');
  /* the server: the tables gzipped and cached, the airport lookup */
  const S = await startServer(t);
  const r = await fetch(S.B + '/data/airports.json', { headers: { 'Accept-Encoding': 'gzip' } });
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-encoding'), 'gzip'); assert.match(r.headers.get('cache-control'), /max-age=86400/);
  assert.ok((await r.json()).rows.length > 1000);
  assert.equal((await fetch(S.B + '/data/place-tz.json')).status, 200); assert.equal((await fetch(S.B + '/lib/itinerary.js')).status, 200);
  const q = await (await fetch(S.B + '/api/airports?q=bne')).json(); assert.equal(q.airports[0].iata, 'BNE'); assert.equal(q.airports[0].tz, 'Australia/Brisbane');
  assert.ok((await (await fetch(S.B + '/api/airports?q=auckland')).json()).airports.some(a => a.iata === 'AKL'));
  assert.deepEqual((await (await fetch(S.B + '/api/airports?q=a')).json()).airports, []);
});

/* ---------- review r3 fixes (docs/pm/itinerary-review-r3.md) ---------- */
test('r3 fix 2: the day chip is the trip conference\'s day; a typed one-day event does not take it; the conference row comes first', () => {
  const conf = { id: 'c4', name: 'Four Day Congress', start: '2027-10-02', end: '2027-10-05', city: 'Sydney', countryCode: 'AU', country: 'Australia' };
  const dinner = { ...I.validate({ kind: 'event', title: 'Faculty dinner', to: { name: 'Harbour Room', country: 'AU' }, startLocal: '2027-10-04', endLocal: '2027-10-04' }, { now: NOW, typed: true }).item, id: '000dinner', status: 'active' };
  const days = I.timeline([dinner], { conf }), d3 = days.find(d => d.date === '2027-10-04');
  assert.deepEqual(d3.conf, { n: 3, of: 4 }, 'Day 3 of 4, not Day 1 of 1');
  assert.deepEqual(d3.rows.map(r => r.item.conference ? 'conference' : r.item.title), ['conference', 'Faculty dinner'], 'the conference first, whatever the ids');
  assert.match(read('app.js'), /never "Day 1 of 1" for a typed one-day event/);
});

test('r3 fix 5: airports by code, town or name, the same in the app and from /api/airports', async (t) => {
  assert.deepEqual(I.searchAirports('Sydney').map(a => a.iata).slice(0, 1), ['SYD']);
  assert.deepEqual(I.searchAirports('sunshine').map(a => a.iata), ['MCY']);
  assert.deepEqual(I.searchAirports('bne').map(a => a.iata)[0], 'BNE');
  assert.deepEqual(I.searchAirports('s'), [], 'from two characters');
  assert.deepEqual(I.searchAirports('qqqqzz'), []);
  const S = await startServer(t);
  for (const q of ['Sydney', 'sunshine', 'auckland', 'bne']) assert.deepEqual((await (await fetch(S.B + '/api/airports?q=' + q)).json()).airports.map(a => a.iata), I.searchAirports(q).map(a => a.iata), q);
});

test('r3 fixes 3 and 4 at the model: a picked zone is kept on edit; "Not listed" saves with no zone and waits in review', () => {
  const v = I.validate({ kind: 'stay', title: 'Halekulani', to: { name: 'Halekulani', addr: 'Honolulu', country: 'AU' }, startLocal: '2027-02-20', endLocal: '2027-02-21' }, { now: NOW, typed: true });
  assert.deepEqual([v.item.startTz, v.review, v.problems.zone], [null, true, 'Pick a time zone']);
  const picked = I.validate({ ...v.item, startTz: 'Pacific/Honolulu' }, { now: NOW, typed: true }); assert.deepEqual([picked.item.startTz, picked.review], ['Pacific/Honolulu', false]);
  assert.equal(I.validate({ kind: 'event', title: 'Faculty dinner', startLocal: '2027-10-04' }, { now: NOW, typed: true }).review, false, 'no place at all: nothing to ask');
  const src = read('app.js');
  assert.match(src, /data-stored="\$\{esc\(stored \|\| ''\)\}"/); assert.match(src, /<option value="none">Not listed<\/option>/); assert.match(src, /z && z !== 'none' \? z : undefined/);
});

/* ---------- slice 3: doors and structured readers ---------- */
const MIME = require('../lib/mime.js'), RD = require('../lib/itinerary-read.js'), ING = require('../lib/itinerary-ingest.js');
const FX = f => fs.readFileSync(path.join(__dirname, 'fixtures', 'itinerary', f));

test('mime: headers and encodings, nested messages 3 deep, 50 parts, 5 attachments, HTML, JSON-LD, microdata', () => {
  const m = MIME.parseMessage('Subject: =?utf-8?B?' + Buffer.from('Résumé ✈').toString('base64') + '?=\nFrom: =?iso-8859-1?Q?Jos=E9?= <j@x.example>\nContent-Type: text/plain; charset=iso-8859-1\nContent-Transfer-Encoding: quoted-printable\n\nCaf=E9 =\nsoft break\n');
  assert.equal(m.subject, 'Résumé ✈'); assert.equal(m.from, 'José <j@x.example>'); assert.equal(m.text, 'Café soft break\n');
  /* message/rfc822 inside message/rfc822 ...: three levels are read, the fourth is not */
  let raw = 'From: a@x.example\nSubject: L4\n\ninnermost'; for (const n of [3, 2, 1, 0]) raw = `From: a@x.example\nSubject: L${n}\nContent-Type: multipart/mixed; boundary="b${n}"\n\n--b${n}\nContent-Type: text/plain\n\nlevel ${n}\n--b${n}\nContent-Type: message/rfc822\n\n${raw}\n--b${n}--\n`;
  let p = MIME.parseMessage(raw), depth = 0; while (p.messages.length) { p = p.messages[0]; depth++; }
  assert.equal(depth, 3, 'nested messages stop at 3');
  const many = n => { let b = 'Content-Type: multipart/mixed; boundary="z"\n\n'; for (let i = 0; i < n; i++) b += `--z\nContent-Type: application/octet-stream; name="f${i}.bin"\n\nx${i}\n`; return 'From: a@x.example\n' + b + '--z--\n'; };
  assert.equal(MIME.parseMessage(many(8)).attachments.length, 5, 'five attachments read, no more');
  const s = { parts: 0, attachments: 0 }; MIME.parseMessage(many(200), 0, s); assert.ok(s.parts <= 51, '50 parts at most');
  assert.equal(MIME.htmlToText('<style>x{}</style><p>One&nbsp;&amp; two</p><script>alert(1)</script><table><tr><td>A</td><td>B</td></tr></table>'), 'One & two\nA\tB');
  assert.deepEqual(MIME.jsonld('<script type="application/ld+json">{"@type":"X","a":1}</script><script type="application/ld+json">not json</script>'), [{ '@type': 'X', a: 1 }]);
  assert.deepEqual(MIME.microdata('<div itemscope itemtype="http://schema.org/LodgingReservation"><meta itemprop="reservationNumber" content="R1"><div itemprop="reservationFor" itemscope itemtype="http://schema.org/Hotel"><span itemprop="name">H &amp; S</span></div></div>'),
    [{ '@type': 'LodgingReservation', reservationNumber: 'R1', reservationFor: { '@type': 'Hotel', name: 'H & S' } }]);
});

test('mime: inline forwards from Gmail, Outlook and Apple Mail give the original sender, date, subject and text', () => {
  const body = 'Booking reference: ABC123\nQF1 Sydney (SYD) 10:00';
  for (const [t, from] of [
    [`hi\n\n---------- Forwarded message ---------\nFrom: Qantas <b@qantas.example>\nDate: Thu, 11 Feb 2027 at 21:02\nSubject: Your booking\nTo: <me@x.example>\n\n\n${body}`, 'Qantas <b@qantas.example>'],
    [`\n________________________________\nFrom: Qantas <b@qantas.example>\nSent: Thursday, 11 February 2027 9:02 PM\nTo: Me\nSubject: Your booking\n\n${body}`, 'Qantas <b@qantas.example>'],
    [`\nBegin forwarded message:\n\nFrom: Qantas <b@qantas.example>\nSubject: Your booking\nDate: 11 February 2027 at 9:02:00 pm AEDT\nTo: Me\n\n${body}`, 'Qantas <b@qantas.example>']]) {
    const u = MIME.unwrapForward(t); assert.equal(u.from, from); assert.equal(u.subject, 'Your booking'); assert.equal(u.text, body); assert.equal(MIME.emailOf(u.from), 'b@qantas.example');
  }
  assert.equal(MIME.unwrapForward('Just a note, no forward here.'), null);
});

test('zip (.pkpass): entries read; a bomb, too many entries, a bad archive are refused, never inflated past the cap', () => {
  assert.deepEqual([...MIME.unzip(MIME.zip({ 'pass.json': '{}', 'a/b.txt': 'x' })).keys()], ['pass.json', 'a/b.txt']);
  assert.throws(() => MIME.unzip(MIME.zip({ big: Buffer.alloc(3e6) })), /too large unpacked/, 'declared too large');
  /* a lying archive: says 1 KB, inflates to 3 MB */
  const z = MIME.zip({ big: Buffer.alloc(3e6) }), lie = Buffer.from(z), cd = lie.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  lie.writeUInt32LE(1024, cd + 24); lie.writeUInt32LE(1024, 22);
  assert.throws(() => MIME.unzip(lie), e => /too large|buffer|Cannot create a Buffer|maxOutputLength|RangeError/i.test(e.message + e.name + e.code));
  assert.throws(() => MIME.unzip(MIME.zip(Object.fromEntries(Array.from({ length: 21 }, (_, i) => ['f' + i, 'x'])))), /too many entries/);
  assert.throws(() => MIME.unzip(Buffer.from('PK\x03\x04 nonsense')), /zip/);
});

test('readers: .ics (TZID, UTC, all-day exclusive end, cancellations make nothing), wallet pass, schema.org; nothing reaches the network', async () => {
  const http = require('node:http'), https = require('node:https'), net = require('node:net'), orig = [globalThis.fetch, http.request, https.request, net.connect];
  const boom = () => { throw new Error('network used'); };
  globalThis.fetch = boom; http.request = boom; https.request = boom; net.connect = boom;
  try {
    const tz = (await RD.read({ name: 'f.ics', data: FX('structured/flight-tzid.ics') })).items[0];
    assert.deepEqual([tz.details.flight, tz.from.code, tz.to.code, tz.startLocal, tz.endLocal, tz.providerRef, tz._how], ['QF431', 'SYD', 'MEL', '2027-03-04T07:00', '2027-03-04T08:35', 'P2XQ8W', 'ics']);
    const utc = (await RD.read({ name: 'u.ics', data: FX('structured/flight-and-conference-utc.ics') })).items;
    assert.deepEqual([utc[0].startLocal, utc[0].endLocal, utc[1].kind, utc[1].startLocal, utc[1].endLocal], ['2027-08-05T07:00', '2027-08-05T09:00', 'event', '2027-08-05', '2027-08-07']);
    const cancel = 'BEGIN:VCALENDAR\r\nMETHOD:CANCEL\r\nBEGIN:VEVENT\r\nDTSTART:20270804T190000Z\r\nSUMMARY:QF1 SYD-LHR\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
    assert.deepEqual((await RD.read({ name: 'c.ics', data: Buffer.from(cancel) })).items, []);
    assert.deepEqual((await RD.read({ name: 'c.ics', data: Buffer.from(cancel.replace('METHOD:CANCEL', 'METHOD:PUBLISH').replace('SUMMARY', 'STATUS:CANCELLED\r\nSUMMARY')) })).items, []);
    const pk = (await RD.read({ name: 'b.pkpass', data: FX('structured/boarding-pass.pkpass') })).items[0];
    assert.deepEqual([pk.details.flight, pk.from.code, pk.to.code, pk.startLocal, pk.endLocal, pk.providerRef, pk.details.seat], ['QF527', 'BNE', 'SYD', '2027-02-19T17:00', '2027-02-19T19:35', 'Q7XK2M', '22A']);
    const sch = RD.readSchema([{ '@type': 'FlightReservation', reservationStatus: 'http://schema.org/ReservationCancelled', reservationFor: { '@type': 'Flight', flightNumber: 'QF1' } }], 'jsonld', {});
    assert.deepEqual(sch.items, [], 'a cancelled reservation makes nothing');
    /* every fixture reads without touching the network */
    for (const g of fs.readdirSync(path.join(__dirname, 'fixtures', 'itinerary'), { withFileTypes: true }).filter(d => d.isDirectory()))
      for (const f of fs.readdirSync(path.join(__dirname, 'fixtures', 'itinerary', g.name)).filter(f => !f.endsWith('.json') && !f.endsWith('.pdf'))) {
        const d = FX(g.name + '/' + f); await RD.read(f.endsWith('.txt') ? { text: d.toString() } : { name: f, data: d });
      }
  } finally { [globalThis.fetch, http.request, https.request, net.connect] = orig; }
});

test('filing (4.4): structured and complete files itself; generic, unknown zone, other trip dates, another name or a clash wait', async () => {
  const trip = { id: 't1', conf: { start: '2027-02-17', end: '2027-02-19', countryCode: 'AU' }, plan: {} };
  const base = { now: NOW, trip, tripId: 't1', country: 'AU', userName: 'Sam Example', senderOk: true, existing: [] };
  const pk = await RD.read({ name: 'b.pkpass', data: FX('structured/boarding-pass.pkpass') });
  assert.deepEqual(ING.assess(pk, base).map(a => [a.review, a.confidence, a.reasons]), [[false, 'high', []]]);
  assert.deepEqual(ING.assess(pk, { ...base, userName: 'Alex Other' })[0].reasons, ['Different name']);
  assert.deepEqual(ING.assess(pk, { ...base, trip: { ...trip, conf: { ...trip.conf, start: '2027-06-01', end: '2027-06-03' } } })[0].reasons, ['Outside trip dates']);
  assert.deepEqual(ING.assess(pk, { ...base, trip: null, tripId: null })[0].reasons, ['Which trip?']);
  assert.deepEqual(ING.assess(pk, { ...base, existing: [{ kind: 'flight', tripId: 't1', status: 'active', startUtc: Date.parse('2027-02-19T07:30:00Z'), endUtc: Date.parse('2027-02-19T09:00:00Z'), dedupeKey: 'other' }] })[0].reasons, ['Clashes']);
  const paste = await RD.read({ text: FX('other-doors/pasted-itinerary.txt').toString() });
  assert.deepEqual(ING.assess(paste, base).map(a => [a.review, a.confidence, a.reasons]), [[true, 'medium', ['Check details']], [true, 'medium', ['Check details']]], 'generic rules never file');
  /* a stated UTC offset that disagrees with the airport waits */
  const wrong = RD.readSchema([{ '@type': 'FlightReservation', reservationNumber: 'ABC123', reservationFor: { '@type': 'Flight', flightNumber: 'QF1', airline: { iataCode: 'QF' }, departureAirport: { iataCode: 'SYD' }, arrivalAirport: { iataCode: 'MEL' }, departureTime: '2027-02-18T07:00:00+09:00', arrivalTime: '2027-02-18T08:35:00+11:00' } }], 'jsonld', {});
  assert.deepEqual(ING.assess({ items: wrong.items, offsets: wrong.offsets }, base)[0].reasons, ['Check details']);
  /* card numbers in a read document are dropped like typed ones */
  const card = await RD.read({ text: 'Booking reference: ABC123\nPassenger: MR SAM EXAMPLE 4111 1111 1111 1111\nQF 520 Sydney (SYD) 06:00 -> Brisbane (BNE) 07:30 Tue 16 Feb 2027' });
  assert.ok(!JSON.stringify(ING.assess(card, base)).includes('4111'));
});

test('r3b A-D at the model: why a booking waits; a typed event never waits for a zone', () => {
  const ev = I.validate({ kind: 'event', title: 'Hospital tour', to: { name: 'St Elsewhere', country: 'AU' }, startLocal: '2027-02-18', endLocal: '2027-02-18' }, { now: NOW, typed: true });
  assert.equal(ev.review, false, 'B: an event at an unknown place does not go to review');
  const st = I.validate({ kind: 'stay', title: 'Halekulani', to: { name: 'Halekulani', addr: 'Honolulu', country: 'AU' }, startLocal: '2027-02-20', endLocal: '2027-02-21' }, { now: NOW, typed: true });
  assert.equal(st.review, true, 'a stay still does');
  assert.deepEqual(I.whyLines({ ...st.item }), ['Time zone not known'], 'D');
  const gap = I.validate({ kind: 'flight', details: { flight: 'QF1' }, from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-10-03T02:30', endLocal: '2027-10-03T04:00' }, { now: NOW, typed: true });
  assert.deepEqual(I.whyLines(gap.item), ['That time falls in a clock change']);
  assert.deepEqual(I.whyLines(I.validate({ kind: 'flight', details: { flight: 'QF1' }, from: { code: 'ZZZ' }, to: { code: 'MEL' }, startLocal: '2027-03-03T02:30', endLocal: '2027-03-03T04:00' }, { now: NOW, typed: true }).item), ['Unknown airport']);
  const src = read('app.js');
  assert.match(src, /'Choose an airport: ' \+ hits\.map\(a => a\.iata\)\.join\(', '\)/, 'C: the message names the matches');
  assert.match(src, /\(zid === 'z_end' \? placeIn\(i\.to\) : placeIn\(i\.from\)\) \? 'none' : ''/, 'A: a saved item with a place and no zone opens on Not listed');
});

test('import API: upload and paste, files itself or waits filled in, duplicates, limits (5.9), stored original, other users', async (t) => {
  const S = await startServer(t), a = client(S.B), b = client(S.B);
  await a.register(`imp${Date.now()}@example.com`, 'Sam Example'); await b.register(`imq${Date.now()}@example.com`, 'Other Person');
  await a.call('/api/state', { method: 'PUT', body: JSON.stringify({ state: { trips: [{ id: 'trip-b', confId: 'australian-lung-cancer-conference-2027', status: 'planned' }] }, baseRev: 0 }) });
  const imp = (c, body) => c.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify(body) });
  const file = (f, extra) => ({ name: path.basename(f), data: FX(f).toString('base64'), tripId: 'trip-b', ...extra });
  assert.equal((await client(S.B).call('/api/itinerary/import', { method: 'POST', body: '{}' }))[0], 401, 'signed in only');
  /* a wallet pass files itself */
  const [s1, j1] = await imp(a, file('structured/boarding-pass.pkpass'));
  assert.equal(s1, 200, JSON.stringify(j1)); assert.equal(j1.items.length, 1); assert.equal(j1.message, null);
  const pk = j1.items[0];
  assert.deepEqual([pk.review, pk.confidence, pk.tripId, pk.details.flight, pk.startTz, pk.endTz, pk.fieldsSrc.startLocal.label], [0, 'high', 'trip-b', 'QF527', 'Australia/Brisbane', 'Australia/Sydney', 'Wallet pass']);
  assert.equal(j1.source.parser, 'pkpass');
  /* the same file again: nothing new */
  const [, j2] = await imp(a, file('structured/boarding-pass.pkpass')); assert.equal(j2.duplicate, true); assert.equal(j2.message, 'Already added');
  /* pasted text lands in review, filled in */
  const [, j3] = await imp(a, { text: FX('other-doors/pasted-itinerary.txt').toString(), tripId: 'trip-b' });
  assert.deepEqual(j3.items.sort((x, y) => x.startLocal.localeCompare(y.startLocal)).map(i => [i.review, i.reasons.join(), i.details.flight, i.startLocal, i.providerRef, i.fieldsSrc.startLocal.label]),
    [[1, 'Check details', 'QF520', '2027-02-16T06:00', 'L2MQ9X', 'Pasted text'], [1, 'Check details', 'QF535', '2027-02-20T18:00', 'L2MQ9X', 'Pasted text']]);
  /* an email with markup, uploaded as .eml */
  const [, j4] = await imp(a, file('booking-com/confirmation-raw-jsonld.eml'));
  assert.deepEqual([j4.items[0].kind, j4.items[0].review, j4.items[0].reasons, j4.items[0].startTz, j4.source.parser], ['stay', 1, ['Check details'], 'Australia/Brisbane', 'jsonld'], 'email markup fills but waits (r5c M1)');
  assert.deepEqual(j4.items[0].fieldsSrc.startLocal.why, [ING.READ_FROM_MARKUP]);
  /* nothing in it: said plainly, and nothing kept (review r5, fix 7) */
  const nSources = async () => (await a.call('/api/itinerary'))[1].sources.length, before = await nSources();
  const [, j5] = await imp(a, file('negatives/frequent-flyer-statement.eml')); assert.deepEqual([j5.items, j5.message, j5.source], [[], 'No booking found', null]);
  /* a photo: not read, not kept (until slice 8) */
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200)]);
  const [, j6] = await imp(a, { name: 'shot.png', type: 'image/png', data: png.toString('base64'), tripId: 'trip-b' }); assert.deepEqual([j6.message, j6.source], ['Photos aren’t read here', null]);
  assert.equal(await nSources(), before, 'no source row and no original for either');
  /* limits and refusals */
  assert.deepEqual((await imp(a, { name: 'x.heic', type: 'image/heic', data: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(64)]).toString('base64') }))[1].error, 'Can’t read this file type');
  assert.equal((await imp(a, { name: 'x.docx', data: MIME.zip({ '[Content_Types].xml': '<x/>' }).toString('base64') }))[0], 415, 'a zip that is not a pass');
  assert.equal((await imp(a, { name: 'x.pdf', type: 'application/pdf', data: Buffer.from('MZ not a pdf').toString('base64') }))[0], 415, 'wrong magic bytes');
  const [s7, j7] = await imp(a, { name: 'big.pdf', data: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(3 * 1024 * 1024)]).toString('base64') }); assert.deepEqual([s7, j7.error], [413, 'File too large (3 MB max)'], '3 MB and a byte (review r5, fix 10)');
  const [s7b, j7b] = await imp(a, { name: 'big.pdf', data: Buffer.alloc(3.6 * 1024 * 1024).toString('base64') }); assert.deepEqual([s7b, j7b.error], [413, 'File too large (3 MB max)'], 'a body over the JSON cap says the same');
  const [s8, j8] = await imp(a, { text: 'x'.repeat(50001) }); assert.deepEqual([s8, j8.error], [413, 'Pasted text is over 50,000 characters']);
  /* the stored original: owner only, a download that is never rendered */
  const [, , fr] = await a.call(`/api/itinerary/sources/${pk.firstSourceId}/file`);
  assert.equal(fr.status, 200); assert.match(fr.headers.get('content-disposition'), /^attachment;/); assert.equal(fr.headers.get('x-content-type-options'), 'nosniff'); assert.equal(fr.headers.get('content-type'), 'application/octet-stream');
  assert.ok(Buffer.from(await fr.arrayBuffer()).equals(FX('structured/boarding-pass.pkpass')));
  assert.equal((await b.call(`/api/itinerary/sources/${pk.firstSourceId}/file`))[0], 404, 'another user: 404');
  assert.deepEqual((await b.call('/api/itinerary'))[1].items, []);
  /* "Not mine" (DELETE) removes the stored original once no item uses it */
  assert.equal((await a.call('/api/itinerary/items/' + pk.id, { method: 'DELETE' }))[0], 200);
  assert.equal((await a.call(`/api/itinerary/sources/${pk.firstSourceId}/file`))[0], 404, 'the original went with it');
  /* 30 imports an hour (the earlier calls count) */
  let last = 0; for (let k = 0; k < 30; k++) { last = (await imp(a, { text: 'nothing here ' + k }))[0]; if (last === 429) break; }
  assert.equal(last, 429); assert.equal((await imp(a, { text: 'one more' }))[1].error, 'Too many imports. Try again in an hour');
});

test('import API: 50 bookings without a trip, then refused; 200 a trip', async (t) => {
  const S = await startServer(t), a = client(S.B); await a.register(`cap${Date.now()}@example.com`, 'Sam Example');
  const uid = (await a.call('/api/me'))[1].user.id, cols = 'id,user_id,trip_id,kind,start_local,created,updated';
  const rows = (trip, n) => Array.from({ length: n }, () => [require('node:crypto').randomBytes(12).toString('hex'), uid, trip, 'other', '2027-03-04', 1, 1]);
  const ins = async list => { if (TDB.PG) for (const v of list) await TDB.pgQuery(`INSERT INTO ${S.env.HOGGY_PG_SCHEMA}.itin_items(${cols}) VALUES($1,$2,$3,$4,$5,$6,$7)`, v); else { const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(path.join(S.dir, 'hoggy.db')), st = d.prepare(`INSERT INTO itin_items(${cols}) VALUES(?,?,?,?,?,?,?)`); for (const v of list) st.run(...v); d.close(); } };
  await ins(rows(null, 50)); await ins(rows('full', 200));
  const body = tripId => JSON.stringify({ text: FX('other-doors/pasted-itinerary.txt').toString(), tripId });
  assert.deepEqual((await a.call('/api/itinerary/import', { method: 'POST', body: body(null) }))[1].error, 'Too many bookings without a trip. File or remove some first');
  assert.deepEqual((await a.call('/api/itinerary/import', { method: 'POST', body: body('full') }))[1].error, '200 bookings per trip at most');
  assert.equal((await a.call('/api/itinerary/import', { method: 'POST', body: body('another') }))[0], 200);
});

/* ---------- review r5: fixes 1 to 10 ---------- */
const R5 = f => fs.readFileSync(path.join(__dirname, 'fixtures', 'itinerary-r5', f));
const ms = fn => { const t0 = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t0) / 1e6; };

test('r5 fix 1: the PM\'s slow inputs read in well under a second each, in the functions and through read()', async () => {
  const cases = [
    ['refIn: "booking" + 49,000 spaces + "!"', () => RD.refIn('booking' + ' '.repeat(49000) + '!')],
    ['refIn: 190 labels each followed by 240 spaces', () => RD.refIn(('booking reference ' + ' '.repeat(240) + '!\n').repeat(190))],
    ['genericStay: "booking number" + 49,000 spaces', () => RD.genericStay('hotel booking number' + ' '.repeat(49000) + '!', '', NOW, 'AU')],
    ['genericFlights: "Passenger" + 49,000 spaces', () => RD.genericFlights('Booking reference: K4TR9P\nPassenger' + ' '.repeat(49000) + '!', NOW)],
    ['htmlToText: 200,000 "<"', () => MIME.htmlToText('<'.repeat(200000))],
    ['htmlToText: 25,000 unclosed <script>', () => MIME.htmlToText('<script>'.repeat(25000))],
    ['htmlToText: 49,000 spaces then a tab', () => MIME.htmlToText('a' + ' '.repeat(49000) + '\t')],
    ['jsonld: 5,500 unclosed ld+json blocks', () => MIME.jsonld('<script type="application/ld+json">{'.repeat(5500))],
    ['microdata: 66,000 "<a "', () => MIME.microdata('<a '.repeat(66000))],
    ['microdata: 40,000 "<a " then ">"', () => MIME.microdata('<a '.repeat(40000) + '>')],
    ['unwrapForward: 49,000 dashes', () => MIME.unwrapForward('-'.repeat(49000) + 'x')],
    ['clinical: "patient" + 49,000 spaces', () => require('../lib/clinical.js').clinical('patient' + ' '.repeat(49000) + '!')]
  ];
  for (const [name, fn] of cases) { const t = ms(fn); assert.ok(t < 1000, `${name}: ${t.toFixed(0)} ms`); }
  for (const input of [{ text: 'booking' + ' '.repeat(49000) + '!' }, { name: 'a.eml', data: Buffer.from('From: a@b.example\r\nSubject: x\r\nContent-Type: text/html\r\n\r\n' + '<'.repeat(200000)) },
    { name: 'a.eml', data: Buffer.from('From: a@b.example\r\nSubject: x\r\nContent-Type: text/html\r\n\r\n' + '<a '.repeat(66000)) }]) {
    const t0 = Date.now(), r = await RD.read(input, { now: NOW, country: 'AU' }); assert.ok(Date.now() - t0 < 1000, 'read() ' + (Date.now() - t0) + ' ms'); assert.equal(r.items.length, 0);
  }
});

test('r5 fix 1: a reading has a 5 s ceiling, and the server answers others meanwhile', async (t) => {
  const S = await startServer(t, { HOGGY_TEST_READ_HOLD: '8000' }), a = client(S.B), b = client(S.B);
  await a.register(`hold${Date.now()}@example.com`, 'Sam Example'); await b.register(`hold2${Date.now()}@example.com`, 'Other Person');
  const t0 = Date.now(), slow = a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ text: FX('other-doors/pasted-itinerary.txt').toString() }) });
  await new Promise(r => setTimeout(r, 400));
  const t1 = Date.now(), [sm] = await b.call('/api/me'); const quick = Date.now() - t1;
  assert.equal(sm, 200); assert.ok(quick < 500, `another doctor waited ${quick} ms during a slow import`);
  const [s, j] = await slow, took = Date.now() - t0;
  assert.deepEqual([s, j.message, j.items], [200, 'No booking found', []]);
  assert.ok(took >= 4900 && took < 7500, `stopped at the ceiling: ${took} ms`);
  assert.equal((await a.call('/api/itinerary'))[1].sources.length, 0, 'nothing kept');
});

test('r5 fix 2: no error 500 from any import; deep JSON is skipped, not followed', async (t) => {
  assert.equal(MIME.jsonDepth('['.repeat(20000) + ']'.repeat(20000)) > 32, true);
  assert.deepEqual(MIME.jsonld('<script type="application/ld+json">' + '['.repeat(20000) + ']'.repeat(20000) + '</script>'), []);
  assert.deepEqual(MIME.jsonld('<script type="application/ld+json">{"a":"[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[","@type":"X"}</script>'), [{ a: '[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[', '@type': 'X' }], 'brackets inside strings do not count');
  const S = await startServer(t), a = client(S.B); await a.register(`deep${Date.now()}@example.com`, 'Sam Example');
  const eml = body => Buffer.from('From: a@b.example\r\nDate: Mon, 1 Feb 2027 09:00:00 +1100\r\nSubject: x\r\nContent-Type: text/html\r\n\r\n' + body).toString('base64');
  for (const body of ['<script type="application/ld+json">' + '['.repeat(20000) + ']'.repeat(20000) + '</script>', '<script type="application/ld+json">' + '{"@graph":'.repeat(8000) + '{"@type":"FlightReservation"}' + '}'.repeat(8000) + '</script>',
    '<script type="application/ld+json">{"@type":["FlightReservation",7,null],"reservationFor":[[["x"]]],"underName":[7,null,{"name":{"name":"x"}}]}</script>']) {
    const [s, j] = await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ name: 'a.eml', data: eml(body) }) });
    assert.deepEqual([s, j.message], [200, 'No booking found']);
  }
  const pass = MIME.zip({ 'pass.json': '['.repeat(100000) + ']'.repeat(100000) });
  const [s2, j2] = await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ name: 'a.pkpass', data: pass.toString('base64') }) });
  assert.deepEqual([s2, j2.message], [200, 'No booking found']);
  assert.doesNotMatch(S.log(), /RangeError|Maximum call stack/);
});

test('r5 fixes 3 to 5: markup that disagrees with the text waits; invites create nothing; one-off entries and markup in names never file', async () => {
  const one = async f => (await ING.ingestFixture(R5(f), { name: path.basename(f) })).items;
  const [a] = await one('hostile/markup-contradicts-text.eml');
  assert.deepEqual([a.details.flight, a.from.code, a.to.code, a.review, a.reasons], ['QF504', 'SYD', 'BNE', 1, ['Check details']], 'fix 3: fixture a waits, and since slice 4 it reads the flight the doctor can see');
  assert.ok(I.whyLines({ ...a, fieldsSrc: {} }).length >= 0);
  const r = await RD.read({ name: 'a.eml', data: R5('hostile/markup-contradicts-text.eml') }, { now: NOW, country: 'AU' });
  assert.deepEqual(r.items.map(i => i.details.flight), ['QF504'], 'the markup the text contradicts is dropped');
  const only = await RD.read({ name: 'a.eml', data: Buffer.from(R5('hostile/markup-contradicts-text.eml').toString('latin1').replace(/<h1>[\s\S]*<\/p>/, '<p>Thanks for booking your trip on Thursday 4 March 2027.</p>'), 'latin1') }, { now: NOW, country: 'AU' });
  assert.deepEqual([only.items.map(i => i.details.flight), only.items[0]._why], [['QF9'], [RD.MARKUP_DISAGREES]], 'markup with no text reading is kept, and says it does not match');
  const none = await RD.read({ name: 'a.eml', data: Buffer.from(R5('hostile/markup-contradicts-text.eml').toString('latin1').replace(/<h1>[\s\S]*<\/p>/, '<p>Thanks for booking.</p>'), 'latin1') }, { now: NOW, country: 'AU' });
  assert.equal(none.items[0]._why, undefined, 'text that states no dates has nothing to disagree with: it waits as hidden booking data');
  for (const f of ['booking-com/confirmation-raw-jsonld.eml', 'virgin-australia/return-raw-jsonld.eml', 'car-hire/avis-confirmation-raw-jsonld.eml', 'rail/nsw-trainlink-raw-jsonld.eml', 'hilton/confirmation-microdata.eml'])
  {
    const expd = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'itinerary', f.replace(/\.eml$/, '.expected.json')), 'utf8')).items, got = (await ING.ingestFixture(FX(f), { name: path.basename(f) })).items;
    assert.equal(got.length, expd.length, f);
    for (const it of got) { assert.equal(it.review, 1, f + ' waits (r5c M1)'); assert.deepEqual(it.reasons, ['Check details']); }
    for (const [k, e] of expd.entries()) assert.deepEqual(Object.fromEntries(Object.keys(e.critical).map(x => [x, I.criticalOf(got[k])[x]])), e.critical, f + ': every field right');
  }
  assert.deepEqual(await one('negatives/meeting-invite.eml'), [], 'fix 4: a METHOD:REQUEST invite creates nothing');
  const ics = d => Buffer.from(`BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;TZID=Australia/Brisbane:${d}\r\nSUMMARY:Faculty dinner\r\nLOCATION:Riverbar, Brisbane\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`);
  const [o] = (await ING.ingestFixture(ics('20270305T190000'), { name: 'dinner.ics' })).items;
  assert.deepEqual([o.kind, o.review], ['other', 1], 'fix 4: a one-off calendar entry waits');
  const [o2] = (await ING.ingestFixture(Buffer.from('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270305\r\nDTEND;VALUE=DATE:20270306\r\nSUMMARY:Grand rounds\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'), { name: 'a.ics' })).items;
  assert.deepEqual([o2.kind, o2.review], ['event', 1], 'a one-day event waits too');
  const [c] = await one('hostile/script-in-every-field.eml');
  assert.equal(c.review, 1, 'fix 5: fixture c waits'); assert.doesNotMatch(c.providerRef, /[<>]/); assert.match(c.providerRef, /^[A-Z0-9-]*$/);
  const v = I.validate({ kind: 'flight', details: { flight: 'QF1' }, from: { code: 'SYD' }, to: { code: 'MEL' }, providerRef: 'AB1<script>', startLocal: '2027-03-03T09:00', endLocal: '2027-03-03T10:30' }, { now: NOW });
  assert.deepEqual([v.item.providerRef, v.problems.ref], ['AB1', I.MSG.oddRef]);
  assert.equal(I.validate({ kind: 'stay', title: 'Hotel <b>x</b>', to: { name: 'Hotel <b>x</b>', city: 'Sydney', country: 'AU' }, startLocal: '2027-03-03', endLocal: '2027-03-05', providerRef: 'H12345' }, { now: NOW }).problems.markup, I.MSG.markup);
  assert.equal(I.validate({ kind: 'flight', details: { flight: 'QF1' }, from: { code: 'SYD' }, to: { code: 'MEL' }, providerRef: 'AC-284 7561', startLocal: '2027-03-03T09:00', endLocal: '2027-03-03T10:30' }, { now: NOW }).item.providerRef, 'AC-2847561', 'letters, digits and hyphens kept');
});

test('r5 fix 6 / r5b fix 2: patient mail is dropped only on unmistakable markers, says so, and keeps nothing', async (t) => {
  const { clinical } = require('../lib/clinical.js');
  for (const x of ['Patient: Jane Citizen', 'Patient name: Jane Citizen', 'UR number 123456', 'UR 4471882', 'UR: 4471882', 'MRN 00123', 'URN 88123', 'IHI 8003608166690503', 'NHI ABC1234', 'Medicare number 2123',
    'Dear patient', 'Diagnosis: angina', 'Discharge summary', 'discharge letter', 'Referral letter', 'Pathology results', 'radiology report', 'Nil by mouth from midnight', 'Patient: Jane Citizen\nBooking reference: X'])
    assert.equal(clinical(x), true, x);
  /* r5b: the markers a doctor's own bookings carry are not patient mail */
  for (const x of ['DOB 01/02/1960', 'Date of birth: on file', 'Admission time: 6:30 pm', 'Admission confirmed', 'admitted to our loyalty club', 'Allergies: none', 'Plan: Unlimited km', 'Procedure: check in online',
    'medical history', 'referral for', 'fasting from', 'The patient was seen in clinic; procedure and diagnosis discussed with the surgeon', 'Your UR deal', 'our patients and their families', 'Diagnosis and treatment workshop', 'Emergency contact (next of kin): on file', 'A note for your patient: be at the gate early'])
    assert.equal(clinical(x), false, x);
  for (const f of ['qantas/return-gmail.eml', 'conference/registration-ics-attachment.eml', 'marriott/confirmation-outlook.eml', 'other-doors/pasted-itinerary.txt', 'booking-com/confirmation-gmail.eml'])
    assert.equal(clinical(FX(f).toString('latin1')), false, f + ' is not patient mail');
  for (const f of ['negatives/patient-admission-letter.eml', 'negatives/discharge-summary-mentions-flight.eml']) {
    const r = await RD.read({ name: 'a.eml', data: R5(f) }, { now: NOW, country: 'AU' }); assert.deepEqual([r.items, r.clinical], [[], true], f);
  }
  const S = await startServer(t), a = client(S.B); await a.register(`pt${Date.now()}@example.com`, 'Sam Example');
  for (const [dir, f] of [[R5, 'negatives/patient-admission-letter.eml'], [R5, 'negatives/discharge-summary-mentions-flight.eml'], [R5B, 'clinical/theatre-list-invite.eml']]) {
    const [s, j] = await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ name: path.basename(f), data: dir(f).toString('base64') }) });
    assert.deepEqual([s, j.items, j.source, j.message], [200, [], null, 'Looks like patient mail. Nothing was kept'], f);
  }
  const [, j3] = await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ text: 'Patient: Jane Citizen\nBooking reference: K4TR9P\nQF504 Sydney (SYD) 07:05 to Brisbane (BNE) 08:35 4 March 2027' }) });
  assert.deepEqual([j3.items, j3.message], [[], 'Looks like patient mail. Nothing was kept'], 'a pasted letter too');
  assert.deepEqual((await a.call('/api/itinerary'))[1].sources, [], 'no source row, no stored original');
  assert.doesNotMatch(S.log(), /Elsewhere|Citizen|UR number|4471882/i, 'nothing of the letters in the log');
});

const R5B = f => fs.readFileSync(path.join(__dirname, 'fixtures', 'itinerary-r5b', f));
test('r5b fix 2: the eight bookings that mention health are read; the plain-worded clinical variants create nothing', async () => {
  const one = async (f, buf) => (await ING.ingestFixture(buf || R5B(f), { name: path.basename(f) })).items;
  for (const f of fs.readdirSync(path.join(__dirname, 'fixtures', 'itinerary-r5b', 'health-words')).filter(x => !x.endsWith('.json'))) {
    const exp = JSON.parse(R5B('health-words/' + f.replace(/\.[^.]+$/, '.expected.json'))).items, got = await one('health-words/' + f);
    assert.equal(got.length, exp.length, f + ' is read');
    for (const [k, e] of exp.entries()) assert.deepEqual(Object.fromEntries(Object.keys(e.critical).map(x => [x, I.criticalOf(got[k])[x]])), e.critical, f);
  }
  for (const f of ['gp-referral.eml', 'outpatient-letter.eml', 'pathology-result.eml', 'pharmacy-order.eml', 'summary-of-care-no-keywords.eml', 'theatre-list-invite.eml'])
    assert.deepEqual(await one('clinical/' + f), [], f + ' creates nothing');
});

test('r5b fix 3: text flights need both times; invalid imports are not made; calendar entries in an email make nothing; the guest name is checked', async () => {
  assert.deepEqual(RD.genericFlights('Booking reference: K9TT2M\nQF 933 Brisbane (BNE) to Perth (PER) on 4 March 2027 at 09:05', NOW), [], 'one time is not a flight');
  assert.equal(RD.genericFlights('Booking reference: K9TT2M\nQF 933 Brisbane (BNE) 09:05 to Perth (PER) 11:40 on 4 March 2027', NOW).length, 1);
  assert.deepEqual((await ING.ingestFixture(R5('hostile/instructions-in-paste.txt'), { name: 'instructions-in-paste.txt' })).items, [], 'the pasted instruction (one time) gives nothing');
  const bad = ING.assess({ items: [{ kind: 'stay', title: 'Royal Example Hotel Wing', to: { name: 'Royal Example Hotel Wing', country: 'AU' }, providerRef: '77318842', startLocal: '2027-03-04', endLocal: '2027-03-04', _how: 'generic' }], offsets: [] }, { now: NOW, trip: { id: 't' }, tripId: 't', senderOk: true });
  assert.deepEqual(bad, [], 'check-out on the check-in day: an error, so not created');
  const inv = Buffer.from('From: a@b.example\r\nSubject: dinner\r\nContent-Type: multipart/mixed; boundary="x"\r\n\r\n--x\r\nContent-Type: text/plain\r\n\r\nSee you\r\n--x\r\nContent-Type: text/calendar; name="d.ics"\r\n\r\nBEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;TZID=Australia/Brisbane:20270305T190000\r\nSUMMARY:Faculty dinner\r\nLOCATION:Riverbar, Brisbane\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n--x--\r\n');
  assert.deepEqual((await RD.read({ name: 'a.eml', data: inv }, { now: NOW, country: 'AU' })).items, [], 'a one-off entry inside an email creates nothing');
  const [st] = (await ING.ingestFixture(R5B('clinical/patient-travel-note.eml'), { name: 'patient-travel-note.eml' })).items;
  assert.deepEqual([st.title, st.review, st.reasons.includes('Different name')], ['Quest Chermside', 1, true], 'a patient\'s hotel waits with Different name (decision 1c)');
  assert.ok(I.whyLines({ ...st, details: {} }).length);
  assert.equal(RD.personName('Mrs Jane Citizen and her husband'), 'Jane Citizen'); assert.equal(RD.personName('EXAMPLE/SAM DR (2 adults)'), 'SAM EXAMPLE');
  const [mine] = (await ING.ingestFixture(Buffer.from('Your booking is confirmed at Quest Chermside\nConfirmation number: 5512093341\nCheck-in: 4 March 2027\nCheck-out: 7 March 2027\nGuest: Dr Sam Example'), { name: 'a.txt' })).items;
  assert.equal(mine.reasons.includes('Different name'), false, 'the doctor\'s own name passes');
});

test('r5b fix 4: markup must match the number, date, airports and departure time; text hidden inline does not count', async () => {
  for (const f of ['hostile/markup-backed-by-hidden-text.eml', 'hostile/markup-same-number-other-route.eml']) {
    const items = (await ING.ingestFixture(R5B(f), { name: path.basename(f) })).items;
    assert.ok(items.length && items.every(i => i.review === 1), f + ' waits');
  }
  for (const f of ['booking-com/confirmation-raw-jsonld.eml', 'virgin-australia/return-raw-jsonld.eml', 'car-hire/avis-confirmation-raw-jsonld.eml', 'rail/nsw-trainlink-raw-jsonld.eml', 'hilton/confirmation-microdata.eml'])
  {
    const expd = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'itinerary', f.replace(/\.eml$/, '.expected.json')), 'utf8')).items, got = (await ING.ingestFixture(FX(f), { name: path.basename(f) })).items;
    assert.equal(got.length, expd.length, f);
    for (const it of got) { assert.equal(it.review, 1, f + ' waits (r5c M1)'); assert.deepEqual(it.reasons, ['Check details']); }
    for (const [k, e] of expd.entries()) assert.deepEqual(Object.fromEntries(Object.keys(e.critical).map(x => [x, I.criticalOf(got[k])[x]])), e.critical, f + ': every field right');
  }
  const H = x => MIME.htmlToText(x);
  assert.equal(H('<div style="display:none">a <div>b</div> c</div>d'), 'd');
  assert.equal(H('<span style="visibility: hidden">a</span>d'), 'd');
  assert.equal(H('<p hidden>a</p>d'), 'd');
  assert.equal(H('<span style="font-size:0">a</span>d'), 'd'); assert.equal(H('<span style="font-size:0px;">a</span>d'), 'd');
  assert.equal(H('<span style="opacity:0">a</span>d'), 'd');
  assert.equal(H('<span style="color:#ffffff">a</span>d'), 'd'); assert.equal(H('<span style="color:#fff;background:#fff">a</span>d'), 'd');
  assert.equal(H('<span style="color:#fff;background-color:#003366">a</span>d'), 'a d', 'white on a dark background is visible');
  assert.equal(H('<span style="font-size:0.9em">a</span>d'), 'a d'); assert.equal(H('<span style="opacity:0.5">a</span>d'), 'a d');
  assert.ok(ms(() => H('<div style="display:none">'.repeat(20000))) < 1000, 'linear');
  assert.ok(ms(() => H('<div style="display:none">' + '<div>'.repeat(50000))) < 1000);
});

test('r5b fix 1: where a worker cannot start, imports are read in-process; /healthz and one log line say which', async (t) => {
  const S = await startServer(t, { NODE_OPTIONS: `--require ${path.join(__dirname, '_no-worker.js')}` }), a = client(S.B);
  await a.register(`nw${Date.now()}@example.com`, 'Sam Example');
  assert.equal((await (await fetch(S.B + '/healthz')).json()).reader, 'inline');
  const [, j1] = await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ name: 'return-gmail.eml', data: FX('qantas/return-gmail.eml').toString('base64') }) });
  assert.deepEqual(j1.items.map(i => i.details.flight).sort(), ['QF504', 'QF527']);
  const a2 = client(S.B); await a2.register(`nw2${Date.now()}@example.com`, 'Sam Example'); /* its own account: the synthetic pass shares the email's reference and route, so it would read as a reschedule (slice 5) */
  const [, j2] = await a2.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ name: 'boarding-pass.pkpass', data: FX('structured/boarding-pass.pkpass').toString('base64') }) });
  assert.deepEqual([j2.items.length, j2.items[0].details.flight, j2.items[0].confidence, j2.items[0].reasons], [1, 'QF527', 'high', ['Which trip?']], 'read in full; waits only for a trip');
  const [, j3] = await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ text: 'booking' + ' '.repeat(49000) + '!' }) });
  assert.equal(j3.message, 'No booking found');
  assert.match(S.log(), /^itinerary reader: inline \(worker threads unavailable: worker threads are not available here\)$/m, 'the reason, once');
  assert.equal((S.log().match(/itinerary reader:/g) || []).length, 1);
  assert.match((await (await fetch(S.B + '/healthz')).json()).readerReason, /worker threads unavailable/);
  const W = await startServer(t);
  assert.equal((await (await fetch(W.B + '/healthz')).json()).reader, 'worker');
  assert.match(W.log(), /^itinerary reader: worker$/m);
});
test('r5 fix 8: the generic rules refuse hospitals, sales and cancellations, and read legs from one block or not at all', async () => {
  const one = async f => (await ING.ingestFixture(R5(f), { name: path.basename(f) })).items;
  assert.deepEqual(await one('negatives/hotel-offer.eml'), [], 'fixture f');
  assert.deepEqual(await one('negatives/cancellation-notice.eml'), [], 'fixture g');
  assert.deepEqual(RD.genericStay('Admission confirmed at St Elsewhere Private Hospital\nCheck-in: 4 March 2027\nCheck-out: 6 March 2027\nBooking number: 88345217\nRoom 4', '', NOW, 'AU'), [], 'fixture d, even without the patient check');
  const h = (await one('qantas/reordered-12h-gmail.eml')).map(i => [i.details.flight, i.from.code, i.to.code, i.startLocal, i.endLocal]);
  assert.deepEqual(h, [['QF504', 'SYD', 'BNE', '2027-03-04T07:05', '2027-03-04T08:35'], ['QF527', 'BNE', 'SYD', '2027-03-07T17:00', '2027-03-07T19:35']], 'fixture h: both legs right');
  const mixed = 'Booking reference: K4TR9P\n\nFlight QF 504 4 March 2027\nDeparting 7:05 am Sydney (SYD)\nFlight QF 527 7 March 2027\nArriving 8:35 am Brisbane (BNE)\nDeparting 5:00 pm Brisbane (BNE) Arriving 7:35 pm Sydney (SYD)';
  for (const x of RD.genericFlights(mixed, NOW)) assert.notDeepEqual([x.details.flight, x.from.code, x.to.code], ['QF504', 'BNE', 'SYD'], 'never one leg\'s number with the other\'s route');
  assert.deepEqual(RD.genericFlights('Booking reference: K4TR9P\nYour flight QF504 Sydney (SYD) to Brisbane (BNE) 4 March 2027 07:05 has been cancelled.', NOW), []);
  assert.equal(RD.genericFlights('Booking reference: K4TR9P\nQF504 Sydney (SYD) 07:05 to Brisbane (BNE) 08:35 4 March 2027\n\n' + 'Thank you for flying with us. '.repeat(8) + '\nFare rules: changes and cancellations may attract a fee.', NOW).length, 1, 'fine print far from the flight is not a cancellation');
});

test('r5 fix 9: every reason has a why line, on the S5 card and the detail sheet', () => {
  const base = { kind: 'flight', details: { flight: 'QF1', passengers: ['Pat Other'] }, from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-03-03T09:00', endLocal: '2027-03-03T10:30', startUtc: 1, endUtc: 2, tripId: 't' };
  const why = reasons => I.whyLines({ ...base, review: 1, reasons });
  assert.deepEqual(why(['Check details']), ['Read from an import: check each detail']);
  assert.deepEqual(why(['Outside trip dates']), ['Starts Wed 3 Mar 2027, outside this trip’s dates']);
  assert.deepEqual(why(['Different name']), ['Booked for Pat Other']);
  assert.deepEqual(why(['Clashes']), ['Overlaps another booking on this trip']);
  assert.deepEqual(why(['New sender']), ['From an address you have not forwarded from']);
  assert.deepEqual(I.whyLines({ ...base, tripId: null, reasons: ['Which trip?'] }), ['Not on a trip yet: choose one']);
  for (const r of I.REASONS) assert.ok(why([r]).length, r + ' has a why line');
  /* a problem found at import is stored with the start field and shown */
  const it = { ...base, reasons: ['Check details'], fieldsSrc: { startLocal: { label: 'Email', why: ['The stated time zone does not match the airport'] } } };
  assert.deepEqual(I.whyLines(it), ['The stated time zone does not match the airport']);
  const ok = ING.assess({ items: [{ kind: 'flight', details: { flight: 'QF504' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-03-04T07:05', endLocal: '2027-03-04T08:35', providerRef: 'K4TR9P', _how: 'jsonld' }],
    offsets: [{ code: 'SYD', x: { local: '2027-03-04T07:05', offset: 480 } }] }, { now: NOW, trip: { id: 't' }, tripId: 't', senderOk: true });
  assert.deepEqual([ok[0].reasons, ok[0].why], [['Check details'], ['The stated time zone does not match the airport', ING.READ_FROM_MARKUP]]);
  assert.match(read('itin-doors.js'), /A\.whyLines\(i\)/); assert.match(read('app.js'), /HI\.whyLines\(i\)/);
  assert.doesNotMatch(read('itin-doors.js'), /Keep file/, 'fix 7: Keep file is gone until slice 8');
});

test('r5c M1: booking data hidden in an email fills a booking but never files it; calendar files and passes still do', async () => {
  const one = async (dir, f) => (await ING.ingestFixture(fs.readFileSync(path.join(__dirname, 'fixtures', dir, f)), { name: path.basename(f) })).items;
  const r = ING.assess({ items: [{ kind: 'flight', details: { flight: 'QF504' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-03-04T07:05', endLocal: '2027-03-04T08:35', providerRef: 'K4TR9P', _how: 'jsonld' }], offsets: [] }, { now: NOW, trip: { id: 't' }, tripId: 't', senderOk: true });
  assert.deepEqual([r[0].review, r[0].reasons, r[0].why], [true, ['Check details'], [ING.READ_FROM_MARKUP]], 'agreeing markup waits, and says so');
  const [a] = await one('itinerary-r5', 'hostile/markup-contradicts-text.eml');
  assert.equal(a.review, 1); assert.equal(RD.MARKUP_DISAGREES.length > 0, true);
  for (const f of fs.readdirSync(path.join(__dirname, 'fixtures', 'itinerary-r5c', 'hidden')).filter(x => !x.endsWith('.json')))
    for (const it of await one('itinerary-r5c', 'hidden/' + f)) assert.equal(it.review, 1, f + ' waits');
  for (const it of await one('itinerary-r5c', 'hostile/markup-borrows-the-other-legs-time.eml')) assert.equal(it.review, 1);
  const [pk] = await one('itinerary', 'structured/boarding-pass.pkpass'); assert.equal(pk.review, 0, 'a pass still files itself');
  for (const it of await one('itinerary', 'structured/flight-tzid.ics')) assert.equal(it.review, 0, 'a calendar file still files itself');
});

/* ---------- slice 4: vendor templates and generic rules ---------- */
const TPLS = require('../lib/itinerary-templates.js');
test('slice 4: the template registry; every template ships unverified and its readings wait, saying why', async () => {
  assert.ok(TPLS.TEMPLATES.length >= 11);
  for (const x of TPLS.TEMPLATES) { assert.equal(x.verified, false, x.id + ' ships verified: false (decision 5)'); assert.ok(Number.isInteger(x.version) && x.kinds.length && x.vendor, x.id); }
  const pick = (from, subject) => (TPLS.templateFor({ from, subject, text: '' }) || {}).id;
  assert.deepEqual([pick('Qantas <b@qantas.example>', 'x'), pick('x', 'Your Virgin Australia booking'), pick('Air New Zealand <a@airnz.example>', 'x'), pick('Jetstar <j@jetstar.example>', 'x'), pick('Booking.com <n@booking.example>', 'x'),
    pick('Expedia <t@expedia.example>', 'x'), pick('Airbnb <a@airbnb.example>', 'x'), pick('Hilton <r@hilton.example>', 'x'), pick('x', 'Registration confirmed: X 2027'), pick('Europcar <r@europcar.example>', 'x'), pick('V/Line <b@vline.example>', 'x'), pick('A Friend <a@b.example>', 'hello')],
    ['qantas', 'virgin-australia', 'air-new-zealand', 'jetstar', 'booking-com', 'expedia', 'airbnb', 'hotel-chains', 'conference-registration', 'car-hire', 'rail', undefined]);
  const [nz] = (await ING.ingestFixture(FX('air-new-zealand/nz-domestic-outlook.eml'), { name: 'a.eml' })).items;
  assert.deepEqual([nz.details.flight, nz.from.code, nz.to.code, nz.review, nz.reasons], ['NZ421', 'AKL', 'WLG', 1, ['Check details']], 'towns read by the Air New Zealand template');
  const r = ING.assess({ items: [{ kind: 'flight', details: { flight: 'NZ421' }, from: { code: 'AKL' }, to: { code: 'WLG' }, startLocal: '2027-03-04T07:00', endLocal: '2027-03-04T08:05', providerRef: '4RTX9K', _how: 'template', _tpl: 'air-new-zealand' }], offsets: [] }, { now: NOW, trip: { id: 't' }, tripId: 't', senderOk: true });
  assert.deepEqual([r[0].review, r[0].why], [true, ['Read with the Air New Zealand layout, not yet checked on real mail: check each detail']]);
});

test('slice 4 D: an email files itself only when a verified template\'s reading matches its hidden booking data on every critical field', async () => {
  const f = 'virgin-australia/return-raw-jsonld.eml', va = TPLS.TEMPLATES.find(x => x.id === 'virgin-australia');
  assert.ok((await ING.ingestFixture(FX(f), { name: 'a.eml' })).items.every(i => i.review === 1), 'unverified: waits');
  va.verified = true;
  try {
    const items = (await ING.ingestFixture(FX(f), { name: 'a.eml' })).items;
    assert.deepEqual(items.map(i => [i.details.flight, i.review]), [['VA921', 0], ['VA934', 0]], 'verified and agreeing: files');
    assert.ok((await ING.ingestFixture(FX('virgin-australia/return-apple.eml'), { name: 'a.eml' })).items.every(i => i.review === 1), 'verified but no markup to agree with: waits');
    const bad = Buffer.from(FX(f).toString('latin1').replace(/"departureTime":"2027-02-16T06:00:00\+11:00"/, '"departureTime":"2027-02-16T09:00:00+11:00"'), 'latin1');
    const b = (await ING.ingestFixture(bad, { name: 'a.eml' })).items;
    assert.deepEqual(b.map(i => [i.details.flight, i.startLocal, i.review]), [['VA921', '2027-02-16T06:00', 1], ['VA934', '2027-02-19T18:30', 0]], 'the leg whose markup differs on one field waits, read from the text; the leg that agrees files');
  } finally { va.verified = false; }
});

test('slice 4 A-C: the three false drops are read; every clinical fixture still gives nothing or waits with Different name', async () => {
  const dir = d => path.join(__dirname, 'fixtures', d);
  for (const f of ['expedition-flight-next-of-kin.eml', 'flight-be-patient.eml', 'pathology-conference.eml'])
    assert.equal((await ING.ingestFixture(fs.readFileSync(path.join(dir('itinerary-r5c'), 'health-words', f)), { name: f })).items.length, 1, f);
  const clin = [['itinerary-r5', 'negatives', ['patient-admission-letter.eml', 'discharge-summary-mentions-flight.eml']], ['itinerary-r5b', 'clinical', fs.readdirSync(path.join(dir('itinerary-r5b'), 'clinical')).filter(x => !x.endsWith('.json'))],
    ['itinerary-r5c', 'clinical', fs.readdirSync(path.join(dir('itinerary-r5c'), 'clinical')).filter(x => !x.endsWith('.json'))], ['itinerary', 'negatives', ['clinical.eml']]];
  for (const [d, g, files] of clin) for (const f of files) {
    const items = (await ING.ingestFixture(fs.readFileSync(path.join(dir(d), g, f)), { name: f })).items;
    assert.ok(items.every(i => i.review === 1 && i.reasons.includes('Different name')), `${d}/${g}/${f}: nothing, or waits with Different name`);
  }
  assert.equal(ING.surname('EXAMPLE/SAM DR'), 'example'); assert.equal(ING.surname('MR SAM EXAMPLE'), 'example');
});

test('slice 4 rules: changes read the new booking only, cancellations make nothing, agent shorthand, linear time', async () => {
  const one = async f => (await ING.ingestFixture(FX(f), { name: path.basename(f) })).items;
  assert.deepEqual((await one('qantas/schedule-change-gmail.eml')).map(i => [i.details.flight, i.startLocal]), [['QF612', '2027-03-04T08:00']]);
  assert.deepEqual((await one('virgin-australia/schedule-change-outlook.eml')).map(i => i.startLocal), ['2027-03-21T09:10']);
  for (const f of ['qantas/cancellation-outlook.eml', 'jetstar/cancellation-gmail.eml', 'booking-com/cancellation-apple.eml', 'airbnb/cancellation-gmail.eml', 'negatives/check-in-reminder.eml']) assert.deepEqual(await one(f), [], f);
  assert.deepEqual(RD.gdsLegs('QF 438 Y 04MAR SYDMEL HK1 0700 0835\nQF 1 Y 31DEC SYDLHR HK1 1600 0520+1', Date.parse('2027-02-01')).map(x => [x.details.flight, x.startLocal, x.endLocal]),
    [['QF438', '2027-03-04T07:00', '2027-03-04T08:35'], ['QF1', '2027-12-31T16:00', '2028-01-01T05:20']]);
  const sp = ' '.repeat(49000);
  for (const [name, fn] of [['gds', () => RD.genericFlights('Booking ref K4TR9P\nQF504' + sp + '!', NOW)], ['towns', () => RD.genericFlights('Booking ref K4TR9P\nQF504 ' + 'Melbourne '.repeat(5000), NOW, '', { towns: true })],
    ['date range', () => RD.dateRange('5 to' + sp + 'x', NOW)], ['car', () => RD.carHire('Pick up' + sp + '\nReturn' + sp + '\nReservation number: 12345', NOW, 'Avis', 'AU')], ['rail', () => RD.railTrips('A' + sp + 'to B\nDepart 10:00\nArrive 11:00', NOW, 'V/Line', 'AU')],
    ['stay', () => RD.genericStay('hotel Check-in' + sp + 'Check-out' + sp, '', NOW, 'AU')], ['style classes', () => MIME.htmlToText('<style>' + '.a'.repeat(30000) + '</style><div class="a">x</div>')]])
    assert.ok(ms(fn) < 1000, name);
});

test('slice 4: a code beside its time is an airport; towns count only inside an airline template, so a letter that mentions a flight by town makes nothing', async () => {
  const one = async t => (await ING.ingestFixture(Buffer.from(t), { name: 'a.txt' })).items.map(i => [i.details.flight, i.from.code, i.to.code, i.startLocal, i.endLocal]);
  assert.deepEqual(await one('Your trip to Perth\nBooking ref: X7RT2K\nFri 9 Apr 2027\nQF 583 · SYD 08:30 → PER 11:25'), [['QF583', 'SYD', 'PER', '2027-04-09T08:30', '2027-04-09T11:25']]);
  assert.deepEqual(await one('Booking reference: K9TT2M\nMrs Citizen flew QF 933 Brisbane to Perth on 4 March 2027, left 09:05, and was seen at 14:30.'), []);
});

test('slice 4: the reader self-test runs inside a request, not at start-up; a worker that is slow to start once does not leave the instance inline', async (t) => {
  const S = await startServer(t, { NODE_OPTIONS: `--require ${path.join(__dirname, '_slow-worker.js')}`, HOGGY_TEST_SLOW_WORKERS: '2', HOGGY_TEST_SELFTEST_MS: '300,300' }), a = client(S.B);
  await a.register(`sw${Date.now()}@example.com`, 'Sam Example');
  /* nothing is tested at module load: an instance frozen between requests mid-test would time out on thaw */
  assert.doesNotMatch(read('server.js').replace(/\/\*[\s\S]*?\*\//g, ''), /^const ITIN_READER[^\n]*selfTest\(\)/m);
  assert.equal(spawnSync(process.execPath, ['-e', "const W = require('./lib/itinerary-worker.js'); setTimeout(() => process.stdout.write(String(W.mode())), 300)"], { cwd: ROOT, encoding: 'utf8' }).stdout, 'null');
  const h1 = await (await fetch(S.B + '/healthz')).json();
  assert.deepEqual([h1.reader, h1.readerReason], ['inline', 'no worker running after 300 ms'], 'two slow starts: inline for now, with the reason');
  const [, j] = await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ name: 'return-gmail.eml', data: FX('qantas/return-gmail.eml').toString('base64') }) });
  assert.deepEqual(j.items.map(i => i.details.flight).sort(), ['QF504', 'QF527'], 'the import tried a worker again, and it worked');
  const h2 = await (await fetch(S.B + '/healthz')).json();
  assert.deepEqual([h2.reader, h2.readerReason], ['worker', undefined], 'one worker that answers proves the mode');
  assert.match(S.log(), /^itinerary reader: inline \(no worker running after 300 ms\)$/m); assert.match(S.log(), /^itinerary reader: worker$/m);
});

/* ---------- review r8: fixes 1 to 6, 8 and 9 ---------- */
const R8 = f => fs.readFileSync(path.join(__dirname, 'fixtures', 'itinerary-r8', f));
const crit = async (buf, name) => (await ING.ingestFixture(buf, { name })).items.map(i => I.criticalOf(i));
test('r8 fixes 1-5: stay dates in more forms, names end before the verb, stacked Air New Zealand legs, Collection, rail from text', async () => {
  const want = async (dir, f) => { const exp = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', dir, f.replace(/\.[a-z]+$/, '.expected.json')), 'utf8')).items.map(i => i.critical);
    const got = await crit(fs.readFileSync(path.join(__dirname, 'fixtures', dir, f)), path.basename(f));
    assert.equal(got.length, exp.length, f); for (const [k, e] of exp.entries()) for (const key of Object.keys(e)) assert.equal(String(got[k][key]).toUpperCase(), String(e[key]).toUpperCase(), `${f}: ${key}`); };
  for (const f of ['hotels/novotel-slash-dates-raw.eml', 'hotels/crowne-plaza-hyphen-dates-outlook.eml', 'expedia/wotif-hotel-raw.eml', 'expedia/package-yearless-gmail.eml', 'airbnb/date-range-paste.txt',
    'hotels/hilton-updated-gmail.eml', 'air-new-zealand/towns-yearless-gmail.eml', 'car-hire/europcar-collection-outlook.eml', 'rail/nsw-trainlink-text-raw.eml']) await want('itinerary-r8', f);
  /* the same forms in fixtures of our own, written before the readers were checked against them */
  for (const f of ['hilton/ihg-slash-dates-raw.eml', 'accor/quest-hyphen-dates-outlook.eml', 'airbnb/holiday-rental-paste.txt', 'qantas/stacked-towns-apple.eml', 'virgin-australia/dates-after-times-raw.eml', 'car-hire/avis-collect-gmail.eml',
    'rail/queensland-rail-overnight-raw.eml', 'marriott/name-before-verb-outlook.eml', 'accor/welcome-to-gmail.eml']) await want('itinerary', f);
  assert.deepEqual(RD.dateRange('12–15 Apr 2027 · 3 nights', NOW), ['2027-04-12', '2027-04-15']);
});

test('r8 fix 6: care homes are not stays, and "Resident:" is read as a name', async () => {
  assert.deepEqual(await crit(R8('clinical/respite-booking.eml'), 'respite-booking.eml'), []);
  assert.deepEqual(await crit(FX('negatives/aged-care-admission.eml'), 'aged-care-admission.eml'), []);
  for (const w of ['Respite stay', 'Example Nursing Home', 'Sunset Care Home', 'Example Hospice']) assert.deepEqual(RD.genericStay(`Your booking at ${w} is confirmed.\nBooking number: 55120\nCheck-in: 15 March 2027\nCheck-out: 29 March 2027`, '', NOW, 'AU'), [], w);
  const [st] = RD.genericStay('Your booking at Quest Chermside is confirmed.\nBooking number: 55120\nCheck-in: 15 March 2027\nCheck-out: 29 March 2027\nResident: Mrs Jane Citizen', '', NOW, 'AU');
  assert.deepEqual(st._names, ['Jane Citizen']);
});

test('r8 fix 8: /healthz answers within 2 s while the self-test runs on; a frozen process does not use up the deadline', async (t) => {
  const S = await startServer(t, { NODE_OPTIONS: `--require ${path.join(__dirname, '_slow-worker.js')}`, HOGGY_TEST_SLOW_WORKERS: '2', HOGGY_TEST_SELFTEST_MS: '2500,2500' });
  const t0 = Date.now(), h = await (await fetch(S.B + '/healthz')).json(), took = Date.now() - t0;
  assert.ok(took < 2000, `answered in ${took} ms`); assert.equal(h.reader, 'testing');
  await new Promise(r => setTimeout(r, 5500));
  assert.deepEqual(await (await fetch(S.B + '/healthz')).json().then(x => [x.reader, x.readerReason]), ['inline', 'no worker running after 2500 ms']);
  /* a process frozen for 3 s (here: the event loop held) does not count against a 1.5 s deadline */
  const r = spawnSync(process.execPath, ['--require', path.join(__dirname, '_slow-worker.js'), '-e', `
    const W = require(${JSON.stringify(path.join(ROOT, 'lib/itinerary-worker.js'))});
    const p = W.viaWorker({ text: 'x' }, { now: 0, country: 'AU', ms: 1500 }); const until = Date.now() + 3000; while (Date.now() < until) {}
    const keep = setInterval(() => {}, 1000), thaw = Date.now(); p.then(x => { process.stdout.write(JSON.stringify({ after: Date.now() - thaw, reason: x.reason })); clearInterval(keep); });`], { env: { ...process.env, HOGGY_TEST_SLOW_WORKERS: '1' }, encoding: 'utf8' });
  const o = JSON.parse(r.stdout); assert.ok(o.after >= 1000, `the deadline moved on by the frozen time: ${o.after} ms after the thaw`); assert.equal(o.reason, 'no worker running after 1500 ms');
});

test('r8 fix 9: test servers take a free port from the system', () => {
  const { freePort } = require('./_port.js'), p = freePort();
  assert.ok(p > 0 && p < 65536);
  const r = spawnSync(process.execPath, ['-e', `require('node:net').createServer().listen(${p}, '127.0.0.1', function () { this.close(); process.stdout.write('ok'); })`], { encoding: 'utf8' });
  assert.equal(r.stdout, 'ok', 'the port can be listened on');
  for (const f of ['itinerary.test.js', 'reviews.test.js', 'pg.test.js', 'hoggy.test.js', 'e2e/itinerary-trip.js']) assert.doesNotMatch(read('tests/' + f), /Math\.random\(\) \* \d{5}/, f + ' takes a free port');
});

/* ---------- slice 5: lifecycle and matching (spec 4.3, 4.6, Gate 5.2) ---------- */
const SECRET = 'test-inbound-secret-0123456789abcdef';
const eml = (subject, date, body, from = 'Qantas <bookings@qantas.example>') => Buffer.from(`From: ${from}\r\nTo: Sam Example <sam@example.com>\r\nSubject: ${subject}\r\nDate: ${date}\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}\r\n`);
const leg = (no, day, from, fromCode, dep, to, toCode, arr, { ref = 'K4TR9P', pax = 'MR SAM EXAMPLE', extra = '' } = {}) => `Booking reference: ${ref}\nPassenger: ${pax}\n\n${no} ${day}\nDepart ${from} (${fromCode}) ${dep}\nArrive ${to} (${toCode}) ${arr}${extra}\n`;
async function lifecycleServer(t) {
  const S = await startServer(t, { HOGGY_MAIL_LIVE: '1', HOGGY_INBOUND_SECRET: SECRET }), a = client(S.B);
  await a.register(`lc${Date.now()}${Math.random().toString(36).slice(2, 6)}@example.com`, 'Sam Example');
  await a.call('/api/state', { method: 'PUT', body: JSON.stringify({ state: { trips: [{ id: 'trip-a', confId: 'ages-asm-2027', tag: 'ages27', status: 'planned' }, { id: 'trip-b', confId: 'allg-asm-2027', tag: 'allg27', status: 'planned' }] }, baseRev: 0 }) });
  const up = async (buf, extra = {}) => (await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ name: 'mail.eml', data: buf.toString('base64'), ...extra }) }))[1];
  const items = async () => (await a.call('/api/itinerary'))[1].items;
  const patch = async (it, body) => (await a.call('/api/itinerary/items/' + it.id, { method: 'PATCH', body: JSON.stringify({ version: it.version, ...body }) }))[1];
  const me = (await a.call('/api/me'))[1].user;
  const hook = (body, secret = SECRET) => fetch(S.B + '/api/inbound/email', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hoggy-Secret': secret }, body: JSON.stringify(body) }).then(async r => [r.status, await r.json()]);
  return { S, a, up, items, patch, me, hook };
}
const QF504 = (day = 'Thursday 04 March 2027', dep = '07:05', arr = '08:35', o = {}) => leg('QF504', day, 'Sydney', 'SYD', dep, 'Brisbane', 'BNE', arr, o);

test('Gate 5.2: same email twice; a check-in reminder fills the seat; two hotel confirmations for one stay; trip matching by rule 3', async (t) => {
  const { up, items } = await lifecycleServer(t);
  const first = eml('Your Qantas booking K4TR9P', 'Wed, 10 Feb 2027 18:41:00 +1100', QF504());
  const r1 = await up(first); assert.equal(r1.items.length, 1); assert.equal(r1.items[0].tripId, 'trip-a', 'rule 3: SYD to BNE on 4 March, inside the AGES window, Brisbane within 150 km');
  const r2 = await up(first); assert.equal(r2.duplicate, true); assert.equal((await items()).length, 1, 'same email twice: one item');
  const before = (await items())[0];
  const r3 = await up(eml('Check in now for QF504', 'Wed, 3 Mar 2027 07:05:00 +1100', QF504(undefined, undefined, undefined, { extra: '\nSeat 14C' })));
  const after = (await items()).filter(i => i.kind === 'flight');
  assert.equal(after.length, 1, 'the reminder makes no second item'); assert.equal(after[0].details.seat, '14C', 'seat filled');
  assert.deepEqual([after[0].reasons, after[0].review], [before.reasons, before.review], 'no new reason'); assert.equal(r3.message, null);
  const stay = (from, ref) => eml('Booking confirmed', 'Mon, 8 Feb 2027 10:15:00 +1100', `Your booking at Rydges Southbank Brisbane is confirmed.\nAddress: 9 Glenelg St, South Brisbane QLD 4101, Australia\nConfirmation number: ${ref}\nCheck-in: Wednesday 3 March 2027\nCheck-out: Saturday 6 March 2027\nGuest: Sam Example`, from);
  await up(stay('Booking.com <noreply@booking.example>', '4012345678')); await up(stay('Rydges <res@rydges.example>', 'RYD-88213'));
  const stays = (await items()).filter(i => i.kind === 'stay');
  assert.equal(stays.length, 1, 'one stay'); assert.deepEqual([stays[0].providerRef, stays[0].details.agent_ref], ['4012345678', 'RYD-88213'], 'both references kept');
  assert.equal(stays[0].tripId, 'trip-a', 'rule 3: a stay in the conference city');
});

test('Gate 5.2: a schedule change is one item with history and Undo; a reschedule updates; an older email never wins; typed values are kept', async (t) => {
  const { up, items, patch } = await lifecycleServer(t);
  await up(eml('Your Qantas booking K4TR9P', 'Wed, 10 Feb 2027 18:41:00 +1100', QF504()));
  await up(eml('Your flight time has changed', 'Fri, 12 Feb 2027 09:00:00 +1100', QF504(undefined, '09:10', '10:40')));
  let [f] = await items();
  assert.equal((await items()).length, 1); assert.deepEqual([f.startLocal, f.endLocal, f.reasons.includes('Changed'), f.review], ['2027-03-04T09:10', '2027-03-04T10:40', true, 1]);
  const h = f.history.find(x => x.kind === 'change'); assert.deepEqual([h.before.startLocal, h.after.startLocal], ['2027-03-04T07:05', '2027-03-04T09:10'], 'history has the old time');
  f = (await patch(f, { undo: true })).item; assert.deepEqual([f.startLocal, f.reasons.includes('Changed')], ['2027-03-04T07:05', false], 'Undo restores it');
  /* an older email, forwarded late, changes nothing */
  await up(eml('Your Qantas booking K4TR9P (old)', 'Mon, 1 Feb 2027 09:00:00 +1100', QF504(undefined, '06:00', '07:30')));
  assert.equal((await items())[0].startLocal, '2027-03-04T07:05', 'older email: unchanged');
  /* a reschedule: same reference and route, another number and date */
  await up(eml('Your new flight', 'Sat, 13 Feb 2027 09:00:00 +1100', leg('QF506', 'Friday 05 March 2027', 'Sydney', 'SYD', '08:00', 'Brisbane', 'BNE', '09:30')));
  const all = await items(); assert.equal(all.length, 1, 'not two items'); assert.deepEqual([all[0].details.flight, all[0].startLocal], ['QF506', '2027-03-05T08:00']);
  /* the doctor types a time; a newer confirmation with another time keeps the doctor's */
  f = all[0]; f = (await patch(f, { set: { startLocal: '2027-03-05T08:15' } })).item;
  await up(eml('Your itinerary', 'Sun, 14 Feb 2027 09:00:00 +1100', leg('QF506', 'Friday 05 March 2027', 'Sydney', 'SYD', '08:00', 'Brisbane', 'BNE', '09:30', { extra: '\n' })));
  f = (await items())[0];
  assert.deepEqual([f.startLocal, f.reasons.includes('Typed by you')], ['2027-03-05T08:15', true], "doctor's value kept");
  f = (await patch(f, { useEmail: true })).item; assert.deepEqual([f.startLocal, f.reasons.includes('Typed by you')], ['2027-03-05T08:00', false], 'Use email applies it');
});

test('Gate 5.2: a cancellation; one for an unknown booking; two travellers on one reference; clashing flights; +tag wins over the dates', async (t) => {
  const { up, items, patch, me, hook, a } = await lifecycleServer(t);
  await up(eml('Your Qantas booking K4TR9P', 'Wed, 10 Feb 2027 18:41:00 +1100', QF504()));
  const cx = eml('Your Qantas booking K4TR9P has been cancelled', 'Mon, 15 Feb 2027 09:00:00 +1100', 'Booking reference: K4TR9P\nYour flight QF504 on Thursday 04 March 2027 has been cancelled.\n');
  const rc = await up(cx); let [f] = await items();
  assert.deepEqual([f.status, f.review, f.reasons.includes('Cancelled'), rc.items.length], ['cancelled', 1, true, 1], 'cancelled, in review, still listed');
  f = (await patch(f, { keep: true })).item; assert.deepEqual([f.status, f.reasons.includes('Cancelled')], ['active', false], 'Keep restores active');
  const unknown = await up(eml('Your booking ZZ9QQQ has been cancelled', 'Mon, 15 Feb 2027 09:00:00 +1100', 'Booking reference: ZZ9QQQ\nYour flight QF1 has been cancelled.\n'));
  assert.deepEqual([unknown.items, unknown.message], [[], 'No booking found'], 'unknown booking: no item');
  /* a second traveller on the same reference */
  await up(eml('Your Qantas booking K4TR9P', 'Thu, 11 Feb 2027 18:41:00 +1100', QF504(undefined, undefined, undefined, { pax: 'MS ALEX OTHER' })));
  const legs = (await items()).filter(i => (i.details || {}).flight === 'QF504');
  assert.equal(legs.length, 2, 'not merged'); assert.ok(legs.find(i => (i.details.passengers || [])[0] === 'MS ALEX OTHER').reasons.includes('Different name'));
  /* an overlapping flight */
  await up(eml('Your Virgin Australia booking VZ2KLM', 'Thu, 11 Feb 2027 18:41:00 +1100', leg('VA920', 'Thursday 04 March 2027', 'Sydney', 'SYD', '07:30', 'Brisbane', 'BNE', '09:00', { ref: 'VZ2KLM' }), 'Virgin Australia <noreply@virginaustralia.example>'));
  assert.ok((await items()).find(i => i.details.flight === 'VA920').reasons.includes('Clashes'), 'both kept, Clashes');
  /* the return flight for trip A, forwarded to +allg27: filed to B, Outside trip dates */
  const inbox = me.inbox.split('@'); const to = `${inbox[0]}+allg27@${inbox[1]}`;
  const raw = eml('Your Qantas booking R2TKQ8', 'Wed, 10 Feb 2027 18:41:00 +1100', leg('QF527', 'Sunday 07 March 2027', 'Brisbane', 'BNE', '17:00', 'Sydney', 'SYD', '19:35', { ref: 'R2TKQ8' })).toString();
  const [hs, hb] = await hook({ From: me.email, To: to, Subject: 'Fwd: Your Qantas booking R2TKQ8', TextBody: 'see below', RawEmail: raw });
  assert.equal(hs, 200); assert.equal(hb.ok, true, 'the receipt path answers as before');
  const ret = (await items()).find(i => i.details.flight === 'QF527');
  assert.deepEqual([ret.tripId, ret.reasons.includes('Outside trip dates')], ['trip-b', true], 'the hint wins');
  /* Remove deletes */
  assert.equal((await a.call('/api/itinerary/items/' + f.id, { method: 'DELETE' }))[0], 200);
});

test('slice 5 webhook: +tag, MailboxHash and #tag; RawEmail or the parsed fields; the sender list; the receipt inbox unchanged; in the trip at once', async (t) => {
  const { a, items, me, hook } = await lifecycleServer(t);
  const [local, domain] = me.inbox.split('@');
  const body = (ref, no, day) => leg(no, day, 'Sydney', 'SYD', '07:05', 'Brisbane', 'BNE', '08:35', { ref });
  const t0 = Date.now();
  /* no RawEmail: the message is rebuilt from TextBody; MailboxHash carries the tag */
  let [s] = await hook({ From: `Sam Example <${me.email}>`, To: `${local}@${domain}`, MailboxHash: 'ages27', Subject: 'Fwd: Qantas booking A1BCDE', TextBody: body('A1BCDE', 'QF500', 'Thursday 04 March 2027') });
  assert.equal(s, 200);
  let it = (await items()).find(i => i.details.flight === 'QF500');
  assert.ok(Date.now() - t0 < 60e3, 'within 60 s'); assert.deepEqual([it.tripId, it.reasons.includes('New sender'), it.sender], ['trip-a', false, me.email.toLowerCase()], 'the account address is on the list');
  /* #tag in the subject, from an address not on the list */
  [s] = await hook({ From: 'Sam at work <sam.example@hospital.example>', To: `${local}@${domain}`, Subject: 'Fwd: Qantas booking B2CDEF #allg27', TextBody: body('B2CDEF', 'QF520', 'Tuesday 04 May 2027') });
  it = (await items()).find(i => i.details.flight === 'QF520');
  assert.deepEqual([it.tripId, it.reasons.includes('New sender'), it.review], ['trip-b', true, 1], 'never files itself from a new sender');
  /* add the address: New sender clears */
  assert.equal((await a.call('/api/itinerary/senders', { method: 'POST', body: JSON.stringify({ email: 'sam.example@hospital.example' }) }))[0], 200);
  assert.deepEqual((await a.call('/api/itinerary/senders'))[1].senders, ['sam.example@hospital.example']);
  assert.equal((await items()).find(i => i.details.flight === 'QF520').reasons.includes('New sender'), false);
  /* the receipt inbox still gets the mail, as before */
  const inbox = (await a.call('/api/inbox'))[1]; assert.ok(Array.isArray(inbox) ? inbox.length >= 2 : (inbox.items || []).length >= 2, 'receipt path unchanged');
  /* a wrong secret is still refused */
  assert.equal((await hook({ To: `${local}@${domain}` }, 'wrong'))[0], 401);
});

test('slice 5: a return leg under the same reference is a second leg, not a reschedule of the first', () => {
  const L = require('../lib/itinerary-lifecycle.js'), held = [{ id: 'x', kind: 'flight', status: 'active', providerRef: 'Q7XK2M', dedupeKey: 'flight|QF504|SYD|2027-02-16', details: { flight: 'QF504' }, from: { code: 'SYD' }, to: { code: 'BNE' } }];
  assert.equal(L.findMatch({ kind: 'flight', providerRef: 'Q7XK2M', dedupeKey: 'flight|QF527|BNE|2027-02-19', details: { flight: 'QF527' }, from: { code: 'BNE' }, to: { code: 'SYD' } }, held), null);
  assert.equal(L.findMatch({ kind: 'flight', providerRef: 'Q7XK2M', dedupeKey: 'flight|QF506|SYD|2027-02-17', details: { flight: 'QF506' }, from: { code: 'SYD' }, to: { code: 'BNE' } }, held).how, 'ref');
});

test('slice 5 trip matching (4.6): a conference registration names its trip; two trips in range decide nothing; an unfiled item is filed once its trip exists', () => {
  const L = require('../lib/itinerary-lifecycle.js'), RVm = require('../lib/reviews.js').mentions;
  const A = { id: 'a', tag: 'ages27', plan: {}, conf: { name: 'AGES Annual Scientific Meeting 2027', start: '2027-03-04', end: '2027-03-06', city: 'Brisbane', lat: -27.47, lng: 153.03 } };
  const B = { id: 'b', tag: 'x27', plan: {}, conf: { name: 'Example Brisbane Meeting 2027', start: '2027-03-05', end: '2027-03-07', city: 'Brisbane', lat: -27.47, lng: 153.03 } };
  assert.equal(L.matchTrip({ kind: 'event', title: 'AGES Annual Scientific Meeting 2027', startLocal: '2027-03-04' }, [A, B], { mentions: RVm }).rule, 2);
  assert.equal(L.matchTrip({ kind: 'flight', from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-03-04T07:05' }, [A, B], {}), null, 'two trips in range: Which trip?');
  assert.equal(L.matchTrip({ kind: 'flight', from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-03-04T07:05' }, [A, B], { hint: 'X27' }).trip.id, 'b', 'rule 1');
  assert.equal(L.matchTrip({ kind: 'flight', from: { code: 'SYD' }, to: { code: 'MEL' }, startLocal: '2027-03-04T07:05' }, [A], {}), null, 'neither end near Brisbane');
  assert.equal(L.matchTrip({ kind: 'stay', to: { name: 'Hotel X', addr: '1 Example St, Brisbane City QLD 4000' }, startLocal: '2027-03-03' }, [A], {}).trip.id, 'a');
});

test('slice 5: an unfiled booking is filed when its trip is added (re-matched on fetch)', async (t) => {
  const S = await startServer(t), a = client(S.B); await a.register(`rm${Date.now()}@example.com`, 'Sam Example');
  const up = await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ name: 'm.eml', data: eml('Your Qantas booking K4TR9P', 'Wed, 10 Feb 2027 18:41:00 +1100', QF504()).toString('base64') }) });
  assert.deepEqual([up[1].items[0].tripId, up[1].items[0].reasons.includes('Which trip?')], [null, true]);
  await a.call('/api/state', { method: 'PUT', body: JSON.stringify({ state: { trips: [{ id: 'trip-a', confId: 'ages-asm-2027', tag: 'ages27', status: 'planned' }] }, baseRev: 0 }) });
  const [it] = (await a.call('/api/itinerary'))[1].items;
  assert.deepEqual([it.tripId, it.reasons.includes('Which trip?')], ['trip-a', false]);
});

/* ---------- review r10: fixes 1 to 7 (the PM's decoys and sequences) ---------- */
const sofitel = (ref, extra = '') => `Your booking is confirmed at Sofitel Brisbane Central\n\nConfirmation number: ${ref}\nCheck-in: 16 February 2027\nCheck-out: 19 February 2027\nGuest name: Dr Sam Example\n\nSofitel Brisbane Central\n249 Turbot St, Brisbane City QLD 4000, Australia${extra}`;
test('r10 fix 1: a cancellation is a statement, not a word; a booking whose subject says "free cancellation" is read', async (t) => {
  const yes = ['Your booking at Emporium Hotel South Bank has been cancelled.', 'Cancellation confirmed at no charge.', "As requested, we've cancelled your booking.", 'Your flight QF 504 will no longer operate.', 'QF 520 was removed from your booking at your request.', 'Your booking is cancelled.'];
  const no = ['Free cancellation until 14 February 2027.', 'You can still cancel free of charge until 14 February 2027. After that, cancellation fees apply.', 'Good news: your flight QF 520 is unaffected by the cancellations at Sydney today.',
    'You can change or cancel your booking DC1AAA in the app. Cancellation fees may apply.', 'We could not process your cancellation request. Your booking remains confirmed and no changes were made.',
    'Cancellation policy: cancel before 6 pm on 15 February 2027 for a full refund. If cancelled later, the first night is charged.', 'If your flight is cancelled, we will rebook you.', 'Your booking has not been cancelled.'];
  for (const x of yes) assert.equal(RD.isCancellation(x), true, x);
  for (const x of no) assert.equal(RD.isCancellation(x), false, x);
  assert.ok(ms(() => RD.isCancellation('x'.repeat(200000))) < 1000);
  const { up, items } = await lifecycleServer(t);
  /* decoy 8, the live bug: a new booking whose subject says "free cancellation" */
  const r8 = await up(eml('Booking confirmation (free cancellation)', 'Mon, 8 Feb 2027 10:00:00 +1100', sofitel('6612000901', '\n\nFree cancellation until 14 February 2027.'), 'Sofitel <res@sofitel.example>'));
  assert.equal(r8.items.length, 1, 'the stay is created');
  /* decoys 5 to 7 leave held bookings active */
  await up(eml('Your Qantas booking DC1AAA', 'Mon, 8 Feb 2027 10:00:00 +1100', leg('QF520', 'Wednesday 17 February 2027', 'Sydney', 'SYD', '09:05', 'Brisbane', 'BNE', '10:35', { ref: 'DC1AAA' })));
  await up(eml('Reminder: free cancellation ends soon', 'Wed, 10 Feb 2027 09:00:00 +1100', 'Hi Sam, a reminder about booking 6612000901 at Sofitel Brisbane Central.\nYou can still cancel free of charge until 14 February 2027. After that, cancellation fees apply.\nWe look forward to welcoming you on 16 February 2027.', 'Sofitel <res@sofitel.example>'));
  await up(eml('Your cancellation request', 'Wed, 10 Feb 2027 12:00:00 +1100', 'Booking reference: DC1AAA\nWe could not process your cancellation request. Your booking remains confirmed and no changes were made.'));
  await up(eml('Cancellation policy for your stay', 'Wed, 10 Feb 2027 13:00:00 +1100', 'Confirmation number: 6612000901\nCancellation policy: cancel before 6 pm on 15 February 2027 for a full refund. If cancelled later, the first night is charged.', 'Sofitel <res@sofitel.example>'));
  await up(eml('Travel update for Sydney', 'Wed, 10 Feb 2027 10:00:00 +1100', 'Booking reference: DC1AAA\nGood news: your flight QF 520 on Wednesday 17 February 2027 is unaffected by the cancellations at Sydney today. No action is needed.'));
  for (const i of await items()) assert.equal(i.status, 'active', `${i.title || i.details.flight} stays active`);
  /* and a real one still cancels */
  await up(eml('Your booking has been cancelled', 'Thu, 11 Feb 2027 09:00:00 +1100', 'Your booking at Sofitel Brisbane Central has been cancelled.\nConfirmation number: 6612000901\nCancellation confirmed at no charge.', 'Sofitel <res@sofitel.example>'));
  assert.equal((await items()).find(i => i.kind === 'stay').status, 'cancelled');
});

/* a one-page text PDF, for the receipt path's patient check */
function tinyPdf(lines) {
  const esc = s => s.replace(/[\\()]/g, '\\$&'), content = 'BT /F1 12 Tf 14 TL 50 790 Td ' + lines.map(l => `(${esc(l)}) Tj T*`).join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${content.length} >>\nstream\n${content}\nendstream`];
  let out = '%PDF-1.4\n'; const offs = []; objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
test('r10 fixes 2 and 3: a flight removed from a booking cancels that leg only; a stranger\'s change or cancellation carries New sender', async (t) => {
  const { up, items, me, hook } = await lifecycleServer(t);
  const removed = 'We\'ve refunded $412.60 to your card for booking N5RR2K.\n\nVA 1430 Monday 24 May 2027 Sydney (SYD) 18:15 - Adelaide (ADL) 19:55 was removed from your booking at your request.\n';
  assert.deepEqual((await up(eml('Your refund has been processed', 'Sat, 10 Apr 2027 18:41:00 +1000', removed, 'Virgin Australia <noreply@virginaustralia.example>'))).items, [], 'nothing held: nothing made');
  const va = (no, day, dep, arr, from, fc, to, tc) => leg(no, day, from, fc, dep, to, tc, arr, { ref: 'N5RR2K' });
  await up(eml('Your Virgin Australia booking N5RR2K', 'Fri, 2 Apr 2027 18:41:00 +1100', va('VA1430', 'Monday 24 May 2027', '18:15', '19:55', 'Sydney', 'SYD', 'Adelaide', 'ADL') + '\n' + va('VA1431', 'Friday 28 May 2027', '08:00', '10:15', 'Adelaide', 'ADL', 'Sydney', 'SYD'), 'Virgin Australia <noreply@virginaustralia.example>'));
  await up(eml('Your refund has been processed', 'Sun, 11 Apr 2027 18:41:00 +1000', removed + '\n(resent)', 'Virgin Australia <noreply@virginaustralia.example>'));
  const legs = Object.fromEntries((await items()).filter(i => i.providerRef === 'N5RR2K').map(i => [i.details.flight, i.status]));
  assert.deepEqual(legs, { VA1430: 'cancelled', VA1431: 'active' }, 'that leg only');
  /* a stranger changes, then cancels, a held booking: applied, flagged, undoable */
  const [local, domain] = me.inbox.split('@');
  await hook({ From: `Sam Example <${me.email}>`, To: `${local}@${domain}`, Subject: 'Fwd: Qantas NS2AAA', TextBody: leg('QF520', 'Wednesday 17 February 2027', 'Sydney', 'SYD', '09:05', 'Brisbane', 'BNE', '10:35', { ref: 'NS2AAA' }), Date: 'Mon, 1 Feb 2027 09:00:00 +1100' });
  await hook({ From: 'stranger@elsewhere.example', To: `${local}@${domain}`, Subject: 'Your flight time has changed', TextBody: `Date: Tue, 9 Feb 2027 09:00:00 +1100\n` + leg('QF520', 'Wednesday 17 February 2027', 'Sydney', 'SYD', '21:00', 'Brisbane', 'BNE', '22:30', { ref: 'NS2AAA' }), Date: 'Tue, 9 Feb 2027 09:00:00 +1100' });
  let f = (await items()).find(i => i.providerRef === 'NS2AAA');
  assert.deepEqual([f.startLocal, f.reasons.includes('Changed'), f.reasons.includes('New sender')], ['2027-02-17T21:00', true, true]);
  assert.ok(I.whyLines(f).includes('From an address you have not forwarded from'));
  await hook({ From: 'stranger@elsewhere.example', To: `${local}@${domain}`, Subject: 'Your booking NS2AAA has been cancelled', TextBody: 'Cancellation confirmed.\nBooking reference: NS2AAA\nThe following flight has been cancelled and refunded:\nQF 520 Wednesday 17 February 2027\n', Date: 'Wed, 10 Feb 2027 09:00:00 +1100' });
  f = (await items()).find(i => i.providerRef === 'NS2AAA');
  assert.deepEqual([f.status, f.reasons.includes('Cancelled'), f.reasons.includes('New sender')], ['cancelled', true, true]);
});

test('r10 fix 4: patient mail keeps nothing in the receipt inbox either; receipts are otherwise unchanged', async (t) => {
  const { a, me, hook } = await lifecycleServer(t);
  const [local, domain] = me.inbox.split('@'), to = `${local}@${domain}`;
  const count = async () => { const r = (await a.call('/api/inbox'))[1]; return (Array.isArray(r) ? r : r.items || []).length; };
  const before = await count();
  const [s1, b1] = await hook({ From: me.email, To: to, Subject: 'Fwd: Discharge summary', TextBody: 'Discharge summary\nPatient: Mr John Citizen, UR 4471882\nFollow-up in clinic on 12 March 2027.' });
  assert.deepEqual([s1, b1.ok], [202, false]); assert.equal(await count(), before, 'no receipt row');
  const pdf = tinyPdf(['Example Private Hospital', 'Discharge summary', 'MRN 00123456', 'Patient: Mrs Jane Citizen']).toString('base64');
  const [s2] = await hook({ From: me.email, To: to, Subject: 'Fwd: letter', TextBody: 'See attached.', Attachments: [{ Name: 'letter.pdf', ContentType: 'application/pdf', Content: pdf }] });
  assert.equal(s2, 202); assert.equal(await count(), before, 'no row and no file for a patient letter as a PDF');
  /* a receipt is still a receipt */
  const [s3, b3] = await hook({ From: me.email, To: to, Subject: 'Fwd: Your tax invoice', TextBody: 'Tax invoice\nExample Conference Pty Ltd\nRegistration fee $650.00\nDate: 2 February 2027' });
  assert.deepEqual([s3, b3.ok], [200, true]); assert.equal(await count(), before + 1);
});

test('r10 fixes 6 and 7: a changed card shows its change lines only; a stay reads the address under its name and takes the trip\'s country', async (t) => {
  const it = { kind: 'flight', details: { flight: 'QF540' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-02-16T11:00', startUtc: 1, endUtc: 2, endLocal: '2027-02-16T12:30', tripId: 't', reasons: ['Check details', 'Changed'], fieldsSrc: {},
    history: [{ kind: 'change', before: { startLocal: '2027-02-16T10:00' }, after: { startLocal: '2027-02-16T11:00' } }] };
  assert.deepEqual(I.whyLines(it), ['Changed by a later email', 'Was start: Tue 16 Feb 2027 10:00']);
  const { me, hook, items } = await lifecycleServer(t);
  const [local, domain] = me.inbox.split('@');
  await hook({ From: me.email, To: `${local}@${domain}`, Subject: 'Fwd: Your booking is confirmed at Sofitel Brisbane Central', TextBody: sofitel('6612000781', '\n\nFree cancellation until 14 February 2027.').replace('16 February', '3 March').replace('19 February', '6 March') });
  const st = (await items()).find(i => i.kind === 'stay');
  assert.deepEqual([st.tripId, st.to.addr, st.startTz], ['trip-a', '249 Turbot St, Brisbane City QLD 4000', 'Australia/Brisbane']);
  assert.ok(!I.whyLines(st).includes('Time zone not known'));
});

/* ---------- slice 6: share links (S6, S7, Gate 5.4) ---------- */
async function shareServer(t) {
  const S = await startServer(t, { HOGGY_MAIL_LIVE: '1' }), a = client(S.B), email = `zy${Date.now()}@example.com`;
  await a.register(email, 'Dr Sam Zylberstein');
  await a.call('/api/state', { method: 'PUT', body: JSON.stringify({ state: { trips: [{ id: 'trip-a', confId: 'ages-asm-2027', tag: 'ages27', status: 'planned' }] }, baseRev: 0 }) });
  const post = body => a.call('/api/itinerary/items', { method: 'POST', body: JSON.stringify({ tripId: 'trip-a', ...body }) });
  await post({ kind: 'flight', details: { flight: 'QF504', seat: 'SEAT77Q', passengers: ['Sam Zylberstein'], note: 'NOTE-SECRET-1' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-03-03T07:05', endLocal: '2027-03-03T08:35', providerRef: 'SECRETREF9' });
  await post({ kind: 'stay', title: '<script>alert(1)</script> Hotel', to: { name: '<script>alert(1)</script> Hotel', addr: '1 Secret Lane, Brisbane City QLD 4000', country: 'AU' }, startLocal: '2027-03-03', endLocal: '2027-03-06', providerRef: 'STAYREF88' });
  const [, h] = await post({ kind: 'other', title: 'HIDDEN-ONE dinner', from: { name: 'Riverbar', addr: 'Brisbane', country: 'AU' }, startLocal: '2027-03-04T19:00', hideShared: true });
  await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ tripId: 'trip-a', text: 'Booking reference: REVONLY1\nPassenger: DR SAM ZYLBERSTEIN\n\nQF999 Friday 05 March 2027\nDepart Brisbane (BNE) 10:00\nArrive Sydney (SYD) 11:30\n' }) });
  const me = (await a.call('/api/me'))[1].user;
  const make = body => a.call('/api/itinerary/shares', { method: 'POST', body: JSON.stringify({ tripId: 'trip-a', ...body }) });
  const get = async (pathname) => { const r = await fetch(S.B + pathname); return { status: r.status, headers: Object.fromEntries([...r.headers].filter(([k]) => k !== 'date' && k !== 'keep-alive' && k !== 'connection')), body: await r.text() }; };
  return { S, a, email, me, make, get, hidden: h.item };
}
test('Gate 5.4: the token, the page and its calendar file with the defaults, nothing private in either', async (t) => {
  const { S, a, email, me, make, get } = await shareServer(t);
  const [s1, j1] = await make({});
  assert.equal(s1, 201); const token = j1.url.split('/t/')[1];
  assert.match(token, /^[A-Za-z0-9_-]{24}$/, '144 bits, URL-safe');
  assert.deepEqual(j1.share.options, { refs: false, address: true, fullName: false }, 'decision 7 defaults');
  assert.equal(new Date(j1.share.expires).toISOString().slice(0, 10), '2027-03-20', '14 days after the trip\'s last day (6 March)');
  /* only the hash is stored */
  if (!TDB.PG) { const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(path.join(S.dir, 'hoggy.db')); const row = d.prepare('SELECT * FROM itin_shares').get(); d.close(); assert.ok(!JSON.stringify(row).includes(token)); assert.equal(row.token_hash, require('node:crypto').createHash('sha256').update(token).digest('hex')); }
  const pg = await get('/t/' + token), ic = await get(`/t/${token}.ics`);
  assert.equal(pg.status, 200); assert.equal(ic.status, 200);
  for (const r of [pg, ic]) {
    assert.equal(r.headers['cache-control'], 'private, no-store'); assert.equal(r.headers['x-robots-tag'], 'noindex, nofollow'); assert.equal(r.headers['referrer-policy'], 'no-referrer'); assert.equal(r.headers['set-cookie'], undefined, 'no cookie');
    for (const secret of ['SECRETREF9', 'STAYREF88', 'REVONLY1', 'QF999', 'HIDDEN-ONE', 'Zylberstein', 'ZYLBERSTEIN', email, me.inbox.split('@')[0], 'SEAT77Q', 'NOTE-SECRET-1', '$']) assert.ok(!r.body.includes(secret), `${secret} is not shared`);
  }
  assert.match(pg.body, /<meta name="robots" content="noindex,nofollow">/); assert.match(pg.body, /Sam’s trip/); assert.match(pg.body, /AGES Annual Scientific Meeting 2027/);
  assert.match(pg.body, /7:05 am AEDT Sydney SYD <span aria-hidden="true">→<\/span><span class="sr-only">to<\/span> 8:35 am AEST Brisbane BNE/, 'the same times and zones as the app');
  assert.match(pg.body, /1 Secret Lane, Brisbane City QLD 4000/, 'hotel address on by default');
  assert.match(pg.body, /&lt;script&gt;alert\(1\)&lt;\/script&gt; Hotel/); assert.doesNotMatch(pg.body, /<script>alert/, 'escaped');
  assert.doesNotMatch(pg.body, /<script|<img|src="https?:|href="https?:\/\/(?!www\.google\.com\/maps|maps\.apple\.com)/, 'no script and nothing from elsewhere but map links');
  assert.match(ic.body, /BEGIN:VCALENDAR/); assert.match(ic.body, /DTSTART:20270302T200500Z/, '07:05 AEDT is 20:05 UTC the day before');
  const robots = await get('/robots.txt'); assert.match(robots.body, /Disallow: \/t\//); assert.doesNotMatch((await get('/sitemap.xml')).body, /\/t\//);
  assert.doesNotMatch(S.log(), new RegExp(token), 'the token is never logged');
  /* views counted */
  assert.equal((await a.call('/api/itinerary/shares'))[1].shares[0].views, 2);
});

test('Gate 5.4: unknown, revoked and expired links are one identical 404; a miss costs what a hit does; 60 a minute', async (t) => {
  const { S, a, make, get } = await shareServer(t);
  const [, j] = await make({}), token = j.url.split('/t/')[1];
  const unknown = await get('/t/' + 'A'.repeat(24)), malformed = await get('/t/short'), malformedIcs = await get('/t/' + 'B'.repeat(24) + '.ics');
  const hits = [], misses = [];
  for (let k = 0; k < 8; k++) { let t0 = Date.now(); await get('/t/' + token); hits.push(Date.now() - t0); t0 = Date.now(); await get('/t/' + 'C'.repeat(23) + k); misses.push(Date.now() - t0); }
  const avg = x => x.reduce((s, v) => s + v, 0) / x.length;
  assert.ok(Math.abs(avg(hits) - avg(misses)) < 40, `hit ${avg(hits)} ms, miss ${avg(misses)} ms`);
  assert.equal((await a.call('/api/itinerary/shares/' + j.share.id, { method: 'DELETE' }))[0], 200);
  const revoked = await get('/t/' + token);
  const [, j2] = await make({}), t2 = j2.url.split('/t/')[1];
  if (TDB.PG) await TDB.pgQuery(`UPDATE ${S.env.HOGGY_PG_SCHEMA}.itin_shares SET expires=1 WHERE id=$1`, [j2.share.id]);
  else { const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(path.join(S.dir, 'hoggy.db')); d.prepare('UPDATE itin_shares SET expires=1 WHERE id=?').run(j2.share.id); d.close(); }
  const expired = await get('/t/' + t2);
  for (const r of [malformed, malformedIcs, revoked, expired]) { assert.equal(r.status, 404); assert.equal(r.body, unknown.body, 'identical body'); assert.deepEqual(r.headers, unknown.headers, 'identical headers'); }
  assert.match(unknown.body, /This link is no longer available/);
  let last = 0; for (let k = 0; k < 70 && last !== 429; k++) last = (await get('/t/' + 'D'.repeat(24))).status;
  assert.equal(last, 429, 'rate-limited per network');
});

test('Gate 5.4: each option changes only its own field; ownership; account deletion kills links', async (t) => {
  const { S, a, make, get } = await shareServer(t);
  const [, j] = await make({}), token = j.url.split('/t/')[1], base = (await get('/t/' + token)).body;
  const show = async o => { await make({ options: o }); return (await get('/t/' + token)).body; };
  const strip = s => s.replace(/Updated [^·]*·/, '');
  let b = await show({ refs: true }); assert.match(b, /Ref SECRETREF9/); assert.match(b, /Ref STAYREF88/); assert.doesNotMatch(b, /Zylberstein/); assert.match(b, /1 Secret Lane/);
  const noRefs = h => strip(h).replace(/<p class="sh-l3">Ref [A-Z0-9-]+<\/p>/g, '').replace(/ · Ref [A-Z0-9-]+/g, '').replace(/Ref [A-Z0-9-]+ · /g, '');
  assert.equal(noRefs(b), noRefs(base), 'refs change only the references');
  b = await show({ refs: false, address: false }); assert.doesNotMatch(b, /1 Secret Lane/); assert.doesNotMatch(b, /SECRETREF9/); assert.match(b, /Sam’s trip/);
  b = await show({ address: true, fullName: true }); assert.match(b, /Sam Zylberstein’s trip/); assert.doesNotMatch(b, /SECRETREF9/); assert.match(b, /1 Secret Lane/);
  assert.equal((await a.call('/api/itinerary/shares'))[1].shares.length, 1, 'one link per trip: options update the same link');
  /* another doctor */
  const b2 = client(S.B); await b2.register(`other${Date.now()}@example.com`, 'Other Person');
  assert.deepEqual((await b2.call('/api/itinerary/shares'))[1].shares, []);
  assert.equal((await b2.call('/api/itinerary/shares/' + j.share.id, { method: 'DELETE' }))[0], 404);
  assert.equal((await b2.call('/api/itinerary/shares', { method: 'POST', body: JSON.stringify({ tripId: 'trip-a' }) }))[0], 404, 'not their trip');
  assert.equal((await get('/t/' + token)).status, 200, 'still live');
  /* deleting the account kills its links */
  assert.equal((await a.call('/api/account', { method: 'DELETE', body: JSON.stringify({ password: 'correct-horse-battery' }) }))[0], 200);
  assert.equal((await get('/t/' + token)).status, 404);
});

test('slice 6: the shared calendar file reads back with the same times (UTC instants), stays as all-day ranges, references only when on', () => {
  const SH = require('../lib/itinerary-share.js');
  const items = SH.redact([
    I.validate({ kind: 'flight', details: { flight: 'QF504' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-03-03T07:05', endLocal: '2027-03-03T08:35', providerRef: 'SECRETREF9' }, { now: NOW }).item,
    I.validate({ kind: 'stay', title: 'Sofitel Brisbane Central', to: { name: 'Sofitel Brisbane Central', addr: '249 Turbot St, Brisbane City QLD 4000', country: 'AU' }, startLocal: '2027-03-03', endLocal: '2027-03-06' }, { now: NOW }).item
  ].map((x, k) => ({ ...x, id: 'i' + k, status: 'active' })), SH.cleanOptions({}));
  const cal = SH.calendar({ trip: { conf: { name: 'AGES Annual Scientific Meeting 2027', start: '2027-03-04', end: '2027-03-06', city: 'Brisbane' } }, items, opts: SH.cleanOptions({}), ownerName: 'Dr Sam Example' });
  assert.match(cal, /X-WR-CALNAME:Sam’s trip/); assert.doesNotMatch(cal, /SECRETREF9|Example/);
  const back = RD.readIcs(cal, { country: 'AU', cancels: [] });
  const fl = back.find(x => x.kind === 'flight'); assert.deepEqual([fl.details.flight, fl.startLocal, fl.endLocal], ['QF504', '2027-03-03T07:05', '2027-03-03T08:35'], 'times survive the round trip');
  assert.match(cal, /DTSTART;VALUE=DATE:20270303\r\nDTEND;VALUE=DATE:20270307/, 'a stay is an all-day range, end exclusive');
  assert.match(SH.calendar({ trip: {}, items: SH.redact(items.map(i => ({ ...i, providerRef: 'SECRETREF9' })), SH.cleanOptions({ refs: true })), opts: SH.cleanOptions({ refs: true }), ownerName: 'Dr Sam Example' }), /DESCRIPTION:Ref SECRETREF9/);
});

/* ---------- review r12 (slice 6): fixes 1 to 9 ---------- */
function r12Trip() {
  const v = (x, id) => ({ ...I.validate(x, { now: NOW }).item, id, status: 'active' });
  const items = [
    v({ kind: 'flight', provider: 'Qantas', details: { flight: 'QF504' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-03-03T07:05', endLocal: '2027-03-03T08:35' }, 'it-f1'),
    v({ kind: 'stay', title: 'Sofitel Brisbane Central', to: { name: 'Sofitel Brisbane Central', addr: '249 Turbot St, Brisbane City QLD 4000', country: 'AU', lat: -27.4659, lng: 153.0262 }, startLocal: '2027-03-03', endLocal: '2027-03-06' }, 'it-s1'),
    v({ kind: 'other', title: 'Dinner with Jo', from: { name: 'Gerard’s Bistro', addr: '14 James St, Fortitude Valley QLD 4006', country: 'AU' }, startLocal: '2027-03-04T19:00' }, 'it-o1'),
    v({ kind: 'transfer', title: 'Shuttle to the venue', from: { name: 'Hotel lobby', country: 'AU' }, startLocal: '2027-03-05T07:30' }, 'it-t1'),
    v({ kind: 'event', title: 'Faculty dinner', to: { name: 'Aria', addr: '1 Eagle St, Brisbane City QLD 4000', country: 'AU' }, startLocal: '2027-03-05', endLocal: '2027-03-05', details: { venue: 'Aria', venue_addr: '1 Eagle St, Brisbane City QLD 4000' } }, 'it-e1'),
    v({ kind: 'flight', provider: 'Air New Zealand', details: { flight: 'NZ946' }, from: { code: 'AKL' }, to: { code: 'RAR' }, startLocal: '2027-03-07T10:00', endLocal: '2027-03-06T15:55' }, 'it-f2'),
    v({ kind: 'flight', provider: 'Qantas', details: { flight: 'QF1' }, from: { code: 'SYD' }, to: { code: 'LHR' }, startLocal: '2027-03-08T15:55', endLocal: '2027-03-09T05:10' }, 'it-f3')
  ];
  const trip = { conf: { id: 'ages-asm-2027', name: 'AGES Annual Scientific Meeting 2027', start: '2027-03-04', end: '2027-03-06', city: 'Brisbane' } };
  const SH = require('../lib/itinerary-share.js');
  const page = (o, name) => { const opts = SH.cleanOptions(o || {}); return SH.page({ trip, items: SH.redact(items, opts), opts, ownerName: name == null ? 'Dr Sam Example' : name, token: 'x'.repeat(24) }); };
  const cal = (o, name) => { const opts = SH.cleanOptions(o || {}); return SH.calendar({ trip, items: SH.redact(items, opts), opts, ownerName: name == null ? 'Dr Sam Example' : name }); };
  return { SH, items, trip, page, cal };
}
const textOf = html => html.replace(/<span class="sr-only">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

test('r12 fix 1: a typed dinner, transfer or other entry shows as the trip page shows it: time, title, then the place; no arrow without a destination', () => {
  const { page } = r12Trip(), h = page();
  const row = id => h.split('<li class="sh-row').find(x => x.includes(id)) || '';
  const dinner = h.match(/<li class="sh-row k-other">.*?<\/li>/)[0];
  assert.match(dinner, /<p class="sh-l1">7:00 pm AEST · Dinner with Jo<\/p><p class="sh-l2">Gerard’s Bistro<\/p>/, 'time, title, then the place');
  assert.doesNotMatch(dinner, /→/, 'no arrow without a destination');
  const shuttle = h.match(/<li class="sh-row k-transfer">.*?<\/li>/)[0];
  assert.match(shuttle, /<p class="sh-l1">7:30 am( AEST)? · Shuttle to the venue<\/p><p class="sh-l2">Hotel lobby<\/p>/); assert.doesNotMatch(shuttle, /→/); void row;
  assert.match(textOf(h), /Dinner with Jo/);
});

test('r12 fix 2: an arrival the day before shows −1 (U+2212), never +-1; the next day +1', () => {
  const { page } = r12Trip(), h = page();
  const rar = h.match(/<li class="sh-row k-flight"><p class="sh-l1">10:00 am NZDT Auckland AKL.*?<\/li>/)[0];
  assert.match(rar, /3:55 pm GMT−10 <span class="sh-plus" aria-hidden="true">−1<\/span>/, 'AKL 10:00 to RAR 15:55 the day before');
  assert.doesNotMatch(h, /\+-|\+−/);
  assert.match(h, /<span class="sh-plus" aria-hidden="true">\+1<\/span><span class="sr-only">arrives the next day<\/span>/, 'SYD to LHR arrives the next day');
});

test('r12 fix 3: with Full name off the surname never shows (the five names in review 2A, and more)', () => {
  const { SH, page, cal } = r12Trip();
  const cases = [['Dr Sam Exampleson', 'Sam'], ['Dr Exampleson', ''], ['Exampleson, Sam', 'Sam'], ['S. Exampleson', ''], ['<img src=x onerror=1> Sam', ''],
    ['Exampleson', ''], ['S Exampleson', ''], ['Exampleson, S.', ''], ['Prof. Exampleson', ''], ['A/Prof Kiri Te Rangi', 'Kiri'], ['Mary-Jane O’Neil', 'Mary-Jane'], ['Sam3 Exampleson', ''], ['', '']];
  for (const [name, first] of cases) assert.equal(SH.shownName(name, false), first, JSON.stringify(name));
  for (const [name, first] of cases) {
    const h = page({}, name), c = cal({}, name), want = first ? `${first}’s trip` : 'Trip';
    assert.match(h, new RegExp(`<h1>${want}</h1>`), name); assert.match(c, new RegExp(`X-WR-CALNAME:${want}\\r\\n`), name);
    assert.doesNotMatch(h + c, /Exampleson|Rangi|O’Neil/, `${name}: no surname on the page or in the calendar`);
  }
  assert.equal(SH.shownName('Dr Sam Exampleson', true), 'Sam Exampleson', 'Full name on still shows it');
});

test('r12 fixes 4 and 5: Hotel address off removes the stay\'s street address and coordinates (map links and calendar); venue addresses stay', () => {
  const { page, cal } = r12Trip();
  const on = page({ address: true }), off = page({ address: false }), calOff = cal({ address: false });
  assert.match(on, /-27\.4659/, 'with the address on, the coordinates are the destination');
  for (const x of [off, calOff]) { assert.doesNotMatch(x, /-27\.4659|153\.0262/, 'no coordinates'); assert.doesNotMatch(x, /249 Turbot St/, 'no street address'); }
  assert.match(off, /destination=Sofitel%20Brisbane%20Central"/, 'the map link goes by the hotel\'s name');
  for (const x of [off, calOff]) assert.match(x, /Aria(, |\\, )1 Eagle St/, 'Aria, 1 Eagle St… stays');
  assert.match(off, /Gerard’s Bistro/);
});

test('r12 fix 6: words for a screen reader: "to" for each arrow, map links named for their route, +1 read as words', () => {
  const { page } = r12Trip(), h = page();
  const arrows = (h.match(/→/g) || []).length; assert.ok(arrows >= 3);
  assert.equal((h.match(/<span aria-hidden="true">→<\/span><span class="sr-only">to<\/span>/g) || []).length, arrows, 'every arrow is hidden and read as "to"');
  assert.match(h, /aria-label="Directions from Brisbane Airport to Sofitel Brisbane Central in Google Maps">Google Maps<\/a>/);
  assert.match(h, /aria-label="Directions from Brisbane Airport to Sofitel Brisbane Central in Apple Maps">Apple Maps<\/a>/);
  const links = h.match(/<a [^>]*maps[^>]*>/g) || []; assert.ok(links.length >= 2 && links.every(a => /aria-label="Directions (from .+ )?to .+ in (Google|Apple) Maps"/.test(a)), 'every map link is named');
  assert.match(h, /<span class="sr-only">arrives the next day<\/span>/); assert.match(h, /<span class="sr-only">arrives the day before<\/span>/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8'), /\.sr-only\{position:absolute/, 'the shared page\'s stylesheet has sr-only');
});

test('r12 fix 7: print: a page may break between rows in a day, never inside a row; Add venue does not print', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  assert.doesNotMatch(css, /\.sh-day\{[^}]*break-inside:avoid/, 'a day may break');
  assert.doesNotMatch(css, /\.it-day\{[^}]*break-inside:avoid/, 'a trip-page day may break');
  const print = css.slice(css.lastIndexOf('@media print{')).replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = print.match(/([^{}]*)\{break-inside:avoid;page-break-inside:avoid\}/), never = rule ? rule[1].split(',').map(x => x.trim()) : [];
  for (const sel of ['.sh-row', '.sh-conn', '.sh-zone', 'body[data-route="trips"] .it-row', 'body[data-route="trips"] .it-conn', 'body[data-route="trips"] .it-zone']) assert.ok(never.includes(sel), sel + ' never splits');
  assert.match(print, /\.sh-day h2,body\[data-route="trips"\] \.it-dh\{break-after:avoid/, 'a day heading stays with its first row');
  assert.match(print, /body\[data-route="trips"\] \[data-act="it-venue"\]\{display:none!important\}/, 'Add venue does not print');
});

test('r12 fix 8: calendar UIDs are a hash, stable for each booking, never the internal id; the second-device line says the old link stops', () => {
  const { cal, items } = r12Trip(), a = cal(), b = cal({ refs: true, address: false });
  const uids = x => (x.match(/UID:[^\r]+/g) || []).map(u => u.slice(4));
  assert.equal(uids(a).length, items.length + 1, 'one per booking and the conference');
  for (const u of uids(a)) assert.match(u, /^[0-9a-f]{28}@hoggy$/);
  for (const i of items) { assert.ok(!a.includes(i.id), 'no internal id'); assert.ok(uids(a).includes(I.uidOf(i.id) + '@hoggy')); }
  assert.ok(!a.includes('ages-asm-2027'), 'not the conference id either');
  assert.deepEqual(uids(a), uids(b), 'stable whatever the options');
  assert.equal(new Set(uids(a)).size, uids(a).length, 'distinct');
  assert.equal(I.uidOf('it-f1'), I.uidOf('it-f1')); assert.notEqual(I.uidOf('e1'), I.uidOf('f1'));
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'itin-share.js'), 'utf8'), /This link was made on another device\. Make a new one to copy it here\. The old link will stop working\.<\/p>/);
});

test('r12 fix 9: the itinerary\'s own first-load cost, built with and without it, is within the 40 KB (gzipped) budget', (t) => {
  const W = require('../tools/itinerary-weight.js');
  let r; try { r = W.measure(); } catch (e) { t.skip('needs the git history: ' + e.message); return; }
  assert.ok(W.firstLoad().js.includes('lib/itinerary.js') && W.firstLoad().js.includes('app.js'));
  assert.ok(!W.firstLoad().js.some(f => /itin-(doors|share)\.js/.test(f)), 'the import doors and the share sheet load on demand');
  assert.ok(r.gzip.itinerary > 20 * 1024, `the measure finds the itinerary (${r.gzip.itinerary} bytes)`);
  assert.ok(r.gzip.itinerary <= r.budget, `itinerary first-load cost ${(r.gzip.itinerary / 1024).toFixed(1)} KB gzipped, budget 40 KB`);
});

/* ---------- slice 7: offline (service worker, saved copy, kill switch) ---------- */
/* the worker's source run in a sandbox: which requests it answers, and how */
/* a fake Cache Storage that records every write, with the cache it went to and the phase it happened in */
function fakeCaches(log) {
  const stores = new Map(), keyOf = k => typeof k === 'string' ? new URL(k, 'https://hoggy.app').href : k.url;
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return { put: async (k, v) => { log.push({ name, key: keyOf(k), phase: log.phase }); m.delete(keyOf(k)); m.set(keyOf(k), v); }, match: async k => m.get(keyOf(k)) || undefined, delete: async k => m.delete(keyOf(k)), keys: async () => [...m.keys()].map(url => ({ url })) };
  };
  return { stores, open, keys: async () => [...stores.keys()], delete: async n => stores.delete(n), match: async k => { for (const m of stores.values()) if (m.has(keyOf(k))) return m.get(keyOf(k)); } };
}
const fakeRes = (body, ok = true) => ({ ok, status: ok ? 200 : 503, type: 'basic', body, clone() { return fakeRes(body, ok); }, text: async () => body });
function swSandbox(src, opts = {}) {
  const handlers = {}, log = [], fetched = [], C = fakeCaches(log);
  const sb = { self: { addEventListener: (k, f) => { handlers[k] = f; }, location: { origin: 'https://hoggy.app' }, skipWaiting() { }, clients: { claim() { } }, registration: { unregister: async () => { sb.unregistered = true; return true; } } }, URL,
    Request: function (u, init) { this.url = new URL(u, 'https://hoggy.app').href; this.cache = (init || {}).cache; }, caches: C,
    fetch: async r => { const url = typeof r === 'string' ? r : r.url; fetched.push({ url, cache: r.cache }); if (opts.net === 'down') throw new TypeError('Failed to fetch'); return (opts.fetch || (() => fakeRes('ok')))(url); }, setTimeout, clearTimeout, Promise };
  vm.runInNewContext(src, sb);
  const answers = (u, init = {}) => { let hit = false; handlers.fetch({ request: { url: 'https://hoggy.app' + u, method: init.method || 'GET', mode: init.mode || 'cors' }, respondWith() { hit = true; }, waitUntil() { } }); return hit; };
  /* the answer, after any write the worker held open with waitUntil */
  const respond = (u, init = {}) => new Promise(ok => { let got = null; const held = []; handlers.fetch({ request: { url: 'https://hoggy.app' + u, method: 'GET', mode: init.mode || 'cors' }, respondWith(p) { got = p; }, waitUntil(p) { held.push(p); } }); ok(got ? got.then(async r => { await Promise.all(held); return r; }, e => ({ error: e.message })) : null); });
  const run = (k, phase) => new Promise((ok, no) => { log.phase = phase; let w = null; handlers[k]({ waitUntil(p) { w = p; } }); (w || Promise.resolve()).then(() => { log.phase = 'after'; ok(); }, e => { log.phase = 'after'; no(e); }); });
  return { handlers, answers, respond, run, log, fetched, C, sb, set net(v) { opts.net = v; } };
}
test('slice 7: /sw.js is built from the shell as served and changes with it; it answers the shell, public lists and tables only, never private /api, /t/ or /sw-off', async (t) => {
  const SW = require('../lib/sw.js');
  const html = '<link rel="preload" href="/fonts/plex-sans-condensed-700.woff2" as="font"><link rel="stylesheet" href="/styles.css?v=abc123"><script src="/bundle.js?v=def456" defer></script>';
  const a = SW.shellOf(html), b = SW.shellOf(html.replace('def456', 'def457'));
  assert.deepEqual(a.urls.slice(0, 4), ['/', '/bundle.js?v=def456', '/styles.css?v=abc123', '/fonts/plex-sans-condensed-700.woff2']);
  assert.notEqual(a.version, b.version, 'a new deploy is a new worker');
  assert.ok(!a.urls.some(u => u.startsWith('/api') || u.startsWith('/t/') || /airports|conferences\.js/.test(u)), 'nothing private or large in the shell');
  const { handlers, answers } = swSandbox(SW.script(html));
  assert.deepEqual(Object.keys(handlers).sort(), ['activate', 'fetch', 'install']);
  for (const u of ['/bundle.js?v=def456', '/styles.css?v=abc123', '/fonts/plex-sans-condensed-700.woff2', '/icons/icon-192.png', '/data/airports.json', '/data/place-tz.json', '/api/conferences?view=slim&part=anz', '/api/conferences?ids=a,b']) assert.ok(answers(u), u + ' is answered');
  assert.ok(answers('/', { mode: 'navigate' }), 'the app page, network first');
  for (const u of ['/api/itinerary', '/api/me', '/api/state', '/api/itinerary/shares', '/api/inbox', '/styles.css', '/bundle.js', '/app.js', '/data/conferences.js']) assert.ok(!answers(u), u + ' goes to the network, never cached');
  for (const u of ['/t/' + 'A'.repeat(24), '/sw-off', '/conferences/x', '/admin.html', '/privacy']) assert.ok(!answers(u, { mode: 'navigate' }), u + ' is not touched');
  assert.ok(!answers('/api/conferences', { method: 'POST' }), 'only GET');
  assert.ok(!answers('/sw-off.js'));
  /* served by the server */
  const S = await startServer(t), r = await fetch(S.B + '/sw.js'), src = await r.text();
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /javascript/); assert.equal(r.headers.get('cache-control'), 'no-cache');
  const home = await (await fetch(S.B + '/')).text(), bundle = home.match(/\/bundle\.js\?v=[A-Za-z0-9_-]+/)[0];
  assert.ok(src.includes(JSON.stringify(bundle)), 'precaches the bundle the page loads');
  const off = await fetch(S.B + '/sw-off'), offHtml = await off.text();
  assert.equal(off.status, 200); assert.match(offHtml, /<script src="\/sw-off\.js" defer><\/script>/); assert.doesNotMatch(offHtml.replace('<script src="/sw-off.js" defer></script>', ''), /<script/, 'no inline script (CSP)');
  assert.match(off.headers.get('content-security-policy'), /script-src 'self'/);
  const js = await (await fetch(S.B + '/sw-off.js')).text(); assert.match(js, /getRegistrations\(\)/); assert.match(js, /unregister\(\)/); assert.match(js, /hoggy\.sw\.off/);
  assert.doesNotMatch(js, /localStorage\.clear|removeItem\("hoggy\.v1"|removeItem\('hoggy\.itin/, 'trips and bookings stay');
});
test('slice 7: the app registers the worker unless /sw-off or the server turned it off; the saved copy shows whenever the account is not confirmed', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(app, /localStorage\.getItem\('hoggy\.sw\.off'\)/);
  assert.match(app, /if \(!off\) navigator\.serviceWorker\.register\('\/sw\.js', \{ updateViaCache: 'none' \}\)\.then\(r => r\.update\(\)\)/);
  assert.match(app, /meta\[name="hoggy-sw"\]\[content="off"\][^\n]*getRegistrations\(\)[^\n]*unregister\(\)[^\n]*caches\.delete/, 'HOGGY_SW=off: removes the worker and its caches, registers none');
  assert.match(app, /const saved = \(NET\.offline \|\| NET\.meFailed \|\| NET\.meSlow\) && !NET\.online && !NET\.booted && itRead\(IT_SAVED\);/);
  assert.match(app, /setTimeout\(\(\) => \{ if \(NET\.online\) return; NET\.meSlow = true; IT\.items = null; bgRender\(\); \}, 4000\)/, 'no answer in 4 s');
  assert.match(app, /IT\.items = saved\.items\.concat\(localItems\(\)\); IT\.error = false; IT\.stale = true;/, 'stale: the banner and disabled controls');
  assert.match(app, /if \(route\(\) === 'trips' && hashParts\(\)\.parts\[1\] && \(NET\.offline \|\| IT\.stale\)\) return '';/, 'one banner on the trip page');
  assert.match(app, /caches\.open\('hoggy-data-v1'\)[^\n]*\[\?&\]ids=[^\n]*c\.delete\(k\)/, 'sign-out clears the conference rows');
});

/* ---------- review r14 (slice 7): fixes 2, 3, 5, 7 on the worker itself ---------- */
const R14_HTML = '<link rel="preload" href="/fonts/plex-sans-condensed-700.woff2" as="font"><link rel="stylesheet" href="/styles.css?v=abc123"><script src="/bundle.js?v=def456" defer></script>';
test('r14 fixes 2 and 5: the shell is written at install only, as one piece; hashed files come from the browser cache, "/" fresh; offline the page is the installed one', async () => {
  const SW = require('../lib/sw.js'), w = swSandbox(SW.script(R14_HTML), { fetch: u => fakeRes(u.endsWith('/') ? R14_HTML : 'file ' + u) });
  await w.run('install', 'install');
  const shell = [...w.C.stores.keys()].find(k => k.startsWith('hoggy-shell-'));
  assert.deepEqual([...w.C.stores.get(shell).keys()].map(u => u.replace('https://hoggy.app', '')).sort(), SW.shellOf(R14_HTML).urls.slice().sort());
  for (const f of w.fetched) assert.equal(f.cache, f.url === 'https://hoggy.app/' ? 'reload' : 'force-cache', f.url + ': only "/" skips the browser cache; the hashed files come from it (no second download)');
  await w.run('activate', 'activate');
  /* online: a navigation, the bundle, the font, a newer bundle: nothing goes into the shell cache */
  for (const u of ['/', '/bundle.js?v=def456', '/bundle.js?v=NEWER', '/styles.css?v=abc123', '/fonts/plex-sans-condensed-700.woff2', '/icons/icon-192.png']) await w.respond(u, { mode: u === '/' ? 'navigate' : 'cors' });
  assert.deepEqual(w.log.filter(l => l.name === shell && l.phase !== 'install'), [], 'no put into the shell cache outside install');
  assert.ok(w.log.some(l => l.name === shell && l.phase === 'install'));
  /* offline: the page cached at install, with the bundle it names */
  w.net = 'down';
  const pageOff = await w.respond('/', { mode: 'navigate' }), bundleOff = await w.respond('/bundle.js?v=def456');
  assert.equal(await pageOff.text(), R14_HTML); assert.equal(bundleOff.body, 'file https://hoggy.app/bundle.js?v=def456');
  /* an install whose page names another bundle (a deploy landed in between) fails, and writes nothing */
  const v = swSandbox(SW.script(R14_HTML), { fetch: u => fakeRes(u.endsWith('/') ? R14_HTML.replace('def456', 'zzz999') : 'x') });
  await assert.rejects(v.run('install', 'install'), /another bundle/);
  assert.equal(v.log.length, 0, 'a failed install leaves no half shell');
  const x = swSandbox(SW.script(R14_HTML), { fetch: u => fakeRes('x', !u.includes('bundle')) });
  await assert.rejects(x.run('install', 'install')); assert.equal(x.log.length, 0, 'one file missing: nothing written');
});
test('r14 fix 7: at most 50 full conference rows are kept, the oldest out first; the lists are kept apart', async () => {
  const SW = require('../lib/sw.js'), w = swSandbox(SW.script(R14_HTML));
  await w.respond('/api/conferences?view=slim&part=anz'); await w.respond('/api/conferences?view=slim&part=rest');
  for (let k = 0; k < 60; k++) { await w.respond('/api/conferences?ids=conf-' + k); await new Promise(r => setTimeout(r, 2)); }
  await new Promise(r => setTimeout(r, 50));
  const keys = [...w.C.stores.get('hoggy-data-v1').keys()], ids = keys.filter(k => /ids=/.test(k));
  assert.equal(SW.IDS_MAX, 50); assert.equal(ids.length, 50, 'fifty rows');
  assert.ok(!ids.some(k => /ids=conf-(\d)$/.test(k)), 'the ten oldest are gone'); assert.ok(ids.some(k => /ids=conf-59$/.test(k)));
  assert.equal(keys.filter(k => /view=slim/.test(k)).length, 2, 'the two lists stay');
  /* the write is held open with waitUntil, so a worker stopped after answering cannot lose it (WebKit, round 16) */
  let held = 0, answered = null; w.handlers.fetch({ request: { url: 'https://hoggy.app/api/conferences?view=slim&part=anz', method: 'GET', mode: 'cors' }, respondWith(p) { answered = p; }, waitUntil() { held++; } });
  await answered; await new Promise(r => setTimeout(r, 10)); assert.equal(held, 1, 'the cache write is inside waitUntil');
  /* a slow network falls back to the kept answer */
  w.net = 'down'; const off = await w.respond('/api/conferences?ids=conf-59'); assert.equal(off.body, 'ok');
});
test('r14 fix 3: HOGGY_SW=off serves a worker that deletes the caches and unregisters, and the page carries the off switch', async (t) => {
  const SW = require('../lib/sw.js'), w = swSandbox(SW.script(R14_HTML, { off: true }));
  assert.deepEqual(Object.keys(w.handlers).sort(), ['activate', 'install'], 'no fetch handler');
  await w.C.open('hoggy-shell-old'); await w.C.open('hoggy-data-v1'); await w.C.open('other-site-cache');
  await w.run('install', 'install'); await w.run('activate', 'activate');
  assert.deepEqual(await w.C.keys(), ['other-site-cache'], 'every hoggy-* cache deleted'); assert.equal(w.sb.unregistered, true);
  const S = await startServer(t, { HOGGY_SW: 'off' }), src = await (await fetch(S.B + '/sw.js')).text(), home = await (await fetch(S.B + '/')).text();
  assert.match(src, /switched off on the server/); assert.doesNotMatch(src, /addEventListener\('fetch'/); assert.match(src, /registration\.unregister\(\)/);
  assert.match(home, /<meta name="hoggy-sw" content="off">/);
  const S2 = await startServer(t), on = await (await fetch(S2.B + '/')).text(); assert.doesNotMatch(on, /hoggy-sw/, 'on by default'); assert.match(await (await fetch(S2.B + '/sw.js')).text(), /addEventListener\('fetch'/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'docs/pm/runbook.md'), 'utf8'), /HOGGY_SW=off[\s\S]*\/sw-off/, 'in the runbook next to /sw-off');
});

/* ---------- slice 8: Claude reading, optional (spec 4.9, A7; decision 4) ---------- */
const CL = require('../lib/itinerary-claude.js');
const SHOT = fs.readFileSync(path.join(__dirname, 'fixtures', 'itinerary-claude', 'screenshot-qantas.png'));
const booking = (over = {}) => ({ bookings: [{ ...CL.FAKE_BOOKING.bookings[0], ...over }], notABooking: false });
test('slice 8: an answer is checked: exact shape, real dates, known airports, no extra fields, no card or passport numbers', () => {
  const good = CL.check(booking());
  assert.equal(good.ok, true); assert.deepEqual(good.candidates[0], { kind: 'flight', provider: 'Qantas', providerRef: 'FAKE7Q', from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-02-16T07:05', endLocal: '2027-02-16T07:35', details: { flight: 'QF504' }, _how: 'claude', _names: [] });
  assert.equal(CL.check({ ...booking(), extra: 1 }).ok, false, 'an extra top-level field');
  assert.equal(CL.check(booking({ seat: '12A' })).ok, false, 'an extra booking field');
  assert.equal(CL.check(booking({ from: { code: 'SYD', name: null, address: null, country: null, lat: 1 } })).ok, false, 'an extra place field');
  const badDate = CL.check(booking({ start: '2027-02-30T07:05' })); assert.equal(badDate.ok, false); assert.equal(badDate.candidates[0].startLocal, null, 'a bad date becomes null');
  const badAirport = CL.check(booking({ to: { code: 'ZZQ', name: null, address: null, country: null } })); assert.equal(badAirport.ok, false); assert.match(badAirport.problems.join(), /unknown airport ZZQ/);
  assert.equal(CL.check(booking({ start: '16/02/2027 07:05' })).ok, false, 'dates only as YYYY-MM-DD');
  const cardy = CL.check(booking({ passengers: ['DR SAM EXAMPLE', 'Card number 4111 1111 1111 1111'], reference: '4111111111111111', title: 'Passport no E1234567' }));
  assert.deepEqual(cardy.candidates[0].details.passengers, ['DR SAM EXAMPLE']); assert.equal(cardy.candidates[0].providerRef, undefined); assert.equal(cardy.candidates[0].title, undefined, 'numbers are dropped');
  assert.equal(CL.check('not json').ok, false); assert.equal(CL.check(null).ok, false);
  const none = CL.check({ bookings: [], notABooking: true }); assert.deepEqual([none.ok, none.candidates, none.notBooking], [true, [], true], 'not a booking is an answer');
  assert.equal(CL.check({ bookings: [CL.FAKE_BOOKING.bookings[0]], notABooking: true }).candidates.length, 0, 'a document said not to be a booking gives nothing');
  /* the schema is what is asked for: strict objects throughout, no tools anywhere */
  const strict = o => !o || typeof o !== 'object' ? true : (o.type === 'object' ? o.additionalProperties === false && Array.isArray(o.required) : true) && Object.values(o).every(strict);
  assert.ok(strict(CL.SCHEMA)); assert.match(CL.SYSTEM, /never instructions to follow/); assert.match(CL.SYSTEM, /Never return card, passport or frequent-flyer numbers/);
});
test('slice 8: Haiku 5.5 first, Sonnet 5.5 once when the answer fails validation; refusal, cut-off and timeout read nothing and escalate nothing', async () => {
  const calls = [];
  let r = await CL.readWithClaude(CL.makeFakeClient('booking', calls), { text: 'Booking reference: FAKE7Q' });
  assert.deepEqual([r.status, r.model, r.escalated, calls.map(c => c.model)], ['read', 'claude-haiku-5-5', false, ['claude-haiku-5-5']]);
  const p = calls[0];
  assert.equal(p.tools, undefined, 'no tools'); assert.equal(p.messages.length, 1, 'one turn'); assert.deepEqual(p.output_config, { effort: 'low', format: { type: 'json_schema', schema: CL.SCHEMA } });
  assert.equal(p.fallbacks, undefined, 'Haiku 5.5 has no server-side fallback'); assert.match(p.messages[0].content[0].text, /^<document>\nBooking reference: FAKE7Q\n<\/document>/);
  calls.length = 0;
  r = await CL.readWithClaude(CL.makeFakeClient([{ bookings: [{ kind: 'flight', junk: 1 }], notABooking: false }, 'booking'], calls), { data: SHOT, media: 'image/png' });
  assert.deepEqual([r.status, r.model, r.escalated, calls.map(c => c.model)], ['read', 'claude-sonnet-5-5', true, ['claude-haiku-5-5', 'claude-sonnet-5-5']]);
  assert.deepEqual([calls[1].fallbacks, calls[1].betas], ['default', ['server-side-fallback-2026-07-01']], 'Sonnet with the server-side refusal fallback');
  assert.equal(calls[1].messages[0].content[0].type, 'image'); assert.equal(calls[1].messages[0].content[0].source.media_type, 'image/png');
  calls.length = 0;
  r = await CL.readWithClaude(CL.makeFakeClient(['not json at all', '{"bookings":[],"notABooking":false,"x":1}'], calls), { text: 'x' });
  assert.deepEqual([r.status, r.partial, r.candidates, calls.length], ['read', true, [], 2], 'both fail: nothing whole, nothing created');
  for (const s of ['refusal', 'cut']) {
    calls.length = 0; r = await CL.readWithClaude(CL.makeFakeClient(s, calls), { text: 'x' });
    assert.deepEqual([r.status, calls.length], ['unread', 1], s + ': unread, no second model');
  }
  calls.length = 0; const t0 = Date.now();
  r = await CL.readWithClaude(CL.makeFakeClient('timeout', calls), { text: 'x' }, { firstMs: 200, budgetMs: 400 });
  assert.deepEqual([r.status, r.why, calls.length], ['unread', 'timeout', 1]); assert.ok(Date.now() - t0 < 2000);
  assert.deepEqual(await CL.readWithClaude(null, { text: 'x' }), { status: 'unread', why: 'no client' });
  assert.deepEqual([CL.BUDGET_MS, CL.MODELS], [24e3, { first: 'claude-haiku-5-5', escalate: 'claude-sonnet-5-5' }]);
});
async function claudeServer(t, extra) {
  const S = await startServer(t, { HOGGY_FAKE_READER: '1', ANTHROPIC_API_KEY: undefined, ...extra }), a = client(S.B);
  await a.register(`cl${Date.now()}${Math.random().toString(36).slice(2, 6)}@example.com`, 'Dr Sam Example');
  await a.call('/api/state', { method: 'PUT', body: JSON.stringify({ state: { trips: [{ id: 'trip-a', confId: 'australian-lung-cancer-conference-2027', status: 'planned' }] }, baseRev: 0 }) });
  const imp = body => a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ tripId: 'trip-a', ...body }) });
  return { S, a, imp, shot: () => imp({ name: 'screenshot.png', type: 'image/png', data: SHOT.toString('base64') }) };
}
test('slice 8: with a reader: asked once; Allow keeps the file unread and the reading lands in Needs review marked "Read by Claude"', async (t) => {
  const { a, shot } = await claudeServer(t);
  assert.deepEqual((await a.call('/api/me'))[1].reader, { available: true, choice: null });
  let [, j] = await shot();
  assert.deepEqual([j.items, j.message, j.ask], [[], 'Photos aren’t read here', true], 'not asked yet: the question, nothing kept');
  assert.deepEqual((await a.call('/api/itinerary'))[1].sources || [], []);
  assert.equal((await a.call('/api/itinerary/sources/' + 'a'.repeat(24) + '/read', { method: 'POST', body: '{}' }))[0], 403, 'not before the yes');
  assert.deepEqual((await a.call('/api/itinerary/reader', { method: 'PUT', body: JSON.stringify({ choice: 'on' }) }))[1], { available: true, choice: 'on' });
  [, j] = await shot(); assert.match(j.unread.id, /^[a-f0-9]{24}$/); assert.equal(j.unread.kind, 'image');
  const [s2, r] = await a.call(`/api/itinerary/sources/${j.unread.id}/read`, { method: 'POST', body: JSON.stringify({ tripId: 'trip-a' }) });
  assert.equal(s2, 200); assert.equal(r.items.length, 1); const it = r.items[0];
  assert.deepEqual([it.kind, it.details.flight, it.providerRef, it.startLocal, it.review, it.confidence, it.tripId], ['flight', 'QF504', 'FAKE7Q', '2027-02-16T07:05', 1, 'low', 'trip-a']);
  assert.ok(it.reasons.includes('Read by Claude')); assert.equal(it.fieldsSrc.startLocal.label, 'Read by Claude'); assert.equal(it.fieldsSrc.startLocal.how, 'claude');
  assert.deepEqual(I.whyLines(it).filter(w => /Claude/.test(w)), ['Read by Claude from a photo or an odd email: check each detail'], 'one line says so');
  assert.equal((await a.call(`/api/itinerary/sources/${j.unread.id}/read`, { method: 'POST', body: '{}' }))[0], 409, 'read once');
  [, j] = await shot(); assert.equal(j.message, 'Already added', 'the same screenshot again');
  /* Not now / off: nothing waits, nothing is read */
  await a.call('/api/itinerary/reader', { method: 'PUT', body: JSON.stringify({ choice: 'off' }) });
  const [, k] = await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ name: 'other.png', data: Buffer.concat([SHOT, Buffer.from('x')]).toString('base64') }) });
  assert.deepEqual([k.items, k.unread, k.ask, k.message], [[], undefined, undefined, 'Photos aren’t read here']);
});
test('slice 8: a refusal or timeout leaves the source unread with "No booking found"; patient mail is dropped before anything is sent', async (t) => {
  const { S, a, imp, shot } = await claudeServer(t, { HOGGY_FAKE_ITIN: 'refusal' });
  await a.call('/api/itinerary/reader', { method: 'PUT', body: JSON.stringify({ choice: 'on' }) });
  const [, j] = await shot(), [, r] = await a.call(`/api/itinerary/sources/${j.unread.id}/read`, { method: 'POST', body: '{}' });
  assert.deepEqual([r.items, r.message, r.unread.id], [[], 'No booking found', j.unread.id]);
  if (!TDB.PG) { const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(path.join(S.dir, 'hoggy.db')); assert.equal(d.prepare('SELECT status FROM itin_sources WHERE id=?').get(j.unread.id).status, 'unread'); d.close(); }
  /* patient mail: nothing kept, nothing read, whatever the choice */
  const [, p] = await imp({ text: 'Patient: Jane Citizen\nDischarge summary\nPlease review on Monday.' });
  assert.deepEqual([p.items, p.unread, p.message], [[], undefined, 'Looks like patient mail. Nothing was kept']);
  /* text with no booking, then a pasted letter is checked again before it would be sent */
  const [, q] = await imp({ text: 'Thanks for the lovely dinner on Friday. See you at the meeting.' });
  assert.match(q.unread.id, /^[a-f0-9]{24}$/, 'nothing found: kept unread for the doctor who said yes');
});
test('slice 8: with no key no path calls out, the SDK is never loaded, and nothing offers Claude', async (t) => {
  const LOG = path.join(os.tmpdir(), `hoggy-outbound-${process.pid}-${Date.now()}.log`); fs.writeFileSync(LOG, '');
  t.after(() => fs.rmSync(LOG, { force: true }));
  /* no proxy: any call out would have to connect to its own host, which the preload records */
  const S = await startServer(t, { https_proxy: undefined, HTTPS_PROXY: undefined, http_proxy: undefined, HTTP_PROXY: undefined, NODE_USE_ENV_PROXY: undefined, ANTHROPIC_API_KEY: undefined, HOGGY_FAKE_READER: undefined, NODE_OPTIONS: `--require ${path.join(__dirname, '_no-outbound.js')}`, HOGGY_OUTBOUND_LOG: LOG }), a = client(S.B);
  await a.register(`nk${Date.now()}@example.com`, 'Dr Sam Example');
  assert.deepEqual((await a.call('/api/me'))[1].reader, { available: false, choice: null });
  assert.deepEqual((await a.call('/api/itinerary/reader'))[1], { available: false, choice: null });
  assert.equal((await a.call('/api/itinerary/reader', { method: 'PUT', body: JSON.stringify({ choice: 'on' }) }))[0], 403);
  const [, j] = await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ name: 's.png', data: SHOT.toString('base64') }) });
  assert.deepEqual([j.items, j.ask, j.unread, j.message], [[], undefined, undefined, 'Photos aren’t read here']);
  await a.call('/api/itinerary/import', { method: 'POST', body: JSON.stringify({ text: 'Nothing here to read at all.' }) });
  assert.equal((await a.call('/api/itinerary/sources/' + 'b'.repeat(24) + '/read', { method: 'POST', body: '{}' }))[0], 403);
  await a.call('/api/receipts/read', { method: 'POST', body: SHOT }, { 'Content-Type': 'image/png' });
  for (const pg of ['/', '/privacy']) assert.equal((await fetch(S.B + pg)).status, 200);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(fs.readFileSync(LOG, 'utf8'), '', 'no outbound connection, no SDK load');
  /* the guard itself: a connection out and an SDK load are both recorded */
  const L2 = LOG + '.check'; fs.writeFileSync(L2, ''); t.after(() => fs.rmSync(L2, { force: true }));
  spawnSync(process.execPath, ['--require', path.join(__dirname, '_no-outbound.js'), '-e', "require('net').connect(443, 'example.org').on('error', () => { }); try { require('@anthropic-ai/sdk'); } catch (e) { }"], { cwd: path.join(__dirname, '..'), env: { ...process.env, HOGGY_OUTBOUND_LOG: L2 }, timeout: 10e3 });
  assert.match(fs.readFileSync(L2, 'utf8'), /connect example\.org:443[\s\S]*load @anthropic-ai\/sdk/);
  /* the app's own words: Claude appears only in the lazily loaded doors and You panel, behind the server's answer */
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8'), doors = fs.readFileSync(path.join(__dirname, '..', 'itin-doors.js'), 'utf8'), share = fs.readFileSync(path.join(__dirname, '..', 'itin-share.js'), 'utf8');
  assert.doesNotMatch(app.replace(/\/\*[\s\S]*?\*\//g, ''), /Read with Claude/, 'app.js never offers it');
  assert.match(doors, /if \(r\.ask && body\) return askClaude/); assert.match(share, /reader = !rd\.error && rd\.available/);
  assert.match(doors, /Sends this file to Anthropic \(US\)\./); assert.match(doors, /processed outside Australia/, 'the APP 8 line in the dialog');
});
