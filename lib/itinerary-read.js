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
const REF_RE = /(?:booking|reservation|confirmation|itinerary)\s*(?:reference|ref\.?|code|number|no\.?|#|id)?\s*(?:is)?\s*[:#]?\s*\b([A-Z0-9]{5,10})\b|\b(?:PNR|record locator)\s*[:#]?\s*([A-Z0-9]{5,8})\b/gi;
/* the first labelled reference that looks like one (six letters, or letters and digits): "Booking confirmation" is not */
function refIn(text) {
  const t = String(text || ''), re = new RegExp(REF_RE.source, 'gi'); let m, n = 0;
  while ((m = re.exec(t)) && n++ < 200) {
    const v = (m[1] || m[2] || '').toUpperCase();
    if (v && (/\d/.test(v) || /^[A-Z]{6}$/.test(v)) && !/^(NUMBER|REFERENCE|CONFIRMED|DETAILS|BOOKING|ITINERARY)$/.test(v)) return v;
    re.lastIndex = m.index + 1; /* "confirmation Booking reference: X": the next label may start inside this match */
  }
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
const airportCodes = text => { const out = []; for (const m of String(text || '').matchAll(/\(([A-Z]{3})\)|\b([A-Z]{3})\b(?=\s*(?:-|–|—|→|>|to\b|\)))|(?:-|–|—|→|>|\bto)\s*\b([A-Z]{3})\b/g)) { const c = m[1] || m[2] || m[3]; if (I.airport(c) && !out.includes(c)) out.push(c); } return out; };
function flightIn(text) { for (const m of String(text || '').matchAll(FLIGHT_RE)) if (AIRLINES[m[1]]) return { carrier: m[1], number: m[2], i: m.index }; return null; }
const STAY_WORD = /\b(hotel|stay|check[- ]?in|accommodation|resort|apartment|motel|lodge|inn|suites|airbnb|room)\b/i;
function readIcs(text, ctx) {
  const { cal, evs } = icsEvents(text), items = [];
  if (/CANCEL/i.test(cal.METHOD || '')) return items; /* a cancellation never creates a booking */
  for (const e of evs) {
    if (/CANCELLED/i.test((e.STATUS || {}).val || '')) continue;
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
      items.push({ kind: 'event', title: S, to: place, startLocal: st.local.slice(0, 10), endLocal: last < st.local.slice(0, 10) ? st.local.slice(0, 10) : last, details: { venue: venue || undefined, venue_addr: place.addr, reg_ref: ref || undefined }, _how: 'ics' });
    } else {
      const z = I.zoneOf({ ...place, country: ctx.country }), tz = st.tz || (z && z.tz) || (st.utc != null ? 'UTC' : null);
      items.push({ kind: 'other', title: S, from: place, startLocal: wallIn(st, tz), startTz: tz || undefined, providerRef: ref, details: {}, _how: 'ics' });
    }
  }
  return items;
}

