'use strict';
/* Reading with a time ceiling (itinerary review r5, fix 1). The readers are linear-time, but an import must never hold
   the server: each one is read in a worker thread, and a reading still running after the ceiling (5 s) is stopped and
   answers "No booking found". Other requests are served while it runs. A worker that fails (a reader error, memory)
   answers the same; nothing reaches the doctor as an error 500 (fix 2).
   readBounded(input, { now, country, ms }) -> Promise<the reader's result, plus timedOut / failed when so> */
const path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

const CEILING_MS = 5000;
const empty = (input, extra) => ({ kind: input.text != null ? 'text' : 'unknown', parser: 'none', status: 'failed', items: [], offsets: [], meta: { origSender: '', subject: '', msgDate: null }, ...extra });

if (!isMainThread && workerData && workerData.itinRead) {
  (async () => {
    const R = require('./itinerary-read.js'), { pdfText } = require('./pdftext.js');
    const w = workerData, input = w.input.text != null ? { text: w.input.text } : { name: w.input.name, type: w.input.type, data: Buffer.from(w.input.data) };
    /* tests only (HOGGY_TEST_READ_HOLD=ms; never set in production): hold the reader, to show the ceiling and that the
       server keeps answering meanwhile */
    if (w.holdMs) { const until = Date.now() + w.holdMs; while (Date.now() < until) { /* busy, like a slow parse */ } }
    try { parentPort.postMessage({ ok: true, r: await R.read(input, { pdfText, now: w.now, country: w.country }) }); }
    catch (e) { parentPort.postMessage({ ok: false, error: String((e && e.message) || e).slice(0, 200) }); }
  })();
}

/* One reading in a worker. -> the reader's result; or { startFailed, permanent, reason } when no worker started:
   `permanent` when the platform refused to construct one, else it died or was still not running when time ran out
   (a slow cold start). A worker that started and then ran out of time is a slow reading: { timedOut }. */
function viaWorker(input, { now, country, ms, hold = 0 }) {
  return new Promise(resolve => {
    let done = false, online = false, w;
    const finish = r => { if (done) return; done = true; clearInterval(timer); if (w) w.terminate().catch(() => {}); resolve(r); };
    const data = input.text != null ? { text: String(input.text) } : { name: input.name, type: input.type, data: input.data };
    try {
      w = new Worker(path.join(__dirname, 'itinerary-worker.js'), { workerData: { itinRead: true, input: data, now, country, holdMs: hold }, resourceLimits: { maxOldGenerationSizeMb: 256, stackSizeMb: 4 } });
    } catch (e) { return resolve({ startFailed: true, permanent: true, reason: 'worker threads unavailable: ' + String((e && e.message) || e).slice(0, 80) }); }
    /* the deadline counts time this process was running, not time it was frozen: a gap between ticks (a serverless
       instance frozen between requests) moves the deadline on, so a test left running after a response cannot fail on
       thaw (review r8, fix 8) */
    let deadline = Date.now() + ms, last = Date.now();
    const timer = setInterval(() => { const now = Date.now(); if (now - last > 1000) deadline += now - last; last = now;
      if (now >= deadline) finish(online ? empty(input, { timedOut: true }) : { startFailed: true, reason: `no worker running after ${ms} ms` }); }, Math.min(100, ms));
    if (timer.unref) timer.unref();
    w.on('online', () => { online = true; });
    w.on('message', m => finish(m && m.ok ? m.r : empty(input, { failed: true })));
    w.on('error', e => finish(online ? empty(input, { failed: true }) : { startFailed: true, reason: 'worker failed to start: ' + String((e && (e.code || e.name)) || 'error').slice(0, 60) }));
    w.on('exit', c => finish(online ? empty(input, { failed: true }) : { startFailed: true, reason: `worker exited (code ${c}) before it started` }));
  });
}
/* in this process (review r5b, fix 1 and decision 6): the readers are linear and inputs are capped (3 MB, 50,000
   characters), so this is the fallback where worker threads cannot start. It has no ceiling. */
