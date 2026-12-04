'use strict';
/* Lifecycle and matching (itinerary spec 4.3, 4.6; slice 5). Pure functions, shared by ingest() and the item API:
   - matchTrip(): which trip an item belongs to, by rules 1 to 4 (hint tag, conference registration, one trip's window
     and place), or none ("Which trip?").
   - findMatch() and compare(): whether a new reading is a booking already held (dedupe key; a flight's reference and
     passenger; a reschedule under the same reference), and what it changes: nothing (link), empty fields only (a
     reminder or a boarding pass: fill, no review), or fields (a change, with history, "Changed"; fields the doctor typed
     are not overwritten: "Typed by you"). An older email never wins.
   - cancelMatches(): the bookings a cancellation names.
   - undo / useEmail / keep: what the S5 buttons do to an item's history and status. */
const I = require('./itinerary.js');

/* ---------- names and values ---------- */
const TITLES = /^(mr|mrs|ms|miss|mx|dr|mstr|prof|sir|dame)\.?$/i;
/* the surname: "Sam Example", "MR SAM EXAMPLE", "EXAMPLE/SAM DR", "Dr Sam Example (2 adults)" -> "example" */
const surname = n => {
  let s = String(n || '').replace(/\(.*?\)/g, ' ').trim(); if (!s) return '';
  if (s.includes('/')) return s.split('/')[0].trim().split(/\s+/).pop().toLowerCase().replace(/[^a-z'-]/g, '');
  const w = s.split(/\s+/).filter(x => !TITLES.test(x)); return (w.pop() || '').toLowerCase().replace(/[^a-z'-]/g, '');
};
const norm = v => v == null ? '' : String(v).normalize('NFKC').replace(/\s+/g, ' ').trim().toUpperCase();
const placeKey = p => p ? norm(p.code || p.name || p.addr) : '';
/* the fields a reading can change, and how each compares */
const FIELDS = {
  startLocal: x => norm(x.startLocal), endLocal: x => norm(x.endLocal), from: x => placeKey(x.from), to: x => placeKey(x.to),
  title: x => x.kind === 'flight' ? '' : norm(x.title), provider: x => norm(x.provider), providerRef: x => norm(x.providerRef), flight: x => norm((x.details || {}).flight)
};
/* read and set a field, the flight number living in details */
const getF = (x, k) => k === 'flight' ? (x.details || {}).flight : x[k];
const setF = (x, k, v) => { if (k === 'flight') { x.details = { ...(x.details || {}), flight: v }; if (x.kind === 'flight') x.title = ''; } else x[k] = v; };
const surnames = x => [].concat(((x.details || {}).passengers) || [], x._names || []).map(surname).filter(Boolean);

/* ---------- trip matching (4.6) ---------- */
function windowOf(trip) {
  if (!trip || !trip.conf || !trip.conf.start) return null;
  const p = trip.plan || {}, b = Math.max(0, Math.min(30, +p.before || 0)), a = Math.max(0, Math.min(30, +p.after || 0));
  return { from: I.addDays(trip.conf.start, -3 - b), to: I.addDays(trip.conf.end || trip.conf.start, 3 + a) };
}
const inWindow = (trip, day) => { const w = windowOf(trip); return !!(w && day && day >= w.from && day <= w.to); };
const coordsOf = p => { if (!p) return null; if (p.lat != null && p.lng != null) return [+p.lat, +p.lng]; const a = p.code ? I.airport(p.code) : null; return a && a.lat != null ? [a.lat, a.lng] : null; };
const dist = (p, c) => I.km(p, [+c.lat, +c.lng]);
/* -> { trip, rule } or null. `hint` is the +tag or #tag; `mentions(text, conf)` is the conference-name matcher
   (lib/reviews.js) */
function matchTrip(it, trips, { hint, mentions } = {}) {
  trips = (trips || []).filter(t => t && t.id);
  if (hint) { const t = trips.find(x => x.tag && String(x.tag).toLowerCase() === String(hint).toLowerCase()); if (t) return { trip: t, rule: 1 }; }
  const day = String(it.startLocal || '').slice(0, 10); if (!day) return null;
  if (it.kind === 'event' && mentions) {
    const t = trips.find(x => x.conf && x.conf.name && mentions(`${it.title || ''}`, x.conf) && day >= I.addDays(x.conf.start, -1) && day <= I.addDays(x.conf.end || x.conf.start, 1));
    if (t) return { trip: t, rule: 2 };
  }
  const open = trips.filter(t => inWindow(t, day));
  let hits;
  if (['flight', 'rail', 'car', 'bus', 'ferry'].includes(it.kind)) {
    hits = open.filter(t => { const c = t.conf && t.conf.lat != null ? t.conf : null; if (!c) return false; return [it.from, it.to].map(coordsOf).some(p => p && dist(p, c) <= 150); });
  } else if (it.kind === 'stay') {
    hits = open.filter(t => { const c = t.conf || {}, p = it.to || {}, pc = coordsOf(p);
      if (pc && c.lat != null) return dist(pc, c) <= 50;
      const city = String(c.city || '').toLowerCase(); return !!city && [p.city, p.addr, p.name].some(v => v && String(v).toLowerCase().includes(city)); });
    if (!hits.length && open.length === 1 && !coordsOf(it.to)) hits = open; /* no coordinates: the window decides only when one trip overlaps */
  } else hits = open.length === 1 ? open : [];
  return hits.length === 1 ? { trip: hits[0], rule: 3 } : null;
}

/* ---------- is it a booking already held? (4.3) ---------- */
/* `n` a new (validated) item; `held` the user's items (API form); `used` ids already matched in this import.
   -> { item, how: 'key' | 'ref' } or null */
function findMatch(n, held, used = new Set()) {
  const pool = held.filter(e => e.kind === n.kind && !used.has(e.id));
  const sn = surnames(n), paxOk = e => { const se = surnames(e); return !(sn.length && se.length && !sn.some(s => se.includes(s))); };
  /* a flight under another reference is another passenger's booking: never merged silently */
  const refOk = e => n.kind !== 'flight' || !n.providerRef || !e.providerRef || norm(n.providerRef) === norm(e.providerRef);
  const byKey = pool.find(e => e.dedupeKey === n.dedupeKey && refOk(e) && paxOk(e));
  if (byKey) return { item: byKey, how: 'key' };
  if (!n.providerRef) return null;
  const ref = norm(n.providerRef), byRef = pool.filter(e => (norm(e.providerRef) === ref || norm((e.details || {}).agent_ref) === ref) && paxOk(e) && e.status !== 'cancelled');
  if (n.kind === 'flight') {
    /* a reschedule: the same reference and route, another number or date */
    const route = byRef.filter(e => placeKey(e.from) === placeKey(n.from) && placeKey(e.to) === placeKey(n.to));
    return route.length === 1 ? { item: route[0], how: 'ref' } : null; /* another route under the reference is another leg (a return), never a reschedule */
  }
  return byRef.length === 1 ? { item: byRef[0], how: 'ref' } : null;
}
const latestMsg = e => Math.max(0, ...Object.values(e.fieldsSrc || {}).map(s => (s && +s.msg) || 0));
/* the new reading `n` against the held item `e`. -> { type: 'link' | 'fill' | 'change' | 'older', next, entry, typed }
   next: the merged item (API form); entry: the history entry for applied changes; typed: the entry for changes the
   doctor's own values stopped. A stay under a second reference (an agent's and the hotel's) keeps both. */
function compare(e, n, { msgDate } = {}) {
  const next = { ...e, from: { ...(e.from || {}) }, to: { ...(e.to || {}) }, details: { ...(e.details || {}) } };
  const before = {}, after = {}, tBefore = {}, tAfter = {}; let fills = 0;
  for (const [k, f] of Object.entries(FIELDS)) {
    const a = f(e), b = f(n); if (!b) continue;
    if (k === 'providerRef' && e.kind !== 'flight' && a && a !== b) { if (!next.details.agent_ref && norm(next.details.agent_ref) !== b) { next.details.agent_ref = n.providerRef; fills++; } continue; }
    if (!a) { setF(next, k, getF(n, k)); fills++; continue; }
    if (a === b) continue;
    if (((e.fieldsSrc || {})[k === 'flight' ? 'details' : k] || {}).how === 'user') { tBefore[k] = getF(e, k); tAfter[k] = getF(n, k); continue; }
    before[k] = getF(e, k); after[k] = getF(n, k); setF(next, k, getF(n, k));
  }
  /* details: empty ones are filled (seat, terminal, gate); a value already held is kept */
  for (const [k, v] of Object.entries(n.details || {})) if (v != null && v !== '' && (next.details[k] == null || next.details[k] === '')) { next.details[k] = v; fills++; }
  const changed = Object.keys(before).length, typed = Object.keys(tBefore).length;
  if (changed || typed) {
    if (msgDate && latestMsg(e) && msgDate < latestMsg(e)) return { type: 'older' }; /* an old email forwarded late never wins */
    return { type: 'change', next, entry: changed ? { kind: 'change', before, after } : null, typed: typed ? { kind: 'typed', before: tBefore, after: tAfter } : null };
  }
  return { type: fills ? 'fill' : 'link', next };
}

/* ---------- cancellations ---------- */
/* the held bookings a cancellation names: its references (and, for flights, the numbers it lists) */
function cancelMatches(held, { refs = [], flights = [] }) {
  const R = new Set(refs.map(norm).filter(Boolean)), F = new Set(flights.map(norm).filter(Boolean));
  if (!R.size) return [];
  return held.filter(e => e.status !== 'cancelled' && (R.has(norm(e.providerRef)) || R.has(norm((e.details || {}).agent_ref))) && (e.kind !== 'flight' || !F.size || F.has(norm((e.details || {}).flight))));
}

/* ---------- the S5 buttons ---------- */
const without = (rs, r) => (rs || []).filter(x => x !== r);
/* Undo: the last applied change is reverted -> { next, history, reasons } or null */
function undo(e) {
  const h = (e.history || []).slice(); let i = h.length - 1; while (i >= 0 && h[i].kind !== 'change') i--;
  if (i < 0) return null;
  const top = h.splice(i, 1)[0], next = { ...e }; for (const [k, v] of Object.entries(top.before || {})) setF(next, k, v);
  return { next, history: h, reasons: without(e.reasons, 'Changed') };
}
/* Use email: the values the doctor's typing stopped are applied */
function useEmail(e) {
  const h = (e.history || []).slice(); let i = h.length - 1; while (i >= 0 && h[i].kind !== 'typed') i--;
  if (i < 0) return null;
  const top = h.splice(i, 1)[0], next = { ...e }; for (const [k, v] of Object.entries(top.after || {})) setF(next, k, v);
  h.push({ ...top, kind: 'change', at: Date.now() }); /* now an applied change: Undo brings the typed value back */
  return { next, history: h, reasons: without(e.reasons, 'Typed by you'), fields: Object.keys(top.after || {}).map(k => k === 'flight' ? 'details' : k) };
}
/* Keep (a cancelled booking): active again */
const keep = e => ({ status: 'active', reasons: without(e.reasons, 'Cancelled') });

module.exports = { surname, surnames, windowOf, inWindow, matchTrip, findMatch, compare, latestMsg, cancelMatches, undo, useEmail, keep, FIELDS };
