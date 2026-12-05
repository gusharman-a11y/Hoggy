'use strict';
/* Improve round 1 (docs/pm/improve-backlog.md items 1 to 5) in a real browser, at 390x844 and 1280x900: each item's
   done-check, 0 console errors, no sideways scroll, screenshots in docs/pm/shots/improve-r1/ (deviceScaleFactor 1).
   Not part of npm test:  node tests/e2e/improve-r1.js [item numbers, default all] [screenshot folder]
   Items: 1 to 5 (round 1), 6 = round 1b (page errors over cold loads, the instant sheet, New Zealand, Back extras).
   A folder argument gets the screenshots; without one they go to docs/pm/shots/improve-r1/.
   Starts its own server on a throwaway SQLite folder. Exits 1 on any failed check. */
/* routes are set on the browser context with service-worker network events on, so held and failed requests reach the
   requests Hoggy's service worker makes (itinerary slice 7, review r14 fix 4); page.route cannot see those */
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const ROOT = path.join(__dirname, '..', '..'), ARGS = process.argv.slice(2);
const SHOTS = path.resolve(ARGS.find(a => !/^\d+$/.test(a)) || path.join(ROOT, 'docs/pm/shots/improve-r1'));
const ITEMS = ARGS.filter(a => /^\d+$/.test(a)).map(Number);
const want = n => !ITEMS.length || ITEMS.includes(n);
const SIZES = [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 900 }]];

async function startServer(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-imp-')), port = require('../_port.js').freePort();
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', HOGGY_DATA: dir, DATABASE_URL: '', ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(B + '/healthz')).ok) return { B, srv, dir }; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start: ' + log);
}