async function inline(input, { now, country }) {
  try { return await require('./itinerary-read.js').read(input, { pdfText: require('./pdftext.js').pdfText, now, country }); }
  catch (e) { return empty(input, { failed: true }); }
}
/* The mode: "worker" once a worker has read something; "inline" when the platform cannot construct one (for good), or
   while workers fail to start (tried again on every import, so one slow cold start does not decide the instance).
   The self-test reads a built-in sample in a worker. It is started by the first request that needs it (/healthz or an
   import) and awaited inside that request: started at module load, a serverless instance could be frozen between
   requests mid-test, and its timer would fire on thaw before the worker had run (the production "inline" of 4 Dec).
   The mode and the reason for "inline" are logged once each (no content) and shown in /healthz. */
const SAMPLE = { text: 'Booking reference: K4TR9P\nQF504 Thursday 4 March 2027 Sydney (SYD) 07:05 to Brisbane (BNE) 08:35' };
const SELF_TEST_MS = (process.env.HOGGY_TEST_SELFTEST_MS || '10000,15000').split(',').map(Number); /* a slow cold start, then once more (25 s: under Vercel's 30 s); the variable is for tests only */
let MODE = null, REASON = '', PERMANENT = false, testing = null, lastTest = 0; const logged = new Set();
const say = (m, why) => { const line = 'itinerary reader: ' + m + (why ? ` (${why})` : ''); if (!logged.has(line)) { logged.add(line); console.log(line); } };
function setMode(m, why) { MODE = m; REASON = m === 'inline' ? why || '' : ''; say(m, REASON); }
function selfTest() {
  if (MODE === 'worker' || PERMANENT || (MODE === 'inline' && Date.now() - lastTest < 60e3)) return Promise.resolve(MODE); /* inline for now: tested again after a minute (imports retry on their own) */
  if (!testing) testing = (async () => {
    lastTest = Date.now();
    let why = '';
    for (const ms of SELF_TEST_MS) {
      const r = await viaWorker(SAMPLE, { now: Date.parse('2027-01-01T00:00:00Z'), country: 'AU', ms }).catch(e => ({ startFailed: true, reason: String(e && e.message).slice(0, 80) }));
      if (r && !r.startFailed && Array.isArray(r.items) && r.items.length === 1) { setMode('worker'); return MODE; }
      why = (r && r.reason) || (r && r.timedOut ? 'the self-test reading ran out of time' : 'the self-test reading failed');
      if (r && r.permanent) { PERMANENT = true; break; }
    }
    setMode('inline', why); return MODE;
  })().finally(() => { testing = null; });
  return testing;
}
const mode = () => MODE, reason = () => REASON;
/* for /healthz (review r8, fix 8): the mode within `ms`, else "testing" while the self-test runs on */
async function quickMode(ms = 1500) {
  let t; const r = await Promise.race([selfTest(), new Promise(res => { t = setTimeout(() => res(null), ms); })]); clearTimeout(t);
  return r || 'testing';
}

async function readBounded(input, { now, country, ms = CEILING_MS } = {}) {
  if (PERMANENT) return inline(input, { now, country }); /* no wait for the self-test: this import's own worker proves the mode */
  /* "worker", or "inline" for now: try a worker for this import; one that answers proves the mode */
  const r = await viaWorker(input, { now, country, ms, hold: Math.min(30000, +process.env.HOGGY_TEST_READ_HOLD || 0) });
  if (r.startFailed) { if (r.permanent) PERMANENT = true; if (MODE !== 'inline' || r.permanent) setMode('inline', r.reason); return inline(input, { now, country }); }
  if (MODE !== 'worker') setMode('worker');
  return r;
}
module.exports = { quickMode, readBounded, selfTest, mode, reason, inline, viaWorker, SELF_TEST_MS, CEILING_MS };
