'use strict';
/* The service worker and its kill switch (itinerary spec slice 7, B9, U10, risk Q10: "smallest possible worker").
   - /sw.js is built here from index.html as the server sends it, so its bytes change with every deploy: the browser
     then installs the new worker, which caches the new shell and deletes the old one. The version is a hash of the
     shell (index.html, the bundle and the stylesheet at their hashed URLs).
   - What it does, and nothing else:
       the app page ("/"):            network first (4 s), else the page cached at install (never stored later);
       /bundle.js?v= and /styles.css?v=, fonts, icons: from the shell cache (their URLs change when they do);
       /api/conferences (GET):         network first (4 s); the last answer kept for offline (public listing data
                                        only); at most 50 full rows (?ids=), the oldest out, cleared at sign-out;
       the airport and place tables:   network first (4 s); the last copy kept for offline;
       every other /api request:       straight to the network, never cached (private data stays out of the cache;
                                        the app keeps its own saved itinerary copy for offline reading);
       everything else (/t/ links, server pages, admin, /sw-off): not touched.
   - HOGGY_SW=off on the server is the switch on our side: /sw.js becomes a worker that deletes the caches and
     unregisters itself, and the page registers none (it removes any it finds).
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

/* the worker's own source. Plain browser JavaScript; the values put in are JSON, so nothing in them can break out.
   The shell cache is written at install only, as one piece: the page and the files it names (review r14 fix 2). The
   hashed files come from the browser's own cache when the page has just fetched them; only "/" is fetched fresh, and
   it must name the bundle in this worker's list, or the install fails and is tried again later (fix 5).
   With opts.off (HOGGY_SW=off on the server): a worker that deletes Hoggy's caches and unregisters itself (fix 3). */
const IDS_MAX = 50;
function script(indexHtml, opts) {
  if (opts && opts.off) return `'use strict';
/* Hoggy service worker: switched off on the server (HOGGY_SW=off). Deletes Hoggy's caches and unregisters itself. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hoggy-')).map(k => caches.delete(k)))).then(() => self.registration.unregister())); });
`;
  const { urls, version } = shellOf(indexHtml), bundle = urls.find(u => u.startsWith('/bundle.js')) || '';
  return `'use strict';
/* Hoggy service worker. Built by lib/sw.js; see there for what it does. Kill switch: /sw-off */
const VERSION = ${JSON.stringify(version)}, SHELL = 'hoggy-shell-' + VERSION, DATA = 'hoggy-data-v1', IDS_MAX = ${IDS_MAX};
const PRECACHE = ${JSON.stringify(urls)}, BUNDLE = ${JSON.stringify(bundle)};
/* install: the shell as one piece, or nothing */
async function install() {
  const got = await Promise.all(PRECACHE.map(async u => {
    const res = await fetch(new Request(u, { cache: u === '/' ? 'reload' : 'force-cache', credentials: 'same-origin' }));
    if (!res.ok) throw new Error(u + ' ' + res.status);
    return [u, res];
  }));
  const page = got.find(([u]) => u === '/')[1];
  if (BUNDLE && !(await page.clone().text()).includes(BUNDLE)) throw new Error('the page names another bundle: a newer deploy; install again later');
  const c = await caches.open(SHELL);
  await Promise.all(got.map(([u, res]) => c.put(u, res)));
}
self.addEventListener('install', e => { e.waitUntil(install().then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('hoggy-shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const timeout = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('slow')), ms); p.then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); no(e); }); });
const fromShell = key => caches.open(SHELL).then(c => c.match(key, { ignoreVary: true }));
/* the app page: the network (4 s), else the page cached at install with its own bundle. A navigation never stores it. */
async function page(req) {
  try { return await timeout(fetch(req), 4000); }
  catch (err) { const hit = await fromShell('/'); if (hit) return hit; throw err; }
}
/* hashed files, fonts, icons: this worker's shell, else the network (not stored: the shell is written at install only) */
async function shellFile(req) { const hit = await fromShell(req); return hit || fetch(req); }
/* at most IDS_MAX full conference rows, the oldest out first */
async function trim(c) {
  const ids = (await c.keys()).filter(k => /[?&]ids=/.test(k.url));
  await Promise.all(ids.slice(0, Math.max(0, ids.length - IDS_MAX)).map(k => c.delete(k)));
}
/* public data: the network (4 s); a good answer is kept under key; when the network fails or is slow, the kept one.
   The write is held open with waitUntil: a worker stopped between the answer and the write would lose the copy. put()
   replaces an entry and moves it to the end, so the oldest rows are first for trim(). */
async function data(e, req, key) {
  try {
    const res = await timeout(fetch(req), 4000);
    if (res.ok && res.type === 'basic') { const copy = res.clone(); e.waitUntil(caches.open(DATA).then(async c => { await c.put(key, copy); if (/[?&]ids=/.test(key)) await trim(c); }).catch(() => { })); }
    return res;
  } catch (err) {
    const hit = await caches.open(DATA).then(c => c.match(key, { ignoreVary: true }));
    if (hit) return hit;
    throw err;
  }
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p === '/sw-off' || p === '/sw-off.js' || p === '/sw.js') return;
  if (req.mode === 'navigate') { if (p === '/' || p === '/index.html') e.respondWith(page(req)); return; }
  if ((p === '/bundle.js' || /^\\/[a-z0-9/._-]+\\.css$/.test(p)) && url.searchParams.has('v')) return e.respondWith(shellFile(req));
  if (p.startsWith('/fonts/') || p.startsWith('/icons/') || p === '/manifest.webmanifest') return e.respondWith(shellFile(req));
  if (p === '/data/airports.json' || p === '/data/place-tz.json') return e.respondWith(data(e, req, p));
  if (p === '/api/conferences') return e.respondWith(data(e, req, url.pathname + url.search));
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

module.exports = { shellOf, script, offPage, offScript, OFF_FLAG, IDS_MAX };
