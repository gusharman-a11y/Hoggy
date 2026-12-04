'use strict';
/* End to end, in a real browser (itinerary spec, slice 2 done-check): a signed-in doctor plans a Brisbane conference trip,
   opens the trip page, and types in a flight, a stay and a hire car. Checks the timeline order, the zones and the zone
   note, the connector with its preset mode, the exact Google and Apple Maps URLs, the directions sheet, Next up on the
   ticket and on Home, the zone picker when a place is ambiguous (review r1b 3.2), the country default (3.1), trip dates
   beyond 7 days with the folded day list, and "Match my flights". Runs at 390x844 and 1280x900, light and dark; fails on
   any console error, horizontal scroll (also at 360 wide) or serious/critical axe finding. Screenshots at device scale 1.
     NODE_PATH=/opt/node-tools/node_modules node tests/e2e/itinerary-trip.js [screenshot dir] */
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict');
const ROOT = path.join(__dirname, '..', '..'), AXE = require.resolve('axe-core/axe.min.js', { paths: [ROOT] });
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-shots-')); fs.mkdirSync(OUT, { recursive: true });
const CONF = { id: 'australian-lung-cancer-conference-2027', name: 'Australian Lung Cancer Conference 2027', start: '2027-02-17', end: '2027-02-19' };
const UK = { id: 'bsg-gut-microbiota-for-health-conference-2027', name: 'BSG Gut Microbiota for Health Conference 2027' };
const PW = 'correct-horse-battery';
/* the expected directions: Brisbane Airport -> the hotel by hire car (spec 5.5) */
const HOTEL = { name: 'Sofitel Brisbane Central', addr: '249 Turbot St, Brisbane City QLD 4000' };
const GOOGLE = 'https://www.google.com/maps/dir/?api=1&origin=Brisbane%20International%20Airport%20(BNE)&destination=Sofitel%20Brisbane%20Central%2C%20249%20Turbot%20St%2C%20Brisbane%20City%20QLD%204000&travelmode=driving';
const APPLE = 'https://maps.apple.com/?saddr=Brisbane%20International%20Airport%20(BNE)&daddr=Sofitel%20Brisbane%20Central%2C%20249%20Turbot%20St%2C%20Brisbane%20City%20QLD%204000&dirflg=d';

/* the text of a PDF, by pdftotext when the machine has it (null otherwise: the page checks above still run) */
function pdfText(file) { const r = require('node:child_process').spawnSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' }); return r.status === 0 ? r.stdout : null; }
let DIR = ''; const INBOUND_SECRET = 'e2e-inbound-secret-0123456789abcdef';
async function startServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-e2e-')), port = require('../_port.js').freePort();
  DIR = dir;
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', HOGGY_INBOUND_SECRET: INBOUND_SECRET, HOGGY_DATA: dir, DATABASE_URL: '', HOGGY_ADMIN_KEY: '', HOGGY_ADMINS: '', ANTHROPIC_API_KEY: '' }; delete env.HOGGY_MAIL_LIVE;
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  const B = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(B + '/healthz')).ok) return { B, srv, log: () => log }; } catch (e) { } await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start: ' + log);
}

