'use strict';
/* End to end, in a real browser (itinerary spec, slice 0): on a server without HOGGY_MAIL_LIVE, a signed-in doctor with a
   planned trip opens every page of the app and none shows the forwarding address (Receipts says "Email import" / "Coming
   soon"); with HOGGY_MAIL_LIVE=1 the Receipts page shows it (the control). Also checks the trip got a tag. Runs at 390x844.
     NODE_PATH=/opt/node-tools/node_modules node tests/e2e/mail-hidden.js */
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict');
const ROOT = path.join(__dirname, '..', '..');

async function startServer(live) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-e2e-')), port = 21000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', HOGGY_DATA: dir, DATABASE_URL: '', HOGGY_ADMIN_KEY: '', HOGGY_ADMINS: '', ANTHROPIC_API_KEY: '' };
  delete env.HOGGY_MAIL_LIVE; if (live) env.HOGGY_MAIL_LIVE = '1';
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(B + '/healthz')).ok) return { B, dir, srv, log: () => log }; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start: ' + log);
}

async function run(browser, live) {
  const S = await startServer(live), errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('dialog', d => d.accept());
    const reg = await (await ctx.request.post(S.B + '/api/register', { headers: { 'X-Requested-With': 'hoggy' }, data: { email: `mail.${live ? 'on' : 'off'}.${Date.now()}@example.com`, password: 'correct-horse-battery', name: 'Dr Sam' } })).json();
    /* the address from the database: while mail is not live the API returns inbox: null */
    if (!live) assert.equal(reg.user.inbox, null, 'register returns no address');
    const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(path.join(S.dir, 'hoggy.db')), local = d.prepare('SELECT inbox FROM users WHERE id=?').get(reg.user.id).inbox; d.close();
    await p.goto(S.B + '/#/discover'); await p.waitForSelector('.card[data-id]');
    const id = await p.locator('.card[data-id]').first().getAttribute('data-id');
    await p.click(`.card[data-id="${id}"]`); await p.click(`.sheet [data-act="plan"][data-id="${id}"]`); await p.waitForTimeout(400);
    const seen = [];
    for (const r of ['home', 'discover', 'trips', 'wallet', 'receipts', 'claims', 'cpd', 'courses', 'certs', 'settings', 'list-event']) {
      await p.evaluate(h => { location.hash = h; }, '#/' + r); await p.waitForTimeout(300);
      const html = await p.content();
      if (html.includes(local)) seen.push(r);
      if (r === 'receipts') {
        const panel = await p.locator('.panel h2').allTextContents();
        if (live) assert.ok(panel.includes('Forwarding address'), 'live: Receipts has the forwarding panel');
        else { assert.ok(panel.includes('Email import') && !panel.includes('Forwarding address'), 'not live: "Email import" panel'); assert.match(await p.textContent('#main'), /Coming soon/); }
      }
    }
    if (live) assert.deepEqual(seen, ['receipts'], 'live: only Receipts shows the address');
    else assert.deepEqual(seen, [], 'not live: no page shows the address');
    const trips = await p.evaluate(() => (JSON.parse(localStorage.getItem('hoggy.v1') || '{}').trips || []));
    assert.equal(trips.length, 1); assert.match(trips[0].tag || '', /^[a-z0-9]{3,12}$/, 'the planned trip has a tag');
    assert.deepEqual(errors, [], 'no console errors');
    console.log(`mail ${live ? 'live' : 'not live'}: pages with the address: ${seen.length ? seen.join(', ') : 'none'}; trip tag ${trips[0].tag}`);
    await ctx.close();
  } finally { S.srv.kill(); }
}

(async () => {
  const browser = await chromium.launch();
  try { await run(browser, false); await run(browser, true); console.log('mail-hidden: pass'); }
  catch (e) { console.error(e); process.exitCode = 1; }
  finally { await browser.close(); }
})();
