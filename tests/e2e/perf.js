'use strict';
/* First-load measurement (improve backlog item 3). Not part of npm test.
     node tests/e2e/perf.js <base url> [--gzip] [--fast] [--runs N]
   Cold visit at 390x844 on Lighthouse's "slow 4G" (562.5 ms request latency, 1.47 Mbps down, 0.6 Mbps up) and a 4x CPU
   slowdown, then a second visit in the same browser profile (HTTP cache kept). Reports: h1 visible, first conference card
   on Home, bytes on the wire (the page's and the service worker's: sw = the worker's share), requests for the conference
   list, the bundle requests that reached the server, and the same for the second visit.
   --gzip puts a compressing proxy in front of the URL (what Vercel's edge does for the live site), so a local server that
   does not compress can be compared fairly. --fast: no throttling. Through an HTTPS proxy (HTTPS_PROXY) for live URLs. */
/* the service worker's own requests (itinerary slice 7) are counted too: Playwright reports them on the context with
   this switch on, and CDP on the page does not see them (review r14 fix 5) */
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = require('playwright');
const http = require('node:http'), zlib = require('node:zlib');
const args = process.argv.slice(2), BASE0 = args.find(a => /^https?:/.test(a)), GZ = args.includes('--gzip'), FAST = args.includes('--fast');
const RUNS = +(args[args.indexOf('--runs') + 1] || 3) || 3;
/* The budget rule (docs/pm/improve-review-r3.md), worker traffic included:
   --budget KB[,cardMs[,h1Ms]]  Gate A: the cold first visit to Home (median) over KB on the wire, first card or h1 over
                                its ms: exit 1. The PM's line: --budget 400,4000,2500
   --budget-b KB                Gate B: the same cold visit, then Discover, cumulative (median) over KB: exit 1. --budget-b 600
   Gate B adds one journey a run in a fresh profile. */
const BUDGET = args.includes('--budget') ? String(args[args.indexOf('--budget') + 1] || '400').split(',').map(Number) : null;
const BUDGET_B = args.includes('--budget-b') ? +args[args.indexOf('--budget-b') + 1] || 600 : null;

