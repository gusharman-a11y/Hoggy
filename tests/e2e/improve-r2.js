'use strict';
/* Improve round 2 in a real browser: the r1b follow-ups (N1 to N4) and backlog items 6 to 10 (docs/pm/improve-backlog.md),
   each item's done-check, at 390x844 and 1280x900, light and dark. Every run: 0 console errors, no sideways scroll, axe
   serious/critical 0. Screenshots (deviceScaleFactor 1) go to the folder given, else docs/pm/shots/improve-r2/.
   Not part of npm test:  node tests/e2e/improve-r2.js [section names, default all] [screenshot folder]
   Sections: n1 n2 n3 n4 6 7 8 9 10; round 2b: m1 m2 x (one count, "mar 27", bad address) 19 (language);
   round 2c: hdr (the header's text contrast at every scroll position), l1 (the language note counts what it hid). Starts its own server on a throwaway SQLite folder. Exits 1 on any failed check. */
/* routes on the browser context with service-worker network events on, so they reach the requests Hoggy's service
   worker makes (itinerary slice 7, review r14 fix 4) */
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = require('playwright');
const HSR = require('../../lib/search.js');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const ROOT = path.join(__dirname, '..', '..'), AXE = require.resolve('axe-core/axe.min.js', { paths: [ROOT] }), ARGS = process.argv.slice(2);
const NAMES = ['n1', 'n2', 'n3', 'n4', '6', '7', '8', '9', '10', 'm1', 'm2', 'x', '19', 'hdr', 'l1', 'l2'];
const ONLY = ARGS.filter(a => NAMES.includes(a)), want = n => !ONLY.length || ONLY.includes(n);
const SHOTS = path.resolve(ARGS.find(a => !NAMES.includes(a)) || path.join(ROOT, 'docs/pm/shots/improve-r2'));
const RUNS0 = [['phone', { width: 390, height: 844 }, 'light'], ['desktop', { width: 1280, height: 900 }, 'light'], ['phone-dark', { width: 390, height: 844 }, 'dark'], ['desktop-dark', { width: 1280, height: 900 }, 'dark']];
const RUNS = process.env.R2_RUNS ? RUNS0.filter(r => process.env.R2_RUNS.split(',').includes(r[0])) : RUNS0;