async function run(browser, B, vp, scheme, tag) {
  const errors = [], axeHits = [], ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: scheme, bypassCSP: true }), p = await ctx.newPage();
  const firstLoad = [], dialogs = [];
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push('pageerror ' + e.message));
  p.on('request', r => firstLoad.push(r.url())); p.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  const noScroll = async where => {
    for (const w of vp.width < 900 ? [vp.width, 360] : [vp.width]) {
      if (w !== vp.width) await p.setViewportSize({ width: w, height: vp.height });
      const x = await p.evaluate(() => { const wide = []; document.querySelectorAll('body *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('.seg,.chips,.mt-chips,.shelf-row')) wide.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${Math.round(r.right)}px`); }); return [document.documentElement.scrollWidth, innerWidth, wide.slice(0, 6)]; });
      assert.ok(x[0] <= x[1], `${tag} ${where} @${w}: horizontal scroll ${x[0]} > ${x[1]} (${x[2].join(', ')})`);
      if (w !== vp.width) await p.setViewportSize(vp);
    }
  };
  /* review r3 fixes 1 and 7: a control's right edge inside the viewport, at the run's width and at 360 on phones */
  const inView = async (sel, what) => { for (const w of vp.width < 900 ? [vp.width, 360] : [vp.width]) { if (w !== vp.width) await p.setViewportSize({ width: w, height: vp.height }); const r = await p.locator(sel).first().evaluate(e => [Math.round(e.getBoundingClientRect().right), innerWidth]); assert.ok(r[0] <= r[1], `${tag} ${what} @${w}: right edge ${r[0]} > ${r[1]}`); if (w !== vp.width) await p.setViewportSize(vp); } };
  /* review r3 fix 6: tap targets 44 px or more */
  const tall = async (sel, what) => { const hs = await p.locator(sel).evaluateAll(es => es.filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().height))); assert.ok(hs.length, what + ' present'); assert.ok(hs.every(h => h >= 44), `${tag} ${what}: heights ${hs}`); };
  const axe = async where => { await p.waitForTimeout(300); await p.addScriptTag({ path: AXE }); const v = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id + ' ' + v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | '))); for (const x of v) axeHits.push(`${where}: ${x}`); };
  const shot = async name => { await p.waitForSelector('.toast', { state: 'detached' }).catch(() => { }); await p.screenshot({ path: path.join(OUT, `${name}-${tag}.png`) }); };
  const go = async hash => { await p.evaluate(h => { location.hash = h; }, hash); await p.waitForTimeout(300); };
  const api = (m, u, data) => p.evaluate(async ([m, u, data]) => { const r = await fetch(u, { method: m, headers: { 'X-Requested-With': 'hoggy', 'Content-Type': 'application/json' }, body: data ? JSON.stringify(data) : undefined }); return r.json(); }, [m, u, data]);

  /* sign up (API), then plan the Brisbane and the Birmingham conferences from Discover */
  await p.goto(B + '/#/home'); await p.waitForSelector('#main h1');
  assert.ok(!firstLoad.some(u => /airports\.json|place-tz\.json|itin-doors\.js|itin-share\.js/.test(u)), 'the airport tables, the import doors and the share sheet are not in the first load');
  const myEmail = `trip.${tag}.${Date.now()}@example.com`;
  await api('POST', '/api/register', { email: myEmail, password: PW, name: 'Dr Sam Example' }); /* the name on the wallet pass, so it files itself */
  await p.reload(); await p.waitForSelector('#main h1');
  for (const c of [CONF, UK]) {
    await go('#/discover'); await p.fill('#q', c.name); await p.click(`.card[data-id="${c.id}"]`); await p.click(`.sheet [data-act="plan"][data-id="${c.id}"]`);
    await p.waitForSelector('#overlay', { state: 'hidden' }).catch(() => { });
  }
  await go('#/trips');
  const ticket = p.locator(`.ticket:has(a.ticket-link:text("${CONF.name}"))`); await ticket.waitFor();
  const tripId = await ticket.getAttribute('data-trip'), ukId = await p.locator(`.ticket:has(a.ticket-link:text("${UK.name}"))`).getAttribute('data-trip');
  assert.equal(await ticket.locator('.next-up').count(), 0, 'no Next up before any item');
  await shot('r3-trips-empty');
  await ticket.locator('a.ticket-link').click(); await p.waitForSelector('.it-empty');
  assert.match(await p.textContent('#main'), /No bookings yet/);
  assert.match(await p.textContent('.it-dh'), /Wed 17 Feb\s*Day 1 of 3/, 'conference days show before any booking');
  await noScroll('trip page, empty'); await axe('trip page empty'); await shot('r3-trip-empty');

  /* Add booking opens S3 (slice 3); "Type it in" opens the kind picker */
  const addKind = async k => { await p.click('[data-act="it-add"] >> nth=0'); await p.click('.it-add [data-act="it-type"]'); await p.click(`[data-act="it-kind"][data-k="${k}"]`); await p.waitForSelector('#itf'); };
  /* a flight: Sydney 07:05 AEDT -> Brisbane 07:35 AEST (1 h 30 min), the day before the conference */
  await addKind('flight'); await axe('edit sheet: flight');
  /* review r3 fix 5: From and To search by town and airport name; a choice fills the code; nothing found says so */
  await p.fill('#f_from', 'Sydney'); assert.equal(await p.locator('#itAir option').first().getAttribute('value'), 'SYD');
  await p.fill('#f_to', 'sunshine'); assert.deepEqual(await p.locator('#itAir option').evaluateAll(o => o.map(x => x.value)), ['MCY']);
  await p.fill('#f_to', 'Atlantis'); await p.click('#itf [type=submit]'); assert.equal(await p.textContent('#f_to-e'), 'Unknown airport');
  await p.fill('#f_to', 'Sydney'); await p.click('#itf [type=submit]'); assert.equal(await p.textContent('#f_to-e'), 'Choose an airport: SYD, WSI', 'r3b C: the message names the matches');
  await p.fill('#f_to', 'sunshine'); await p.press('#f_to', 'Tab'); assert.equal(await p.inputValue('#f_to'), 'MCY', 'r3b C: one match fills in on leaving the box');
  assert.equal(await p.locator('#itf').count(), 1, 'not saved');
  await p.fill('#f_flight', 'qf 504'); await p.fill('#f_provider', 'Qantas'); await p.fill('#f_from', 'SYD'); await p.fill('#f_to', 'BNE');
  await p.fill('#f_start', '2027-02-16T07:05'); await p.fill('#f_end', '2027-02-16T07:35');
  await p.fill('#f_ref', 'q7xk2m'); await p.fill('#f_seat', '14C');
  assert.equal(await p.textContent('#z_start'), 'AEDT'); assert.equal(await p.textContent('#z_end'), 'AEST');
  await noScroll('edit sheet'); await shot('r3-edit-flight');
  /* arrival before departure is refused under the field */
  await p.fill('#f_end', '2027-02-16T05:00'); await p.click('#itf [type=submit]');
  assert.equal(await p.textContent('#f_end-e'), 'Arrives before it leaves');
  /* review r3 fix 9: the message is tied to its box */
  assert.equal(await p.getAttribute('#f_end', 'aria-invalid'), 'true'); assert.match(await p.getAttribute('#f_end', 'aria-describedby'), /\bf_end-e\b/);
  assert.deepEqual(await p.locator('#itf input:not([type=hidden])').evaluateAll(es => es.filter(e => !e.getAttribute('aria-describedby')).map(e => e.id)), [], 'every input points at its message');
  await p.fill('#f_end', '2027-02-16T07:35'); assert.equal(await p.getAttribute('#f_end', 'aria-invalid'), null, 'cleared once fixed');
  await p.click('#itf [type=submit]'); await p.waitForSelector('#itf', { state: 'detached' });

  /* a stay, typed on an Australian trip: the country default resolves it (review r1b 3.1), no picker */
  await addKind('stay');
  assert.equal(await p.inputValue('#f_cc'), 'AU', 'the conference country is the default');
  await p.fill('#f_name', HOTEL.name); await p.fill('#f_addr', HOTEL.addr); await p.fill('#f_sd', '2027-02-16'); await p.fill('#f_ed', '2027-02-19'); await p.fill('#f_ref', '7712345');
  assert.equal(await p.isVisible('#z_stay-p'), false, 'no zone picker'); assert.equal(await p.textContent('#z_stay'), 'AEST');
  await p.click('#itf [type=submit]'); await p.waitForSelector('#itf', { state: 'detached' });

  /* a hire car picked up at Brisbane Airport after landing */
  await addKind('car');
  await p.fill('#f_provider', 'Avis'); await p.fill('#f_from', 'BNE'); await p.fill('#f_to', 'BNE'); await p.fill('#f_start', '2027-02-16T08:15'); await p.fill('#f_end', '2027-02-19T16:00'); await p.fill('#f_ref', 'AV12345');
  await p.click('#itf [type=submit]'); await p.waitForSelector('#itf', { state: 'detached' });

  /* the timeline: order, zones, the zone note, the connector preset to the hire car */
  const day = p.locator('.it-day[data-date="2027-02-16"] .it-rows > li');
  assert.deepEqual(await day.evaluateAll(ls => ls.map(l => l.dataset.role)), ['leg', 'zone', 'connector', 'pickup', 'checkin']);
  const rows = await day.allTextContents();
  assert.match(rows[0], /7:05 am AEDT Sydney SYD\s*→\s*to\s*7:35 am AEST Brisbane BNE/); assert.match(rows[0], /Qantas QF 504 · 1 h 30 min/); assert.match(rows[0], /Ref Q7XK2M · Seat 14C/);
  assert.match(rows[1], /Brisbane −1 h/); assert.match(rows[2], /Brisbane Airport → Sofitel Brisbane Central/); assert.match(rows[2], /Hire car/);
  assert.match(rows[3], /8:15 am AEST · Pick up · Avis/); assert.match(rows[4], /Check in · Sofitel Brisbane Central/); assert.match(rows[4], /3 nights · Ref 7712345/);
  const conn = p.locator('.it-day[data-date="2027-02-16"] .it-conn');
  assert.equal(await conn.locator('a[data-maps=google]').getAttribute('href'), GOOGLE);
  assert.equal(await conn.locator('a[data-maps=apple]').getAttribute('href'), APPLE);
  assert.equal(await conn.locator('a[data-maps=google]').getAttribute('rel'), 'noopener noreferrer'); assert.equal(await conn.locator('a[data-maps=google]').getAttribute('target'), '_blank');
  assert.deepEqual(await p.locator('.it-day').evaluateAll(ds => ds.map(d => d.dataset.date)), ['2027-02-16', '2027-02-17', '2027-02-18', '2027-02-19']);
  assert.deepEqual(await p.locator('.it-day[data-date="2027-02-19"] .it-rows > li').evaluateAll(ls => ls.map(l => l.dataset.role)), ['checkout', 'confday', 'return']);
  await noScroll('timeline'); await axe('timeline'); await shot('r3-timeline');
  if (vp.width < 900) {
    await tall('.it-seg a', 'Itinerary and Plan & costs'); await tall('.it-conn [data-act=it-mode]', 'Set transport'); await tall('.it-maps a', 'Google and Apple Maps');
    await tall('[data-act=it-dir]', 'Directions'); await tall('[data-act=it-venue]', 'Add venue');
  }
  await p.locator('.it-day[data-date="2027-02-16"]').scrollIntoViewIfNeeded(); await shot('r3-timeline-day1');

  /* the stay's directions sheet: from the airport and from here */
  await p.click('.it-row[data-role=checkin] [data-act="it-dir"]'); await p.waitForSelector('.it-dirs');
  assert.deepEqual(await p.locator('.it-dlist li > span').allTextContents(), ['From Brisbane Airport', 'From here']);
  assert.equal(await p.locator('.it-dlist li:nth-child(1) a[data-maps=google]').getAttribute('href'), GOOGLE.replace('&travelmode=driving', ''));
  assert.equal(await p.locator('.it-dlist li:nth-child(2) a[data-maps=apple]').getAttribute('href'), 'https://maps.apple.com/?daddr=Sofitel%20Brisbane%20Central%2C%20249%20Turbot%20St%2C%20Brisbane%20City%20QLD%204000');
  await axe('directions sheet'); await shot('r3-directions'); await p.keyboard.press('Escape'); await p.click('.it-dirs [data-act=close]').catch(() => { });

  /* the detail sheet (S4) */
  await p.click('.it-row[data-role=leg] .it-main'); await p.waitForSelector('.it-sheet .it-dl');
  assert.match(await p.textContent('.it-dl'), /FlightQF 504/); assert.match(await p.textContent('.it-dl'), /SourceYou/);
  if (vp.width < 900) await tall('.it-sheet [data-act=it-move], .it-sheet .btn', 'sheet buttons, Move');
  await axe('detail sheet'); await shot('r3-detail'); await p.click('.it-sheet [data-act=close]');

  /* review r1b 3.2: a hotel name in two cities gets the picker at once; picking Sydney saves it with review 0 */
  await addKind('stay'); await p.fill('#f_name', 'Darwin Hotel Sydney'); await p.fill('#f_sd', '2027-02-19'); await p.fill('#f_ed', '2027-02-20');
  assert.equal(await p.isVisible('#z_stay-p'), true, 'the zone picker shows straight away');
  assert.equal(await p.locator('#z_stay-s option').nth(1).getAttribute('value'), 'Australia/Brisbane', "the trip's zone first");
  await p.click('#itf [type=submit]'); assert.equal(await p.textContent('#f_form-e'), 'Pick a time zone', 'no silent save');
  await shot('r3-zone-picker');
  await p.selectOption('#z_stay-s', 'Australia/Sydney'); await p.click('#itf [type=submit]'); await p.waitForSelector('#itf', { state: 'detached' });
  const all = (await api('GET', '/api/itinerary?trip=' + tripId)).items, dh = all.find(i => i.title === 'Darwin Hotel Sydney');
  assert.deepEqual([dh.startTz, dh.review], ['Australia/Sydney', 0]);
  assert.equal(all.find(i => i.title === HOTEL.name).startTz, 'Australia/Brisbane');
  assert.deepEqual(all.map(i => i.review), [0, 0, 0, 0], 'nothing waits in review');
  /* review r3 fix 3: Edit keeps the picked zone; adding a reference saves without touching the picker */
  await p.click('.it-row[data-id="' + dh.id + '"] .it-main >> nth=0'); await p.click('.it-sheet [data-act=it-edit]'); await p.waitForSelector('#itf');
  assert.equal(await p.inputValue('#z_stay-s'), 'Australia/Sydney', 'the stored zone is selected');
  await p.fill('#f_ref', 'DH4455'); await p.click('#itf [type=submit]'); await p.waitForSelector('#itf', { state: 'detached' });
  const dh2 = (await api('GET', '/api/itinerary?trip=' + tripId)).items.find(i => i.id === dh.id);
  assert.deepEqual([dh2.providerRef, dh2.startTz, dh2.review], ['DH4455', 'Australia/Sydney', 0]);
  /* review r3 fix 4: a place outside the short list: "Not listed" saves it with no zone, shown with Check */
  await addKind('stay'); await p.fill('#f_name', 'Halekulani'); await p.fill('#f_addr', 'Honolulu'); await p.fill('#f_sd', '2027-02-20'); await p.fill('#f_ed', '2027-02-21');
  assert.equal(await p.locator('#z_stay-s option').last().textContent(), 'Not listed');
  await p.selectOption('#z_stay-s', 'none'); await p.click('#itf [type=submit]'); await p.waitForSelector('#itf', { state: 'detached' });
  const hk = (await api('GET', '/api/itinerary?trip=' + tripId)).items.find(i => i.title === 'Halekulani');
  assert.deepEqual([hk.startTz, hk.review], [null, 1]);
  assert.match(await p.textContent('.it-row[data-id="' + hk.id + '"][data-role=checkin]'), /Check/);
  /* r3b D: why it waits, on the detail sheet */
  await p.click('.it-row[data-id="' + hk.id + '"][data-role=checkin] .it-main'); await p.waitForSelector('.it-sheet .it-why');
  assert.deepEqual(await p.locator('.it-sheet .it-why').allTextContents(), ['Time zone not known']);
  /* r3b A: editing it opens on "Not listed", and saves without asking again */
  await p.click('.it-sheet [data-act=it-edit]'); await p.waitForSelector('#itf'); assert.equal(await p.inputValue('#z_stay-s'), 'none');
  await p.fill('#f_ref', 'HK2290'); await p.click('#itf [type=submit]'); await p.waitForSelector('#itf', { state: 'detached' });
  assert.deepEqual((await api('GET', '/api/itinerary?trip=' + tripId)).items.filter(i => i.title === 'Halekulani').map(i => [i.providerRef, i.startTz]), [['HK2290', null]]);
  /* r3b B: a typed event at a place with no known zone saves without review */
  await addKind('event'); await p.fill('#f_title', 'Hospital tour'); await p.fill('#f_venue', 'St Elsewhere'); await p.fill('#f_sd', '2027-02-18'); await p.fill('#f_ed', '2027-02-18');
  await p.click('#itf [type=submit]'); await p.waitForSelector('#itf', { state: 'detached' });
  assert.equal((await api('GET', '/api/itinerary?trip=' + tripId)).items.find(i => i.title === 'Hospital tour').review, 0);

  /* slice 3: S3 (Add booking). An uploaded wallet pass files itself */
  await p.click('[data-act="it-add"] >> nth=0'); await p.waitForSelector('.it-add');
  assert.deepEqual(await p.locator('.it-door h3').allTextContents(), ['Email import: coming soon', 'Upload a file', 'Paste text', 'Type it in']);
  await noScroll('add sheet'); await axe('add sheet (S3)'); await shot('r6-add-sheet');
  await p.setInputFiles('#itUp', path.join(ROOT, 'tests/fixtures/itinerary/structured/boarding-pass.pkpass'));
  await p.waitForSelector('.it-add', { state: 'detached' }); await p.waitForSelector('.toast:text("Added · QF 527")');
  const qf527 = (await api('GET', '/api/itinerary?trip=' + tripId)).items.find(i => (i.details || {}).flight === 'QF527');
  assert.deepEqual([qf527.review, qf527.confidence, qf527.fieldsSrc.startLocal.label], [0, 'high', 'Wallet pass']);
  assert.match(await p.textContent(`.it-row[data-id="${qf527.id}"]`), /5:00 pm AEST Brisbane BNE\s*→\s*to\s*7:35 pm AEDT Sydney SYD/);
  /* a pasted itinerary lands in Needs review (S5), filled in */
  await p.click('[data-act="it-add"] >> nth=0'); await p.waitForSelector('.it-add');
  await p.fill('#itPaste', fs.readFileSync(path.join(ROOT, 'tests/fixtures/itinerary/other-doors/pasted-itinerary.txt'), 'utf8')); await p.click('[data-act="it-read"]');
  await p.waitForSelector('.it-review .it-card');
  const cards = p.locator('.it-review .it-card');
  assert.equal(await cards.count(), 2);
  assert.match(await cards.nth(0).textContent(), /QF 520/); assert.match(await cards.nth(0).textContent(), /Check details/); assert.match(await cards.nth(0).textContent(), /Ref\s*L2MQ9X/); assert.match(await cards.nth(0).textContent(), /Pasted text/);
  /* review r5 fix 9: every card says why it waits */
  for (let k = 0; k < 2; k++) assert.ok((await cards.nth(k).locator('.it-why').allTextContents()).includes('Read from the text, not from booking data: check each detail'), 'card ' + k + ' has its why line');
  /* review r10 fix 5: the Original link is a 44 px target */
  for (let k = 0; k < 2; k++) { const bb = await cards.nth(k).locator('a[download]').boundingBox(); assert.ok(bb && bb.height >= 44, `Original link ${bb && bb.height} px tall`); }
  await noScroll('needs review'); await axe('needs review (S5)'); await shot('r6-needs-review');
  /* "Not mine" removes one (and keeps the other's file); "Looks right" files the other */
  const c520 = await cards.nth(0).getAttribute('data-id'), c535 = await cards.nth(1).getAttribute('data-id');
  await p.click(`.it-card[data-id="${c520}"] [data-act="it-rv-no"]`); await p.waitForSelector(`.it-card[data-id="${c520}"]`, { state: 'detached' });
  await p.click(`.it-card[data-id="${c535}"] [data-act="it-rv-ok"]`); await p.waitForSelector('.it-review .note:text("Nothing to check")');
  const after = (await api('GET', '/api/itinerary?trip=' + tripId)).items;
  assert.ok(!after.some(i => i.id === c520)); assert.equal(after.find(i => i.id === c535).review, 0);
  await p.click('.it-review [data-act=close]');
  /* review r5c M1 and r5 fix 9: booking data hidden in an email fills the bookings but never files them; each waits and
     says why, on S5 and the detail sheet (the PM's Expedia package: its text gives only the itinerary number) */
  const WHY_MARKUP = 'Read from the email’s hidden booking data: check each detail';
  await p.click('[data-act="it-add"] >> nth=0'); await p.waitForSelector('.it-add');
  await p.setInputFiles('#itUp', path.join(ROOT, 'tests/fixtures/itinerary-r5/expedia/graph-package-raw.eml'));
  await p.waitForSelector('.it-review .it-card');
  const mk = p.locator('.it-review .it-card'); assert.equal(await mk.count(), 3);
  for (let k = 0; k < 3; k++) assert.ok((await mk.nth(k).locator('.it-why').allTextContents()).includes(WHY_MARKUP), 'card ' + k + ' says why');
  await shot('r8-markup-waits');
  const pkg = (await api('GET', '/api/itinerary?trip=' + tripId)).items.filter(i => i.review && ((i.details || {}).flight === 'QF739' || (i.details || {}).flight === 'QF741' || i.title === 'Ovolo Woolloomooloo'));
  assert.equal(pkg.length, 3, 'all three wait');
  const qf739 = pkg.find(i => (i.details || {}).flight === 'QF739');
  await p.click('.it-review [data-act=close]');
  await p.click(`.it-row[data-id="${qf739.id}"] .it-main >> nth=0`); await p.waitForSelector('.it-sheet .it-why');
  assert.ok((await p.locator('.it-sheet .it-why').allTextContents()).includes(WHY_MARKUP), 'the detail sheet too');
  await p.click('.it-sheet [data-act=close] >> nth=0');
  for (const i of pkg) await api('DELETE', '/api/itinerary/items/' + i.id);
  await p.reload(); /* the app reloads the list it holds */
  /* review r5 fixes 6 and 7: a patient letter creates nothing and is not kept; no "Keep file" */
  const nSrc = (await api('GET', '/api/itinerary')).sources.length;
  await go('#/trips/' + tripId); await p.waitForSelector('.it-tl');
  await p.click('[data-act="it-add"] >> nth=0'); await p.waitForSelector('.it-add');
  await p.setInputFiles('#itUp', path.join(ROOT, 'tests/fixtures/itinerary-r5/negatives/patient-admission-letter.eml'));
  await p.waitForSelector('#itMsg p:text("Looks like patient mail. Nothing was kept")');
  assert.deepEqual(await p.locator('#itMsg button').allTextContents(), ['Type it in'], 'only Type it in: nothing to keep');
  await shot('r6-no-booking');
  assert.equal((await api('GET', '/api/itinerary')).sources.length, nSrc, 'no source row and no original');
  await p.click('.it-add [data-act=close] >> nth=0');

  /* slice 5: the webhook journey. A forwarded email posted to /api/inbound/email lands in the trip (rule 3: Sydney to
     Brisbane inside its window) within 60 s; a later schedule change shows before and after, and Undo restores it; a
     cancellation is struck through and Remove deletes it. Mail is not live here, so the inbox comes from the database. */
  const { DatabaseSync } = require('node:sqlite'), inboxId = (() => { const d = new DatabaseSync(path.join(DIR, 'hoggy.db')); try { return d.prepare('SELECT inbox FROM users WHERE email=?').get(myEmail).inbox; } finally { d.close(); } })();
  const fwd = (subject, date, body) => `---------- Forwarded message ---------\nFrom: Qantas <bookings@qantas.example>\nDate: ${date}\nSubject: ${subject}\nTo: <${myEmail}>\n\n${body}`;
  const leg540 = (dep, arr) => `Booking reference: W3BHK7\nPassenger: DR SAM EXAMPLE\n\nQF540 Tuesday 16 February 2027\nDepart Sydney (SYD) ${dep}\nArrive Brisbane (BNE) ${arr}\n`;
  const hook = (subject, text) => fetch(B + '/api/inbound/email', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hoggy-Secret': INBOUND_SECRET }, body: JSON.stringify({ From: `Dr Sam Example <${myEmail}>`, To: `${inboxId}@receipts.hoggy.app`, Subject: 'Fwd: ' + subject, TextBody: text }) }).then(r => r.status);
  const posted = Date.now();
  assert.equal(await hook('Your Qantas booking W3BHK7', fwd('Your Qantas booking W3BHK7', 'Wed, 10 Feb 2027 at 18:41', leg540('10:00', '11:30'))), 200);
  await p.reload(); await go('#/trips/' + tripId); await p.waitForSelector('.it-tl');
  const qf540 = (await api('GET', '/api/itinerary?trip=' + tripId)).items.find(i => (i.details || {}).flight === 'QF540');
  assert.ok(qf540 && Date.now() - posted < 60e3, 'the forwarded booking is in the trip within 60 s'); await p.waitForSelector(`.it-row[data-id="${qf540.id}"]`);
  assert.equal(await hook('Your flight time has changed', fwd('Your flight time has changed', 'Fri, 12 Feb 2027 at 09:00', leg540('11:00', '12:30'))), 200);
  await p.reload(); await go('#/trips/' + tripId); await p.waitForSelector('.it-banner');
  await p.click('.it-banner'); await p.waitForSelector(`.it-review .it-card[data-id="${qf540.id}"]`);
  const chg = p.locator(`.it-card[data-id="${qf540.id}"]`);
  assert.deepEqual(await chg.locator('.it-sh-acts button').allTextContents(), ['Keep change', 'Undo', 'Edit']);
  assert.ok((await chg.locator('.it-why').allTextContents()).includes('Was start: Tue 16 Feb 2027 10:00'), 'before and after shown');
  await noScroll('changed card'); await axe('changed card (S5)'); await shot('r10-changed');
  await chg.locator('[data-act="it-rv-undo"]').click(); await p.waitForSelector('.toast:text("Change undone")');
  assert.equal((await api('GET', '/api/itinerary?trip=' + tripId)).items.find(i => i.id === qf540.id).startLocal, '2027-02-16T10:00', 'Undo restores the time');
  await p.click('.it-review [data-act=close] >> nth=0');
  assert.equal(await hook('Your Qantas booking W3BHK7 has been cancelled', fwd('Your Qantas booking W3BHK7 has been cancelled', 'Sat, 13 Feb 2027 at 09:00', 'Booking reference: W3BHK7\nYour flight QF540 on Tuesday 16 February 2027 has been cancelled.\n')), 200);
  await p.reload(); await go('#/trips/' + tripId); await p.waitForSelector('.it-banner');
  assert.match(await p.textContent(`.it-row[data-id="${qf540.id}"]`), /Cancelled/);
  await p.click('.it-banner'); await p.waitForSelector(`.it-review .it-card[data-id="${qf540.id}"]`);
  const cxl = p.locator(`.it-card[data-id="${qf540.id}"]`);
  assert.deepEqual(await cxl.locator('.it-sh-acts button').allTextContents(), ['Remove', 'Keep']);
  await shot('r10-cancelled');
  await cxl.locator('[data-act="it-rv-remove"]').click(); await p.waitForSelector('.toast:text("Removed")');
  assert.ok(!(await api('GET', '/api/itinerary?trip=' + tripId)).items.some(i => i.id === qf540.id), 'Remove deletes it');
  await p.click('.it-review [data-act=close] >> nth=0');

  /* slice 6: Share (S6) -> Create link -> the shared page (S7) in a fresh browser with no session; references off by
     default, on when asked; Turn off link -> the one 404 page */
  /* review r12 fix 1: a typed dinner shows by name on the shared page and in its PDF */
  await api('POST', '/api/itinerary/items', { tripId, kind: 'other', title: 'Dinner with Jo', from: { name: 'Gerard’s Bistro', addr: '14 James St, Fortitude Valley QLD 4006', country: 'AU' }, startLocal: '2027-02-17T19:00' });
  await p.reload(); await go('#/trips/' + tripId); await p.waitForSelector('[data-act="it-share"]');
  /* review r12 fix 7: the owner's trip page prints no Add venue, and a page may break between rows, never inside one */
  if (tag === 'phone') {
    await p.emulateMedia({ media: 'print' });
    const pr = await p.evaluate(() => ({ venue: [...document.querySelectorAll('[data-act="it-venue"]')].map(e => getComputedStyle(e).display), row: getComputedStyle(document.querySelector('.it-row')).breakInside, day: getComputedStyle(document.querySelector('.it-day')).breakInside }));
    assert.ok(pr.venue.every(d => d === 'none'), 'Add venue does not print'); assert.equal(pr.row, 'avoid'); assert.notEqual(pr.day, 'avoid', 'a day may break between rows');
    await p.pdf({ path: path.join(OUT, 'r13-trip-page-A4.pdf'), format: 'A4' }); await p.emulateMedia({ media: 'screen' });
    const tt = pdfText(path.join(OUT, 'r13-trip-page-A4.pdf')); if (tt != null) { assert.doesNotMatch(tt, /Add venue/, 'Add venue not in the PDF'); assert.match(tt, /Dinner with Jo/); }
  }
  await p.click('[data-act="it-share"]'); await p.waitForSelector('.it-sharesheet');
  assert.deepEqual(await p.evaluate(() => ['refs', 'address', 'fullName'].map(k => document.getElementById('sh-' + k).checked)), [false, true, false], 'decision 7 defaults');
  await noScroll('share sheet'); await axe('share sheet (S6)'); await shot('r12-share-sheet');
  await p.click('[data-act="it-share-make"]'); await p.waitForSelector('.it-sharesheet .copybox');
  const shareUrl = (await p.textContent('.it-sharesheet .copybox span')).trim(); assert.match(shareUrl, /\/t\/[A-Za-z0-9_-]{24}$/);
  await shot('r12-share-link');
  const guest = await browser.newContext({ viewport: vp, colorScheme: scheme, bypassCSP: true }), g = await guest.newPage(), gErr = []; /* bypassCSP only so axe can run: the page itself carries no script (checked below) */
  g.on('console', m => { if (m.type() === 'error') gErr.push(m.text()); }); g.on('pageerror', e => gErr.push(e.message));
  const gr = await g.goto(shareUrl); assert.equal(gr.status(), 200); assert.equal((await gr.allHeaders())['set-cookie'], undefined, 'no cookie');
  const gtext = await g.textContent('main');
  assert.match(gtext, /Sam’s trip/); assert.doesNotMatch(gtext, /Example’s|Q7XK2M|Ref /, 'no surname and no references by default');
  assert.match(gtext, /7:05 am AEDT Sydney SYD →to 7:35 am AEST Brisbane BNE/, 'the same times and zones as the trip page, the arrow read as "to"');
  assert.match(gtext, /7:00 pm( AEST)? · Dinner with JoGerard’s Bistro/, 'the typed dinner by name, then its place (r12 fix 1)');
  assert.ok(await g.evaluate(() => [...document.querySelectorAll('.sh-dir a')].every(a => /^Directions (from .+ )?to .+ in (Google|Apple) Maps$/.test(a.getAttribute('aria-label')))), 'map links named for their route (r12 fix 6)');
  assert.equal(await g.evaluate(() => document.querySelectorAll('script').length), 0, 'no script');
  await g.addScriptTag({ path: AXE }); const gv = await g.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id));
  for (const x of gv) axeHits.push('shared page (S7): ' + x);
  await g.screenshot({ path: path.join(OUT, `r12-shared-page-${tag}.png`), fullPage: true });
  if (tag === 'phone') {
    await g.emulateMedia({ media: 'print' });
    assert.deepEqual(await g.evaluate(() => [getComputedStyle(document.querySelector('.sh-row')).breakInside, getComputedStyle(document.querySelector('.sh-day')).breakInside]), ['avoid', 'auto'], 'rows never split; days may (r12 fix 7)');
    await g.pdf({ path: path.join(OUT, 'r12-shared-page-A4.pdf'), format: 'A4', printBackground: false }); await g.emulateMedia({ media: 'screen' });
    const st = pdfText(path.join(OUT, 'r12-shared-page-A4.pdf')); if (st != null) assert.match(st, /Dinner with Jo/, 'the dinner by name in the PDF (r12 fix 1)');
  }
  /* references on: the same link shows them */
  await p.click('#sh-refs'); await p.waitForSelector('.toast:text("Link updated")');
  await g.reload(); assert.match(await g.textContent('main'), /Ref Q7XK2M/);
  /* turn it off: the page is the one 404 */
  assert.deepEqual(gErr, [], 'no console errors on the shared page');
  await p.click('[data-act="it-share-off"]'); await p.waitForSelector('.toast:text("Link turned off")');
  const gone = await g.goto(shareUrl); assert.equal(gone.status(), 404); assert.match(await g.textContent('body'), /This link is no longer available/); /* the browser logs this expected 404 itself */
  await guest.close();
  await p.click('.it-sharesheet [data-act=close] >> nth=0');

  /* review r1b 3.1: on a UK trip, "Station Hotel, Perth" is not Perth, Australia */
  await go('#/trips/' + ukId); await p.waitForSelector('.it-empty');
  await p.click('[data-act="it-add"]'); await p.click('.it-add [data-act="it-type"]'); await p.click('[data-act="it-kind"][data-k="stay"]'); await p.waitForSelector('#itf');
  assert.equal(await p.inputValue('#f_cc'), 'GB'); await p.fill('#f_name', 'Station Hotel'); await p.fill('#f_addr', 'Perth');
  assert.notEqual(await p.textContent('#z_stay'), 'AWST'); assert.equal(await p.isVisible('#z_stay-p'), true);
  await p.click('#itf [data-act=close] >> nth=0');

  /* every item field is escaped on render (S2, S4) */
  await go('#/trips/' + tripId); await p.waitForSelector('.it-tl');
  await addKind('other'); await p.fill('#f_title', '<img src=x onerror="window.__xss=1">Dinner'); await p.fill('#f_from', 'Brisbane'); await p.fill('#f_start', '2027-02-18T19:00');
  await p.click('#itf [type=submit]'); await p.waitForSelector('#itf', { state: 'detached' });
  assert.match(await p.textContent('.it-day[data-date="2027-02-18"]'), /<img src=x onerror="window\.__xss=1">Dinner/, 'shown as text');
  await p.click('.it-day[data-date="2027-02-18"] .it-row.k-other .it-main'); await p.waitForSelector('.it-sheet .it-dl');
  assert.equal(await p.evaluate(() => window.__xss), undefined, 'never run'); assert.equal(await p.locator('#main img[src=x], #overlay img[src=x]').count(), 0);
  await p.click('.it-sheet [data-act=close]');

  /* Next up on the ticket and on Home */
  await go('#/trips'); await p.waitForSelector(`.ticket[data-trip="${tripId}"] .next-up`);
  assert.match(await p.textContent(`.ticket[data-trip="${tripId}"] .next-up`), /Next up QF 504 · Tue 16 Feb · 7:05 am AEDT/);
  assert.match(await p.textContent(`.ticket[data-trip="${tripId}"] .it-badge`), /1 to check/); await inView(`.ticket[data-trip="${tripId}"] .it-badge`, 'N to check badge');
  await noScroll('trips'); await axe('trips'); await shot('r3-trips');
  await go('#/home'); await p.waitForSelector('.dash-s.next-up'); assert.match(await p.textContent('.dash-s.next-up'), /Next up QF 504/);

  /* no connection to the server: the saved copy with its banner, edits disabled; nothing saved at all: the error state */
  await p.route('**/api/itinerary**', r => r.abort());
  await p.goto(B + '/#/trips/' + tripId); await p.reload(); await p.waitForSelector('.it-off'); /* a reload: a hash change alone keeps the page */
  assert.match(await p.textContent('.it-off'), /Offline · saved copy/); assert.equal(await p.isDisabled('[data-act="it-add"] >> nth=0'), true, 'Add booking disabled, not hidden');
  assert.ok(await p.locator('.it-row[data-role=leg]').count(), 'the saved copy shows the bookings');
  await noScroll('offline'); await shot('r3-offline');
  await p.evaluate(() => localStorage.removeItem('hoggy.itin.saved.v1')); await p.reload(); await p.waitForSelector('[data-act="it-retry"]');
  assert.match(await p.textContent('#main'), /Can\u2019t load this trip/); await shot('r3-error');
  await p.unroute('**/api/itinerary**'); await p.click('[data-act="it-retry"]'); await p.waitForSelector('.it-row[data-role=leg]');
  errors.splice(0, errors.length, ...errors.filter(e => !/Failed to load resource|ERR_FAILED/.test(e))); /* the blocked requests themselves */

  /* trip length: dates beyond 7 days, folded personal days, Match my flights (asks first) */
  await go(`#/trips/${tripId}/plan`); await p.waitForSelector('.tplan');
  if (!(await p.locator('.tplan[open]').count())) await p.click('.tplan summary');
  await inView('[data-act=tpick]', 'Pick dates');
  await p.click('[data-act=tpick]'); await p.fill(`#tp-${tripId}-a`, '2027-02-05'); await p.press(`#tp-${tripId}-a`, 'Tab');
  await p.waitForSelector('.day-run summary'); assert.match(await p.textContent('.day-run summary'), /12 personal days\s*5 Feb – 16 Feb/);
  await p.fill(`#tp-${tripId}-l`, '2027-03-25'); await p.press(`#tp-${tripId}-l`, 'Tab');
  assert.equal(await p.textContent(`#tp-${tripId}-l-e`), 'At most 30 days after', 'over 30 days is refused under the box');
  await noScroll('plan, long trip'); await axe('plan & costs'); await shot('r3-plan-long');
  await p.click('[data-act=tmatch]'); await p.waitForSelector('#sf');
  assert.match(await p.textContent('#sf'), /Arrive Tue 16 Feb · leave Sat 20 Feb/ /* the filed QF535 flies home on the 20th */);
  const before = await p.evaluate(id => JSON.parse(localStorage.getItem('hoggy.v1')).trips.find(t => t.id === id).plan.before, tripId);
  assert.equal(before, 12, 'nothing changes until "Set dates"');
  await p.click('#sf [type=submit]'); await p.waitForTimeout(300);
  assert.deepEqual(await p.evaluate(id => { const pl = JSON.parse(localStorage.getItem('hoggy.v1')).trips.find(t => t.id === id).plan; return [pl.before, pl.after]; }, tripId), [1, 1]);
  assert.equal(await p.locator('.day-run').count(), 0);

  /* review r3 fix 8: removing the trip removes its bookings, after a confirm that names them */
  const n = (await api('GET', '/api/itinerary?trip=' + tripId)).items.length; assert.equal(n, 10); /* nine, and the dinner typed for the share (r12 fix 1) */
  await go('#/trips'); dialogs.length = 0; await p.click(`.ticket[data-trip="${tripId}"] [data-act=rmtrip]`); await p.waitForSelector(`.ticket[data-trip="${tripId}"]`, { state: 'detached' });
  assert.deepEqual(dialogs, ['Remove this trip and its 10 bookings? Receipts stay, unlinked.']);
  assert.deepEqual((await api('GET', '/api/itinerary?trip=' + tripId)).items, [], 'none left on the server');

  assert.deepEqual(errors, [], tag + ': console errors');
  assert.deepEqual(axeHits, [], tag + ': axe');
  console.log(`${tag} ${vp.width}x${vp.height} ${scheme}: trip page passed, console errors 0, axe serious/critical 0`);
  await ctx.close();
}

