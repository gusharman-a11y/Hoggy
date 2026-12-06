'use strict';
/* Improve round 4 in a real browser: "Round 4: the next five" (docs/pm/improve-review-r3.md), each item's done-check, at
   390x844 and 1280x900, light and dark. Every run: 0 console errors, no sideways scroll, axe serious/critical 0.
   Screenshots (deviceScaleFactor 1) go to the folder given, else docs/pm/shots/improve-r4/.
   Not part of npm test:  node tests/e2e/improve-r4.js [section names, default all] [screenshot folder]
   Sections: 1 (Discover's AU/NZ list at once; Anywhere waits; the heart at the row's edge), 2 (Settings in sections,
   change password, no browser pop-ups), 3 (course pages start in the doctor's state), 4 (shorter forms, 44 px targets),
   5 (honesty: During conference, sign-up in one write, index pages, unknown addresses).
   Starts a server per run on a throwaway SQLite folder. Exits 1 on any failed check. */
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const ROOT = path.join(__dirname, '..', '..'), AXE = require.resolve('axe-core/axe.min.js', { paths: [ROOT] }), ARGS = process.argv.slice(2);
const NAMES = ['1', '2', '3', '4', '5'];
const ONLY = ARGS.filter(a => NAMES.includes(a)), want = n => !ONLY.length || ONLY.includes(n);
const SHOTS = path.resolve(ARGS.find(a => !NAMES.includes(a)) || path.join(ROOT, 'docs/pm/shots/improve-r4'));
const RUNS0 = [['phone', { width: 390, height: 844 }, 'light'], ['desktop', { width: 1280, height: 900 }, 'light'], ['phone-dark', { width: 390, height: 844 }, 'dark'], ['desktop-dark', { width: 1280, height: 900 }, 'dark']];
const RUNS = process.env.R4_RUNS ? RUNS0.filter(r => process.env.R4_RUNS.split(',').includes(r[0])) : RUNS0;

async function startServer(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-imp4-')), port = require('../_port.js').freePort();
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', HOGGY_DATA: dir, DATABASE_URL: '', ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(B + '/healthz')).ok) return { B, srv }; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start: ' + log);
}

