'use strict';
/* Preload for tests (node --require): records every network connection to a host that is not this machine, and every
   load of the Anthropic SDK, into the file named by HOGGY_OUTBOUND_LOG (itinerary slice 8: with no key, no path may
   call out). The connection goes to a closed local port instead, so a call that slipped through reaches nothing. */
const fs = require('node:fs'), net = require('node:net'), Module = require('node:module');
const LOG = process.env.HOGGY_OUTBOUND_LOG;
const note = line => { if (LOG) fs.appendFileSync(LOG, line + '\n'); };
const local = h => !h || /^(127\.|::1$|localhost$|::ffff:127\.)/.test(String(h)) || String(h).startsWith('/');
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  if (Array.isArray(args[0])) args = [...args[0]]; /* net.connect() passes its normalised [options, callback] */
  const o = args[0] && typeof args[0] === 'object' ? args[0] : { port: args[0], host: typeof args[1] === 'string' ? args[1] : 'localhost' };
  const host = o.path || o.host || 'localhost';
  if (!local(host)) { note('connect ' + host + ':' + o.port); return connect.call(this, { ...o, host: '127.0.0.1', port: 9, path: undefined }, ...args.slice(1).filter(f => typeof f === 'function')); } /* to a closed local port: refused */
  return connect.apply(this, args);
};
const load = Module._load;
Module._load = function (request, ...rest) { if (/@anthropic-ai\/sdk/.test(String(request))) note('load ' + request); return load.call(this, request, ...rest); };
