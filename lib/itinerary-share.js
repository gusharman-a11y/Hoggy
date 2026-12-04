'use strict';
/* Share links (itinerary spec S6, S7, 4.1 itin_shares, Gate 5.4; slice 6).
   - A token is 144 random bits (crypto.randomBytes), URL-safe. Only its SHA-256 is stored; it is never logged.
   - What a link shows is decided here, on the server, from the options and fixed rules:
     options (decision 7 of 30 Nov: defaults in brackets): booking references (off), hotel address (on), full name (off:
     first name only); expiry 14 days after the trip's last day, or 7 days, or a date.
     never: prices, receipts, ticket numbers, the doctor's email or forwarding address, notes, passengers, items hidden
     from the link, anything waiting in review, cancelled bookings, the work or personal split, hospital data.
   - The page is the trip timeline (lib/itinerary.js timeline(), the one the app uses), server-rendered, no script, no
     cookies, no third-party requests, printable. Its calendar file comes from the same ics(). */
const crypto = require('node:crypto');
const I = require('./itinerary.js');

const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const newToken = () => crypto.randomBytes(18).toString('base64url'); /* 144 bits, 24 characters */
const TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;
const DEFAULTS = { refs: false, address: true, fullName: false };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* options as stored: three booleans, nothing else */
function cleanOptions(o, prev) { const p = { ...DEFAULTS, ...(prev || {}) }, out = {}; for (const k of Object.keys(DEFAULTS)) out[k] = o && typeof o[k] === 'boolean' ? o[k] : p[k]; return out; }
/* the trip's last day: the conference's end plus the days after it in the plan */
function lastDay(trip) { const c = (trip && trip.conf) || {}, a = Math.max(0, Math.min(30, +((trip && trip.plan) || {}).after || 0)); return c.end || c.start ? I.addDays(c.end || c.start, a) : null; }
/* expiry: 'trip' (14 days after the trip's last day; the default), '7' (7 days from now), or 'YYYY-MM-DD' (the end of
   that day). Never more than 400 days away; never in the past. */
function expiresAt(choice, trip, now) {
  let at;
  if (choice === '7') at = now + 7 * 864e5;
  else if (/^\d{4}-\d{2}-\d{2}$/.test(String(choice || '')) && I.isDate(choice)) at = Date.parse(choice + 'T23:59:59Z');
  else { const d = lastDay(trip); at = d ? Date.parse(d + 'T23:59:59Z') + 14 * 864e5 : now + 30 * 864e5; }
  return Math.max(now + 3600e3, Math.min(at, now + 400 * 864e5));
}

/* ---------- what the link shows ---------- */
const SAFE_DETAILS = ['flight', 'terminal_from', 'checkin_time', 'checkout_time', 'vehicle', 'service', 'venue', 'venue_addr'];
function redact(items, opts) {
  return (items || []).filter(i => i && !i.review && !i.hideShared && i.status !== 'cancelled').map(i => {
    const d = {}; for (const k of SAFE_DETAILS) if (i.details && i.details[k] != null && i.details[k] !== '') d[k] = i.details[k];
    /* "Hotel address" off covers the hotel only: its street address and its coordinates (review r12, decision 5).
       Venue addresses stay: they are public places. */
    const place = p => { if (!p) return {}; const o = { ...p }; if (!opts.address && i.kind === 'stay') { delete o.addr; delete o.lat; delete o.lng; } return o; };
    return { id: i.id, kind: i.kind, status: 'active', title: i.title, provider: i.provider, providerRef: opts.refs ? i.providerRef : '', startLocal: i.startLocal, endLocal: i.endLocal, startTz: i.startTz, endTz: i.endTz,
      startUtc: i.startUtc, endUtc: i.endUtc, from: place(i.from), to: place(i.to), details: d, updated: i.updated };
  });
}
/* "Dr Sam Example" -> "Sam" (or "Sam Example" with the full-name option). With full name off the surname never shows
   (review r12, fix 3 and decision 6): when Hoggy cannot tell which word is the first name, the answer is '' and the
   page says "Trip".
   - "Surname, Given" gives the given name;
   - otherwise the first word after any title, and only when a second word follows it (a title and one word, or one
     word alone, may be a surname);
   - a first name that is an initial, or holds anything but letters, hyphens and apostrophes, gives ''. */
