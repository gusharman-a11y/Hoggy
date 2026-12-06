'use strict';
/* Improve round 3 in a real browser: the five items of "Round 3: the next five" (docs/pm/improve-review-r2.md) and the
   extras, each item's done-check, at 390x844 and 1280x900, light and dark. Every run: 0 console errors, no sideways
   scroll, axe serious/critical 0. Screenshots (deviceScaleFactor 1) go to the folder given, else docs/pm/shots/improve-r3/.
   Not part of npm test:  node tests/e2e/improve-r3.js [section names, default all] [screenshot folder]
   Sections: 1 (weight: Home asks for the AU/NZ part only), 2 (compact phone results), 3 (event page, trip card),
   4 (CPD by country), 5 (one count, course dates under Courses), s1 (past dates, Where and the scope).
   Starts a server per run on a throwaway SQLite folder. Exits 1 on any failed check. */
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const ROOT = path.join(__dirname, '..', '..'), AXE = require.resolve('axe-core/axe.min.js', { paths: [ROOT] }), ARGS = process.argv.slice(2);
const NAMES = ['1', '2', '3', '4', '5', 's1'];
const ONLY = ARGS.filter(a => NAMES.includes(a)), want = n => !ONLY.length || ONLY.includes(n);
const SHOTS = path.resolve(ARGS.find(a => !NAMES.includes(a)) || path.join(ROOT, 'docs/pm/shots/improve-r3'));
const RUNS0 = [['phone', { width: 390, height: 844 }, 'light'], ['desktop', { width: 1280, height: 900 }, 'light'], ['phone-dark', { width: 390, height: 844 }, 'dark'], ['desktop-dark', { width: 1280, height: 900 }, 'dark']];
const RUNS = process.env.R3_RUNS ? RUNS0.filter(r => process.env.R3_RUNS.split(',').includes(r[0])) : RUNS0;

