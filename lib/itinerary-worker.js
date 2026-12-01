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

function readBounded(input, { now, country, ms = CEILING_MS } = {}) {
  return new Promise(resolve => {
    let done = false, w;
    const finish = r => { if (done) return; done = true; clearTimeout(timer); if (w) w.terminate().catch(() => {}); resolve(r); };
    const data = input.text != null ? { text: String(input.text) } : { name: input.name, type: input.type, data: input.data };
    try {
      w = new Worker(path.join(__dirname, 'itinerary-worker.js'), { workerData: { itinRead: true, input: data, now, country, holdMs: Math.min(30000, +process.env.HOGGY_TEST_READ_HOLD || 0) }, resourceLimits: { maxOldGenerationSizeMb: 256, stackSizeMb: 4 } });
    } catch (e) { return resolve(empty(input, { failed: true })); }
    const timer = setTimeout(() => finish(empty(input, { timedOut: true })), ms);
    w.on('message', m => finish(m && m.ok ? m.r : empty(input, { failed: true })));
    w.on('error', () => finish(empty(input, { failed: true })));
    w.on('exit', () => finish(empty(input, { failed: true })));
  });
}
module.exports = { readBounded, CEILING_MS };
