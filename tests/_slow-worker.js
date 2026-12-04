'use strict';
/* Preload for tests (node --require): the first HOGGY_TEST_SLOW_WORKERS workers never come online, as when a serverless
   instance is frozen mid-start or a cold start is slow (production /healthz said "inline", 4 Dec 2026); later ones are
   real. Itinerary slice 4. */
const wt = require('node:worker_threads'), { EventEmitter } = require('node:events'), Real = wt.Worker;
let left = +process.env.HOGGY_TEST_SLOW_WORKERS || 0;
wt.Worker = class extends EventEmitter {
  constructor(...a) { super(); if (left-- > 0) { this.terminate = async () => 0; return; } return new Real(...a); }
};
