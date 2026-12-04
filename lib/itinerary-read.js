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
    const pnr = !!m[2], start = re.lastIndex, q = skipSep(t, start), hash = t.slice(start, q).includes('#'); let v = null;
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
const airportCodes = text => { const out = []; for (const m of String(text || '').matchAll(/\(([A-Z]{3})\)|\b([A-Z]{3})\b(?=\s*(?:-|–|—|→|>|to\b|\)))|(?:-|–|—|→|>|\bto)\s*\b([A-Z]{3})\b/g)) { const c = m[1] || m[2] || m[3]; if (I.airport(c) && !out.includes(c)) out.push(c); } return out; };
function flightIn(text) { for (const m of String(text || '').matchAll(FLIGHT_RE)) if (AIRLINES[m[1]]) return { carrier: m[1], number: m[2], i: m.index }; return null; }
/* a calendar entry that is not a flight, a stay or a multi-day event: kept, but it never files itself (review r5, fix 4) */
const CAL_ENTRY = 'A calendar entry, not a booking: check it is yours';
const STAY_WORD = /\b(hotel|stay|check[- ]?in|accommodation|resort|apartment|motel|lodge|inn|suites|airbnb|room)\b/i;
function readIcs(text, ctx) {
  const { cal, evs } = icsEvents(text), items = [];
  if (/CANCEL|REQUEST/i.test(cal.METHOD || '')) return items; /* a cancellation, or a meeting invite (METHOD:REQUEST), never creates a booking (review r5, fix 4) */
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

/* ---------- generic rules (text) ---------- */
/* Narrow on purpose (review r5, fix 8 and decision 1): a rule that guesses is worse than no rule. Everything read this way
   waits in review (spec 4.4). */
const CANCEL_RE = /\bcancel(?:l?ed|lations?)\b/gi;
/* a cancellation: "cancel" in the subject, or "cancelled" / "cancellation" within 150 characters of the reference or of a
   flight number. In this slice a cancellation creates nothing (4.3; changes and cancellations are slice 5). */
function cancelled(t, ref, subject) {
  if (/\bcancel/i.test(subject || '')) return true;
  let n = 0;
  for (const m of t.matchAll(CANCEL_RE)) {
    if (n++ > 50) break;
    const near = t.slice(Math.max(0, m.index - 150), m.index + 150);
    if ((ref && near.toUpperCase().includes(ref)) || [...near.matchAll(FLIGHT_RE)].some(f => AIRLINES[f[1]])) return true;
  }
  return false;
}
/* One flight from one stretch of text: its number, exactly two airports, a time and a date. The departure date is the
   last date before the first time in the stretch (or `lead`, a date from just before it); a date written after the times
   belongs to something else, unless the leg is all on one line with one date. -> the flight, null (incomplete), or false (nothing flight-like here at all). */
function legIn(seg, h, ref, lead, oneLine) {
  const codes = airportCodes(seg), ts = times(seg);
  if (!codes.length && !ts.length) return false;
  if (codes.length !== 2 || ts.length < 2) return null; /* a departure and an arrival time (review r5b, fix 3): a letter that mentions a flight gives one at most */
  const ds = dates(seg, ref), dep = ds.filter(d => d.i < ts[0].i).pop() || (lead ? { v: lead } : null) || (oneLine && ds.length === 1 ? ds[0] : null); if (!dep) return null;
  const arrT = ts[1], arrDate = (ds.filter(d => d.i > ts[0].i && d.i < arrT.i).pop() || {}).v || dep.v;
  const seat = (seg.match(/\bSeat:?[ \t]{0,3}(\d{1,2}[A-K])\b/i) || [])[1];
  return { kind: 'flight', provider: AIRLINES[h[1]], details: { flight: h[1] + h[2], seat: seat || undefined }, from: { code: codes[0] }, to: { code: codes[1] }, startLocal: `${dep.v}T${ts[0].v}`, endLocal: `${arrDate}T${arrT.v}`, _how: 'generic' };
}
/* A flight is read from text only when its number, airports, date and times come from one block (review r5, fix 8).
   Three layouts are tried, and the first that accounts for every flight number wins:
   1. each number's own line holds the leg ("March 4, 2027  VA 925  Sydney (SYD) 06:30 - Melbourne (MEL) 08:05"), its
      date there or on a heading line above it with no times or airports in between;
   2. number first: each block runs from a number to the next, and nothing flight-like comes before the first;
   3. number last: each block runs from after one number to the end of the next, and nothing flight-like follows the last.
   A layout counts only when every block is a whole leg or holds no times and airports at all, so a re-ordered email
   gives both legs right or none, never one leg's number with the other's route. There must be a booking reference, and
   no cancellation near it. */
function genericFlights(text, ref, subject) {
  const t = String(text || ''), docRef = refIn(t), out = [];
  if (!docRef || cancelled(t, docRef, subject)) return out;
  const hits = []; for (const m of t.matchAll(FLIGHT_RE)) if (AIRLINES[m[1]] && !/[A-Za-z]/.test(t[m.index - 1] || '') && hits.length < 40) hits.push(m);
  if (!hits.length) return out;
  const flat = s => !times(s).length && !airportCodes(s).length;
  const layouts = [
    () => { let prev = 0; return hits.map(h => {
      const a = t.lastIndexOf('\n', h.index) + 1, e0 = t.indexOf('\n', h.index), e = e0 < 0 ? t.length : e0, above = t.slice(Math.max(prev, a - 300), a);
      const lead = prev <= a && flat(above) ? (dates(above, ref).pop() || {}).v : null; prev = e;
      return legIn(t.slice(a, e), h, ref, lead, true); }); },
    () => { const pre = t.slice(0, hits[0].index); if (!flat(pre)) return null; const lead = (dates(pre.slice(-200), ref).pop() || {}).v;
      return hits.map((h, k) => legIn(t.slice(h.index, k + 1 < hits.length ? hits[k + 1].index : t.length), h, ref, k === 0 ? lead : null)); },
    () => { const last = hits[hits.length - 1]; if (!flat(t.slice(last.index + last[0].length))) return null;
      return hits.map((h, k) => legIn(t.slice(k ? hits[k - 1].index + hits[k - 1][0].length : 0, h.index + h[0].length), h, ref)); }
  ];
  let legs = null;
  for (const L of layouts) { const r = L(); if (r && r.every(x => x !== null) && r.some(Boolean)) { legs = r.filter(Boolean); break; } }
  if (!legs) return out;
  const pas = [...t.matchAll(/(?:Passenger|Traveller|Traveler)s?(?:[ \t]+name)?[\s:]{0,40}((?:MR|MRS|MS|MISS|DR|MSTR|Mr|Mrs|Ms|Dr)\.?[ \t]+[A-Z][A-Za-z'\- ]{2,40})/g)].map(x => x[1].trim());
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
const LODGING = /\b(hotels?|motels?|resorts?|apartments?|accommodation|lodge|inn|suites?|hostel|guest ?house|airbnb|serviced|property|rooms?|nights?)\b/i;
/* a property that is a hospital or clinic is not lodging; a hotel across the road from one is (review r5b, fix 3) */
const NOT_LODGING = /\b(hospitals?|clinics?|medical|surgery|surgical|day procedure|patients?|wards?|rehabilitation|outpatients?|infirmary|health (?:service|centre|center))\b/i;
const SALE = /\b(offers?|save|savings|promo(?:tion|tional)?|promo code|booking code|discount code|voucher code)\b|\bfrom[ \t]{1,3}(?:AU|NZ|A|US)?\$|\b\d{1,2}[ \t]?% off\b/i;
function genericStay(text, subject, ref, country) {
  const t = String(text || ''), all = `${subject || ''}\n${t}`;
  if (!(LODGING.test(all) || /\bcheck[- ]?out[ \t]{0,3}:/i.test(t)) || SALE.test(all)) return []; /* lodging words, or a labelled check-out (a brand such as "Quest" names no lodging word) */
  let num = ''; for (const { v } of labelled(t, { needWord: true, max: 14, hyphen: true })) if (/\d/.test(v)) { num = v; break; }
  if (!num || cancelled(t, num, subject)) return [];
  const dateAfter = re => { const m = t.match(re); if (!m) return null; const d = dates(t.slice(m.index, m.index + 120), ref)[0]; return d ? d.v : null; };
  const cin = dateAfter(/check[- ]?in\b/i), cout = dateAfter(/check[- ]?out\b/i); if (!cin || !cout) return [];
  const nameRe = /(?:Property|Hotel|Accommodation)[ \t]{0,3}:[ \t]{0,3}([^\n]{3,80})|(?:your (?:stay|booking|reservation) at|staying at|reservation (?:is )?confirmed at|booking (?:is )?confirmed at|confirmed:)[ \t]+([^\n.!,]{3,80})/i;
  const clean = v => v ? v.replace(/\s+(?:is confirmed|has been confirmed|for \d.*)$/i, '').trim() : '';
  const fromSubj = clean((String(subject || '').match(nameRe) || []).slice(1).find(Boolean)), fromBody = clean((t.match(nameRe) || []).slice(1).find(Boolean));
  /* the body's name wins when it is the subject's, written out ("The Example Grand" -> "The Example Grand Hotel") */
  const name = fromSubj && fromBody && fromBody.toLowerCase().startsWith(fromSubj.toLowerCase()) ? fromBody : fromSubj || fromBody; if (!name) return [];
  const a = (t.match(/Address[ \t]{0,3}:[ \t]{0,3}([^\n]{6,160})/i) || [])[1] || (() => { const i = t.indexOf(name); if (i < 0) return ''; const next = t.slice(i + name.length, i + name.length + 400).split('\n').map(x => x.trim()).filter(Boolean)[0] || ''; return /\d/.test(next) && /,/.test(next) && next.length < 160 ? next : ''; })();
  if (NOT_LODGING.test(`${name}\n${a}`)) return [];
  const cc = /\bNew Zealand\b/i.test(a) ? 'NZ' : /\bAustralia\b/i.test(a) ? 'AU' : country;
  const ti = (re) => { const m = t.match(re); return m ? (times(t.slice(m.index, m.index + 80))[0] || {}).v : undefined; };
  const guest = (t.match(/(?:^|\n)[ \t]{0,3}(?:Guest|Guest name|Lead guest|Booked for|Name)[ \t]{0,3}:[ \t]{0,3}([^\n]{2,80})/i) || [])[1];
  return [{ kind: 'stay', title: name, to: { name, addr: a.replace(/,?\s*(Australia|New Zealand)\s*$/i, '').trim() || undefined, country: cc || undefined }, providerRef: num, startLocal: cin, endLocal: cout, _names: guest ? [personName(guest)] : undefined,
    details: { checkin_time: ti(/check[- ]?in[ \t]{0,3}(?:from|time)?/i), checkout_time: ti(/check[- ]?out[ \t]{0,3}(?:by|before|time)?/i) }, _how: 'generic' }];
}

/* Markup must agree with the text the doctor can see (review r5, fix 3 and decision 7): a schema.org reading may fill
   fields, but it files itself only when the visible text states the same date and, for a flight, the same number, both
   airports and the departure time (review r5b, fix 4), or for anything else the same reference. Text hidden inline does
   not count (lib/mime.js htmlToText). Otherwise it waits with a why line. */
const MARKUP_DISAGREES = 'The email’s hidden booking data doesn’t match its text';
function agrees(it, visible, ref) {
  const V = String(visible || '').toUpperCase(), day = String(it.startLocal || '').slice(0, 10);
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
  const now = opts.now || Date.now(), country = opts.country || '', ctx = { country };
  const res = { kind: 'text', parser: 'none', status: 'no_items', items: [], offsets: [], meta: { origSender: '', subject: '', msgDate: null } };
  let structured = [], texts = []; const plain = []; /* every text read, for the patient-mail check */
  const take = (items, parser) => { if (items.length) { structured.push(...items); if (res.parser === 'none' || res.parser === 'generic@1') res.parser = parser; } };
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
    texts.push({ text: visible, subject: (fwd && fwd.subject) || msg.subject, ref: date });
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
  if (structured.length) res.items = structured;
  else {
    for (const x of texts) {
      const fl = genericFlights(x.text, x.ref, x.subject), st = fl.length ? [] : genericStay(x.text, x.subject, x.ref, country);
      if (fl.length || st.length) { res.items.push(...fl, ...st); res.parser = 'generic@1'; }
    }
  }
  res.status = res.items.length ? 'parsed' : res.error ? 'failed' : 'no_items';
  return res;
}

module.exports = { personName, CAL_ENTRY, MARKUP_DISAGREES, agrees, labelled, cancelled, legIn, read, readIcs, readPkpass, readSchema, genericFlights, genericStay, dates, times, isoLocal, refIn, kindOf, sniff, AIRLINES };
