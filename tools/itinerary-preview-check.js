#!/usr/bin/env node
'use strict';
/* The Vercel preview check for the itinerary reader (review r5b, fix 1). Run against a deploy of feature/itinerary:
     NODE_USE_ENV_PROXY=1 node tools/itinerary-preview-check.js https://<preview-host>
   It reads /healthz (the reader's mode), registers a throwaway account (preview-check-<time>@example.com, name
   "Sam Example"), imports three committed synthetic inputs, prints each answer and its time, then deletes the
   account, which removes everything it imported. Nothing real is sent. Exit 1 when an answer is not the expected one.
   If the preview shares the production database, the throwaway account exists there for the few seconds of the run. */
const fs = require('node:fs'), path = require('node:path');
const B = String(process.argv[2] || '').replace(/\/+$/, '');
if (!/^https?:\/\//.test(B)) { console.error('usage: node tools/itinerary-preview-check.js https://<preview-host>'); process.exit(2); }
const FX = f => fs.readFileSync(path.join(__dirname, '..', 'tests', 'fixtures', 'itinerary', f));
let cookie = '';
const call = async (p, o = {}) => {
  const r = await fetch(B + p, { ...o, headers: { 'X-Requested-With': 'hoggy', 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}), ...(o.headers || {}) } });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return [r.status, await r.json().catch(() => null)];
};
(async () => {
  let ok = true; const out = [];
  const t0 = Date.now(), h = await (await fetch(B + '/healthz')).json(); out.push(`/healthz  ${Date.now() - t0} ms  reader: ${h.reader}  (ok: ${h.ok}, db: ${h.db})`);
  if (!['worker', 'inline'].includes(h.reader)) ok = false;
  const email = `preview-check-${Date.now()}@example.com`, password = 'preview-check-' + Math.random().toString(36).slice(2) + '-Aa1';
  const [rs] = await call('/api/register', { method: 'POST', body: JSON.stringify({ email, password, name: 'Sam Example' }) });
  if (rs !== 200 && rs !== 201) { console.log(out.join('\n')); console.error('register failed: ' + rs); process.exit(1); }
  const cases = [
    ['qantas/return-gmail.eml', { name: 'return-gmail.eml', data: FX('qantas/return-gmail.eml').toString('base64') }, j => (j.items || []).map(i => i.details.flight).sort().join(',') === 'QF504,QF527'],
    ['structured/boarding-pass.pkpass', { name: 'boarding-pass.pkpass', data: FX('structured/boarding-pass.pkpass').toString('base64') }, j => (j.items || []).length === 1 && j.items[0].details.flight === 'QF527'],
    ['paste: "booking" + 49,000 spaces + "!"', { text: 'booking' + ' '.repeat(49000) + '!' }, j => j.message === 'No booking found']
  ];
  try {
    for (const [name, body, good] of cases) {
      const t = Date.now(), [s, j] = await call('/api/itinerary/import', { method: 'POST', body: JSON.stringify(body) }), ms = Date.now() - t;
      const pass = s === 200 && j && good(j); if (!pass) ok = false;
      out.push(`${name}  ${ms} ms  ${s}  ${j && j.items && j.items.length ? j.items.map(i => i.details.flight).join(', ') : (j && (j.message || j.error)) || ''}  ${pass ? 'as expected' : 'NOT AS EXPECTED'}`);
    }
  } finally {
    const [ds] = await call('/api/account', { method: 'DELETE', body: JSON.stringify({ password }) });
    out.push(`throwaway account deleted: ${ds === 200 ? 'yes' : 'NO (status ' + ds + '): delete ' + email + ' by hand'}`);
  }
  console.log(out.join('\n')); process.exit(ok ? 0 : 1);
})().catch(e => { console.error('preview check failed: ' + e.message); process.exit(1); });
