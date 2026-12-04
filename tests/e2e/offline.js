'use strict';
/* End to end, in a real browser (itinerary spec slice 7, done-check):
   1. load once (signed in, a trip with a flight, a stay and a hire car), go offline, reload: the trip page renders from
      the saved copy with all times, addresses and references, read-only (banner, controls disabled, not hidden);
   2. a new deploy replaces the shell on the second load: the server restarts with a changed app.js, the first load
      online installs the new worker, the second load runs the new code and only the new shell is cached, and offline
      it still opens with the new code;
   3. /sw-off unregisters the worker and deletes its caches, the app does not register again on that browser, and
      /sw-off?on turns it back on.
   Fails on any page error, on a console error while online, or on a serious/critical axe finding offline.
     NODE_PATH=/opt/node-tools/node_modules node tests/e2e/offline.js [screenshot dir] */
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict');
const ROOT = path.join(__dirname, '..', '..'), AXE = require.resolve('axe-core/axe.min.js', { paths: [ROOT] });
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-shots-')); fs.mkdirSync(OUT, { recursive: true });
const CONF = { id: 'australian-lung-cancer-conference-2027', name: 'Australian Lung Cancer Conference 2027' };
const HOTEL = { name: 'Sofitel Brisbane Central', addr: '249 Turbot St, Brisbane City QLD 4000' };
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-off-')), PORT = require('../_port.js').freePort(), B = `http://127.0.0.1:${PORT}`;