/* ---------- Apple Wallet pass ---------- */
function readPkpass(buf) {
  const files = M.unzip(buf), pj = files.get('pass.json'); if (!pj) throw new Error('no pass.json');
  const p = JSON.parse(pj.toString('utf8').replace(/^﻿/, ''));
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
function flatten(list) { const out = []; const go = o => { if (!o || typeof o !== 'object' || out.length > 50) return; if (Array.isArray(o)) return o.forEach(go); if (o['@graph']) go(o['@graph']); if (o['@type']) out.push(o); }; go(list); return out; }
function readSchema(objs, how, ctx) {
  const items = [], offsets = [];
  for (const o of flatten(objs)) {
    const t = typeOf(o), rf = one(o.reservationFor) || {}, rt = typeOf(rf);
    if (/Cancel/i.test(txt(o.reservationStatus))) continue; /* a cancellation never creates a booking */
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
      items.push({ kind: 'stay', title: name, to: { name, addr: a.addr || undefined, city: a.city || undefined, country: a.country || ctx.country || undefined }, providerRef: ref, startLocal: cin && cin.local.slice(0, 10), endLocal: cout && cout.local.slice(0, 10),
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
  }
  return { items, offsets };
}

/* ---------- generic rules (text) ---------- */
/* A flight is read from text only with all of: a carrier this table knows + number, two airports this table knows, a
   date and a departure time, and a booking reference somewhere in the document. A sale email or a points statement has
   no reference, so it makes nothing. Everything read this way waits in review (spec 4.4). */
function genericFlights(text, ref) {
  const t = String(text || ''), docRef = refIn(t), out = [], hits = [];
  if (!docRef) return out;
  for (const m of t.matchAll(FLIGHT_RE)) if (AIRLINES[m[1]] && !/[A-Za-z]/.test(t[m.index - 1] || '')) hits.push({ i: m.index, carrier: m[1], number: m[2], end: m.index + m[0].length });
  for (let k = 0; k < hits.length; k++) {
    const h = hits[k], segEnd = k + 1 < hits.length ? hits[k + 1].i : Math.min(t.length, h.end + 700), seg = t.slice(h.i, segEnd);
    const codes = airportCodes(seg); if (codes.length < 2) continue;
    const ts = times(seg); if (!ts.length) continue;
    const ds = dates(seg, ref), before = dates(t.slice(Math.max(0, h.i - 300), h.i), ref);
    const depDate = (ds.find(d => d.i < ts[0].i) || before[before.length - 1] || ds[0] || {}).v; if (!depDate) continue;
    const arrT = ts[1], arrDate = arrT ? ((ds.filter(d => d.i > ts[0].i && d.i < arrT.i).pop() || {}).v || depDate) : null;
    const pas = [...t.matchAll(/(?:Passenger|Traveller|Traveler)s?(?:\s*name)?\s*:?\s*\n?\s*((?:MR|MRS|MS|MISS|DR|MSTR|Mr|Mrs|Ms|Dr)\.?\s+[A-Z][A-Za-z'\- ]{2,40})/g)].map(x => x[1].trim());
    const seat = (seg.match(/\bSeat:?\s*(\d{1,2}[A-K])\b/i) || [])[1];
    if (out.some(x => x.details.flight === h.carrier + h.number && x.startLocal.slice(0, 10) === depDate)) continue;
    out.push({ kind: 'flight', provider: AIRLINES[h.carrier], providerRef: docRef, details: { flight: h.carrier + h.number, seat: seat || undefined, passengers: pas.length ? [...new Set(pas)] : undefined },
      from: { code: codes[0] }, to: { code: codes[1] }, startLocal: `${depDate}T${ts[0].v}`, endLocal: arrT ? `${arrDate}T${arrT.v}` : null, _how: 'generic' });
  }
  /* an arrival read on the departure date that comes out before the departure is the next day's (overnight legs) */
  for (const x of out) if (x.endLocal && x.endLocal < x.startLocal && x.endLocal.slice(0, 10) === x.startLocal.slice(0, 10)) x.endLocal = `${I.addDays(x.startLocal, 1)}T${x.endLocal.slice(11)}`;
  return out;
}
/* A stay: a check-in date, a check-out date, a property name and a booking number. */
function genericStay(text, subject, ref, country) {
  const t = String(text || ''), num = (t.match(/(?:confirmation|booking|reservation|itinerary)\s*(?:number|no\.?|#|code|id)\s*[:#]?\s*([A-Z0-9-]{5,14})\b/i) || [])[1];
  if (!num || !/\d/.test(num)) return [];
  const dateAfter = re => { const m = t.match(re); if (!m) return null; const d = dates(t.slice(m.index, m.index + 120), ref)[0]; return d ? d.v : null; };
  const cin = dateAfter(/check[- ]?in\b/i), cout = dateAfter(/check[- ]?out\b/i); if (!cin || !cout) return [];
  const nameRe = /(?:Property|Hotel|Accommodation)\s*:\s*([^\n]{3,80})|(?:your (?:stay|booking|reservation) at|staying at|reservation (?:is )?confirmed at|booking (?:is )?confirmed at|confirmed:)\s+([^\n.!,]{3,80})/i;
  const nm = (String(subject || '').match(nameRe) || t.match(nameRe) || []).slice(1).find(Boolean); if (!nm) return [];
  const name = nm.replace(/\s+(?:is confirmed|has been confirmed|for \d.*)$/i, '').trim();
  const a = (t.match(/Address\s*:\s*([^\n]{6,160})/i) || [])[1] || (() => { const i = t.indexOf(name); if (i < 0) return ''; const next = t.slice(i + name.length).split('\n').map(x => x.trim()).filter(Boolean)[0] || ''; return /\d/.test(next) && /,/.test(next) && next.length < 160 ? next : ''; })();
  const cc = /\bNew Zealand\b/i.test(a) ? 'NZ' : /\bAustralia\b/i.test(a) ? 'AU' : country;
  const ti = (re) => { const m = t.match(re); return m ? (times(t.slice(m.index, m.index + 80))[0] || {}).v : undefined; };
  return [{ kind: 'stay', title: name, to: { name, addr: a.replace(/,?\s*(Australia|New Zealand)\s*$/i, '').trim() || undefined, country: cc || undefined }, providerRef: num.toUpperCase(), startLocal: cin, endLocal: cout,
    details: { checkin_time: ti(/check[- ]?in\s*(?:from|time)?/i), checkout_time: ti(/check[- ]?out\s*(?:by|before|time)?/i) }, _how: 'generic' }];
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
  const now = opts.now || Date.now(), country = opts.country || '', ctx = { country };
  const res = { kind: 'text', parser: 'none', status: 'no_items', items: [], offsets: [], meta: { origSender: '', subject: '', msgDate: null } };
  let structured = [], texts = [];
  const take = (items, parser) => { if (items.length) { structured.push(...items); if (res.parser === 'none' || res.parser === 'generic@1') res.parser = parser; } };
  async function doc(kind, data, ref) {
    if (kind === 'ics') return take(readIcs(data.toString('utf8'), ctx), 'ics');
    if (kind === 'pkpass') { try { return take(readPkpass(data), 'pkpass'); } catch (e) { res.error = 'Can’t read this pass'; return; } }
    if (kind === 'pdf') { const t = opts.pdfText ? await opts.pdfText(data) : ''; if (t) texts.push({ text: t, ref }); return; }
    if (kind === 'eml') return message(M.parseMessage(data), 0);
  }
  async function message(msg, depth) {
    const fwd = M.unwrapForward(msg.text || M.htmlToText(msg.html));
    const date = Date.parse((fwd && fwd.date && fwd.date.replace(/\s+at\s+/i, ' ')) || msg.date) || Date.parse(msg.date) || now;
    if (!res.meta.subject || depth > 0 || fwd) { res.meta.subject = (fwd && fwd.subject) || msg.subject; res.meta.origSender = M.emailOf((fwd && fwd.from) || msg.from); res.meta.msgDate = date; }
    if (msg.html) {
      const s = readSchema(M.jsonld(msg.html), 'jsonld', ctx); take(s.items, 'jsonld'); res.offsets.push(...s.offsets);
      if (!s.items.length) { const md = readSchema(M.microdata(msg.html), 'microdata', ctx); take(md.items, 'microdata'); res.offsets.push(...md.offsets); }
    }
    texts.push({ text: (fwd ? fwd.text : msg.text || M.htmlToText(msg.html)), subject: (fwd && fwd.subject) || msg.subject, ref: date });
    for (const a of msg.attachments) { const k = kindOf(a); if (['ics', 'pkpass', 'pdf'].includes(k)) await doc(k, a.data, date); }
    for (const inner of msg.messages) await message(inner, depth + 1);
  }
  if (input.text != null) { res.kind = 'text'; texts.push({ text: String(input.text), ref: now }); }
  else {
    const k = kindOf(input); res.kind = k === 'eml' ? 'eml' : k;
    if (k === 'unsupported') { res.status = 'failed'; return res; }
    if (k === 'image') { res.status = 'unread'; return res; }
    await doc(k, input.data, now);
  }
  if (structured.length) res.items = structured;
  else {
    for (const x of texts) {
      const fl = genericFlights(x.text, x.ref), st = fl.length ? [] : genericStay(x.text, x.subject, x.ref, country);
      if (fl.length || st.length) { res.items.push(...fl, ...st); res.parser = 'generic@1'; }
    }
  }
  res.status = res.items.length ? 'parsed' : res.error ? 'failed' : 'no_items';
  return res;
}

module.exports = { read, readIcs, readPkpass, readSchema, genericFlights, genericStay, dates, times, isoLocal, refIn, kindOf, sniff, AIRLINES };
