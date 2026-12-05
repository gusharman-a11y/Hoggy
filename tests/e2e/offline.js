'use strict';
/* End to end, in Chromium and WebKit (itinerary spec slice 7; review r14 fixes 1, 2, 3, 5, 6, 7, 8).
   The browser talks to Hoggy through a small proxy on http://localhost that can take the server away ("down": every
   connection dropped), hold every /api request open ("hold"), drop chosen files ("block"), and count what the server
   is asked for, the service worker's requests included. That is how a doctor is offline in practice: the phone says it
   is online but Hoggy cannot be reached. Chromium also runs with its own offline switch.
   1. First visit: the server is asked for the bundle once (no second download by the worker).
   2. Server down, reload: the trip page from the saved copy with every booking, time, address and reference; one
      banner, "Offline · saved copy"; Add booking and Share disabled, not hidden. Chromium: the same with the browser
      offline.
   3. /api held open: the same within 5 s; released: the banner goes and Add booking is enabled.
   4. A deploy whose bundle and worker do not arrive, then down: the previous build draws, never a blank page.
      Then a deploy that does arrive: the new code on the second load, only its shell cached, and offline too.
   5. Sign-out: no bookings with the server down or held; the conference rows the worker kept are gone.
   6. /sw-off unregisters and deletes the caches; /sw-off?on turns it back on.
   7. HOGGY_SW=off on the server: after one load the browser has no worker and no Hoggy caches.
   Fails on any page error, or a console error while Hoggy is reachable; axe serious/critical on the offline page.
     NODE_PATH=/opt/node-tools/node_modules node tests/e2e/offline.js [screenshot dir] [chromium|webkit] */
