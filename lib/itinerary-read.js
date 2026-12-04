'use strict';
/* Readers: one received thing (an email, an attached .eml, a calendar file, a wallet pass, a PDF, pasted text) -> the
   bookings it states (itinerary spec A2, section 4.2). Server side only; nothing here goes to the network or evaluates
   content. Order: unwrap (raw MIME, attached message/rfc822, inline Gmail / Outlook / Apple Mail forwards) -> .ics ->
   .pkpass -> schema.org JSON-LD and microdata -> PDF text layer -> generic rules (flight number + airports + date and
   time + a booking reference; check-in and check-out + a reference). Vendor templates come in slice 4.
   Structured readers win: when a document carries .ics, a pass or markup, the generic rules do not run on it (so text in
   an email cannot add bookings the structured data does not state).
   read({ name, type, data | text }, { pdfText, now, country }) -> Promise<{ kind, parser, status, items, meta }>
   Each item is an input for lib/itinerary.js validate(), plus _how ('ics' | 'pkpass' | 'jsonld' | 'microdata' | 'generic')
   and _offsets (stated UTC offsets, checked against the place's zone). */
const M = require('./mime.js');
const I = require('./itinerary.js');
const { clinical } = require('./clinical.js');
const TPL = require('./itinerary-templates.js');

/* IATA airline designators for the carriers AU/NZ doctors fly (facts; name as the airline writes it) */
const AIRLINES = { QF: 'Qantas', VA: 'Virgin Australia', JQ: 'Jetstar', NZ: 'Air New Zealand', ZL: 'Rex', TT: 'Tigerair', QQ: 'Alliance Airlines', '3K': 'Jetstar Asia', GK: 'Jetstar Japan', SQ: 'Singapore Airlines',
  TR: 'Scoot', EK: 'Emirates', QR: 'Qatar Airways', EY: 'Etihad', CX: 'Cathay Pacific', UA: 'United', AA: 'American Airlines', DL: 'Delta', HA: 'Hawaiian Airlines', AC: 'Air Canada', BA: 'British Airways', LH: 'Lufthansa',
  AF: 'Air France', KL: 'KLM', NH: 'ANA', JL: 'Japan Airlines', MH: 'Malaysia Airlines', TG: 'Thai Airways', GA: 'Garuda Indonesia', VN: 'Vietnam Airlines', CI: 'China Airlines', BR: 'EVA Air', FJ: 'Fiji Airways',
  NF: 'Air Vanuatu', PX: 'Air Niugini', SB: 'Aircalin', TN: 'Air Tahiti Nui', D7: 'AirAsia X', AK: 'AirAsia', TK: 'Turkish Airlines', LA: 'LATAM', KE: 'Korean Air', OZ: 'Asiana', CZ: 'China Southern', MU: 'China Eastern',
  CA: 'Air China', HU: 'Hainan Airlines', AI: 'Air India', UL: 'SriLankan', WY: 'Oman Air', SA: 'South African Airways', ET: 'Ethiopian', VS: 'Virgin Atlantic', IB: 'Iberia', AZ: 'ITA Airways', LX: 'SWISS', OS: 'Austrian',
  SK: 'SAS', AY: 'Finnair', EI: 'Aer Lingus', AS: 'Alaska Airlines', WN: 'Southwest', B6: 'JetBlue', PR: 'Philippine Airlines', '5J': 'Cebu Pacific', FD: 'Thai AirAsia', VJ: 'VietJet', OD: 'Batik Air', MI: 'SilkAir', TZ: 'Scoot' };

/* ---------- dates and times in text ---------- */
const MON = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };
const MONRE = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const pad = n => String(n).padStart(2, '0');
const ymd = (y, m, d) => { y = +y; if (y < 100) y += 2000; const s = `${y}-${pad(m)}-${pad(d)}`; return I.isDate(s) ? s : null; };
/* every date in a text, in order: 2027-03-04, 4 March 2027, 04 Mar 27, March 4, 2027, 4/3/2027 (day first, as in AU and
   NZ), and "Thu 4 Mar" with the year taken from the reference date (the next such day on or after it) */
