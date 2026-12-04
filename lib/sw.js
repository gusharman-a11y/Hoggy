'use strict';
/* The service worker and its kill switch (itinerary spec slice 7, B9, U10, risk Q10: "smallest possible worker").
   - /sw.js is built here from index.html as the server sends it, so its bytes change with every deploy: the browser
     then installs the new worker, which caches the new shell and deletes the old one. The version is a hash of the
     shell (index.html, the bundle and the stylesheet at their hashed URLs).
   - What it does, and nothing else:
       the app page ("/"):            network first (4 s), the cached copy when the network fails;
       /bundle.js?v= and /styles.css?v=, fonts, icons: from the cache (their URLs change when they do);
       /api/conferences (GET):         network first; the last answer kept for offline (public listing data only);
       the airport and place tables:   network first; the last copy kept for offline;
       every other /api request:       straight to the network, never cached (private data stays out of the cache;
                                        the app keeps its own saved itinerary copy for offline reading);
       everything else (/t/ links, server pages, admin, /sw-off): not touched.
   - /sw-off is the kill switch: it unregisters every worker on this origin and deletes its caches, and the app stops
     registering one on that device. /sw-off?on turns it back on. The worker never answers /sw-off itself. */
const crypto = require('node:crypto');

/* the shell's URLs, read from index.html as served (indexSource() in server.js) */
function shellOf(indexHtml) {
  const html = String(indexHtml || ''), urls = ['/'];
  for (const m of html.matchAll(/<script src="(\/bundle\.js\?v=[A-Za-z0-9_-]+)"/g)) urls.push(m[1]);
  for (const m of html.matchAll(/<link rel="stylesheet" href="(\/[a-z0-9/._-]+\.css\?v=[A-Za-z0-9_-]+)"/g)) urls.push(m[1]);
  for (const m of html.matchAll(/<link rel="preload" href="(\/fonts\/[a-z0-9/._-]+)"/g)) urls.push(m[1]);
  urls.push('/icons/icon.svg', '/icons/icon-192.png', '/manifest.webmanifest');
  return { urls: [...new Set(urls)], version: crypto.createHash('sha256').update(html).digest('hex').slice(0, 16) };
}

/* the worker's own source. Plain browser JavaScript; the two values are JSON, so nothing in them can break out. */
function script(indexHtml) {
  const { urls, version } = shellOf(indexHtml);
  return `'use strict';
/* Hoggy service worker. Built by lib/sw.js; see there for what it does. Kill switch: /sw-off */
const VERSION = ${JSON.stringify(version)}, SHELL = 'hoggy-shell-' + VERSION, DATA = 'hoggy-data-v1';
const PRECACHE = ${JSON.stringify(urls)};
self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload', credentials: 'same-origin' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('hoggy-shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const timeout = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('slow')), ms); p.then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); no(e); }); });
/* network first; a good answer is kept under key; when the network fails, the kept one */
async function networkFirst(req, cacheName, key, ms) {
  try {
    const res = await (ms ? timeout(fetch(req), ms) : fetch(req));
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(cacheName).then(c => c.put(key, copy)).catch(() => { }); }
    return res;
  } catch (err) {
    const hit = await caches.match(key, { ignoreVary: true });
    if (hit) return hit;
    throw err;
  }
}
async function cacheFirst(req) {
  const hit = await caches.match(req, { ignoreVary: true }); if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)).catch(() => { }); }
  return res;
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p === '/sw-off' || p === '/sw-off.js' || p === '/sw.js') return;
  if (req.mode === 'navigate') { if (p === '/' || p === '/index.html') e.respondWith(networkFirst(req, SHELL, '/', 4000)); return; }
  if ((p === '/bundle.js' || /^\\/[a-z0-9/._-]+\\.css$/.test(p)) && url.searchParams.has('v')) return e.respondWith(cacheFirst(req));
  if (p.startsWith('/fonts/') || p.startsWith('/icons/') || p === '/manifest.webmanifest') return e.respondWith(cacheFirst(req));
  if (p === '/data/airports.json' || p === '/data/place-tz.json') return e.respondWith(networkFirst(req, DATA, p));
  if (p === '/api/conferences') return e.respondWith(networkFirst(req, DATA, url.pathname + url.search));
});
`;
}

/* the kill switch page and its script (the site's CSP allows no inline script) */
const OFF_FLAG = 'hoggy.sw.off';
const offPage = () => `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title>Offline copy · Hoggy</title>
<link rel="stylesheet" href="/styles.css">
<script src="/sw-off.js" defer></script>
</head>
<body class="site share-page">
<main id="main" class="sh-main">
<h1 id="swH">Turning off the offline copy…</h1>
<p id="swP">This removes Hoggy's offline copy from this browser. Your trips and bookings stay.</p>
<p><a class="btn" href="/">Open Hoggy</a></p>
</main>
</body>
</html>`;
const offScript = () => `'use strict';
/* /sw-off: unregister every service worker on this origin, delete Hoggy's caches, and stop the app registering again on
   this device. /sw-off?on turns it back on. Your trips and bookings (local storage) are not touched. */
(async function () {
  const on = location.search === '?on', h = document.getElementById('swH'), p = document.getElementById('swP');
  try { if (on) localStorage.removeItem(${JSON.stringify(OFF_FLAG)}); else localStorage.setItem(${JSON.stringify(OFF_FLAG)}, '1'); } catch (e) { }
  if (on) { h.textContent = 'Offline copy back on'; p.textContent = 'Open Hoggy once while online to save it again.'; return; }
  let n = 0;
  try { if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) { if (await r.unregister()) n++; } } catch (e) { }
  try { if (window.caches) for (const k of await caches.keys()) if (k.startsWith('hoggy-')) await caches.delete(k); } catch (e) { }
  h.textContent = 'Offline copy turned off';
  p.textContent = (n ? 'Removed from this browser. ' : 'There was none in this browser. ') + 'Hoggy now loads from the network only. To turn it back on, open /sw-off?on.';
  document.documentElement.dataset.swOff = String(n);
})();
`;

module.exports = { shellOf, script, offPage, offScript, OFF_FLAG };
