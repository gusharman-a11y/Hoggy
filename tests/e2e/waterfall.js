'use strict';
/* Where Home's h1 time goes (improve r4, live h1): one cold visit at a time, slow 4G + 4x CPU as perf.js, then the page's own
   timings: the HTML's time to first byte, when styles, the bundle and the font finished, when the h1 showed. Not part of
   npm test.  node tests/e2e/waterfall.js <base url> [--runs N] [--fast]
   Prints the medians and, per request, the server's own time (Server-Timing app;dur) next to the time to first byte, so the
   network (this machine to the host) is told apart from what the app spends. */
const { chromium } = require('playwright');
const args = process.argv.slice(2), BASE = args.find(a => /^https?:/.test(a)), RUNS = +(args[args.indexOf('--runs') + 1] || 3) || 3, FAST = args.includes('--fast');
(async () => {
  const proxy = /^https:/.test(BASE) && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
  const browser = await chromium.launch({ proxy }), out = [];
  for (let i = 0; i < RUNS; i++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: !!proxy, timezoneId: 'Australia/Sydney', serviceWorkers: 'block' }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    if (!FAST) { await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 562.5, downloadThroughput: 1474.56 * 1024 / 8, uploadThroughput: 607.5 * 1024 / 8 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
    await p.goto(BASE + '/#/home', { waitUntil: 'commit' });
    const h1 = await p.waitForFunction(() => { const h = document.querySelector('#main h1'); return h && h.offsetHeight > 0 && h.textContent.trim() ? performance.now() : 0; }, null, { timeout: 60000, polling: 50 }).then(h => h.jsonValue());
    await p.waitForTimeout(1500);
    const t = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0], st = e => (e.serverTiming || []).map(s => s.name + ' ' + Math.round(s.duration)).join(' ');
      const r = performance.getEntriesByType('resource').map(e => ({ name: e.name.replace(location.origin, '').split('?')[0], start: Math.round(e.startTime), ttfb: Math.round(e.responseStart - e.requestStart), end: Math.round(e.responseEnd), server: st(e) }));
      return { htmlTtfb: Math.round(n.responseStart - n.requestStart), htmlEnd: Math.round(n.responseEnd), htmlServer: st(n), res: r.filter(x => /styles|bundle|woff2|part=anz/.test(x.name) || /part=anz/.test(x.name)) }; });
    t.h1 = Math.round(h1); out.push(t); console.log(`run ${i + 1}: h1 ${t.h1} ms · HTML ttfb ${t.htmlTtfb} (server: ${t.htmlServer || 'n/a'}) done ${t.htmlEnd} · ` + t.res.map(x => `${x.name} start ${x.start} ttfb ${x.ttfb} end ${x.end}${x.server ? ' (server: ' + x.server + ')' : ''}`).join(' · '));
    await ctx.close();
  }
  const med = f => { const v = out.map(f).filter(x => x != null).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; }, of = n => r => (r.res.find(x => x.name.includes(n)) || {});
  console.log(`median of ${RUNS} (${FAST ? 'no throttling' : 'slow 4G + 4x CPU'}): h1 ${med(r => r.h1)} ms · HTML ttfb ${med(r => r.htmlTtfb)} ms · styles done ${med(r => of('styles')(r).end)} · bundle ttfb ${med(r => of('bundle')(r).ttfb)} done ${med(r => of('bundle')(r).end)} · font done ${med(r => of('woff2')(r).end)}`);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