function dates(text, ref) {
  const t = String(text || ''), out = [], taken = [];
  const push = (i, len, v) => { if (v && !taken.some(([a, b]) => i < b && i + len > a)) { out.push({ i, v }); taken.push([i, i + len]); } };
  for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) push(m.index, m[0].length, ymd(m[1], m[2], m[3]));
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s-]+${MONRE}\\.?,?[\\s-]+(\\d{4}|\\d{2})\\b`, 'gi'))) push(m.index, m[0].length, ymd(m[3], MON[m[2].toLowerCase()], m[1]));
  for (const m of t.matchAll(new RegExp(`\\b${MONRE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'gi'))) push(m.index, m[0].length, ymd(m[3], MON[m[1].toLowerCase()], m[2]));
  for (const m of t.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g)) push(m.index, m[0].length, ymd(m[3], m[2], m[1]));
  const r = ref ? new Date(ref) : null;
  /* "Tue, Mar 9" (month first, no year), from the reference date like "Thu 4 Mar" below */
  if (r && !isNaN(r)) for (const m of t.matchAll(new RegExp(`\\b${MONRE}\\.?[ \\t]+(\\d{1,2})(?:st|nd|rd|th)?\\b(?![,]?[ \\t]*\\d{4})(?![:.]\\d)`, 'gi'))) {
    const mo = MON[m[1].toLowerCase()], ry = r.getUTCFullYear(); let v = ymd(ry, mo, m[2]);
    if (v && v < r.toISOString().slice(0, 10)) v = ymd(ry + 1, mo, m[2]);
    push(m.index, m[0].length, v);
  }
  if (r && !isNaN(r)) for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONRE}\\b`, 'gi'))) {
    const mo = MON[m[2].toLowerCase()], ry = r.getUTCFullYear(); let v = ymd(ry, mo, m[1]);
    if (v && v < r.toISOString().slice(0, 10)) v = ymd(ry + 1, mo, m[1]);
    push(m.index, m[0].length, v);
  }
  return out.sort((a, b) => a.i - b.i);
}
/* times: 07:05, 7:05 pm, 7.05pm, 19:30 (a dot only with am or pm, so $4.30 is not a time) */
function times(text) {
  const out = [];
  for (const m of String(text || '').matchAll(/\b([01]?\d|2[0-3])(?::([0-5]\d)\s*(am|pm|a\.m\.|p\.m\.)?|\.([0-5]\d)\s*(am|pm|a\.m\.|p\.m\.))(?![\d:])/gi)) {
    let h = +m[1]; const mi = m[2] || m[4], ap = (m[3] || m[5] || '').toLowerCase().replace(/\./g, '');
    if (ap) { if (h > 12 || h === 0) continue; if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; }
    out.push({ i: m.index, v: `${pad(h)}:${mi}` });
  }
  return out;
}
/* "2027-02-16T07:05:00+11:00" -> { local: '2027-02-16T07:05', offset: 660 } (offset null when none is stated) */
function isoLocal(v) {
  const m = String(v || '').match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/);
  if (!m) return null;
  if (!m[2]) return { local: m[1], offset: null, date: true };
  const off = m[4] === 'Z' ? 0 : m[4] ? (m[4][0] === '-' ? -1 : 1) * (+m[4].slice(1, 3) * 60 + +m[4].slice(-2)) : null;
  return { local: `${m[1]}T${m[2]}:${m[3]}`, offset: off };
}
/* Labelled references, read by a scanner rather than one regex: stacked optional whitespace runs ("booking", 49,000
   spaces, "!") made the old pattern take minutes (review r5, fix 1). Each label is looked at once; at most 400 characters
   of spaces, ":" and "#" are skipped after it. */
const LABEL_RE = /\b(?:(booking|reservation|confirmation|itinerary)|(pnr|record locator))\b/gi;
const REF_WORD = /^(?:reference|ref\.?|code|number|no\.?|id)(?![A-Za-z0-9])/i;
const skipSep = (t, q) => { let k = 0; while (q < t.length && k++ < 400 && /[\s:# ]/.test(t[q])) q++; return q; };
/* a run of letters and digits (and hyphens when asked) at q, standing alone, min..max long */
function tokenAt(t, q, min, max, hyphen) {
  if (q > 0 && /\w/.test(t[q - 1])) return null;
  const ok = hyphen ? /[A-Za-z0-9-]/ : /[A-Za-z0-9]/; let e = q;
  while (e < t.length && e - q <= max && ok.test(t[e])) e++;
  if (e - q < min || e - q > max || (e < t.length && /\w/.test(t[e]))) return null;
  return t.slice(q, e);
}
/* each value that follows a label: "Booking reference: Q7XK2M", "Confirmation # 88342", "PNR K4TR9P", "booking is Q7XK2M" */
function* labelled(text, { needWord = false, min = 5, max = 10, hyphen = false } = {}) {
  const t = String(text || '').slice(0, 200000), re = new RegExp(LABEL_RE.source, 'gi'); let m, n = 0;
  while ((m = re.exec(t)) && n++ < 200) {
    const pnr = !!m[2], start = re.lastIndex, q = skipSep(t, start), hash = /[#:]/.test(t.slice(start, q)); let v = null; /* "Confirmation: 3409918822", "Booking # 88342" */
    const isAt = x => /^is(?![A-Za-z0-9])/i.test(t.slice(x, x + 3)) ? skipSep(t, x + 2) : x;
    if (!pnr) { const w = REF_WORD.exec(t.slice(q, q + 12)); if (w) v = tokenAt(t, isAt(skipSep(t, q + w[0].length)), min, max, hyphen); }
    if (!v && (!needWord || hash || pnr)) v = tokenAt(t, isAt(q), min, pnr ? Math.min(max, 8) : max, hyphen);
    if (v) yield { v: v.toUpperCase(), i: m.index };
  }
}
/* the first labelled reference that looks like one (six letters, or letters and digits): "Booking confirmation" is not */
function refIn(text) {
  for (const { v } of labelled(text)) if ((/\d/.test(v) || /^[A-Z]{6}$/.test(v)) && !/^(NUMBER|REFERENCE|CONFIRMED|DETAILS|BOOKING|ITINERARY)$/.test(v)) return v;
  return '';
}

/* ---------- .ics (RFC 5545) ---------- */
function icsEvents(text) {
  const lines = String(text || '').replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n'), evs = []; let cur = null, cal = {};
  for (const l of lines.slice(0, 20000)) {
    const m = l.match(/^([A-Za-z-]+)((?:;[^:]*)?):(.*)$/); if (!m) continue;
    const name = m[1].toUpperCase(), params = Object.fromEntries((m[2] || '').split(';').filter(Boolean).map(p => { const i = p.indexOf('='); return [p.slice(0, i).toUpperCase(), p.slice(i + 1).replace(/^"|"$/g, '')]; }));
    const val = m[3].replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
    if (name === 'BEGIN' && val.toUpperCase() === 'VEVENT') { cur = {}; continue; }
    if (name === 'END' && val.toUpperCase() === 'VEVENT') { if (cur && evs.length < 50) evs.push(cur); cur = null; continue; }
    if (cur) cur[name] = { val, params }; else cal[name] = val;
  }
  return { cal, evs };
}
/* an ics date-time -> { local, tz, utc, date } */
function icsTime(p) {
  if (!p) return null;
  const v = p.val.trim(), d = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/); if (!d) return null;
  const date = `${d[1]}-${d[2]}-${d[3]}`;
  if (!d[4] || p.params.VALUE === 'DATE') return { date, local: date };
  const local = `${date}T${d[4]}:${d[5]}`;
  if (d[7]) return { local, utc: Date.UTC(+d[1], +d[2] - 1, +d[3], +d[4], +d[5]) };
  const tz = p.params.TZID && I.zoneOk(p.params.TZID) ? p.params.TZID : null;
  return { local, tz };
}
/* a time from the file, as wall time in the zone of the place it happens (the airport's zone wins over the file's TZID) */
function wallIn(t, tz) {
  if (!t) return null; if (t.date && !t.local.includes('T')) return t.local;
  if (t.utc != null) return tz ? I.fromInstant(t.utc, tz) : null;
  if (t.tz && tz && t.tz !== tz) { const r = I.toInstant(t.local, t.tz); return r.utc != null ? I.fromInstant(r.utc, tz) : t.local; }
  return t.local;
}
const FLIGHT_RE = /\b([A-Z0-9]{2})\s?(\d{1,4})\b/g;
const airportCodes = text => { const out = []; for (const m of String(text || '').matchAll(/\(([A-Z]{3})\)|\b([A-Z]{3})\b(?=\s*(?:-|–|—|→|>|to\b|\)))|(?:-|–|—|→|>|\bto)\s*\b([A-Z]{3})\b|\b([A-Z]{3})\b(?=[ \t]{1,3}\d{1,2}[:.]\d{2})/g)) { const c = m[1] || m[2] || m[3] || m[4]; /* "SYD 08:30": a code beside its time */ if (I.airport(c) && !out.includes(c)) out.push(c); } return out; };
function flightIn(text) { for (const m of String(text || '').matchAll(FLIGHT_RE)) if (AIRLINES[m[1]]) return { carrier: m[1], number: m[2], i: m.index }; return null; }
/* a calendar entry that is not a flight, a stay or a multi-day event: kept, but it never files itself (review r5, fix 4) */
const CAL_ENTRY = 'A calendar entry, not a booking: check it is yours';
const STAY_WORD = /\b(hotel|stay|check[- ]?in|accommodation|resort|apartment|motel|lodge|inn|suites|airbnb|room)\b/i;
function readIcs(text, ctx) {
  const { cal, evs } = icsEvents(text), items = [];
  /* a cancellation names the bookings it cancels (slice 5); it, or a meeting invite (METHOD:REQUEST), never creates one (review r5, fix 4) */
  const noteCancel = e => { if (!ctx.cancels) return; const D = (e.DESCRIPTION || {}).val || '', S = (e.SUMMARY || {}).val || '', r = refIn(D) || refIn(S), f = flightIn(S) || flightIn(D); if (r) ctx.cancels.push({ ref: r, flight: f ? f.carrier + f.number : null }); };
  if (/CANCEL/i.test(cal.METHOD || '')) { evs.forEach(noteCancel); return items; }
  if (/REQUEST/i.test(cal.METHOD || '')) return items;
  for (const e of evs) {
    if (/CANCELLED/i.test((e.STATUS || {}).val || '')) { noteCancel(e); continue; }
    const S = (e.SUMMARY || {}).val || '', L = (e.LOCATION || {}).val || '', D = (e.DESCRIPTION || {}).val || '', all = `${S}\n${L}\n${D}`;
    const st = icsTime(e.DTSTART), en = icsTime(e.DTEND); if (!st) continue;
    const ref = refIn(D) || refIn(S);
    const fl = flightIn(S) || flightIn(D), codes = airportCodes(`${S}\n${L}\n${D}`);
    if (fl && codes.length >= 2) {
      const from = I.airport(codes[0]), to = I.airport(codes[1]);
      items.push({ kind: 'flight', provider: AIRLINES[fl.carrier], providerRef: ref, details: { flight: fl.carrier + fl.number, seat: (D.match(/\bSeat:?\s*(\d{1,2}[A-K])\b/i) || [])[1] }, from: { code: from.iata }, to: { code: to.iata },
        startLocal: wallIn(st, from.tz), endLocal: wallIn(en, to.tz), _how: 'ics' });
      continue;
    }
    const allDay = !st.local.includes('T');
    if (STAY_WORD.test(S)) {
      const name = S.replace(/^(hotel (reservation|booking)|stay|reservation|booking|check[- ]?in)\s*(at|:|-|–)?\s*/i, '').trim() || S;
      const place = { name, addr: L || undefined };
      const z = I.zoneOf({ ...place, country: ctx.country });
      items.push({ kind: 'stay', title: name, to: place, providerRef: ref, startLocal: (wallIn(st, z && z.tz) || st.local).slice(0, 10), endLocal: en ? (wallIn(en, z && z.tz) || en.local).slice(0, 10) : null,
        details: allDay ? {} : { checkin_time: (wallIn(st, z && z.tz) || '').slice(11, 16) || undefined, checkout_time: en && (wallIn(en, z && z.tz) || '').slice(11, 16) || undefined }, _how: 'ics' });
      continue;
    }
    const venue = L.split(',')[0].trim(), place = venue ? { name: venue, addr: L.includes(',') ? L.slice(L.indexOf(',') + 1).trim() : undefined } : {};
    if (allDay || (en && en.local.slice(0, 10) !== st.local.slice(0, 10))) {
      /* a calendar file's all-day end is exclusive: 4-6 Aug is DTEND 7 Aug */
      const last = en ? (allDay ? I.addDays(en.local, -1) : en.local.slice(0, 10)) : st.local.slice(0, 10);
      const end = last < st.local.slice(0, 10) ? st.local.slice(0, 10) : last;
      items.push({ kind: 'event', title: S, to: place, startLocal: st.local.slice(0, 10), endLocal: end, details: { venue: venue || undefined, venue_addr: place.addr, reg_ref: ref || undefined }, _how: 'ics', _why: end === st.local.slice(0, 10) ? [CAL_ENTRY] : undefined });
    } else {
      const z = I.zoneOf({ ...place, country: ctx.country }), tz = st.tz || (z && z.tz) || (st.utc != null ? 'UTC' : null);
      items.push({ kind: 'other', title: S, from: place, startLocal: wallIn(st, tz), startTz: tz || undefined, providerRef: ref, details: {}, _how: 'ics', _why: [CAL_ENTRY] });
    }
  }
  return items;
}

/* ---------- Apple Wallet pass ---------- */
function readPkpass(buf) {
  const files = M.unzip(buf), pj = files.get('pass.json'); if (!pj) throw new Error('no pass.json');
  const p = M.parseJson(pj.toString('utf8').replace(/^﻿/, '')); if (!p || typeof p !== 'object') throw new Error('bad pass.json');
  const bp = p.boardingPass; if (!bp) return [];
  const sem = p.semantics || {}, fields = [...(bp.headerFields || []), ...(bp.primaryFields || []), ...(bp.secondaryFields || []), ...(bp.auxiliaryFields || []), ...(bp.backFields || [])];
  const f = re => { const x = fields.find(y => re.test(String(y.key || '')) || re.test(String(y.label || ''))); return x ? String(x.value ?? '').trim() : ''; };
  const ref = String(sem.confirmationNumber || f(/booking|confirmation|pnr|reference/i) || '').toUpperCase();
  if (bp.transitType !== 'PKTransitTypeAir') return [];
  const carrier = String(sem.airlineCode || '').toUpperCase(), num0 = String(sem.flightNumber || '').toUpperCase().replace(/\s+/g, ''), num = carrier && num0.startsWith(carrier) ? num0.slice(carrier.length) : num0;
  const fno = carrier && num ? carrier + num : (f(/flight/i).replace(/\s+/g, '').toUpperCase());
  const from = String(sem.departureAirportCode || (bp.primaryFields || [])[0]?.value || '').toUpperCase(), to = String(sem.destinationAirportCode || (bp.primaryFields || [])[1]?.value || '').toUpperCase();
  const dep = isoLocal(sem.currentDepartureDate || sem.originalDepartureDate || p.relevantDate), arr = isoLocal(sem.currentArrivalDate || sem.originalArrivalDate);
  const seat = (sem.seats && sem.seats[0] && (sem.seats[0].seatNumber || `${sem.seats[0].seatRow || ''}${sem.seats[0].seatLetter || ''}`)) || f(/^seat$/i);
  const pn = sem.passengerName ? [sem.passengerName.givenName, sem.passengerName.familyName].filter(Boolean).join(' ') : f(/passenger|name/i);
  const conv = (x, code) => { if (!x) return null; if (x.offset == null) return x.local; const a = I.airport(code), r = Date.parse(x.local + ':00Z') - x.offset * 60e3; return a ? I.fromInstant(r, a.tz) : x.local; };
  return [{ kind: 'flight', provider: AIRLINES[(fno || '').slice(0, 2)] || p.organizationName || '', providerRef: ref, details: { flight: fno, seat: seat || undefined, passengers: pn ? [pn] : undefined, terminal_from: sem.departureTerminal || undefined },
    from: { code: from }, to: { code: to }, startLocal: conv(dep, from), endLocal: conv(arr, to), _how: 'pkpass' }];
}

/* ---------- schema.org (JSON-LD and microdata) ---------- */
const typeOf = o => [].concat(o && o['@type'] || []).map(t => String(t).replace(/^.*[/#]/, ''));
const one = v => Array.isArray(v) ? v[0] : v;
const txt = v => { v = one(v); return v == null ? '' : typeof v === 'object' ? String(v.name || v['@value'] || '') : String(v); };
function addr(a) {
  a = one(a); if (!a) return { addr: '', country: '' };
  if (typeof a === 'string') return { addr: a, country: '' };
  const parts = [a.streetAddress, a.addressLocality, [a.addressRegion, a.postalCode].filter(Boolean).join(' ')].map(txt).filter(Boolean);
  return { addr: parts.join(', '), country: txt(a.addressCountry), city: txt(a.addressLocality) };
}
/* schema.org objects in a JSON-LD value (arrays and @graph opened, 4 levels at most, 50 objects); no recursion */
function flatten(list) {
  const out = [], todo = [[list, 0]]; let steps = 0;
  while (todo.length && out.length < 50 && steps++ < 2000) {
    const [o, d] = todo.shift(); if (!o || typeof o !== 'object' || d > 4) continue;
    if (Array.isArray(o)) { for (const x of o.slice(0, 50)) todo.push([x, d + 1]); continue; }
    if (o['@graph']) todo.push([o['@graph'], d + 1]);
    if (o['@type']) out.push(o);
  }
  return out;
}
function readSchema(objs, how, ctx) {
  const items = [], offsets = [];
  for (const o of flatten(objs)) try {
    const t = typeOf(o), rf = one(o.reservationFor) || {}, rt = typeOf(rf);
    if (/Cancel/i.test(txt(o.reservationStatus))) { const r = String(txt(o.reservationNumber) || txt(o.reservationId) || '').toUpperCase(), rf = one(o.reservationFor) || {}, al = one(rf.airline) || {}; if (r && ctx.cancels) ctx.cancels.push({ ref: r, flight: txt(rf.flightNumber) ? String(txt(al.iataCode) || '').toUpperCase() + String(txt(rf.flightNumber)).replace(/^[A-Z]{2}/i, '') : null }); continue; } /* a cancellation never creates a booking; it names what it cancels */
    const ref = String(txt(o.reservationNumber) || txt(o.reservationId) || txt(o.confirmationNumber) || '').toUpperCase(), who = [].concat(o.underName || []).map(txt).filter(Boolean);
    const at = (v, code) => { const x = isoLocal(txt(v)); if (!x) return null; if (x.offset != null && code) offsets.push({ code, x }); return x.local; };
    if (t.includes('FlightReservation') || rt.includes('Flight')) {
      const al = one(rf.airline) || {}, code = String(txt(al.iataCode) || '').toUpperCase(), n = String(txt(rf.flightNumber) || '').replace(/\s+/g, '').toUpperCase(), fno = /^[A-Z0-9]{2}\d/.test(n) && !/^\d+$/.test(n) ? n : code + n;
      const dep = String(txt((one(rf.departureAirport) || {}).iataCode) || '').toUpperCase(), arr = String(txt((one(rf.arrivalAirport) || {}).iataCode) || '').toUpperCase();
      const seat = txt((one(o.reservedTicket) || {}).ticketedSeat && one(one(o.reservedTicket).ticketedSeat).seatNumber) || txt(o.airplaneSeat);
      items.push({ kind: 'flight', provider: txt(al.name) || AIRLINES[fno.slice(0, 2)] || '', providerRef: ref, details: { flight: fno, seat: seat || undefined, passengers: who.length ? who : undefined, terminal_from: txt(rf.departureTerminal) || undefined },
        from: { code: dep }, to: { code: arr }, startLocal: at(rf.departureTime, dep), endLocal: at(rf.arrivalTime, arr), _how: how });
    } else if (t.includes('LodgingReservation') || rt.some(x => /Lodging|Hotel|Resort|Motel|Hostel/.test(x))) {
      const a = addr(rf.address), cin = isoLocal(txt(o.checkinTime) || txt(o.checkinDate)), cout = isoLocal(txt(o.checkoutTime) || txt(o.checkoutDate)), name = txt(rf.name);
      items.push({ kind: 'stay', title: name, _names: who.length ? who : undefined, to: { name, addr: a.addr || undefined, city: a.city || undefined, country: a.country || ctx.country || undefined }, providerRef: ref, startLocal: cin && cin.local.slice(0, 10), endLocal: cout && cout.local.slice(0, 10),
        details: { checkin_time: cin && !cin.date ? cin.local.slice(11) : undefined, checkout_time: cout && !cout.date ? cout.local.slice(11) : undefined, phone: txt(rf.telephone) || undefined, guests: who.length || undefined }, _how: how });
    } else if (t.includes('RentalCarReservation')) {
      const pl = one(o.pickupLocation) || {}, dl = one(o.dropoffLocation) || pl, company = txt(rf.rentalCompany) || txt(o.provider) || txt(rf.brand);
      const P = l => { const code = String(txt(l.iataCode) || '').toUpperCase(); if (I.airport(code)) return { code }; const a = addr(l.address); return { name: txt(l.name), addr: a.addr || undefined, country: a.country || ctx.country || undefined }; };
      items.push({ kind: 'car', provider: company, providerRef: ref, from: P(pl), to: P(dl), startLocal: at(o.pickupTime), endLocal: at(o.dropoffTime), details: { vehicle: txt(rf.model) || txt(rf.name) || undefined }, _how: how });
    } else if (t.includes('TrainReservation') || t.includes('BusReservation') || rt.some(x => /TrainTrip|BusTrip/.test(x))) {
      const kind = t.includes('BusReservation') || rt.includes('BusTrip') ? 'bus' : 'rail', ds = one(rf.departureStation || rf.departureBusStop) || {}, as = one(rf.arrivalStation || rf.arrivalBusStop) || {};
      const P = s => { const a = addr(s.address); return { name: txt(s.name), addr: a.addr || undefined, country: a.country || ctx.country || undefined }; };
      items.push({ kind, provider: txt(rf.provider), providerRef: ref, from: P(ds), to: P(as), startLocal: at(rf.departureTime), endLocal: at(rf.arrivalTime), details: { service: txt(rf.trainNumber || rf.busNumber) || undefined, seat: txt((one(o.reservedTicket) || {}).ticketedSeat && one(one(o.reservedTicket).ticketedSeat).seatNumber) || undefined }, _how: how });
    } else if (t.includes('EventReservation') || rt.some(x => /Event/.test(x))) {
      const loc = one(rf.location) || {}, a = addr(loc.address), s = isoLocal(txt(rf.startDate)), e = isoLocal(txt(rf.endDate));
      items.push({ kind: 'event', title: txt(rf.name), to: { name: txt(loc.name), addr: a.addr || undefined, country: a.country || ctx.country || undefined }, startLocal: s && s.local.slice(0, 10), endLocal: (e || s) && (e || s).local.slice(0, 10),
        details: { venue: txt(loc.name) || undefined, venue_addr: a.addr || undefined, reg_ref: ref || undefined, registrant: who[0] || undefined }, _how: how });
    }
  } catch (e) { /* an object of the wrong shape is skipped */ }
  return { items, offsets };
}

/* ---------- text readers: the generic rules, and the pieces vendor templates use (slice 4) ---------- */
/* Narrow on purpose (review r5, fix 8 and decision 1): a rule that guesses is worse than no rule. Everything read from
   text waits in review (spec 4.4); a vendor template (lib/itinerary-templates.js) adds what only that vendor's layout
   allows, and waits too until it is verified on real mail. */
const CANCEL_RE = /\bcancel(?:l?ed|lations?)\b/gi;
/* A cancellation is a statement, not a word (review r10, fix 1): "has been cancelled", "we've cancelled", "cancellation
   confirmed", "will no longer operate", "was removed from your booking". Sentences about cancelling ("free cancellation",
   "you can still cancel", "to cancel", "cancellation policy" or "fees", "if cancelled", "unaffected by the cancellations")
   are set aside first, and a refused cancellation ("could not process your cancellation request", "remains confirmed")
   is none. A subject alone never makes one: "Booking confirmation (free cancellation)" is a booking. Sentences are split,
   not matched across, so the cost stays linear. */
const CANCEL_STATEMENT = /\b(?:(?:has|have) been (?:cancel{1,2}ed|removed from (?:your|the|this) booking)|(?:was|were) removed from (?:your|the|this) booking|(?:is|are|was|were) (?:now )?cancel{1,2}ed|we(?:'ve|’ve| have)[ \t]+cancel{1,2}ed|cancellation (?:is |has been )?confirmed|confirm(?:ing)? (?:the |your )?cancellation|(?:booking|reservation|flight|trip|stay)[ \t]+cancel{1,2}ed|will no longer operate|has been withdrawn)\b/i;
const NOT_A_CANCEL = /\b(?:free cancell?ation|free of charge|can (?:still |also )?cancel|to cancel|cancell?ation (?:policy|polic|fees?|charges?|terms|request|window|deadline)|if (?:[a-z]+ ){0,3}cancel{1,2}ed|unaffected|not (?:been )?cancel{1,2}ed|may be cancel{1,2}ed|will be cancel{1,2}ed|could be cancel{1,2}ed)\b/i;
const REFUSED = /\bremains? (?:confirmed|active|booked|unchanged)\b|\b(?:could not|couldn't|unable to|cannot|can't|were unable to) (?:process|complete|action|make)\b/i;
function isCancellation(text) {
  const t = String(text || '').slice(0, 200000); if (REFUSED.test(t)) return false;
  let n = 0;
  for (const sentence of t.split(/[.!?\n]+/)) { if (n++ > 2000) break; if (sentence.length > 400 || NOT_A_CANCEL.test(sentence)) continue; if (CANCEL_STATEMENT.test(sentence)) return true; }
  return false;
}
/* a cancellation the readers refuse to read as a booking (the lifecycle applies it to the booking held instead) */
function cancelled(t) { return isCancellation(t); }
/* A change notice lists the old booking beside the new one. The old parts are blanked (same length, so positions hold):
   a line that starts "Was:", "Previous …:", "Original …:" or "Old …:", and a section headed "Previous flight",
   "Original booking" … up to the next "New …", "Now …", "Updated …" or "Revised …" heading. */
function withoutOld(t) {
  const lines = t.split('\n'); let out = [], inOld = false;
  const OLD = /^[ \t>*]{0,4}(?:was|previous|original|old|former)\b/i, NEW = /^[ \t>*]{0,4}(?:new|now|updated|revised|your new|changed to)\b/i;
  for (const l of lines) {
    if (NEW.test(l)) inOld = false;
    else if (OLD.test(l)) { const rest = l.replace(OLD, '').replace(/^[^:\n]{0,30}:/, '').trim(); if (rest.length > 8) { out.push(' '.repeat(l.length)); continue; } inOld = true; }
    out.push(inOld ? ' '.repeat(l.length) : l);
  }
  return out.join('\n');
}
/* airline names written out with a number ("Virgin Australia 1302", "Qantas flight 739") -> "VA1302" (same length kept
   by padding, so positions hold) */
const AIRLINE_NAMES = Object.entries(AIRLINES).map(([c, n]) => [n, c]).concat([['Qantas Airways', 'QF'], ['Jetstar Airways', 'JQ'], ['Air NZ', 'NZ']]).sort((a, b) => b[0].length - a[0].length);
const AIRLINE_NAME_RE = new RegExp(`\\b(${AIRLINE_NAMES.map(([n]) => n.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/ /g, '[ \\t]+')).join('|')})[ \\t]+(?:flight[ \\t]+)?(\\d{1,4})\\b`, 'gi');
function codedAirlines(t) {
  return t.replace(AIRLINE_NAME_RE, (m, name, num) => {
    if (/^20\d\d$/.test(num)) return m; /* a year, not a flight */
    const code = (AIRLINE_NAMES.find(([n]) => n.toLowerCase() === name.replace(/\s+/g, ' ').toLowerCase()) || [])[1];
    return code ? (code + num).padEnd(m.length, ' ') : m;
  });
}
/* AU/NZ towns and airport names as airlines write them, without a code (facts: IATA codes) */
const TOWNS = [['Sydney', 'SYD'], ['Kingsford Smith', 'SYD'], ['Melbourne', 'MEL'], ['Tullamarine', 'MEL'], ['Avalon', 'AVV'], ['Brisbane', 'BNE'], ['Gold Coast', 'OOL'], ['Coolangatta', 'OOL'],
  ['Sunshine Coast', 'MCY'], ['Maroochydore', 'MCY'], ['Cairns', 'CNS'], ['Townsville', 'TSV'], ['Mackay', 'MKY'], ['Rockhampton', 'ROK'], ['Adelaide', 'ADL'], ['Perth', 'PER'], ['Hobart', 'HBA'], ['Launceston', 'LST'],
  ['Darwin', 'DRW'], ['Canberra', 'CBR'], ['Newcastle', 'NTL'], ['Ballina', 'BNK'], ['Proserpine', 'PPP'], ['Whitsunday Coast', 'PPP'], ['Hamilton Island', 'HTI'], ['Alice Springs', 'ASP'], ['Uluru', 'AYQ'], ['Ayers Rock', 'AYQ'],
  ['Broome', 'BME'], ['Albury', 'ABX'], ['Wagga Wagga', 'WGA'], ['Port Macquarie', 'PQQ'], ['Coffs Harbour', 'CFS'], ['Mildura', 'MQL'], ['Devonport', 'DPO'], ['Kalgoorlie', 'KGI'], ['Karratha', 'KTA'], ['Port Hedland', 'PHE'],
  ['Auckland', 'AKL'], ['Wellington', 'WLG'], ['Christchurch', 'CHC'], ['Queenstown', 'ZQN'], ['Dunedin', 'DUD'], ['Nelson', 'NSN'], ['Napier', 'NPE'], ['Hamilton', 'HLZ'], ['Rotorua', 'ROT'], ['Tauranga', 'TRG'],
  ['Palmerston North', 'PMR'], ['New Plymouth', 'NPL'], ['Invercargill', 'IVC'], ['Blenheim', 'BHE'], ['Nadi', 'NAN'], ['Denpasar', 'DPS'], ['Bali', 'DPS'], ['Singapore', 'SIN']].sort((a, b) => b[0].length - a[0].length);
const TOWN_RE = new RegExp(`\\b(${TOWNS.map(([n]) => n.replace(/ /g, '[ \\t]+')).join('|')})\\b`, 'gi');
/* the airports a stretch names by town, in order, one code per run ("Melbourne (Tullamarine) T4" is one) */
function townCodes(seg) {
  const out = []; let n = 0;
  for (const m of String(seg).matchAll(TOWN_RE)) { if (n++ > 40) break; const code = (TOWNS.find(([t]) => t.toLowerCase() === m[1].replace(/\s+/g, ' ').toLowerCase()) || [])[1]; if (code && out[out.length - 1] !== code) out.push(code); }
  return [...new Set(out)].length === out.length ? out : out.filter((c, i) => out.indexOf(c) === i);
}
const codesOf = (seg, towns) => { const c = airportCodes(seg); return c.length >= 2 || !towns ? c : townCodes(seg); };
/* One flight from one stretch of text: its number, exactly two airports, a departure and an arrival time (review r5b,
   fix 3) and a date. The departure date is the last date before the first time in the stretch (or `lead`, a date from a
   heading just before it); a date written after the times belongs to something else, unless the leg is all on one line
   with one date. -> the flight, null (incomplete), or false (nothing flight-like here at all). */
function legIn(seg, h, ref, lead, oneLine, towns, exact) {
  const codes = codesOf(seg, towns), ts = times(seg);
  if (!codes.length && !ts.length) return false;
  if (codes.length !== 2 || ts.length < 2 || (exact && ts.length !== 2)) return null; /* exact: a paragraph holds just this leg's two times */
  const ds = dates(seg, ref), lineOf = i => [seg.lastIndexOf('\n', i), (seg.indexOf('\n', i) + 1 || seg.length + 1) - 1], sameLine = (d, tm) => { const [a, b] = lineOf(tm.i); return d.i > a && d.i < b; };
  /* "Depart Auckland 9:40am Mon 22 Mar": a date after the time on the time's own line is that time's date (fix 3, review r8) */
  const dep = ds.filter(d => d.i < ts[0].i).pop() || ds.find(d => d.i > ts[0].i && sameLine(d, ts[0])) || (lead ? { v: lead } : null) || (oneLine && ds.length === 1 ? ds[0] : null); if (!dep) return null;
  const arrT = ts[1], arrDate = (ds.find(d => d.i > arrT.i && sameLine(d, arrT) && !sameLine(d, ts[0])) || ds.filter(d => d.i > ts[0].i && d.i < arrT.i && !sameLine(d, ts[0])).pop() || {}).v || dep.v;
  const seat = (seg.match(/\bSeat:?[ \t]{0,3}(\d{1,2}[A-K])\b/i) || [])[1];
  return { kind: 'flight', provider: AIRLINES[h[1]], details: { flight: h[1] + h[2], seat: seat || undefined }, from: { code: codes[0] }, to: { code: codes[1] }, startLocal: `${dep.v}T${ts[0].v}`, endLocal: `${arrDate}T${arrT.v}`, _how: 'generic' };
}
/* Travel-agent shorthand: "QF504 04MAR SYDBNE 0705 0835", "QF 527 Y 07MAR BNESYD HK1 1700 1935" (the year is the next
   such date on or after the message date) */
const GDS_RE = /\b([A-Z0-9]{2})[ \t]?(\d{1,4})[A-Z]?[ \t]+(?:[A-Z][ \t]+)?(\d{1,2})(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(?:\d{2})?[ \t]+([A-Z]{3})[ \t]?([A-Z]{3})[ \t]+(?:[A-Z]{2}\d{1,2}[ \t]+)?(\d{2})(\d{2})[ \t]+(\d{2})(\d{2})(\+1)?/g;
function gdsLegs(t, ref) {
  const out = [], r = new Date(ref); if (isNaN(r)) return out;
  for (const m of t.matchAll(GDS_RE)) {
    if (out.length > 20 || !AIRLINES[m[1]] || !I.airport(m[5]) || !I.airport(m[6]) || +m[7] > 23 || +m[9] > 23 || +m[8] > 59 || +m[10] > 59) continue;
    const mo = MON[m[4].toLowerCase()], ry = r.getUTCFullYear(); let d = ymd(ry, mo, m[3]); if (!d) continue;
    if (d < r.toISOString().slice(0, 10)) d = ymd(ry + 1, mo, m[3]);
    const arrD = m[11] ? I.addDays(d, 1) : d;
    out.push({ kind: 'flight', provider: AIRLINES[m[1]], details: { flight: m[1] + m[2] }, from: { code: m[5] }, to: { code: m[6] }, startLocal: `${d}T${m[7]}:${m[8]}`, endLocal: `${arrD}T${m[9]}:${m[10]}`, _how: 'generic' });
  }
  return out;
}
/* A flight is read from text only when its number, airports, date and times come from one block (review r5, fix 8).
   Layouts are tried in order, and the first that accounts for every flight number wins:
   1. each number's own line holds the leg ("March 4, 2027  VA 925  Sydney (SYD) 06:30 - Melbourne (MEL) 08:05"), its
      date there or on a heading line above it with no times or airports in between;
   2. each number's paragraph (between blank lines) holds the leg and no other times, heading and all (Air New Zealand: "Auckland to
      Wellington / Thu 4 Mar · NZ 421 / Departs 7:00am · Arrives 8:05am");
   3. number first: each block runs from a number to the next, nothing flight-like before the first, and a block's date
      may sit in a heading just before its number;
   4. number last: each block runs from after one number to the end of the next, and nothing flight-like follows the last.
   A layout counts only when every block is a whole leg or holds no times and airports at all, so a re-ordered email
   gives both legs right or none, never one leg's number with the other's route. There must be a booking reference, and
   no cancellation near it. Travel-agent shorthand is read first. `towns` (airline templates only): airports may be named
   by town ("Melbourne (Tullamarine) → Gold Coast (Coolangatta)"). */
function genericFlights(text, ref, subject, opts = {}) {
  const t = codedAirlines(withoutOld(String(text || ''))), docRef = refIn(t), out = [];
  if (!docRef || cancelled(t, docRef, subject)) return out;
  const pas = [...t.matchAll(/(?:Passenger|Traveller|Traveler|Guest)s?(?:[ \t]+name)?[\s:]{0,40}((?:MR|MRS|MS|MISS|DR|MSTR|Mr|Mrs|Ms|Dr)\.?[ \t]+[A-Z][A-Za-z'\- ]{2,40}|[A-Z]{2,30}\/[A-Z]{2,30}(?:[ \t]+(?:MR|MRS|MS|MISS|DR))?)/g)].map(x => x[1].trim());
  let legs = gdsLegs(t, ref);
  if (!legs.length) {
    const hits = []; for (const m of t.matchAll(FLIGHT_RE)) if (AIRLINES[m[1]] && !/[A-Za-z]/.test(t[m.index - 1] || '') && hits.length < 40) hits.push(m);
    if (!hits.length) return out;
    const towns = !!opts.towns, flat = s => !times(s).length && !codesOf(s, towns).length;
    const leadBefore = (from, to) => { const w = t.slice(Math.max(from, to - 300), to); let cut = 0; for (const m of w.matchAll(/\d{1,2}[:.]\d{2}|\([A-Z]{3}\)/g)) cut = m.index + m[0].length; const region = w.slice(cut); return flat(region) ? (dates(region, ref).pop() || {}).v : null; };
    const paras = []; { let a = 0; for (const m of t.matchAll(/\n[ \t]*\n/g)) { paras.push([a, m.index]); a = m.index + m[0].length; } paras.push([a, t.length]); }
    const layouts = [
      () => { let prev = 0; return hits.map(h => {
        const a = t.lastIndexOf('\n', h.index) + 1, e0 = t.indexOf('\n', h.index), e = e0 < 0 ? t.length : e0, above = t.slice(Math.max(prev, a - 300), a);
        const lead = prev <= a && flat(above) ? (dates(above, ref).pop() || {}).v : null; prev = e;
        return legIn(t.slice(a, e), h, ref, lead, true, towns); }); },
      () => { const own = hits.map(h => paras.findIndex(([a, b]) => h.index >= a && h.index < b)); if (new Set(own).size !== own.length) return null;
        return hits.map((h, k) => legIn(t.slice(paras[own[k]][0], paras[own[k]][1]), h, ref, null, false, towns, true)); },
      () => { const pre = t.slice(0, hits[0].index); if (!flat(pre)) return null;
        return hits.map((h, k) => legIn(t.slice(h.index, k + 1 < hits.length ? hits[k + 1].index : t.length), h, ref, leadBefore(k ? hits[k - 1].index + hits[k - 1][0].length : 0, h.index), false, towns)); },
      () => { const last = hits[hits.length - 1]; if (!flat(t.slice(last.index + last[0].length))) return null;
        return hits.map((h, k) => legIn(t.slice(k ? hits[k - 1].index + hits[k - 1][0].length : 0, h.index + h[0].length), h, ref, null, false, towns)); }
    ];
    for (const L of layouts) { const r = L(); if (r && r.every(x => x !== null) && r.some(Boolean)) { legs = r.filter(Boolean); break; } }
  }
  for (const x of legs) {
    if (out.some(y => y.details.flight === x.details.flight && y.startLocal.slice(0, 10) === x.startLocal.slice(0, 10))) continue;
    x.providerRef = docRef; if (pas.length) x.details.passengers = [...new Set(pas)];
    /* an arrival read on the departure date that comes out before the departure is the next day's (overnight legs) */
    if (x.endLocal && x.endLocal < x.startLocal && x.endLocal.slice(0, 10) === x.startLocal.slice(0, 10)) x.endLocal = `${I.addDays(x.startLocal, 1)}T${x.endLocal.slice(11)}`;
    out.push(x);
  }
  return out;
}
/* "Mrs Jane Citizen and her husband", "SMITH/JANE MS (2 adults)" -> the person's name as written, without the rest */
function personName(s) { s = String(s).split(/\s+(?:and|&|\+|x)\s+|[,;(]/i)[0].trim(); if (s.includes('/')) { const [last, first] = s.split('/'); s = `${first} ${last}`; } return s.replace(/\b(?:MR|MRS|MS|MISS|DR|MSTR|PROF)\b\.?/gi, ' ').replace(/\s+/g, ' ').trim(); }
/* A stay: lodging words, a check-in date, a check-out date, a property name and a booking number. A hospital or clinic,
   sale wording or a cancellation creates nothing (review r5, fix 8). */
const LODGING = /\b(hotels?|motels?|resorts?|apartments?|accommodation|lodge|inn|suites?|hostel|guest ?house|airbnb|serviced|property|rooms?|nights?|rental unit|villa|cottage|cabin)\b/i;
/* a property that is a hospital or clinic is not lodging; a hotel across the road from one is (review r5b, fix 3) */
const NOT_LODGING = /\b(hospitals?|clinics?|medical|surgery|surgical|day procedure|patients?|wards?|rehabilitation|outpatients?|infirmary|health (?:service|centre|center)|aged[ -]care|respite|nursing homes?|care homes?|residential care|hospice|palliative|retirement (?:village|living|home)|disability (?:accommodation|services?)|supported (?:accommodation|living))\b/i; /* and care homes are not stays (fix 6, review r8) */
const SALE = /\b(offers?|save|savings|promo(?:tion|tional)?|promo code|booking code|discount code|voucher code)\b|\bfrom[ \t]{1,3}(?:AU|NZ|A|US)?\$|\b\d{1,2}[ \t]?% off\b/i;
const CHECKIN = /\b(?:check[- ]?in|arrival(?:[ \t]+date)?|arriving)\b/i, CHECKOUT = /\b(?:check[- ]?out|departure(?:[ \t]+date)?|departing)\b/i;
/* the booking number for a stay: labelled, digits in it, dots and spaces of "4012.887.231" dropped; the first one after the
   property's name when there is one there (an Expedia package lists the trip's number first and the hotel's under it) */
function stayNumber(t, nameAt) {
  const all = []; for (const c of labelled(t.replace(/(\d)[.](?=\d)/g, '$1\u00a0').replace(/\u00a0/g, ''), { needWord: true, max: 14, hyphen: true })) if (/\d/.test(c.v)) all.push(c);
  return ((nameAt >= 0 && all.find(c => c.i > nameAt)) || all[0] || {}).v || '';
}
function genericStay(text, subject, ref, country, opts = {}) {
  const t = withoutOld(String(text || '')), all = `${subject || ''}\n${t}`;
  if (!(LODGING.test(all) || /\b(?:check[- ]?out|departure(?:[ \t]+date)?)[ \t]{0,3}:/i.test(t)) || SALE.test(all)) return []; /* lodging words, or a labelled check-out (a brand such as "Quest" names no lodging word) */
  /* a name ends before the verb: "Hilton Brisbane has been updated" -> "Hilton Brisbane" (fix 2, review r8) */
  const clean = v => v ? v.replace(/\s+(?:is|are|has|have|was|were|will|has been|is now)\b.*$/i, '').replace(/\s+for \d.*$/i, '').replace(/[!.,:;]+$/, '').trim() : '';
  const nameRe = /(?:Property|Hotel|Accommodation|Hotel name)[ \t]{0,3}:[ \t]{0,3}([^\n]{3,80})|(?:your (?:stay|booking|reservation) at|staying at|reservation (?:is )?confirmed at|booking (?:is )?confirmed at|confirmed:)[ \t]+([^\n.!,]{3,80})/i;
  const fromSubj = clean((String(subject || '').match(nameRe) || []).slice(1).find(Boolean)), fromBody = clean((t.match(nameRe) || []).slice(1).find(Boolean));
  /* a heading line ("Hotel", "Your stay", "Accommodation") with the name on the next line; or the line after "Your
     booking in Brisbane is confirmed." */
  /* a subject that names the property after a dash: "Your reservation has been modified - Sydney Harbour Marriott" */
  const fromDash = clean((String(subject || '').match(/\b(?:booking|reservation|stay)\b[^\n]{0,60}?[ \t]+[-–—|][ \t]+([^\n]{3,80})$/i) || [])[1]);
  const fromHead = clean((t.match(/(?:^|\n)[ \t]{0,3}(?:Hotel|Your hotel|Your stay|Accommodation|Stay|Property)(?:[ \t]+(?:overview|details|information|summary))?[ \t]{0,3}\n[ \t]{0,3}([^\n]{3,80})/i) || t.match(/your (?:booking|reservation) in [^\n.!]{2,40} is confirmed[.!]?[ \t]*\n[ \t]{0,3}([^\n]{3,80})/i) || [])[1]);
  /* the body's name wins when it is the subject's, written out ("The Example Grand" -> "The Example Grand Hotel") */
  /* more forms (fix 2, review r8): "Your reservation KXJ88213 at Novotel …" and "Your Crowne Plaza Auckland reservation
     confirmation" in a subject; "Thank you for choosing …" or "Welcome to …" in the text; and a line with an address line
     straight under it ("Mantra on Queen" / "570 Queen St, Brisbane City QLD 4000") */
  const sub = String(subject || '').replace(/^(?:(?:fwd?|fw|re):\s*)+/i, '');
  const fromSubjAt = clean((sub.match(/\b(?:booking|reservation|stay)\b[^\n]{0,40}?\bat[ \t]+([^\n]{3,80})$/i) || [])[1]);
  const fromSubjYour = clean((sub.match(/^your[ \t]+([A-Z][^\n]{2,60}?)[ \t]+(?:reservation|booking|stay)\b/i) || [])[1]);
  const fromThanks = clean((t.match(/\b(?:thank you|thanks) for (?:choosing|staying (?:with|at)|booking at)[ \t]+([A-Z][^\n.!,]{2,80})/i) || t.match(/\bwelcome to[ \t]+([A-Z][^\n.!,]{2,80})/i) || [])[1]);
  const ADDR = /^[ \t]{0,3}\d{1,5}[A-Za-z]?(?:[-–]\d{1,5})?[ \t]+[A-Z][^\n]{3,100},[^\n]{2,80}(?:\b[A-Z]{2,3}[ \t]+\d{4}\b|\b\d{4}\b|New Zealand|Australia)/;
  const lines = t.split('\n'); let fromAddr = '';
  for (let i = 1; i < lines.length && i < 400; i++) if (ADDR.test(lines[i])) { const L = (lines[i - 1] || '').trim(); if (L.length >= 3 && L.length <= 80 && !/[:#@]|\d{3,}/.test(L) && /^[A-Z]/.test(L)) { fromAddr = clean(L); break; } }
  /* the line straight after "Your reservation is confirmed" (no digits, not a label) */
  const fromConfirmed = clean(((t.match(/(?:^|\n)[ \t]{0,3}(?:your )?(?:reservation|booking|stay)(?: is)? confirmed[.!]?[ \t]*\n[ \t]{0,3}([A-Z][^\n:#@\d]{2,80})\n/i) || [])[1]));
  const explicit = fromSubj && fromBody && fromBody.toLowerCase().startsWith(fromSubj.toLowerCase()) ? fromBody : fromSubj || fromBody;
  const name = opts.name || explicit || fromHead || fromDash || fromSubjAt || fromAddr || fromThanks || fromConfirmed || fromSubjYour; if (!name) return [];
  const nameAt = t.indexOf(name);
  const num = stayNumber(t, nameAt);
  if (!num || cancelled(t, num, subject)) return [];
  /* the dates: after "Check-in" / "Arrival" and "Check-out" / "Departure"; or a line with both labels over a line with both
     dates (Airbnb: "Check-in  Checkout" / "Thu, 4 Mar 2027  Sun, 7 Mar 2027") */
  /* searched from the property's name on (an Expedia package lists the flights' "Departure" first), check-in and
     check-out before arrival and departure */
  const from = nameAt > 0 ? nameAt : 0;
  const dateAfter = (...res) => {
    for (const re of res) for (const start of [from, 0]) { let n = 0;
      for (const m of t.slice(start).matchAll(new RegExp(re.source, 'gi'))) { if (n++ > 20) break; const at = start + m.index, nl = t.indexOf('\n', at), nl2 = nl < 0 ? -1 : t.indexOf('\n', nl + 1), end = nl < 0 || nl2 < 0 ? t.length : nl2, d = dates(t.slice(at, Math.min(at + 120, end)), ref)[0]; /* this line or the next */ if (d) return d.v; } }
    return null;
  };
  let cin = null, cout = null;
  const both = t.match(/(?:^|\n)[^\n]*\bcheck[- ]?in\b[^\n]*\bcheck[- ]?out\b[^\n]*\n([^\n]{6,120})/i);
  if (both) { const ds = dates(both[1], ref); if (ds.length === 2) [cin, cout] = [ds[0].v, ds[1].v]; }
  if (!cin) { cin = dateAfter(/\bcheck[- ]?in\b/i, CHECKIN); cout = dateAfter(/\bcheck[- ]?out\b/i, CHECKOUT); }
  /* a range: "12–15 Apr 2027 · 3 nights", "Fri 7 May – Mon 10 May 2027 (3 nights)" (fix 1, review r8) */
  if (!cin || !cout) { const rl = t.split('\n').find(l => /\bnights?\b/i.test(l) && l.length < 160); const r = rl && dateRange(rl, ref); if (r && r[0] && r[1] && r[1] > r[0]) [cin, cout] = r; }
  if (!cin || !cout) return [];
  const a = (t.match(/(?:^|\n)[ \t]{0,3}Address[ \t]{0,3}(?::[ \t]{0,3}|\n[ \t]{0,3})([^\n]{6,160})/i) || [])[1] || (() => { /* the line under any mention of the name ("…confirmed at Sofitel Brisbane Central" first, then the name over its address: review r10, fix 7) */
    let at = t.indexOf(name), n = 0;
    while (at >= 0 && n++ < 6) { const next = t.slice(at + name.length, at + name.length + 400).split('\n').map(x => x.trim()).filter(Boolean)[0] || ''; if (/\d/.test(next) && /,/.test(next) && next.length < 160) return next; at = t.indexOf(name, at + name.length); }
    return ''; })();
  const street = v => String(v).replace(/\b[A-Za-z]+[ \t]+(?:rd|road|st|street|lane|ln|dr|drive|ave|avenue|pde|parade|way|place|pl|cres|crescent|blvd|boulevard|hwy|highway|tce|terrace|close|ct|court)\b\.?/gi, ' '); /* "45 Hospital Rd" is a street, not a hospital */
  if (NOT_LODGING.test(`${name}\n${street(a)}`) || /\b(?:aged[ -]care|respite|nursing home|care home|residential care|hospice)\b/i.test(all)) return [];
  const cc = /\bNew Zealand\b/i.test(a) ? 'NZ' : /\bAustralia\b/i.test(a) ? 'AU' : country;
  const ti = (re) => { const m = t.match(re); return m ? (times(t.slice(m.index, m.index + 80))[0] || {}).v : undefined; };
  const guest = (t.match(/(?:^|\n)[ \t]{0,3}(?:Guest|Guest name|Lead guest|Booked for|Name|Resident|Resident name|Client|Occupant)[ \t]{0,3}:[ \t]{0,3}([^\n]{2,80})/i) || [])[1];
  return [{ kind: 'stay', title: name, to: { name, addr: a.replace(/,?\s*(Australia|New Zealand)\s*$/i, '').trim() || undefined, country: cc || undefined }, providerRef: num, startLocal: cin, endLocal: cout, _names: guest ? [personName(guest)] : undefined,
    details: { checkin_time: both ? undefined : ti(/check[- ]?in[ \t]{0,3}(?:from|time)?/i), checkout_time: both ? undefined : ti(/check[- ]?out[ \t]{0,3}(?:by|before|time)?/i) }, _how: 'generic' }];
}
/* Car hire (the car-hire template): "Pick up: Brisbane Airport (BNE), Thu 4 Mar 2027 09:00" and "Return: …", on one line
   or as a labelled block of up to three lines; the company is the template's brand. */
function carHire(text, ref, company, country) {
  const t = withoutOld(String(text || '')); if (!company) return [];
  const num = stayNumber(t, -1); if (!num || cancelled(t, num, '')) return [];
  const block = re => { const m = t.match(re); if (!m) return null; const s = t.slice(m.index + m[0].length).split('\n').slice(0, 4), out = []; for (const l of s) { if (out.length && /^\s*(?:return|drop[- ]?off|pick[- ]?up|collection|collect|vehicle|car|reservation|total|driver)\b/i.test(l)) break; out.push(l); } return out.join('\n'); };
  const end = (b, ref2) => {
    if (!b) return null; const d = dates(b, ref2)[0], tm = times(b)[0]; if (!d || !tm) return null;
    const codes = airportCodes(b), loc = b.replace(/\(was[^)]*\)/gi, ' ').split('\n').map(x => x.replace(/^[\s:,-]+/, '').trim()).filter(Boolean)
      .map(l => l.split(/,\s*(?=(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\b|\d{1,2}[\s/-]|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b)/i)[0].trim())
      .find(l => /[A-Za-z]{3}/.test(l) && !dates(l, ref2).length && !times(l).length) || '';
    const airport = codes[0] || (/\bairport\b/i.test(loc) ? townCodes(loc)[0] : null);
    return { at: `${d.v}T${tm.v}`, place: airport ? { code: airport } : loc ? { name: loc.replace(/\s*\([A-Z]{3}\)\s*$/, ''), country } : null };
  };
  /* "Pick-up", "Pick up", or "Collection" / "Collect" (fix 4, review r8); "Return" or "Drop-off" */
  const p = end(block(/(?:^|\n)[ \t]{0,3}(?:new[ \t]+)?(?:pick[- ]?up|collection|collect)(?:[ \t]+(?:location|details|date(?:[ \t]*(?:&|and)[ \t]*time)?))?[ \t]{0,3}:?/i), ref);
  const r = end(block(/(?:^|\n)[ \t]{0,3}(?:new[ \t]+)?(?:return|drop[- ]?off)(?:[ \t]+(?:location|details|date(?:[ \t]*(?:&|and)[ \t]*time)?))?[ \t]{0,3}:?/i), ref);
  if (!p || !r || !p.place) return [];
  return [{ kind: 'car', provider: company, providerRef: num, from: p.place, to: r.place || p.place, startLocal: p.at, endLocal: r.at, details: { vehicle: ((t.match(/(?:Vehicle|Car)[ \t]{0,3}:[ \t]{0,3}([^\n]{3,60})/i) || [])[1] || '').trim() || undefined }, _how: 'generic' }];
}
/* Rail (the rail template): "<From> to <To>" (or "→"), a date, "Depart(s) 07:12" and "Arrive(s) 11:23", per paragraph */
function railTrips(text, ref, operator, country) {
  const t = withoutOld(String(text || '')), out = []; if (!operator || cancelled(t, refIn(t), '')) return out;
  const paras = t.split(/\n[ \t]*\n/);
  for (const p of paras) {
    const route = p.match(/(?:^|\n)[ \t]{0,3}(?:From[ \t]+)?([A-Z][A-Za-z.'()\/ -]{2,40}?)[ \t]+(?:to|→|->|–)[ \t]+([A-Z][A-Za-z.'()\/ -]{2,40}?)[ \t]*(?:\n|$)/);
    const dep = p.match(/\bDepart(?:s|ing|ure)?\b[^\n]{0,40}?(\d{1,2}[:.]\d{2}[ \t]?(?:am|pm)?)/i), arr = p.match(/\bArriv(?:e|es|al|ing)\b[^\n]{0,40}?(\d{1,2}[:.]\d{2}[ \t]?(?:am|pm)?)/i);
    if (!route || !dep || !arr) continue;
    const d = dates(p, ref)[0], t1 = times(dep[1])[0] || times(dep[1].replace('.', ':'))[0], t2 = times(arr[1])[0] || times(arr[1].replace('.', ':'))[0]; if (!d || !t1 || !t2) continue;
    const endDate = t2.v < t1.v ? I.addDays(d.v, 1) : d.v;
    out.push({ kind: 'rail', provider: operator, providerRef: refIn(t) || undefined, from: { name: route[1].trim(), country }, to: { name: route[2].trim(), country }, startLocal: `${d.v}T${t1.v}`, endLocal: `${endDate}T${t2.v}`,
      details: { service: ((p.match(/\b(?:Train|Service)[ \t]{0,3}:?[ \t]{0,3}([A-Z0-9][A-Za-z0-9 ]{1,30})/) || [])[1] || '').trim() || undefined }, _how: 'generic' });
  }
  return out;
}
/* A conference registration (the conference template): the meeting's name and its dates as a range ("17–19 August 2027",
   "5 to 7 March 2027", "Wednesday 12 May – Friday 14 May 2027", "May 12–14, 2027") or one day */
function dateRange(s, ref) {
  const M = MONRE, d = '(\\d{1,2})(?:st|nd|rd|th)?', wd = '(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?[ \\t]+)?', sep = '[ \\t]*(?:–|—|-|to|until)[ \\t]*';
  let m = s.match(new RegExp(`${wd}${d}${sep}${wd}${d}[ \\t]+${M},?[ \\t]+(\\d{4})`, 'i'));
  if (m) return [ymd(m[4], MON[m[3].toLowerCase()], m[1]), ymd(m[4], MON[m[3].toLowerCase()], m[2])];
  m = s.match(new RegExp(`${wd}${d}[ \\t]+${M}${sep}${wd}${d}[ \\t]+${M},?[ \\t]+(\\d{4})`, 'i'));
  if (m) return [ymd(m[5], MON[m[2].toLowerCase()], m[1]), ymd(m[5], MON[m[4].toLowerCase()], m[3])];
  m = s.match(new RegExp(`${M}[ \\t]+${d}${sep}(?:${M}[ \\t]+)?${d},?[ \\t]+(\\d{4})`, 'i'));
  if (m) return [ymd(m[5], MON[m[1].toLowerCase()], m[2]), ymd(m[5], MON[(m[3] || m[1]).toLowerCase()], m[4])];
  const one = dates(s, ref)[0]; return one ? [one.v, one.v] : null;
}
function conference(text, subject, ref, country) {
  const t = String(text || ''), sub = String(subject || '');
  if (cancelled(t, '', sub)) return [];
  const nameRe = /(?:registration (?:confirmed|confirmation|received)[ \t]*[:–—-][ \t]*|(?:registering|registered|registration) (?:for|to)[ \t]+(?:the[ \t]+)?|(?:^|\n)[ \t]{0,3}(?:Event|Conference|Meeting|Congress)[ \t]{0,3}:[ \t]{0,3})([A-Z0-9][^\n,.!(]{4,90}?)(?=[ \t]*(?:[,.!(]|\n|$| on | in | at ))/i;
  const nm = (sub.match(nameRe) || t.match(nameRe) || [])[1]; if (!nm) return [];
  const name = nm.replace(/^the[ \t]+/i, '').trim();
  const at = t.indexOf(name), around = at >= 0 ? t.slice(at, at + 400) : t;
  const dl = t.match(/(?:^|\n)[ \t]{0,3}(?:Dates?|When)[ \t]{0,3}:[ \t]{0,3}([^\n]{6,80})/i);
  const range = dateRange(dl ? dl[1] : around, ref) || dateRange(t, ref); if (!range || !range[0] || !range[1]) return [];
  const venue = ((t.match(/(?:^|\n)[ \t]{0,3}(?:Venue|Location|Where)[ \t]{0,3}:[ \t]{0,3}([^\n]{3,120})/i) || [])[1] || '').trim();
  const regRef = ((t.match(/\b(?:registration|booking|confirmation|order)[ \t]+(?:number|no\.?|id|ref(?:erence)?|#)[ \t]{0,3}[:#]?[ \t]{0,3}([A-Z0-9-]{4,20})\b/i) || [])[1] || '').toUpperCase() || undefined;
  const vName = venue.split(',')[0].trim();
  return [{ kind: 'event', title: name, to: vName ? { name: vName, addr: venue.includes(',') ? venue.slice(venue.indexOf(',') + 1).trim() : undefined, country } : { country }, startLocal: range[0], endLocal: range[1] < range[0] ? range[0] : range[1],
    details: { venue: vName || undefined, venue_addr: venue.includes(',') ? venue.slice(venue.indexOf(',') + 1).trim() : undefined, reg_ref: regRef }, _how: 'generic' }];
}

/* Markup must agree with the text the doctor can see (review r5, fix 3 and decision 7): a schema.org reading may fill
   fields, but it files itself only when the visible text states the same date and, for a flight, the same number, both
   airports and the departure time (review r5b, fix 4), or for anything else the same reference. Text hidden inline does
   not count (lib/mime.js htmlToText). Otherwise it waits with a why line. */
const MARKUP_DISAGREES = 'The email’s hidden booking data doesn’t match its text';
function agrees(it, visible, ref) {
  const V = String(visible || '').toUpperCase(), day = String(it.startLocal || '').slice(0, 10);
  if (!dates(visible, ref).length) return true; /* the text states no dates at all: nothing to disagree with (it still waits: r5c M1) */
  if (!day || !dates(visible, ref).some(d => d.v === day)) return false;
  if (it.kind === 'flight') {
    /* the number, the date, both airports (code or town) and the departure time (review r5b, fix 4) */
    const f = I.flightNo((it.details || {}).flight || ''); if (!f || !new RegExp(`\\b${f.slice(0, 2)}[ \\t]?0*${f.slice(2)}\\b`).test(V)) return false;
    const place = code => { const a = I.airport(code); if (!a) return false; const town = String(a.city || '').split(/[(,]/)[0].trim().toUpperCase();
      return new RegExp(`\\b${code}\\b`).test(V) || (town.length >= 3 && V.includes(town)); };
    if (!place((it.from || {}).code) || !place((it.to || {}).code)) return false;
    const dep = String(it.startLocal || '').slice(11, 16); return !!dep && times(visible).some(t => t.v === dep);
  }
  const r = String(it.providerRef || (it.details || {}).reg_ref || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (r) return new RegExp(`(?:^|[^A-Z0-9])${r}(?![A-Z0-9])`).test(V);
  const name = String(it.title || '').toUpperCase().trim(); return name.length >= 3 && V.includes(name);
}

/* ---------- the whole document ---------- */
const sniff = buf => {
  const h = buf.subarray(0, 16), s = h.toString('latin1');
  if (s.startsWith('%PDF-')) return 'pdf';
  if (h[0] === 0x89 && s.slice(1, 4) === 'PNG') return 'image';
  if (h[0] === 0xff && h[1] === 0xd8) return 'image';
  if (s.startsWith('RIFF') && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image';
  if (buf.subarray(4, 12).toString('latin1').match(/^ftyp(heic|heix|hevc|mif1|msf1)/)) return 'heic';
  if (h.readUInt32LE && buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50) return 'zip';
  const head = buf.subarray(0, 2048).toString('utf8').replace(/^﻿/, '').trimStart();
  if (/^BEGIN:VCALENDAR/i.test(head)) return 'ics';
  if (M.looksLikeMessage(buf)) return 'eml';
  return 'unknown';
};
/* the type of an upload, from its bytes (the name and claimed type only choose between text formats) */
function kindOf({ name, type, data }) {
  const s = sniff(data);
  if (s === 'zip') return /\.pkpass$/i.test(name || '') || /pkpass/i.test(type || '') ? 'pkpass' : 'unsupported';
  if (s === 'heic') return 'unsupported';
  if (s !== 'unknown') return s;
  return 'unsupported';
}
async function read(input, opts = {}) {
  const now = opts.now || Date.now(), country = opts.country || '', ctx = { country, cancels: [] };
  const res = { kind: 'text', parser: 'none', status: 'no_items', items: [], offsets: [], meta: { origSender: '', subject: '', msgDate: null } };
  const fileItems = [], markupItems = [], texts = [], plain = []; /* plain: every text read, for the patient-mail check */
  const take = (items, parser) => { if (items.length) { (parser === 'jsonld' || parser === 'microdata' ? markupItems : fileItems).push(...items); if (res.parser === 'none') res.parser = parser; } };
  async function doc(kind, data, ref, attached) {
    if (kind === 'ics') { const t = data.toString('utf8'); plain.push(t); return take(readIcs(t, ctx).filter(x => !(attached && (x._why || []).includes(CAL_ENTRY))), 'ics'); } /* a one-off entry inside an email creates nothing; only an .ics uploaded on its own waits (review r5b, fix 3) */
    if (kind === 'pkpass') { try { return take(readPkpass(data), 'pkpass'); } catch (e) { res.error = 'Can’t read this pass'; return; } }
    if (kind === 'pdf') { const t = opts.pdfText ? await opts.pdfText(data) : ''; if (t) { texts.push({ text: t, ref }); plain.push(t); } return; }
    if (kind === 'eml') return message(M.parseMessage(data), 0);
  }
  async function message(msg, depth) {
    const fwd = M.unwrapForward(msg.text || M.htmlToText(msg.html));
    const date = Date.parse((fwd && fwd.date && fwd.date.replace(/\s+at\s+/i, ' ')) || msg.date) || Date.parse(msg.date) || now;
    if (!res.meta.subject || depth > 0 || fwd) { res.meta.subject = (fwd && fwd.subject) || msg.subject; res.meta.origSender = M.emailOf((fwd && fwd.from) || msg.from); res.meta.msgDate = date; }
    const visible = fwd ? fwd.text : msg.text || M.htmlToText(msg.html);
    if (msg.html) {
      let s = readSchema(M.jsonld(msg.html), 'jsonld', ctx);
      if (!s.items.length) s = readSchema(M.microdata(msg.html), 'microdata', ctx);
      const seen = `${visible}\n${msg.text ? M.htmlToText(msg.html) : ''}`;
      for (const it of s.items) if (!agrees(it, seen, date)) it._why = [MARKUP_DISAGREES];
      take(s.items, s.items[0] ? s.items[0]._how : 'jsonld'); res.offsets.push(...s.offsets);
    }
    plain.push(msg.subject || '', msg.text || '', msg.html ? M.htmlToText(msg.html) : '');
    texts.push({ text: visible, subject: (fwd && fwd.subject) || msg.subject, from: (fwd && fwd.from) || msg.from, ref: date });
    for (const a of msg.attachments) { const k = kindOf(a); if (['ics', 'pkpass', 'pdf'].includes(k)) await doc(k, a.data, date, true); }
    for (const inner of msg.messages) await message(inner, depth + 1);
  }
  if (input.text != null) { res.kind = 'text'; texts.push({ text: String(input.text), ref: now }); plain.push(String(input.text)); }
  else {
    const k = kindOf(input); res.kind = k === 'eml' ? 'eml' : k;
    if (k === 'unsupported') { res.status = 'failed'; return res; }
    if (k === 'image') { res.status = 'unread'; return res; }
    await doc(k, input.data, now);
  }
  /* patient mail creates nothing (review r5, fix 6): the caller keeps no original either */
  res.clinical = plain.some(t => clinical(t)); /* patient markers: ingest() drops the reading unless it is plainly the doctor's own (slice 4 C) */
  /* the visible text: a vendor template where one knows the sender, else the generic rules (a flight and a stay may both
     be in one text) */
  const textItems = [];
  for (const x of texts) x.text = String(x.text || '').replace(/\r\n?/g, '\n'); /* one line ending for every rule (a raw message keeps CRLF) */
  for (const x of texts) {
    const tpl = TPL.templateFor({ from: x.from || res.meta.origSender, subject: x.subject, text: x.text }); let its = [];
    if (tpl) { try { its = tpl.read(x.text, { ref: x.ref, subject: x.subject, from: x.from || res.meta.origSender || '', country }); } catch (e) { its = []; } for (const i of its) Object.assign(i, { _how: 'template', _tpl: tpl.id, _verified: !!tpl.verified }); }
    if (!its.length) its = [...genericFlights(x.text, x.ref, x.subject), ...genericStay(x.text, x.subject, x.ref, country)];
    if (its.length && res.parser === 'none') res.parser = tpl && its[0]._tpl ? `template:${tpl.id}@1` : 'generic@1';
    textItems.push(...its);
  }
  /* A calendar file or a wallet pass states the booking: the text adds nothing beside it. Otherwise the text the doctor
     can see wins (review r5 decision 7, r5c decision 1): markup that matches a text reading on every critical field fills
     it; markup the text contradicts (the same kind, another booking) is dropped; markup for what the text does not read
     at all is kept, and waits. */
  /* a cancellation notice in the text: the references and flight numbers it names (slice 5). Notice wording only: "free
     cancellation until…" or a cancellation policy beside a reference is not a cancellation */
  for (const x of texts) {
    const t = codedAirlines(x.text);
    if (!isCancellation(t)) continue;
    const refs = new Set([refIn(t), stayNumber(t, -1)].filter(Boolean));
    for (const c of labelled(t, { max: 14, hyphen: true })) if (/\d/.test(c.v)) refs.add(c.v);
    const flights = [...t.matchAll(FLIGHT_RE)].filter(m => AIRLINES[m[1]]).map(m => m[1] + m[2]);
    for (const r of refs) ctx.cancels.push({ ref: r, flights });
  }
  if (ctx.cancels.length) res.cancels = { refs: [...new Set(ctx.cancels.map(c => c.ref))], flights: [...new Set(ctx.cancels.flatMap(c => [].concat(c.flights || c.flight || [])).filter(Boolean))] };
  if (fileItems.length) res.items = [...fileItems, ...markupItems];
  else if (markupItems.length && textItems.length) res.items = mergeMarkup(markupItems, textItems);
  else res.items = markupItems.length ? markupItems : textItems;
  res.status = res.items.length ? 'parsed' : res.error ? 'failed' : 'no_items';
  return res;
}

/* markup and text readings of one email -> the items (see read()). A verified template's reading that matches the markup on
   every critical field may file itself (review r5c, D); nothing else from an email does. */
function sameCrit(a, b) {
  if (a.kind !== b.kind) return false;
  const ca = I.criticalOf(a), cb = I.criticalOf(b), n = v => v == null ? '' : String(v).replace(/\s+/g, ' ').trim().toUpperCase();
  return I.CRITICAL[a.kind].every(k => n(ca[k]) && n(ca[k]) === n(cb[k]));
}
function mergeMarkup(markup, text) {
  const out = [], used = new Set();
  for (const t of text) {
    const m = markup.find(x => !used.has(x) && sameCrit(x, t));
    if (m) { used.add(m); const merged = { ...m, _why: undefined }; if (t._verified) Object.assign(merged, { _files: true, _tpl: t._tpl }); out.push(merged); }
    else out.push(t);
  }
  for (const m of markup) if (!used.has(m) && !text.some(t => t.kind === m.kind)) out.push(m);
  return out;
}
module.exports = { isCancellation, mergeMarkup, withoutOld, codedAirlines, townCodes, gdsLegs, stayNumber, carHire, railTrips, conference, dateRange, personName, CAL_ENTRY, MARKUP_DISAGREES, agrees, labelled, cancelled, legIn, read, readIcs, readPkpass, readSchema, genericFlights, genericStay, dates, times, isoLocal, refIn, kindOf, sniff, AIRLINES };
