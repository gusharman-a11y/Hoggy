/* Itinerary model and time (docs/pm/itinerary-spec.md section 4). Pure functions shared by the server, the app
   (window.HoggyItinerary, slice 2), the shared page (slice 6) and the tests. No date library: every zone sum goes through
   Intl.DateTimeFormat with timeZone, so nothing depends on the server's or the phone's own zone.

   - Places and zones (4.5): airport code -> data/airports.json; a place name -> data/place-tz.json; then the nearest
     airport in the same country within 100 km (only when every airport that close agrees); else unknown (null).
   - Time: a local wall time plus an IANA zone -> an instant. Times that do not exist (clocks go forward) or happen twice
     (clocks go back) are never resolved: they come back as 'gap' or 'fold' and the item waits in review.
   - validate(): one item per kind (4.2): clean, whitelist details, drop card, passport and frequent flyer numbers, derive
     zones and instants, hard errors (block a save) and problems (send the item to review).
   - timeline(): rows by local day, ordered (S2 rules), with zone notes and connectors (4.7). ics(): the calendar file.
   - dedupeKey() (4.3), CRITICAL and criticalOf() (the scored fields, tools/itinerary-score.js). */
(function (root) {
  'use strict';
  const KINDS = ['flight', 'stay', 'event', 'car', 'rail', 'bus', 'ferry', 'transfer', 'other'];
  const TIMED = new Set(['flight', 'car', 'rail', 'bus', 'ferry']); /* start and end are date and time */
  const DATED = new Set(['stay', 'event']);                          /* dates only, never instants */
  const LEGS = new Set(['flight', 'rail', 'bus', 'ferry']);
  const MODES = { flight: 'Flight', train: 'Train', car: 'Hire car', taxi: 'Taxi or rideshare', transfer: 'Transfer', bus: 'Bus', ferry: 'Ferry', drive: 'Drive', walk: 'Walk' };
  const REASONS = ['Check details', 'Read by Claude', 'Which trip?', 'Changed', 'Cancelled', 'New sender', 'Different name', 'Outside trip dates', 'Clashes', 'Typed by you'];
  const MSG = { arrivesBefore: 'Arrives before it leaves', checkoutBefore: 'Check-out is before check-in', unknownAirport: 'Unknown airport', clockChange: 'That time falls in a clock change. Check it',
    noZone: 'Pick a time zone', required: 'Required', badDate: 'Check the date', badTime: 'Check the date and time', badFlight: 'Check the flight number', times: 'Check the times', tooLong: 'Over 60 nights', range: 'Check the dates',
    oddRef: 'The booking reference had characters a reference never has', markup: 'A name or address holds markup' };
  const CRITICAL = { flight: ['flight', 'from', 'to', 'start', 'end', 'ref'], stay: ['property', 'checkin', 'checkout', 'ref'], event: ['name', 'start', 'end'],
    car: ['company', 'pickup', 'pickupTime', 'return', 'returnTime', 'ref'], rail: ['operator', 'from', 'to', 'start', 'end'], bus: ['operator', 'from', 'to', 'start', 'end'],
    ferry: ['operator', 'from', 'to', 'start', 'end'], transfer: [], other: [] };
  /* details kept per kind (4.2); anything else is dropped, so a passport or card number in a stray field never lands */
  const DETAILS = {
    flight: ['flight', 'passengers', 'seat', 'cabin', 'terminal_from', 'terminal_to', 'operated_by', 'status'],
    stay: ['checkin_time', 'checkout_time', 'room', 'guests', 'phone', 'agent', 'agent_ref'],
    event: ['conf_id', 'venue', 'venue_addr', 'registrant', 'reg_ref'],
    car: ['vehicle', 'desk', 'phone'], rail: ['service', 'car', 'seat'], bus: ['service', 'car', 'seat'], ferry: ['service', 'car', 'seat'],
    transfer: ['note'], other: ['note']
  };
  const MIN = 60e3, DAY = 864e5;

  /* ---------- data: airports and places ---------- */
  let AIR = null, PL = null;
  const norm = s => String(s == null ? '' : s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  function useData(d) {
    d = d || {}; AIR = null; PL = null;
    if (d.airports) { AIR = new Map(); const f = d.airports.fields; for (const r of d.airports.rows) { const o = {}; f.forEach((k, i) => { o[k] = r[i]; }); AIR.set(o.iata, o); } }
    if (d.places) {
      PL = { by: new Map(), list: [], alias: new Map() };
      for (const [place, country, state, tz] of d.places.rows) { const o = { place, country, state, tz, n: norm(place) }; PL.list.push(o); const k = o.n; (PL.by.get(k) || PL.by.set(k, []).get(k)).push(o); }
      PL.list.sort((a, b) => b.n.length - a.n.length); /* longest names first for the scan */
      for (const [a, to] of Object.entries(d.places.aliases || {})) PL.alias.set(norm(a), norm(to));
      PL.ambiguous = new Set((d.places.ambiguous || []).map(norm));
    }
  }
  function load() {
    if (AIR && PL) return;
    if (root.HoggyAirports || root.HoggyPlaces) return useData({ airports: root.HoggyAirports, places: root.HoggyPlaces });
    if (typeof require === 'function') useData({ airports: require('../data/airports.json'), places: require('../data/place-tz.json') });
  }
  const airport = code => { load(); return AIR && /^[A-Za-z]{3}$/.test(String(code || '')) ? AIR.get(String(code).toUpperCase()) || null : null; };
  const zoneOk = tz => { if (typeof tz !== 'string' || !/^[A-Za-z_]+(\/[A-Za-z0-9_+\-]+){0,2}$/.test(tz)) return false; try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch (e) { return false; } };
  const km = (a, b) => { const r = Math.PI / 180, x = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  /* a country as two letters: "AU", or Australia and New Zealand written in full; anything else is dropped, never cut
     ("Austria" is not AU) */
  function ccOf(v) {
    const t = String(v == null ? '' : v).trim(); if (/^[A-Za-z]{2}$/.test(t)) return t.toUpperCase();
    const n = norm(t); return n === 'australia' ? 'AU' : ['new zealand', 'aotearoa', 'aotearoa new zealand'].includes(n) ? 'NZ' : null;
  }
  /* words that place a text in Australia or New Zealand when no country is given */
  const AUNZ = /(^| )(australia|new zealand|aotearoa|nz|nsw|act|vic|qld|sa|wa|nt|tas|new south wales|queensland|victoria|south australia|western australia|northern territory|tasmania)( |$)/;
  /* words that can sit beside a place name without naming somewhere else: "Sydney Central", "Christchurch Airport" */
  const GENERIC = new Set(('airport airports international intl domestic terminal t1 t2 t3 t4 station central railway rail train trains bus coach interchange ferry ferries wharf quay pier cruise transit ' +
    'cbd city centre center convention exhibition conference hotel motel apartments the of and at southern cross north south east west').split(' '));
  /* AU/NZ places named in one text field: [{ place, tz }], longest names first, each stretch of text used once.
     Without a country a name counts only when the field is that name alone (and not a name shared with big places
     overseas, such as Hamilton or Newcastle), or with nothing beside it but numbers and words like "Airport" or
     "Central", or the text also says Australia, New Zealand or a state: "Sydney, Nova Scotia", "Perth, Scotland",
     "Melbourne, Florida" and "Auckland Park, Johannesburg" place nothing (review r1, fix 3). */
  function placesIn(text, cc, whole) {
    load(); if (!PL) return [];
    let n = norm(text); if (!n) return [];
    if (PL.alias.has(n)) n = PL.alias.get(n);
    const ok = o => !cc || o.country === cc, oneTz = rows => { const r = (rows || []).filter(ok); return r.length && r.every(o => o.tz === r[0].tz) ? r[0] : null; };
    if (!cc && PL.ambiguous.has(n)) return [];
    const exact = oneTz(PL.by.get(n)); if (exact) return [exact];
    if (whole) return [];
    const marked = !!cc || AUNZ.test(n);
    let padded = ' ' + n + ' ';
    for (const [a, to] of PL.alias) if (a.length > 3 && padded.includes(' ' + a + ' ')) padded = padded.split(' ' + a + ' ').join(' ' + to + ' ');
    const out = [];
    for (const o of PL.list) {
      if (!ok(o) || !padded.includes(' ' + o.n + ' ')) continue;
      if (!marked && PL.ambiguous.has(o.n)) continue;
      const one = oneTz(PL.by.get(o.n)); if (!one) continue;
      out.push(one); padded = padded.split(' ' + o.n + ' ').join(' | ');
    }
    if (!marked && out.length && !padded.split(/[ |]+/).filter(Boolean).every(w => GENERIC.has(w) || /^\d+$/.test(w))) return [];
    return out;
  }
  /* one place name -> { place, tz } or null (no conflict allowed) */
  function placeOf(text, country) { const m = placesIn(text, country ? ccOf(country) || '??' : null); return m.length && m.every(o => o.tz === m[0].tz) ? m[0] : null; }
  /* an Australian address with a state and postcode: "… QLD 4217". NSW is Sydney time except Broken Hill (2880). */
  const AU_STATE = { NSW: 'Australia/Sydney', ACT: 'Australia/Sydney', VIC: 'Australia/Melbourne', QLD: 'Australia/Brisbane', SA: 'Australia/Adelaide', WA: 'Australia/Perth', NT: 'Australia/Darwin', TAS: 'Australia/Hobart' };
  function auPostcodeZone(text) {
    const m = String(text || '').match(/\b(NSW|ACT|VIC|QLD|SA|WA|NT|TAS)\s+(\d{4})\b/); if (!m) return null;
    if (m[1] === 'NSW' && m[2] === '2880') return 'Australia/Broken_Hill';
    if (m[1] === 'NSW' && m[2] === '2898') return 'Australia/Lord_Howe';
    return AU_STATE[m[1]];
  }
  /* nearest airport within 100 km, same country when known; null when two airports that close disagree on the zone */
  function nearestZone(lat, lng, country) {
    load(); if (!AIR || !isFinite(lat) || !isFinite(lng) || (lat === 0 && lng === 0)) return null;
    const cc = country ? String(country).toUpperCase() : null, near = [];
    for (const a of AIR.values()) { if (cc && a.country !== cc) continue; const d = km([lat, lng], [a.lat, a.lng]); if (d <= 100) near.push(a); }
    return near.length && near.every(a => a.tz === near[0].tz) ? near[0] : null;
  }
  /* The zone of a place: { tz, label, how } or null. p: { code, name, addr, city, country, lat, lng } */
  /* Order (review r1, fixes 2 and 3): airport code; an Australian state and postcode, which beats any name in the text
     ("100 Melbourne St, South Brisbane QLD 4101" is Brisbane); the city field; names found in the name and address,
     which must all agree (else unknown); the nearest airport. The country comes from countryCode or country. */
  function zoneOf(p) {
    if (!p) return null;
    const a = airport(p.code); if (a) return { tz: a.tz, label: a.city.replace(/\s*\(.*\)$/, '') || a.name, how: 'airport' };
    const raw = p.countryCode || p.country, cc = raw ? ccOf(raw) || '??' : null, auOk = !cc || cc === 'AU'; /* '??': some other country, never AU or NZ */
    const pc = auOk ? auPostcodeZone([p.addr, p.name, p.city].filter(Boolean).join(' ')) : null;
    if (pc) { const m = [p.city, p.name, p.addr].flatMap(t => t ? placesIn(t, 'AU') : []).find(o => o.tz === pc); return { tz: pc, label: m ? m.place : p.city || '', how: 'postcode' }; }
    if (p.city) { const m = placesIn(p.city, cc), o = m.length && m.every(x => x.tz === m[0].tz) ? m[0] : null; if (o) return { tz: o.tz, label: o.place, how: 'place' }; }
    const found = [p.name, p.addr].flatMap(t => t ? placesIn(t, cc) : []);
    if (found.length) return found.every(o => o.tz === found[0].tz) ? { tz: found[0].tz, label: found[0].place, how: 'place' } : null;
    const n = nearestZone(+p.lat, +p.lng, cc); if (n) return { tz: n.tz, label: p.city || n.city, how: 'nearest-airport' };
    return null;
  }

  /* ---------- time ---------- */
  const FMT = new Map();
  function wall(tz, ms) {
    let f = FMT.get(tz);
    if (!f) FMT.set(tz, f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    const o = {}; for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
    return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second };
  }
  /* minutes east of UTC at an instant */
  function offsetMin(tz, ms) { const w = wall(tz, ms), t = Math.floor(ms / 1000) * 1000; return Math.round((Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) - t) / MIN); }
  const pad = n => String(n).padStart(2, '0');
  const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;
  /* 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM' -> parts, or null when not a real date or time */
  function parseLocal(s) {
    const m = LOCAL.exec(String(s || '')); if (!m) return null;
    const p = { y: +m[1], mo: +m[2], d: +m[3], h: m[4] == null ? null : +m[4], mi: m[5] == null ? null : +m[5] };
    const t = new Date(Date.UTC(p.y, p.mo - 1, p.d));
    if (t.getUTCFullYear() !== p.y || t.getUTCMonth() !== p.mo - 1 || t.getUTCDate() !== p.d || p.y < 2000 || p.y > 2100) return null;
    if (p.h != null && (p.h > 23 || p.mi > 59)) return null;
    return p;
  }
  const isDate = s => { const p = parseLocal(s); return !!p && p.h == null; };
  const isDateTime = s => { const p = parseLocal(s); return !!p && p.h != null; };
  /* local wall time + zone -> { status: 'ok' | 'gap' | 'fold' | 'nozone' | 'bad', utc, candidates } */
  function toInstant(local, tz) {
    const p = parseLocal(local); if (!p || p.h == null) return { status: 'bad', utc: null, candidates: [] };
    if (!tz || !zoneOk(tz)) return { status: 'nozone', utc: null, candidates: [] };
    const w = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi);
    const offs = [...new Set([offsetMin(tz, w - DAY), offsetMin(tz, w), offsetMin(tz, w + DAY)])];
    const c = [...new Set(offs.map(o => w - o * MIN).filter(u => offsetMin(tz, u) === Math.round((w - u) / MIN)))].sort((a, b) => a - b);
    return c.length === 1 ? { status: 'ok', utc: c[0], candidates: c } : { status: c.length ? 'fold' : 'gap', utc: null, candidates: c };
  }
  const fromInstant = (ms, tz) => { const w = wall(tz, ms); return `${w.y}-${pad(w.mo)}-${pad(w.d)}T${pad(w.h)}:${pad(w.mi)}`; };
  const MINUS = '\u2212';
  const gmt = off => off === 0 ? 'GMT' : `GMT${off < 0 ? MINUS : '+'}${Math.floor(Math.abs(off) / 60)}${Math.abs(off) % 60 ? ':' + pad(Math.abs(off) % 60) : ''}`;
  /* the zone as shown beside a time: letters when Intl has them in en-AU (AEDT, AEST, ACDT, AWST, NZDT), else GMT+8 */
  function zoneLabel(tz, ms) {
    if (!zoneOk(tz)) return 'local time';
    let n = ''; try { n = (new Intl.DateTimeFormat('en-AU', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date(ms)).find(x => x.type === 'timeZoneName') || {}).value || ''; } catch (e) { }
    return /^[A-Z]{2,5}$/.test(n) ? n : gmt(offsetMin(tz, ms));
  }
  /* "1 h 30 min", "45 min", "12 h" */
  const duration = min => { min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`; };
  /* a clock difference: "+2 h", "−1 h", "+30 min", "+1 h 30 min" */
  const delta = min => (min < 0 ? MINUS : '+') + duration(Math.abs(min));
  const addDays = (s, n) => { const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((Date.parse(String(b).slice(0, 10) + 'T00:00:00Z') - Date.parse(String(a).slice(0, 10) + 'T00:00:00Z')) / DAY);
  /* noon local on a date, as an instant: the moment used for a date-only row's offset */
  const noonOf = (date, tz) => { const r = toInstant(date + 'T12:00', tz); return r.utc != null ? r.utc : Date.parse(date + 'T12:00:00Z'); };
  const nights = item => DATED.has(item.kind) && isDate(item.startLocal) && isDate(item.endLocal) ? daysBetween(item.startLocal, item.endLocal) : null;

  /* ---------- validation ---------- */
  const ctl = /[\u0000-\u001f\u007f]/g;
  const str = (v, n) => v == null ? '' : String(v).replace(ctl, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  /* Never stored (4.2, review r1 fix 7): card numbers (13-19 digits passing Luhn, any of space . - / _ between groups,
     full-width digits too), ticket numbers (13 digits, 3+10, ETKT/TKT and digits), an airline code with 6+ digits
     (QF 1234567: a frequent flyer number), and labelled identity or loyalty numbers. Kept: QF504, ABC123, 12A,
     Terminal 3, phone numbers, a masked card (XXXX XXXX XXXX 1111). */
  const luhn = d => { let s = 0; for (let i = 0; i < d.length; i++) { let x = +d[d.length - 1 - i]; if (i % 2) { x *= 2; if (x > 9) x -= 9; } s += x; } return s % 10 === 0; };
  const SECRET_WORDS = /\b(passport|frequent flyer|ff\s*(no|number|#)|qff|ticket (no|number)|e-?ticket number|card number|date of birth|dob)\b/i;
  const SECRET_PATTERNS = [
    /\b\d{3}[ -]?\d{10}\b/,                                       /* ticket number, bare or 3+10 */
    /\b(e?tkt)\b[\s#:.no]*\d/i,                                   /* ETKT 081…, TKT: … */
    /\b(?:[A-Z][A-Z0-9]|[0-9][A-Z])\s?\d{6,}\b/,                   /* QF 1234567, NZ1234567 (upper-case codes only) */
    /\b(velocity|airpoints|krisflyer|medicare|licen[cs]e|known travell?er)\b\D{0,30}\d{4}/i,
    /\b(member|membership)\s*(no\.?|number|#)\D{0,10}\d{4}/i,
    /\bborn\b.{0,30}\b\d{4}\b/i,
    /\b(cvv|cvc|csc)\b\D{0,5}\d{3,4}\b/i                          /* a card's security code */
  ];
  function secret(v, isRef) {
    const s = String(v).normalize('NFKC');
    /* in a reference only "QF 1234567" (code, space, digits) reads as a frequent flyer number; "AC2847561" is a booking */
    if (SECRET_WORDS.test(s) || SECRET_PATTERNS.some((re, k) => !(isRef && k === 2) && re.test(s)) || (isRef && /\b(?:[A-Z][A-Z0-9]|[0-9][A-Z])\s\d{6,}\b/.test(s))) return true;
    for (const m of s.matchAll(/\d(?:[ .\-\/_]?\d){12,18}/g)) { const d = m[0].replace(/\D/g, ''); if (luhn(d)) return true; }
    return false;
  }
  const safe = (v, n) => { const s = str(v, n); return s && !secret(s) ? s : ''; };
  /* a booking reference: card and ticket numbers are still dropped, but a letter and digits ("AC2847561", "K7731904523")
     is how hotels and car firms write them, not a frequent flyer number */
  const safeRef = (v, n) => { const s = str(v, n); return s && !secret(s, true) ? s : ''; };
  function place(p, codeRe) {
    if (!p || typeof p !== 'object') return {};
    const o = {}, code = str(p.code, 8).toUpperCase().replace(/\s/g, '');
    if (code && codeRe.test(code)) o.code = code;
    for (const [k, n] of [['name', 120], ['addr', 200], ['city', 80]]) { const v = safe(p[k], n); if (v) o[k] = v; }
    const cc = ccOf(p.countryCode || p.country); if (cc) o.country = cc;
    const lat = Number(p.lat), lng = Number(p.lng);
    if (p.lat != null && p.lng != null && isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)) { o.lat = Math.round(lat * 1e5) / 1e5; o.lng = Math.round(lng * 1e5) / 1e5; }
    return o;
  }
  /* "QF 504", "qf504" -> "QF504"; null when it is not a flight number */
  const flightNo = s => { const m = String(s || '').toUpperCase().replace(/\s+/g, '').match(/^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/); return m && /[A-Z]/.test(m[1]) ? m[1] + m[2].replace(/^0+(?=\d)/, '') : null; };
  function details(kind, d) {
    const out = {}; if (!d || typeof d !== 'object') return out;
    for (const k of DETAILS[kind] || []) {
      if (d[k] == null || d[k] === '') continue;
      if (k === 'passengers') { const a = (Array.isArray(d[k]) ? d[k] : [d[k]]).map(x => safe(x, 80)).filter(Boolean).slice(0, 9); if (a.length) out[k] = a; continue; }
      if (k === 'guests') { const n = Math.round(+d[k]); if (n >= 1 && n <= 30) out[k] = n; continue; }
      if (k === 'checkin_time' || k === 'checkout_time') { const t = str(d[k], 5); if (/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) out[k] = t; continue; }
      if (k === 'flight') { const f = flightNo(d[k]); if (f) out[k] = f; continue; } /* a flight number or nothing: never the raw text (review r1, fix 6) */
      const v = safe(d[k], k === 'note' ? 500 : 120); if (v) out[k] = v;
    }
    return out;
  }

  /* One item in -> { item, errors, problems, review }.
     errors: a field -> message; the item cannot be saved (S4 inline). problems: the item is kept but waits in review
     (reason "Check details"): unknown airport, unknown zone, a time in a clock change, odd durations or dates.
     opts: { now (ms), typed (the doctor typed it: missing critical fields are not a problem then) }. */
  function validate(input, opts) {
    opts = opts || {};
    const now = opts.now == null ? Date.now() : opts.now, errors = {}, problems = {};
    const kind = KINDS.includes(input && input.kind) ? input.kind : null;
    if (!kind) return { item: null, errors: { kind: 'Pick a kind' }, problems, review: false };
    const codeRe = kind === 'flight' ? /^[A-Z]{3}$/ : /^[A-Z0-9]{2,5}$/;
    /* a reference keeps letters, digits and hyphens only (review r5, fix 5): it is cut at the first "<" or ">", anything
       else odd is dropped, and an import whose reference lost characters waits */
    const ref0 = safeRef(input.providerRef, 40).replace(/\s+/g, ''), refCut = ref0.split(/[<>]/)[0], ref1 = refCut.replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
    if (ref1 !== ref0.toUpperCase()) problems.ref = MSG.oddRef;
    const it = { kind, title: safe(input.title, 120), provider: safe(input.provider, 80), providerRef: ref1,
      startLocal: str(input.startLocal, 16), endLocal: str(input.endLocal, 16), from: place(input.from, codeRe), to: place(input.to, codeRe), details: details(kind, input.details) };
    /* dates and times in the shape the kind needs */
    for (const k of ['startLocal', 'endLocal']) {
      const v = it[k]; if (!v) { it[k] = null; continue; }
      if (DATED.has(kind)) { if (isDate(v.slice(0, 10)) && (v.length === 10 || isDateTime(v))) it[k] = v.slice(0, 10); else errors[k] = MSG.badDate; }
      else if (TIMED.has(kind)) { if (!isDateTime(v)) errors[k] = MSG.badTime; }
      else if (!isDate(v) && !isDateTime(v)) errors[k] = MSG.badTime;
    }
    if (kind === 'flight' && input.details && input.details.flight != null && !it.details.flight) problems.flight = MSG.badFlight;
    if (kind === 'flight' && it.details.flight && !flightNo(it.details.flight)) { problems.flight = MSG.badFlight; }
    /* the doctor must give enough to know what it is */
    const need = { flight: ['startLocal'], stay: ['startLocal', 'endLocal'], event: ['startLocal'], car: ['startLocal'], rail: ['startLocal'], bus: ['startLocal'], ferry: ['startLocal'], transfer: ['startLocal'], other: ['startLocal'] }[kind];
    for (const k of need) if (!it[k] && !errors[k]) errors[k] = MSG.required;
    if (kind === 'stay' && !it.to.name && !it.title) errors.title = MSG.required;
    if ((kind === 'event' || kind === 'transfer' || kind === 'other') && !it.title) errors.title = MSG.required;
    if (kind === 'flight' && !it.details.flight && !(it.from.code && it.to.code)) errors.flight = MSG.required;
    if (kind === 'stay' && !it.title) it.title = it.to.name;
    if (kind === 'stay' && !it.to.name && it.title) it.to.name = it.title;
    if (kind === 'event' && it.startLocal && !it.endLocal && !errors.startLocal) it.endLocal = it.startLocal;

    /* zones: from the places; a zone the doctor picked only where none can be derived */
    for (const [end, p, k] of [['start', kind === 'stay' || kind === 'event' ? it.to : it.from, 'startTz'], ['end', it.to, 'endTz']]) {
      const raw = (p === it.to ? input.to : input.from) || {}, rawCc = raw.countryCode || raw.country; /* a country we do not keep still rules out AU and NZ */
      const z = zoneOf(rawCc && !p.country ? { ...p, country: rawCc } : p), given = zoneOk(input[k]) ? input[k] : null;
      it[k] = z ? z.tz : given;
      if (p.code && kind === 'flight' && !airport(p.code)) problems[end === 'start' ? 'from' : 'to'] = MSG.unknownAirport;
    }
    if (kind === 'flight') { if (!it.from.code && !errors.flight) problems.from = MSG.required; if (!it.to.code && !errors.flight) problems.to = MSG.required; }
    if (DATED.has(kind)) {
      it.endTz = it.startTz;
      /* a stay or event at a place whose zone nobody knows ("Not listed" in the picker): kept, but waits with Check (review r3 fix 4) */
      /* a typed event never waits for a zone: its dates are dates (review r3b B) */
      const pl = it.to || {}; if (kind === 'stay' && !it.startTz && (pl.name || pl.addr || pl.city || pl.code)) problems.zone = MSG.noZone;
    }
    if (!it.endLocal && kind !== 'flight') it.endTz = it.endTz || it.startTz;
    if ((kind === 'transfer' || kind === 'other') && !it.to.name && !it.to.code && !it.to.addr) it.endTz = it.startTz;

    /* instants */
    it.startUtc = null; it.endUtc = null;
    const timedVal = v => v && v.length > 10;
    for (const [k, tzk, uk] of [['startLocal', 'startTz', 'startUtc'], ['endLocal', 'endTz', 'endUtc']]) {
      if (errors[k] || !timedVal(it[k])) continue;
      const r = toInstant(it[k], it[tzk]);
      if (r.status === 'ok') it[uk] = r.utc;
      else if (r.status === 'gap' || r.status === 'fold') problems[k] = MSG.clockChange;
      else if (r.status === 'nozone' && !problems[k === 'startLocal' ? 'from' : 'to']) problems[k] = MSG.noZone;
    }
    /* order of the two ends */
    if (DATED.has(kind) && it.startLocal && it.endLocal && !errors.startLocal && !errors.endLocal) {
      if (kind === 'stay' && it.endLocal <= it.startLocal) errors.endLocal = MSG.checkoutBefore;
      if (kind === 'event' && it.endLocal < it.startLocal) errors.endLocal = MSG.range;
      if (kind === 'stay' && nights(it) > 60) problems.endLocal = MSG.tooLong;
    }
    if (!DATED.has(kind) && it.startUtc != null && it.endUtc != null) {
      const mins = (it.endUtc - it.startUtc) / MIN;
      if (mins < 0) errors.endLocal = MSG.arrivesBefore;
      else if (kind === 'flight' && (mins < 20 || mins > 20 * 60)) problems.endLocal = MSG.times;
    } else if (!DATED.has(kind) && it.startLocal && it.endLocal && it.startUtc == null && it.endUtc == null && it.startTz == null && it.endTz == null && timedVal(it.startLocal) && timedVal(it.endLocal) && it.endLocal < it.startLocal) {
      /* no zones at all: the wall times cannot be compared across places, so this is a question, not an error */
      problems.endLocal = MSG.times;
    }
    /* how far ahead or back (4.4): more than 400 days ahead or 30 days past is a question */
    const startDay = it.startLocal ? it.startLocal.slice(0, 10) : null, today = new Date(now).toISOString().slice(0, 10);
    if (startDay && (daysBetween(today, startDay) > 400 || daysBetween(startDay, today) > 30)) problems.startLocal = problems.startLocal || MSG.range;
    /* a name, address or detail holding "<" or ">" is never filed by itself (review r5, fix 5): it is shown as text, but it is
       not what a booking says */
    const texts = [it.title, it.provider, ...['from', 'to'].flatMap(k => [it[k].name, it[k].addr, it[k].city]), ...Object.values(it.details).flat()];
    if (texts.some(v => typeof v === 'string' && /[<>]/.test(v))) problems.markup = MSG.markup;
    /* critical fields present (imports only: what the doctor typed is theirs) */
    const crit = criticalOf(it), missing = CRITICAL[kind].filter(k => crit[k] == null || crit[k] === '');
    if (missing.length && !opts.typed) problems.critical = 'Missing ' + missing.join(', ');
    if (kind === 'flight' && !it.title && it.details.flight) it.title = `${it.details.flight}${it.from.code && it.to.code ? ` ${it.from.code} to ${it.to.code}` : ''}`;
    it.dedupeKey = dedupeKey(it);
    /* a typed item waits only for what Hoggy could not work out: an unknown airport or zone, or a clock-change time */
    const typedReview = ['from', 'to', 'startLocal', 'endLocal', 'zone'].some(k => [MSG.unknownAirport, MSG.noZone, MSG.clockChange].includes(problems[k]));
    const review = Object.keys(errors).length ? false : opts.typed ? typedReview : Object.keys(problems).length > 0;
    return { item: it, errors, problems, review };
  }

  /* the scored fields (4.2 bold) of an item, flat; also the fields every one of which must hold before an import files itself */
  function criticalOf(it) {
    const d = it.details || {}, f = it.from || {}, t = it.to || {}, P = p => p.code || p.name || null, day = v => v ? String(v).slice(0, 10) : v;
    switch (it.kind) {
      case 'flight': return { flight: d.flight, from: f.code, to: t.code, start: it.startLocal, end: it.endLocal, ref: it.providerRef };
      case 'stay': return { property: t.name || it.title, checkin: day(it.startLocal), checkout: day(it.endLocal), ref: it.providerRef };
      case 'event': return { name: it.title, start: day(it.startLocal), end: day(it.endLocal) };
      case 'car': return { company: it.provider, pickup: P(f), pickupTime: it.startLocal, return: P(t), returnTime: it.endLocal, ref: it.providerRef };
      case 'rail': case 'bus': case 'ferry': return { operator: it.provider, from: P(f), to: P(t), start: it.startLocal, end: it.endLocal };
      default: return {};
    }
  }

  /* ---------- dedupe keys (4.3) ---------- */
  const key = s => norm(s).replace(/\b(the|hotel|resort|apartments?|by|and)\b/g, ' ').replace(/\s+/g, ' ').trim();
  function dedupeKey(it) {
    const day = v => v ? String(v).slice(0, 10) : '';
    switch (it.kind) {
      case 'flight': return `flight|${(it.details || {}).flight || ''}|${(it.from || {}).code || ''}|${day(it.startLocal)}`;
      case 'stay': return `stay|${key((it.to || {}).name || it.title)}|${day(it.startLocal)}|${day(it.endLocal)}`;
      case 'event': return `event|${(it.details || {}).conf_id || key(it.title)}|${day(it.startLocal)}`;
      case 'car': case 'rail': case 'bus': case 'ferry': {
        const prov = key(it.provider);
        return it.providerRef ? `${it.kind}|${prov}|${String(it.providerRef).toUpperCase()}` : `${it.kind}|${prov}|${norm((it.from || {}).code || (it.from || {}).name)}|${it.startLocal || ''}`;
      }
      default: return `${it.kind}|${key(it.title)}|${it.startLocal || ''}`;
    }
  }

  /* ---------- timeline (S2, 4.5, 4.7) ---------- */
  const T = () => root.HoggyTrip || (typeof require === 'function' ? require('./trip.js') : null);
  const label = (p, z) => (p && p.code && airport(p.code) ? airport(p.code).city.replace(/\s*\(.*\)$/, '') : z ? z.label : '') || (p && (p.city || p.name)) || '';
  const zoneLabelOf = p => { const z = zoneOf(p); return z ? z.label : ''; };
  /* rank inside a day: check-out first, then conference and other date-only rows, then timed rows by instant, then
     "Staying", then check-in last (S2 rules). A stay with a printed check-in or check-out time is a timed row. */
  const RANK = { checkout: 0, confday: 1, dated: 1, timed: 2, staying: 3, checkin: 4 };
  function rowAt(date, time, tz) {
    if (!time) return { utc: null, sortT: null };
    const r = toInstant(`${date}T${time}`, tz);
    return { utc: r.utc, sortT: r.utc != null ? r.utc : Date.parse(`${date}T${time}:00Z`) }; /* unknown zone: its wall time, as printed */
  }
  /* Rows for one trip, grouped by local day.
     items: API items (cancelled ones listed, struck through; review ones listed in place).
     opts: { conf: { id, name, start, end, venue, venueAddr, city, country, lat, lng }, plan (lib/trip.js), legs: { connectorKey: mode | 'dismissed' } }
     -> [{ date, conf: { n, of } | null, personal, rows: [...] }]; a row: { type, role, item, date, time, tz, utc, zone, plus, ... } */
  function timeline(items, opts) {
    opts = opts || {};
    const conf = opts.conf || null, rows = [], live = (items || []).filter(Boolean);
    const timeRow = (it, role, date, time, tz, extra) => { const a = rowAt(date, time, tz); return Object.assign({ type: 'item', role, item: it, id: it.id, date, time, tz, utc: a.utc, sortT: a.sortT, rank: time ? RANK.timed : RANK[role] }, extra || {}); };
    for (const it of live) {
      const s = it.startLocal, e = it.endLocal;
      if (!s) continue;
      if (it.kind === 'stay') {
        const tz = it.startTz, ci = (it.details || {}).checkin_time, co = (it.details || {}).checkout_time, n = e ? daysBetween(s, e) : 0;
        rows.push(timeRow(it, 'checkin', s, ci || null, tz, { nights: n }));
        for (let i = 1; i < n; i++) rows.push(timeRow(it, 'staying', addDays(s, i), null, tz));
        if (e && e > s) rows.push(timeRow(it, 'checkout', e, co || null, tz));
      } else if (it.kind === 'event') {
        const n = e ? daysBetween(s, e) + 1 : 1;
        for (let i = 0; i < n; i++) rows.push(timeRow(it, 'confday', addDays(s, i), null, it.startTz, { confDay: { n: i + 1, of: n } }));
      } else if (it.kind === 'car') {
        rows.push(timeRow(it, 'pickup', s.slice(0, 10), s.slice(11) || null, it.startTz));
        if (e) rows.push(timeRow(it, 'return', e.slice(0, 10), e.slice(11) || null, it.endTz));
      } else {
        const r = timeRow(it, s.length > 10 ? 'leg' : 'dated', s.slice(0, 10), s.slice(11) || null, it.startTz);
        if (!r.time) r.rank = RANK.dated;
        if (e && e.length > 10 && LEGS.has(it.kind)) { r.endDate = e.slice(0, 10); r.endTime = e.slice(11); r.plus = daysBetween(r.date, r.endDate); }
        rows.push(r);
      }
    }
    /* conference days from the conference row, unless an event item already stands for it */
    if (conf && conf.start && conf.end && !live.some(it => it.kind === 'event' && it.status !== 'cancelled' && ((it.details || {}).conf_id === conf.id))) {
      const tz = (zoneOf({ city: conf.city, country: conf.countryCode || conf.country, lat: conf.lat, lng: conf.lng, addr: conf.venueAddr }) || {}).tz || null, n = daysBetween(conf.start, conf.end) + 1;
      const pseudo = { id: 'conf:' + (conf.id || ''), kind: 'event', conference: true, title: conf.name, startLocal: conf.start, endLocal: conf.end, startTz: tz, endTz: tz, status: 'active',
        to: { name: conf.venue || '', addr: conf.venueAddr || '', city: conf.city, country: conf.countryCode || conf.country }, details: { conf_id: conf.id, venue: conf.venue || '', venue_addr: conf.venueAddr || '' } };
      for (let i = 0; i < n; i++) rows.push(timeRow(pseudo, 'confday', addDays(conf.start, i), null, tz, { confDay: { n: i + 1, of: n } }));
    }
    /* rows with no instant (zone unknown, or a clock-change time) sort by their printed time (review r1, fix 5): read in
       their own zone at the offset before any overnight change, or in the zone of the day's other rows */
    const dayTz = new Map(); for (const r of rows) if (r.tz && !dayTz.has(r.date)) dayTz.set(r.date, r.tz);
    for (const r of rows) if (r.time && r.utc == null) {
      const w = Date.parse(`${r.date}T${r.time}:00Z`), z = r.tz || dayTz.get(r.date);
      r.sortT = z ? w - offsetMin(z, Date.parse(`${r.date}T00:00:00Z`) - 12 * 3600e3) * MIN : w;
    }
    /* order: by local day, then rank, then instant; ties by kind and id so the order never wobbles */
    const confFirst = r => r.item && (r.item.conference || (conf && (r.item.details || {}).conf_id === conf.id)) ? 0 : 1; /* the trip's conference before other date-only rows */
    rows.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.rank - b.rank || ((a.sortT == null ? 0 : a.sortT) - (b.sortT == null ? 0 : b.sortT)) || confFirst(a) - confFirst(b) || String(a.id).localeCompare(String(b.id)));
    /* connectors and zone notes, then group into days */
    const withC = connect(rows, live, conf, opts.legs || {});
    function isConf(it) { return !!it && (it.conference || (!!conf && (it.details || {}).conf_id === conf.id)); }
    const out = zoneNotes(withC), days = [], T0 = T();
    const plan = conf && T0 ? T0.days(conf, opts.plan || {}) : [];
    for (const r of out) {
      let d = days[days.length - 1];
      if (!d || d.date !== r.date) { const pd = plan.find(x => x.date === r.date); days.push(d = { date: r.date, conf: null, personal: !!pd && pd.kind === 'personal', rows: [] }); }
      /* the day chip is the trip conference's day, whatever else is on that day (review r3 fix 2) */
      if (r.role === 'confday' && isConf(r.item)) d.conf = r.confDay;
      d.rows.push(r);
    }
    return days;
  }
  /* connectors (4.7): derived from the items, never stored. Each has a stable key so a mode the doctor sets
     (t.legs[key]) or a dismissal survives. */
  function connect(rows, items, conf, legs) {
    const ok = it => it && it.status !== 'cancelled';
    const stays = items.filter(it => it.kind === 'stay' && ok(it) && it.startLocal && it.endLocal).sort((a, b) => a.startLocal.localeCompare(b.startLocal));
    const cars = items.filter(it => it.kind === 'car' && ok(it));
    const out = [], before = new Map(), after = new Map();
    const add = (m, id, c) => { if (legs[c.key] === 'dismissed') return; (m.get(id) || m.set(id, []).get(id)).push(c); };
    const stayPlace = s => Object.assign({}, s.to, { name: (s.to || {}).name || s.title });
    for (const r of rows) {
      const it = r.item; if (r.type !== 'item' || r.role !== 'leg' || !ok(it) || !(it.kind === 'flight' || it.kind === 'rail')) continue;
      /* arrival -> stay that checks in that day or the next */
      const arrDay = (it.endLocal || it.startLocal).slice(0, 10);
      const s = stays.find(x => x.startLocal === arrDay || x.startLocal === addDays(arrDay, 1));
      if (s) {
        const car = cars.find(c => (c.from || {}).code && (c.from || {}).code === (it.to || {}).code && String(c.startLocal || '').slice(0, 10) === arrDay);
        const k = `arr:${it.id}:${s.id}`;
        add(after, r, { type: 'connector', key: k, from: it.to, to: stayPlace(s), fromLabel: label(it.to, zoneOf(it.to)), toLabel: stayPlace(s).name, mode: legs[k] || (car ? 'car' : null), date: r.date });
      }
      /* stay checking out that day or the day before -> departure */
      const depDay = it.startLocal.slice(0, 10);
      const so2 = stays.find(x => x.endLocal === depDay) || stays.find(x => addDays(x.endLocal, 1) === depDay);
      if (so2 && so2 !== s) {
        const k = `dep:${so2.id}:${it.id}`;
        add(before, r, { type: 'connector', key: k, from: stayPlace(so2), to: it.from, fromLabel: stayPlace(so2).name, toLabel: label(it.from, zoneOf(it.from)), mode: legs[k] || null, date: r.date });
      }
    }
    /* stay -> venue on Day 1, when a venue is known */
    const day1 = rows.find(r => r.role === 'confday' && r.confDay && r.confDay.n === 1 && r.item && (r.item.conference || ((r.item.details || {}).conf_id && conf && r.item.details.conf_id === conf.id) || !conf));
    if (day1) {
      const d = day1.item.details || {}, venue = { name: d.venue || '', addr: d.venue_addr || '', city: (day1.item.to || {}).city, country: (day1.item.to || {}).country };
      const s = stays.find(x => x.startLocal <= day1.date && x.endLocal >= day1.date);
      if (s && (venue.name || venue.addr)) { const k = `venue:${s.id}`; add(before, day1, { type: 'connector', key: k, from: stayPlace(s), to: venue, fromLabel: stayPlace(s).name, toLabel: venue.name || venue.addr, mode: legs[k] || null, date: day1.date }); }
    }
    for (const r of rows) { for (const c of before.get(r) || []) out.push(c); out.push(r); for (const c of after.get(r) || []) out.push(c); }
    return out;
  }
  /* zone notes between consecutive rows whose clocks differ ("Brisbane −1 h"), computed for that date */
  function zoneNotes(rows) {
    const out = []; let cur = null; /* { tz, at } the zone the traveller is in */
    const note = (tz, at, place, date) => { if (!cur || !tz || !cur.tz) return; const d = offsetMin(tz, at) - offsetMin(cur.tz, at); if (d) out.push({ type: 'zone', role: 'zone', date, text: `${place} ${delta(d)}`, delta: d, tz }); };
    for (const r of rows) {
      if (r.type !== 'item') { out.push(r); continue; }
      const it = r.item, at = r.utc != null ? r.utc : noonOf(r.date, r.tz || 'UTC');
      const startPlace = it.kind === 'stay' || it.kind === 'event' ? it.to : it.from;
      if (r.tz) note(r.tz, at, label(startPlace, zoneOf(startPlace)) || (it.kind === 'event' ? (it.to || {}).city : ''), r.date);
      if (r.tz) cur = { tz: r.tz };
      out.push(r);
      if (r.role === 'leg' && it.endTz && it.endTz !== r.tz) {
        const endAt = it.endUtc != null ? it.endUtc : at;
        note(it.endTz, endAt, label(it.to, zoneOf(it.to)), r.date); /* under the departure day, like its row */ cur = { tz: it.endTz };
      }
    }
    return out;
  }

  /* ---------- calendar file (RFC 5545) ---------- */
  const icsText = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const icsUtc = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const icsDate = s => s.slice(0, 10).replace(/-/g, '');
  const icsFloat = s => s.replace(/[-:]/g, '') + '00';
  function fold(line) { /* 75 octets a line, continuation lines start with a space */
    const out = []; let cur = '', n = 0;
    for (const ch of line) { const w = unescape(encodeURIComponent(ch)).length; if (n + w > 75) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += w; }
    out.push(cur); return out.join('\r\n');
  }
  /* a calendar entry's UID: a one-way hash of the booking's id, stable for each booking, never the id itself (review
     r12, fix 8). Two lanes of cyrb53, 106 bits; the same in the browser and on the server. */
  function uidOf(id) {
    const lane = key => {
      let a = 0xdeadbeef, b = 0x41c6ce57;
      for (const ch of key) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
      a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
      b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
      return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, '0');
    };
    return lane('u1:' + id) + lane('u2:' + id);
  }
  const titleOf = it => it.title || [it.provider, (it.details || {}).flight].filter(Boolean).join(' ') || it.kind;
  /* items -> one VCALENDAR. Timed items with a known zone: UTC instants. Unknown zone: floating local time (never shifted).
     Stays and conference days: VALUE=DATE, end exclusive (the day after the last day). opts: { name, now, conf } */
  function ics(items, opts) {
    opts = opts || {};
    const stamp = icsUtc(opts.now == null ? Date.now() : opts.now), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hoggy//Itinerary//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    if (opts.name) L.push('X-WR-CALNAME:' + icsText(opts.name));
    const list = (items || []).slice();
    if (opts.conf && opts.conf.start && !list.some(it => it.kind === 'event' && (it.details || {}).conf_id === opts.conf.id)) list.push({ id: 'conf-' + (opts.conf.id || 'x'), kind: 'event', title: opts.conf.name, startLocal: opts.conf.start, endLocal: opts.conf.end, to: { name: opts.conf.venue || '', addr: opts.conf.venueAddr || '', city: opts.conf.city } });
    for (const it of list) {
      if (!it.startLocal) continue;
      L.push('BEGIN:VEVENT', 'UID:' + uidOf(it.id) + '@hoggy', 'DTSTAMP:' + stamp);
      if (DATED.has(it.kind) || it.startLocal.length === 10) {
        const end = it.endLocal ? it.endLocal.slice(0, 10) : it.startLocal.slice(0, 10);
        L.push('DTSTART;VALUE=DATE:' + icsDate(it.startLocal), 'DTEND;VALUE=DATE:' + icsDate(addDays(end, 1)));
      } else {
        L.push(it.startUtc != null ? 'DTSTART:' + icsUtc(it.startUtc) : 'DTSTART:' + icsFloat(it.startLocal));
        if (it.endLocal && it.endLocal.length > 10) L.push(it.endUtc != null && it.startUtc != null ? 'DTEND:' + icsUtc(it.endUtc) : 'DTEND:' + icsFloat(it.endLocal));
      }
      const where = it.kind === 'stay' || it.kind === 'event' ? it.to : it.from;
      L.push('SUMMARY:' + icsText(it.kind === 'stay' ? 'Stay · ' + titleOf(it) : titleOf(it)));
      const loc = where ? [where.name, where.addr].filter(Boolean).join(', ') || (where.code ? (airport(where.code) ? `${airport(where.code).name} (${where.code})` : where.code) : '') : '';
      if (loc) L.push('LOCATION:' + icsText(loc));
      if (opts.refs && it.providerRef) L.push('DESCRIPTION:' + icsText('Ref ' + it.providerRef));
      if (it.status === 'cancelled') L.push('STATUS:CANCELLED');
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }

  /* ---------- directions (spec 5.5): Google and Apple Maps links, no API key ---------- */
  /* how a place is described to a maps app: coordinates when the source gave them, else "name, address", else for an
     airport "<Airport name> (<IATA>)". A bare city is never a destination (no city centre standing in for a venue). */
  function placeQuery(p) {
    if (!p) return null;
    if (p.lat != null && p.lng != null && isFinite(p.lat) && isFinite(p.lng)) return `${p.lat},${p.lng}`;
    const words = [p.name, p.addr].filter(Boolean);
    if (words.length) return words.join(', ');
    const a = airport(p.code); if (a) return `${a.name} (${a.iata})`;
    return null;
  }
  const TRAVEL = { car: ['driving', 'd'], taxi: ['driving', 'd'], transfer: ['driving', 'd'], drive: ['driving', 'd'], walk: ['walking', 'w'], train: ['transit', 'r'], bus: ['transit', 'r'], ferry: ['transit', 'r'] };
  /* from: a place, or null for "From here" (the origin is left out). -> { google, apple } or null when an end is unknown */
  function directions(from, to, mode) {
    const d = placeQuery(to); if (!d) return null;
    const o = from == null ? null : placeQuery(from); if (from != null && !o) return null;
    const t = TRAVEL[mode], e = encodeURIComponent;
    return {
      google: 'https://www.google.com/maps/dir/?api=1' + (o ? '&origin=' + e(o) : '') + '&destination=' + e(d) + (t ? '&travelmode=' + t[0] : ''),
      apple: 'https://maps.apple.com/?' + (o ? 'saddr=' + e(o) + '&' : '') + 'daddr=' + e(d) + (t ? '&dirflg=' + t[1] : '')
    };
  }

  /* airports for a search box: the code first, then towns that start with the text, then names that contain it
     (review r3 fix 5; the server's /api/airports gives the same answers) */
  function searchAirports(q, n) {
    load(); if (!AIR) return [];
    const t = String(q || '').trim().toLowerCase(); if (t.length < 2) return [];
    const up = t.toUpperCase(), all = [...AIR.values()], code = AIR.get(up);
    const town = all.filter(a => a !== code && a.city.toLowerCase().startsWith(t)), name = all.filter(a => a !== code && !town.includes(a) && a.name.toLowerCase().includes(t));
    return (code ? [code] : []).concat(town, name).slice(0, n || 10);
  }

  /* why an item waits, worked out from the item itself, for the detail sheet and Needs review (review r3b D): the stored
     reason stays "Check details" */
  /* Why a booking waits, one line each (review r3b D, review r5 fix 9): the problems the import found (stored with the
     start field's source), what can still be seen on the item, and a line for every reason chip. */
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dayName = v => { const d = new Date(String(v).slice(0, 10) + 'T00:00:00Z'); return isNaN(d) ? String(v).slice(0, 10) : `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  function whyLines(it) {
    const out = new Set(), d = it.details || {}, R = it.reasons || [];
    for (const src of Object.values(it.fieldsSrc || {})) for (const w of [].concat((src && src.why) || [])) if (typeof w === 'string' && w) out.add(w);
    for (const [loc, utc, tz, p] of [[it.startLocal, it.startUtc, it.startTz, it.kind === 'stay' || it.kind === 'event' ? it.to : it.from], [it.endLocal, it.endUtc, it.endTz, it.to]]) {
      if (!loc || loc.length <= 10 || utc != null) continue;
      if (p && p.code && !airport(p.code)) out.add(MSG.unknownAirport); else if (tz) out.add('That time falls in a clock change'); else out.add('Time zone not known');
    }
    if (it.kind === 'stay' && !it.startTz) out.add('Time zone not known');
    if (it.kind === 'flight' && (!d.flight || !(it.from || {}).code || !(it.to || {}).code)) out.add('Flight details missing');
    const explained = out.size; /* lines that say what to check */
    if (R.includes('Which trip?') || it.tripId === null) out.add('Not on a trip yet: choose one');
    if (R.includes('Outside trip dates') && it.startLocal) out.add(`Starts ${dayName(it.startLocal)}, outside this trip’s dates`);
    if (R.includes('Different name')) out.add((d.passengers || []).length ? `Booked for ${d.passengers.join(', ')}` : 'Booked in another name');
    if (R.includes('Clashes')) out.add('Overlaps another booking on this trip');
    if (R.includes('New sender')) out.add('From an address you have not forwarded from');
    if (R.includes('Read by Claude')) out.add('Read by Claude from a photo or an odd email: check each detail');
    /* a change: what it was; a typed value: what the email says (S5: "before and after shown") */
    const H = it.history || [], last = kind => { for (let i = H.length - 1; i >= 0; i--) if (H[i] && H[i].kind === kind) return H[i]; return null; };
    const LBL = { startLocal: 'Start', endLocal: 'End', from: 'From', to: 'To', flight: 'Flight', providerRef: 'Reference', title: 'Name', provider: 'Company' };
    const val = (k, v) => v == null || v === '' ? 'none' : typeof v === 'object' ? (v.code || v.name || v.addr || '') : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${dayName(v)} ${v.slice(11)}` : /^\d{4}-\d{2}-\d{2}$/.test(v) ? dayName(v) : String(v);
    if (R.includes('Changed')) { out.add('Changed by a later email'); const h = last('change'); if (h) for (const [k, v] of Object.entries(h.before || {})) out.add(`Was ${(LBL[k] || k).toLowerCase()}: ${val(k, v)}`); }
    if (R.includes('Typed by you')) { out.add('A later email disagrees with what you typed'); const h = last('typed'); if (h) for (const [k, v] of Object.entries(h.after || {})) out.add(`The email says ${(LBL[k] || k).toLowerCase()}: ${val(k, v)}`); }
    if (R.includes('Cancelled')) out.add('The provider says this booking is cancelled');
    if (R.includes('Typed by you')) out.add('Typed in by you');
    /* "Check details" with nothing else to say: read from an import. Not on a card whose change, cancellation or typed value
       already says what to check (review r10, fix 6) */
    if (R.includes('Check details') && !explained && !R.some(r => ['Changed', 'Cancelled', 'Typed by you'].includes(r))) out.add('Read from an import: check each detail');
    return [...out];
  }
  /* an import problem (validate()'s problems, by field) -> the line the doctor reads */
  const CRIT_WORDS = { flight: 'flight number', from: 'from', to: 'to', start: 'start time', end: 'end time', ref: 'booking reference', property: 'property', checkin: 'check-in', checkout: 'check-out', name: 'name', company: 'company', pickup: 'pick-up place', pickupTime: 'pick-up time', return: 'return place', returnTime: 'return time', operator: 'operator' };
  function problemLine(key, msg) {
    if ((key === 'from' || key === 'to') && msg === MSG.required) return 'Airport missing';
    if (msg === MSG.noZone) return 'Time zone not known';
    if (msg === MSG.clockChange) return 'That time falls in a clock change';
    if (key === 'critical') return 'Missing ' + String(msg).replace(/^Missing /, '').split(', ').map(k => CRIT_WORDS[k] || k).join(', ');
    return String(msg);
  }

  const api = { whyLines, problemLine, searchAirports, placeQuery, directions, ccOf, placesIn, KINDS, TIMED, DATED, MODES, REASONS, MSG, CRITICAL, DETAILS, useData, airport, placeOf, zoneOf, zoneLabelOf, nearestZone, zoneOk, offsetMin, parseLocal, isDate, isDateTime,
    toInstant, fromInstant, zoneLabel, duration, delta, addDays, daysBetween, nights, flightNo, secret, validate, criticalOf, dedupeKey, timeline, ics, uidOf, km };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HoggyItinerary = api;
})(typeof window !== 'undefined' ? window : globalThis);