async function startServer(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-imp3-')), port = require('../_port.js').freePort();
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
        /* item 1: Home, signed out in Australia, never asks for the rest of the world; a page that needs it does */
        const { ctx, p } = await open(); const asked = []; p.on('request', r => { if (/view=slim/.test(r.url())) asked.push(r.url().replace(B, '')); });
        await p.goto(B + '/'); await p.waitForSelector('#main .shelf article.card:not(.skel)'); await p.waitForTimeout(4000);
        const live = await p.evaluate(() => (document.querySelector('.live-grid dd') || {}).textContent || '');
        check('1', tag, 'Home: the AU/NZ part only, with the whole list\'s counts', asked.length === 1 && /part=anz/.test(asked[0]) && live.startsWith(Number(LIST_N).toLocaleString('en-AU')), asked.join(' ') + ' · ' + live);
        await p.evaluate(() => { location.hash = '#/discover'; }); await p.waitForSelector('#results > article.card'); await p.waitForTimeout(300);
        check('1', tag, 'Discover brings the rest', asked.some(u => /part=rest/.test(u)), asked.join(' '));
        await ctx.close();
        const far = LIST.find(c => !['AU', 'NZ'].includes(c.countryCode) && c.end >= new Date().toISOString().slice(0, 10) && !c.lang && c.listing !== 'course');
        const d = await open(); await d.p.goto(B + '/#/conference/' + far.id); await d.p.waitForSelector('#overlay .dt h2', { timeout: 15000 }).catch(() => { });
        check('1', tag, 'a conference address outside AU/NZ opens', (await d.p.textContent('#overlay')).includes(far.name), far.id); await d.ctx.close();
        const s = await open(); await s.p.addInitScript(() => localStorage.setItem('hoggy.scope', 'any')); const a2 = []; s.p.on('request', r => { if (/part=rest/.test(r.url())) a2.push(1); });
        await s.p.goto(B + '/'); await s.p.waitForSelector('#main .shelf article.card:not(.skel)'); await s.p.waitForTimeout(1500);
        check('1', tag, 'Home on Anywhere asks for the rest', a2.length === 1); await side(s.p, '1 home anywhere'); await s.ctx.close();
      }

      if (want('2')) {
        /* item 2: at 390x844, at least 5 results in view after a search, each with its specialty; a grid switch remembered */
        const { ctx, p } = await open();
        await p.goto(B + '/#/discover'); await p.waitForSelector('#results > article.card'); await p.fill('#q', 'cardiology'); await p.waitForTimeout(600);
        await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(200);
        const seen = await p.evaluate(() => { const nav = document.querySelector('.tabs, #nav'), navTop = nav && getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().top : innerHeight;
          const lim = Math.min(innerHeight, navTop); return [...document.querySelectorAll('#results > article.card')].filter(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= lim; }).map(e => ({ spec: (e.querySelector('.card-spec, .card-where') || {}).textContent || '', vis: getComputedStyle(e.querySelector('.card-spec') || e).display !== 'none' })); });
        if (vp.width < 641) {
          check('2', tag, `"cardiology" at 390x844: ${seen.length} results in view without scrolling (5 or more), each showing its specialty`, seen.length >= 5 && seen.every(x => x.spec && x.vis), String(seen.length));
          await side(p, '2 rows'); await axe(p, 'discover rows'); await shot(p, '2-rows-cardiology');
          await p.click('[data-act=view][data-v=grid]'); await p.waitForTimeout(300); await p.reload(); await p.waitForSelector('#results > article.card'); await p.waitForTimeout(400);
          check('2', tag, 'Grid is remembered across a reload', !(await p.evaluate(() => document.querySelector('#results').classList.contains('rows'))) && await p.getAttribute('[data-act=view][data-v=grid]', 'aria-pressed') === 'true');
        } else check('2', tag, 'desktop keeps the grid (no list switch shown)', !(await p.isVisible('.view-tog')));
        await ctx.close();
      }

      if (want('3')) {
        /* item 3: "Event page" opens the event's own page; a future trip asks to book, not to mark attended; "View trip" */
        const { ctx, p } = await open();
        await p.goto(B + '/#/conference/anzca-asm'); await p.waitForSelector('#overlay .dt h2'); await p.waitForFunction(() => !document.querySelector('#overlay .row-wait'), null, { timeout: 8000 }).catch(() => { });
        const ev = await p.evaluate(() => { const a = [...document.querySelectorAll('#overlay a')].find(x => /Event page/.test(x.textContent)); return a ? a.href : ''; });
        check('3', tag, '"Event page" opens the event\'s own page, not the society\'s home page', /2027-anzca-annual-scientific-meeting/.test(ev) && !(await p.evaluate(() => /Official site/.test(document.querySelector('#overlay').textContent))), ev);
        await p.click('#overlay [data-act=plan]'); await p.waitForSelector('#main h1:text("Trips")'); await p.waitForTimeout(400);
        const tx = await p.textContent('#main'), act = await p.evaluate(() => { const b = document.querySelector('.ticket-acts .primary'); return b ? [b.textContent, b.getAttribute('href') || ''] : []; });
        check('3', tag, 'a trip 140+ days away: "Book flights" first; no "Mark attended", no "Missing"', act[0] === 'Book flights' && /google\.com\/travel\/flights/.test(act[1]) && !/Mark attended|Missing/.test(tx), act.join(' '));
        await side(p, '3 trips'); await axe(p, 'trips, future trip'); await shot(p, '3-trip-card');
        await p.evaluate(() => { location.hash = '#/conference/anzca-asm'; }); await p.waitForSelector('#overlay .dt h2');
        const vt = await p.evaluate(() => { const a = [...document.querySelectorAll('#overlay .dt-book a')].find(x => /View trip/.test(x.textContent)); return a ? a.getAttribute('href') : ''; });
        await p.click('#overlay .dt-book a:has-text("View trip")'); await p.waitForTimeout(800);
        const tid = await p.evaluate(() => JSON.parse(localStorage.getItem('hoggy.v1')).trips[0].id), h = await p.evaluate(() => location.hash);
        check('3', tag, '"In trips" is now "View trip" and opens that trip', vt === '#/trips/' + tid && h === '#/trips/' + tid, vt + ' -> ' + h);
        const pc = p.locator('nav.subnav a:text("Plan & costs")'); if (await pc.count()) { await pc.click(); await p.waitForSelector('[data-testid="checklist"]'); }
        const cl = await p.evaluate(() => (document.querySelector('[data-testid="checklist"]') || {}).textContent || '');
        check('3', tag, 'the trip\'s checklist says "To book" before the event, never "Missing"', /To book/.test(cl) && !/Missing/.test(cl), cl.replace(/\s+/g, ' ').slice(0, 80));
        await shot(p, '3-trip-checklist'); await ctx.close();
        const pg = await (await fetch(B + '/conferences/anzca-asm')).text();
        check('3', tag, 'the server page\'s button is "Event page" with the event\'s path', /href="https:\/\/www\.anzca\.edu\.au\/events-and-courses\/2027-anzca-annual-scientific-meeting-\(asm\)"[^>]*>Event page/.test(pg));
      }

      if (want('4')) {
        /* item 4: CPD for the doctor's country: the 50-hour target in Australia only, the NZ block in NZ only, currency from
           the country at sign-up, and an entry over 24 hours asked about once */
        for (const [who, tz, goal, nzBlock] of [['AU (Sydney)', 'Australia/Sydney', true, false], ['NZ (Auckland)', 'Pacific/Auckland', false, true], ['UK (London)', 'Europe/London', false, false]]) {
          const { ctx, p } = await open({ timezoneId: tz });
          await p.goto(B + '/#/cpd'); await p.waitForSelector('.cpd-top'); const t = await p.textContent('#main');
          check('4', tag, `${who}: ${goal ? '"of 50 hrs"' : 'no hour target ("hrs this year")'}; ${nzBlock ? 'the' : 'no'} New Zealand block`, (goal ? /of 50 hrs/.test(t) : /hrs this year/.test(t) && !/of 50/.test(t)) && /New Zealand requirements/.test(t) === nzBlock, t.match(/(of 50 hrs|hrs this year)/) ? t.match(/(of 50 hrs|hrs this year)/)[0] : '');
          if (goal) {
            await p.click('.page-head [data-act=addcpd]'); await p.waitForSelector('#overlay #c1'); await p.fill('#c1', 'Conference week'); await p.fill('#c3', '30'); await p.selectOption('#c4', 'edu');
            await p.click('#sf button[type=submit]'); await p.waitForTimeout(300);
            const w = await p.evaluate(() => { const e = document.querySelector('#cpdHrs'); return e && !e.hidden ? e.textContent : ''; }), n0 = await p.evaluate(() => (JSON.parse(localStorage.getItem('hoggy.v1') || '{"cpd":[]}').cpd || []).length);
            await shot(p, '4-cpd-24h'); await axe(p, 'add CPD, over 24 hours');
            await p.click('#sf button[type=submit]'); await p.waitForSelector('#overlay', { state: 'hidden' });
            const n1 = await p.evaluate(() => JSON.parse(localStorage.getItem('hoggy.v1')).cpd.length);
            check('4', tag, 'an entry of 30 hours is asked about once ("30 hours in one entry? Save again to keep it."), then saved', w === '30 hours in one entry? Save again to keep it.' && n0 === 0 && n1 === 1, w);
          }
          if (!goal && !nzBlock) { await side(p, '4 uk'); await axe(p, 'CPD UK'); await shot(p, '4-cpd-uk'); }
          await ctx.close();
        }
        const { ctx, p } = await open({ timezoneId: 'Pacific/Auckland' });
        await p.goto(B + '/#/home'); await p.waitForSelector('.hero-intro [data-act="register"]'); await p.click('.hero-intro [data-act="register"]'); await p.waitForSelector('#au4');
        await p.fill('#au1', 'Dr Kiwi'); await p.fill('#au2', `r3-${tag}-${Date.now()}@example.com`); await p.fill('#au3', 'correct-horse-battery-3'); await p.selectOption('#au4', 'General Practice');
        await p.selectOption('#au5', 'New Zealand'); await p.waitForSelector('#au6 option:text("Canterbury")', { state: 'attached' }); await p.selectOption('#au6', 'Canterbury'); await p.click('#asub'); await p.waitForSelector('.getstarted');
        const tile = await p.textContent('.dash-cpd'); await p.evaluate(() => { location.hash = '#/settings/travel'; }); await p.waitForSelector('#pcu');
        check('4', tag, 'an NZ GP: currency NZD, no hour target on Home', await p.inputValue('#pcu') === 'NZD' && /h this year/.test(tile) && !/of 50/.test(tile), tile.replace(/\s+/g, ' '));
        await ctx.close();
      }

      if (want('5')) {
        /* item 5: one count on Home, Discover and /about, in Sydney and in London; one course-dates number on Home and Courses;
           the listed course dates under Courses */
        const aboutHtml = await (await fetch(B + '/about')).text(), about = (aboutHtml.match(/<p>([\d,]+) upcoming conferences/) || [])[1], aboutCd = (aboutHtml.match(/ · ([\d,]+) course dates/) || [])[1];
        for (const tz of ['Australia/Sydney', 'Europe/London']) {
          const { ctx, p } = await open({ timezoneId: tz });
          await p.goto(B + '/'); await p.waitForSelector('.live-grid'); await p.waitForTimeout(600);
          const home = await p.evaluate(() => [...document.querySelectorAll('.live-grid > div')].map(d => [d.querySelector('dt').textContent, d.querySelector('dd').firstChild.textContent]));
          const hc = (home.find(x => x[0] === 'Upcoming conferences') || [])[1], hd = (home.find(x => x[0] === 'Course dates') || [])[1];
          await p.evaluate(() => { location.hash = '#/discover'; }); await p.waitForSelector('#results > article.card'); const disc = (await p.textContent('.page-head .note')).split(' ')[0];
          check('5', tag, `${tz}: Home, Discover and /about say the same number of conferences`, hc && hc === disc && disc === about, `${hc} / ${disc} / ${about}`);
          await p.evaluate(() => { location.hash = '#/courses'; }); await p.waitForSelector('#cq'); await p.waitForTimeout(800);
          const foot = await p.evaluate(() => [...document.querySelectorAll('#main p.note')].map(e => e.textContent).find(t => /course dates · /.test(t)) || '');
          check('5', tag, `${tz}: one course-dates number (Home "Course dates" = Courses = /about)`, hd && foot.startsWith(hd + ' course dates') && aboutCd === hd, `${hd} / ${foot.slice(0, 30)} / ${aboutCd}`);
          if (tz === 'Australia/Sydney') {
            await p.selectOption('#cPlace', '').catch(async () => { await p.click('[data-act=filters]'); await p.selectOption('#cPlace', ''); });
            await p.waitForSelector('#cdH2', { timeout: 8000 }).catch(() => { });
            const sec = await p.evaluate(() => { const h = document.querySelector('#cdH2'); return h ? [h.textContent, h.parentElement.querySelector('.count').textContent, document.querySelectorAll('[aria-labelledby=cdH2] .course-card').length] : []; });
            check('5', tag, 'Courses, all countries: "Listed course dates" lists them, one card per course', sec.length && sec[2] > 0 && /course.* · [\d,]+ dates?/.test(sec[1]), sec.join(' | '));
            await p.locator('#cdH2').scrollIntoViewIfNeeded(); await side(p, '5 courses'); await axe(p, 'courses with listed dates'); await shot(p, '5-courses-listed-dates');
            await p.fill('#cq', 'CAEP AIME Airway'); await p.waitForTimeout(800);
            const c2 = await p.evaluate(() => [...document.querySelectorAll('[aria-labelledby=cdH2] .course-card .card-where')].map(e => e.textContent));
            check('5', tag, 'a course search there finds a listed course ("CAEP AIME Airway": one card with its dates)', c2.length === 1 && /\d+ dates?$/.test(c2[0]), c2.join(' | '));
          }
          await ctx.close();
        }
      }

      if (want('s1')) {
        /* S1: a past window says so; in the search sheet, "Australia & NZ" and "Anywhere" are one choice with the switch */
        const { ctx, p } = await open();
        for (const h of ['#/discover?q=january%202026', '#/discover?from=2026-01&to=2026-06']) {
          await p.goto(B + '/' + h); await p.waitForSelector('#results .empty, #results > article.card'); await p.waitForTimeout(500);
          const t = await p.textContent('#results');
          check('s1', tag, `${h.split('?')[1]}: "That\u2019s in the past" with "Any time"`, /That\u2019s in the past/.test(t) && await p.locator('#results [data-act=anytime]').count() === 1, t.slice(0, 40));
        }
        await shot(p, 's1-past'); await p.click('#results [data-act=anytime]'); await p.waitForTimeout(500);
        check('s1', tag, '"Any time" clears the dates and lists conferences', await p.locator('#results > article.card').count() > 0 && !/from=|to=/.test(await p.evaluate(() => location.hash)));
        await p.goto(B + '/#/discover'); await p.waitForSelector('#results > article.card'); await p.click('[data-act="searchsheet"]'); await p.waitForSelector('#overlay .ssheet');
        const lit = () => p.evaluate(() => [...document.querySelectorAll('#sWhereL button[aria-pressed=true]')].map(b => b.querySelector('b').textContent));
        const a1 = await lit(), n1 = await p.textContent('#sShow');
        await p.click('#sWhereL button[data-v=""]'); await p.waitForTimeout(400); const a2 = await lit(), n2 = await p.textContent('#sShow');
        check('s1', tag, 'search sheet: "Australia & NZ" lit with the switch on; "Anywhere" switches it off and the count follows', JSON.stringify(a1) === '["Australia & NZ"]' && JSON.stringify(a2) === '["Anywhere"]' && n1 !== n2, `${a1} ${n1} -> ${a2} ${n2}`);
        await axe(p, 'search sheet, where'); await shot(p, 's1-where'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        check('s1', tag, 'the page\'s switch agrees (Anywhere)', await p.getAttribute('#scopeRow [data-act=scope][data-v=""]', 'aria-pressed') === 'true');
        await side(p, 's1'); await ctx.close();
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