async function startServer(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-imp2-')), port = require('../_port.js').freePort();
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
  let B, srv, LIST;
  const browser = await chromium.launch();
  try {
    for (const [tag, vp, scheme] of RUNS) {
      /* a fresh server per run: sign-ups are limited to 10 an hour from one address */
      if (srv) srv.kill(); ({ B, srv } = await startServer()); LIST = (await (await fetch(B + '/api/conferences?view=slim')).json()).conferences;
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

      if (want('n1')) {
        /* N1: a place filter with no match says so and offers the search anywhere; courses obey the place filter */
        const { ctx, p } = await open();
        await p.goto(B + '/#/discover?q=cardiology&city=Melbourne'); await p.waitForSelector('#results .empty, #results > article.card');
        await p.waitForFunction(() => window.HoggyCourses && document.querySelector('#count') && !/Loading/.test(document.querySelector('#count').textContent));
        await p.waitForResponse(r => /\/api\/courses(\?|$)/.test(r.url()), { timeout: 3000 }).catch(() => { }); await p.waitForTimeout(400);
        const st = await p.evaluate(() => ({ text: document.querySelector('#results').textContent, courses: [...document.querySelectorAll('#results .course-card')].map(e => e.dataset.id), btn: (document.querySelector('#results [data-act=anywhere]') || {}).textContent || '' }));
        check('n1', tag, '#/discover?q=cardiology&city=Melbourne: "None in Melbourne" and "Cardiology anywhere"', /None in Melbourne/.test(st.text) && st.btn === 'Cardiology anywhere', st.text.slice(0, 80));
        check('n1', tag, 'no course outside Melbourne is listed', st.courses.length === 0, st.courses.join(','));
        await side(p, 'n1 none'); await axe(p, 'n1 none in Melbourne'); await shot(p, 'n1-none-in-melbourne');
        await p.click('#results [data-act=anywhere]'); await p.waitForTimeout(400);
        const after = await p.evaluate(() => ({ hash: location.hash, cards: document.querySelectorAll('#results > article.card').length }));
        check('n1', tag, '"Cardiology anywhere" drops the place and lists cardiology', !/city=/.test(after.hash) && /q=cardiology/.test(after.hash) && after.cards > 0, after.hash + ' ' + after.cards);
        /* and a course with sessions in the place still shows: APLS in Brisbane */
        await p.evaluate(() => { location.hash = '#/discover?q=APLS&city=Brisbane'; }); await p.waitForSelector('#results [data-id="apls"]', { timeout: 10000 }).catch(() => { });
        const ap = await p.evaluate(() => [...document.querySelectorAll('#results .course-card')].map(e => e.dataset.id));
        check('n1', tag, 'APLS with Brisbane: the APLS course (it has Brisbane sessions)', ap.includes('apls'), ap.join(','));
        await p.evaluate(() => { location.hash = '#/discover?q=APLS&city=Glasgow'; }); await p.waitForTimeout(600);
        const ag = await p.evaluate(() => [...document.querySelectorAll('#results .course-card')].map(e => e.dataset.id));
        check('n1', tag, 'APLS with Glasgow: no APLS course (no session there)', !ag.includes('apls'), ag.join(','));
        await ctx.close();
      }

      if (want('n3')) {
        /* N3: a place chosen in the search sheet, then a reload: one Back leaves Discover */
        const { ctx, p } = await open();
        await p.goto(B + '/#/home'); await p.waitForSelector('#main h1');
        await p.evaluate(() => { location.hash = '#/discover'; }); await p.waitForSelector('#results > article.card');
        await p.click('[data-act="searchsheet"]'); await p.waitForSelector('#overlay .ssheet');
        await p.fill('#sWhere', 'Melbourne'); await p.waitForTimeout(300);
        await p.click('#sWhereL button[data-v="city:Melbourne"]'); await p.waitForTimeout(300);
        await p.reload(); await p.waitForSelector('#results > article.card'); await p.waitForTimeout(800);
        const s0 = await p.evaluate(() => ({ hash: location.hash, sub: document.querySelector('#spillSub').textContent }));
        await p.goBack(); await p.waitForTimeout(800);
        const s1 = await p.evaluate(() => location.hash);
        check('n3', tag, 'place in the search sheet, reload: the place is kept and one Back leaves Discover', /city=Melbourne/.test(s0.hash) && /Melbourne/.test(s0.sub) && /^#\/home/.test(s1), `${s0.hash} -> ${s1}`);
        /* and without a reload: place, Show results, Back: Home */
        await p.evaluate(() => { location.hash = '#/discover'; }); await p.waitForSelector('#results > article.card');
        await p.click('[data-act="searchsheet"]'); await p.waitForSelector('#overlay .ssheet');
        await p.fill('#sWhere', 'Brisbane'); await p.waitForTimeout(300); await p.click('#sWhereL button[data-v="city:Brisbane"]'); await p.waitForTimeout(300);
        await p.click('#sShow'); await p.waitForTimeout(600);
        const s2 = await p.evaluate(() => ({ hash: location.hash, open: !document.querySelector('#overlay').hidden }));
        await p.goBack(); await p.waitForTimeout(600); const s3 = await p.evaluate(() => location.hash);
        check('n3', tag, 'place, Show results: the list keeps the place and one Back leaves Discover', /city=Brisbane/.test(s2.hash) && !s2.open && !/^#\/discover/.test(s3), `${s2.hash} -> ${s3}`);
        /* and closed with Back: the place stays; the next Back leaves Discover */
        await p.evaluate(() => { location.hash = '#/discover'; }); await p.waitForSelector('#results > article.card');
        await p.click('[data-act="searchsheet"]'); await p.waitForSelector('#overlay .ssheet');
        await p.fill('#sWhere', 'Perth'); await p.waitForTimeout(300); await p.click('#sWhereL button[data-v="city:Perth"]'); await p.waitForTimeout(300);
        await p.goBack(); await p.waitForTimeout(600);
        const s4 = await p.evaluate(() => ({ hash: location.hash, open: !document.querySelector('#overlay').hidden }));
        await p.goBack(); await p.waitForTimeout(600); const s5 = await p.evaluate(() => location.hash);
        check('n3', tag, 'place, then Back closes the sheet with the place kept; the next Back leaves Discover', /city=Perth/.test(s4.hash) && !s4.open && !/^#\/discover/.test(s5), `${s4.hash} -> ${s5}`);
        await side(p, 'n3'); await ctx.close();
      }

      if (want('n4')) {
        /* N4: no list at all (the API and the bundled file both fail): Trips says so and offers Try again, which loads it */
        const { ctx, p } = await open({}, /Failed to load resource/);
        let down = true; await ctx.route(/\/api\/conferences|\/data\/conferences\.js/, r => down ? r.abort() : r.continue());
        await p.goto(B + '/#/trips'); await p.waitForSelector('#main h1');
        await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('hoggy.v1') || 'null') || { profile: { name: '' } }; s.trips = [{ id: 'n4trip', confId: 'anzca-asm', status: 'planned', bookings: [] }]; localStorage.setItem('hoggy.v1', JSON.stringify(s)); });
        await p.reload(); await p.waitForSelector('#main .trips-fail', { timeout: 15000 }).catch(() => { });
        const t = await p.evaluate(() => ({ text: document.querySelector('#main').textContent, btn: !!document.querySelector('#main .trips-fail [data-act=retry]') }));
        check('n4', tag, 'no list: Trips says "Can\u2019t load trips" with Try again (not a bare heading)', /Can\u2019t load trips/.test(t.text) && t.btn && !/No trips yet/.test(t.text), t.text.slice(0, 60));
        await side(p, 'n4'); await axe(p, 'trips, no list'); await shot(p, 'n4-trips-no-list');
        down = false; await p.click('#main .trips-fail [data-act=retry]');
        await p.waitForSelector('#main article.ticket[data-trip="n4trip"]', { timeout: 15000 }).catch(() => { });
        check('n4', tag, 'Try again loads the list and draws the trip', await p.locator('#main article.ticket[data-trip="n4trip"]').count() === 1 && !(await p.locator('#main .trips-fail').count()));
        await ctx.close();
      }

      if (want('6')) {
        /* item 6: signed out, no college is named; sign up EM + QLD: ACEM on Home, flights from BNE; an NZ GP: RNZCGP */
        const { ctx, p } = await open();
        await p.goto(B + '/#/cpd'); await p.waitForSelector('.cpd-top h2');
        const h = await p.textContent('.cpd-top h2'), tx = await p.textContent('.cpd-top');
        check('6', tag, 'signed out: the CPD page says "set your college" and names no college', /set your college/.test(h) && !/RACGP/.test(tx), h + ' ' + (tx.match(/.{0,60}RACGP.{0,30}/) || [''])[0]);
        await shot(p, '6-cpd-signed-out');
        const signup = async (name, spec, country, region) => {
          await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForSelector('.hero-intro [data-act="register"]'); await p.click('.hero-intro [data-act="register"]'); await p.waitForSelector('#au4');
          await p.fill('#au1', name); await p.fill('#au2', `r2-${tag}-${spec.length}-${Date.now()}@example.com`); await p.fill('#au3', 'correct-horse-battery-2');
          await p.selectOption('#au4', spec); await p.selectOption('#au5', country); await p.waitForSelector(`#au6 option:text("${region}")`, { state: 'attached' }); await p.selectOption('#au6', region);
          await p.click('#asub'); await p.waitForSelector('.getstarted'); await p.waitForTimeout(300);
        };
        await signup('Dr Em Q', 'Emergency Medicine', 'Australia', 'QLD');
        const tile = await p.textContent('.dash-cpd .lbl'), gs = await p.textContent('.getstarted');
        check('6', tag, 'sign up EM + QLD: Home shows ACEM; Get started has "Check college and home airport"', /ACEM/.test(tile) && /Check college and home airport/.test(gs) && /ACEM · BNE/.test(gs), tile + ' | ' + gs.replace(/\s+/g, ' ').slice(0, 120));
        await side(p, '6 home'); await p.waitForTimeout(1200); await axe(p, 'home after sign-up'); await shot(p, '6-home-em-qld');
        await p.evaluate(() => { location.hash = '#/conference/anzca-asm'; }); await p.waitForSelector('#overlay .dt');
        const fl = await p.evaluate(() => [...document.querySelectorAll('#overlay a[href*="google.com/travel/flights"]')].map(a => decodeURIComponent(a.href)));
        check('6', tag, 'the flights link searches "from BNE"', fl.length > 0 && fl.every(u => /from BNE/.test(u)), fl[0] || 'no link');
        await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        await p.evaluate(() => { location.hash = '#/settings/profile'; }); await p.waitForSelector('#pcb'); /* Settings in sections since r4 */
        const st = await p.evaluate(() => ({ body: document.querySelector('#pcb').value, air: document.querySelector('#pci').value, reg: document.querySelector('#prg').value }));
        check('6', tag, 'Settings: CPD body ACEM, home airport BNE, state QLD', st.body === 'ACEM' && st.air === 'BNE' && st.reg === 'QLD', JSON.stringify(st));
        await p.fill('#pn', 'Dr Em Q.'); await p.press('#pn', 'Tab'); await p.waitForTimeout(300); await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForSelector('.getstarted');
        check('6', tag, 'saving Settings ticks "Check college and home airport"', await p.locator('.getstarted li.ok:has-text("Check college and home airport")').count() === 1);
        await p.evaluate(() => { location.hash = '#/settings'; }); await p.click('.acct-panel [data-act=signout]'); await p.waitForTimeout(800);
        await signup('Dr Kiwi', 'General Practice', 'New Zealand', 'Canterbury');
        const tnz = await p.textContent('.dash-cpd .lbl');
        check('6', tag, 'an NZ GP (Canterbury): RNZCGP, home airport CHC', /RNZCGP/.test(tnz) && /CHC/.test(await p.textContent('.getstarted')), tnz);
        await ctx.close();
      }

      if (want('7')) {
        /* item 7: Add CPD entry. Every label inside the sheet; AU: no Māori themes, Type required, totals by type add up to
           the dial; NZ: the themes as 44 px checkbox rows, no Type */
        const inside = async p => { await p.waitForTimeout(700); return p.evaluate(() => { const sh = document.querySelector('#overlay .sheet').getBoundingClientRect();
          return [...document.querySelectorAll('#overlay .sheet label, #overlay .sheet legend, #overlay .sheet .checks span')].map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 30), ok: r.left >= sh.left - 0.5 && r.right <= sh.right + 0.5 && e.scrollWidth <= e.clientWidth + 1 }; }); }); };
        const { ctx, p } = await open();
        await p.goto(B + '/#/cpd'); await p.waitForSelector('.cpd-top'); await p.click('.page-head [data-act=addcpd]'); await p.waitForSelector('#overlay #c1');
        let L = await inside(p), txt = await p.textContent('#overlay .sheet');
        check('7', tag, 'AU (Sydney): every label fully inside the sheet', L.length >= 4 && L.every(x => x.ok), L.filter(x => !x.ok).map(x => x.t).join(', '));
        check('7', tag, 'AU: no Māori themes; Type offers the three kinds', !/Māori|Te reo/.test(txt) && await p.locator('#c4 option').count() === 4 && await p.$eval('#c4', e => e.required));
        await side(p, '7 add au'); await axe(p, 'add CPD entry (AU)'); await shot(p, '7-cpd-add-au');
        await p.fill('#c1', 'Journal club'); await p.fill('#c3', '2'); await p.click('#sf button[type=submit]'); await p.waitForTimeout(300);
        check('7', tag, 'AU: Type required (no entry saved without one)', await p.locator('#overlay #c1').count() === 1 && await p.evaluate(() => JSON.parse(localStorage.getItem('hoggy.v1') || '{"cpd":[]}').cpd.length === 0));
        await p.selectOption('#c4', 'edu'); await p.click('#sf button[type=submit]'); await p.waitForSelector('#overlay', { state: 'hidden' });
        for (const [t, h, ty] of [['Audit', '3.5', 'outcome'], ['Peer review', '1.5', 'review'], ['Course', '4', 'edu']]) {
          await p.click('.page-head [data-act=addcpd]'); await p.waitForSelector('#overlay #c1'); await p.fill('#c1', t); await p.fill('#c3', h); await p.selectOption('#c4', ty); await p.click('#sf button[type=submit]'); await p.waitForSelector('#overlay', { state: 'hidden' });
        }
        await p.waitForTimeout(1500); const tt = await p.evaluate(() => ({ dial: parseFloat(document.querySelector('.cpd-top .fig').textContent), parts: [...document.querySelectorAll('.cpd-types div')].map(d => [d.querySelector('dt').textContent, parseFloat(d.querySelector('dd').textContent)]) }));
        const sum = tt.parts.reduce((a, x) => a + x[1], 0);
        check('7', tag, 'AU: totals by type add up to the dial', tt.dial === 11 && sum === tt.dial && JSON.stringify(tt.parts) === JSON.stringify([['Educational', 6], ['Reviewing performance', 1.5], ['Measuring outcomes', 3.5]]), JSON.stringify(tt));
        await side(p, '7 cpd au'); await axe(p, 'CPD page with types'); await shot(p, '7-cpd-totals-au');
        await ctx.close();
        const nz = await open({ timezoneId: 'Pacific/Auckland', locale: 'en-NZ' });
        await nz.p.goto(B + '/#/cpd'); await nz.p.waitForSelector('.cpd-top'); await nz.p.click('.page-head [data-act=addcpd]'); await nz.p.waitForSelector('#overlay #c1');
        L = await inside(nz.p); txt = await nz.p.textContent('#overlay .sheet');
        const rows = await nz.p.evaluate(() => [...document.querySelectorAll('#overlay .checks label')].map(l => { const r = l.getBoundingClientRect(), b = l.querySelector('input').getBoundingClientRect(), s = l.querySelector('span').getBoundingClientRect(); return r.height >= 44 && b.right <= s.left; }));
        check('7', tag, 'NZ (Auckland): six theme rows, box left of the label, 44 px; every label inside; no Type', rows.length === 6 && rows.every(Boolean) && L.every(x => x.ok) && /Māori health/.test(txt) && !(await nz.p.locator('#c4').count()), JSON.stringify(rows) + ' ' + L.filter(x => !x.ok).map(x => x.t).join(', '));
        await side(nz.p, '7 add nz'); await axe(nz.p, 'add CPD entry (NZ)'); await shot(nz.p, '7-cpd-add-nz');
        await nz.ctx.close();
      }

      if (want('8')) {
        /* item 8: course dates (listing "course") are not conferences: counts apart, off the shelves and Discover's list; a
           search shows each course once with its dates */
        const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }), up = LIST.filter(c => c.end >= day);
        const isCD = new Set(up.filter(c => c.listing === 'course').map(c => c.id)), nConf = up.length - isCD.size, fmt = v => v.toLocaleString('en-AU');
        const { ctx, p } = await open();
        await p.goto(B + '/'); await p.waitForSelector('#main .shelf article.card:not(.skel)'); await p.waitForTimeout(1500);
        const homeIds = await p.evaluate(() => [...document.querySelectorAll('#main .shelf article.card[data-act=open]')].map(e => e.dataset.id));
        const live = await p.evaluate(() => (document.querySelector('.live-grid') || {}).textContent || '');
        check('8', tag, 'Home: no course date on any shelf; By the numbers counts conferences and course dates apart', homeIds.length >= 10 && !homeIds.some(id => isCD.has(id)) && live.includes(fmt(nConf)) && /Course dates/.test(live), `${homeIds.length} cards; ${fmt(nConf)} / ${fmt(isCD.size)}`); /* since r3 item 5 the course dates sit in Home's one course number */
        for (const sc of ['', 'any']) {
          await p.evaluate(v => { location.hash = '#/discover'; if (v) document.querySelector('[data-act=scope][data-v=""]').click(); }, sc); await p.waitForSelector('#results > article.card'); if (sc) { await p.click('[data-act=scope][data-v=""]'); await p.waitForTimeout(300); }
          const ids = await p.evaluate(() => [...document.querySelectorAll('#results > article.card[data-act=open]')].map(e => e.dataset.id));
          const sub = await p.textContent('.page-head .note');
          check('8', tag, `Discover (${sc ? 'Anywhere' : 'Australia & NZ'}): no course date in the list; "${fmt(nConf)} conferences · …"`, ids.length >= 12 && !ids.some(id => isCD.has(id)) && sub.startsWith(`${fmt(nConf)} conferences · `), sub);
        }
        if (!tag.includes('dark')) await shot(p, '8-discover-anywhere');
        await p.click('[data-act=scope][data-v="ANZ"]');
        /* "ATLS": one course card (the catalogue's ATLS, with the listed dates folded in), no card per date */
        await p.fill('#q', 'ATLS'); await p.waitForSelector('#results [data-id="atls"]', { timeout: 10000 }).catch(() => { }); await p.waitForTimeout(400);
        const atlsCD = up.filter(c => isCD.has(c.id) && /\(ATLS\)/.test(c.name)).length;
        const at = await p.evaluate(() => ({ courses: [...document.querySelectorAll('#results .course-card')].map(e => e.dataset.id + ' ' + e.querySelector('h3').textContent), confs: [...document.querySelectorAll('#results > article.card[data-act=open]')].map(e => e.dataset.id), more: (document.querySelector('#results [data-id="atls"] .more-dates') || {}).textContent || '' }));
        const dateCards = await p.locator('#results .course-card[data-act=coursedates]').count();
        check('8', tag, '"ATLS": the listed dates fold into the ATLS course card; no card per date', dateCards === 0 && !at.confs.some(id => isCD.has(id)) && at.courses.some(t => /^atls /.test(t)) && (atlsCD ? at.more === `+${atlsCD} listed date${atlsCD === 1 ? '' : 's'}` : true), JSON.stringify(at).slice(0, 300));
        await side(p, '8 atls'); await axe(p, 'search ATLS'); await shot(p, '8-search-atls');
        if (atlsCD) {
          await p.click('#results [data-id="atls"] .more-dates'); await p.waitForSelector('#overlay #cdH');
          const n = await p.locator('#overlay .list .li').count();
          check('8', tag, '"+N listed dates" opens the dates; one opens its page', n === atlsCD, String(n)); await axe(p, 'course dates sheet'); await shot(p, '8-atls-dates');
          await p.click('#overlay .list .li >> nth=0'); await p.waitForSelector('#overlay .dt h2'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        }
        /* a course with no catalogue entry: one card with its date count */
        const g = {}; for (const c of up.filter(c => isCD.has(c.id) && /^CAEP AIME Airway Course/.test(c.name))) g[c.id] = 1;
        await p.fill('#q', 'CAEP AIME Airway'); await p.waitForTimeout(500);
        const ca = await p.evaluate(() => [...document.querySelectorAll('#results .course-card[data-act=coursedates]')].map(e => e.querySelector('.card-where').textContent));
        const k = Object.keys(g).length;
        check('8', tag, `"CAEP AIME Airway": one course card, "${k} dates"`, k ? ca.length === 1 && new RegExp(`\\b${k} dates?$`).test(ca[0]) : ca.length === 0, ca.join(' | '));
        await ctx.close();
      }

      if (want('9')) {
        /* item 9: When: quick choices and a month-year range; months carry the year unless it is this one; typed dates work as the filter */
        const byId = new Map(LIST.map(c => [c.id, c])), { ctx, p } = await open();
        const ids = () => p.evaluate(() => [...document.querySelectorAll('#results > article.card[data-act=open]')].map(e => e.dataset.id));
        const cnt = () => p.evaluate(() => document.querySelector('#count').textContent);
        await p.goto(B + '/#/discover'); await p.waitForSelector('#results > article.card'); await p.click('[data-act=scope][data-v=""]'); await p.waitForTimeout(300);
        const opener = vp.width < 900 ? async () => { await p.click('[data-act="filters"]'); await p.waitForSelector('body.filters-open'); } : async () => { await p.click('[data-act="filters"]'); await p.waitForTimeout(300); };
        await opener();
        const labels = await p.evaluate(() => [...document.querySelectorAll('#fWFrom option')].map(o => o.textContent));
        const yNow = String(new Date().getFullYear());
        check('9', tag, 'From/To list months with the year unless it is this one; quick choices', labels[0] === 'Any month' && !labels[1].includes(yNow) && labels.includes('Mar 2027') && await p.locator('#fsheet [data-k=when]').count() === 5, labels.slice(0, 4).join(', '));
        await p.selectOption('#fWFrom', '2027-02'); await p.selectOption('#fWTo', '2027-04'); await p.waitForTimeout(400);
        await side(p, '9 filters'); await axe(p, 'filter sheet: When'); await shot(p, '9-when-range');
        if (vp.width < 900) { await p.click('#fShow'); await p.waitForTimeout(400); }
        const r1 = await ids(), sub = await p.textContent('#spillSub');
        check('9', tag, 'Feb 2027 to Apr 2027: every card overlaps the window; the pill says "Feb 2027 – Apr 2027"', r1.length >= 12 && r1.every(id => { const c = byId.get(id); return c.start <= '2027-04-30' && c.end >= '2027-02-01'; }) && sub.includes('Feb 2027 – Apr 2027') && /from=2027-02&to=2027-04/.test(await p.evaluate(() => location.hash)), sub);
        /* the Mar 2027 filter and "March 2027" typed give the same list */
        await p.evaluate(() => { location.hash = '#/discover?from=2027-03&to=2027-03'; }); await p.waitForTimeout(500);
        const fIds = await ids(), fCnt = await cnt();
        await p.evaluate(() => { location.hash = '#/discover'; }); await p.waitForTimeout(300); await p.click('[data-act=clearfilters] >> nth=0').catch(() => { });
        await p.evaluate(() => { location.hash = '#/discover?q=March%202027'; }); await p.waitForTimeout(600);
        const sIds = await ids(), sCnt = await cnt();
        check('9', tag, '"March 2027" in search = the Mar 2027 filter', fIds.length > 0 && JSON.stringify(sIds) === JSON.stringify(fIds) && sCnt === fCnt, `${fCnt} / ${sCnt} ` + await p.evaluate(() => location.hash + ' | ' + document.querySelector('#spillSub').textContent + ' | ' + document.querySelector('#q').value));
        await shot(p, '9-search-march-2027');
        /* Next 3 months */
        await p.evaluate(() => { location.hash = '#/discover?when=n3'; }); await p.waitForTimeout(500);
        const n3 = await ids(), d0 = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }), d3 = new Date(Date.now() + 92 * 864e5).toISOString().slice(0, 10);
        check('9', tag, 'Next 3 months: every card starts within 3 months', n3.length > 0 && n3.every(id => byId.get(id).start <= d3 && byId.get(id).end >= d0), String(n3.length));
        await side(p, '9 list'); await axe(p, 'discover, When on');
        await ctx.close();
      }

      if (want('10')) {
        /* item 10: the poster fits the phone (numeral, coordinates, stamp inside); no CPD, fee or reviews: "check organiser" at
           most once, one reviews line with Write review, no empty "Covered in" (Suggest a link by Report) */
        const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
        const bare = LIST.filter(c => c.end >= day && c.countryCode === 'AU' && c.ev === 'confirmed' && !c.cpdVerified && !c.priceFrom && c.listing !== 'course');
        const est = LIST.find(c => c.end >= day && c.countryCode === 'AU' && c.ev === 'estimated' && !c.cpdVerified && !c.priceFrom);
        const { ctx, p } = await open();
        await p.goto(B + '/#/discover'); await p.waitForSelector('#results > article.card');
        for (const [what, c] of [['confirmed', bare[0]], ['estimate', est]]) {
          if (!c) { check('10', tag, `a ${what} AU row with no CPD or fee exists`, false); continue; }
          await p.evaluate(id => { location.hash = '#/conference/' + id; }, c.id); await p.waitForSelector('#overlay .dt h2'); await p.waitForFunction(() => !document.querySelector('#overlay .row-wait'), null, { timeout: 8000 }).catch(() => { }); await p.waitForTimeout(800);
          const r = await p.evaluate(() => {
            const hero = document.querySelector('#overlay .dt-hero > div'), hb = hero.getBoundingClientRect();
            const marks = [...hero.querySelectorAll('svg text')].map(t => { const b = t.getBoundingClientRect(); return { cls: t.getAttribute('class'), t: t.textContent, ok: b.left >= hb.left - 0.5 && b.right <= hb.right + 0.5 && b.top >= hb.top - 0.5 && b.bottom <= hb.bottom + 0.5 }; });
            const text = document.querySelector('#overlay .dt-main').textContent + ' ' + document.querySelector('#overlay .dt-book').textContent;
            return { marks, check: (text.match(/check organiser/gi) || []).length, noRev: (text.match(/No reviews yet/g) || []).length, write: !!document.querySelector('#rvsec [data-act=review]'), cov: !!document.querySelector('#covsec:not([hidden])') || /Covered in/.test(text), suggest: !!document.querySelector('.report-line [data-act=covsuggest]'), gap: (document.querySelector('.org-line') || {}).textContent || '', cpdRow: /Not confirmed|Registration \(indicative\)/.test(text) };
          });
          const out = r.marks.filter(m => !m.ok);
          if (vp.width < 900 || what === 'confirmed') check('10', tag, `${what}: the numeral, coordinates and stamp are inside the poster`, r.marks.length >= 3 && !out.length, out.map(m => m.cls + ':' + m.t).join(', ') || r.marks.map(m => m.t).join(' '));
          check('10', tag, `${what}: "check organiser" at most once; no empty CPD or fee rows; one "CPD and fees: organiser" line`, r.check <= 1 && !r.cpdRow && r.gap === 'CPD and fees: organiser ↗', `${r.check} · ${r.gap}`);
          check('10', tag, `${what}: one "No reviews yet" with Write review; no empty "Covered in"; Suggest a link by Report`, r.noRev === 1 && r.write && !r.cov && r.suggest, JSON.stringify({ n: r.noRev, w: r.write, cov: r.cov, s: r.suggest }));
          if (what === 'confirmed') { await side(p, '10 conference'); await axe(p, 'conference page'); await shot(p, '10-conference-top'); await p.evaluate(() => { const m = document.querySelector('#overlay .report-line'); m.scrollIntoView({ block: 'center' }); }); await shot(p, '10-conference-end'); }
          await p.keyboard.press('Escape'); await p.waitForTimeout(400);
        }
        await ctx.close();
      }

      if (want('m1')) {
        /* M1: CPD types and themes follow the doctor's country. NZ and UK: no type words before or after an entry */
        const TYPES = /Educational|Reviewing performance|Measuring outcomes|No type/;
        for (const [who, tz, themes] of [['NZ (Auckland)', 'Pacific/Auckland', 6], ['UK (London)', 'Europe/London', 0], ['AU (Sydney)', 'Australia/Sydney', 4]]) {
          const { ctx, p } = await open({ timezoneId: tz });
          await p.goto(B + '/#/cpd'); await p.waitForSelector('.cpd-top');
          const before = await p.textContent('.cpd-top');
          await p.click('.page-head [data-act=addcpd]'); await p.waitForSelector('#overlay #c1'); await p.waitForTimeout(500);
          const rows = await p.locator('#overlay .checks label').count(), typeF = await p.locator('#c4').count(), sheet = await p.textContent('#overlay .sheet');
          await p.fill('#c1', 'Grand round'); await p.fill('#c3', '2'); if (typeF) await p.selectOption('#c4', 'edu'); await p.click('#sf button[type=submit]'); await p.waitForSelector('#overlay', { state: 'hidden' }); await p.waitForTimeout(400);
          const after = await p.textContent('.cpd-top');
          if (themes === 4) check('m1', tag, `${who}: Type and the four general themes (no Māori rows); type totals shown`, typeF === 1 && rows === 4 && !/Māori|Te reo/.test(sheet) && /Educational/.test(after) && !/No type/.test(after), `${rows} rows`);
          else check('m1', tag, `${who}: no CPD type words before or after an entry; ${themes} theme rows; no Type field`, !TYPES.test(before) && !TYPES.test(after) && typeF === 0 && rows === themes, `${rows} rows · ${(after.match(TYPES) || [''])[0]}`);
          if (themes === 0) { await side(p, 'm1 uk'); await axe(p, 'CPD UK'); await shot(p, 'm1-cpd-uk'); }
          if (themes === 6) await shot(p, 'm1-cpd-nz');
          await ctx.close();
        }
      }

      if (want('m2')) {
        /* M2: Settings: EM -> Anaesthesia moves ACEM to ANZCA and says so; the checklist ticks only after the new college
           was seen; a typed college survives a specialty change */
        const { ctx, p } = await open();
        await p.goto(B + '/#/home'); await p.waitForSelector('.hero-intro [data-act="register"]'); await p.click('.hero-intro [data-act="register"]'); await p.waitForSelector('#au4');
        await p.fill('#au1', 'Dr Change'); await p.fill('#au2', `m2-${tag}-${Date.now()}@example.com`); await p.fill('#au3', 'correct-horse-battery-2');
        await p.selectOption('#au4', 'Emergency Medicine'); await p.waitForSelector('#au6 option:text("QLD")', { state: 'attached' }); await p.selectOption('#au6', 'QLD'); await p.click('#asub'); await p.waitForSelector('.getstarted');
        const tick = () => p.locator('.getstarted li.ok:has-text("Check college and home airport")').count();
        await p.evaluate(() => { location.hash = '#/settings/profile'; }); await p.waitForSelector('#ps'); await p.selectOption('#ps', 'Anaesthesia'); /* saves on change (r4) */
        const toast = await p.waitForSelector('.toast:has-text("Saved")').then(t => t.textContent()); await p.waitForTimeout(300);
        const body1 = await p.inputValue('#pcb');
        await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForSelector('.getstarted'); const t1 = await tick(), dash = await p.textContent('.dash-cpd .lbl');
        check('m2', tag, 'EM -> Anaesthesia, Save: the college is ANZCA ("College: ANZCA"); the checklist is not ticked yet', body1 === 'ANZCA' && /College: ANZCA/.test(toast) && /ANZCA/.test(dash) && t1 === 0, `${body1} · ${toast} · ticked ${t1}`);
        await p.evaluate(() => { location.hash = '#/settings/profile'; }); await p.waitForSelector('#pcb'); await p.fill('#pn', 'Dr Change.'); await p.press('#pn', 'Tab'); await p.waitForTimeout(400);
        await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForSelector('.getstarted');
        check('m2', tag, 'saved again with the new college in view: the checklist ticks', await tick() === 1);
        await p.evaluate(() => { location.hash = '#/settings/profile'; }); await p.waitForSelector('#pcb'); await p.fill('#pcb', 'ACRRM'); await p.press('#pcb', 'Tab'); await p.waitForTimeout(400);
        await p.selectOption('#ps', 'General Practice'); await p.waitForTimeout(400);
        check('m2', tag, 'a typed college (ACRRM) survives a specialty change', await p.inputValue('#pcb') === 'ACRRM');
        await side(p, 'm2'); await ctx.close();
      }

      if (want('x')) {
        /* one count everywhere; "mar 27"; a bad address */
        const { ctx, p } = await open({ timezoneId: 'Pacific/Kiritimati' }); /* a day ahead of Sydney: the counts must still agree */
        await p.goto(B + '/'); await p.waitForSelector('.live-grid'); await p.waitForTimeout(800);
        const home = await p.evaluate(() => document.querySelector('.live-grid dd').firstChild.textContent);
        await p.evaluate(() => { location.hash = '#/discover'; }); await p.waitForSelector('#results > article.card');
        const disc = (await p.textContent('.page-head .note')).split(' ')[0];
        const about = ((await (await fetch(B + '/about')).text()).match(/<p>([\d,]+) upcoming conferences/) || [])[1];
        check('x', tag, 'one count: Home, Discover and /about agree, whatever the time zone', home === disc && disc === about, `${home} / ${disc} / ${about}`);
        await p.click('[data-act=scope][data-v=""]'); await p.waitForTimeout(300);
        const ids = () => p.evaluate(() => [...document.querySelectorAll('#results > article.card[data-act=open]')].map(e => e.dataset.id).join());
        await p.evaluate(() => { location.hash = '#/discover?from=2027-03&to=2027-03'; }); await p.waitForTimeout(500); const f = await ids();
        await p.evaluate(() => { location.hash = '#/discover?q=mar%2027'; }); await p.waitForTimeout(600); const m = await ids();
        check('x', tag, '"mar 27" = the Mar 2027 filter', f.length > 0 && f === m);
        await p.evaluate(() => { location.hash = '#/discover?from=garbage&to=2027-13&when=zz'; }); await p.waitForTimeout(500);
        const sub = await p.textContent('#spillSub');
        check('x', tag, 'a bad address: no "undefined", reads "Any time"', !/undefined|garbage/.test(sub) && /Any time/.test(sub), sub);
        await p.evaluate(() => { location.hash = '#/discover?from=2027-04&to=2027-02'; }); await p.waitForTimeout(400);
        check('x', tag, 'ends the wrong way round: the label is in order', /Feb 2027 – Apr 2027/.test(await p.textContent('#spillSub')));
        await ctx.close();
      }

      if (want('19')) {
        /* item 19: English or not stated by default (Home and Discover), one switch for all; AU/NZ rows never hidden */
        const other = new Set(LIST.filter(c => c.lang && c.lang !== 'en').map(c => c.id)), anz = c => c.countryCode === 'AU' || c.countryCode === 'NZ';
        check('19', tag, 'the list carries a language for rows named in another language, none for AU/NZ', other.size > 800 && !LIST.some(c => c.lang && anz(c)), String(other.size));
        const { ctx, p } = await open({ timezoneId: 'Europe/London' }); /* Anywhere by default */
        await p.goto(B + '/'); await p.waitForSelector('#main .shelf article.card:not(.skel)'); await p.waitForTimeout(800);
        const shelfIds = await p.evaluate(() => [...document.querySelectorAll('#main .shelf article.card[data-act=open]')].map(e => e.dataset.id));
        check('19', tag, 'Home (London, Anywhere): no card in another language', shelfIds.length >= 10 && !shelfIds.some(id => other.has(id)), String(shelfIds.length));
        await p.evaluate(() => { location.hash = '#/discover'; }); await p.waitForSelector('#results > article.card');
        const all = async () => { const ids = []; for (let i = 0; i < 4; i++) { const b = p.locator('#results [data-act=more]'); if (!(await b.count())) break; await b.click(); await p.waitForTimeout(250); } return p.evaluate(() => [...document.querySelectorAll('#results > article.card[data-act=open]')].map(e => e.dataset.id)); };
        const d0 = await all();
        check('19', tag, 'Discover default: none of the first 240 cards is in another language', d0.length >= 48 && !d0.some(id => other.has(id)), String(d0.length));
        await p.fill('#q', 'Kongresi'); await p.waitForTimeout(500);
        const note = await p.evaluate(() => { const n = document.querySelector('#langnote'); return n && !n.hidden ? n.textContent : ''; });
        const kk = (() => { const d = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' }), r = HSR.search(LIST.filter(c => c.end >= d && c.listing !== 'course' && c.lang && c.lang !== 'en' && c.countryCode !== 'AU' && c.countryCode !== 'NZ'), 'Kongresi', {}); return r.exact ? r.rows.length : 0; })();
        check('19', tag, `"Kongresi": the note offers the ${kk} rows it hid`, kk > 0 && (note === `+${kk.toLocaleString('en-AU')} in other languages` || note === `${kk.toLocaleString('en-AU')} result${kk === 1 ? '' : 's'} in other languages · Show all languages`), note);
        await side(p, '19 note'); await axe(p, 'discover, language note'); await shot(p, '19-language-note');
        await p.click('#langnote [data-act=langall]'); await p.waitForTimeout(500);
        const c1 = await p.evaluate(() => [...document.querySelectorAll('#results > article.card[data-act=open]')].map(e => e.dataset.id));
        check('19', tag, 'one tap shows them', c1.some(id => other.has(id)), String(c1.length));
        await p.fill('#q', ''); await p.waitForTimeout(300);
        await p.click('[data-act="filters"]'); await p.waitForTimeout(400);
        const sw = await p.isChecked('#fLang');
        check('19', tag, 'the filter sheet\'s "English or not stated" switch shows the choice (off) and remembers it', !sw);
        await p.click('#fsheet label.switch:has(#fLang)'); await p.waitForTimeout(300); await axe(p, 'filter sheet: language'); await shot(p, '19-filter-switch');
        check('19', tag, 'switched back on: the default again', await p.isChecked('#fLang') && await p.evaluate(() => localStorage.getItem('hoggy.lang') === null));
        await ctx.close();
        /* AU/NZ rows never hidden: Sydney, region AU, the same count either way */
        const s = await open();
        await s.p.goto(B + '/#/discover?region=AU'); await s.p.waitForSelector('#results > article.card'); await s.p.waitForTimeout(400);
        const a1 = await s.p.textContent('#count'); await s.p.evaluate(() => localStorage.setItem('hoggy.lang', 'any')); await s.p.reload(); await s.p.waitForSelector('#results > article.card'); await s.p.waitForTimeout(400);
        const a2 = await s.p.textContent('#count');
        check('19', tag, 'Australia: the same rows with or without the language filter', a1 === a2, `${a1} / ${a2}`);
        await s.ctx.close();
      }

      if (want('hdr')) {
        /* A1 (r2c): the header's labels read at 4.5:1 over whatever has scrolled beneath, every 60 px from 0 to 2,400 */
        const { ctx, p } = await open({ timezoneId: 'Europe/London' }); /* Anywhere: the longest list, the most posters */
        await p.addInitScript(() => { try { localStorage.setItem('hoggy.lang', 'any'); } catch (e) { } });
        const found = [];
        for (const h of ['#/home', '#/discover']) {
          await p.goto(B + '/' + h); await p.waitForSelector('#main article.card:not(.skel)'); await p.waitForTimeout(800);
          await p.addScriptTag({ path: AXE });
          for (let y = 0; y <= 2400; y += 60) {
            await p.evaluate(y => window.scrollTo(0, y), y); await p.waitForTimeout(60);
            const v = await p.evaluate(async () => { const r = await window.axe.run({ include: [['.side']] }, { runOnly: ['color-contrast'] }); return r.violations.flatMap(x => x.nodes.map(n => n.target.join(' '))); });
            for (const t of v) found.push(`${h} @${y}: ${t}`);
          }
        }
        check('hdr', tag, 'header text 4.5:1 over any content: Home and Discover, scroll 0 to 2,400 px every 60 px, 0 findings', !found.length, found.slice(0, 3).join(' | '));
        await ctx.close();
      }

      if (want('l1') || want('l2')) {
        /* L1, L2 (r2c): the note counts only what this list hid; browsing says it too; a meeting typed by its own name is shown */
        /* Sydney, switched to Anywhere: the header counts on Sydney's date (one count), so the list must be on it too */
        const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }), anz = c => c.countryCode === 'AU' || c.countryCode === 'NZ';
        const up = LIST.filter(c => c.end >= day && c.listing !== 'course'), hid = up.filter(c => c.lang && c.lang !== 'en' && !anz(c));
        const hiddenFor = q => { const r = HSR.search(hid, q, {}); return r.exact ? r.rows.length : 0; };
        const { ctx, p } = await open();
        await p.addInitScript(() => { try { localStorage.setItem('hoggy.scope', 'any'); } catch (e) { } });
        const note = () => p.evaluate(() => { const n = document.querySelector('#langnote'); return n && !n.hidden ? n.textContent : ''; });
        await p.goto(B + '/#/discover'); await p.waitForSelector('#results > article.card'); await p.waitForTimeout(500);
        const head = +(await p.textContent('.page-head .note')).split(' ')[0].replace(/,/g, ''), res = +(await p.textContent('#count')).split(' ')[0].replace(/,/g, ''), n0 = await note();
        check('l1', tag, `browsing Anywhere: "+${head - res} in other languages" = header minus results`, head - res > 0 && n0 === `+${(head - res).toLocaleString('en-AU')} in other languages`, `${head} - ${res} · ${n0}`);
        await side(p, 'l1 browse'); await axe(p, 'discover, browse note'); await shot(p, 'l1-browse-note');
        for (const q of ['cardiology germany', 'rheumatology', 'ASM']) {
          await p.fill('#q', q); await p.waitForTimeout(500); const n = await note(), k = hiddenFor(q);
          check('l1', tag, `"${q}": the note counts what this search hid (${k})`, k ? n === `+${k.toLocaleString('en-AU')} in other languages` : n === '', n || '(no note)');
          if (q === 'cardiology germany') await shot(p, 'l1-cardiology-germany');
        }
        const dk = up.find(c => /^Deutscher Krebskongress/.test(c.name));
        await p.fill('#q', 'Deutscher Krebskongress'); await p.waitForTimeout(600);
        const r = await p.evaluate(() => ({ ids: [...document.querySelectorAll('#results > article.card[data-act=open]')].map(e => e.dataset.id), qn: document.querySelector('#qnote').hidden ? '' : document.querySelector('#qnote').textContent }));
        const n2 = await note();
        check('l2', tag, '"Deutscher Krebskongress": the meeting itself, "in other languages", no "Showing: deutscher"', dk && hid.includes(dk) ? r.ids.includes(dk.id) && /in other languages · Show all languages$/.test(n2) && !/Showing/.test(r.qn) : !/Showing: deutscher/.test(r.qn), `${r.ids.slice(0, 2).join(',')} · ${n2} · ${r.qn}`);
        await side(p, 'l2'); await axe(p, 'discover, typed hidden meeting'); await shot(p, 'l2-deutscher-krebskongress');
        await ctx.close();
        const about = await (await fetch(B + '/about')).text();
        check('l2', tag, '/about: "Shown by default: English or not stated."', /Shown by default: English or not stated\./.test(about));
      }

      if (want('n2')) {
        /* N2: Auckland, signed out: the first shelf leads with every NZ row it can have (up to 6), worked out from today's list */
        const { ctx, p } = await open({ timezoneId: 'Pacific/Auckland', locale: 'en-NZ' });
        await p.goto(B + '/'); await p.waitForSelector('#main section[aria-labelledby=exH] .shelf > article.card');
        const cc = new Map(LIST.map(c => [c.id, c.countryCode]));
        const codes = (await p.evaluate(() => [...document.querySelectorAll('#main section[aria-labelledby=exH] .shelf > article.card')].map(e => e.dataset.id))).map(id => cc.get(id));
        const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Pacific/Auckland' });
        const lead = Math.min(6, new Set(LIST.filter(c => c.countryCode === 'NZ' && c.end >= day && c.listing !== 'course' && ['confirmed', 'unchecked'].includes(c.ev)).map(c => c.specialty)).size);
        check('n2', tag, `Auckland: the first shelf starts with ${lead} NZ cards (all it can have, up to 6)`, codes.slice(0, lead).every(c => c === 'NZ') && codes.length >= 8, codes.join(','));
        await side(p, 'home auckland'); await axe(p, 'home auckland'); await shot(p, 'n2-home-auckland');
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