const results = [];
const check = (item, tag, name, ok, detail = '') => { results.push({ item, tag, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} [${item}] ${tag} · ${name}${detail ? ' · ' + detail : ''}`); };
const shot = async (p, name) => { await p.waitForTimeout(700); return p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }); };
const noSideScroll = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
async function search(p, q) { await p.fill('#q', q); await p.waitForTimeout(350); return p.evaluate(() => ({ count: document.querySelector('#count').textContent, cards: [...document.querySelectorAll('#results > article.card:not(.course-card)')].slice(0, 12).map(c => c.getAttribute('data-id') || c.dataset.id || '') })); }

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { B, srv } = await startServer();
  const browser = await chromium.launch();
  try {
    for (const [tag, vp] of SIZES) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Australia/Sydney', locale: 'en-AU' }), p = await ctx.newPage();
      const errors = []; p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push(String(e)));
      await p.goto(B + '/#/home'); await p.waitForSelector('#main h1');

      if (want(1)) {
        await p.evaluate(() => { location.hash = '#/discover'; }); await p.waitForSelector('#results .card');
        let r = await search(p, 'APLS Brisbane');
        await p.waitForSelector('#results [data-id="apls"]', { timeout: 10000 }).catch(() => { }); r = await search(p, 'APLS Brisbane'); /* the course catalogue may answer after the list */
        check(1, tag, '"APLS Brisbane" shows the APLS course', await p.locator('#results [data-id="apls"]').count() > 0, r.count); await shot(p, `${tag}-1-search-apls-brisbane`);
        r = await search(p, 'emergency sydney');
        check(1, tag, '"emergency sydney" shows SWAN 2027 first', r.cards[0] === 'swan-trauma-conference-2027', r.count + ' ' + r.cards[0]); await shot(p, `${tag}-1-search-emergency-sydney`);
        r = await search(p, 'RANZCOG ASM');
        check(1, tag, '"RANZCOG ASM" shows both meetings', ['ranzcog-asm', 'ranzcog-aotearoa-nz-asm-2027'].every(id => r.cards.includes(id)), r.count);
        r = await search(p, 'ASM');
        check(1, tag, '"ASM" lists ASMs', /results/.test(r.count) && r.cards.length >= 10, r.count); await shot(p, `${tag}-1-search-asm`);
        r = await search(p, 'cardiolgy');
        check(1, tag, '"cardiolgy" finds Cardiology', r.cards.length > 0, r.count); await shot(p, `${tag}-1-search-cardiolgy`);
        r = await search(p, 'cardiology Atlantis 2027');
        const qn = await p.textContent('#qnote');
        check(1, tag, 'no exact match: says so and shows the rest', qn === 'No exact match. Showing: cardiology 2027' && r.cards.length > 0, qn + ' · ' + r.count); await shot(p, `${tag}-1-search-fallback`);
        await search(p, '');
      }

      if (want(2)) {
        const LINT = /\bfeeds?\b|\brows?\b|\barlo\b|check before|not yet listed|see cpdby|\btemplate\b/i;
        await p.evaluate(() => { location.hash = '#/courses/apls'; }); await p.waitForSelector('.kfacts');
        const fee = await p.evaluate(() => { const f = [...document.querySelectorAll('.kfacts .fact')].find(x => x.querySelector('.k').textContent === 'Fees'); return f ? f.querySelector('.v').textContent + ' · ' + (f.querySelector('.note') || { textContent: '' }).textContent : ''; });
        check(2, tag, 'APLS Fees: "Doctors $3,300 · apls.org.au ↗" and nothing else', fee === 'Doctors $3,300 · apls.org.au ↗', fee);
        await p.waitForSelector('#sessList .sess, #sessList .li', { timeout: 10000 }).catch(() => {});
        const t1 = await p.textContent('#main');
        check(2, tag, 'APLS page: no curator note', !LINT.test(t1), (t1.match(LINT) || [''])[0]);
        await p.locator('.kfacts').scrollIntoViewIfNeeded(); await shot(p, `${tag}-2-course-apls-fees`);
        await p.click('#sessList [data-act=session] >> nth=0').catch(() => {}); await p.waitForTimeout(400);
        const t2 = await p.evaluate(() => document.querySelector('#overlay').textContent);
        check(2, tag, 'APLS session sheet: no curator note', !LINT.test(t2) && !/lowest advertised offer/.test(t2), (t2.match(LINT) || [''])[0]);
        await p.keyboard.press('Escape');
        await p.evaluate(() => { location.hash = '#/courses'; }); await p.waitForSelector('#cq'); await p.waitForTimeout(300);
        const t3 = await p.textContent('#main');
        check(2, tag, 'courses list: no footer note, no recognition quote', !LINT.test(t3) && !/“/.test(t3), (t3.match(LINT) || [''])[0]);
        await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await shot(p, `${tag}-2-courses-foot`);
      }

      if (want(3)) {
        /* the shell first: hold the list back 1.5 s and look at the page meanwhile */
        const p3 = await ctx.newPage(), lists = [];
        p3.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p3.on('pageerror', e => errors.push(String(e)));
        p3.on('request', q => { if (/\/api\/conferences|data\/conferences\.js/.test(q.url())) lists.push(q.url()); });
        const hold3 = async r => { await new Promise(x => setTimeout(x, 1500)); await r.continue(); }; await ctx.route('**/api/conferences?view=slim*', hold3);
        await p3.goto(B + '/#/home'); await p3.waitForSelector('#main h1');
        const skel = await p3.locator('#main .card.skel').count();
        check(3, tag, 'Home draws its title and skeleton shelves before the list arrives', skel > 0 && await p3.locator('#hq').count() === 1, skel + ' placeholders');
        await shot(p3, `${tag}-3-home-skeleton`);
        await p3.waitForSelector('#main .shelf article.card:not(.skel)', { timeout: 15000 }); await shot(p3, `${tag}-3-home-loaded`); await ctx.unroute('**/api/conferences?view=slim*', hold3);
        await p3.waitForTimeout(1500);
        check(3, tag, 'the conference list is requested once (Home: the AU/NZ part only, since r3 item 1)', lists.filter(u => /view=slim&part=anz|view=slim$|data\/conferences\.js/.test(u)).length === 1 && lists.filter(u => /part=rest/.test(u)).length <= 1, lists.join(' '));
        /* a conference page fetches its full row: dates quote and source */
        await p3.evaluate(() => { location.hash = '#/discover'; }); await p3.waitForSelector('#results article.card');
        await p3.fill('#q', 'emergency sydney'); await p3.waitForTimeout(400);
        await p3.click('#results article.card[data-id="swan-trauma-conference-2027"] .card-link'); await p3.waitForSelector('#overlay .dt');
        await p3.waitForFunction(() => /“.+”/.test(document.querySelector('#overlay').textContent), null, { timeout: 8000 }).catch(() => { }); /* the sheet draws at once and fills in when the row arrives (F3) */
        const sheet = await p3.textContent('#overlay');
        check(3, tag, 'conference page has the full row (quote, blurb)', /“.+”/.test(sheet) && lists.some(u => /ids=swan-trauma-conference-2027/.test(u)), sheet.slice(0, 0));
        await p3.click('#overlay [data-act=plan]'); await p3.waitForTimeout(500);
        await p3.reload(); await p3.waitForSelector('#main h1'); await p3.evaluate(() => { location.hash = '#/trips'; }); await p3.waitForTimeout(2500);
        const kept = await p3.evaluate(() => JSON.parse(localStorage.getItem('hoggy.v1')).trips.map(t => t.confId));
        check(3, tag, 'a planned trip survives a reload (not dropped before the list arrives)', kept.includes('swan-trauma-conference-2027') && /SWAN/.test(await p3.textContent('#main')), kept.join(','));
        await p3.close();
        /* no API: the bundled list, loaded only then */
        const p4 = await ctx.newPage(); p4.on('pageerror', e => errors.push(String(e)));
        const down4 = r => r.abort(); await ctx.route('**/api/conferences?view=slim*', down4);
        await p4.goto(B + '/#/discover'); await p4.waitForSelector('#results article.card:not(.skel)', { timeout: 30000 });
        check(3, tag, 'API down: the bundled list is used', await p4.locator('#results article.card').count() > 0);
        await p4.close(); await ctx.unroute('**/api/conferences?view=slim*', down4);
      }

      if (want(4)) {
        const L = (await (await fetch(B + '/api/conferences?view=slim')).json()).conferences, by = new Map(L.map(c => [c.id, c]));
        const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }), todays = L.filter(c => c.end >= day && c.listing !== 'course' && (!c.lang || c.lang === 'en')).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 12).map(c => c.id);
        const anz = ids => ids.every(id => by.get(id) && ['AU', 'NZ'].includes(by.get(id).countryCode));
        const ids = (pg, sel) => pg.evaluate(s => [...document.querySelectorAll(s)].map(e => e.dataset.id), sel);
        const ctx4 = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Australia/Sydney', locale: 'en-AU' }); /* a fresh browser */
        const p4 = await ctx4.newPage(); p4.on('pageerror', e => errors.push(String(e)));
        await p4.goto(B + '/#/home'); await p4.waitForSelector('#main .shelf article.card:not(.skel)');
        let first = await ids(p4, '#main .shelf-sec:first-of-type .shelf > article.card, #main section[aria-labelledby=exH] .shelf > article.card');
        await p4.evaluate(() => document.querySelector('.scope-row').scrollIntoView()); await shot(p4, `${tag}-4-home-anz-shelf`);
        check(4, tag, 'Home, AU time zone: every card in the first shelf is AU or NZ', first.length >= 4 && anz(first), first.map(id => by.get(id).countryCode).join(','));
        await shot(p4, `${tag}-4-home-anz`);
        await p4.evaluate(() => { location.hash = '#/discover'; }); await p4.waitForSelector('#results > article.card');
        let d = await ids(p4, '#results > article.card');
        check(4, tag, 'Discover: the first 12 cards are AU or NZ', d.length >= 12 && anz(d.slice(0, 12)), d.slice(0, 12).map(id => by.get(id).countryCode).join(','));
        await p4.evaluate(() => document.querySelector('#resH').scrollIntoView()); await shot(p4, `${tag}-4-discover-anz`);
        await p4.click('#scopeRow [data-v=""]'); await p4.waitForTimeout(300); d = await ids(p4, '#results > article.card');
        check(4, tag, 'Discover "Anywhere" restores the date-ordered list (conferences, English or not stated: r2 items 8 and 19)', JSON.stringify(d.slice(0, 12)) === JSON.stringify(todays), d.slice(0, 4).join(','));
        await p4.evaluate(() => document.querySelector('#resH').scrollIntoView()); await shot(p4, `${tag}-4-discover-anywhere`);
        await p4.evaluate(() => { location.hash = '#/home'; }); await p4.waitForSelector('#main .shelf article.card');
        first = await ids(p4, '#main section[aria-labelledby=exH] .shelf > article.card');
        check(4, tag, 'Home "Anywhere" (remembered): the world again', first.some(id => !['AU', 'NZ'].includes(by.get(id).countryCode)), first.map(id => by.get(id).countryCode).join(','));
        await ctx4.close();
        /* a London time zone opens on Anywhere */
        const ctxL = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Europe/London' }), pl = await ctxL.newPage();
        await pl.goto(B + '/#/home'); await pl.waitForSelector('#main .shelf article.card:not(.skel)');
        check(4, tag, 'signed out in London: Anywhere by default', await pl.getAttribute('.scope [data-v=""]', 'aria-pressed') === 'true');
        await ctxL.close();
        /* signed in: Emergency Medicine, Queensland */
        const ctxS = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Australia/Brisbane' }), ps = await ctxS.newPage(); ps.on('pageerror', e => errors.push(String(e)));
        await ps.goto(B + '/#/home'); await ps.waitForSelector('#main h1');
        await ps.evaluate(async email => {
          await fetch('/api/register', { method: 'POST', headers: { 'X-Requested-With': 'hoggy', 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'correct-horse-battery-1', name: 'Dr Test' }) });
          const k = 'hoggy.v1', st = JSON.parse(localStorage.getItem(k) || '{}'); st.profile = { ...(st.profile || {}), specialty: 'Emergency Medicine', country: 'Australia', region: 'QLD', city: 'Brisbane', homeAirport: 'BNE' }; st.onboard = { at: Date.now() }; localStorage.setItem(k, JSON.stringify(st));
        }, `em-${tag}-${Date.now()}@example.com`);
        await ps.reload(); await ps.waitForSelector('#main .shelf article.card:not(.skel)'); await ps.waitForTimeout(3000);
        const shelves = await ps.evaluate(() => [...document.querySelectorAll('#main .shelf-sec')].map(s => ({ h: (s.querySelector('h2') || {}).textContent || '', ids: [...s.querySelectorAll('.shelf > article.card:not(.course-card)')].map(e => e.dataset.id) })));
        const em = shelves.filter(x => /Coming up in|Make a trip of it|school holidays/.test(x.h));
        const off = [].concat(...em.map(x => x.ids)).filter(id => by.get(id) && by.get(id).specialty !== 'Emergency Medicine');
        check(4, tag, 'signed-in EM doctor: Home shelves are Emergency Medicine', em.length >= 1 && off.length === 0, em.map(x => x.h + ' ' + x.ids.length).join(' | ') + (off.length ? ' off: ' + off.join(',') : ''));
        const comingUp = (shelves.find(x => /Coming up in/.test(x.h)) || { ids: [] }).ids;
        check(4, tag, 'signed-in EM doctor: "Coming up in Emergency Medicine" is AU/NZ', comingUp.length > 0 && anz(comingUp), comingUp.map(id => by.get(id).countryCode).join(','));
        await ps.evaluate(() => (document.querySelector('.scope-row') || document.body).scrollIntoView()); await shot(ps, `${tag}-4-home-signed-in-em`);
        await ps.evaluate(() => { location.hash = '#/cpd'; }); await ps.waitForTimeout(800);
        const cpd = await ids(ps, '.panel .li[data-act=open]');
        check(4, tag, 'CPD "Upcoming CPD": Emergency Medicine, AU/NZ', cpd.length > 0 && cpd.every(id => by.get(id).specialty === 'Emergency Medicine') && anz(cpd), cpd.join(','));
        await ctxS.close();
      }

      if (want(5)) {
        const ctx5 = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Australia/Sydney', locale: 'en-AU' }), p5 = await ctx5.newPage();
        p5.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p5.on('pageerror', e => errors.push(String(e)));
        const st = () => p5.evaluate(() => ({ hash: location.hash, q: (document.querySelector('#q') || {}).value, y: Math.round(window.scrollY), open: !document.querySelector('#overlay').hidden, title: (document.querySelector('#overlay h2') || {}).textContent || '' }));
        await p5.goto(B + '/#/home'); await p5.waitForSelector('#main .shelf article.card:not(.skel)');
        await p5.click('#nav a[href="#/discover"]'); await p5.waitForSelector('#results > article.card');
        await p5.fill('#q', 'ANZCA Annual'); await p5.waitForTimeout(400);
        const before = await st();
        check(5, tag, 'the search is in the address', before.hash === '#/discover?q=ANZCA%20Annual', before.hash);
        await p5.click('#results > article.card[data-id="anzca-asm"] .card-link'); await p5.waitForSelector('#overlay .dt');
        let s1 = await st();
        check(5, tag, 'opening a conference changes the address', s1.hash === '#/conference/anzca-asm' && s1.open, s1.hash);
        await shot(p5, `${tag}-5-conference-open`);
        await p5.goBack(); await p5.waitForTimeout(500); s1 = await st();
        check(5, tag, 'Back: Discover, same search, sheet closed', s1.hash === before.hash && s1.q === 'ANZCA Annual' && !s1.open && s1.y === before.y, JSON.stringify(s1));
        await shot(p5, `${tag}-5-back-to-discover`);
        /* scroll position: a long list, scrolled, opened, Back */
        await p5.fill('#q', 'ASM'); await p5.waitForTimeout(400);
        await p5.evaluate(() => window.scrollTo(0, 2400)); await p5.waitForTimeout(300);
        const pick = await p5.evaluate(() => { const c = [...document.querySelectorAll('#results > article.card:not(.course-card)')].find(e => { const r = e.getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight - 60; }); return c && c.dataset.id; });
        const b2 = await st();
        await p5.click(`#results > article.card[data-id="${pick}"] .card-link`); await p5.waitForSelector('#overlay .dt');
        await p5.goBack(); await p5.waitForTimeout(500); const a2 = await st();
        check(5, tag, 'Back: same scroll offset', b2.y > 1000 && a2.y === b2.y && a2.hash === '#/discover?q=ASM' && !a2.open, `${b2.y} -> ${a2.y} ${a2.hash}`);
        /* X closes the same way: Back afterwards leaves Discover (no sheet coming back) */
        await p5.click(`#results > article.card[data-id="${pick}"] .card-link`); await p5.waitForSelector('#overlay .dt');
        await p5.click('#overlay [data-act=close]'); await p5.waitForTimeout(400); const a3 = await st();
        check(5, tag, 'X closes and returns to the same address', !a3.open && a3.hash === '#/discover?q=ASM' && a3.y === b2.y, a3.hash + ' ' + a3.y);
        await p5.goBack(); await p5.waitForTimeout(500); const a4 = await st();
        check(5, tag, 'then Back goes to the page before Discover, not to the closed sheet', !a4.open && /^#\/home/.test(a4.hash), a4.hash);
        /* filters in the address too */
        await p5.goto(B + '/#/discover?q=cardiology&region=Europe'); await p5.waitForSelector('#results > article.card'); await p5.waitForTimeout(300);
        const f = await p5.evaluate(() => ({ q: document.querySelector('#q').value, sub: document.querySelector('#spillSub').textContent }));
        check(5, tag, 'a link with q and region restores both', f.q === 'cardiology' && /Europe/.test(f.sub), JSON.stringify(f));
        /* reload on a conference address opens it; Back then goes to Discover */
        await p5.goto(B + '/#/conference/anzca-asm'); await p5.waitForSelector('#overlay .dt', { timeout: 20000 }); const r1 = await st();
        check(5, tag, 'loading #/conference/anzca-asm opens that conference', r1.open && /ANZCA/.test(r1.title) && r1.hash === '#/conference/anzca-asm', r1.title + ' ' + r1.hash);
        await p5.reload(); await p5.waitForSelector('#overlay .dt', { timeout: 20000 }); const r2 = await st();
        check(5, tag, 'reload keeps it open', r2.open && /ANZCA/.test(r2.title), r2.title);
        await shot(p5, `${tag}-5-reload-conference`);
        await p5.goBack(); await p5.waitForTimeout(500); const r3 = await st();
        check(5, tag, 'Back from a loaded conference: Discover', !r3.open && /^#\/discover/.test(r3.hash), r3.hash);
        check(5, tag, 'no sideways scroll', await p5.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
        await ctx5.close();
      }

      if (want(6)) {
        /* F2: ten cold loads of Home, no page error (the skipped view transition) */
        const errs6 = [];
        for (let i = 0; i < 10; i++) {
          const c6 = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Australia/Sydney' }), q6 = await c6.newPage();
          q6.on('pageerror', e => errs6.push(String(e))); q6.on('console', m => { if (m.type() === 'error') errs6.push(m.text()); });
          await q6.goto(B + '/'); await q6.waitForSelector('#main .shelf article.card:not(.skel)');
          await q6.evaluate(() => { location.hash = '#/discover'; }); await q6.evaluate(() => { location.hash = '#/courses'; }); await q6.waitForTimeout(600);
          await c6.close();
        }
        check(6, tag, 'F2: 10 cold loads of Home (and two quick route changes each): 0 page errors', errs6.length === 0, errs6.slice(0, 2).join(' | '));
        /* F3: the sheet opens at once from the list row while the full row is held 3 s */
        const c3 = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Australia/Sydney' }), q3 = await c3.newPage();
        q3.on('pageerror', e => errors.push(String(e)));
        let hold = 'slow', idsCalls = 0;
        await c3.route('**/api/conferences?ids=*', async r => { idsCalls++; if (hold === 'fail') return r.abort(); await new Promise(x => setTimeout(x, 3000)); await r.continue(); });
        await q3.goto(B + '/#/discover?q=emergency%20sydney'); await q3.waitForSelector('#results > article.card[data-id="swan-trauma-conference-2027"]');
        /* timed in the page: from the tap (pointerdown) to the sheet's title in the DOM */
        await q3.evaluate(() => { window.__t = null; document.addEventListener('pointerdown', () => { window.__t0 = performance.now(); }, { capture: true, once: true }); new MutationObserver((m, o) => { if (document.querySelector('#overlay .dt h2')) { window.__t = performance.now() - window.__t0; o.disconnect(); } }).observe(document.querySelector('#overlay'), { childList: true, subtree: true }); });
        await q3.click('#results > article.card[data-id="swan-trauma-conference-2027"] .card-link'); await q3.waitForSelector('#overlay .dt h2', { timeout: 2000 }); const ms = Math.round(await q3.evaluate(() => window.__t));
        const wait = await q3.textContent('#overlay');
        check(6, tag, 'F3: the sheet is open within 300 ms with the row held 3 s', ms < 300 && /SWAN 2027/.test(wait) && /Loading details/.test(wait) && !/Checked —|“”/.test(wait), ms + ' ms');
        await shot(q3, `${tag}-6-sheet-loading`);
        await q3.waitForFunction(() => /“.+”/.test(document.querySelector('#overlay').textContent), null, { timeout: 8000 });
        check(6, tag, 'F3: the dates quote fills in when the row arrives', true);
        await q3.click('#overlay [data-act=close]'); await q3.waitForTimeout(300);
        hold = 'fail'; await q3.fill('#q', 'ANZCA Annual'); await q3.waitForTimeout(400);
        await q3.click('#results > article.card[data-id="anzca-asm"] .card-link'); await q3.waitForSelector('#overlay .row-fail', { timeout: 5000 });
        const bad = await q3.textContent('#overlay');
        check(6, tag, 'F3: row request fails: "Can\u2019t load details · Try again", no "Checked —", no empty quote', /Can\u2019t load details/.test(bad) && !/Checked —|“”|Checked Invalid/.test(bad), '');
        await shot(q3, `${tag}-6-sheet-failed`);
        hold = 'ok'; await c3.unroute('**/api/conferences?ids=*'); const n0 = idsCalls;
        const req = q3.waitForRequest(u => /\/api\/conferences\?ids=anzca-asm/.test(u.url()), { timeout: 5000 });
        await q3.click('#overlay [data-act=rowretry]'); await req;
        await q3.waitForFunction(() => /“.+”/.test(document.querySelector('#overlay').textContent), null, { timeout: 8000 });
        check(6, tag, 'F3: Try again refetches and fills the page', !(await q3.locator('#overlay .row-fail').count()), String(n0));
        await c3.close();
        /* F8: signed out in Auckland and in Perth */
        const L6 = (await (await fetch(B + '/api/conferences?view=slim')).json()).conferences, cc6 = new Map(L6.map(c => [c.id, c.countryCode]));
        const cA = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Pacific/Auckland' }), qa = await cA.newPage(); qa.on('pageerror', e => errors.push(String(e)));
        await qa.goto(B + '/'); await qa.waitForSelector('#main section[aria-labelledby=exH] .shelf > article.card');
        const firstA = await qa.evaluate(() => [...document.querySelectorAll('#main section[aria-labelledby=exH] .shelf > article.card')].map(e => e.dataset.id));
        const codesA = firstA.map(id => cc6.get(id)), nzN = codesA.filter(c => c === 'NZ').length;
        /* robust to the data moving (r2): how many NZ cards can lead is worked out from today's list, not fixed. One per
           specialty, dated rows with evidence, conferences only, up to 6 (half the shelf) */
        const dayNZ = new Date().toLocaleDateString('en-CA', { timeZone: 'Pacific/Auckland' });
        const leadNZ = Math.min(6, new Set(L6.filter(c => c.countryCode === 'NZ' && c.end >= dayNZ && c.listing !== 'course' && (c.ev === 'confirmed' || c.ev === 'unchecked')).map(c => c.specialty)).size);
        const textA = await qa.textContent('#main');
        check(6, tag, `F8: Auckland, signed out: the first shelf starts with ${leadNZ} NZ rows (all it can have, up to 6); no "NSW" on the page`, codesA.slice(0, leadNZ).every(c => c === 'NZ') && nzN >= leadNZ && codesA.slice(0, nzN).every(c => c === 'NZ') && !/\bNSW\b/.test(textA), codesA.join(','));
        await shot(qa, `${tag}-6-home-auckland`); await cA.close();
        const cP = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Australia/Perth' }), qp = await cP.newPage();
        await qp.goto(B + '/'); await qp.waitForSelector('#main .shelf article.card:not(.skel)'); await qp.waitForTimeout(500);
        const hp = await qp.evaluate(() => [...document.querySelectorAll('#main .shelf-sec h2')].map(h => h.textContent));
        check(6, tag, 'F8: Perth: "Near WA school holidays", never NSW', hp.includes('Near WA school holidays') && !hp.some(h => /NSW/.test(h)), hp.join(' | '));
        await cP.close();
        /* F9 and F10: Back */
        const cB = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Australia/Sydney' }), qb = await cB.newPage(); qb.on('pageerror', e => errors.push(String(e)));
        const sb = () => qb.evaluate(() => ({ hash: location.hash, y: Math.round(scrollY), open: !document.querySelector('#overlay').hidden, len: history.length, filters: document.body.classList.contains('filters-open') }));
        await qb.goto(B + '/'); await qb.waitForSelector('#main .shelf article.card:not(.skel)');
        await qb.evaluate(() => window.scrollTo(0, 480)); await qb.waitForTimeout(300); const y0 = (await sb()).y;
        const cardH = await qb.evaluate(() => { const c = [...document.querySelectorAll('#main .shelf > article.card')].find(e => { const r = e.getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight - 60 && r.left >= 0 && r.right <= innerWidth; }); return c && c.dataset.id; });
        await qb.click(`#main .shelf > article.card[data-id="${cardH}"] .card-link`); await qb.waitForSelector('#overlay .dt');
        await qb.goBack(); await qb.waitForTimeout(500); const a1 = await sb();
        check(6, tag, 'F9a: no hash, Home scrolled, open, Back: scroll held', y0 > 300 && a1.y === y0 && !a1.open && a1.hash === '', `${y0} -> ${a1.y} ${a1.hash}`);
        await qb.evaluate(() => { location.hash = '#/discover'; }); await qb.waitForSelector('#results > article.card');
        await qb.click('#results > article.card:not(.course-card) .card-link'); await qb.waitForSelector('#overlay .dt');
        const l0 = (await sb()).len; await qb.goBack(); await qb.waitForTimeout(400); await qb.goForward(); await qb.waitForSelector('#overlay .dt'); await qb.waitForTimeout(300);
        const f1 = await sb(); await qb.goBack(); await qb.waitForTimeout(400); const f2 = await sb(); await qb.goBack(); await qb.waitForTimeout(500); const f3 = await sb();
        check(6, tag, 'F9b: Back, Forward, Back, Back: one Back per screen, Forward adds no entry', f1.open && f1.len === l0 && !f2.open && /^#\/discover/.test(f2.hash) && f3.hash === '', `len ${l0}/${f1.len} ${f2.hash} -> ${f3.hash}`);
        for (const u of ['#/conference/anzca-asm?x=1', '#/conference/ANZCA-ASM']) {
          await qb.goto(B + '/' + u); await qb.waitForSelector('#overlay .dt', { timeout: 15000 }).catch(() => { });
          const t = await qb.evaluate(() => (document.querySelector('#overlay h2') || {}).textContent || '');
          check(6, tag, `F9d: ${u} opens the conference`, /ANZCA Annual Scientific Meeting/.test(t), t);
        }
        if (tag === 'phone') {
          for (const [what, open] of [['filter sheet', async () => { await qb.click('[data-act="filters"]'); await qb.waitForSelector('body.filters-open'); }], ['search sheet', async () => { await qb.click('[data-act="searchsheet"]'); await qb.waitForSelector('#overlay .ssheet'); }], ['sign-in', async () => { await qb.click('[data-act=signin]:visible >> nth=0'); await qb.waitForSelector('#af'); }]]) {
            await qb.goto(B + '/#/home'); await qb.waitForSelector('#main h1'); await qb.evaluate(() => { location.hash = '#/discover'; }); await qb.waitForSelector('#results > article.card');
            await open(); await qb.goBack(); await qb.waitForTimeout(500); const g1 = await sb();
            await qb.goBack(); await qb.waitForTimeout(500); const g2 = await sb();
            check(6, tag, `F10: ${what}: Back closes it on Discover, a second Back goes to Home`, /^#\/discover/.test(g1.hash) && !g1.open && !g1.filters && /^#\/home/.test(g2.hash), `${g1.hash} open=${g1.open || g1.filters} then ${g2.hash}`);
          }
        }
        await cB.close();
      }

      check(0, tag, 'no sideways scroll', await noSideScroll(p));
      check(0, tag, '0 console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
      await ctx.close();
    }
  } finally { await browser.close(); srv.kill(); }
  const bad = results.filter(r => !r.ok);
  console.log(bad.length ? `FAIL: ${bad.length} of ${results.length}` : `PASS: ${results.length} checks`);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
