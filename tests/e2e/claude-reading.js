'use strict';
/* End to end, in a real browser (itinerary spec slice 8: Claude reading, optional). At 390x844, light and dark:
   1. No key on the server: a screenshot uploaded on the trip page says "Photos aren't read here"; neither the Add
      booking sheet nor You mentions Claude anywhere.
   2. A reader (the fake client, HOGGY_FAKE_READER=1; nothing is sent anywhere): the first screenshot asks "Read with
      Claude" with the overseas line (APP 8); Not now gives the usual answer; Allow reads it, and the booking waits in
      Needs review marked "Read by Claude"; You has the switch, and turning it off is kept.
   Fails on any console error, sideways scroll, or a serious/critical axe finding.
     NODE_PATH=/opt/node-tools/node_modules node tests/e2e/claude-reading.js [screenshot dir] */
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict');
const ROOT = path.join(__dirname, '..', '..'), AXE = require.resolve('axe-core/axe.min.js', { paths: [ROOT] });
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-shots-')); fs.mkdirSync(OUT, { recursive: true });
const SHOT = path.join(ROOT, 'tests/fixtures/itinerary-claude/screenshot-qantas.png'), CONF = 'australian-lung-cancer-conference-2027';

async function startServer(extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-e2e-')), port = require('../_port.js').freePort();
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', HOGGY_DATA: dir, DATABASE_URL: '', HOGGY_ADMIN_KEY: '', HOGGY_ADMINS: '', ANTHROPIC_API_KEY: '', ...extra }; delete env.HOGGY_MAIL_LIVE;
  for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(B + '/healthz')).ok) return { B, srv, dir, log: () => log }; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start: ' + log);
}

async function run(browser, B, scheme, withReader) {
  const tag = (withReader ? 'reader' : 'nokey') + '-' + scheme, errors = [], axeHits = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: scheme, bypassCSP: true }), p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push('pageerror ' + e.message));
  const api = (m, u, data) => p.evaluate(async ([m, u, data]) => { const r = await fetch(u, { method: m, headers: { 'X-Requested-With': 'hoggy', 'Content-Type': 'application/json' }, body: data ? JSON.stringify(data) : undefined }); return r.json(); }, [m, u, data]);
  const axe = async where => { await p.addScriptTag({ path: AXE }); const v = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id)); for (const x of v) axeHits.push(`${where}: ${x}`); };
  const noScroll = async where => { const x = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(x[0] <= x[1], `${tag} ${where}: sideways scroll`); };
  const go = async h => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(300); };
  await p.goto(B + '/#/home'); await p.waitForSelector('#main h1');
  await api('POST', '/api/register', { email: `cl.${tag}.${Date.now()}@example.com`, password: 'correct-horse-battery', name: 'Dr Sam Example' });
  await api('PUT', '/api/state', { state: { trips: [{ id: 'trip-c', confId: CONF, status: 'planned' }] }, baseRev: 0 });
  await p.reload(); await p.waitForSelector('#main h1');
  const openAdd = async () => { await go('#/trips/trip-c'); await p.waitForSelector('[data-act="it-add"]'); await p.click('[data-act="it-add"]'); await p.waitForSelector('.it-add #itUp', { state: 'attached' }); };
  const photosNotRead = () => p.waitForFunction(() => /Photos aren’t read here/.test((document.querySelector('#itMsg') || {}).textContent || ''), null, { timeout: 10000 });
  const settings = async () => { await go('#/settings'); await p.waitForTimeout(800); return p.textContent('#main'); };
  await openAdd();
  if (!withReader) {
    await p.setInputFiles('#itUp', SHOT); await photosNotRead();
    assert.doesNotMatch(await p.textContent('.it-add'), /Claude|Anthropic/, 'the sheet never mentions Claude');
    await p.screenshot({ path: path.join(OUT, `r16-${tag}-photo.png`) });
    await p.click('.it-add [data-act=close]');
    assert.doesNotMatch(await settings(), /Claude|Anthropic|Reading bookings/, 'You never mentions Claude');
  } else {
    /* first time: the question; Not now: the usual answer */
    await p.setInputFiles('#itUp', SHOT); await p.waitForSelector('.it-ask');
    const ask = await p.textContent('.it-ask');
    assert.match(ask, /Read with Claude/); assert.match(ask, /Sends this file to Anthropic \(US\)\./); assert.match(ask, /processed outside Australia/);
    assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.id), 'itAskYes');
    await noScroll('dialog'); await axe('Read with Claude'); await p.screenshot({ path: path.join(OUT, `r16-${tag}-ask.png`) });
    await p.click('#itAskNo'); await photosNotRead();
    assert.equal((await api('GET', '/api/itinerary/reader')).choice, 'off');
    /* You: the switch; on; then the same screenshot is read and waits in Needs review */
    let you = await settings(); assert.match(you, /Read with Claude/); assert.match(you, /Anthropic \(US\), outside Australia/);
    await p.check('#itReader'); await p.waitForSelector('.toast:text("Claude reading on")');
    await p.screenshot({ path: path.join(OUT, `r16-${tag}-you.png`) });
    await openAdd(); await p.setInputFiles('#itUp', SHOT);
    await p.waitForSelector('.it-review .it-card', { timeout: 15000 });
    const card = await p.textContent('.it-review .it-card');
    assert.match(card, /Read by Claude/); assert.match(card, /QF ?504/);
    await noScroll('review'); await axe('Needs review, read by Claude'); await p.screenshot({ path: path.join(OUT, `r16-${tag}-review.png`) });
    await p.click('.it-review [data-act=close] >> nth=0');
    const items = (await api('GET', '/api/itinerary?trip=trip-c')).items;
    assert.equal(items.length, 1); assert.equal(items[0].review, 1); assert.ok(items[0].reasons.includes('Read by Claude'));
    /* off is kept */
    await settings(); await p.uncheck('#itReader'); await p.waitForSelector('.toast:text("Claude reading off")');
    assert.equal((await api('GET', '/api/itinerary/reader')).choice, 'off');
  }
  assert.deepEqual(errors, [], tag + ': console errors'); assert.deepEqual(axeHits, [], tag + ': axe');
  await ctx.close(); console.log(`${tag}: passed`);
}

(async () => {
  const browser = await chromium.launch(), servers = [];
  try {
    for (const withReader of [false, true]) {
      const S = await startServer(withReader ? { HOGGY_FAKE_READER: '1' } : { HOGGY_FAKE_READER: undefined }); servers.push(S);
      for (const scheme of ['light', 'dark']) await run(browser, S.B, scheme, withReader);
    }
    console.log('claude-reading: pass · screenshots in ' + OUT);
  } catch (e) { console.error(e); for (const S of servers) console.error(S.log().slice(-2000)); process.exitCode = 1; }
  finally { await browser.close(); for (const S of servers) { S.srv.kill(); fs.rmSync(S.dir, { recursive: true, force: true }); } }
})();
