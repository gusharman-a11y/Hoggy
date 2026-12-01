'use strict';
/* Improve round 1 (docs/pm/improve-backlog.md items 1 to 5) in a real browser, at 390x844 and 1280x900: each item's
   done-check, 0 console errors, no sideways scroll, screenshots in docs/pm/shots/improve-r1/ (deviceScaleFactor 1).
   Not part of npm test:  node tests/e2e/improve-r1.js [item numbers, default all]
   Starts its own server on a throwaway SQLite folder. Exits 1 on any failed check. */
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const ROOT = path.join(__dirname, '..', '..'), SHOTS = path.join(ROOT, 'docs/pm/shots/improve-r1');
const ITEMS = process.argv.slice(2).map(Number).filter(Boolean);
const want = n => !ITEMS.length || ITEMS.includes(n);
const SIZES = [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 900 }]];

async function startServer(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-imp-')), port = 21000 + Math.floor(Math.random() * 20000);
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', HOGGY_DATA: dir, DATABASE_URL: '', ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(B + '/healthz')).ok) return { B, srv, dir }; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start: ' + log);
}

const results = [];
const check = (item, tag, name, ok, detail = '') => { results.push({ item, tag, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} [${item}] ${tag} · ${name}${detail ? ' · ' + detail : ''}`); };
const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false });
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
        await p3.route('**/api/conferences?view=slim', async r => { await new Promise(x => setTimeout(x, 1500)); await r.continue(); });
        await p3.goto(B + '/#/home'); await p3.waitForSelector('#main h1');
        const skel = await p3.locator('#main .card.skel').count();
        check(3, tag, 'Home draws its title and skeleton shelves before the list arrives', skel > 0 && await p3.locator('#hq').count() === 1, skel + ' placeholders');
        await shot(p3, `${tag}-3-home-skeleton`);
        await p3.waitForSelector('#main .shelf article.card:not(.skel)', { timeout: 15000 }); await shot(p3, `${tag}-3-home-loaded`);
        await p3.waitForTimeout(1500);
        check(3, tag, 'the conference list is requested once', lists.filter(u => /view=slim|data\/conferences\.js/.test(u)).length === 1, lists.join(' '));
        /* a conference page fetches its full row: dates quote and source */
        await p3.evaluate(() => { location.hash = '#/discover'; }); await p3.waitForSelector('#results article.card');
        await p3.fill('#q', 'emergency sydney'); await p3.waitForTimeout(400);
        await p3.click('#results article.card[data-id="swan-trauma-conference-2027"] .card-link'); await p3.waitForSelector('#overlay .dt');
        const sheet = await p3.textContent('#overlay');
        check(3, tag, 'conference page has the full row (quote, blurb)', /“.+”/.test(sheet) && lists.some(u => /ids=swan-trauma-conference-2027/.test(u)), sheet.slice(0, 0));
        await p3.click('#overlay [data-act=plan]'); await p3.waitForTimeout(500);
        await p3.reload(); await p3.waitForSelector('#main h1'); await p3.evaluate(() => { location.hash = '#/trips'; }); await p3.waitForTimeout(2500);
        const kept = await p3.evaluate(() => JSON.parse(localStorage.getItem('hoggy.v1')).trips.map(t => t.confId));
        check(3, tag, 'a planned trip survives a reload (not dropped before the list arrives)', kept.includes('swan-trauma-conference-2027') && /SWAN/.test(await p3.textContent('#main')), kept.join(','));
        await p3.close();
        /* no API: the bundled list, loaded only then */
        const p4 = await ctx.newPage(); p4.on('pageerror', e => errors.push(String(e)));
        await p4.route('**/api/conferences?view=slim', r => r.abort());
        await p4.goto(B + '/#/discover'); await p4.waitForSelector('#results article.card:not(.skel)', { timeout: 30000 });
        check(3, tag, 'API down: the bundled list is used', await p4.locator('#results article.card').count() > 0);
        await p4.close();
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