const TITLE_RE = /^(dr|prof|professor|mr|mrs|ms|miss|mx|sir|dame|assoc\.?|a\/prof)\.?$/i;
const GIVEN_RE = /^\p{L}[\p{L}\p{M}'’-]*$/u;
function shownName(name, full) {
  const s = String(name || '').replace(/\s+/g, ' ').trim(), words = t => t.split(' ').filter(x => x && !TITLE_RE.test(x));
  if (full) return words(s).join(' ');
  let first;
  if (s.includes(',')) { const parts = s.split(','); if (parts.length !== 2) return ''; first = words(parts[1].trim())[0]; }
  else { const w = words(s); if (w.length < 2) return ''; first = w[0]; }
  if (!first || !GIVEN_RE.test(first) || first.replace(/['’-]/g, '').length < 2) return '';
  return first;
}

/* ---------- the page (S7) ---------- */
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayHead = d => { const x = new Date(d + 'T00:00:00Z'); return `${WD[x.getUTCDay()]} ${x.getUTCDate()} ${MO[x.getUTCMonth()]}`; };
const twelve = hm => { const [h, m] = String(hm).split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
/* "7:05 am AEDT": the same as the app's row clock */
const clock = (local, utc, tz) => { if (!local || local.length <= 10) return ''; const z = tz ? I.zoneLabel(tz, utc != null ? utc : Date.parse(local + ':00Z')) : ''; return twelve(local.slice(11)) + (z ? ' ' + z : ''); };
const placeLabel = p => { if (!p) return ''; if (p.code) { const a = I.airport(p.code); return a ? `${a.city.replace(/\s*\(.*\)$/, '')} ${p.code}` : p.code; } return p.name || p.city || p.addr || ''; };
const itemName = i => i.kind === 'flight' ? [i.provider, (i.details || {}).flight].filter(Boolean).join(' ') : (i.title || (i.to || {}).name || i.provider || '');
/* "Brisbane Airport" for an airport end, as the trip page names a connector's ends */
const endLabel = (p, l) => { if (p && p.code) { const a = I.airport(p.code); return a ? `${a.city.replace(/\s*\(.*\)$/, '')} Airport` : p.code; } return l || placeLabel(p); };
/* each map link named for its route (review r12, fix 6): "Directions from A to B in Google Maps" */
const links = (from, to, a, b) => {
  const d = I.directions(from, to); if (!d) return '';
  const name = app => `Directions ${a ? `from ${a} ` : ''}to ${b} in ${app}`;
  return `<span class="sh-dir"><a href="${esc(d.google)}" rel="noopener noreferrer" target="_blank" aria-label="${esc(name('Google Maps'))}">Google Maps</a> · <a href="${esc(d.apple)}" rel="noopener noreferrer" target="_blank" aria-label="${esc(name('Apple Maps'))}">Apple Maps</a></span>`;
};
/* an arrow is read as "to" (fix 6) */
const ARROW = '<span aria-hidden="true">→</span><span class="sr-only">to</span>';
/* a day difference on an arrival: "+1" or "−1" (U+2212, never "+-1"; fix 2), read as words (fix 6) */
const dayShift = n => !n ? '' : ` <span class="sh-plus" aria-hidden="true">${n > 0 ? '+' : '−'}${Math.abs(n)}</span><span class="sr-only">${n === 1 ? 'arrives the next day' : n === -1 ? 'arrives the day before' : n > 0 ? `arrives ${n} days later` : `arrives ${-n} days earlier`}</span>`;
function rowHtml(r) {
  if (r.type === 'zone') return `<li class="sh-zone">${esc(r.text)}</li>`;
  if (r.type === 'connector') { const a = endLabel(r.from, r.fromLabel), b = endLabel(r.to, r.toLabel); return `<li class="sh-conn"><span>${esc(a)} ${ARROW} ${esc(b)}</span>${links(r.from, r.to, a, b)}</li>`; }
  const i = r.item, d = i.details || {}, meta = a => a.filter(Boolean).map(esc).join(' · ');
  let l1 = '', l2 = '', l3 = '';
  if (r.role === 'leg' && i.kind !== 'transfer' && i.kind !== 'other') { /* typed dinners and transfers are rows of their own (fix 1) */
    l1 = `${esc(clock(i.startLocal, i.startUtc, i.startTz))} ${esc(placeLabel(i.from))} ${ARROW} ${i.endLocal && i.endLocal.length > 10 ? esc(clock(i.endLocal, i.endUtc, i.endTz)) + dayShift(r.plus) + ' ' : ''}${esc(placeLabel(i.to))}`;
    l2 = meta([i.kind === 'flight' ? itemName(i) : [i.provider, d.service].filter(Boolean).join(' '), i.startUtc != null && i.endUtc != null ? I.duration((i.endUtc - i.startUtc) / 6e4) : '']);
    l3 = meta([i.providerRef && 'Ref ' + i.providerRef, d.terminal_from && 'Terminal ' + String(d.terminal_from).replace(/^T/, '')]);
  } else if (r.role === 'checkin' || r.role === 'checkout' || r.role === 'staying') {
    const what = r.role === 'checkin' ? 'Check in' : r.role === 'checkout' ? 'Check out' : 'Staying';
    l1 = `${r.time ? esc(clock(r.date + 'T' + r.time, r.utc, r.tz)) + ' · ' : ''}${what} · ${esc(itemName(i))}`;
    if (r.role === 'checkin') { l2 = esc((i.to || {}).addr || ''); l3 = meta([r.nights ? `${r.nights} night${r.nights === 1 ? '' : 's'}` : '', i.providerRef && 'Ref ' + i.providerRef]); }
  } else if (r.role === 'confday') {
    l1 = esc(i.title); l2 = esc([d.venue || (i.to || {}).name, d.venue_addr].filter(Boolean).join(', ')); l3 = r.confDay && r.confDay.of > 1 ? `Day ${r.confDay.n} of ${r.confDay.of}` : '';
  } else if (r.role === 'pickup' || r.role === 'return') {
    const p = r.role === 'pickup' ? i.from : i.to;
    l1 = `${esc(clock(r.role === 'pickup' ? i.startLocal : i.endLocal, r.role === 'pickup' ? i.startUtc : i.endUtc, r.tz))} · ${r.role === 'pickup' ? 'Pick up' : 'Return'} · ${esc(i.provider || 'Hire car')}`;
    l2 = esc(placeLabel(p)); l3 = meta([i.providerRef && 'Ref ' + i.providerRef]);
  } else { /* a typed dinner, transfer or other entry, as the trip page shows it: time, title, then the place (fix 1) */
    const KIND = { transfer: 'Transfer', other: 'Other', rail: 'Train', bus: 'Bus', ferry: 'Ferry', flight: 'Flight' };
    l1 = `${r.time ? esc(clock(i.startLocal, i.startUtc, i.startTz)) + ' · ' : ''}${esc(i.title || i.provider || KIND[i.kind] || '')}`;
    l2 = esc(placeLabel(i.from) || placeLabel(i.to)); l3 = meta([i.providerRef && 'Ref ' + i.providerRef]);
  }
  return `<li class="sh-row k-${esc(i.kind)}"><p class="sh-l1">${l1}</p>${l2 ? `<p class="sh-l2">${l2}</p>` : ''}${l3 ? `<p class="sh-l3">${l3}</p>` : ''}</li>`;
}
const range = (a, b) => !a ? '' : a === b || !b ? dayHead(a) : `${dayHead(a)} – ${dayHead(b)}`;
/* the whole page: no script, the site's own stylesheet, nothing from elsewhere */
function page({ trip, items, opts, ownerName, token, updated }) {
  const conf = (trip && trip.conf) || null, name = shownName(ownerName, opts.fullName);
  const days = I.timeline(items, { conf, plan: {}, legs: {} });
  const body = `<header class="sh-head"><p class="sh-brand">hoggy</p><h1>${esc(name ? `${name}’s trip` : 'Trip')}</h1>
${conf ? `<p class="sh-conf">${esc(conf.name)} · ${esc(range(conf.start, conf.end))}${conf.city ? ' · ' + esc(conf.city) : ''}</p>` : ''}
<p class="sh-acts"><a class="btn" href="/t/${esc(token)}.ics">Add to calendar</a></p></header>
<ol class="sh-tl" aria-label="Itinerary">${days.map(d => `<li class="sh-day"><h2>${esc(dayHead(d.date))}${d.conf ? ` <span class="tag">Day ${d.conf.n} of ${d.conf.of}</span>` : ''}</h2><ul>${d.rows.map(rowHtml).join('')}</ul></li>`).join('') || '<li class="sh-day"><p>No bookings yet.</p></li>'}</ol>
<footer class="sh-foot"><p>${updated ? `Updated ${esc(dayHead(new Date(updated).toISOString().slice(0, 10)))} · ` : ''}Made with Hoggy</p></footer>`;
  return shell(name ? `${name}’s trip` : 'Trip', body);
}
function shell(title, body) {
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<title>${esc(title)} · Hoggy</title>
<link rel="stylesheet" href="/styles.css">
</head>
<body class="site share-page">
<main id="main" class="sh-main">
${body}
</main>
</body>
</html>`;
}
/* the one page for an unknown, revoked or expired link: identical body and headers whatever the reason (5.4) */
const GONE = shell('Link not available', '<section class="sh-gone"><h1>This link is no longer available</h1></section>');
/* headers for every /t/ answer */
const HEADERS = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
function calendar({ trip, items, opts, ownerName }) {
  const conf = (trip && trip.conf) || null, name = shownName(ownerName, opts.fullName);
  return I.ics(items, { name: name ? `${name}’s trip` : 'Trip', conf, refs: !!opts.refs });
}

module.exports = { sha, newToken, TOKEN_RE, DEFAULTS, cleanOptions, expiresAt, lastDay, redact, shownName, page, calendar, GONE, HEADERS };