/* signed out (S2): conference days and typed items, kept on this device; they move to the account at sign-in */
async function signedOut(browser, B) {
  const errors = [], ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('dialog', d => d.accept());
  await p.goto(B + '/#/discover'); await p.waitForSelector('#q'); await p.fill('#q', CONF.name); await p.click(`.card[data-id="${CONF.id}"]`); await p.click(`.sheet [data-act="plan"][data-id="${CONF.id}"]`);
  await p.waitForSelector('#overlay', { state: 'hidden' }).catch(() => { });
  await p.evaluate(() => { location.hash = '#/trips'; }); await p.click('a.ticket-link'); await p.waitForSelector('.it-empty');
  await p.click('[data-act="it-add"]'); assert.match(await p.textContent('.it-add'), /Sign in to import/); await p.click('.it-add [data-act="it-type"]'); await p.click('[data-act="it-kind"][data-k="flight"]'); await p.waitForSelector('#itf');
  await p.fill('#f_flight', 'VA 921'); await p.fill('#f_from', 'MEL'); await p.fill('#f_to', 'BNE'); await p.fill('#f_start', '2027-02-16T06:00'); await p.fill('#f_end', '2027-02-16T07:25');
  await p.click('#itf [type=submit]'); await p.waitForSelector('.it-row[data-role=leg]');
  assert.match(await p.textContent('.it-row[data-role=leg]'), /6:00 am AEDT Melbourne MEL\s*→\s*to\s*7:25 am AEST Brisbane BNE/);
  assert.equal((await p.evaluate(() => JSON.parse(localStorage.getItem('hoggy.itin.local.v1')))).length, 1, 'kept on this device');
  /* sign up: the typed flight moves to the account */
  await p.evaluate(() => { location.hash = '#/settings'; }); await p.click('.acct-panel [data-act="signin"]'); await p.click('#amode');
  await p.fill('#au1', 'Dr Out'); await p.fill('#au2', `out.${Date.now()}@example.com`); await p.fill('#au3', PW); await p.click('#asub'); await p.waitForSelector('#af', { state: 'detached' });
  await p.waitForFunction(() => (JSON.parse(localStorage.getItem('hoggy.itin.local.v1') || '[]')).length === 0, null, { timeout: 15000 });
  const mine = await p.evaluate(async () => (await (await fetch('/api/itinerary')).json()).items);
  assert.deepEqual(mine.map(i => [i.details.flight, i.startTz, i.endTz]), [['VA921', 'Australia/Melbourne', 'Australia/Brisbane']]);
  assert.deepEqual(errors, [], 'signed out: console errors');
  console.log('signed out: typed item kept on the device, moved to the account at sign-up');
  await ctx.close();
}

(async () => {
  const { B, srv, log } = await startServer(), browser = await chromium.launch();
  try {
    await signedOut(browser, B);
    for (const [tag, vp, scheme] of [['phone', { width: 390, height: 844 }, 'light'], ['desktop', { width: 1280, height: 900 }, 'light'], ['phone-dark', { width: 390, height: 844 }, 'dark'], ['desktop-dark', { width: 1280, height: 900 }, 'dark']])
      await run(browser, B, vp, scheme, tag);
    console.log('itinerary-trip: pass · screenshots in ' + OUT);
  } catch (e) { console.error(e); console.error(log().slice(-2000)); process.exitCode = 1; }
  finally { await browser.close(); srv.kill(); }
})();
