'use strict';
/* Preload for tests (node --require): makes worker_threads.Worker throw, as on a platform that cannot start one
   (itinerary review r5b, fix 1). */
const wt = require('node:worker_threads');
wt.Worker = class { constructor() { throw new Error('worker threads are not available here'); } };