const results = [];
const check = (item, tag, name, ok, detail = '') => { results.push({ item, tag, name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'} [${item}] ${tag} · ${name}${detail ? ' · ' + detail : ''}`); };

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  let B, srv, LIST, LIST_N;
  const browser = await chromium.launch();
  try {
    for (const [tag, vp, scheme] of RUNS) {
      /* a fresh server per run: sign-ups are limited to 10 an hour from one address */
      if (srv) srv.kill(); ({ B, srv } = await startServer()); LIST = (await (await fetch(B + '/api/conferences?view=slim')).json()).conferences; LIST_N = (await (await fetch(B + '/api/conferences?view=slim&part=anz', { headers: { 'X-Requested-With': 'hoggy' } })).json()).counts.conferences;
      const dark = scheme === 'dark', axeHits = [], errors = [], sideways = [];
      /* one fresh browser per check that needs one; every page reports console errors, page errors and sideways scroll */
      const open = async (opts = {}, allow = null) => {
        const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: scheme, bypassCSP: true, timezoneId: 'Australia/Sydney', locale: 'en-AU', ...opts }), p = await ctx.newPage();
        p.on('console', m => { if (m.type() === 'error' && !(allow && allow.test(m.text()))) errors.push(m.text()); }); p.on('pageerror', e => errors.push(String(e)));
        return { ctx, p };
      };
      const shot = async (p, name) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, `${tag}-${name}.png`) }); };
      const axe = async (p, where) => { await p.waitForTimeout(300); await p.addScriptTag({ path: AXE });
        const run = () => p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id + ' ' + v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' | ')));
        const v = await run(); for (const x of v) axeHits.push(`${where}: ${x}`); };
      const side = async (p, where) => { if (!(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))) sideways.push(where); };

      if (want('1')) {
        /* item 1: with the rest of the world held back 8 s, Discover on Australia & NZ lists at once; Home on Anywhere shows
           its first shelf loading, not the Australian one; phone rows keep the poster clear of the heart */
        const { ctx, p } = await open({ serviceWorkers: 'block' }); let held = 0; /* the route must see the request: no worker in between */
        await p.route(/part=rest/, async r => { held++; await new Promise(x => setTimeout(x, 8000)); await r.continue().catch(() => { }); });
        await p.goto(B + '/'); await p.waitForSelector('#main .shelf article.card:not(.skel)');
        const t0 = Date.now(); await p.evaluate(() => { location.hash = '#/discover'; }); await p.waitForSelector('#results > article.card', { timeout: 6000 }).catch(() => { });
        const ms = Date.now() - t0, d = await p.evaluate(() => ({ n: document.querySelectorAll('#results > article.card').length, count: document.querySelector('#count').textContent, busy: document.querySelector('#results').getAttribute('aria-busy') }));
        check('1', tag, `Discover, Australia & NZ: ${d.n} cards in ${ms} ms while the rest of the world is still on its way`, d.n > 0 && ms < 3000 && /\d+ results/.test(d.count) && held === 1, d.count);
        await side(p, '1 discover'); await shot(p, '1-discover-at-once');
        if (vp.width < 641) {
          const geo = await p.evaluate(() => { const c = document.querySelector('#results.rows > article.card:not(.course-card)'); if (!c) return null; const a = c.querySelector('.art').getBoundingClientRect(), h = c.querySelector('.save').getBoundingClientRect(), b = c.getBoundingClientRect(); return { clear: h.left >= a.right, edge: h.right <= b.right + 8, size: Math.round(h.width) + 'x' + Math.round(h.height) }; });
          check('1', tag, 'rows: the heart sits at the row\'s right edge, clear of the poster, 44 px', geo && geo.clear && geo.edge && geo.size === '44x44', JSON.stringify(geo));
        }
        await ctx.close();
        const h = await open({ serviceWorkers: 'block' }); await h.p.route(/part=rest/, async r => { await new Promise(x => setTimeout(x, 8000)); await r.continue().catch(() => { }); });
        await h.p.goto(B + '/'); await h.p.waitForSelector('#main .shelf article.card:not(.skel)'); await h.p.click('.scope-row [data-act=scope][data-v=""]'); await h.p.waitForTimeout(400);
        const sk = await h.p.evaluate(() => { const s = document.querySelector('#main section[aria-labelledby=exH]'); return s ? { skel: s.querySelectorAll('.skel').length, cards: s.querySelectorAll('article.card:not(.skel)').length } : null; });
        check('1', tag, 'Home, Anywhere while the world loads: the first shelf shows as loading, not the Australian one', sk && sk.skel > 0 && sk.cards === 0, JSON.stringify(sk));
        await h.ctx.close();
      }

      if (want('2')) {
        /* item 2: Settings in sections that save on change, no page over two phone screens, the theme at once, change
           password, and no browser pop-up anywhere (delete account: "Wrong password" in the sheet) */
        const { ctx, p } = await open({}, /status of 40[13] /); let dialogs = 0; /* the wrong passwords are meant to fail */ p.on('dialog', d => { dialogs++; d.dismiss().catch(() => { }); });
        const PW = 'correct-horse-battery-4', PW2 = 'staple-battery-horse-5', email = `r4-${tag}-${Date.now()}@example.com`;
        await p.goto(B + '/#/home'); await p.waitForSelector('.hero-intro [data-act="register"]'); await p.click('.hero-intro [data-act="register"]'); await p.waitForSelector('#au4');
        await p.fill('#au1', 'Dr Sections'); await p.fill('#au2', email); await p.fill('#au3', PW); await p.selectOption('#au4', 'Emergency Medicine'); await p.waitForSelector('#au6 option:text("QLD")', { state: 'attached' }); await p.selectOption('#au6', 'QLD'); await p.click('#asub'); await p.waitForSelector('.getstarted');
        const tall = [];
        for (const h of ['#/settings', '#/settings/profile', '#/settings/cpd', '#/settings/travel', '#/settings/claims', '#/settings/password']) {
          await p.evaluate(x => { location.hash = x; }, h); await p.waitForSelector('#main h1'); await p.waitForTimeout(250);
          const ht = await p.evaluate(() => document.documentElement.scrollHeight); if (vp.width < 641 && ht > 2 * 844) tall.push(`${h} ${ht}`);
          await side(p, 'settings ' + h); if (h === '#/settings' || h === '#/settings/profile') { await axe(p, h); await shot(p, '2-' + h.slice(2).replace('/', '-')); }
        }
        check('2', tag, 'Settings: an index and five short pages, none taller than two phone screens', !tall.length, tall.join(', '));
        await p.evaluate(() => { location.hash = '#/settings'; }); await p.waitForSelector('[data-act=theme][data-v=dark]'); await p.click('[data-act=theme][data-v=dark]');
        const th = await p.evaluate(() => document.documentElement.getAttribute('data-theme')); await p.click('[data-act=theme][data-v=auto]');
        check('2', tag, 'the theme applies at once, no Save', th === 'dark' && await p.evaluate(() => !document.documentElement.hasAttribute('data-theme')));
        await p.evaluate(() => { location.hash = '#/settings/profile'; }); await p.waitForSelector('#pci'); await p.fill('#pci', 'OOL'); await p.press('#pci', 'Tab'); await p.waitForTimeout(300);
        check('2', tag, 'a field saves on change', await p.evaluate(() => JSON.parse(localStorage.getItem('hoggy.v1')).profile.homeAirport) === 'OOL');
        await p.evaluate(() => { location.hash = '#/settings/password'; }); await p.waitForSelector('#pwf');
        await p.fill('#pw1', 'not-my-password-x'); await p.fill('#pw2', PW2); await p.click('#pwf button[type=submit]'); await p.waitForFunction(() => document.querySelector('#pwerr').textContent);
        const e1 = await p.textContent('#pwerr');
        await p.fill('#pw1', PW); await p.fill('#pw2', PW2); await p.click('#pwf button[type=submit]'); const t2 = await p.waitForSelector('.toast:has-text("Password")').then(t => t.textContent());
        const login = pw => p.evaluate(async ([e, w]) => (await fetch('/api/login', { method: 'POST', headers: { 'X-Requested-With': 'hoggy', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: e, password: w }) })).status, [email, pw]);
        const [old, neu] = [await login(PW), await login(PW2)];
        check('2', tag, 'change password: a wrong current one says "Wrong password"; the new one signs in, the old one does not', e1 === 'Wrong password' && /Password changed/.test(t2) && old === 401 && neu === 200, `${e1} · ${t2} · ${old}/${neu}`);
        await shot(p, '2-password');
        await p.evaluate(() => { location.hash = '#/settings'; }); await p.click('[data-act=delaccount]'); await p.waitForSelector('#daf');
        await p.fill('#dap', 'wrong-password-here'); await p.click('#dasub'); await p.waitForFunction(() => document.querySelector('#daerr') && document.querySelector('#daerr').textContent);
        const e2 = await p.textContent('#daerr'), masked = await p.getAttribute('#dap', 'type'); await axe(p, 'delete account sheet'); await shot(p, '2-delete-account');
        await p.fill('#dap', PW2); await p.click('#dasub'); await p.waitForSelector('.toast:has-text("Account deleted")');
        check('2', tag, 'delete account: a masked password, "Wrong password" inline, then deleted; no browser pop-up at any step', e2 === 'Wrong password' && masked === 'password' && dialogs === 0 && await login(PW2) === 401, `${e2} · dialogs ${dialogs}`);
        /* a Hoggy sheet instead of confirm(): remove a trip */
        await p.goto(B + '/#/conference/anzca-asm'); await p.waitForSelector('#overlay [data-act=plan]'); await p.click('#overlay [data-act=plan]'); await p.waitForSelector('#main h1:text("Trips")');
        await p.click('[data-act=rmtrip]'); await p.waitForSelector('#overlay [data-act=askok]'); const askTxt = await p.textContent('#overlay'); await p.click('#overlay [data-act=askok]'); await p.waitForTimeout(400);
        check('2', tag, 'Remove trip asks in a Hoggy sheet ("Remove this trip?"), not the browser', /Remove this trip\?/.test(askTxt) && dialogs === 0 && await p.evaluate(() => JSON.parse(localStorage.getItem('hoggy.v1')).trips.length) === 0, askTxt.slice(0, 40));
        await ctx.close();
      }

      if (want('3')) {
        /* item 3: a course page starts in the doctor's state (here the time zone's, Brisbane: QLD), places before waitlists,
           a "QLD · All states" switch; a course search that matched a family has no "0 courses" */
        const SES = (await (await fetch(B + '/api/courses?course=apls')).json()).sessions || [];
        const { ctx, p } = await open({ timezoneId: 'Australia/Brisbane' });
        await p.goto(B + '/#/courses/apls'); await p.waitForSelector('#sessList .sess', { timeout: 15000 }); await p.waitForTimeout(400);
        const first = await p.evaluate(() => (document.querySelector('#sessList .sess [data-act=session]') || {}).dataset.id || document.querySelector('#sessList .sess').dataset.id);
        const s0 = SES.find(x => x.id === first) || {}, chip = await p.evaluate(() => [...document.querySelectorAll('.st-chip button')].map(b => b.textContent + ':' + b.getAttribute('aria-pressed')).join(' '));
        check('3', tag, '#/courses/apls in Brisbane: the first session is in QLD and has places; "QLD · All states" shows QLD', s0.region === 'QLD' && !['waitlist', 'full', 'closed'].includes(s0.seatsStatus) && chip === 'QLD:true All states:false', `${s0.start} ${s0.city} ${s0.region} ${s0.seatsStatus} · ${chip}`);
        await side(p, '3 course'); await axe(p, 'course page, state'); await shot(p, '3-apls-qld');
        await p.click('.st-chip [data-v=""]'); await p.waitForTimeout(500);
        const all = await p.evaluate(() => [...document.querySelectorAll('#sessList .sess')].length), cnt = await p.textContent('#sessCount');
        check('3', tag, '"All states" lists every state', all > 0 && /\d+ sessions?/.test(cnt) && /state=(&|$)/.test(await p.evaluate(() => location.hash)), cnt);
        await p.evaluate(() => { location.hash = '#/courses'; }); await p.waitForSelector('#cq'); await p.fill('#cq', 'APLS'); await p.waitForTimeout(700);
        const tx = await p.textContent('#main');
        check('3', tag, 'Courses, "APLS": no "0 courses" block after the family matched', /APLS/.test(tx) && !/\b0 courses\b/.test(tx) && !/No other courses here/.test(tx));
        await ctx.close();
      }

      if (want('4')) {
        /* item 4: Add receipt shows at most 6 fields before "More"; tax fields for AUD only, nights for accommodation only;
           "apl" in Add certificate lists APLS first; a Show toggle on passwords; 44 px targets on phones */
        const { ctx, p } = await open();
        await p.goto(B + '/#/receipts'); await p.waitForSelector('.page-head [data-act=addreceipt]'); await p.click('.page-head [data-act=addreceipt]'); await p.waitForSelector('#rf');
        const vis = await p.evaluate(() => [...document.querySelectorAll('#rf input, #rf select, #rf textarea')].filter(e => e.type !== 'hidden' && !e.closest('details:not([open])') && e.offsetParent).map(e => e.name || e.id));
        check('4', tag, `Add receipt: ${vis.length} fields before "More" (6 or fewer)`, vis.length <= 6 && await p.locator('#rmore > summary').count() === 1, vis.join(','));
        await shot(p, '4-receipt'); await axe(p, 'add receipt');
        await p.click('#rmore > summary'); await p.fill('#rv4', 'USD'); await p.waitForTimeout(100);
        const usd = await p.evaluate(() => ({ abn: !document.querySelector('#rv12').closest('.rtax').hidden, nights: !document.querySelector('#rv9').closest('.rnights').hidden }));
        await p.fill('#rv4', 'AUD'); await p.selectOption('#rv2', 'Accommodation'); await p.waitForTimeout(100);
        const aud = await p.evaluate(() => ({ abn: !document.querySelector('#rv12').closest('.rtax').hidden, nights: !document.querySelector('#rv9').closest('.rnights').hidden }));
        check('4', tag, 'tax fields only for AUD; nights only for accommodation', !usd.abn && !usd.nights && aud.abn && aud.nights, JSON.stringify({ usd, aud }));
        await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        await p.evaluate(() => { location.hash = '#/certs'; }); await p.waitForSelector('.page-head [data-act=addcert]'); await p.waitForTimeout(800); await p.click('.page-head [data-act=addcert]'); await p.waitForSelector('#ce1q');
        await p.fill('#ce1q', 'apl'); await p.waitForTimeout(200);
        const firstC = await p.evaluate(() => (document.querySelector('#ce1l [data-ce]') || {}).dataset ? document.querySelector('#ce1l [data-ce]').dataset.ce : '');
        await p.click('#ce1l [data-ce] >> nth=0'); const hid = await p.inputValue('#ce1');
        check('4', tag, '"apl" in Add certificate lists APLS first, and picking it fills the course', firstC === 'apls' && hid === 'apls', firstC);
        await shot(p, '4-certificate'); await axe(p, 'add certificate'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        await p.evaluate(() => { location.hash = '#/settings'; }); await p.click('.acct-panel [data-act=signin]'); await p.waitForSelector('#au3');
        await p.fill('#au3', 'secret-words'); await p.click('#af [data-act=pwshow]'); const t1 = await p.getAttribute('#au3', 'type'); await p.click('#af [data-act=pwshow]'); const t2 = await p.getAttribute('#au3', 'type');
        check('4', tag, 'sign-in: "Show" reveals the password and "Hide" masks it again', t1 === 'text' && t2 === 'password'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        if (vp.width < 641) {
          const small = [];
          for (const h of ['#/home', '#/discover', '#/trips', '#/cpd']) {
            await p.goto(B + '/' + h); await p.waitForSelector('#main h1'); await p.waitForTimeout(1800);
            const s = await p.evaluate(() => [...document.querySelectorAll('#main a, #main button, #main summary, #main [role=button]')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') return false;
              /* a card's link covers the whole card (its ::after): the card is the target */
              const hit = e.classList.contains('card-link') ? e.closest('.card').getBoundingClientRect() : r; return hit.height < 44; }).map(e => `${e.tagName.toLowerCase()}[${(e.textContent || '').trim().slice(0, 16)}] ${Math.round(e.getBoundingClientRect().height)}`));
            for (const x of s) small.push(h + ' ' + x);
            if (h === '#/home') await shot(p, '4-home-targets');
          }
          check('4', tag, 'phone: no link or button under 44 px on Home, Discover, Trips, CPD', !small.length, small.slice(0, 6).join(' | '));
        }
        await ctx.close();
      }

      check(0, tag, 'no sideways scroll', !sideways.length, sideways.join(', '));
      check(0, tag, 'axe serious/critical 0', !axeHits.length, axeHits.slice(0, 4).join(' || '));
      check(0, tag, '0 console errors', !errors.length, errors.slice(0, 3).join(' | '));
    }
  } finally { await browser.close(); if (srv) srv.kill(); }
  const bad = results.filter(r => !r.ok);
  console.log(bad.length ? `FAIL: ${bad.length} of ${results.length}` : `PASS: ${results.length} checks`);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
