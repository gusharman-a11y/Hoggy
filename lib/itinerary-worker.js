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

/* one reading in a worker; { startFailed: true } when the platform cannot start one */
function viaWorker(input, { now, country, ms }) {
  return new Promise(resolve => {
    let done = false, online = false, w;
    const finish = r => { if (done) return; done = true; clearTimeout(timer); if (w) w.terminate().catch(() => {}); resolve(r); };
    const data = input.text != null ? { text: String(input.text) } : { name: input.name, type: input.type, data: input.data };
    try {
      w = new Worker(path.join(__dirname, 'itinerary-worker.js'), { workerData: { itinRead: true, input: data, now, country, holdMs: Math.min(30000, +process.env.HOGGY_TEST_READ_HOLD || 0) }, resourceLimits: { maxOldGenerationSizeMb: 256, stackSizeMb: 4 } });
    } catch (e) { return resolve({ startFailed: true }); }
    const timer = setTimeout(() => finish(empty(input, { timedOut: true })), ms);
    w.on('online', () => { online = true; });
    w.on('message', m => finish(m && m.ok ? m.r : empty(input, { failed: true })));
    w.on('error', () => finish(online ? empty(input, { failed: true }) : { startFailed: true }));
    w.on('exit', () => finish(online ? empty(input, { failed: true }) : { startFailed: true }));
  });
}
/* in this process (review r5b, fix 1 and decision 6): the readers are linear and inputs are capped (3 MB, 50,000
   characters), so this is the fallback where worker threads cannot start. It has no ceiling. */
async function inline(input, { now, country }) {
  try { return await require('./itinerary-read.js').read(input, { pdfText: require('./pdftext.js').pdfText, now, country }); }
  catch (e) { return empty(input, { failed: true }); }
}
/* The mode, from a start-up self-test that reads a built-in sample in a worker: "worker" when that gives its one flight,
   else "inline". One log line says which (no content). /healthz reports it. */
const SAMPLE = { text: 'Booking reference: K4TR9P\nQF504 Thursday 4 March 2027 Sydney (SYD) 07:05 to Brisbane (BNE) 08:35' };
let MODE = null, testing = null;
function selfTest() {
  if (!testing) testing = viaWorker(SAMPLE, { now: Date.parse('2027-01-01T00:00:00Z'), country: 'AU', ms: 10000 })
    .then(r => r && !r.startFailed && Array.isArray(r.items) && r.items.length === 1 ? 'worker' : 'inline', () => 'inline')
    .then(m => { MODE = m; console.log('itinerary reader: ' + m); return m; });
  return testing;
}
const mode = () => MODE;

async function readBounded(input, { now, country, ms = CEILING_MS } = {}) {
  if ((await selfTest()) === 'inline') return inline(input, { now, country });
  const r = await viaWorker(input, { now, country, ms });
  if (r.startFailed) { if (MODE !== 'inline') console.log('itinerary reader: inline (a worker failed to start)'); MODE = 'inline'; return inline(input, { now, country }); }
  return r;
}
module.exports = { readBounded, selfTest, mode, inline, CEILING_MS };