/* a "deploy": the same files with app.js changed, served from another folder (symlinks; server.js and app.js copied) */
function deployDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-deploy-'));
  for (const f of fs.readdirSync(ROOT)) if (!['server.js', 'app.js', '.git'].includes(f)) fs.symlinkSync(path.join(ROOT, f), path.join(d, f));
  fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(d, 'server.js'));
  fs.writeFileSync(path.join(d, 'app.js'), fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8') + "\n;window.__hoggyBuild = 'deploy-2';\n");
  return d;
}
async function startServer(dir) {
  const env = { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', HOGGY_DATA: DATA, DATABASE_URL: '', HOGGY_ADMIN_KEY: '', HOGGY_ADMINS: '', ANTHROPIC_API_KEY: '' }; delete env.HOGGY_MAIL_LIVE;
  const srv = spawn(process.execPath, [path.join(dir, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  for (let i = 0; i < 200; i++) { try { if ((await fetch(B + '/healthz')).ok) return { srv, log: () => log }; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start: ' + log);
}
const stop = s => new Promise(r => { s.srv.once('exit', r); s.srv.kill(); });

(async () => {
  let s = await startServer(ROOT), dep = null;
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, bypassCSP: true }) /* bypassCSP only so axe can run */, p = await ctx.newPage();
  const pageErrors = [], consoleErrors = []; let offline = false; /* console errors are expected only while offline or while the server restarts */
  p.on('pageerror', e => pageErrors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !offline) consoleErrors.push(m.text()); });
  const api = (m, u, data) => p.evaluate(async ([m, u, data]) => { const r = await fetch(u, { method: m, headers: { 'X-Requested-With': 'hoggy', 'Content-Type': 'application/json' }, body: data ? JSON.stringify(data) : undefined }); return r.json(); }, [m, u, data]);
  const shellCaches = () => p.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('hoggy-shell-')).sort());
  const swVersion = async () => (await (await fetch(B + '/sw.js')).text()).match(/const VERSION = "([0-9a-f]+)"/)[1];
  const trip = async id => { await p.evaluate(h => { location.hash = h; }, '#/trips/' + id); await p.waitForSelector('.it-row[data-role="leg"]', { timeout: 15000 }); };
  try {
    /* signed in, a trip with three bookings */
    await p.goto(B + '/#/home'); await p.waitForSelector('#main h1');
    await api('POST', '/api/register', { email: `off.${Date.now()}@example.com`, password: 'correct-horse-battery', name: 'Dr Sam Example' });
    const tripId = 'trip-off';
    await api('PUT', '/api/state', { state: { trips: [{ id: tripId, confId: CONF.id, status: 'planned' }] }, baseRev: 0 });
    const post = body => api('POST', '/api/itinerary/items', { tripId, ...body });
    await post({ kind: 'flight', provider: 'Qantas', providerRef: 'OFFREF1', details: { flight: 'QF504' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-02-16T07:05', endLocal: '2027-02-16T08:35' });
    await post({ kind: 'stay', title: HOTEL.name, to: { ...HOTEL, country: 'AU' }, providerRef: 'STAY77', startLocal: '2027-02-16', endLocal: '2027-02-19' });
    await post({ kind: 'car', provider: 'Avis', providerRef: 'CAR55', from: { code: 'BNE' }, to: { code: 'BNE' }, startLocal: '2027-02-16T09:15', endLocal: '2027-02-19T17:00' });

    /* load once: the worker installs; the next load is controlled and fills the caches as the trip page opens */
    await p.reload(); await p.waitForSelector('#main h1');
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload(); await p.waitForSelector('#main h1');
    assert.ok(await p.evaluate(() => !!navigator.serviceWorker.controller), 'the page is controlled by the worker');
    await trip(tripId);
    const v1 = await swVersion(); assert.deepEqual(await shellCaches(), ['hoggy-shell-' + v1]);
    const online = await p.textContent('#main');

    /* 1. offline, reload: the saved copy, read-only */
    offline = true; await ctx.setOffline(true);
    await p.reload(); await trip(tripId);
    const text = await p.textContent('#main');
    for (const want of ['7:05 am AEDT', '8:35 am AEST', 'Sydney SYD', 'Brisbane BNE', HOTEL.addr, 'Ref OFFREF1', 'Ref STAY77', 'Ref CAR55', '9:15 am AEST', 'Pick up', 'Check in', 'Avis', CONF.name]) assert.ok(text.includes(want), `offline: ${want}`);
    assert.ok(online.includes('Ref OFFREF1')); assert.match(text, /Qantas QF ?504/);
    assert.match(await p.textContent('.it-off'), /Offline · saved copy/);
    for (const sel of ['[data-act="it-add"]', '[data-act="it-share"]']) assert.equal(await p.locator(sel).first().isDisabled(), true, sel + ' disabled, not hidden');
    await p.addScriptTag({ path: AXE });
    const ax = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id));
    assert.deepEqual(ax, [], 'axe offline');
    await p.screenshot({ path: path.join(OUT, 'r13-offline-trip-phone.png'), fullPage: true });
    offline = false; await ctx.setOffline(false);

    /* 2. a new deploy: the first load online installs the new worker; the second load is the new shell, alone in the cache */
    offline = true; /* the server is down while it restarts: its refused requests are expected */
    await stop(s); dep = deployDir(); s = await startServer(dep);
    const v2 = await swVersion(); assert.notEqual(v2, v1, 'a new deploy is a new worker');
    await p.reload(); await p.waitForSelector('#main h1'); offline = false;
    /* the new worker installs in the background after this first load (the app asks for an update on each load) */
    const state = () => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { keys: await caches.keys(), settled: !!(r && r.active && r.active.state === 'activated' && !r.waiting && !r.installing) }; });
    for (let k = 0, st; ; k++) { st = await state(); if (st.settled && st.keys.includes('hoggy-shell-' + v2) && !st.keys.includes('hoggy-shell-' + v1)) break; assert.ok(k < 60, 'the new worker did not take over: ' + JSON.stringify(st)); await p.waitForTimeout(250); }
    await p.reload(); await p.waitForSelector('#main h1');
    assert.equal(await p.evaluate(() => window.__hoggyBuild), 'deploy-2', 'the second load runs the new code');
    assert.deepEqual(await shellCaches(), ['hoggy-shell-' + v2], 'the old shell is gone');
    offline = true; await ctx.setOffline(true);
    await p.reload(); await trip(tripId);
    assert.equal(await p.evaluate(() => window.__hoggyBuild), 'deploy-2', 'offline, the new shell');
    assert.ok((await p.textContent('#main')).includes('Ref OFFREF1'));
    offline = false; await ctx.setOffline(false);

    /* 3. /sw-off: unregistered, caches gone, not registered again; /sw-off?on turns it back on */
    await p.goto(B + '/sw-off'); await p.waitForSelector('html[data-sw-off]');
    assert.match(await p.textContent('h1'), /Offline copy turned off/);
    assert.equal(await p.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length)), 0, 'unregistered');
    assert.deepEqual(await p.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('hoggy-'))), [], 'caches deleted');
    await p.goto(B + '/#/home'); await p.waitForSelector('#main h1'); await p.waitForTimeout(1500);
    assert.equal(await p.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length)), 0, 'the app does not register again here');
    assert.ok(await p.evaluate(() => { const t = JSON.parse(localStorage.getItem('hoggy.v1')); return t.trips.some(x => x.id === 'trip-off') && !!localStorage.getItem('hoggy.itin.saved.v1'); }), 'trips and the saved copy stay');
    offline = true; await ctx.setOffline(true);
    let failed = false; try { await p.reload({ timeout: 5000 }); } catch (e) { failed = true; }
    assert.ok(failed, 'with the worker off, nothing answers offline');
    offline = false; await ctx.setOffline(false);
    await p.goto(B + '/sw-off?on'); await p.waitForSelector('h1:text("Offline copy back on")');
    await p.goto(B + '/#/home'); await p.waitForSelector('#main h1');
    await p.waitForFunction(() => navigator.serviceWorker.getRegistrations().then(r => r.length === 1), null, { timeout: 10000, polling: 250 });

    assert.deepEqual(pageErrors, [], 'no page errors');
    assert.deepEqual(consoleErrors, [], 'no console errors while online');
    console.log('offline: pass · screenshots in ' + OUT);
  } catch (e) {
    console.error(e); console.error(s.log().slice(-3000)); process.exitCode = 1;
  } finally {
    await browser.close(); await stop(s);
    fs.rmSync(DATA, { recursive: true, force: true }); if (dep) fs.rmSync(dep, { recursive: true, force: true });
  }
})();