let BUNDLE_HITS = 0; /* bundle requests that reached the server (through the --gzip proxy only) */
function gzipProxy(target) {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      const u = new URL(req.url, target); if (u.pathname === '/bundle.js') BUNDLE_HITS++;
      const up = http.request(u, { method: req.method, headers: { ...req.headers, host: u.host, 'accept-encoding': 'identity' } }, r => {
        const h = { ...r.headers }, text = /text|json|javascript|xml|svg/.test(h['content-type'] || '') && !h['content-encoding'] && r.statusCode === 200;
        const ae = String(req.headers['accept-encoding'] || '');
        if (!text || !/gzip|br/.test(ae)) { rsp.writeHead(r.statusCode, h); return r.pipe(rsp); }
        const chunks = []; r.on('data', d => chunks.push(d)); r.on('end', () => {
          const b = Buffer.concat(chunks), br = /\bbr\b/.test(ae), z = br ? zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : zlib.gzipSync(b);
          delete h['content-length']; h['content-encoding'] = br ? 'br' : 'gzip'; h['content-length'] = z.length; rsp.writeHead(r.statusCode, h); rsp.end(z);
        });
      });
      req.pipe(up);
    }).listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${srv.address().port}`, srv }));
  });
}

async function visit(page, cdp, url, ctx, hashOnly) {
  const bytes = new Map(), reqs = [], sw = { bytes: 0, requests: 0, open: 0 }, hits0 = BUNDLE_HITS;
  const swUrls = [], onSwReq = r => { if (r.serviceWorker()) { sw.requests++; sw.open++; swUrls.push(r.url()); } }; /* not in reqs: the page's own request for the same URL is there already */
  const onSwEnd = async r => { if (!r.serviceWorker()) return; sw.open--; try { const z = await r.sizes(); sw.bytes += z.responseBodySize + z.responseHeadersSize; } catch (e) { } };
  const onSwFail = r => { if (r.serviceWorker()) sw.open--; };
  ctx.on('request', onSwReq); ctx.on('requestfinished', onSwEnd); ctx.on('requestfailed', onSwFail);
  const open = new Set(), onReq = e => { reqs.push(e.request.url); open.add(e.requestId); }, onFin = e => { bytes.set(e.requestId, e.encodedDataLength); open.delete(e.requestId); }, onFail = e => open.delete(e.requestId);
  cdp.on('Network.requestWillBeSent', onReq); cdp.on('Network.loadingFinished', onFin); cdp.on('Network.loadingFailed', onFail);
  const t0 = Date.now();
  if (hashOnly) await page.evaluate(h => { location.hash = h; }, url); else await page.goto(url, { waitUntil: 'commit' });
  const h1 = await page.waitForFunction(() => { const h = document.querySelector('#main h1'); return h && h.offsetHeight > 0 && h.textContent.trim() ? performance.now() : 0; }, null, { timeout: 60000, polling: 50 }).then(h => h.jsonValue());
  const card = await page.waitForFunction(() => { const c = document.querySelector('#main .shelf article.card, #main #results article.card'); return c && c.offsetHeight > 0 ? performance.now() : 0; }, null, { timeout: 90000, polling: 50 }).then(h => h.jsonValue());
  /* then until the network is quiet for 2 s (Home's idle fetches included) */
  let last = reqs.length + sw.requests, quiet = 0; while (quiet < 2000 && Date.now() - t0 < 120000) { await page.waitForTimeout(250); if (reqs.length + sw.requests !== last || open.size || sw.open > 0) { last = reqs.length + sw.requests; quiet = 0; } else quiet += 250; }
  cdp.off('Network.requestWillBeSent', onReq); cdp.off('Network.loadingFinished', onFin); cdp.off('Network.loadingFailed', onFail);
  ctx.off('request', onSwReq); ctx.off('requestfinished', onSwEnd); ctx.off('requestfailed', onSwFail);
  const total = [...bytes.values()].reduce((a, b) => a + b, 0) + sw.bytes;
  return { h1: Math.round(h1), card: Math.round(card), kb: Math.round(total / 1024), swKb: Math.round(sw.bytes / 1024), swRequests: sw.requests, bundleFromServer: GZ ? BUNDLE_HITS - hits0 : null, requests: reqs.length, listRequests: reqs.filter(u => /\/api\/conferences\?view=slim(&part=anz)?$|data\/conferences\.js/.test(u)).length, listParts: reqs.filter(u => /\/api\/conferences\?view=slim/.test(u)).length, restRequests: reqs.concat(swUrls).filter(u => /part=rest/.test(u)).length };
  /* listRequests: how many times the list was fetched (its two parts, AU/NZ and the rest, count once together) */
}

(async () => {
  let base = BASE0, px = null;
  if (GZ) { px = await gzipProxy(BASE0); base = px.url; }
  const proxy = /^https:/.test(base) && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
  const browser = await chromium.launch({ proxy });
  const out = [];
  for (let i = 0; i < RUNS; i++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, ignoreHTTPSErrors: !!proxy, timezoneId: 'Australia/Sydney', locale: 'en-AU' });
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    if (!FAST) {
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 562.5, downloadThroughput: 1474.56 * 1024 / 8, uploadThroughput: 607.5 * 1024 / 8 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    }
    const cold = await visit(page, cdp, base + '/#/home', ctx);
    await page.goto('about:blank');
    const warm = await visit(page, cdp, base + '/#/home', ctx);
    let journey = null;
    if (BUDGET_B) { /* Gate B: a fresh profile, Home cold, then Discover */
      const cb = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, ignoreHTTPSErrors: !!proxy, timezoneId: 'Australia/Sydney', locale: 'en-AU' }), pb = await cb.newPage(), db = await cb.newCDPSession(pb);
      await db.send('Network.enable'); if (!FAST) { await db.send('Network.emulateNetworkConditions', { offline: false, latency: 562.5, downloadThroughput: 1474.56 * 1024 / 8, uploadThroughput: 607.5 * 1024 / 8 }); await db.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
      const h = await visit(pb, db, base + '/#/home', cb), d = await visit(pb, db, '#/discover', cb, true);
      journey = { homeKb: h.kb, discoverKb: d.kb, kb: h.kb + d.kb, discoverCard: d.card, restRequests: d.listParts }; await cb.close();
    }
    out.push({ cold, warm, journey }); console.log(`run ${i + 1}: cold ${JSON.stringify(cold)} | second ${JSON.stringify(warm)}${journey ? ` | Home then Discover ${JSON.stringify(journey)}` : ''}`);
    await ctx.close();
  }
  const med = (f) => { const v = out.map(f).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
  console.log(`median of ${RUNS} (${FAST ? 'no throttling' : 'slow 4G + 4x CPU'}${GZ ? ', gzip proxy' : ''}): h1 ${med(r => r.cold.h1)} ms · first card ${med(r => r.cold.card)} ms · ${med(r => r.cold.kb)} KB (worker ${med(r => r.cold.swKb)} KB, ${med(r => r.cold.swRequests)} requests) · ${med(r => r.cold.requests)} requests · conference list requested ${med(r => r.cold.listRequests)}x ·${GZ ? ` bundle from the server ${med(r => r.cold.bundleFromServer)}x ·` : ''} second visit ${med(r => r.warm.kb)} KB, h1 ${med(r => r.warm.h1)} ms, first card ${med(r => r.warm.card)} ms`);
  await browser.close(); if (px) px.srv.close();
  let fail = false;
  if (BUDGET) { const kb = med(r => r.cold.kb), card = med(r => r.cold.card), h1 = med(r => r.cold.h1), rest = Math.max(...out.map(r => r.cold.restRequests || 0)), over = kb > BUDGET[0] || (BUDGET[1] && card > BUDGET[1]) || (BUDGET[2] && h1 > BUDGET[2]) || rest > 0;
    console.log(`Gate A (Home) ${BUDGET[0]} KB${BUDGET[1] ? ', first card ' + BUDGET[1] + ' ms' : ''}${BUDGET[2] ? ', h1 ' + BUDGET[2] + ' ms' : ''}, no rest-of-world request: ${over ? 'FAIL' : 'PASS'} (${kb} KB, card ${card} ms, h1 ${h1} ms, rest requests ${rest})`); fail = fail || over; }
  if (BUDGET_B) { const kb = med(r => r.journey.kb), over = kb > BUDGET_B;
    console.log(`Gate B (Home then Discover) ${BUDGET_B} KB: ${over ? 'FAIL' : 'PASS'} (${kb} KB: Home ${med(r => r.journey.homeKb)} + Discover ${med(r => r.journey.discoverKb)})`); fail = fail || over; }
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