const pw = require('playwright');
const { spawn } = require('node:child_process'), http = require('node:http'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict');
const ROOT = path.join(__dirname, '..', '..'), AXE = require.resolve('axe-core/axe.min.js', { paths: [ROOT] });
const ARGS = process.argv.slice(2), ENGINES = ARGS.filter(a => /^(chromium|webkit)$/.test(a)), OUT = ARGS.find(a => !/^(chromium|webkit)$/.test(a)) || fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-shots-'));
fs.mkdirSync(OUT, { recursive: true });
const CONF = { id: 'australian-lung-cancer-conference-2027', name: 'Australian Lung Cancer Conference 2027' };
const HOTEL = { name: 'Sofitel Brisbane Central', addr: '249 Turbot St, Brisbane City QLD 4000' };
const MUST = ['7:05 am AEDT', '8:35 am AEST', 'Sydney SYD', 'Brisbane BNE', HOTEL.addr, 'Ref OFFREF1', 'Ref STAY77', 'Ref CAR55', '9:15 am AEST', 'Pick up', 'Check in', 'Avis', CONF.name];

/* a "deploy": the same files with app.js changed, served from another folder (symlinks; server.js and app.js copied) */
function deployDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-deploy-'));
  for (const f of fs.readdirSync(ROOT)) if (!['server.js', 'app.js', '.git'].includes(f)) fs.symlinkSync(path.join(ROOT, f), path.join(d, f));
  fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(d, 'server.js'));
  fs.writeFileSync(path.join(d, 'app.js'), fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8') + "\n;window.__hoggyBuild = 'deploy-2';\n");
  return d;
}
async function backend(dir, dataDir, extra = {}) {
  const port = require('../_port.js').freePort();
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', HOGGY_DATA: dataDir, DATABASE_URL: '', HOGGY_ADMIN_KEY: '', HOGGY_ADMINS: '', ANTHROPIC_API_KEY: '', ...extra }; delete env.HOGGY_MAIL_LIVE;
  const srv = spawn(process.execPath, [path.join(dir, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) { try { if ((await fetch(B + '/healthz')).ok) return { B, port, srv, log: () => log }; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start: ' + log);
}
const stop = s => new Promise(r => { if (s.srv.exitCode !== null) return r(); s.srv.once('exit', r); s.srv.kill(); });

/* the proxy: the browser's origin stays http://localhost:<port> whatever the server behind it */
function proxy() {
  const st = { target: null, mode: 'up', block: [], held: [], counts: new Map() };
  const pass = (req, res) => {
    const up = http.request({ host: '127.0.0.1', port: st.target, path: req.url, method: req.method, headers: req.headers }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on('error', () => res.destroy()); req.pipe(up);
  };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); if (u.pathname === '/bundle.js') st.counts.set(u.pathname + u.search, (st.counts.get(u.pathname + u.search) || 0) + 1);
    if (st.mode === 'down' || st.block.some(re => re.test(req.url))) return req.socket.destroy();
    if (st.mode === 'hold' && u.pathname.startsWith('/api/')) return st.held.push(() => pass(req, res));
    pass(req, res);
  });
  return new Promise(ok => srv.listen(0, () => ok({ st, srv, url: `http://localhost:${srv.address().port}`, release() { st.mode = 'up'; const h = st.held.splice(0); h.forEach(f => f()); } })));
}

async function journey(engine) {
  const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-off-')), P = await proxy(), tag = engine.name();
  let s = await backend(ROOT, DATA), dep = null; P.st.target = s.port;
  /* a persistent profile, as a phone's browser is: it has a disk cache the worker shares (an incognito-style context in
     WebKit has none, so the worker would fetch the shell again there) */
  const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-profile-'));
  const ctx = await engine.launchPersistentContext(PROFILE, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, bypassCSP: true }) /* bypassCSP only so axe can run */, browser = { close: () => ctx.close() }, p = ctx.pages()[0] || await ctx.newPage();
  const pageErrors = [], consoleErrors = []; let excused = false; /* errors are expected only while Hoggy is unreachable */
  let step = 'setup'; p.on('pageerror', e => { if (!excused) pageErrors.push(step + ': ' + e.message); }); p.on('console', m => { if (m.type() === 'error' && !excused) consoleErrors.push(step + ': ' + m.text()); });
  const B = P.url, api = (m, u, data) => p.evaluate(async ([m, u, data]) => { const r = await fetch(u, { method: m, headers: { 'X-Requested-With': 'hoggy', 'Content-Type': 'application/json' }, body: data ? JSON.stringify(data) : undefined }); return r.json(); }, [m, u, data]);
  const shellCaches = () => p.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('hoggy-shell-')).sort());
  const swVersion = async () => (await (await fetch(`http://127.0.0.1:${s.port}/sw.js`)).text()).match(/const VERSION = "([0-9a-f]+)"/)[1];
  const tripId = 'trip-off', tripHash = '#/trips/' + tripId;
  const legs = () => p.locator('.it-row[data-role="leg"]').count();
  const openTrip = async (timeout = 15000) => { await p.evaluate(h => { if (location.hash !== h) location.hash = h; }, tripHash); await p.waitForSelector('.it-row[data-role="leg"]', { timeout }); };
  /* a reload while Hoggy cannot be reached. WebKit under Playwright now and then fails such a navigation with "WebKit
     encountered an internal error" before the worker answers; it is retried once and counted (round note r16) */
  let retries = 0;
  const downReload = async () => { try { await p.reload(); } catch (e) { if (tag !== 'webkit' || !/internal error/i.test(e.message)) throw e; retries++; await p.waitForTimeout(500); await p.goto(B + '/' + tripHash); } };
  const settled = async (want, gone) => { for (let k = 0; ; k++) { const st = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { keys: await caches.keys(), settled: !!(r && r.active && r.active.state === 'activated' && !r.waiting && !r.installing) }; }); if (st.settled && st.keys.includes('hoggy-shell-' + want) && !(gone && st.keys.includes('hoggy-shell-' + gone))) return; assert.ok(k < 80, `${tag}: the worker did not settle: ${JSON.stringify(st)}`); await p.waitForTimeout(250); } };
  /* the saved copy, read-only: every booking, one banner, actions disabled */
  const readOnly = async (where) => {
    const text = await p.textContent('#main');
    for (const w of MUST) assert.ok(text.includes(w), `${tag} ${where}: ${w}`);
    assert.match(text, /Qantas QF ?504/);
    assert.deepEqual(await p.locator('.net-banner').allTextContents(), ['Offline · saved copy'], `${tag} ${where}: one banner`);
    for (const sel of ['[data-act="it-add"]', '[data-act="it-share"]']) assert.equal(await p.locator(sel).first().isDisabled(), true, `${tag} ${where}: ${sel} disabled, not hidden`);
  };
  try {
    /* a doctor, a trip, three bookings */
    await p.goto(B + '/#/home'); await p.waitForSelector('#main h1');
    await api('POST', '/api/register', { email: `off.${tag}.${Date.now()}@example.com`, password: 'correct-horse-battery', name: 'Dr Sam Example' });
    await api('PUT', '/api/state', { state: { trips: [{ id: tripId, confId: CONF.id, status: 'planned' }] }, baseRev: 0 });
    const post = body => api('POST', '/api/itinerary/items', { tripId, ...body });
    await post({ kind: 'flight', provider: 'Qantas', providerRef: 'OFFREF1', details: { flight: 'QF504' }, from: { code: 'SYD' }, to: { code: 'BNE' }, startLocal: '2027-02-16T07:05', endLocal: '2027-02-16T08:35' });
    await post({ kind: 'stay', title: HOTEL.name, to: { ...HOTEL, country: 'AU' }, providerRef: 'STAY77', startLocal: '2027-02-16', endLocal: '2027-02-19' });
    await post({ kind: 'car', provider: 'Avis', providerRef: 'CAR55', from: { code: 'BNE' }, to: { code: 'BNE' }, startLocal: '2027-02-16T09:15', endLocal: '2027-02-19T17:00' });

    step = '1';
    /* 1. the first load installs the worker; the server is asked for the bundle once (fix 5) */
    /* each reload waits for the page's start-up requests: a reload that cuts them off is reported as an error by WebKit */
    const idle = () => p.waitForLoadState('networkidle').catch(() => { });
    await idle(); await p.reload(); await p.waitForSelector('#main h1'); await p.evaluate(() => navigator.serviceWorker.ready);
    const v1 = await swVersion(); await settled(v1);
    await idle(); await p.reload(); await p.waitForSelector('#main h1');
    assert.ok(await p.evaluate(() => !!navigator.serviceWorker.controller), `${tag}: controlled`);
    await openTrip(); const bundles = [...P.st.counts.entries()];
    assert.equal(bundles.length, 1, `${tag}: one bundle`); assert.equal(bundles[0][1], 1, `${tag}: the bundle fetched from the server once, not again by the worker`);
    assert.deepEqual(await shellCaches(), ['hoggy-shell-' + v1]);
    assert.equal(await p.locator('[data-act="it-add"]').first().isDisabled(), false, 'online: Add booking enabled');

    step = '2';
    /* 2. the server cannot be reached; the browser still says online (fix 1) */
    excused = true; P.st.mode = 'down';
    await downReload(); await openTrip(10000); await readOnly('server down');
    await p.addScriptTag({ path: AXE });
    assert.deepEqual(await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id)), [], `${tag}: axe offline`);
    await p.screenshot({ path: path.join(OUT, `r15-offline-${tag}.png`), fullPage: true });
    if (tag === 'chromium') { P.st.mode = 'up'; await ctx.setOffline(true); await downReload(); await openTrip(10000); await readOnly('browser offline'); await ctx.setOffline(false); }
    P.st.mode = 'up';
    step = '3';
    /* 3. /api held open: the saved copy within 5 s; released: live, the banner gone, Add booking enabled */
    P.st.mode = 'hold'; const t0 = Date.now();
    await p.reload(); await openTrip(5000); await p.waitForSelector('.it-off', { timeout: Math.max(500, 5000 - (Date.now() - t0)) });
    assert.ok(Date.now() - t0 <= 5500, `${tag}: within 5 s (${Date.now() - t0} ms)`); await readOnly('api held');
    P.release();
    await p.waitForFunction(() => !document.querySelector('.it-off') && document.querySelector('[data-act="it-add"]') && !document.querySelector('[data-act="it-add"]').disabled, null, { timeout: 15000, polling: 200 });
    assert.equal(await legs(), 1); await p.waitForTimeout(1500); excused = false;

    step = '4';
    /* 4. a deploy whose bundle and worker never arrive, then the server down: the previous build draws (fix 2) */
    excused = true; await stop(s); dep = deployDir(); s = await backend(dep, DATA); P.st.target = s.port;
    const v2 = await swVersion(), newBundle = (await (await fetch(`http://127.0.0.1:${s.port}/`)).text()).match(/\/bundle\.js\?v=[A-Za-z0-9_-]+/)[0];
    assert.notEqual(v2, v1, 'a new deploy is a new worker');
    P.st.block = [new RegExp(newBundle.replace(/[?.]/g, '\\$&')), /^\/sw\.js/];
    await p.reload(); await p.waitForTimeout(2500);
    P.st.mode = 'down'; await downReload(); await openTrip(10000);
    assert.equal(await p.evaluate(() => window.__hoggyBuild), undefined, `${tag}: the previous build, whole`); await readOnly('half update');
    P.st.block = []; P.st.mode = 'up';
    /* then the deploy arrives: new code on the second load, only its shell cached, and offline too */
    await p.reload(); await p.waitForSelector('#main h1'); await p.waitForTimeout(1500); excused = false; /* after the requests the reload cut off have reported */
    await settled(v2, v1);
    await p.reload(); await p.waitForSelector('#main h1');
    assert.equal(await p.evaluate(() => window.__hoggyBuild), 'deploy-2', `${tag}: the second load runs the new code`);
    assert.deepEqual(await shellCaches(), ['hoggy-shell-' + v2], 'the old shell is gone');
    excused = true; P.st.mode = 'down'; await downReload(); await openTrip(10000);
    assert.equal(await p.evaluate(() => window.__hoggyBuild), 'deploy-2', `${tag}: offline, the new shell`); await readOnly('after deploy');
    P.st.mode = 'up'; await p.reload(); await p.waitForSelector('#main h1'); await p.waitForTimeout(1500); excused = false; /* after the requests the reload cut off have reported */

    step = '5';
    /* 5. sign-out: the conference rows the worker kept go; no bookings with the server down or held (fix 7, fix 1) */
    /* a conference opened before signing out (its row goes through the worker); the trip's own row may be fetched again
       after sign-out, since the trip stays on the device */
    await p.evaluate(() => fetch('/api/conferences?ids=swan-trauma-conference-2027', { headers: { 'X-Requested-With': 'hoggy' } }));
    const opened = () => p.evaluate(() => caches.open('hoggy-data-v1').then(c => c.keys()).then(ks => ks.filter(k => /ids=swan-trauma/.test(k.url)).length));
    for (let k = 0; !(await opened()); k++) { assert.ok(k < 40, 'the row was kept'); await p.waitForTimeout(250); }
    p.once('dialog', d => d.dismiss()); /* "remove your data from this device too?": keep it (trips stay; bookings never do) */
    await p.evaluate(() => { location.hash = '#/settings'; }); await p.click('#main [data-act="signout"]'); await p.waitForSelector('.toast:text("Signed out")');
    await p.waitForTimeout(500); assert.equal(await opened(), 0, `${tag}: the rows opened are cleared at sign-out`);
    for (const mode of ['down', 'hold']) {
      excused = true; P.st.mode = mode; await p.reload(); await p.evaluate(h => { location.hash = h; }, tripHash); await p.waitForTimeout(6000);
      assert.equal(await legs(), 0, `${tag}: signed out, ${mode}: no bookings`); P.release();
    }
    await p.reload(); await p.waitForSelector('#main h1'); await p.waitForTimeout(1500); excused = false; /* after the requests the reload cut off have reported */

    step = '6';
    /* 6. /sw-off; /sw-off?on */
    await p.goto(B + '/sw-off'); await p.waitForSelector('html[data-sw-off]');
    assert.match(await p.textContent('h1'), /Offline copy turned off/);
    assert.equal(await p.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length)), 0, 'unregistered');
    assert.deepEqual(await p.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('hoggy-'))), [], 'caches deleted');
    await p.goto(B + '/#/home'); await p.waitForSelector('#main h1'); await p.waitForTimeout(1500);
    assert.equal(await p.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length)), 0, 'the app does not register again here');
    excused = true; P.st.mode = 'down'; let failed = false; try { await p.reload({ timeout: 5000 }); await p.waitForSelector('#main h1', { timeout: 3000 }); } catch (e) { failed = true; }
    assert.ok(failed, 'with the worker off, nothing answers offline'); P.st.mode = 'up'; await p.waitForTimeout(500); await p.goto('about:blank').catch(() => { }); excused = false;
    await p.goto(B + '/sw-off?on'); await p.waitForSelector('h1:text("Offline copy back on")');
    await p.goto(B + '/#/home'); await p.waitForSelector('#main h1');
    await p.waitForFunction(() => navigator.serviceWorker.getRegistrations().then(r => r.length === 1), null, { timeout: 10000, polling: 250 });
    await settled(v2);

    step = '7';
    /* 7. HOGGY_SW=off: one load, then no worker and no caches */
    excused = true; await stop(s); s = await backend(dep, DATA, { HOGGY_SW: 'off' }); P.st.target = s.port;
    await p.reload(); await p.waitForSelector('#main h1'); await p.waitForTimeout(1500); excused = false; /* after the requests the reload cut off have reported */
    await p.waitForFunction(async () => (await navigator.serviceWorker.getRegistrations()).length === 0 && !(await caches.keys()).some(k => k.startsWith('hoggy-')), null, { timeout: 10000, polling: 250 });
    assert.equal(await p.evaluate(() => !!document.querySelector('meta[name="hoggy-sw"][content="off"]')), true);

    assert.deepEqual(pageErrors, [], `${tag}: no page errors`);
    assert.deepEqual(consoleErrors, [], `${tag}: no console errors while Hoggy is reachable`);
    console.log(`offline ${tag}: pass` + (retries ? ` (WebKit navigation retried ${retries}x)` : ''));
  } catch (e) { await p.screenshot({ path: path.join(OUT, `r15-fail-${tag}-step${step}.png`), fullPage: true }).catch(() => { }); console.error(`${tag} failed at step ${step}: ` + await p.evaluate(() => document.querySelector('#main') && document.querySelector('#main').textContent.slice(0, 300)).catch(() => '')); throw e;
  } finally {
    await browser.close(); await stop(s); P.srv.close();
    fs.rmSync(DATA, { recursive: true, force: true }); fs.rmSync(PROFILE, { recursive: true, force: true }); if (dep) fs.rmSync(dep, { recursive: true, force: true });
  }
}

(async () => {
  for (const name of ENGINES.length ? ENGINES : ['chromium', 'webkit']) {
    try { await journey(pw[name]); } catch (e) { console.error(e); process.exitCode = 1; }
  }
  if (!process.exitCode) console.log('offline: pass · screenshots in ' + OUT);
})();
