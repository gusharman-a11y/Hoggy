/* Hoggy — medical conference scanner. Vanilla JS, no build. State in localStorage, receipt files in IndexedDB. */
(function () {
'use strict';
const CONFS = (window.HOGGY_CONFERENCES || []).slice();
/* improve item 3: the page draws before the conference list arrives (skeleton shelves); the list is the slim one
   (stats.js slimConference) and a conference page fetches its full row. ready: the list is in; full: rows are complete. */
const DATA = { ready: CONFS.length > 0, full: CONFS.length > 0, part: false };
/* Home can draw from the AU/NZ part alone when its shelves are AU/NZ anyway and there are no trips to check */
const homeEarly = () => scope() === 'ANZ' && !S.trips.length;
/* asked for before anything is drawn, so it downloads while the first screen renders (loadConferences waits for it).
   Two parts, asked for together: the Australian and NZ rows (small, so Home's first shelf draws while the rest arrives),
   then every other row. No row comes twice. */
const listPart = p => fetch('/api/conferences?view=slim&part=' + p, { headers: { 'X-Requested-With': 'hoggy' }, credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).catch(() => null);
const LIST = DATA.ready ? null : listPart('anz'); /* the rest of the world: ensureRest() (r3 item 1) */
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const uid = () => Math.random().toString(36).slice(2, 10);
/* x10 expert review: attendance and price figures show only with a stored source (none have one yet); CPD only when verified */
const figAtt = c => c && c.attendees > 0 && c.attendeesSourceUrl ? c.attendees : 0;
const figPrice = c => c && c.priceFrom > 0 && c.priceSourceUrl ? c.priceFrom : 0;
const cpdLabel = c => c.cpdVerified && c.cpdHours ? c.cpdHours + ' CPD hrs' : c.kind === 'course' ? 'CPD: check provider' : 'CPD: check organiser';

/* ---------- icons ---------- */
const I = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  plane: '<path d="M2 16l20-6-3-3-6 2L8 3 6 4l3 7-5 2-2 3z"/>',
  receipt: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  claim: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 12l3 3 5-6"/>',
  cpd: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14 3h-4l-.6 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2L10 21h4l.6-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/>',
  heart: '<path d="M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.700-8 11-8 11z"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  course: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/><path d="M22 9v6"/>',
  cert: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3.5"/><rect x="4" y="8.5" width="17" height="11" rx="2"/><path d="M16.5 14h1"/>',
  user: '<circle cx="12" cy="8.5" r="3.7"/><path d="M4.5 20c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.5"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  pause: '<path d="M9 6v12M15 6v12"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>',
  bed: '<path d="M3 18v-9M3 13h18v5M21 13a3 3 0 0 0-3-3h-7v3"/><circle cx="7" cy="10.5" r="1.5"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.8.7 3 2.4 3.5 5.2"/>',
  /* make a trip of it: session times and the experience categories */
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
  wave: '<path d="M2.5 15c2 0 2.5-2 4.75-2S9.5 15 12 15s2.5-2 4.75-2 2.75 2 4.75 2M2.5 19.5c2 0 2.5-2 4.75-2s2.25 2 4.75 2 2.5-2 4.75-2 2.75 2 4.75 2"/><path d="M6 10.5C7 6.5 10 4.5 13.5 4.5c2.5 0 4.5 1.2 5.5 3-2.8-.8-5.3.4-6 3"/>',
  glass: '<path d="M7.5 3h9l-.6 5.5a4 4 0 0 1-7.8 0z"/><path d="M12 12.5V20M8.5 20.5h7"/>',
  leaf: '<path d="M5 19c0-8 5.5-13.5 15-14-.5 9.5-6 15-14 15"/><path d="M5 19.5c3-4.5 6-7.5 10-10"/>',
  peak: '<path d="M2.5 20l7-12 4 6.5 2.5-3.5 5.5 9z"/><path d="M8 10.5l1.5 1.5 1.5-1.5"/>',
  col: '<path d="M3.5 9.5L12 4l8.5 5.5zM5.5 20.5h13M7 12v6M12 12v6M17 12v6"/>',
  flag: '<path d="M5.5 21V4M5.5 4.5h12l-2.5 4 2.5 4h-12"/>',
  ball: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l4 3-1.5 4.5h-5L8 10.5zM12 3.5v4M20 10.5l-4 0M16.5 19l-2-4M7.5 19l2-4M4 10.5h4"/>',
  /* the interest row and the detail header */
  all: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  share: '<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8"/><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/>',
  pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.5 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.5-3.6-8.5S9.5 6.1 12 3.5z"/>'
};
const icon = (n, c = 'ico') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

/* ---------- storage ---------- */
const KEY = 'hoggy.v1';
const defaults = () => ({
  profile: { name: '', specialty: 'General Practice', country: 'Australia', city: 'Sydney', homeAirport: 'SYD', currency: 'AUD', cpdTarget: 50, cpdBody: '', cpdYear: new Date().getFullYear(), inbox: 'dr-' + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 20) : uid() + uid()), theme: 'auto',
    caps: {}, employer: {} },
  saved: [], trips: [], receipts: [], cpd: [], reviews: [], claims: {}, certs: []
});
const LEGACY_CAPS = { Meals: 100, 'Ground transport': 150, Accommodation: 450, Flights: 2500, Registration: 4000, Other: 200 };
const hasLegacyCaps = c => c && Object.keys(LEGACY_CAPS).every(k => +c[k] === LEGACY_CAPS[k]);
const OWNER = 'hoggy.owner';
const getOwner = () => { try { return localStorage.getItem(OWNER) || ''; } catch (e) { return ''; } };
const setOwner = v => { try { v ? localStorage.setItem(OWNER, String(v)) : localStorage.removeItem(OWNER); } catch (e) { } };
let S = (() => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.profile) { const d = defaults(); return { ...d, ...v, profile: { ...d.profile, ...v.profile, caps: { ...d.profile.caps, ...(v.profile.caps || {}) } } }; } } catch (e) {} return defaults(); })();
const save = () => { ensureTags(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Storage full. Export your data'); } scheduleSync(); };
/* IndexedDB for receipt files */
const DB = { db: null,
  open() { return this.db || (this.db = new Promise((res, rej) => { const r = indexedDB.open('hoggy-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); },
  async put(k, blob) { const d = await this.open(); return new Promise((res, rej) => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put(blob, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); },
  async get(k) { const d = await this.open(); return new Promise((res, rej) => { const q = d.transaction('f').objectStore('f').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
  async del(k) { const d = await this.open(); return new Promise(res => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').delete(k); t.oncomplete = t.onerror = t.onabort = res; }); },
  async wipe() { try { const d = await this.open(); d.close(); } catch (e) {} this.db = null; return new Promise(res => { const q = indexedDB.deleteDatabase('hoggy-files'); q.onsuccess = q.onerror = q.onblocked = res; }); }
};

/* ---------- helpers ---------- */
const fmtD = (s, o) => { const d = new Date(s + (String(s).length === 10 ? 'T00:00:00' : '')); return isNaN(d) ? '—' : d.toLocaleDateString('en-AU', o || { day: 'numeric', month: 'short', year: 'numeric' }); };
/* date status (B30): 'confirmed' (organiser page, quote and check date stored), 'unchecked' (confirmed before quotes were stored), 'estimated' */
const dateEv = c => window.HoggyStats && HoggyStats.dateEvidence ? HoggyStats.dateEvidence(c) : (c.datesConfirmed === false ? 'estimated' : 'unchecked');
const range = c => { if (c.datesConfirmed === false) return 'Usually ' + new Date(c.start + 'T00:00:00').toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }); const a = new Date(c.start + 'T00:00:00'), b = new Date(c.end + 'T00:00:00'); if (c.end === c.start) return a.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }); return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${a.toLocaleDateString('en-AU', { month: 'short', year: 'numeric' })}` : `${fmtD(c.start, { day: 'numeric', month: 'short' })} – ${fmtD(c.end)}`; };
const money = (n, cur) => { try { return new Intl.NumberFormat('en-AU', { style: 'currency', currency: cur || S.profile.currency, maximumFractionDigits: 2 }).format(n || 0); } catch (e) { return (cur || '') + ' ' + (n || 0).toFixed(2); } };
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
/* courses (data/courses via /api/courses): catalogue, upcoming sessions, and course sessions in trips (CEV: id -> event) */
const HC = window.HoggyCourses, HSR = window.HoggySearch;
const COURSES = { cat: null, summary: {}, sessions: [], have: new Set(), full: false, loaded: false, pending: new Map() };
const CEV = new Map();
const byId = id => CONFS.find(c => c.id === id) || CEV.get(id);
/* a trip stays while its conference is known, or when it is a course trip carrying its own copy of the session */
const keepTrip = t => { if (t && t.event && t.event.kind === 'course' && t.confId === t.event.id && !CEV.has(t.confId)) CEV.set(t.confId, t.event); return !CONFS.length || !!byId(t.confId); }; /* no list at all: keep everything */
const ofTrip = t => byId(t.confId);
const stars = r => '★'.repeat(Math.round(r)) + '☆'.repeat(5 - Math.round(r));
const csv = rows => rows.map(r => r.map(v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
const download = (name, text, type = 'text/csv') => { const a = document.createElement('a'); const u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1500); };
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $('#toasts').appendChild(t); setTimeout(() => t.remove(), 2800); }
const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : '#'; } catch (e) { return '#'; } };

/* ---------- reviews: per conference series (every edition), from the Hoggy server ---------- */
const DIM_LABELS = [['content', 'Content & speakers'], ['networking', 'Networking'], ['venue', 'Venue & organisation'], ['value', 'Value for money'], ['cpd', 'CPD worth']];
const NET = { online: false, user: null, rev: 0, ratings: {}, reviews: {}, mine: [], busy: false, top: {}, cov: {}, mail: { live: false } };
/* The forwarding address: only when the server says inbound mail works (/api/me mail.live, HOGGY_MAIL_LIVE). Every page reads
   it through fwdAddr(), so nothing shows an address that may reach nobody (itinerary spec 5.10 row 1). */
const mailLive = () => !!(NET.mail && NET.mail.live);
const fwdAddr = () => mailLive() && NET.user ? NET.user.inbox || '' : '';
const SKEYS = new WeakMap(); /* computed once per conference object */
const skey = c => { let k = SKEYS.get(c); if (!k) { k = window.HoggySeries ? window.HoggySeries.seriesKey(c) : c.id; SKEYS.set(c, k); } return k; };
const editionsOf = key => CONFS.filter(c => skey(c) === key).sort((a, b) => a.start.localeCompare(b.start));
const reviewsFor = c => NET.online ? (NET.reviews[skey(c)] || []) : S.reviews.filter(r => r.confId === c.id);
const scoreOf = c => NET.online ? NET.ratings[skey(c)] || null : null;
const scoreShown = c => { const s = scoreOf(c); return s && s.avg != null ? s.avg : null; };
const reviewCount = c => { const s = scoreOf(c); return s ? s.n : 0; };
const rating = c => scoreShown(c);
const reviewedYear = (key, year) => NET.mine.some(r => r.seriesKey === key && r.editionYear === year);
/* "Dr Ana Tanaka" -> "Ana": skip titles */
const firstName = n => { const w = String(n).trim().split(/\s+/); return w.find(x => !/^(dr|prof|professor|a\/prof|assoc|associate|mr|mrs|ms|miss|mx|sir|dame)\.?$/i.test(x)) || w[0]; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- travel links (deep-link search, real booking happens with the partner) ---------- */
const links = (c, from = S.profile.homeAirport || S.profile.city) => window.HoggyStats.travelLinks(c, from);

/* ---------- calendar ---------- */
const icsEsc = v => String(v).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
function ics(c) {
  const d = x => x.replace(/-/g, ''), end = new Date(c.end + 'T00:00:00'); end.setDate(end.getDate() + 1);
  const e = `${end.getFullYear()}${String(end.getMonth() + 1).padStart(2, '0')}${String(end.getDate()).padStart(2, '0')}`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hoggy//EN', 'BEGIN:VEVENT', `UID:${c.id}@hoggy`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART;VALUE=DATE:${d(c.start)}`, `DTEND;VALUE=DATE:${e}`, `SUMMARY:${icsEsc(c.name)}`, `LOCATION:${icsEsc(c.city + ', ' + c.country)}`, `URL:${c.url}`, `DESCRIPTION:${icsEsc(c.blurb + (c.datesConfirmed === false ? ' (dates estimated, confirm with organiser)' : ''))}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
/* ---------- CPD ---------- */
const NZ = window.HOGGY_CPD_NZ || null;
/* item 7: the Add entry sheet. Checkbox rows (box left, whole label right, 44 px); New Zealand's themes only for a doctor in New
   Zealand; for Australia a required Type, the Medical Board's three kinds of CPD, totalled under the dial */
/* the CPD page's country (r2b): the profile's once known; signed out, only an Australian or NZ time zone names one */
const cpdPlace = () => profileKnown() ? HC.countryCodeOf(S.profile.country) : (tzHome() || { code: '' }).code;
const nzDoc = () => cpdPlace() === 'NZ', auDoc = () => cpdPlace() === 'AU';
/* r2b: New Zealand gets all six themes, Australia the four general ones (no Māori-specific rows), elsewhere none */
const GENERAL_THEMES = ['cultural-safety', 'health-equity', 'professionalism', 'ethics'];
const themeList = () => !NZ ? [] : nzDoc() ? NZ.themes : auDoc() ? NZ.themes.filter(t => GENERAL_THEMES.includes(t[0])) : [];
const themeBoxes = () => themeList().length ? '<fieldset class="checks"><legend>Counts toward</legend>' + themeList().map(([k, l]) => '<label><input type="checkbox" name="theme" value="' + k + '"><span>' + esc(l) + '</span></label>').join('') + '</fieldset>' : '';
const CPD_TYPES = [['edu', 'Educational'], ['review', 'Reviewing performance'], ['outcome', 'Measuring outcomes']];
const cpdTypeField = () => auDoc() ? field('c4', 'Type', `<select id="c4" name="type" required><option value="">Choose…</option>${CPD_TYPES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>`) : '';
const cpdTypeLabel = k => (CPD_TYPES.find(t => t[0] === k) || [, ''])[1];
/* this year's hours by type; entries without one (older, or outside Australia) under "No type", so the parts add up to the dial */
function cpdByType() {
  const yr = String(S.profile.cpdYear), out = CPD_TYPES.map(([k, l]) => ({ k, l, h: 0 })).concat([{ k: '', l: 'No type', h: 0 }]);
  for (const e of S.cpd) if (String(e.date).startsWith(yr)) (out.find(t => t.k === (CPD_TYPES.some(x => x[0] === e.type) ? e.type : '')) || out[3]).h += Number(e.hours || 0);
  return out.filter(t => t.k || t.h);
}
const themeKeys = f => f.getAll('theme').filter(k => themeList().some(t => t[0] === k));
function nzPanel() {
  if (!NZ) return '';
  const p = S.profile, b = NZ.bodies.find(x => x.id === p.nzBody) || NZ.bodies[0], yr = String(p.cpdYear);
  const es = S.cpd.filter(e => String(e.date).startsWith(yr));
  const themed = NZ.themes.map(([k, l]) => { const m = es.filter(e => (e.themes || []).includes(k)); return { k, l, n: m.length, h: m.reduce((s, e) => s + Number(e.hours || 0), 0) }; });
  const courses = NZ.courses || [];
  return '<div class="panel" style="margin-top:20px"><h3 style="margin:0 0 6px">New Zealand requirements</h3><p class="note" style="margin:0 0 12px">Checked ' + esc(NZ.asOf) + '</p>'
    + '<div class="field" style="max-width:420px"><label for="nzBody">Your college</label><select id="nzBody">' + NZ.bodies.map(x => '<option value="' + esc(x.id) + '"' + (x.id === b.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></div>'
    + '<div class="cols" style="margin-top:12px"><div><h4 style="margin:0 0 6px">' + esc(b.name) + ' <span class="pill ' + (b.verified ? 'g' : '') + '">' + (b.verified ? esc(b.total) : 'Not verified') + '</span></h4><ul style="margin:0 0 8px 18px;padding:0">' + b.items.map(i => '<li style="margin:4px 0">' + esc(i) + '</li>').join('') + '</ul>'
    + (b.note ? '<p class="note">' + esc(b.note) + '</p>' : '') + '<p class="note"><a href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer">' + esc(hostOf(b.url)) + ' ↗</a></p>'
    + '<p class="note">' + esc(NZ.teReoNote) + '</p></div>'
    + '<div><h4 style="margin:0 0 6px">Logged this year, by theme</h4><table><tbody>' + themed.map(t => '<tr><td>' + esc(t.l) + '</td><td style="text-align:right">' + t.n + (t.n === 1 ? ' activity' : ' activities') + '</td><td style="text-align:right;font-weight:700">' + t.h + ' h</td></tr>').join('') + '</tbody></table>'
    + '<p class="note">Your college decides what counts.</p></div></div>'
    + (courses.length ? '<h4 style="margin:18px 0 6px">Cultural safety and te reo</h4><p class="note" style="margin:0 0 8px">Check hours with your college.</p><div class="list">' + courses.map(c => '<a class="li" style="text-decoration:none;color:inherit" href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer"><div class="grow"><div class="t">' + esc(c.name) + '</div><div class="s">' + esc(c.provider || '') + (c.format ? ' · ' + esc(c.format) : '') + (c.note ? ' · ' + esc(c.note).slice(0, 140) : '') + '</div></div><span class="pill">' + esc(c.type || '') + '</span></a>').join('') + '</div>' : '')
    + '</div>';
}
/* r3 item 4: an hour target is named only where one is sourced (Australia: the Medical Board's 50 a year) or the doctor set
   one in Settings; elsewhere the CPD numbers are hours logged this year. 0 = no target */
const cpdGoal = () => auDoc() || S.profile.cpdTargetSet ? +S.profile.cpdTarget || 0 : 0;
const CURRENCY_OF = { AU: 'AUD', NZ: 'NZD', GB: 'GBP', IE: 'EUR', US: 'USD', CA: 'CAD', SG: 'SGD', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR', PT: 'EUR', FI: 'EUR', GR: 'EUR' };
const cpdTotal = () => S.cpd.filter(e => String(e.date).startsWith(String(S.profile.cpdYear))).reduce((a, e) => a + Number(e.hours || 0), 0);

/* ---------- receipt files: device copy (IndexedDB) plus a server copy when signed in ---------- */
if (hasLegacyCaps(S.profile.caps)) { S.profile.caps = {}; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } window.__capsCleared = true; }
/* one-time move of a saved specialty to the canonical list (e.g. "Anaesthesiology" -> "Anaesthesia"). An unknown name is
   left as the user typed it. profile.specV marks the profile as done, so a later choice is never rewritten. */
const SPEC_V = 1;
function migrateSpecialty(p) {
  if (!p || p.specV >= SPEC_V) return false;
  const HS = window.HoggySpecialties, c = HS && p.specialty ? HS.canon(p.specialty) : null;
  if (!HS) return false;
  if (c) p.specialty = c; p.specV = SPEC_V; return true;
}
if (migrateSpecialty(S.profile)) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
/* item 6: the college and home airport follow the doctor. At sign-up the specialty names the college and the state names the
   home city and airport (QLD: Brisbane, BNE); a place outside Australia and New Zealand clears Sydney rather than keep it.
   Saved profiles still carrying the old defaults (RACGP for every specialty) are put right once (profile.colV). */
function profileFrom(pr) {
  const SP = window.HoggySpecialties; if (!SP) return {};
  const hm = SP.homeFor(pr.country, pr.region), out = { cpdBody: SP.collegeFor(pr.specialty, pr.country), currency: CURRENCY_OF[HC.countryCodeOf(pr.country)] || S.profile.currency }; /* r3 item 4 */
  if (hm) Object.assign(out, { city: hm.city, homeAirport: hm.airport });
  else if (S.profile.city === 'Sydney' && S.profile.homeAirport === 'SYD') Object.assign(out, { city: '', homeAirport: '' });
  return out;
}
/* M2 (r2b): Settings changed the specialty or country and the college is still the one Hoggy set (or none): set the new
   one and return it (may be ''); a college the doctor typed is left alone. null = nothing changed */
function collegeFollows(was, p) {
  const SP = window.HoggySpecialties; if (!SP || (was.specialty === p.specialty && was.country === p.country)) return null;
  const auto = SP.collegeFor(was.specialty, was.country);
  if (p.cpdBody !== was.cpdBody || (was.cpdBody && was.cpdBody !== auto)) return null; /* typed now, or typed before */
  const next = SP.collegeFor(p.specialty, p.country); if (next === p.cpdBody) return null;
  p.cpdBody = next; return next;
}
function migrateCollege(p) {
  const SP = window.HoggySpecialties; if (!p || p.colV || !SP) return false;
  if (p.cpdBody === 'RACGP' && p.specialty !== 'General Practice') p.cpdBody = SP.collegeFor(p.specialty, p.country);
  else if (p.cpdBody === 'RACGP' && !p.name && p.specialty === 'General Practice' && p.city === 'Sydney' && p.homeAirport === 'SYD') p.cpdBody = ''; /* the old signed-out default */
  p.colV = 1; return true;
}
if (migrateCollege(S.profile)) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
const FILES = new Set(); const UNSAVED = new Set(); let FILES_LOADED = false;
const RH = { 'X-Requested-With': 'hoggy' };
const fileUrl = (k, name) => '/api/rfile/' + encodeURIComponent(k) + (name ? '?name=' + encodeURIComponent(name) : '');
async function upFile(k, blob, name) { try { return (await fetch(fileUrl(k, name), { method: 'PUT', headers: { ...RH, 'Content-Type': blob.type || 'application/octet-stream' }, credentials: 'same-origin', body: blob })).ok; } catch (e) { return false; } }
async function putFile(k, blob, name) { await DB.put(k, blob); FILES.add(k); if (NET.user) { if (await upFile(k, blob, name)) UNSAVED.delete(k); else { UNSAVED.add(k); render(); } } }
async function getFile(k) {
  let b = null; try { b = await DB.get(k); } catch (e) { }
  if (b) return b; if (!NET.user) return null;
  try { const r = await fetch(fileUrl(k), { headers: RH, credentials: 'same-origin' }); if (r.ok) { b = await r.blob(); await DB.put(k, b); FILES.add(k); return b; } } catch (e) { }
  return null;
}
async function delFile(k) { FILES.delete(k); try { await DB.del(k); } catch (e) { } if (NET.user) { try { await fetch(fileUrl(k), { method: 'DELETE', headers: RH, credentials: 'same-origin' }); } catch (e) { } } }
async function syncFiles() { /* learn what is on this device, then reconcile with the server copy */
  try { const d = await DB.open(); (await new Promise((res, rej) => { const q = d.transaction('f').objectStore('f').getAllKeys(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); })).forEach(k => FILES.add(k)); } catch (e) { }
  if (NET.user) {
    const srv = await api('/api/rfiles'), have = new Set(Array.isArray(srv) ? srv : []);
    if (Array.isArray(srv)) for (const r of [...S.receipts, ...(S.certs || [])]) if (r.fileKey) {
      if (FILES.has(r.fileKey) && !have.has(r.fileKey)) { try { const b = await DB.get(r.fileKey); if (b && await upFile(r.fileKey, b, r.fileName)) UNSAVED.delete(r.fileKey); else UNSAVED.add(r.fileKey); } catch (e) { UNSAVED.add(r.fileKey); } }
      else if (!FILES.has(r.fileKey) && have.has(r.fileKey)) await getFile(r.fileKey);
    }
  }
  FILES_LOADED = true; bgRender();
}
async function openFile(r) {
  const b = r.fileKey && await getFile(r.fileKey); if (!b) return toast('File not on this device. Sign in or attach it again.');
  const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = r.fileName || ('receipt-' + r.id); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000);
}
/* ---------- receipts: parsing, checks ---------- */
const CATS = ['Flights', 'Accommodation', 'Registration', 'Ground transport', 'Meals', 'Other'];
const parseReceipt = t => window.HoggyParse.parseReceipt(t, S.profile.currency);
/* the claimable part: the amount less the personal share (typed on the receipt, or from the trip plan: personalOf) */
const claimAmt = r => Math.max(0, homeAmt(r) - personalOf(r));
const homeAmt = r => (!r.currency || r.currency === S.profile.currency) ? (r.amount || 0) : (r.amount || 0) * (+r.fxRate || 0);
function receiptIssues(r) {
  const issues = [], trip = S.trips.find(t => t.id === r.tripId), c = trip && ofTrip(trip);
  if (!r.fileKey) issues.push({ lvl: 'bad', t: 'No receipt image or PDF attached' });
  else if (FILES_LOADED && !FILES.has(r.fileKey)) issues.push({ lvl: 'bad', t: NET.user ? 'File missing. Attach it again' : 'File missing on this device. Sign in or attach it again' });
  else if (NET.user && UNSAVED.has(r.fileKey)) issues.push({ lvl: 'warn', t: 'Not backed up yet. Keep a copy' });
  if (!(r.amount > 0)) issues.push({ lvl: 'bad', t: 'Amount missing' });
  if (!r.date) issues.push({ lvl: 'bad', t: 'Date missing' });
  if (!r.tripId) issues.push({ lvl: 'bad', t: 'Not linked to a trip' });
  if (c && r.date && r.category !== 'Flights' && r.category !== 'Registration') { const sp = trip.plan ? tripSpan(trip) : { from: c.start, to: c.end }, a = new Date(sp.from + 'T00:00:00') - 864e5 * 3, b = new Date(sp.to + 'T00:00:00').getTime() + 864e5 * 3, d = new Date(r.date + 'T00:00:00'); if (d < a || d > b) issues.push({ lvl: 'warn', t: trip.plan ? 'Outside trip dates (±3 days)' : 'Outside conference dates (±3 days)' }); }
  const dup = S.receipts.find(o => o.id !== r.id && o.vendor === r.vendor && o.amount === r.amount && o.date === r.date);
  if (dup) issues.push({ lvl: 'warn', t: 'Possible duplicate' });
  if (r.currency && r.currency !== S.profile.currency && !(+r.fxRate > 0)) issues.push({ lvl: 'bad', t: `Add ${r.currency} to ${S.profile.currency} rate` });
  return issues;
}
const ready = r => !receiptIssues(r).some(i => i.lvl === 'bad');
/* tax-invoice check (AUD receipts): flags with help text, never a block */
const HP = () => window.HoggyPack;
const taxHtml = (r, n) => HP().taxFlags(r).slice(0, n || 3).map(f => `<div class="check ${f.code === 'no-abn-small' ? 'info' : 'warn'} taxflag" data-testid="tax-flag" data-code="${esc(f.code)}"><span aria-hidden="true">!</span><span>${esc(f.t)}<span class="help">${esc(f.help)}</span></span></div>`).join('');
/* receipt checklist per trip: from the approval request, the trip's saved estimate or the study-leave draft */
function tripEstimate(t) {
  const a = inHosp() ? approvalOf(t) : null, c = ofTrip(t);
  if (a && a.costs) return Object.fromEntries(Object.entries(a.costs).map(([k, v]) => [k, (+v || 0) / 100]));
  return t.estimate || ((S.leave || {})[c && c.id] || {}).est || null;
}
const tripChecklist = t => { const c = ofTrip(t); return HP().checklist({ estimate: tripEstimate(t), kind: c && c.kind === 'course' ? 'course' : 'conference' }, S.receipts.filter(r => r.tripId === t.id), (S.claims[t.id] || {}).waived); };
/* r3 item 3 (backlog 13): before a trip the next step is booking, not "Mark attended" or "Missing". Book flights, then the
   hotel, then a receipt; "Mark attended" from the first day of the event */
const tripOver = t => { const c = ofTrip(t); return !!c && c.end < today(); };
function nextAction(t, c) {
  if (!c || c.start <= today()) return `<button class="btn sm primary" data-act="attend" data-id="${esc(t.id)}">Mark attended</button>`;
  const rs = S.receipts.filter(r => r.tripId === t.id), bk = (t.bookings || []).map(b => String(b.type || '').toLowerCase()), it = typeof tripItems === 'function' ? tripItems(t).filter(i => i.status !== 'cancelled') : [];
  const has = (cat, word, kind) => rs.some(r => r.category === cat) || bk.includes(word) || it.some(i => i.kind === kind);
  const L = links(c);
  if (!has('Flights', 'flight', 'flight')) return `<a class="btn sm primary" target="_blank" rel="noopener noreferrer" href="${esc(L.flights)}">Book flights</a>`;
  if (!has('Accommodation', 'hotel', 'stay')) return `<a class="btn sm primary" target="_blank" rel="noopener noreferrer" href="${esc(L.hotels)}">Book hotel</a>`;
  return `<button class="btn sm primary" data-act="addreceipt">Add receipt</button>`;
}
function checklistHtml(t) {
  const list = tripChecklist(t);
  return `<div class="checklist" data-testid="checklist" data-trip="${esc(t.id)}"><h3>Receipt checklist</h3><ul>${list.map(i => `<li class="ci ${i.status}" data-key="${esc(i.key)}" data-status="${esc(i.status)}"><span class="ci-mark" aria-hidden="true">${i.status === 'ok' ? '✓' : i.status === 'waived' ? '–' : '○'}</span><span class="ci-t"><b>${esc(i.label)}</b> ${i.status === 'ok' ? `<span class="note">${plural(i.receipts, 'receipt')}</span>` : i.status === 'waived' ? `<span class="note">No receipt: ${esc(i.reason)}</span>` : `<span class="note">${tripOver(t) ? 'Missing' : 'To book'}</span>`}</span>${i.status === 'missing' ? `<button class="btn sm ghost" data-act="noreceipt" data-id="${esc(t.id)}" data-v="${esc(i.key)}">Add reason</button>` : i.status === 'waived' ? `<button class="btn sm ghost" data-act="undonoreceipt" data-id="${esc(t.id)}" data-v="${esc(i.key)}">Undo</button>` : ''}<span class="sr-only">${i.status === 'ok' ? 'done' : i.status === 'waived' ? 'no receipt, reason given' : tripOver(t) ? 'missing' : 'to book'}</span></li>`).join('')}</ul></div>`;
}
/* amounts by currency on a claim, so foreign receipts are never added to the home total unconverted */
function currencyHtml(rs) {
  const home = S.profile.currency, by = HP().currencyTotals(rs, homeAmt, home);
  if (!by.some(x => x.currency !== home)) return '';
  return `<div class="pills cur-split" data-testid="currency-split" aria-label="Amounts by currency">${by.map(x => x.currency === home ? `<span class="pill">${esc(money(x.amount, home))}</span>` : `<span class="pill ${x.noRate ? 'b' : ''}">${esc(money(x.amount, x.currency))} ${x.noRate ? '· no rate, not in total' : '→ ' + esc(money(x.converted, home))}</span>`).join('')}</div>`;
}
const currencyLine = rs => { const home = S.profile.currency, by = HP().currencyTotals(rs, homeAmt, home).filter(x => x.currency !== home); return by.length ? 'Foreign-currency receipts: ' + by.map(x => `${money(x.amount, x.currency)} = ${x.noRate ? 'no exchange rate entered, not in the total' : money(x.converted, home) + ' at the rates in the schedule'}`).join('; ') + '.' : ''; };

/* ---------- router / shell ---------- */
/* [label, icon, hidden from the nav]. Five tabs: Home, Discover, Trips, Wallet, You. Courses sit under Discover (Conferences / Courses);
   receipts, claims, CPD and certificates under Wallet; settings and the hospital pages under You */
const ROUTES = { home: ['Home', 'home'], discover: ['Discover', 'search'], trips: ['Trips', 'plane'], wallet: ['Wallet', 'wallet'], settings: ['You', 'user'], courses: ['Courses', 'course', true], receipts: ['Receipts', 'receipt', true], claims: ['Claims', 'claim', true], cpd: ['CPD', 'cpd', true], certs: ['My certificates', 'cert', true], 'list-event': ['List your event', 'plus', true] };
/* five tabs: each one also lights up for the pages that live under it */
const TAB_OF = { courses: 'discover', receipts: 'wallet', claims: 'wallet', cpd: 'wallet', certs: 'wallet', approvals: 'settings', team: 'settings', finance: 'settings' };
const reviewHash = () => { const m = location.hash.match(/^#\/review\/([a-z0-9-]{1,80})$/); return m ? m[1] : null; };
/* #/courses/<courseId>?state=NSW&month=2027-03 */
/* while a conference sheet is open (#/conference/<id>, item 5) the page underneath is still the route */
const curHash = () => SHEET.hash && location.hash === SHEET.hash && SHEET.under ? SHEET.under : location.hash;
const hashParts = () => { const [path, qs] = curHash().replace(/^#\/?/, '').split('?'); return { parts: path.split('/'), q: new URLSearchParams(qs || '') }; };
const knownRoute = () => { const { parts } = hashParts(), r = parts[0] || 'home'; return Object.prototype.hasOwnProperty.call(ROUTES, r) && (parts.length === 1 || (r === 'courses' && parts.length === 2 && /^[a-z0-9-]{1,40}$/.test(parts[1])) || (r === 'settings' && parts.length === 2 && SETTINGS_SECTIONS.includes(parts[1])) || (r === 'trips' && /^[A-Za-z0-9_-]{1,40}$/.test(parts[1] || '') && (parts.length === 2 || (parts.length === 3 && parts[2] === 'plan')))); };
const route = () => { if (reviewHash()) return 'discover'; return knownRoute() ? hashParts().parts[0] || 'home' : 'home'; };
/* share links (#/review/<seriesKey>) open the review form straight away, after sign-in if needed */
function openReviewLink() { const k = reviewHash(); if (!k || !NET.booted) return; if (!startReview(k)) history.replaceState(null, '', '#/discover'); }
function renderNav() {
  renderAcct();
  const cur = route(), tab = TAB_OF[cur] || cur, open = S.receipts.filter(r => r.status === 'captured').length, due = certRows().filter(x => HC.needsAttention(x.st)).length;
  /* hospital pages: in the desktop bar for the roles that use them; on phones they open from You, Your hospital,
     so the tab bar keeps its 5 tabs (You carries the badge and is highlighted while one of them is open) */
  const hb = hospBadge(), hn = HOSP.counts || {};
  const roleLinks = HOSP_ROUTES.filter(([, w]) => hcan(w)).map(([k]) => { const n = k === 'approvals' ? hn.approvals : k === 'finance' ? hn.claims : 0; return `<a href="#/${k}" class="desk" ${k === cur ? 'aria-current="page"' : ''}>${icon(ROUTES[k][1])}<span>${ROUTES[k][0]}</span>${n ? `<span class="badge">${n}</span>` : ''}</a>`; }).join('');
  $('#nav').innerHTML = Object.entries(ROUTES).filter(([, v]) => !v[2]).map(([k, [l, ic]]) => `<a href="#/${k}" ${k === cur ? 'aria-current="page"' : k === tab ? 'class="alt-cur"' : ''}>${icon(ic)}<span>${l}</span>${k === 'wallet' && open + due ? `<span class="badge" title="${open ? plural(open, 'receipt') + ' not yet claimed' : ''}${open && due ? ', ' : ''}${due ? plural(due, 'certificate') + ' due or expired' : ''}">${open + due}</span>` : k === 'settings' && hb ? `<span class="badge mob-only" title="Hospital: ${hb} to look at">${hb}</span>${hn.unread ? `<span class="badge desk-only" title="${hn.unread} unread from your hospital">${hn.unread}</span>` : ''}` : ''}</a>`).join('') + roleLinks;
}
function applyTheme() { const t = S.profile.theme; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); }
/* background refresh (data arrived from the server): keep the scroll position and never wipe a field the user is typing in */
function bgRender() {
  if (route() === 'discover' && $('#results')) { renderNav(); results(); return; }
  const a = document.activeElement; if (a && $('#main').contains(a) && a.matches('input,textarea,select')) { a.addEventListener('blur', () => setTimeout(bgRender, 0), { once: true }); return; }
  const y = window.scrollY; render(); if (window.scrollY !== y) window.scrollTo(0, y);
}
const MOTION = window.HoggyMotion || null;
function render() { applyTheme(); renderNav(); const r = route(); if (DATA.ready && CONFS.length && !haveRest() && !REST.failed && restNeeded()) ensureRest(); /* after a failure only Try again asks again */ document.body.dataset.route = r; { const k = hashParts().parts.join('/'); if (FS.route !== k) { FS.open = false; FS.route = k; if (MODAL.kind === 'filters') MODAL.kind = null; } } document.body.classList.toggle('filters-open', FS.open); $('#main').innerHTML = netBanner() + (!DATA.ready && S.trips.length && !['settings', 'list-event', 'discover', 'courses'].includes(r) ? `<div class="page-head"><div><h1>${r === 'home' ? 'Welcome back' : esc(ROUTES[r][0])}</h1></div></div><div class="grid" aria-busy="true">${skelCards(4)}</div>` : VIEWS[r]()) + appFooter(); (AFTER[r] || (() => { }))(); document.title = r === 'home' ? 'Hoggy · Medical conferences and courses' : `${r === 'settings' ? 'Settings' : ROUTES[r][0]} · Hoggy`; const h1 = $('#main h1'), st = $('#sideTitle'); if (st) st.textContent = r === 'home' || !h1 ? '' : h1.textContent; onScroll(); if (MOTION) MOTION.scan($('#main')); }
/* phones: the large title scrolls away and its name settles, small and centred, in the translucent bar (Apple) */
function onScroll() { const h = $('#main h1'), y = h ? h.getBoundingClientRect().bottom : 0; document.body.classList.toggle('scrolled', window.scrollY > 4 && y < 44); }
{ let raf = 0; window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; onScroll(); }); }, { passive: true }); }
/* the filter sheet (phones): open state survives the re-render a changed filter causes, and resets on a new page */
const FS = { open: false, route: '' };
function filterSheet(on, focus) {
  if (on && !FS.open) pushModal('filters');
  else if (!on && MODAL.kind === 'filters') { MODAL.kind = null; if (history.state && history.state.hoggySheet === 'filters') { MODAL.stale = location.href; history.back(); } }
  FS.open = !!on; document.body.classList.toggle('filters-open', FS.open);
  const b = $('[data-act=filters]'); if (b) b.setAttribute('aria-expanded', String(FS.open));
  if (focus) { const t = FS.open ? $('#fsheet select, #fsheet input') : b; if (t) t.focus({ preventScroll: true }); }
}
/* ---------- connection banner, footer ---------- */
const TROUBLE = 'Can\u2019t connect. Try again shortly.';
function netBanner() {
  if (route() === 'trips' && hashParts().parts[1] && (NET.offline || IT.stale)) return ''; /* the trip page says it itself: "Offline · saved copy" (review r14, decision 2) */
  if (NET.offline) return `<div class="net-banner" role="status"><span>Offline. Changes sync when you\u2019re back.</span></div>`;
  if (NET.trouble) return `<div class="net-banner" role="status"><span>${TROUBLE}</span><button type="button" class="btn sm" data-act="retry">Try again</button></div>`;
  return '';
}
const appFooter = () => `<footer class="app-foot" aria-label="Site"><nav aria-label="Footer"><ul><li><a href="/about">About Hoggy</a></li><li><a href="/privacy">Privacy</a></li><li><a href="/terms">Terms</a></li><li><a href="#/list-event">List your event</a></li></ul></nav><p>Check dates, fees and CPD with the organiser before booking.</p></footer>`;

/* ---------- plates: the generated artwork (lib/art.js) ---------- */
const ART = window.HoggyArt;
const plate = (c, size) => !ART || !c ? '' : c.kind === 'course' ? ART.dial(c.courseId || c.id, dialLabel(c.short || c.name), { size, sub: fmtD(c.start) }) : ART.plate(c, { size, ev: dateEv(c) });
/* a dial's lettering: the short name, else the capitals of a long one ("Advanced Paediatric Life Support" -> "APLS") */
const dialLabel = s => { s = String(s || ''); if (s.length <= 9) return s; const a = s.split(/[\s/-]+/).filter(w => /^[A-Z0-9]/.test(w)).map(w => w[0]).join('').slice(0, 5); return a.length > 1 ? a : s.split(/\s+/)[0].slice(0, 9); };
const coursePlate = (c, size) => ART ? ART.dial(c.id, dialLabel(HC.shortName(c)), { size, sub: (c.countries || []).slice(0, 5).join(' · ') + ((c.countries || []).length > 5 ? ' +' + ((c.countries || []).length - 5) : '') }) : '';
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
/* the one status line a card carries: what Hoggy knows about the dates, and from where */
const evLine = c => { const st = dateEv(c); return st === 'confirmed' ? `<span class="pill g" title="From the organiser's page">Confirmed</span>` : st === 'estimated' ? '<span class="pill w" title="Dates not yet published">Estimate</span>' : '<span class="pill" title="Confirmed earlier; source not yet re-checked">Re-checking</span>'; };
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
/* a ring that fills to pct (0 to 100); the number sits beside it in text */
const dialSvg = (pct, cls = '') => `<svg class="dial ${cls}" viewBox="0 0 120 120" aria-hidden="true"><circle class="dial-k" cx="60" cy="60" r="56"/><circle class="dial-t" cx="60" cy="60" r="46"/><circle class="dial-v" cx="60" cy="60" r="46" pathLength="100" style="--p:${Math.max(0, Math.min(100, pct))}"/></svg>`;
const count = (n, text) => `<span data-count="${Number(n) || 0}">${text == null ? Number(n).toLocaleString('en-AU') : text}</span>`;
/* a swipeable shelf of cards with a ruled heading; nothing at all when it would be empty */
const shelf = (title, items, more = '', id = '', cls = '') => items ? `<section class="shelf-sec${cls ? ' ' + cls : ''}"${id ? ` aria-labelledby="${id}"` : ''}><div class="section"><h2${id ? ` id="${id}"` : ''}>${title}</h2>${more}</div><div class="grid ex shelf">${items}</div></section>` : '';
/* placeholders while the list loads (improve item 3): the same boxes as the cards, so nothing jumps when it arrives */
const skelCards = n => '<div class="card skel" aria-hidden="true"><div class="art"></div><div class="card-body"><i></i><i></i></div></div>'.repeat(n);
const skelShelf = (title, id) => `<section class="shelf-sec" aria-labelledby="${id}" aria-busy="true"><div class="section"><h2 id="${id}">${title}</h2></div><div class="grid ex shelf">${skelCards(6)}</div></section>`;

/* ---------- cards ---------- */
const holPill = c => { if (typeof holHits !== 'function') return ''; const h = holHits(c, 'ANZ'); return h.length ? `<span class="tag" title="${esc(h.map(r => r.name).join(', '))}">School hols: ${esc(h.map(r => r.code).join(' '))}</span>` : ''; };
function card(c, trip, size = 'card') {
  const on = S.saved.includes(c.id), sc = scoreShown(c), n = reviewCount(c);
  return `<article class="card" data-act="open" data-id="${esc(c.id)}" data-ev="${esc(dateEv(c))}">
    <div class="art">${plate(c, size)}<button class="save ${on ? 'on' : ''}" data-act="save" data-id="${esc(c.id)}" aria-label="Save ${esc(c.name)}" aria-pressed="${on}">${icon('heart')}</button></div>
    <div class="card-body"><p class="card-when"><b>${esc(range(c))}</b> · ${esc(c.city)}</p><h3><a class="card-link" href="/conferences/${esc(encodeURIComponent(c.id))}" data-act="open" data-id="${esc(c.id)}">${esc(c.name)}</a></h3><p class="card-spec">${esc(c.specialty)}</p>${trip ? tripLine(trip) : ''}
    <div class="card-meta">${evLine(c)}${c.organiserType === 'commercial' ? '<span class="tag" title="Not a college or society">Commercial</span>' : ''}${c.cpdVerified && c.cpdHours ? `<span class="tag" title="Stated by the organiser">${esc(cpdLabel(c))}</span>` : ''}${sc != null ? `<span class="tag"><span class="stars" aria-hidden="true">★</span> ${sc.toFixed(1)}<span class="sr-only"> out of 5</span></span>` : n ? `<span class="tag">${n} early review${n > 1 ? 's' : ''}</span>` : ''}</div></div></article>`;
}

/* ---------- make a trip of it: what is on around a conference, the day plan, the work and personal split ----------
   lib/experiences.js matches places and dates; lib/trip.js holds the plan and the split; data/experiences/experiences.json
   loads after the first paint (about 290 KB) and everything here renders without it until it arrives. */
const HT = window.HoggyTrip, HX = window.HoggyExperiences;
/* every trip carries a tag (lib/trip.js tripTag: "csanz27"), unique among this user's trips; trips made before tags existed,
   or two devices' trips merged with the same tag, get one here. true when anything changed. */
function ensureTags() {
  const T = window.HoggyTrip; if (!T || !T.tripTag) return false;
  const seen = new Set(); let n = 0;
  for (const t of S.trips) {
    if (T.validTag(t.tag) && !seen.has(t.tag)) { seen.add(t.tag); continue; }
    const c = ofTrip(t); if (!c) continue; /* its conference or course is not loaded yet: tagged on a later save */
    const taken = new Set([...seen, ...S.trips.filter(x => x !== t && T.validTag(x.tag)).map(x => x.tag)]);
    t.tag = T.tripTag(c, taken); seen.add(t.tag); n++;
  }
  return n > 0;
}
const EXP = { list: null, loading: null, cache: new Map() };
function loadExp() {
  if (EXP.list) return Promise.resolve(EXP.list);
  if (!EXP.loading) EXP.loading = fetch('/data/experiences/experiences.json').then(r => r.ok ? r.json() : null).then(d => { EXP.list = d && Array.isArray(d.experiences) ? d.experiences : []; EXP.cache.clear(); return EXP.list; }).catch(() => { EXP.loading = null; return null; });
  return EXP.loading;
}
/* matches for one conference and window, remembered (ranking every conference reuses them) */
/* what is on around a conference: n days either side, or `before` and `after` the trip's own window */
const expFor = (c, n, after = n) => { if (!EXP.list || !HX || !c) return []; const k = c.id + '|' + n + '|' + after; let v = EXP.cache.get(k); if (!v) { v = HX.experiencesFor(c, { before: n, after, experiences: EXP.list }); EXP.cache.set(k, v); } return v; };
const tripSuggest = q => HT && EXP.list ? HT.suggestTrips({ from: today(), limit: 0, ...q }, { conferences: upcoming(), experiences: EXP.list, X: HX, cache: expFor }) : [];
const catIcon = cat => (HT && HT.CATS[cat] || [0, 'flag'])[1];
const sd = s => `${fmtD(s, { weekday: 'short' })} ${fmtD(s, { day: 'numeric', month: 'short' })}`;
/* the dates as the source gives them: "21–25 Apr 2027" for an event, "May to Oct" for a season */
function expWhen(e) {
  const m = e.match || {}, d = m.dates || {};
  if (e.dateType === 'fixed-event') return HT.shortRange(d.start, d.end) + ' ' + d.end.slice(0, 4);
  const len = HC.daysBetween(d.start, d.end);
  if (len >= 359) return 'All year';
  if (HT.singleMonth(e)) return fmtD(d.start, { month: 'long' }) + ', dates to come'; /* r4 item 5 */
  const mo = s => fmtD(s, { month: 'short' });
  return mo(d.start) === mo(d.end) ? 'In ' + fmtD(d.start, { month: 'long' }) : `${mo(d.start)} to ${mo(d.end)}`;
}
const fitText = (m, e, c) => HT.fitLabel(e, c); /* r4 item 5: lib/trip.js says when it is truly during */
/* destination fields (docs/research/destinations.md): organiser type, resort tags, the stated session pattern */
const ORG_LABEL = { commercial: 'Commercial', college: 'College', society: 'Society', university: 'University', hospital: 'Hospital' };
const orgPill = c => c.organiserType ? `<span class="pill ${c.organiserType === 'commercial' ? 'w' : ''}" title="${c.organiserType === 'commercial' ? 'Not a college or society' : 'Organiser'}">${esc(ORG_LABEL[c.organiserType])}</span>` : '';
const TAG_LABEL = { ski: 'Ski resort', beach: 'Beach', 'family-friendly': 'Family-friendly', cruise: 'Cruise' };
const destTags = c => (c.tags || []).filter(t => TAG_LABEL[t]).map(t => `<span class="tag">${icon(t === 'ski' ? 'snow' : t === 'beach' ? 'wave' : 'users', 'ico xs')} ${esc(TAG_LABEL[t])}</span>`).join('');
const schedLine = (c, full) => c.schedule ? `<p class="sched">${icon('clock')}<span><b>${esc(c.schedule.pattern)}</b>${full ? `<span class="note">“${esc(c.schedule.quote)}” · ${srcLink(c.schedule.sourceUrl)}</span>` : ''}</span></p>` : '';
const tripLine = m => typeof m === 'string' ? `<p class="card-trip">${icon('snow', 'ico xs')}<span>${esc(m)}</span></p>` : m && m.length ? `<p class="card-trip">${icon(catIcon(m[0].category), 'ico xs')}<span>${esc(HT.headline(m))}${m.length > 1 ? ` <i>+${m.length - 1}</i>` : ''}</span></p>` : '';
/* the "Make a trip of it" block on a conference (detail sheet, session sheet) */
const TUI = { id: '', days: 2, all: false, pick: false, before: 2, after: 2 };
function tripSection(c) {
  if (!HT || !c) return '';
  if (TUI.id !== c.id) { const tr = S.trips.find(t => t.confId === c.id), tp = tr && tr.plan && HT.normPlan(tr.plan), own = tp && (tp.before !== tp.after || tp.before > 3); Object.assign(TUI, { id: c.id, days: 2, all: false, pick: !!own, before: own ? tp.before : 2, after: own ? tp.after : 2 }); }
  const n = TUI.days, sched = c.kind === 'course' ? schedLine(c, true) : '';
  const head = `<section class="mtrip" id="mtrip" data-id="${esc(c.id)}" aria-labelledby="mtripH"><div class="mt-head"><h3 id="mtripH">Make a trip of it</h3></div>${sched}`;
  if (!EXP.list) { loadExp().then(() => { const s = $('#mtrip'); if (s && s.dataset.id === c.id) s.outerHTML = tripSection(c); }); return head + '<p class="note mt-wait" aria-busy="true">Loading…</p></section>'; }
  const wb = TUI.pick ? TUI.before : n, wa = TUI.pick ? TUI.after : n;
  const list = expFor(c, wb, wa), win = HT.span(c, { before: wb, after: wa }), trip = S.trips.find(t => t.confId === c.id), pinned = new Set(((trip && trip.plan && trip.plan.pins) || []).map(p => p.id));
  const chips = `<div class="chips mt-chips" role="group" aria-label="Extra days">${[0, 1, 2, 3].map(d => `<button type="button" class="chip" aria-pressed="${!TUI.pick && d === n}" data-act="tripdays" data-id="${esc(c.id)}" data-v="${d}">${d ? '+' + plural(d, 'day') : 'Conference only'}</button>`).join('')}<button type="button" class="chip" aria-pressed="${TUI.pick}" data-act="tripdays" data-id="${esc(c.id)}" data-v="pick">Pick dates</button></div>
    ${TUI.pick ? dateRange('mt', c, win, `data-sheet="${esc(c.id)}"`) : ''}
    <p class="mt-win">${wb || wa ? `${esc(sd(win.from))} – ${esc(sd(win.to))}` : `${esc(sd(c.start))}${c.end !== c.start ? ' – ' + esc(sd(c.end)) : ''}`}</p>`;
  /* r4 item 5: what is within reach first; beyond 150 km under "Further out", with a rough drive time */
  const near = list.filter(e => !HT.farOut(e)), far = list.filter(e => HT.farOut(e)), ordered = near.concat(far), shown = TUI.all ? ordered : ordered.slice(0, 4);
  const item = e => { const m = e.match, on = pinned.has(e.id), fit = fitText(m, e, c);
    return `<li class="xp"><span class="xp-ic" aria-hidden="true">${icon(catIcon(e.category))}</span><div class="xp-b"><p class="xp-when"><span>${esc(expWhen(e))}</span>${fit ? `<span class="xp-fit ${fit === 'During conference' ? 'on' : ''}">${esc(fit)}</span>` : ''}</p>
      <h4>${esc(e.title)}</h4><p class="xp-s">${esc(e.summary)}</p>${e.note ? `<p class="xp-note">${esc(e.note)}</p>` : ''}
      <p class="xp-src"><span>${esc(HT.catLabel(e.category))}${m.distanceKm > 40 ? ` · ${esc(Math.round(m.distanceKm / 10) * 10)} km${HT.farOut(e) ? ` · about ${esc(HT.driveHours(m.distanceKm))} h drive` : ''}` : ''}</span> · <a class="u" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(e.sourceUrl))}">${esc(hostOf(e.sourceUrl))}${icon('ext', 'ico xs')}</a></p></div>
      <button type="button" class="btn sm ${on ? '' : 'ghost'} xp-add" data-act="pinexp" data-id="${esc(c.id)}" data-v="${esc(e.id)}" aria-pressed="${on}" aria-label="${on ? 'Remove ' + esc(e.title) + ' from your trip' : 'Add ' + esc(e.title) + ' to your trip'}">${on ? icon('check') + ' In trip' : icon('plus') + ' Add'}</button></li>`; };
  const shNear = shown.filter(e => !HT.farOut(e)), shFar = shown.filter(e => HT.farOut(e));
  const items = shNear.map(item).join('') + (shFar.length ? `</ul><h4 class="mt-far">Further out</h4><ul class="xps">${shFar.map(item).join('')}` : '');
  return head + chips + (list.length ? `<ul class="xps">${items}</ul>${list.length > 4 ? `<button type="button" class="btn sm ghost mt-all" data-act="tripall" data-id="${esc(c.id)}" aria-expanded="${TUI.all}">${TUI.all ? 'Show fewer' : 'See all ' + list.length}</button>` : ''}` : '<p class="mt-empty">Nothing on these dates.</p>')
    + `<p class="note mt-foot">Check dates with each source before booking.</p></section>`;
}
function rerenderTrip(c) { const s = $('#mtrip'); if (s) s.outerHTML = tripSection(c); }
/* a trip for this conference (or course session), made if needed, without leaving the sheet */
function ensureTrip(c) {
  let t = S.trips.find(x => x.confId === c.id); if (t) return t;
  if (c.kind === 'course') { const s = sessionById(c.sessionId); if (!s) return null; const r = HC.planTrip(S.trips, s, courseOf(s.courseId), uid()); if (r.created) { CEV.set(r.trip.confId, r.trip.event); S.trips.push(r.trip); } return S.trips.find(x => x.confId === c.id) || null; }
  t = { id: uid(), confId: c.id, status: 'planned', bookings: [] }; S.trips.push(t); if (!S.saved.includes(c.id)) S.saved.push(c.id); return t;
}
/* pin an experience: widen the trip to reach it, put it on the first day it overlaps (a personal day where possible) */
function pinExp(c, eid) {
  const e = expFor(c, TUI.days).find(x => x.id === eid) || expFor(c, HT.MAX_EXTRA).find(x => x.id === eid); if (!e) return;
  const t = ensureTrip(c); if (!t) return toast('Session no longer listed');
  const p = HT.normPlan(t.plan), i = p.pins.findIndex(x => x.id === eid);
  if (i >= 0) { p.pins.splice(i, 1); t.plan = p; save(); toast('Removed from trip'); return; }
  const w = HT.widenFor(c, p, e), added = (w.before - p.before) + (w.after - p.after); Object.assign(p, w);
  p.pins.push({ id: e.id, day: HT.pinDay(c, p, e), title: e.title, url: e.sourceUrl, category: e.category, when: expWhen(e) }); t.plan = p; save();
  toast(`Added to trip${added ? ` (+${plural(added, 'day')})` : ''}`);
}
/* the claim: a receipt's personal share follows the trip plan unless the doctor typed one (lib/trip.js splitItem) */
const tripOfR = r => r && r.tripId ? S.trips.find(t => t.id === r.tripId) : null;
const splitOf = r => { const t = tripOfR(r), c = t && t.plan && ofTrip(t); return c && HT ? HT.splitItem(c, t.plan, { category: r.category, amount: homeAmt(r), date: r.date, personal: r.personal }) : null; };
const personalOf = r => { const s = splitOf(r); return s ? s.personal : (+r.personal || 0); };
const planned = t => !!(t && t.plan && HT && ofTrip(t) && HT.hasPersonal(ofTrip(t), t.plan));
const tripSpan = t => { const c = ofTrip(t); return t.plan && HT ? HT.span(c, t.plan) : { from: c.start, to: c.end }; };
const DISCLAIM = 'Not tax advice. Employer policies and tax rules vary.';
/* cost lines for the panel: receipts when there are any, otherwise the logged bookings */
function costItems(t) {
  const rs = S.receipts.filter(r => r.tripId === t.id);
  if (rs.length) return { from: 'receipts', items: rs.map(r => ({ id: r.id, label: r.vendor || r.category, category: r.category, amount: homeAmt(r), date: r.date, personal: r.personal })) };
  return { from: 'bookings', items: (t.bookings || []).map(b => ({ id: b.id, label: b.vendor || b.type, category: HT.BOOKING_CAT[b.type] || 'Other', amount: +b.amount || 0, date: '' })) };
}
const DAY_KIND = { work: 'Work', personal: 'Personal', travel: 'Travel' };
/* ---------- trip length (Angus, slice 2): quick chips, exact dates, or the dates of the flights ---------- */
const TPICK = new Set(); /* trips showing the date boxes this session */
/* arrive and leave boxes: native date inputs, from 30 days before the conference to 30 days after */
const dateRange = (pre, c, win, attrs) => `<div class="two tdates" role="group" aria-label="Trip dates">
  <div class="field"><label for="${pre}-a">Arrive</label><input id="${pre}-a" type="date" data-tdate="arrive" ${attrs} value="${esc(win.from)}" min="${esc(HT.addDays(c.start, -HT.MAX_EXTRA))}" max="${esc(c.start)}"><p class="field-hint bad" id="${pre}-a-e" hidden></p></div>
  <div class="field"><label for="${pre}-l">Leave</label><input id="${pre}-l" type="date" data-tdate="leave" ${attrs} value="${esc(win.to)}" min="${esc(c.end || c.start)}" max="${esc(HT.addDays(c.end || c.start, HT.MAX_EXTRA))}"><p class="field-hint bad" id="${pre}-l-e" hidden></p></div></div>`;
function tripDates(t, c, p) {
  const sym = p.before === p.after && p.before <= 3 ? p.before : -1, pick = TPICK.has(t.id) || sym < 0, win = HT.span(c, p);
  const flights = tripItems(t).some(i => i.kind === 'flight' && i.status !== 'cancelled');
  return `<div class="chips mt-chips" role="group" aria-label="Trip length">${[0, 1, 2, 3].map(d => `<button type="button" class="chip" aria-pressed="${!pick && sym === d}" data-act="tdays" data-id="${esc(t.id)}" data-v="${d}">${d ? '+' + plural(d, 'day') : 'Conference only'}</button>`).join('')}<button type="button" class="chip" aria-pressed="${pick}" data-act="tpick" data-id="${esc(t.id)}">Pick dates</button></div>
    ${pick ? dateRange('tp-' + t.id, c, win, `data-trip="${esc(t.id)}"`) : ''}
    ${flights ? `<p><button type="button" class="btn sm" data-act="tmatch" data-id="${esc(t.id)}">${icon('plane')} Match my flights</button></p>` : ''}`;
}
/* a new window for the trip: travel days and pinned items outside it move inside, never lost */
function setWindow(t, before, after) {
  const c = ofTrip(t), p = HT.normPlan(t.plan); p.before = before; p.after = after;
  const sp = HT.span(c, p); p.travel = p.travel.filter(x => x >= sp.from && x <= sp.to); p.pins.forEach(x => { if (x.day < sp.from) x.day = sp.from; if (x.day > sp.to) x.day = sp.to; });
  t.plan = p; OPEN_PLAN.set(t.id, true); save(); render();
}
/* the date boxes: a valid pair sets the window at once; otherwise the message sits under the box */
document.addEventListener('change', e => {
  const el = e.target; if (!el.matches || !el.matches('[data-tdate]') || !HT) return;
  const box = el.closest('.tdates'), a = box.querySelector('[data-tdate=arrive]'), l = box.querySelector('[data-tdate=leave]');
  const tid = el.dataset.trip, cid = el.dataset.sheet, t = tid && S.trips.find(x => x.id === tid), c = t ? ofTrip(t) : byId(cid); if (!c) return;
  const r = HT.planFromDates(c, a.value, l.value);
  box.querySelectorAll('.field-hint.bad').forEach(x => { x.hidden = true; x.textContent = ''; });
  if (r.error) { const m = document.getElementById((r.field === 'arrive' ? a : l).id + '-e'); m.textContent = r.error; m.hidden = false; return; }
  if (t) return setWindow(t, r.before, r.after);
  TUI.pick = true; TUI.before = r.before; TUI.after = r.after;
  const tr = S.trips.find(x => x.confId === c.id); if (tr) { const p = HT.normPlan(tr.plan); p.before = r.before; p.after = r.after; tr.plan = p; save(); }
  rerenderTrip(c);
});
/* the trip builder on a ticket: days before and after, the day plan with pinned experiences, ideas, and the costs split */
function tripPlan(t) {
  const c = ofTrip(t); if (!HT || !c) return '';
  const p = HT.normPlan(t.plan), ds = HT.days(c, p), n = HT.counts(ds), any = p.before || p.after || p.pins.length, st = OPEN_PLAN.get(t.id), open = st == null ? !!any : st;
  const dayRow = d => `<li class="day k-${d.kind}"><div class="day-d"><b>${esc(fmtD(d.date, { weekday: 'short' }))}</b><span>${esc(fmtD(d.date, { day: 'numeric', month: 'short' }))}</span></div>
    <div class="day-b"><p class="day-k"><span class="dk dk-${d.kind}">${DAY_KIND[d.kind]}</span>${d.confDay ? `<span>Conference day ${d.confDay}${c.schedule ? ' · ' + esc(c.schedule.pattern) : ''}</span>` : `<button type="button" class="linkbtn" data-act="ttravel" data-id="${esc(t.id)}" data-v="${esc(d.date)}" aria-pressed="${d.kind === 'travel'}">Travel day</button>`}</p>
    ${d.pins.map(x => `<div class="pin">${icon(catIcon(x.category))}<div class="pin-b"><b>${esc(x.title)}</b><span>${esc(x.when || '')}${d.kind === 'work' ? ' · ' + (c.schedule ? 'free time' : 'evening') : ''}</span></div><div class="pin-acts"><a class="btn sm ghost" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(x.url))}">Website ${icon('ext')}</a><label class="sr-only" for="mv-${esc(t.id)}-${esc(x.id)}">Move ${esc(x.title)} to another day</label><select id="mv-${esc(t.id)}-${esc(x.id)}" class="pin-mv" data-pinmove="${esc(t.id)}" data-v="${esc(x.id)}">${ds.map(o => `<option value="${o.date}" ${o.date === x.day ? 'selected' : ''}>${esc(fmtD(o.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</option>`).join('')}</select></div><button type="button" class="icon-btn" data-act="unpin" data-id="${esc(t.id)}" data-v="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">${icon('x')}</button></div>`).join('')}</div></li>`;
  /* ideas: what is on in the trip's own window (the dates chosen above) that is not pinned */
  const pins = new Set(p.pins.map(x => x.id)), ideas = EXP.list ? expFor(c, p.before, p.after).filter(e => !pins.has(e.id)).slice(0, 3) : [];
  if (!EXP.list) loadExp().then(ok => { if (ok && route() === 'trips') bgRender(); });
  const idea = e => `<li class="idea">${icon(catIcon(e.category))}<div><b>${esc(e.title)}</b><span>${esc([expWhen(e), fitText(e.match, e, c)].filter(Boolean).join(' · '))}</span></div><button type="button" class="btn sm ghost" data-act="pinexp" data-id="${esc(c.id)}" data-v="${esc(e.id)}" data-trip="1">${icon('plus')} Add</button></li>`;
  const sum = `${plural(ds.length, 'day')}: ${n.work} work${n.personal ? ', ' + n.personal + ' personal' : ''}${n.travel ? ', ' + n.travel + ' travel' : ''}`;
  return `<details class="tplan" data-trip="${esc(t.id)}" ${open ? 'open' : ''}><summary><span class="tp-t">Make a trip of it</span><span class="tp-s">${esc(sum)}</span></summary>
    ${tripDates(t, c, p)}
    <ol class="days">${HT.foldDays(ds).map(d => d.run ? `<li class="day-run"><details><summary><b>${plural(d.days.length, 'personal day')}</b><span>${esc(fmtD(d.from, { day: 'numeric', month: 'short' }))} – ${esc(fmtD(d.to, { day: 'numeric', month: 'short' }))}</span></summary><ol class="days">${d.days.map(dayRow).join('')}</ol></details></li>` : dayRow(d)).join('')}</ol>
    ${ideas.length ? `<div class="ideas"><h3>Around ${esc(c.city)}</h3><ul>${ideas.map(idea).join('')}</ul><button type="button" class="linkbtn" data-act="open" data-id="${esc(c.id)}">See all</button></div>` : ''}
    ${costPanel(t)}</details>`;
}
/* "work (most days are work days)": the fare rule as one short line */
const fareShort = (f, n) => `${f.mode === 'apportion' ? 'split by days' : f.mode}${f.auto ? (f.mode === 'work' ? (n.personal ? ' (most days are work days)' : '') : ` (${n.work} of ${n.work + n.personal} work)`) : ''}`;
const OPEN_PLAN = new Map(); /* trip id -> open or closed by the user this session; default: open once the plan has days */
function costPanel(t) {
  const c = ofTrip(t), { from, items } = costItems(t), sp = HT.split(c, t.plan, items), p = HT.normPlan(t.plan), per = planned(t);
  const byCat = {}; sp.lines.forEach(l => { const k = HT.BOOKING_CAT[l.item.category] || l.item.category; const o = byCat[k] || (byCat[k] = { work: 0, personal: 0, rules: new Set() }); o.work += l.work; o.personal += l.personal; if (l.short || l.rule) o.rules.add(l.short || l.rule); });
  const rows = CATS.filter(k => byCat[k]).map(k => `<tr><th scope="row">${esc(k)}${byCat[k].rules.size ? `<span class="rule">${esc(byCat[k].rules.size > 1 ? 'By the day each was spent' : [...byCat[k].rules][0])}</span>` : ''}</th><td>${money(byCat[k].work)}</td><td>${money(byCat[k].personal)}</td></tr>`).join('');
  const fare = sp.fare, fsel = `<label class="fare-sel"><span class="sr-only">Change</span><select data-fares="${esc(t.id)}" aria-label="Count fares as">${[['auto', 'Auto'], ['work', 'Work'], ['apportion', 'Split by days'], ['personal', 'Personal']].map(([v, l]) => `<option value="${v}" ${p.fares === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
  return `<div class="tcost" data-testid="trip-costs"><h3>Costs</h3>
    ${items.length ? `<table class="split"><thead><tr><th scope="col">${from === 'receipts' ? 'Receipts' : 'Bookings'}</th><th scope="col">Work</th><th scope="col">Personal</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">Total</th><td>${money(sp.work)}</td><td>${money(sp.personal)}</td></tr></tfoot></table>` : '<p class="note">No costs yet.</p>'}
    <ul class="rules"><li>Days: ${n0(sp.counts.work)} work · ${n0(sp.counts.personal)} personal${sp.counts.travel ? ' · ' + n0(sp.counts.travel) + ' travel' : ''}</li><li>Fares: ${esc(fareShort(fare, sp.counts))} · ${fsel}</li>${sp.nights.total ? `<li>Nights: ${sp.nights.work} of ${sp.nights.total} work</li>` : ''}</ul>
    ${per ? '<p class="note">Claims include the work column only.</p>' : ''}<p class="note disclaim">${esc(DISCLAIM)}</p></div>`;
}
/* what the claim pack says about the plan: only the work portion is claimed, personal days are listed as excluded */
function tripClaimLines(t) {
  const c = ofTrip(t), sp = HT.split(c, t.plan, []), rs = S.receipts.filter(r => r.tripId === t.id), per = rs.reduce((a, r) => a + personalOf(r), 0);
  const pd = sp.personalDays.map(d => fmtD(d, { weekday: 'short', day: 'numeric', month: 'short' }));
  return [`Work portion only: ${plural(sp.counts.work, 'conference day')} claimed${sp.counts.travel ? ' plus ' + plural(sp.counts.travel, 'travel day') : ''}; ${plural(pd.length, 'personal day')} excluded (${pd.join(', ')}).`,
    `Personal amounts left out of this claim: ${money(per)}. ${sp.fare.text}. ${sp.nights.work} of ${sp.nights.total} nights counted as conference nights.`,
    'Days: ' + sp.days.map(d => `${fmtD(d.date, { weekday: 'short', day: 'numeric', month: 'short' })} ${DAY_KIND[d.kind].toLowerCase()}`).join(', ') + '.',
    DISCLAIM];
}
function tripPackHtml(t) {
  const c = ofTrip(t), sp = HT.split(c, t.plan, []), L = tripClaimLines(t);
  return `<h2>Trip plan</h2><p>${esc(L[0])}</p><table><tr><th>Date</th><th>Day</th><th>In this claim</th></tr>${sp.days.map(d => `<tr><td>${esc(fmtD(d.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}</td><td>${d.confDay ? 'Conference day ' + d.confDay : DAY_KIND[d.kind]}</td><td>${d.kind === 'personal' ? 'Excluded (personal day)' : d.kind === 'travel' ? 'Included (travel day)' : 'Included'}</td></tr>`).join('')}</table><p>${esc(L[1])}</p><p style="color:#555">${esc(DISCLAIM)}</p>`;
}
/* Home and Discover: browse by what you want to do; results are still conferences */
/* the interest row (Airbnb's category bar): a line glyph over a short label; links on Home, toggles on Discover */
const INT_ICON = { ski: 'snow', food: 'glass', festivals: 'flag', sport: 'ball', nature: 'leaf', beach: 'wave', family: 'users' };
const interestRow = (cur, asLinks) => HT ? [{ key: '', label: 'All' }].concat(HT.INTERESTS).map(i => { const ic = `<svg viewBox="0 0 24 24" aria-hidden="true">${I[INT_ICON[i.key] || 'all']}</svg>`;
  return asLinks ? `<a href="#/discover${i.key ? '?do=' + esc(i.key) : ''}">${ic}<span>${esc(i.label)}</span></a>` : `<button type="button" aria-pressed="${cur === i.key}" data-do="${esc(i.key)}">${ic}<span>${esc(i.label)}</span></button>`; }).join('') : '';
/* the "Make a trip of it" shelf: one card per experience, conferences in your field first; narrowed to one interest when given */
function tripShelf(spec, interest) {
  if (!EXP.list) return '';
  const q = interest ? { interests: [interest] } : {};
  let r = tripSuggest(spec ? { ...q, specialty: spec } : q); if (r.length < 4 && spec && !profileKnown()) r = r.concat(tripSuggest(q));
  { const ids = new Set(inScope(r.map(x => x.conference)).map(c => c.id)), rank = new Map(inScope(r.map(x => x.conference)).map((c, i) => [c.id, i])); r = r.filter(x => ids.has(x.conference.id)).sort((a, b) => rank.get(a.conference.id) - rank.get(b.conference.id)); }
  const seen = new Set(), seenC = new Set(), picks = [];
  r = r.filter(x => x.conference.datesConfirmed !== false); /* only meetings with dates the organiser has published */
  for (const x of r) { const k = x.matches[0] && x.matches[0].id; if (!k || seen.has(k) || seenC.has(x.conference.id)) continue; seen.add(k); seenC.add(x.conference.id); picks.push(x); if (picks.length >= 10) break; }
  if (!picks.length) return interest ? tripShelf(spec, '') : '';
  const it = interest && HT.interestOf(interest);
  return shelf('Make a trip of it' + (it ? ': ' + esc(it.label) : ''), picks.map(x => card(x.conference, x.matches, 'tall')).join(''), `<a href="#/discover${it ? '?do=' + esc(it.key) : ''}">Show all</a>`, 'tripH', 'trip-shelf');
}
function fillTripShelf() { const h = $('#tripShelf'); if (!h) return; const spec = h.dataset.spec || ''; const html = tripShelf(spec, 'food'); if (html) { h.outerHTML = html; if (MOTION) MOTION.scan($('#main')); } }

/* ---------- itinerary: the trip page (docs/pm/itinerary-spec.md S1, S2, S4; slice 2) ----------
   Items live on the server (/api/itinerary) for a signed-in doctor, with a saved copy on this device for a bad connection;
   signed out, typed items are kept on this device only and move to the account at the next sign-in. lib/itinerary.js
   orders, zones and connects them; the airport and place tables load only when a trip page opens. Every item field is
   escaped on render. */
const HI = window.HoggyItinerary || null;
const IT = { items: null, at: 0, loading: false, error: false, stale: false, data: null, dataP: null };
const IT_SAVED = 'hoggy.itin.saved.v1', IT_LOCAL = 'hoggy.itin.local.v1';
const itRead = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const itWrite = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const localItems = () => itRead(IT_LOCAL) || [];
/* the airport and place tables (about 50 KB gzipped), once */
function itData() {
  if (IT.data) return Promise.resolve(IT.data);
  if (!IT.dataP) IT.dataP = Promise.all(['data/airports.json', 'data/place-tz.json'].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); })))
    .then(([airports, places]) => { HI.useData({ airports, places }); return (IT.data = true); }).catch(() => { IT.dataP = null; return false; });
  return IT.dataP;
}
/* every item the doctor has (one call; a trip has at most 200), or the saved copy when the server cannot be reached */
async function itLoad(force) {
  if (!NET.user) {
    /* offline before the account could be checked (slice 7): the saved copy, read-only, with anything typed on the device */
    const saved = (NET.offline || NET.meFailed || NET.meSlow) && !NET.online && !NET.booted && itRead(IT_SAVED);
    if (saved && Array.isArray(saved.items)) { IT.items = saved.items.concat(localItems()); IT.error = false; IT.stale = true; return; }
    IT.items = localItems(); IT.error = false; IT.stale = false; return;
  }
  if (IT.loading || (!force && IT.items && Date.now() - IT.at < 30e3)) return;
  IT.loading = true;
  const r = await api('/api/itinerary');
  IT.loading = false;
  if (!r.error && Array.isArray(r.items)) { IT.items = r.items; IT.at = Date.now(); IT.error = false; IT.stale = false; itWrite(IT_SAVED, { uid: NET.user.id, items: r.items, at: IT.at }); return; }
  const saved = itRead(IT_SAVED);
  IT.at = Date.now(); /* try again in 30 s, or on "Try again" */
  if (saved && saved.uid === NET.user.id) { IT.items = saved.items; IT.stale = true; IT.error = false; } else { IT.error = true; }
}
/* typed items made while signed out go to the account once the doctor signs in */
async function itUpload() {
  const loc = localItems(); if (!NET.user || !loc.length) return;
  const left = [];
  for (const it of loc) { const { id, local, version, review, reasons, status, startUtc, endUtc, dedupeKey, created, updated, ...body } = it; const r = await api('/api/itinerary/items', { method: 'POST', body }); if (r.error) left.push(it); }
  itWrite(IT_LOCAL, left); if (loc.length > left.length) { IT.at = 0; toast(plural(loc.length - left.length, 'booking') + ' saved to your account'); }
}
const tripItems = t => (IT.items || []).filter(i => i.tripId === t.id);
const toCheck = t => tripItems(t).filter(i => i.review).length; /* a cancellation waits in review too (slice 5) */
/* the conference as stored, for timeline(): its own row, with a venue the doctor typed on this trip */
const confOfTrip = t => { const c = ofTrip(t); if (!c) return null; const v = t.venue || {}; return { ...c, venue: c.venue || v.name || '', venueAddr: v.addr || '' }; };
const tripZone = t => { const c = confOfTrip(t); const z = c && HI && HI.zoneOf({ city: c.city, country: c.countryCode || c.country, lat: c.lat, lng: c.lng }); return z ? z.tz : null; };

/* ---------- times and labels ---------- */
const MINUS = '−';
const dayHead = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-AU', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
const ampm = hm => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
/* "7:05 am AEDT": the place's own time and zone, never the phone's; "7:05 am local time" when the zone is unknown */
function clock(local, utc, tz) {
  if (!local || local.length < 16) return '';
  const zone = tz && HI ? HI.zoneLabel(tz, utc != null ? utc : Date.parse(local.slice(0, 10) + 'T12:00:00Z')) : 'local time';
  return `${ampm(local.slice(11, 16))} ${zone}`;
}
/* "3:55 pm −1 GMT−10": the day mark sits straight after the time (review r3 note) */
const clockHtml = (local, utc, tz, plus) => { const c = clock(local, utc, tz), k = c.indexOf(' ', c.indexOf(' ') + 1); return k < 0 ? esc(c) + plusDays(plus) : esc(c.slice(0, k)) + plusDays(plus) + ' ' + esc(c.slice(k + 1)); };
const plusDays = n => n ? `<sup class="it-plus" aria-label="${n > 0 ? 'plus' : 'minus'} ${Math.abs(n)} ${Math.abs(n) === 1 ? 'day' : 'days'}">${n > 0 ? '+' : MINUS}${Math.abs(n)}</sup>` : '';
const flightLabel = f => { const m = String(f || '').match(/^([A-Z0-9]{2})(\d+[A-Z]?)$/); return m ? m[1] + ' ' + m[2] : String(f || ''); };
const airportCity = code => { const a = HI && HI.airport(code); return a ? a.city.replace(/\s*\(.*\)$/, '') : ''; };
const placeLabel = p => !p ? '' : p.code ? `${airportCity(p.code) ? airportCity(p.code) + ' ' : ''}${p.code}` : p.name || p.addr || '';
const KIND_LABEL = { flight: 'Flight', stay: 'Stay', event: 'Conference or event', car: 'Hire car', rail: 'Train', bus: 'Bus', ferry: 'Ferry', transfer: 'Transfer', other: 'Other' };
/* what an item is called in one line: "QF 504", "Avis", "Hotel name" */
const itemName = i => i.kind === 'flight' ? flightLabel((i.details || {}).flight) || i.title || 'Flight' : i.kind === 'stay' ? (i.to || {}).name || i.title || 'Stay' : i.title || i.provider || KIND_LABEL[i.kind];
/* "QF 504 · Thu 4 Mar · 7:05 am AEDT": the next leg, for the ticket and Home. Nothing before any item exists. */
function nextUp(t) {
  const now = Date.now(), list = tripItems(t).filter(i => i.status !== 'cancelled' && i.startLocal);
  const timed = list.filter(i => i.startUtc != null && i.startUtc > now).sort((a, b) => a.startUtc - b.startUtc)[0];
  const dated = list.filter(i => i.startLocal.length === 10 && i.startLocal >= today()).sort((a, b) => a.startLocal.localeCompare(b.startLocal))[0];
  const pick = timed && (!dated || timed.startLocal.slice(0, 10) <= dated.startLocal) ? timed : dated;
  if (!pick) return '';
  return [itemName(pick), dayHead(pick.startLocal.slice(0, 10)), pick.startLocal.length > 10 ? clock(pick.startLocal, pick.startUtc, pick.startTz) : pick.kind === 'stay' ? 'Check in' : ''].filter(Boolean).join(' · ');
}

/* ---------- directions (spec 5.5): Apple first on iOS and macOS, Google elsewhere, both always offered ---------- */
const APPLE_FIRST = /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent || '');
function mapLinks(from, to, mode, label) {
  const d = HI && HI.directions(from, to, mode); if (!d) return '';
  const a = `<a class="btn sm" target="_blank" rel="noopener noreferrer" href="${esc(d.apple)}" data-maps="apple">Apple Maps ${icon('ext')}</a>`, g = `<a class="btn sm" target="_blank" rel="noopener noreferrer" href="${esc(d.google)}" data-maps="google">Google Maps ${icon('ext')}</a>`;
  return `<div class="it-maps" role="group" aria-label="${esc(label || 'Directions')}">${APPLE_FIRST ? a + g : g + a}</div>`;
}

/* ---------- the page ---------- */
function tripPage(id, seg) {
  const t = S.trips.find(x => x.id === id), c = t && ofTrip(t);
  if (!t || !c) return `<div class="empty"><h1>Trip not found</h1><p style="margin-top:16px"><a class="btn primary" href="#/trips">Trips</a></p></div>`;
  const head = `<p class="it-back"><a href="#/trips">${icon('back')}<span>Trips</span></a></p>
    <header class="it-head"><div class="it-plate">${plate(c, 'tall')}</div><div><h1>${esc(c.name)}</h1><p class="card-when">${esc(range(c))}</p><p class="card-where">${esc(c.city)}, ${esc(c.country)}</p></div></header>
    <nav class="seg subnav it-seg" aria-label="Trip"><a href="#/trips/${esc(t.id)}" ${seg === 'plan' ? '' : 'aria-current="page"'}>Itinerary</a><a href="#/trips/${esc(t.id)}/plan" ${seg === 'plan' ? 'aria-current="page"' : ''}>Plan &amp; costs</a></nav>`;
  return head + (seg === 'plan' ? `<h2 class="sr-only">Plan &amp; costs</h2><article class="panel ticket it-plan">${planCosts(t, c)}</article>` : itinerary(t, c));
}
function itinerary(t, c) {
  const off = NET.offline || IT.stale, items = tripItems(t), dis = off ? ' disabled' : '';
  const acts = `<div class="row it-acts"><button class="btn primary" data-act="it-add" data-id="${esc(t.id)}"${dis}>${icon('plus')} Add booking</button>${NET.user || IT.stale ? `<button class="btn" data-act="it-share" data-id="${esc(t.id)}"${dis}>${icon('share')} Share</button>` : ''}</div>`;
  if (!IT.items && IT.error) return `<div class="empty"><h2>Can’t load this trip</h2><p style="margin-top:16px"><button class="btn primary" data-act="it-retry">Try again</button></p></div>`;
  if (IT.dataFailed && !IT.data) return `<div class="empty"><h2>Can\u2019t load this trip</h2><p style="margin-top:16px"><button class="btn primary" data-act="it-retry">Try again</button></p></div>`;
  if (!IT.items || !IT.data) return `<p class="note" role="status">Loading</p>`;
  const n = items.filter(i => i.review).length;
  const days = HI.timeline(items, { conf: confOfTrip(t), plan: t.plan || {}, legs: t.legs || {} });
  const addr = fwdAddr();
  const empty = items.length ? '' : `<div class="it-empty"><p><b>No bookings yet</b></p><p><button class="btn primary" data-act="it-add" data-id="${esc(t.id)}"${dis}>Add booking</button></p>${addr && t.tag ? `<div class="copybox"><span style="flex:1">${esc(addr.replace('@', '+' + t.tag + '@'))}</span><button class="icon-btn" data-act="copy" data-v="${esc(addr.replace('@', '+' + t.tag + '@'))}" aria-label="Copy address">${icon('copy')}</button></div>` : ''}</div>`;
  return (off ? `<div class="net-banner it-off" role="status"><span>Offline · saved copy</span></div>` : '') +
    (items.length ? acts : '') + (n ? `<button class="it-banner" data-act="it-review" data-id="${esc(t.id)}">${icon('check')}<span>${n} to check</span></button>` : '') + empty +
    `<ol class="it-tl" aria-label="Itinerary">${days.map(d => `<li class="it-day${d.personal ? ' personal' : ''}" data-date="${esc(d.date)}"><h2 class="it-dh">${esc(dayHead(d.date))}${d.conf ? `<span class="tag">Day ${d.conf.n} of ${d.conf.of}</span>` : ''}${d.personal ? '<span class="tag">Personal</span>' : ''}</h2>
      <ul class="it-rows">${d.rows.map(r => rowHtml(r, t, off)).join('')}</ul></li>`).join('')}</ol>`;
}
/* one row of the timeline (S2 table) */
function rowHtml(r, t, off) {
  if (r.type === 'zone') return `<li class="it-zone" data-role="zone">${icon('clock')}<span>${esc(r.text)}</span></li>`;
  if (r.type === 'connector') {
    const mode = r.mode && r.mode !== 'dismissed' ? MODE_LABEL[r.mode] || r.mode : '';
    const end = (p, l) => p && p.code ? `${airportCity(p.code) || p.code} Airport` : l || placeLabel(p); /* "Brisbane Airport → Hotel name" */
    return `<li class="it-conn" data-role="connector" data-key="${esc(r.key)}"><div class="it-cl"><span>${esc(end(r.from, r.fromLabel))} → ${esc(end(r.to, r.toLabel))}</span>
      <button class="chip sm" data-act="it-mode" data-id="${esc(t.id)}" data-key="${esc(r.key)}"${off ? ' disabled' : ''}>${mode ? esc(mode) : 'Set transport'}</button></div>${mapLinks(r.from, r.to, r.mode, 'Directions from ' + (r.fromLabel || '') + ' to ' + (r.toLabel || ''))}</li>`;
  }
  const i = r.item, d = i.details || {}, cls = ['it-row', 'k-' + i.kind, i.review && i.status !== 'cancelled' ? 'check' : '', i.status === 'cancelled' ? 'cancelled' : '', r.role === 'staying' ? 'thin' : ''].filter(Boolean).join(' ');
  const flag = i.status === 'cancelled' ? '<span class="it-flag x">Cancelled</span>' : i.review ? '<span class="it-flag">Check</span>' : '';
  const meta = a => a.filter(Boolean).map(esc).join(' · ');
  const open = (inner) => i.conference ? `<div class="it-main">${inner}</div>` : `<button class="it-main" data-act="it-open" data-id="${esc(i.id)}" data-trip="${esc(t.id)}">${inner}</button>`;
  let l1 = '', l2 = '', l3 = '', side = '';
  if (r.role === 'leg' && i.kind !== 'transfer' && i.kind !== 'other') {
    const end = i.endLocal && i.endLocal.length > 10 ? `<span class="it-to">${clockHtml(i.endLocal, i.endUtc, i.endTz, r.plus)} ${esc(placeLabel(i.to))}</span>` : `<span class="it-to">${esc(placeLabel(i.to))}</span>`;
    l1 = `<span class="it-from">${esc(clock(i.startLocal, i.startUtc, i.startTz))} ${esc(placeLabel(i.from))}</span><span aria-hidden="true">→</span><span class="sr-only">to</span>${end}`;
    const dur = i.startUtc != null && i.endUtc != null ? HI.duration((i.endUtc - i.startUtc) / 6e4) : '';
    l2 = meta([i.kind === 'flight' ? [i.provider, flightLabel(d.flight)].filter(Boolean).join(' ') : [i.provider, d.service].filter(Boolean).join(' '), dur]);
    l3 = meta([i.providerRef && 'Ref ' + i.providerRef, d.seat && 'Seat ' + d.seat, d.car && 'Car ' + d.car, d.terminal_from && (/^T?\d/.test(d.terminal_from) ? (/^T/.test(d.terminal_from) ? d.terminal_from : 'T' + d.terminal_from) : d.terminal_from)]);
  } else if (r.role === 'checkin') {
    l1 = `<span>${r.time ? esc(clock(r.date + 'T' + r.time, r.utc, r.tz)) + ' · ' : ''}Check in · ${esc(itemName(i))}</span>`;
    l2 = esc((i.to || {}).addr || ''); l3 = meta([r.nights ? plural(r.nights, 'night') : '', i.providerRef && 'Ref ' + i.providerRef]);
    side = !off && HI.placeQuery(i.to) ? `<button class="btn sm" data-act="it-dir" data-id="${esc(i.id)}" data-trip="${esc(t.id)}">${icon('pin')} Directions</button>` : '';
  } else if (r.role === 'staying') {
    l1 = `<span>Staying · ${esc(itemName(i))}</span>`;
  } else if (r.role === 'checkout') {
    l1 = `<span>${r.time ? esc(clock(r.date + 'T' + r.time, r.utc, r.tz)) + ' · ' : ''}Check out · ${esc(itemName(i))}</span>`;
  } else if (r.role === 'confday') {
    const venue = d.venue || (i.to || {}).name || '';
    l1 = `<span>${esc(i.title)}</span>`;
    l2 = venue ? esc([venue, d.venue_addr].filter(Boolean).join(', ')) : i.conference ? `<button class="linkbtn" data-act="it-venue" data-id="${esc(t.id)}"${off ? ' disabled' : ''}>Add venue</button>` : '';
    l3 = r.confDay && (i.conference || d.conf_id === t.confId || r.confDay.of > 1) ? `Day ${r.confDay.n} of ${r.confDay.of}` : ''; /* never "Day 1 of 1" for a typed one-day event */
    const vp = { name: venue, addr: d.venue_addr || '' };
    side = venue && !off ? `<button class="btn sm" data-act="it-dir" data-id="${esc(i.id)}" data-trip="${esc(t.id)}">${icon('pin')} Directions</button>` : ''; void vp;
  } else if (r.role === 'pickup' || r.role === 'return') {
    const p = r.role === 'pickup' ? i.from : i.to;
    l1 = `<span>${esc(clock((r.role === 'pickup' ? i.startLocal : i.endLocal) || '', r.role === 'pickup' ? i.startUtc : i.endUtc, r.tz))} · ${r.role === 'pickup' ? 'Pick up' : 'Return'} · ${esc(i.provider || 'Hire car')}</span>`;
    l2 = esc([d.desk, placeLabel(p), p && p.code ? '' : (p || {}).addr].filter(Boolean).filter((x, k, a) => a.indexOf(x) === k).join(', '));
    l3 = meta([i.providerRef && 'Ref ' + i.providerRef]);
    side = !off && HI.placeQuery(p) ? `<button class="btn sm" data-act="it-dir" data-id="${esc(i.id)}" data-trip="${esc(t.id)}" data-end="${r.role}">${icon('pin')} Directions</button>` : '';
  } else {
    l1 = `<span>${r.time ? esc(clock(i.startLocal, i.startUtc, i.startTz)) + ' · ' : ''}${esc(i.title || KIND_LABEL[i.kind])}</span>`;
    l2 = esc(placeLabel(i.from) || placeLabel(i.to)); l3 = meta([i.providerRef && 'Ref ' + i.providerRef]);
  }
  return `<li class="${cls}" data-role="${esc(r.role)}" data-id="${esc(i.id)}">${open(`<span class="it-l1">${l1}</span>${l2 ? `<span class="it-l2">${l2}</span>` : ''}${l3 ? `<span class="it-l3">${l3}</span>` : ''}`)}${flag}${side ? `<div class="it-side">${side}</div>` : ''}</li>`;
}
const MODE_LABEL = { flight: 'Flight', train: 'Train', car: 'Hire car', taxi: 'Taxi or rideshare', transfer: 'Transfer', bus: 'Bus', ferry: 'Ferry', drive: 'Drive', walk: 'Walk' };

/* ---------- S4: one booking, read and edit ---------- */
const findItem = id => (IT.items || []).find(i => i.id === id) || null;
function srcLabel(i, k) { const s = (i.fieldsSrc || {})[k]; return !s || s.how === 'user' ? 'You' : s.how === 'claude' ? 'Read by Claude' : s.label || (s.how === 'ics' ? 'Calendar file' : 'Email'); }
function itemSheet(id, tripId) {
  const i = findItem(id), t = S.trips.find(x => x.id === tripId); if (!i || !t) return;
  const d = i.details || {}, off = NET.offline || IT.stale, dis = off ? ' disabled' : '';
  const row = (k, v) => v ? `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>` : '';
  const when = (l, u, z) => !l ? '' : l.length === 10 ? fmtD(l, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : `${dayHead(l.slice(0, 10))} · ${clock(l, u, z)}`;
  const fields = {
    flight: [['Flight', flightLabel(d.flight)], ['Airline', i.provider], ['From', placeLabel(i.from)], ['Departs', when(i.startLocal, i.startUtc, i.startTz)], ['To', placeLabel(i.to)], ['Arrives', when(i.endLocal, i.endUtc, i.endTz)], ['Seat', d.seat], ['Terminal', d.terminal_from]],
    stay: [['Property', (i.to || {}).name], ['Address', (i.to || {}).addr], ['Check in', when(i.startLocal)], ['Check out', when(i.endLocal)], ['Nights', HI.nights(i) ? String(HI.nights(i)) : ''], ['Check-in time', d.checkin_time], ['Check-out time', d.checkout_time]],
    event: [['Name', i.title], ['Venue', d.venue], ['Venue address', d.venue_addr], ['Starts', when(i.startLocal)], ['Ends', when(i.endLocal)]],
    car: [['Company', i.provider], ['Pick up', placeLabel(i.from)], ['Pick-up time', when(i.startLocal, i.startUtc, i.startTz)], ['Return', placeLabel(i.to)], ['Return time', when(i.endLocal, i.endUtc, i.endTz)], ['Desk', d.desk]],
  }[i.kind] || [['Name', i.title], ['Operator', i.provider], ['From', placeLabel(i.from)], ['Departs', when(i.startLocal, i.startUtc, i.startTz)], ['To', placeLabel(i.to)], ['Arrives', when(i.endLocal, i.endUtc, i.endTz)], ['Seat', d.seat], ['Note', d.note]];
  const hist = (i.history || []).map(h => Object.entries(h.changed || {}).map(([k, [a, b]]) => `<li>Changed ${esc(fmtD(new Date(h.at).toISOString().slice(0, 10), { day: 'numeric', month: 'short' }))}: ${esc(String(a))} → ${esc(String(b))}</li>`).join('')).join('');
  const others = S.trips.filter(x => x.id !== t.id && ofTrip(x));
  openOverlay(`<div class="sheet it-sheet" role="dialog" aria-modal="true" aria-label="${esc(itemName(i))}"><div class="it-sh">
    <div class="row it-sh-top"><h2>${esc(itemName(i))}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
    ${i.review ? `<p class="it-flag-line"><span class="it-flag">Check</span>${(i.reasons || []).map(esc).join(' · ')}</p>${HI.whyLines(i).map(w => `<p class="it-why">${esc(w)}</p>`).join('')}` : ''}${i.status === 'cancelled' ? '<p class="it-flag-line"><span class="it-flag x">Cancelled</span></p>' : ''}
    <dl class="ledger it-dl">${fields.map(([k, v]) => row(k, v)).join('')}${row('Ref', i.providerRef)}<div><dt>Source</dt><dd>${esc(srcLabel(i, 'startLocal'))}${i.firstSourceId && !i.local ? ` · <a class="u" href="/api/itinerary/sources/${esc(i.firstSourceId)}/file" download>Original</a>` : ''}</dd></div></dl>
    ${hist ? `<h3 class="sub-h">History</h3><ul class="it-hist">${hist}</ul>` : ''}
    <div class="row it-sh-acts">${i.review ? `<button class="btn primary" data-act="it-ok" data-id="${esc(i.id)}" data-trip="${esc(t.id)}"${dis}>Looks right</button>` : ''}<button class="btn${i.review ? '' : ' primary'}" data-act="it-edit" data-id="${esc(i.id)}" data-trip="${esc(t.id)}"${dis}>Edit</button>${i.kind !== 'flight' && (HI.placeQuery(i.to) || HI.placeQuery(i.from)) ? `<button class="btn" data-act="it-dir" data-id="${esc(i.id)}" data-trip="${esc(t.id)}">${icon('pin')} Directions</button>` : ''}</div>
    ${!i.local ? `<div class="field it-move"><label for="itMove">Move to another trip</label><div class="row"><select id="itMove"${dis}><option value="">Choose a trip</option>${others.map(x => `<option value="${esc(x.id)}">${esc(ofTrip(x).name)}</option>`).join('')}<option value="-">No trip</option></select><button class="btn sm" data-act="it-move" data-id="${esc(i.id)}" data-trip="${esc(t.id)}"${dis}>Move</button></div></div>
    <label class="it-hide"><input type="checkbox" data-act="it-hide" data-id="${esc(i.id)}" data-trip="${esc(t.id)}" ${i.hideShared ? 'checked' : ''}${dis}> Hide from shared link</label>` : ''}
    <p><button class="btn danger" data-act="it-rm" data-id="${esc(i.id)}" data-trip="${esc(t.id)}"${dis}>Remove</button></p></div></div>`);
}
/* Directions sheet (flow 6): to the stay, the venue or the hire car desk, from each place Hoggy knows, or from here */
function dirSheet(id, tripId, end) {
  const t = S.trips.find(x => x.id === tripId); if (!t) return;
  const items = tripItems(t), i = findItem(id) || (id && id.startsWith('conf:') ? null : null), conf = confOfTrip(t);
  let to = null, name = '';
  if (i && i.kind === 'stay') { to = { ...i.to, name: (i.to || {}).name || i.title }; name = to.name; }
  else if (i && i.kind === 'event') { const d = i.details || {}; to = { name: d.venue || (i.to || {}).name, addr: d.venue_addr || (i.to || {}).addr }; name = to.name || to.addr; }
  else if (i && i.kind === 'car') { to = end === 'return' ? i.to : i.from; name = placeLabel(to); }
  else if (i) { to = HI.placeQuery(i.to) ? i.to : i.from; name = placeLabel(to); }
  else if (conf && (conf.venue || conf.venueAddr)) { to = { name: conf.venue, addr: conf.venueAddr }; name = conf.venue || conf.venueAddr; }
  if (!to || !HI.placeQuery(to)) return;
  const froms = [];
  const arr = items.filter(x => x.kind === 'flight' && x.status !== 'cancelled' && x.to && x.to.code && (!i || !i.startLocal || x.endLocal && x.endLocal.slice(0, 10) <= (i.startLocal || '').slice(0, 10))).sort((a, b) => String(b.endLocal).localeCompare(String(a.endLocal)))[0];
  if (arr && arr.to.code !== (to.code || '')) froms.push([`From ${airportCity(arr.to.code) || arr.to.code} Airport`, arr.to]);
  if (conf && (conf.venue || conf.venueAddr) && !(i && i.kind === 'event')) froms.push(['From the venue', { name: conf.venue, addr: conf.venueAddr }]);
  const stay = items.find(x => x.kind === 'stay' && x.status !== 'cancelled' && x.id !== (i && i.id));
  if (stay && (!i || i.kind !== 'stay')) froms.push([`From ${(stay.to || {}).name || stay.title}`, { ...stay.to, name: (stay.to || {}).name || stay.title }]);
  froms.push(['From here', null]);
  openOverlay(`<div class="sheet center it-dirs" role="dialog" aria-modal="true" aria-label="Directions to ${esc(name)}"><div>
    <div class="row" style="justify-content:space-between;margin-bottom:8px"><h2>Directions</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
    <p class="note" style="margin:0 0 12px">To ${esc(name)}</p>
    <ul class="it-dlist">${froms.map(([label, from]) => { const l = mapLinks(from, to, null, label); return l ? `<li><span>${esc(label)}</span>${l}</li>` : ''; }).join('')}</ul></div></div>`, true);
}

/* the zone a timed field will get, as the form fills: { tz, label } or null */
const zoneHint = (p, cc) => { if (!HI || !p) return null; const z = HI.zoneOf({ ...p, country: p.code ? undefined : cc || undefined }); return z ? z.tz : null; };
const PICK_ZONES = ['Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Adelaide', 'Australia/Darwin', 'Australia/Perth', 'Australia/Hobart', 'Pacific/Auckland', 'Asia/Singapore', 'Europe/London', 'America/Los_Angeles'];
const zoneName = tz => tz.split('/').pop().replace(/_/g, ' ');
/* the kinds a doctor types, in the order they are picked */
const ADD_KINDS = ['flight', 'stay', 'car', 'event', 'rail', 'bus', 'ferry', 'transfer', 'other'];
function kindPicker(tripId) {
  openOverlay(`<div class="sheet center" role="dialog" aria-modal="true" aria-label="Add booking"><div>
    <div class="row" style="justify-content:space-between;margin-bottom:14px"><h2>Add booking</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
    <div class="it-kinds">${ADD_KINDS.map(k => `<button class="btn" data-act="it-kind" data-k="${k}" data-trip="${esc(tripId)}">${esc(KIND_LABEL[k])}</button>`).join('')}</div></div></div>`, true);
}
/* S4 edit view: one form per kind. Times are local date and time plus the place; the zone is worked out from the airport,
   station or address and shown next to the time. Places without an airport code carry a country (the conference's by
   default), and when no zone can be worked out the doctor picks one there and then (review r1b, 3.1 and 3.2). */
function editSheet(tripId, kind, item) {
  const t = S.trips.find(x => x.id === tripId), c = t && ofTrip(t); if (!t) return;
  const i = item || { kind, from: {}, to: {}, details: {} }, d = i.details || {}, k = i.kind;
  const cc = (i.to || {}).country || (i.from || {}).country || (c && c.countryCode) || '';
  const inp = (id, label, v, type = 'text', extra = '') => field(id, label, `<input id="${id}" name="${id}" type="${type}" value="${esc(v || '')}" aria-describedby="${id}-e" ${extra}><p class="field-hint bad" id="${id}-e" hidden></p>`);
  /* the zone picker: the short list, then "Not listed"; an edit opens with the zone stored on the item (review r3 fixes 3, 4) */
  const picker = (zid, stored) => `<div class="it-pick" id="${zid}-p" hidden><label for="${zid}-s">Pick a time zone</label><select id="${zid}-s" data-stored="${esc(stored || '')}" aria-describedby="f_form-e"><option value="">Pick a time zone</option></select></div>`;
  const timed = (id, label, v, zid) => `<div class="field"><label for="${id}">${label}</label><div class="it-time"><input id="${id}" name="${id}" type="datetime-local" value="${esc(v || '')}" aria-describedby="${id}-e ${zid}"><span class="it-z" id="${zid}" aria-live="polite"></span></div>${picker(zid, item && ((zid === 'z_end' ? i.endTz : i.startTz) || ((zid === 'z_end' ? placeIn(i.to) : placeIn(i.from)) ? 'none' : '')))}<p class="field-hint bad" id="${id}-e" hidden></p></div>`;
  const dated = (id, label, v) => inp(id, label, v, 'date');
  const ccSel = `<div class="field"><label for="f_cc">Country</label><select id="f_cc" name="f_cc">${[[c && c.countryCode, c && c.country], ['AU', 'Australia'], ['NZ', 'New Zealand'], ['GB', 'United Kingdom'], ['US', 'United States'], ['SG', 'Singapore'], ['', 'Other']].filter((x, n, a) => x[0] !== undefined && a.findIndex(y => y[0] === x[0]) === n && (x[0] || n === a.length - 1)).map(([v, l]) => `<option value="${esc(v || '')}" ${v === cc ? 'selected' : ''}>${esc(l || v)}</option>`).join('')}</select></div>`;
  const ap = 'autocomplete="off" list="itAir" maxlength="40"';
  const forms = {
    flight: `<div class="two">${inp('f_flight', 'Flight number', d.flight, 'text', 'maxlength="8" placeholder="QF 504" autocapitalize="characters"')}${inp('f_provider', 'Airline', i.provider, 'text', 'maxlength="60"')}</div>
      <div class="two">${inp('f_from', 'From', (i.from || {}).code, 'text', ap + ' placeholder="SYD or Sydney"')}${inp('f_to', 'To', (i.to || {}).code, 'text', ap + ' placeholder="BNE or Brisbane"')}</div>
      ${timed('f_start', 'Departs', i.startLocal, 'z_start')}${timed('f_end', 'Arrives', i.endLocal, 'z_end')}
      <div class="two">${inp('f_ref', 'Booking ref', i.providerRef, 'text', 'maxlength="20" autocapitalize="characters"')}${inp('f_seat', 'Seat', d.seat, 'text', 'maxlength="6"')}</div>`,
    stay: `${inp('f_name', 'Property', (i.to || {}).name || i.title, 'text', 'maxlength="120"')}${inp('f_addr', 'Address', (i.to || {}).addr, 'text', 'maxlength="200"')}${ccSel}
      <div class="it-zline"><span class="it-z" id="z_stay" aria-live="polite"></span></div>${picker('z_stay', item && (i.startTz || (placeIn(i.to) ? 'none' : '')))}
      <div class="two">${dated('f_sd', 'Check in', i.startLocal)}${dated('f_ed', 'Check out', i.endLocal)}</div>
      <div class="two">${inp('f_ci', 'Check-in time', d.checkin_time, 'time')}${inp('f_co', 'Check-out time', d.checkout_time, 'time')}</div>${inp('f_ref', 'Booking ref', i.providerRef, 'text', 'maxlength="20"')}`,
    event: `${inp('f_title', 'Name', i.title, 'text', 'maxlength="120"')}<div class="two">${inp('f_venue', 'Venue', d.venue, 'text', 'maxlength="120"')}${inp('f_vaddr', 'Venue address', d.venue_addr, 'text', 'maxlength="120"')}</div>${ccSel}
      <div class="two">${dated('f_sd', 'Starts', i.startLocal)}${dated('f_ed', 'Ends', i.endLocal)}</div>${inp('f_ref', 'Registration ref', d.reg_ref, 'text', 'maxlength="20"')}`,
    car: `${inp('f_provider', 'Company', i.provider, 'text', 'maxlength="60"')}${ccSel}
      <div class="two">${inp('f_from', 'Pick up (airport code or place)', placeIn(i.from), 'text', ap)}${inp('f_to', 'Return (airport code or place)', placeIn(i.to), 'text', ap)}</div>
      ${timed('f_start', 'Pick-up time', i.startLocal, 'z_start')}${timed('f_end', 'Return time', i.endLocal, 'z_end')}${inp('f_ref', 'Booking ref', i.providerRef, 'text', 'maxlength="20"')}`,
    rail: '', bus: '', ferry: '',
    transfer: `${inp('f_title', 'What', i.title, 'text', 'maxlength="120"')}${inp('f_from', 'Place', placeIn(i.from), 'text', 'maxlength="120"')}${ccSel}${timed('f_start', 'Time', i.startLocal, 'z_start')}${inp('f_note', 'Note', d.note, 'text', 'maxlength="200"')}`
  };
  forms.other = forms.transfer;
  forms.rail = forms.bus = forms.ferry = `${inp('f_provider', 'Operator', i.provider, 'text', 'maxlength="60"')}${ccSel}<div class="two">${inp('f_from', 'From', placeIn(i.from), 'text', 'maxlength="120"')}${inp('f_to', 'To', placeIn(i.to), 'text', 'maxlength="120"')}</div>
      ${timed('f_start', 'Departs', i.startLocal, 'z_start')}${timed('f_end', 'Arrives', i.endLocal, 'z_end')}<div class="two">${inp('f_ref', 'Booking ref', i.providerRef, 'text', 'maxlength="20"')}${inp('f_seat', 'Seat', d.seat, 'text', 'maxlength="10"')}</div>`;
  openOverlay(`<div class="sheet it-sheet" role="dialog" aria-modal="true" aria-label="${item ? 'Edit' : 'Add'} ${esc(KIND_LABEL[k].toLowerCase())}"><form id="itf" class="it-sh" novalidate data-kind="${k}" data-trip="${esc(tripId)}" data-id="${esc(item ? item.id : '')}">
    <div class="row it-sh-top"><h2>${item ? 'Edit' : 'Add'} ${esc(KIND_LABEL[k].toLowerCase())}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
    ${forms[k]}<datalist id="itAir"></datalist><p class="field-hint bad" id="f_form-e" role="alert" hidden></p>
    <div class="row it-sh-acts"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-act="close">Cancel</button></div></form></div>`);
  const f = $('#itf'); f.addEventListener('input', () => itForm(f, false));
  /* leaving a From or To box with a town that has exactly one airport fills its code (review r3b C) */
  for (const id of ['f_from', 'f_to']) { const el = f.querySelector('#' + id); if (el && k === 'flight') el.addEventListener('blur', () => { const raw = el.value.trim(); if (!raw || (/^[A-Za-z]{3}$/.test(raw) && HI.airport(raw))) return; const hits = HI.searchAirports(raw, 2); if (hits.length === 1) { el.value = hits[0].iata; itForm(f, false); } }); } f.addEventListener('change', () => itForm(f, false)); f.addEventListener('submit', e => { e.preventDefault(); itSave(f); });
  itForm(f, false);
}
const placeIn = p => !p ? '' : p.code || [p.name, p.addr].filter(Boolean).join(', ');
/* a place typed in one box: an airport code it knows, else a name ("Brisbane Central", "Avis, 1 Ann St, Brisbane") */
function placeFrom(v, cc) {
  const s = String(v || '').trim(); if (!s) return {};
  if (/^[A-Za-z]{3}$/.test(s) && HI.airport(s)) return { code: s.toUpperCase() };
  const [name, ...rest] = s.split(','); return { name: name.trim(), ...(rest.length ? { addr: rest.join(',').trim() } : {}), ...(cc ? { country: cc } : {}) };
}
/* the form -> an item for lib/itinerary.js and the API */
function itInput(f) {
  const v = id => (f.querySelector('#' + id) || {}).value || '', k = f.dataset.kind, cc = v('f_cc');
  const pick = id => { const z = v(id + '-s'); return z && z !== 'none' ? z : undefined; }; /* "Not listed": saved with no zone */
  if (k === 'flight') return { kind: k, provider: v('f_provider'), providerRef: v('f_ref'), details: { flight: v('f_flight'), seat: v('f_seat') }, from: { code: v('f_from').trim() }, to: { code: v('f_to').trim() }, startLocal: v('f_start'), endLocal: v('f_end'), startTz: pick('z_start'), endTz: pick('z_end') };
  if (k === 'stay') { const to = { name: v('f_name'), addr: v('f_addr'), country: cc || undefined }; return { kind: k, title: v('f_name'), to, providerRef: v('f_ref'), startLocal: v('f_sd'), endLocal: v('f_ed'), details: { checkin_time: v('f_ci'), checkout_time: v('f_co') }, startTz: pick('z_stay'), endTz: pick('z_stay') }; }
  if (k === 'event') return { kind: k, title: v('f_title'), to: { name: v('f_venue'), addr: v('f_vaddr'), country: cc || undefined }, startLocal: v('f_sd'), endLocal: v('f_ed'), details: { venue: v('f_venue'), venue_addr: v('f_vaddr'), reg_ref: v('f_ref') } };
  if (k === 'car') return { kind: k, provider: v('f_provider'), providerRef: v('f_ref'), from: placeFrom(v('f_from'), cc), to: placeFrom(v('f_to'), cc), startLocal: v('f_start'), endLocal: v('f_end'), startTz: pick('z_start'), endTz: pick('z_end') };
  if (k === 'transfer' || k === 'other') return { kind: k, title: v('f_title'), from: placeFrom(v('f_from'), cc), startLocal: v('f_start'), details: { note: v('f_note') }, startTz: pick('z_start') };
  return { kind: k, provider: v('f_provider'), providerRef: v('f_ref'), from: placeFrom(v('f_from'), cc), to: placeFrom(v('f_to'), cc), startLocal: v('f_start'), endLocal: v('f_end'), details: { seat: v('f_seat') }, startTz: pick('z_start'), endTz: pick('z_end') };
}
/* the form's field ids for each item field, for messages under the right box */
const FIELD_OF = { kind: 'f_form', title: { stay: 'f_name', default: 'f_title' }, flight: 'f_flight', from: 'f_from', to: 'f_to', startLocal: { stay: 'f_sd', event: 'f_sd', default: 'f_start' }, endLocal: { stay: 'f_ed', event: 'f_ed', default: 'f_end' }, critical: 'f_form' };
const fieldOf = (key, k) => { const x = FIELD_OF[key]; return !x ? 'f_form' : typeof x === 'string' ? x : x[k] || x.default; };
/* live: zones beside the times, the zone picker when none can be worked out, and the messages under each field.
   On submit (final) a message blocks the save until it is fixed. true when the form can be saved. */
function itForm(f, final) {
  const k = f.dataset.kind, t = S.trips.find(x => x.id === f.dataset.trip), input = itInput(f), tz0 = t ? tripZone(t) : null;
  const v = HI.validate(input, { now: Date.now(), typed: true });
  f.querySelectorAll('.field-hint.bad').forEach(p => { p.hidden = true; p.textContent = ''; });
  f.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
  /* a message under its box; the box is marked invalid and points at it (aria-describedby is set in the markup) */
  const say = (key, msg) => { const id = fieldOf(key, k), p = f.querySelector('#' + id + '-e') || $('#f_form-e'); if (p && !p.textContent) { p.textContent = msg; p.hidden = false; const el = f.querySelector('#' + id); if (el) el.setAttribute('aria-invalid', 'true'); } };
  /* zones: shown beside the time; a picker the moment a place is filled and no zone comes of it */
  let needPick = false;
  const zone = (zid, p, local, utcKey) => {
    const out = f.querySelector('#' + zid), box = f.querySelector('#' + zid + '-p'), sel = f.querySelector('#' + zid + '-s'); if (!out) return;
    const placed = p && (p.code || p.name || p.addr), derived = placed ? zoneHint(p, input.to && input.to.country) : null, chosen = sel && sel.value;
    const tz = derived || chosen || null;
    out.textContent = tz && local ? HI.zoneLabel(tz, v.item && v.item[utcKey] != null ? v.item[utcKey] : Date.parse((local.slice(0, 10) || today()) + 'T12:00:00Z')) : derived ? zoneName(derived) : '';
    const ask = !derived && (placed || (k === 'transfer' || k === 'other')) && !(p && p.code && !HI.airport(p.code));
    if (box) {
      box.hidden = !ask;
      if (ask && sel.options.length <= 1) {
        const stored = sel.dataset.stored, list = [tz0, stored, ...PICK_ZONES].filter((z, n, a) => z && z !== 'none' && a.indexOf(z) === n); /* "none": Not listed, kept as chosen (review r3b A) */
        sel.insertAdjacentHTML('beforeend', list.map(z => `<option value="${esc(z)}">${esc(zoneName(z))}</option>`).join('') + '<option value="none">Not listed</option>');
        if (stored && !sel.value) sel.value = stored;
      }
      if (ask && !sel.value) { needPick = zid; if (final) sel.setAttribute('aria-invalid', 'true'); }
    }
  };
  if (k === 'stay') zone('z_stay', input.to, input.startLocal, 'startUtc');
  else if (k !== 'event') { zone('z_start', input.from, input.startLocal, 'startUtc'); zone('z_end', input.to, input.endLocal, 'endUtc'); }
  for (const [key, msg] of Object.entries(v.errors)) say(key, msg);
  /* a flight's From and To: a code Hoggy knows, else a choice from the list (review r3 fix 5) */
  let airportBad = null;
  if (k === 'flight') for (const id of ['f_from', 'f_to']) {
    const raw = f.querySelector('#' + id).value.trim(); if (!raw || (/^[A-Za-z]{3}$/.test(raw) && HI.airport(raw))) continue;
    const key = id === 'f_from' ? 'from' : 'to', hits = /^[A-Za-z]{3}$/.test(raw) ? [] : HI.searchAirports(raw, 3);
    const msg = !hits.length ? HI.MSG.unknownAirport : 'Choose an airport: ' + hits.map(a => a.iata).join(', '); /* names the matches (review r3b C) */
    say(key, msg); if (msg !== HI.MSG.unknownAirport || !/^[A-Za-z]{3}$/.test(raw)) airportBad = airportBad || id;
  }
  for (const [key, msg] of Object.entries(v.problems)) if (key !== 'critical' && msg !== HI.MSG.noZone) say(key, msg);
  if (!final) return !Object.keys(v.errors).length;
  if (airportBad) { f.querySelector('#' + airportBad).focus(); return false; }
  if (needPick) { const s = f.querySelector('#' + needPick + '-s'); s.focus(); say('form', 'Pick a time zone'); s.setAttribute('aria-invalid', 'true'); return false; }
  if (Object.keys(v.errors).length) { const first = f.querySelector('#' + fieldOf(Object.keys(v.errors)[0], k)); if (first) first.focus(); return false; }
  return true;
}
async function itSave(f) {
  if (!itForm(f, true)) return;
  const t = S.trips.find(x => x.id === f.dataset.trip), id = f.dataset.id, input = { ...itInput(f), tripId: t.id }, btn = f.querySelector('[type=submit]');
  btn.disabled = true;
  try {
    if (!NET.user) { /* signed out: kept on this device */
      const v = HI.validate(input, { now: Date.now(), typed: true }); const loc = localItems().filter(x => x.id !== id);
      loc.push({ ...v.item, id: id || 'L' + uid() + uid(), tripId: t.id, local: true, status: 'active', review: v.review ? 1 : 0, reasons: v.review ? ['Check details'] : [], fieldsSrc: {}, version: 1, details: v.item.details });
      itWrite(IT_LOCAL, loc); IT.items = loc; closeOverlay(); toast('Added · ' + itemName(v.item)); render(); return;
    }
    const cur = id && findItem(id);
    const r = id ? await api('/api/itinerary/items/' + id, { method: 'PATCH', body: { version: cur.version, set: input } }) : await api('/api/itinerary/items', { method: 'POST', body: input });
    if (r.status === 409 && r.item) { IT.items = IT.items.map(x => x.id === r.item.id ? r.item : x); toast('Changed on another device. Check it and save again'); closeOverlay(); render(); return; }
    if (r.error) { const p = $('#f_form-e'); if (r.fields) for (const [key, msg] of Object.entries(r.fields)) { const e = f.querySelector('#' + fieldOf(key, f.dataset.kind) + '-e'); if (e) { e.textContent = msg; e.hidden = false; } } else if (p) { p.textContent = r.error === 'offline' ? 'Offline' : r.error; p.hidden = false; } return; }
    IT.items = (IT.items || []).filter(x => x.id !== r.item.id).concat(r.item); IT.at = Date.now(); itWrite(IT_SAVED, { uid: NET.user.id, items: IT.items, at: IT.at });
    closeOverlay(); toast((id ? 'Saved · ' : 'Added · ') + itemName(r.item)); render();
  } finally { btn.disabled = false; }
}
/* the airport list under a code box, from the table already loaded */
document.addEventListener('input', e => {
  const el = e.target; if (!el.matches || !el.matches('#itf input[list=itAir]') || !HI) return;
  const q = el.value.trim().toLowerCase(), dl = $('#itAir'); if (!dl || q.length < 2) return;
  dl.innerHTML = HI.searchAirports(q, 8).map(a => `<option value="${esc(a.iata)}">${esc(a.city)} · ${esc(a.name)}</option>`).join('');
});
/* a PATCH with the item's version; the page's copy follows the answer */
async function itPatch(iid, body) {
  const cur = findItem(iid); if (!cur) return {};
  const r = await api('/api/itinerary/items/' + iid, { method: 'PATCH', body: { version: cur.version, ...body } });
  if (r.item) { IT.items = IT.items.map(x => x.id === iid ? r.item : x); if (NET.user) itWrite(IT_SAVED, { uid: NET.user.id, items: IT.items, at: Date.now() }); }
  else toast(r.error === 'offline' ? 'Offline' : r.status === 409 ? 'Changed on another device' : r.error || 'Not saved');
  return r;
}
async function itRemove(iid) {
  const r = await api('/api/itinerary/items/' + iid, { method: 'DELETE' });
  if (r.error && r.status !== 404) { toast(r.error === 'offline' ? 'Offline' : 'Not removed'); return false; }
  IT.items = (IT.items || []).filter(x => x.id !== iid); if (NET.user) itWrite(IT_SAVED, { uid: NET.user.id, items: IT.items, at: Date.now() }); return true;
}
/* The Add sheet (S3) and Needs review (S5) live in itin-doors.js, loaded the first time they open (first-load budget).
   window.HoggyApp is the small bridge it works through. */
window.HoggyApp = { confOf: t => confOfTrip(t), esc, icon, $, openOverlay, closeOverlay, toast, render: () => render(), api, fwdAddr, itemName, dayHead, clock, flightLabel, placeLabel,
  whyLines: i => HI.whyLines(i), signedIn: () => !!NET.user, trip: id => S.trips.find(t => t.id === id) || null, currentTrip: () => (route() === 'trips' && hashParts().parts[1]) || null,
  trips: () => S.trips.filter(t => ofTrip(t)).map(t => ({ id: t.id, name: ofTrip(t).name })), items: () => IT.items || [], item: findItem, patch: itPatch, remove: itRemove,
  mergeItems: list => { IT.items = (IT.items || []).filter(x => !list.some(y => y.id === x.id)).concat(list); if (NET.user) itWrite(IT_SAVED, { uid: NET.user.id, items: IT.items, at: Date.now() }); },
  typeIn: async tid => { await itData(); kindPicker(tid); },
  edit: async (iid, tid) => { await itData(); const i = findItem(iid), t = S.trips.find(x => x.id === (tid || (i && i.tripId))) || S.trips[0]; if (i && t) editSheet(t.id, i.kind, i); } };
let DOORS = null;
/* the share sheet and the shared-links list (slice 6), loaded on demand like the doors */
let SHAREM = null; const shareMod = () => SHAREM || (SHAREM = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'itin-share.js'; s.onload = () => window.HoggyShare ? res(window.HoggyShare) : rej(new Error('share')); s.onerror = () => { SHAREM = null; rej(new Error('share')); }; document.head.appendChild(s); }));
const doors = () => DOORS || (DOORS = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'itin-doors.js'; s.onload = () => window.HoggyDoors ? res(window.HoggyDoors) : rej(new Error('doors')); s.onerror = () => { DOORS = null; rej(new Error('doors')); }; document.head.appendChild(s); }));
/* the actions on the page and its sheets */
async function itAct(a, el) {
  const id = el.dataset.id, tid = el.dataset.trip;
  if (a.startsWith('it-share')) { try { return await (await shareMod()).act(a, el); } catch (e) { toast('Can\u2019t connect'); return true; } }
  if (a.startsWith('it-rv-') || a.startsWith('it-sender-') || a === 'it-read' || a === 'it-type') { try { return await (await doors()).act(a, el); } catch (e) { toast('Can\u2019t connect'); return true; } }
  if (a === 'it-unfiled') { try { await itData(); (await doors()).reviewSheet(null); } catch (e) { toast('Can\u2019t connect'); } return true; }
  const patch = async (iid, body) => { const cur = findItem(iid); const r = await api('/api/itinerary/items/' + iid, { method: 'PATCH', body: { version: cur.version, ...body } }); if (r.item) { IT.items = IT.items.map(x => x.id === iid ? r.item : x); itWrite(IT_SAVED, { uid: NET.user.id, items: IT.items, at: Date.now() }); } else toast(r.error === 'offline' ? 'Offline' : r.status === 409 ? 'Changed on another device' : r.error || 'Not saved'); return r; };
  if (a === 'it-retry') { IT.error = false; IT.dataFailed = false; render(); await Promise.all([itLoad(true), itData()]); render(); return true; }
  if (a === 'it-add') { await itData(); try { (await doors()).addSheet(id); } catch (e) { kindPicker(id); } return true; }
  if (a === 'it-kind') { await itData(); editSheet(tid, el.dataset.k, null); return true; }
  if (a === 'it-open') { itemSheet(id, tid); return true; }
  if (a === 'it-review') { try { (await doors()).reviewSheet(id); } catch (e) { toast('Can\u2019t connect'); } return true; }
  if (a === 'it-edit') { const i = findItem(id); if (i) { await itData(); editSheet(tid, i.kind, i); } return true; }
  if (a === 'it-dir') { dirSheet(id, tid, el.dataset.end); return true; }
  if (a === 'it-ok') { if (findItem(id).local) { const loc = localItems().map(x => x.id === id ? { ...x, review: 0, reasons: [] } : x); itWrite(IT_LOCAL, loc); IT.items = loc; } else await patch(id, { confirm: true }); closeOverlay(); render(); return true; }
  if (a === 'it-hide') { const r = await patch(id, { hideShared: el.checked }); if (!r.item) el.checked = !el.checked; return true; }
  if (a === 'it-move') { const v = $('#itMove').value; if (!v) return true; const r = await patch(id, { tripId: v === '-' ? null : v }); if (r.item) { closeOverlay(); toast(v === '-' ? 'Moved out of this trip' : 'Moved'); render(); } return true; }
  if (a === 'it-rm') {
    if (!(await ask('Remove this booking?', 'Remove', true))) return true;
    if (findItem(id).local) { const loc = localItems().filter(x => x.id !== id); itWrite(IT_LOCAL, loc); IT.items = loc; }
    else { const r = await api('/api/itinerary/items/' + id, { method: 'DELETE' }); if (r.error && r.status !== 404) { toast(r.error === 'offline' ? 'Offline' : 'Not removed'); return true; } IT.items = IT.items.filter(x => x.id !== id); itWrite(IT_SAVED, { uid: NET.user.id, items: IT.items, at: Date.now() }); }
    closeOverlay(); toast('Removed'); render(); return true;
  }
  if (a === 'it-mode') {
    const t = S.trips.find(x => x.id === id), key = el.dataset.key, cur = ((t && t.legs) || {})[key] || '';
    simpleDialog('Set transport', field('itm', 'How you get there', `<select id="itm" name="mode"><option value="">Not set</option>${Object.entries(MODE_LABEL).filter(([m]) => m !== 'flight').map(([m, l]) => `<option value="${m}" ${m === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}<option value="dismissed">Hide this</option></select>`), fd => {
      t.legs = { ...(t.legs || {}) }; const m = String(fd.get('mode') || ''); if (m) t.legs[key] = m; else delete t.legs[key]; save(); closeOverlay(); render(); });
    return true;
  }
  if (a === 'it-venue') {
    const t = S.trips.find(x => x.id === id), v = (t && t.venue) || {};
    simpleDialog('Add venue', `${field('itv1', 'Venue', `<input id="itv1" name="name" type="text" maxlength="120" value="${esc(v.name || '')}" required>`)}${field('itv2', 'Address', `<input id="itv2" name="addr" type="text" maxlength="200" value="${esc(v.addr || '')}">`)}`, fd => {
      const name = String(fd.get('name') || '').trim().slice(0, 120), addr = String(fd.get('addr') || '').trim().slice(0, 200); if (!name) return;
      t.venue = { name, addr }; save(); closeOverlay(); render(); });
    return true;
  }
  return false;
}

/* the trip page's Plan & costs segment: what the Trips list used to show under each ticket, moved, not redesigned */
function planCosts(t, c) {
  const sp = tripSpan(t), L = links(sp.from !== c.start || sp.to !== c.end ? { ...c, start: sp.from, end: sp.to } : c, t.from || undefined);
  return `${tripHospBox(t)}
          ${NET.online && c.kind !== 'course' && c.end < today() && !reviewedYear(skey(c), +c.start.slice(0, 4)) ? `<div class="rv-prompt"><span><b>Leave a review</b></span><button class="btn sm primary" data-act="review" data-id="${esc(c.id)}" data-year="${esc(c.start.slice(0, 4))}">Review ${esc(c.start.slice(0, 4))}</button></div>` : ''}
          <div class="row travel"><label class="from-field">Flying from <input type="text" data-from="${esc(t.id)}" value="${esc(t.from || S.profile.homeAirport || S.profile.city || '')}" maxlength="40" placeholder="City or airport" aria-label="Flying from (city or airport code) for ${esc(c.name)}"></label><a class="btn sm" target="_blank" rel="noopener noreferrer" data-flights="${esc(t.id)}" href="${esc(L.flights)}">${icon('plane')} Search flights ${icon('ext')}</a><a class="btn sm" target="_blank" rel="noopener noreferrer" href="${esc(L.hotels)}">${icon('bed')} Search hotels ${icon('ext')}</a><button class="btn sm ghost" data-act="addbook" data-id="${esc(t.id)}">${icon('plus')} Log booking</button>${snapBtn(t.id)}<button class="btn sm ghost" data-act="addreceipt" data-id="${esc(t.id)}">${icon('receipt')} Add receipt</button></div>
          ${(t.bookings || []).length ? `<div class="list" style="margin-top:12px">${t.bookings.map(b => `<div class="li"><div class="grow"><div class="t">${esc(b.type)} · ${esc(b.vendor)}</div><div class="s">Ref ${esc(b.ref || '—')} · ${esc(b.date ? fmtD(b.date) : '')}</div></div><div class="amt">${money(b.amount)}</div><button class="icon-btn" data-act="rmbook" data-id="${esc(t.id)}" data-b="${esc(b.id)}" aria-label="Remove booking">${icon('x')}</button></div>`).join('')}</div>` : ''}${t.status === 'planned' || t.plan ? tripPlan(t) : ''}${checklistHtml(t)}`;
}
/* ---------- views ---------- */
/* upcoming conferences, soonest first: worked out once per list and day (Home and Discover ask many times per render).
   A copy each time, as before, so callers may sort or filter it. */
const UPC = { key: '', list: [] };
const upcomingAll = () => { const d = today(), k = d + '|' + CONFS.length + '|' + (CONFS[0] && CONFS[0].id); if (UPC.key !== k) { UPC.key = k; UPC.all = CONFS.filter(c => c.end >= d).sort((a, b) => a.start.localeCompare(b.start)); UPC.list = UPC.all.filter(c => !isCourseDate(c)); UPC.en = UPC.list.filter(inLang); } return UPC.all.slice(); };
/* conferences only: a row tagged listing "course" is one date of a course (item 8). Shelves, counts and Discover's list use
   this; a search finds course dates and shows each course once, with its dates (courseDateCards) */
const upcoming = () => { upcomingAll(); return (langAll() ? UPC.list : UPC.en).slice(); };
const isCourseDate = c => window.HoggyStats.isCourseDate(c);
/* ---------- local first (improve item 4) ----------
   Scope "Australia & NZ" (the default for an AU/NZ doctor, or signed out in an AU/NZ time zone, or when the time zone is
   unknown) or "Anywhere". One switch on Home and Discover; the choice is remembered on this device. Shelves put the
   doctor's country first, then the rest of Australia and New Zealand, then everywhere else; a search ignores the scope
   (it ranks AU/NZ first itself), and so does a place picked in the filters. */
const isANZ = c => window.HoggyStats.isANZ(c);
const SCOPE_KEY = 'hoggy.scope';
const timeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };
const profileKnown = () => !!(NET.user || S.onboard);
function scope() {
  let v = null; try { v = localStorage.getItem(SCOPE_KEY); } catch (e) { }
  if (v === 'ANZ' || v === 'any') return v === 'ANZ' ? 'ANZ' : '';
  return window.HoggyStats.defaultScope({ known: profileKnown(), country: S.profile.country, timeZone: timeZone() });
}
const setScope = v => { try { localStorage.setItem(SCOPE_KEY, v === 'ANZ' ? 'ANZ' : 'any'); } catch (e) { } };
/* item 19 (r2b): English or not stated by default (the server adds `lang` to a row whose name is in another language);
   one switch shows every language. An Australian or New Zealand row always shows */
/* r3 item 2: phones list results as compact rows (a 72 px poster, name, dates and city, specialty, status) unless the
   doctor picks the grid; the choice is remembered. Desktop keeps the grid (the switch shows on phones only) */
const VIEW_KEY = 'hoggy.view';
const listView = () => { let v = null; try { v = localStorage.getItem(VIEW_KEY); } catch (e) { } return v === 'grid' ? 'grid' : 'rows'; };
const setListView = v => { try { localStorage.setItem(VIEW_KEY, v === 'grid' ? 'grid' : 'rows'); } catch (e) { } };
const LANG_KEY = 'hoggy.lang';
const langAll = () => { try { return localStorage.getItem(LANG_KEY) === 'any'; } catch (e) { return false; } };
const setLangAll = on => { try { on ? localStorage.setItem(LANG_KEY, 'any') : localStorage.removeItem(LANG_KEY); } catch (e) { } UPC.key = ''; };
const inLang = c => !c.lang || c.lang === 'en' || isANZ(c);
/* a date-ordered list, local first (stable), cut to the scope */
const localFirst = L => window.HoggyStats.localOrder(L, homePlace());
const inScope = L => localFirst(scope() === 'ANZ' ? L.filter(isANZ) : L);
const scopeSwitch = () => { const v = scope(); return `<div class="segc scope" role="group" aria-label="Where">${[['ANZ', 'Australia & NZ'], ['', 'Anywhere']].map(([k, l]) => `<button type="button" data-act="scope" data-v="${k}" aria-pressed="${v === k}">${l}</button>`).join('')}</div>`; };
/* school holidays to show: the doctor's state (or NZ) when known, else every AU and NZ region */
const holCode = () => { const r = myRegion(), c = homePlace(); return r && HOL.some(h => h.code === r) ? r : c === 'NZ' && HOL.some(h => h.code === 'NZ') ? 'NZ' : c === 'AU' && profileKnown() ? 'AU' : 'ANZ'; };
const matchScore = c => (c.specialty === S.profile.specialty ? 50 : 0) + (c.country === homeCountry() ? 25 : 0) + (c.region === 'Asia-Pacific' ? 5 : 0) + c.cpdHours;
const VIEWS = {
  home() {
    const p = S.profile, trips = S.trips.filter(t => t.status === 'planned' && ofTrip(t)).sort((a, b) => ofTrip(a).start.localeCompare(ofTrip(b).start)), next = trips.find(t => ofTrip(t).end >= today()) || trips[0];
    const cap = S.receipts.filter(r => r.status === 'captured'), unclaimed = cap.reduce((a, r) => a + homeAmt(r), 0), pending = S.receipts.filter(r => r.status === 'claimed').reduce((a, r) => a + homeAmt(r), 0);
    const tot = cpdTotal(), goal = cpdGoal(), pct = goal ? Math.min(100, Math.round(tot / goal * 100)) : 0;
    const active = S.trips.length || S.receipts.length || S.cpd.length || S.certs.length || inHosp() || NET.user;
    const fresh = S.onboard && !S.onboard.dismissed;
    const crs = certRows(), nextCert = crs.find(x => x.expires && x.st !== 'expired') || crs[0];
    const HS = window.HoggyStats, st = HS ? NET.counts || HS.homeStats(CONFS, HS.countDay()) : null, examples = HS ? (scope() === 'ANZ' ? localFirst(HS.exampleConfs(CONFS.filter(isANZ), today(), 12, homePlace())) : HS.exampleConfs(langAll() ? CONFS : CONFS.filter(inLang), today(), 12)) : inScope(upcoming()).slice(0, 12), n = v => Number(v).toLocaleString('en-AU');
    const ct = COURSES.loaded ? HC.courseTotals(COURSES.summary, COURSES.cat) : null;
    const search = `<form class="hero-search" id="heroSearch" role="search"><label class="search">${icon('search')}<span class="sr-only">Search conferences and courses</span><input id="hq" type="search" name="q" placeholder="Specialty, city or name" autocomplete="off"></label><button class="btn primary" type="submit">Search</button></form>`;
    /* shelves (Spotify): one row each, swipe sideways, nothing at all when a row would be empty */
    const active0 = S.trips.length || S.receipts.length || S.cpd.length || S.certs.length || inHosp() || NET.user, hc = holCode();
    const hols = HOL.length ? inScope(upcoming()).filter(c => dateEv(c) !== 'estimated' && (!active0 || c.specialty === p.specialty) && holHits(c, hc).length).slice(0, 10) : [];
    const holName = hc === 'ANZ' || hc === 'AU' ? '' : hc === 'NZ' ? 'NZ ' : hc + ' ';
    const holShelf = shelf(`Near ${holName}school holidays`, hols.map(c => card(c, null, 'tall')).join(''), `<a href="#/discover?hol=${esc(hc)}">Show all</a>`, 'holH');
    const tripsH = spec => EXP.list ? tripShelf(spec, 'food') : `<div id="tripShelf" data-spec="${esc(spec)}"></div>`;
    /* ----- signed in, or already using it: the dashboard ----- */
    const nc = next ? ofTrip(next) : null, days = nc ? HC.daysBetween(today(), nc.start) : 0, left = Math.max(0, goal - tot);
    const nu = next && HI ? nextUp(next) : '';
    const nextBox = nc ? `<a class="dash-next" href="#/trips/${esc(next.id)}"><div class="dash-plate">${plate(nc, 'tall')}</div><div class="dash-next-b"><span class="lbl">Next trip</span>
        ${days > 0 ? `<b class="fig">${count(days)}<small>${days === 1 ? 'day' : 'days'} to go</small></b>` : `<b class="fig"><small>${nc.end >= today() ? 'On now' : 'Finished ' + esc(whenText(nc.end))}</small></b>`}
        <span class="dash-name">${esc(nc.name)}</span><span class="dash-s">${esc(nc.city)} · ${esc(range(nc))}</span>${nu ? `<span class="dash-s next-up"><b>Next up</b> ${esc(nu)}</span>` : ''}
        <span class="dash-s">${plural((next.bookings || []).length, 'booking')} logged · ${plural(S.receipts.filter(r => r.tripId === next.id).length, 'receipt')}</span></div></a>`
      : `<a class="dash-next none" href="#/discover"><div class="dash-next-b"><span class="lbl">Next trip</span><b class="fig"><small>None planned</small></b><span class="btn sm primary">Find one</span></div></a>`;
    /* the doctor's specialty, local first (estimates after confirmed dates); outside the scope only when it has fewer than 3 */
    const specAll = p.specialty ? localFirst(upcoming().filter(c => c.specialty === p.specialty).sort((a, b) => (dateEv(a) === 'estimated') - (dateEv(b) === 'estimated') || a.start.localeCompare(b.start))) : [];
    const specIn = scope() === 'ANZ' ? specAll.filter(isANZ) : specAll, spec = (specIn.length >= 3 ? specIn : specAll).slice(0, 10);
    const hp = homePlace(), near = COURSES.loaded ? COURSES.cat.courses.filter(c => HC.countFor(COURSES.summary[c.id], hp, 'en').n > 0).sort((a, b) => HC.relevanceOf(b) - HC.relevanceOf(a) || HC.countFor(COURSES.summary[a.id], hp, 'en').next.localeCompare(HC.countFor(COURSES.summary[b.id], hp, 'en').next)).slice(0, 8) : [];
    const due = COURSES.loaded ? crs.filter(x => HC.needsAttention(x.st)).map(x => courseOf(x.courseId)).filter(Boolean) : [];
    const savedL = S.saved.map(byId).filter(Boolean).slice(0, 12);
    const dash = `<section class="hero hero-dash"><p class="kicker">${esc(new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }))}</p><h1>${fresh ? 'Welcome' : 'Welcome back'}${p.name ? ', ' + esc(firstName(p.name)) : ''}.</h1>${search}</section>
    ${getStarted()}${remindCard()}${hospHome()}<div class="dash">${nextBox}
      <a class="dash-tile dash-cpd" href="#/cpd">${dialSvg(pct)}<div><span class="lbl">CPD ${esc(p.cpdYear)} · ${esc(p.cpdBody || 'set your college')}</span><b class="fig">${count(tot, String(tot))}<small>${goal ? `of ${esc(goal)} h` : 'h this year'}</small></b><span class="dash-s">${!goal ? 'No target set' : left ? esc(left) + ' hours to go' : 'Target reached'}</span></div></a>
      <a class="dash-tile" href="#/certs"><span class="lbl">Certificates</span><b class="fig">${count(crs.length)}</b><span class="dash-s">${nextCert && nextCert.expires ? esc(nextCert.short) + (nextCert.st === 'expired' ? ' expired ' : ' due ') + esc(fmtD(nextCert.expires)) : 'Add certificate'}</span></a>
      <a class="dash-tile" href="#/claims"><span class="lbl">Not yet claimed</span><b class="fig sm">${money(unclaimed)}</b><span class="dash-s">${plural(cap.length, 'receipt')} waiting</span></a>
      <a class="dash-tile" href="#/claims"><span class="lbl">Awaiting reimbursement</span><b class="fig sm">${money(pending)}</b><span class="dash-s">Submitted</span></a></div>
    <!--scope-->${shelf('Coming up in ' + esc(p.specialty), spec.map(c => card(c, null, 'tall')).join(''), `<a href="#/discover?spec=${esc(encodeURIComponent(p.specialty))}">Show all</a>`, 'forH')}
    ${tripsH(p.specialty)}${holShelf}
    ${due.length ? shelf('Courses due', due.map(c => courseCard(c, hp, 'en', 'tall')).join(''), '<a href="#/certs">Certificates</a>', 'dueH') : shelf('Courses in ' + esc(HC.placeLabel(hp)), near.map(c => courseCard(c, hp, 'en', 'tall')).join(''), '<a href="#/courses">Show all</a>', 'nearH')}
    ${shelf('Saved', savedL.map(c => card(c, null, 'tall')).join(''), '', 'savedH')}`;
    /* ----- first visit, signed out: a large title, the search pill, then shelves ----- */
    const hero = `<section class="hero hero-intro"><div class="hero-copy"><h1>Conference travel, sorted.</h1>${search}
      <p class="hero-sub">No sign-up needed · <a class="u" href="#/discover">All conferences</a> · <a class="u" href="#/courses">Courses</a></p>
      <p class="hero-acts">${NET.online ? '<button type="button" class="linkbtn" data-act="register">Create account</button><span aria-hidden="true"> · </span>' : ''}<button type="button" class="linkbtn" data-act="howto">How it works</button></p>
      ${HT ? `<nav class="irow hero-trip" aria-label="Make a trip of it">${interestRow('', true)}</nav>` : ''}</div></section>`;
    const ex0 = examples[0];
    const vis = [
      ex0 ? `<div class="vis vis-find">${plate(ex0, 'square')}<span class="pill g">Confirmed</span></div>` : '',
      ex0 ? `<div class="vis vis-plan"><div class="stub"><b>${esc(ex0.city)}</b><span>${esc(range(ex0))}</span></div><div class="stub-b"><span>Flights</span><span>Hotels</span></div></div>` : '',
      `<div class="vis vis-rc"><div class="rc-slip"><span>Amount</span><span>Date</span><span>Trip</span><span>File</span></div></div>`,
      `<div class="vis vis-claim">${dialSvg(100, 'done')}<span>Claim-ready</span></div>`];
    const steps = [
      ['search', 'Find', 'Confirmed and estimated dates, labelled.'],
      ['plane', 'Plan', 'Flights and hotels, prefilled.'],
      ['receipt', 'Snap receipts', mailLive() ? 'Photo, PDF or forwarded email.' : 'Photo or PDF.'],
      ['claim', 'Claim', 'A claim-ready pack. CPD logged.']];
    const how = `<section class="how" id="how" tabindex="-1" aria-labelledby="howH"><div class="section"><h2 id="howH">How it works</h2></div>
      <ol class="steps">${steps.map(([ic, t, d], i) => `<li class="step"><span class="step-n" aria-hidden="true">0${i + 1}</span>${vis[i]}<h3>${t}</h3><p>${d}</p></li>`).join('')}</ol></section>`;
    const live = DATA.ready && st && st.conferences ? `<section class="live" aria-labelledby="liveH"><div class="live-head"><h2 id="liveH">By the numbers</h2></div>
      <dl class="live-grid"><div><dt>Upcoming conferences</dt><dd>${count(st.conferences)}</dd></div><div><dt>Countries</dt><dd>${count(st.countries)}</dd></div><div><dt>Specialties</dt><dd>${count(st.specialties)}</dd></div>${ct && ct.sessions ? `<div><dt>Course dates</dt><dd>${count(ct.sessions + (st.courseDates || 0))}<span class="live-sub">${n(ct.types)} course types · ${n(ct.countries)} countries</span></dd></div>` : ''}
      <div class="live-dates"><dt>Conference dates</dt><dd class="split-bar" aria-hidden="true"><i class="ok" style="flex:${st.confirmed}"></i><i class="mid" style="flex:${st.unchecked}"></i><i class="est" style="flex:${st.estimated}"></i></dd><dd class="split"><span class="ok"><b>${n(st.confirmed)}</b> confirmed</span><span class="mid"><b>${n(st.unchecked)}</b> re-checking</span><span class="est"><b>${n(st.estimated)}</b> estimates</span></dd></div></dl></section>` : '';
    const ex = !(DATA.ready || (DATA.part && homeEarly())) || (scope() !== 'ANZ' && !haveRest()) ? skelShelf('Coming up', 'exH') /* F2: Anywhere waits for the world, never shows the Australian shelf */ : shelf(examples.every(c => dateEv(c) === 'confirmed') ? 'Coming up, dates confirmed' : 'Coming up', examples.slice(0, 10).map(c => card(c, null, 'tall')).join(''), '<a href="#/discover">Show all</a>', 'exH');
    const top = topSection(); /* nothing at all until a series has 3 reviews */
    const sw = `<div class="scope-row">${scopeSwitch()}</div>`;
    return active ? dash.replace('<!--scope-->', sw) + top + live : hero + sw + ex + tripsH('') + holShelf + top + how + live;
  },
  discover() {
    { const hq = hashParts().q, d = hq.get('do'), sp = hq.get('spec'), ho = hq.get('hol'); readDiscHash(hq); if (d != null) UI.do = HT && HT.INTERESTS.some(i => i.key === d) ? d : ''; if (sp) UI.spec = !DATA.ready || CONFS.some(c => c.specialty === sp) ? sp : 'All'; if (ho) UI.hol = HOL.length ? ho : ''; }
    const ctry = [...new Set(CONFS.map(c => c.country))].sort();
    const HS = window.HoggyStats, ds = HS && HS.discoverSummary ? NET.counts || HS.discoverSummary(CONFS, HS.countDay()) : null, n = v => Number(v).toLocaleString('en-AU');
    const sub = !DATA.ready ? '&nbsp;' : ds && ds.conferences ? `${n(ds.conferences)} conferences · ${n(ds.countries)} countries` : `${n(upcoming().length)} conferences`;
    return `<div class="page-head"><div><h1>Discover</h1><p class="note">${sub}</p></div><a class="btn sm ghost" href="#/list-event">List your event</a></div>${segToggle('discover')}
    <div class="filters"><div class="spill" role="search">${icon('search')}<div class="spill-t"><label class="search"><span class="sr-only">Search conferences and courses</span><input id="q" type="search" placeholder="Where to?" autocomplete="off"></label><button type="button" class="spill-sub" id="spillSub" data-act="searchsheet" aria-haspopup="dialog">${esc(subLine())}</button></div>
      <button type="button" class="spill-f" data-act="filters" aria-expanded="${FS.open}" aria-controls="fsheet" aria-label="Filters">${icon('sliders')}<span class="badge" id="fN" hidden></span></button></div>
      ${HT ? `<div class="irow" id="doChips" role="group" aria-label="Make a trip of it">${interestRow(UI.do)}</div>` : ''}
      <div class="fsheet modal" id="fsheet" role="group" aria-label="Filters"><div class="fsheet-head"><span class="grab" aria-hidden="true"></span><h2>Filters</h2><button type="button" class="icon-btn" data-act="filtersclose" aria-label="Close filters">${icon('x')}</button></div>
        <div class="fgroup"><h3 id="fRegionL">Region</h3><div class="segc" id="fRegion" role="group" aria-labelledby="fRegionL">${[['AU', 'AU', 'Australia'], ['NZ', 'NZ', 'New Zealand'], ['Asia', 'Asia', 'Asia'], ['Europe', 'Europe', 'Europe'], ['', 'Anywhere', 'Anywhere']].map(([v, l, t]) => `<button type="button" data-act="fset" data-k="region" data-v="${v}" title="${t}" aria-pressed="false">${l}</button>`).join('')}</div></div>
        <div class="fgroup"><h3 id="fMonthL">When</h3>${whenPicker('fMonthL', 'fW')}</div>
        <div class="fgroup"><label class="switch"><span>English or not stated</span><input type="checkbox" role="switch" id="fLang" data-lang ${langAll() ? '' : 'checked'}></label><label class="switch"><span>CPD hours published</span><input type="checkbox" role="switch" id="fCpd" data-fk="cpd"></label>${HOL.length ? '<label class="switch"><span>In AU or NZ school holidays</span><input type="checkbox" role="switch" id="fHolT" data-fk="hol"></label>' : ''}</div>
        <div class="fgroup"><h3 id="fSpecL">Specialty</h3>${specPicker()}</div>
        <div class="fgroup"><h3>More</h3><div class="more-sel">${moreSel('fCountry', 'Country', 'country', `<option value="">All countries</option>${ctry.map(r => `<option>${esc(r)}</option>`).join('')}`)}
          ${HOL.length ? moreSel('fHol', 'School holidays', 'hol', `<option value="">Any time of year</option><option value="ANZ">In any AU or NZ school holidays</option><option value="AU">In any Australian school holidays</option>${HOL.map(r => `<option value="${esc(r.code)}">In ${esc(r.name)} school holidays</option>`).join('')}`) : ''}
          ${moreSel('fConf', 'Date status', 'confirmed', '<option value="">Any dates</option><option value="1">Confirmed dates only</option><option value="2">Confirmed, source re-checked</option>')}
          ${moreSel('fSort', 'Sort', 'sort', `<option value="date">Soonest</option><option value="rating">Highest rated by attendees</option><option value="cpd">Most CPD</option>${CONFS.some(figPrice) ? '<option value="price">Lowest price</option>' : ''}<option value="match">Closest match</option>`)}</div></div>
        <div class="sfoot"><button type="button" class="linkbtn" data-act="clearfilters">Clear all</button><button type="button" class="btn dark" data-act="filtersclose" id="fShow">Show results</button></div></div></div>
    <div class="scrim m" data-act="filtersclose"></div>
    <section id="browse" aria-labelledby="brH"><div class="section"><h2 id="brH">Browse by specialty</h2><button type="button" class="linkbtn tile-more" data-act="browseall" aria-expanded="${UI.browseAll}">${UI.browseAll ? 'Show fewer' : 'Show all'}</button></div><div class="tiles">${browseTiles()}</div></section>
    <section id="topList" class="toplist" aria-labelledby="topH" hidden></section>
    <div class="section"><h2 id="resH">Conferences</h2><span class="count" id="count" role="status"></span><div class="segc view-tog" role="group" aria-label="Show as">${[['rows', 'List'], ['grid', 'Grid']].map(([k, l]) => `<button type="button" data-act="view" data-v="${k}" aria-pressed="${listView() === k}">${l}</button>`).join('')}</div></div><div class="scope-row" id="scopeRow">${scopeSwitch()}</div><p class="note qnote" id="qnote" hidden></p><p class="note" id="langnote" hidden></p><div class="grid" id="results" aria-labelledby="resH"></div>`;
  },
  wallet() {
    const p = S.profile, cap = S.receipts.filter(r => r.status === 'captured'), unclaimed = cap.reduce((a, r) => a + homeAmt(r), 0), pending = S.receipts.filter(r => r.status === 'claimed').reduce((a, r) => a + homeAmt(r), 0);
    const need = cap.filter(r => !ready(r)).length, claimsN = S.trips.filter(t => S.receipts.some(r => r.tripId === t.id)).length;
    const tot = cpdTotal(), goal = cpdGoal(), pct = goal ? Math.min(100, Math.round(tot / goal * 100)) : 0, left = Math.max(0, goal - tot), crs = certRows(), nextCert = crs.find(x => x.expires && x.st !== 'expired') || crs[0], due = crs.filter(x => HC.needsAttention(x.st)).length;
    const row = (href, k, fig, s, extra = '') => `<a class="wrow" href="${href}"><span class="wrow-k">${k}</span><b class="fig">${fig}</b><span class="wrow-s">${s}</span>${extra}${CHEV}</a>`;
    return `<div class="page-head"><div><h1>Wallet</h1></div><div class="row head-acts">${snapBtn('', true)}<button class="btn" data-act="addreceipt">${icon('plus')} Add receipt</button></div></div>${walletNav('wallet')}
    <div class="wallet">
      ${row('#/receipts', 'Receipts', count(S.receipts.length), cap.length ? `${plural(cap.length, 'receipt')} not yet claimed · ${money(unclaimed)}${need ? ` · <span class="pill w">${need} need${need === 1 ? 's' : ''} info</span>` : ''}` : S.receipts.length ? 'All claimed' : 'None yet')}
      ${row('#/claims', 'Claims', count(claimsN), claimsN ? `${money(pending)} awaiting payment` : 'None yet')}
      ${row('#/cpd', 'CPD ' + esc(p.cpdYear), `${count(tot, String(tot))}<small>${goal ? `of ${esc(goal)} h` : 'h this year'}</small>`, !goal ? `Hours logged${p.cpdBody ? ' · ' + esc(p.cpdBody) : ''}` : left ? `${esc(left)} hours to go${p.cpdBody ? ' · ' + esc(p.cpdBody) : ''}` : 'Target reached', dialSvg(pct, 'sm'))}
      ${row('#/certs', 'Certificates', count(crs.length), nextCert && nextCert.expires ? `${esc(nextCert.short)} ${nextCert.st === 'expired' ? 'expired' : 'due'} ${esc(fmtD(nextCert.expires))}${due ? ` · <span class="pill w">${due} to renew</span>` : ''}` : 'Add certificate')}
    </div>
    <p class="note">Saved on this device. Syncs when you sign in.</p>`;
  },
  trips() {
    const hp = hashParts().parts; if (hp[1]) return tripPage(hp[1], hp[2]);
    /* N4 (r2): a trip whose conference is not in the list (the list could not load at all) is not drawn; one line says so */
    const ts = S.trips.filter(t => ofTrip(t)).sort((a, b) => ofTrip(a).start.localeCompare(ofTrip(b).start)), lost = S.trips.length - ts.length;
    const unfiled = (IT.items || []).filter(i => !i.tripId && i.status !== 'cancelled').length;
    return `<div class="page-head"><div><h1>Trips</h1></div><a class="btn primary" href="#/discover">${icon('plus')} Add conference</a></div>` +
      (unfiled ? `<button class="it-banner" data-act="it-unfiled">${icon('check')}<span>${plural(unfiled, 'booking')} without a trip</span></button>` : '') +
      (lost ? `<div class="empty trips-fail" role="status"><h2>Can\u2019t load trips</h2><p style="margin-top:16px"><button class="btn primary" data-act="retry">Try again</button></p></div>` : '') +
      (ts.length ? ts.map(t => { const c = ofTrip(t), spent = S.receipts.filter(r => r.tripId === t.id).reduce((a, r) => a + homeAmt(r), 0), booked = (t.bookings || []).reduce((a, b) => a + Number(b.amount || 0), 0);
        const d = HC.daysBetween(today(), c.start), when = t.status === 'attended' ? '' : d > 0 ? `in ${plural(d, 'day')}` : c.end >= today() ? 'on now' : '';
        const nu = HI ? nextUp(t) : '', rc = toCheck(t);
        return `<article class="panel ticket" data-trip="${esc(t.id)}"><div class="ticket-top"><div class="ticket-plate">${plate(c, 'tall')}</div><div class="ticket-main"><p class="card-when">${esc(range(c))}${when ? ' · ' + when : ''}</p><h2><a class="ticket-link" href="#/trips/${esc(t.id)}">${esc(c.name)}</a></h2><p class="card-where">${esc(c.city)}, ${esc(c.country)}</p>
          <div class="card-meta"><span class="pill ${t.status === 'attended' ? 'g' : 'w'}">${t.status === 'attended' ? 'Attended' : 'Planned'}</span><span class="tag">${esc(cpdLabel(c))}</span>${rc ? `<span class="pill w it-badge">${rc} to check</span>` : ''}</div>
          ${nu ? `<p class="next-up"><span class="lbl">Next up</span> ${esc(nu)}</p>` : ''}
          <dl class="ledger"><div><dt>Booked</dt><dd>${money(booked)}</dd></div><div><dt>Receipts</dt><dd>${money(spent)}</dd></div></dl>
          <div class="row ticket-acts"><button class="btn sm" data-act="open" data-id="${esc(c.id)}">Details</button>${t.status === 'planned' ? nextAction(t, c) : ''}<button class="btn sm danger" data-act="rmtrip" data-id="${esc(t.id)}">Remove</button></div></div></div></article>`; }).join('')
        : lost ? '' : `<div class="empty"><h2>No trips yet</h2><p style="margin-top:16px"><a class="btn primary" href="#/discover">Find conferences</a></p></div>`) +
      `<p class="note">You book with Google Flights and Booking.com.</p>`;
  },
  receipts() {
    const rs = S.receipts.slice().sort((a, b) => (b.created || 0) - (a.created || 0)), addr = fwdAddr();
    return `<div class="page-head"><div><h1>Receipts</h1></div><div class="row head-acts">${snapBtn('', true)}<button class="btn" data-act="addreceipt">${icon('plus')} Add receipt</button></div></div>${walletNav('receipts')}
    <div class="cols"><div>
      <div class="drop" id="drop"><p style="color:var(--text);font-weight:700;font-size:17px">Drop receipts here</p><p style="margin-top:4px">PDF, JPG or PNG</p><p style="margin-top:14px"><button class="btn" data-act="addreceipt">Choose files</button></p></div>
      <div class="panel"><h2>${rs.length} receipt${rs.length === 1 ? '' : 's'}</h2>${rs.length ? `<div class="list">${rs.map(r => { const iss = receiptIssues(r), bad = iss.filter(i => i.lvl === 'bad').length, trip = S.trips.find(t => t.id === r.tripId);
        const tf = taxHtml(r, 2);
        return `<div class="li rc"><div class="thumb" data-file="${esc(r.fileKey || '')}">${icon('file')}</div><div class="grow"><div class="t">${esc(r.vendor || 'Unnamed')}</div><div class="s">${esc(r.category)} · ${esc(r.date ? fmtD(r.date) : 'no date')}${trip ? ' · ' + esc(ofTrip(trip).name) : ''}</div>${iss.slice(0, 2).map(i => `<div class="check ${i.lvl}">${i.lvl === 'bad' ? '✕' : '!'} ${esc(i.t)}</div>`).join('')}</div><div class="rc-amt" style="text-align:right"><div class="amt">${money(r.amount, r.currency)}</div><span class="status ${esc(r.status)}">${esc(r.status === 'captured' ? (bad ? 'Needs info' : 'Ready') : r.status)}</span></div>${r.fileKey ? `<button class="icon-btn" data-act="openfile" data-id="${esc(r.id)}" aria-label="Download receipt file" title="Download receipt file">${icon('file')}</button>` : ''}<button class="icon-btn" data-act="editreceipt" data-id="${esc(r.id)}" aria-label="Edit receipt">${icon('gear')}</button>${tf ? `<div class="li-flags">${tf}</div>` : ''}</div>`; }).join('')}</div>` : `<div class="empty"><h2>No receipts yet</h2><p style="margin-top:16px"><button class="btn primary" data-act="addreceipt">Add receipt</button></p></div>`}</div></div>
    <div>${!mailLive() ? '<div class="panel"><h2>Email import</h2><p style="color:var(--muted)">Coming soon</p></div>' : `<div class="panel"><h2>Forwarding address</h2>${addr ? `<div class="copybox"><span style="flex:1">${esc(addr)}</span><button class="icon-btn" data-act="copy" data-v="${esc(addr)}" aria-label="Copy address">${icon('copy')}</button></div><p class="note">Forward booking emails here.</p><p style="margin-top:10px"><button class="btn sm" data-act="checkinbox">Check inbox</button></p>` : `<p style="color:var(--muted)">${NET.online ? 'Sign in to get one.' : (NET.trouble ? 'Can\u2019t connect. Add receipts as files.' : 'Needs an account.')}</p>${NET.online ? '<p style="margin-top:10px"><button class="btn sm primary" data-act="signin">Sign in</button></p>' : ''}`}</div>`}</div></div>`;
  },
  claims() {
    const ts = S.trips.filter(t => S.receipts.some(r => r.tripId === t.id));
    const orphan = S.receipts.filter(r => !r.tripId);
    return `<div class="page-head"><div><h1>Claims</h1></div></div>${walletNav('claims')}` +
      (orphan.length ? `<div class="panel"><div class="check warn">! ${plural(orphan.length, 'receipt')} not on a trip. <a href="#/receipts" style="text-decoration:underline">Fix</a></div></div>` : '') +
      (ts.length ? ts.map(t => { const c = ofTrip(t), rs = S.receipts.filter(r => r.tripId === t.id), tot = rs.reduce((a, r) => a + claimAmt(r), 0), rd = rs.filter(ready).length, pct = Math.round(rd / rs.length * 100), allReady0 = rd === rs.length, pol = policyFor(t, rs), allReady = allReady0 && !pol.some(i => i.lvl === 'bad'), claim = S.claims[t.id] || {}, hc = inHosp() ? hClaimOf(t) : null, st = hc ? (hc.status === 'paid' ? 'paid' : 'claimed') : rs.every(r => r.status === 'paid') ? 'paid' : rs.some(r => r.status === 'claimed' || r.status === 'paid') ? 'claimed' : 'draft';
        const cats = CATS.map(k => [k, rs.filter(r => r.category === k).reduce((a, r) => a + claimAmt(r), 0)]).filter(x => x[1]);
        return `<article class="panel claim"><div class="claim-top"><div class="thumb plate-thumb">${plate(c, 'mini')}</div><div class="grow"><h2>${esc(c.name)}</h2><p class="card-where">${esc(c.city)} · ${esc(range(c))}</p></div><div class="claim-tot"><b class="fig sm">${money(tot)}</b><span class="status ${st === 'draft' ? 'captured' : st}">${st === 'draft' ? 'Draft' : st === 'claimed' ? 'Submitted' : 'Reimbursed'}</span></div></div>
          <div class="row ready-row"><span>Ready</span><span class="pill ${allReady ? 'g' : 'w'}">${rd}/${rs.length} receipts ready</span></div><div class="bar"><i class="${allReady ? '' : 'warn'}" style="width:${pct}%"></i></div>
          ${rs.filter(r => !ready(r)).map(r => `<div class="check bad">✕ ${esc(r.vendor || 'Receipt')}: ${esc(receiptIssues(r).filter(i => i.lvl === 'bad').map(i => i.t).join(', '))} <a href="#/receipts" data-act="editreceipt" data-id="${esc(r.id)}" style="text-decoration:underline;margin-left:6px">Fix</a></div>`).join('')}
          ${pol.map(i => `<div class="check ${i.lvl}">${i.lvl === 'bad' ? '✕' : '!'} ${esc(i.t)}</div>`).join('')}
          <dl class="ledger cats">${cats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${money(v)}</dd></div>`).join('')}</dl>${currencyHtml(rs)}
          ${planned(t) ? `<p class="note claim-split" data-testid="claim-split">${esc(tripClaimLines(t)[0])} ${esc(tripClaimLines(t)[1])} <a class="u" href="#/trips">Trip plan</a></p>` : ''}${checklistHtml(t)}${claimWarn(t, rs)}
          <div class="row claim-acts"><button class="btn sm" data-act="exportcsv" data-id="${esc(t.id)}" ${allReady ? '' : 'disabled'}>Export CSV</button><button class="btn sm" data-act="printpack" data-id="${esc(t.id)}" ${allReady ? '' : 'disabled'}>Print pack</button><button class="btn sm primary" data-act="emailpack" data-id="${esc(t.id)}" ${allReady ? '' : 'disabled'}${claimsTo() ? ` title="Draft to ${esc(claimsTo())}"` : ''}>${inHosp() && !EMP().adminEmail && HOSP.org.claimsEmail ? 'Email to ' + esc(HOSP.org.name) + ' claims' : 'Email to claims admin'}</button><button class="btn sm" data-act="mailtopack" data-id="${esc(t.id)}" ${allReady ? '' : 'disabled'} title="Downloads the schedule and opens a prefilled email">Use webmail</button>
            ${hc && hc.status === 'paid' ? '' : st === 'draft' || rs.some(r => r.status === 'captured') ? `<button class="btn sm primary" data-act="submitclaim" data-id="${esc(t.id)}" ${allReady ? '' : 'disabled'}>${hc ? 'Update submitted claim' : 'Mark submitted'}</button>` : ''}${st === 'claimed' && !hc ? `<button class="btn sm primary" data-act="paidclaim" data-id="${esc(t.id)}">Mark reimbursed</button>` : ''}</div>
          ${hc ? `<p class="note" data-testid="claim-hosp">${hc.status === 'paid' ? `<b>Paid</b> by ${esc(HOSP.org.name)} on ${esc(fmtD(dayOf(hc.paid)))} (${hmoney(hc.totalCents)}).` : `With ${esc(HOSP.org.name)} finance since ${esc(fmtD(dayOf(hc.submitted)))} (${hmoney(hc.totalCents)}).`}</p>` : claim.submitted ? `<p class="note">Submitted ${esc(fmtD(claim.submitted))}${claim.paid ? ' · reimbursed ' + esc(fmtD(claim.paid)) : ''}</p>` : ''}</article>`; }).join('')
        : `<div class="empty"><h2>No claims yet</h2><p style="margin-top:16px"><a class="btn primary" href="#/receipts">Add receipt</a></p></div>`);
  },
  cpd() {
    const p = S.profile, tot = cpdTotal(), goal = cpdGoal(), pct = goal ? Math.min(100, Math.round(tot / goal * 100)) : 0, es = S.cpd.slice().sort((a, b) => b.date.localeCompare(a.date)), left = Math.max(0, goal - tot);
    /* the doctor's specialty (any, when it has none coming), in scope, local first, published CPD hours first */
    const futS = upcoming().filter(c => c.specialty === p.specialty), fut = inScope(futS.length ? futS : upcoming()).map((c, i) => [c, i]).sort((a, b) => ((b[0].cpdVerified && b[0].cpdHours) ? 1 : 0) - ((a[0].cpdVerified && a[0].cpdHours) ? 1 : 0) || a[1] - b[1]).map(x => x[0]).slice(0, 4);
    return `<div class="page-head"><div><h1>CPD</h1></div><div class="row"><button class="btn" data-act="exportcpd">Export log</button><button class="btn primary" data-act="addcpd">${icon('plus')} Add entry</button></div></div>${walletNav('cpd')}
    <div class="cols"><div class="panel"><div class="cpd-top">${dialSvg(pct, 'lg')}<div><b class="fig xl">${count(tot, String(tot))}<small>${goal ? `of ${esc(goal)} hrs` : 'hrs this year'}</small></b><h2>${esc(p.cpdYear)}${goal ? ' target' : ''} · ${p.cpdBody ? esc(p.cpdBody) : '<a class="u" href="#/settings">set your college</a>'}</h2><p class="muted">${!goal ? 'No target set.' : left ? `${left} hours to go.` : 'Target reached.'}</p>${auDoc() ? `<dl class="cpd-types">${cpdByType().map(t => `<div><dt>${esc(t.l)}</dt><dd>${esc(t.h)} h</dd></div>`).join('')}</dl>` : ''}<p class="note">Weighting: check your college · <a class="u" href="#/settings">Edit target</a></p></div></div>
      <h2 class="sub-h">Log</h2>${es.length ? `<table class="log"><thead><tr><th>Date</th><th>Activity</th><th>Source</th><th style="text-align:right">Hours</th><th></th></tr></thead><tbody>${es.map(e => `<tr><td>${esc(fmtD(e.date))}</td><td>${esc(e.title)}</td><td><span class="tag">${esc(e.source)}</span></td><td style="text-align:right;font-weight:700">${esc(e.hours)}</td><td><button class="icon-btn" data-act="rmcpd" data-id="${esc(e.id)}" aria-label="Delete entry">${icon('x')}</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty"><h2>No hours logged</h2><p style="margin-top:16px"><button class="btn primary" data-act="addcpd">Add entry</button></p></div>'}</div>
    <div><div class="panel"><h2>Upcoming CPD</h2><div class="list">${fut.map(c => `<div class="li" style="cursor:pointer" tabindex="0" role="button" data-act="open" data-id="${esc(c.id)}"><div class="thumb plate-thumb">${plate(c, 'mini')}</div><div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${esc(c.city)} · ${esc(range(c))}</div></div><span class="tag">${c.cpdVerified && c.cpdHours ? esc(c.cpdHours) + 'h' : 'CPD?'}</span></div>`).join('')}</div></div></div></div>${nzDoc() ? nzPanel() : ''}`;
  },
  courses() {
    const { parts, q } = hashParts();
    if (parts[1]) {
      if (CUI.course !== parts[1] || q.toString()) {
        const c0 = q.get('country') != null ? q.get('country') : listPlace();
        /* r4 item 3 (backlog 18): a course page starts in the doctor's state when the address names none (CUI.stateAuto;
           a state with no session of this course falls back to all states) */
        const st0 = q.has('state') ? q.get('state') || '' : (c0 === homePlace() && myRegion()) || '';
        Object.assign(CUI, { course: parts[1], country: c0 && !c0.startsWith('w:') ? c0 : '', state: st0, stateAuto: !q.has('state') && !!st0, city: q.get('city') || '', month: q.get('month') || '', lang: q.get('lang') || CUI.listLang || 'en', limit: 25 });
        /* a country with no session of this course: show all countries rather than an empty list */
        if (CUI.country && COURSES.loaded && !HC.countFor(COURSES.summary[parts[1]], CUI.country, 'any').n) CUI.country = '';
        /* the same for a language carried over from the list (e.g. "Taught in German" on an RCUK course): English, then any */
        if (COURSES.loaded && !HC.countFor(COURSES.summary[parts[1]], CUI.country, CUI.lang).n) CUI.lang = HC.countFor(COURSES.summary[parts[1]], CUI.country, 'en').n ? 'en' : 'any';
      }
      return courseView(parts[1]);
    }
    if (q.get('country') != null) CUI.place = q.get('country');
    if (q.get('lang')) CUI.listLang = q.get('lang');
    const head = `<div class="page-head"><div><h1>Courses</h1></div><a class="btn" href="#/certs">${icon('cert')} My certificates${S.certs.length ? ' (' + S.certs.length + ')' : ''}</a></div>${segToggle('courses')}`;
    if (!COURSES.cat) return head + '<div class="loading" aria-busy="true">Loading courses…</div>';
    return head + remindCard() + courseListView();
  },
  certs() {
    const rows = certRows();
    return `<div class="page-head"><div><h1>My certificates</h1></div><div class="row head-acts"><a class="btn" href="#/courses">${icon('course')} Find a course</a><button class="btn primary" data-act="addcert">${icon('plus')} Add certificate</button></div></div>${walletNav('certs')}`
      + (rows.length ? rows.map(certItem).join('') : `<div class="empty"><h2>No certificates yet</h2><p style="margin-top:16px"><button class="btn primary" data-act="addcert">Add certificate</button></p></div>`)
      + `<p class="note">In-app reminders only. No email yet.</p>`;
  },
  settings() {
    /* r4 item 2 (backlog 15): Apple-style sections. The index has the theme (applies at once), a row per section, the
       hospital, the account and your data; each section is its own short page whose fields save as they change */
    const p = S.profile, sec = hashParts().parts[1] || '', specs = [...new Set(CONFS.map(c => c.specialty))].sort();
    if (sec) return settingsPage(sec, p, specs);
    const row = (k, t, v) => `<a class="srow" href="#/settings/${k}"><span class="srow-t">${t}</span><span class="srow-v">${esc(v || '')}</span>${CHEV}</a>`;
    const goal = cpdGoal();
    return `<div class="page-head"><div><h1>You</h1></div></div>
    <div class="cols"><div><div class="panel"><h2>Appearance</h2><div class="segc theme-seg" role="group" aria-label="Theme">${[['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([k, l]) => `<button type="button" data-act="theme" data-v="${k}" aria-pressed="${p.theme === k}">${l}</button>`).join('')}</div></div>
      <nav class="panel srows" aria-label="Settings">${row('profile', 'Profile', [p.specialty, p.cpdBody || 'set your college'].filter(Boolean).join(' · '))}${row('cpd', 'CPD', (goal ? goal + ' h a year' : 'No target') + ' · ' + p.cpdYear)}${row('travel', 'Travel', [p.currency, p.homeAirport || p.city].filter(Boolean).join(' · '))}${row('claims', 'Claims and employer', (p.employer || {}).name || 'Not set')}${NET.user ? row('password', 'Password', 'Change') : ''}</nav></div>
    <div>${document.body.dataset.demo ? '<p class="demo-line">Preview · accounts and receipts reset sometimes.</p>' : ''}${hospPanel()}${NET.trouble ? `<div class="panel acct-panel"><h2>Account</h2><p style="color:var(--muted)">${TROUBLE}</p><p style="margin-top:12px"><button class="btn" data-act="retry">Try again</button></p></div>` : ''}${NET.online ? `<div class="panel acct-panel"><h2>Account</h2>${NET.user ? `<p style="color:var(--muted);margin-bottom:12px">Signed in as ${esc(NET.user.email || NET.user.name)}</p><button class="btn" data-act="signout">Sign out</button>` : '<p style="color:var(--muted);margin-bottom:12px">Sync across devices.</p><button class="btn primary" data-act="signin">Sign in</button>'}</div>` : ''}${NET.user ? '<div class="panel" id="itShares" aria-live="polite"></div>' : ''}<div class="panel"><h2>Your data</h2><div class="row"><button class="btn" data-act="backup">Download backup</button><button class="btn danger" data-act="wipe">Erase this device</button>${NET.user ? '<button class="btn danger" data-act="delaccount">Delete account</button>' : ''}</div></div></div></div>`;
  }
};

/* ---------- Settings sections (r4 item 2) ---------- */
const SETTINGS_SECTIONS = ['profile', 'cpd', 'travel', 'claims', 'password'];
const SETTINGS_TITLE = { profile: 'Profile', cpd: 'CPD', travel: 'Travel', claims: 'Claims and employer', password: 'Password' };
function settingsPage(sec, p, specs) {
  const head = `<div class="page-head"><div><a class="u back-link" href="#/settings">You</a><h1>${esc(SETTINGS_TITLE[sec] || 'You')}</h1></div></div>`;
  const f = (id, label, html) => `<div class="field"><label for="${id}">${label}</label>${html}</div>`;
  if (sec === 'profile') return head + `<div class="panel narrow">${f('pn', 'Name', `<input id="pn" type="text" data-pf="name" value="${esc(p.name)}" autocomplete="name">`)}
    ${f('ps', 'Specialty', `<select id="ps" data-pf="specialty">${specs.map(x => `<option ${x === p.specialty ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`)}
    ${f('pc', 'Home country', `<input id="pc" type="text" data-pf="country" value="${esc(p.country)}">`)}
    ${f('prg', 'State or region', `<select id="prg" data-pf="region"><option value="">From home city${HC.regionOf({ ...p, region: '' }) ? ' (' + esc(HC.regionOf({ ...p, region: '' })) + ')' : ''}</option>${[...HC.STATES_AU, 'Auckland', 'Wellington', 'Nelson', 'Canterbury', 'Otago', 'Waikato'].map(r => `<option ${r === p.region ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>`)}
    ${f('pcb', 'College (CPD home)', `<input id="pcb" type="text" data-pf="cpdBody" value="${esc(p.cpdBody)}">`)}
    ${f('pci', 'Home city or airport code', `<input id="pci" type="text" data-pf="homeAirport" value="${esc(p.homeAirport)}">`)}</div>`;
  if (sec === 'cpd') return head + `<div class="panel narrow">${f('pct', 'Annual CPD target (hours)', `<input id="pct" type="number" min="1" max="500" data-pf="cpdTarget" value="${esc(p.cpdTarget)}">`)}${f('pcy', 'CPD year', `<input id="pcy" type="number" data-pf="cpdYear" value="${esc(p.cpdYear)}">`)}</div>`;
  if (sec === 'travel') return head + `<div class="panel narrow">${f('pcu', 'Currency', `<select id="pcu" data-pf="currency">${['AUD', 'NZD', 'USD', 'GBP', 'EUR', 'CAD', 'SGD'].map(x => `<option ${x === p.currency ? 'selected' : ''}>${x}</option>`).join('')}</select>`)}${f('pci2', 'Flying from', `<input id="pci2" type="text" data-pf="homeAirport" value="${esc(p.homeAirport)}" placeholder="City or airport">`)}</div>`;
  if (sec === 'claims') return head + `<div class="panel narrow"><h2>Your employer</h2><p class="note sub-note">Stays on this device.</p><div class="two">${[['name','Employer / health service','text'],['adminEmail',"Claims admin's email",'email'],['approverName',"Approver's name",'text'],['approverEmail',"Approver's email",'email'],['employeeId','Employee ID','text'],['costCentre','Cost centre','text'],['claimDays','Claim within (days)','number'],['hotelPerNight','Hotel limit per night (' + S.profile.currency + ')','number'],['mealsPerDay','Meals limit per day (' + S.profile.currency + ')','number'],['clause','Policy clause','text']].map(([k, l, ty]) => `<div class="field"><label for="emp-${k}">${l}</label><input id="emp-${k}" type="${ty}" data-pf="emp" data-emp="${k}" ${ty === 'number' ? 'min="0" step="any"' : 'maxlength="120"'} value="${esc((p.employer || {})[k] || '')}"${k === 'adminEmail' && inHosp() && HOSP.org.claimsEmail ? ` placeholder="${esc(HOSP.org.claimsEmail)} (your hospital)"` : ''}></div>`).join('')}</div><details class="caps"><summary><h2 class="sub-h">Caps per receipt (optional)</h2></summary><div class="two">${CATS.map(k => `<div class="field"><label for="cap-${esc(k)}">${esc(k)}</label><input id="cap-${esc(k)}" type="number" min="0" data-pf="cap" data-cap="${esc(k)}" value="${esc(p.caps[k] || '')}"></div>`).join('')}</div></details></div>`;
  if (sec === 'password' && NET.user) return head + `<form class="panel narrow" id="pwf" novalidate>${f('pw1', 'Current password', `<input id="pw1" type="password" name="current" autocomplete="current-password" required>`)}${f('pw2', 'New password', `<input id="pw2" type="password" name="password" autocomplete="new-password" minlength="${PW_MIN}" required aria-describedby="pw2h"><p class="note field-hint" id="pw2h">At least ${PW_MIN} characters</p>`)}<p class="note" id="pwerr" role="alert" style="color:var(--bad);min-height:18px"></p><button class="btn primary" type="submit">Change password</button></form>`;
  return head + '<div class="empty"><h2>Sign in first</h2><p style="margin-top:16px"><button class="btn primary" data-act="signin">Sign in</button></p></div>';
}
function delAccountSheet() {
  openOverlay(`<div class="sheet center" role="dialog" aria-modal="true" aria-labelledby="daH"><form id="daf" novalidate style="padding:22px"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h2 id="daH" style="font-size:22px;margin:0">Delete account</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
    <p class="note" style="margin:0 0 14px">Your account, synced data and reviews. This device keeps its copy until erased.</p>
    <div class="field"><label for="dap">Password</label><input id="dap" type="password" name="password" autocomplete="current-password" required autofocus></div>
    <p class="note" id="daerr" role="alert" style="color:var(--bad);min-height:18px"></p><div class="row" style="justify-content:flex-end;gap:8px"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn danger" type="submit" id="dasub">Delete</button></div></form></div>`, true);
  $('#daf').addEventListener('submit', async e => { e.preventDefault(); const pw = String(new FormData(e.target).get('password') || ''), say = t => { $('#daerr').textContent = t; };
    if (!pw) { say('Enter your password.'); return $('#dap').focus(); }
    $('#dasub').disabled = true; const r = await api('/api/account', { method: 'DELETE', body: { password: pw } }); if ($('#dasub')) $('#dasub').disabled = false;
    if (r.error) { say(r.status === 403 ? 'Wrong password' : r.error === 'offline' ? 'Can\u2019t connect. Try again shortly.' : r.error); const f = $('#dap'); if (f) { f.value = ''; f.focus(); } return; }
    closeOverlay(); NET.user = null; resetHosp(); toast('Account deleted'); render(); });
}
/* a Settings field changed: saved at once; a specialty or country change moves a college Hoggy set (M2) */
function profileField(t) {
  const p = S.profile, k = t.dataset.pf, was = { specialty: p.specialty, country: p.country, cpdBody: p.cpdBody };
  if (k === 'emp') { p.employer = p.employer || {}; p.employer[t.dataset.emp] = t.type === 'number' ? Math.max(0, +t.value || 0) : String(t.value || '').trim().slice(0, 120); }
  else if (k === 'cap') p.caps[t.dataset.cap] = Math.max(0, +t.value || 0);
  else if (k === 'cpdTarget') { const tg = Math.max(1, +t.value || 50); if (tg !== +p.cpdTarget) p.cpdTargetSet = true; p.cpdTarget = tg; }
  else if (k === 'cpdYear') p.cpdYear = +t.value || p.cpdYear;
  else p[k] = String(t.value || '').slice(0, 80);
  const col = collegeFollows(was, p);
  if (S.onboard) S.onboard.checked = col == null; /* ticked once the college and airport were seen after the last change */
  save(); renderNav(); if (col != null) { const b = $('#pcb'); if (b) b.value = col; }
  toast(col != null ? (col ? 'Saved · College: ' + col : 'Saved · College: none set') : 'Saved');
}
/* ---------- courses: catalogue, course pages, sessions, certificates ---------- */
/* x10 (18 Nov 2026): ~3,300 sessions in 45 countries. /api/courses gives the catalogue and per-course counts; a course's sessions
   load when its page (or a certificate's "near you") needs them. Offline or on a static host the bundled files load whole. */
const courseOf = id => COURSES.cat ? HC.courseById(COURSES.cat, id) : null;
const sessionById = id => COURSES.sessions.find(s => s.id === id) || null;
const haveSessions = id => COURSES.full || COURSES.have.has(id);
/* list filters (place: '' all, 'AU', or 'w:Europe'; lang: 'en' English or not stated, 'any', or a language) and the course page filters */
const CUI = { course: '', state: '', city: '', month: '', country: '', lang: 'en', limit: 25, place: null, listLang: 'en', q: '', lim: 24 };
/* signed out, the time zone stands in for the country and state (Auckland: New Zealand; Perth: WA); signed in, the profile */
const tzHome = () => profileKnown() ? null : window.HoggyStats.tzHome(timeZone());
const homeCountry = () => { const t = tzHome(); return t ? t.country : S.profile.country; };
const homePlace = () => { const t = tzHome(); return t ? t.code : HC.countryCodeOf(S.profile.country); };
const listPlace = () => CUI.place == null ? homePlace() : CUI.place;
const monthLabel = ym => new Date(ym + '-01T00:00:00').toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
const extA = (url, label, cls = 'btn sm') => `<a class="${cls}" data-act="ext" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(url))}">${label} ${icon('ext')}</a>`;
const srcLink = (url, label) => url && safeUrl(url) !== '#' ? `<a class="u" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(url))}">${esc(label || hostOf(url) + ' ↗')}</a>` : '';
/* certificates with their computed expiry and status (expiry is stored when the certificate is saved) */
const certRows = () => (S.certs || []).map(c => ({ ...c, st: HC.certStatus(c.expires, today()) })).sort((a, b) => String(a.expires || '9').localeCompare(String(b.expires || '9')));
const STATUS_PILL = { valid: 'g', due6: 'w', due3: 'w', expired: 'b', unknown: '' };
const statusPill = st => `<span class="pill ${STATUS_PILL[st]}">${esc(HC.STATUS_LABEL[st])}</span>`;
function whenText(iso) { const d = HC.daysBetween(today(), iso); if (d === 0) return 'today'; const a = Math.abs(d), t = a < 45 ? plural(a, 'day') : plural(Math.round(a / 30.44), 'month'); return d > 0 ? 'in ' + t : t + ' ago'; }
const myRegion = () => { if (profileKnown()) return HC.regionOf(S.profile); const t = tzHome(); return t ? t.state : ''; };
const findHref = id => '#/courses/' + encodeURIComponent(id) + (myRegion() ? '?state=' + encodeURIComponent(myRegion()) : '');
const segToggle = cur => `<nav class="seg" aria-label="Show"><a href="#/discover" ${cur === 'discover' ? 'aria-current="page"' : ''}>Conferences</a><a href="#/courses" ${cur === 'courses' ? 'aria-current="page"' : ''}>Courses</a></nav>`;
const walletNav = cur => `<nav class="seg subnav" aria-label="Wallet">${[['wallet', 'Overview'], ['receipts', 'Receipts'], ['claims', 'Claims'], ['cpd', 'CPD'], ['certs', 'Certificates']].map(([k, l]) => `<a href="#/${k}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
const commercialPill = x => x && x.providerType === 'commercial' ? '<span class="tag" title="Not a college or society">Commercial</span>' : '';
/* "Box Hill, VIC" in Australia and New Zealand; "Leiden, Netherlands" elsewhere */
const placeOf = s => ['AU', 'NZ'].includes(s.country) ? `${s.city}, ${s.region}` : `${s.city}, ${HC.countryName(s.country)}`;
/* place = where the list is looking; '' and 'any' mean everywhere / any language */
function courseCard(c, place = listPlace(), lang = CUI.listLang, size = 'card', more = null) {
  const sum = COURSES.summary[c.id], k = HC.countFor(sum, place, lang), all = HC.countFor(sum, '', 'any'), v = HC.validityOf(c), eq = HC.equivalentLabel(COURSES.cat, c), body = HC.bodyLabel(c.id);
  const where = place ? HC.placeLabel(place) : '';
  const line = k.n ? `${plural(k.n, 'upcoming session')}${where ? ' in ' + esc(where) : ''}` : all.n ? `${plural(all.n, 'upcoming session')} elsewhere` : 'Dates: check provider';
  return `<article class="card course-card" data-act="opencourse" data-id="${esc(c.id)}">
    <div class="art">${coursePlate(c, size)}</div>
    <div class="card-body"><p class="card-when">${k.n ? '<b>Next ' + esc(fmtD(k.next)) + '</b>' + (k.city ? ' · ' + esc(k.city) : '') : all.n ? '<b>Next ' + esc(fmtD(all.next)) + '</b>' + (all.city ? ' · ' + esc(all.city) : '') : 'Check provider'}</p><h3><a class="card-link" href="#/courses/${esc(c.id)}">${esc(c.name)}</a></h3>
    <p class="card-where">${body ? esc(body) + ' · ' : eq ? esc(eq) + ' · ' : ''}${line}</p>
    <div class="card-meta"><span class="tag">Course</span>${v ? `<span class="tag">Certificate ${esc(v.years)} years</span>` : ''}${commercialPill(c)}${more ? `<button type="button" class="linkbtn more-dates" data-act="coursedates" data-id="${esc(more.key)}">+${plural(more.rows.length, 'listed date')}</button>` : ''}</div></div></article>`;
}
/* reminder card for Home (and the Courses page): certificates due within 6 months or expired.
   TODO(D3): outbound email reminders (6 and 3 months before expiry, and on expiry) need an email provider and sender domain
   (decision D3 in docs/pm/backlog.md, item B47). Nothing is sent today; the reminder is in-app only and the copy says so. */
function remindCard() {
  const due = certRows().filter(x => HC.needsAttention(x.st)); if (!due.length) return '';
  return `<section class="panel remind" aria-labelledby="remH"><div class="row panel-head"><h2 id="remH">${icon('cert')} ${due.length > 1 ? 'Renewals' : 'Renewal'} due</h2><a class="btn sm ghost" href="#/certs">My certificates</a></div>
    <div class="list">${due.map(x => `<div class="li"><div class="grow"><div class="t">${esc(x.short || x.courseId)} certificate</div><div class="s">${x.st === 'expired' ? 'Expired' : 'Expires'} ${esc(fmtD(x.expires))} · ${esc(whenText(x.expires))}</div></div>${statusPill(x.st)}<a class="btn sm primary" href="${esc(findHref(x.courseId))}">Find a session</a></div>`).join('')}</div></section>`;
}
/* prices stay in the currency the provider lists (no conversion) */
function sessionMeta(s) {
  const price = s.priceFrom ? `From ${money(s.priceFrom, s.currency)}` : 'Price: check provider';
  const seats = s.seatsStatus === 'full' ? 'Full' : s.seatsStatus === 'closed' ? 'Booking closed' : s.seatsStatus === 'waitlist' ? 'Waitlist' : s.seatsStatus === 'open' ? (s.placesRemaining != null ? plural(s.placesRemaining, 'place') + ' left' : 'Places open') : '';
  return { price, seats };
}
const bookLabel = s => HC.isArcList(s) ? 'Booking via course centre (ARC list)' : 'Book with provider';
function sessionRow(s) {
  const d = new Date(s.start + 'T00:00:00'), m = sessionMeta(s), c = courseOf(s.courseId), planned = S.trips.some(t => t.confId === 'crs-' + s.id), lang = HC.languageLabel(s);
  const pills = [HC.VARIANT_LABEL[s.variant] ? `<span class="tag">${esc(HC.VARIANT_LABEL[s.variant])}</span>` : '', lang ? `<span class="pill w">${esc(lang)}</span>` : '', commercialPill(s)].join('');
  return `<div class="li sess" data-act="session" data-id="${esc(s.id)}">
    <div class="sdate" aria-hidden="true"><b>${d.getDate()}</b><span>${esc(d.toLocaleDateString('en-AU', { month: 'short' }))} ${String(d.getFullYear()).slice(2)}</span></div>
    <div class="grow"><div class="t"><button type="button" class="linkbtn sess-open" data-act="session" data-id="${esc(s.id)}" aria-label="${esc(HC.shortName(c))} ${esc(range(s))}, ${esc(s.city)}: details">${esc(range(s))}</button> · ${esc(HC.lengthLabel(s))}</div><div class="s">${esc(placeOf(s))}${s.venue ? ' · ' + esc(s.venue) : ''}</div><div class="s">${esc(s.provider)} · ${esc(m.price)}${m.seats ? ' · ' + esc(m.seats) : ''}</div>${pills ? `<div class="card-meta">${pills}</div>` : ''}</div>
    <div class="sess-acts">${extA(s.bookingUrl, esc(bookLabel(s)))}${planned ? `<a class="btn sm primary" href="#/trips/${esc((S.trips.find(t => t.confId === 'crs-' + s.id) || {}).id || '')}">View trip</a>` : `<button class="btn sm primary" data-act="plancourse" data-id="${esc(s.id)}">Plan trip</button>`}</div></div>`;
}
const sessFilter = () => ({ courseId: CUI.course, country: CUI.country, lang: CUI.lang, state: CUI.state, city: CUI.city, month: CUI.month });
const SEAT_RANK = { waitlist: 1, full: 2, closed: 3 };
function sessionList() {
  let L = HC.filterSessions(COURSES.sessions, sessFilter(), today());
  if (!L.length && CUI.stateAuto && CUI.state && haveSessions(CUI.course)) { CUI.state = ''; CUI.stateAuto = false; const f = $('.sess-filters'); if (f) { f.outerHTML = courseFilters(); AFTER.courses(); } return; }
  /* places before waitlists on the same day */
  L = L.map((s, i) => [s, i]).sort((a, b) => a[0].start.localeCompare(b[0].start) || (SEAT_RANK[a[0].seatsStatus] || 0) - (SEAT_RANK[b[0].seatsStatus] || 0) || a[1] - b[1]).map(x => x[0]);
  const cnt = $('#sessCount'), box = $('#sessList'); if (!box) return;
  cnt.textContent = plural(L.length, 'session');
  box.innerHTML = L.length ? L.slice(0, CUI.limit).map(sessionRow).join('') + (L.length > CUI.limit ? `<div class="more-row"><button class="btn" data-act="moresess">Show ${L.length - CUI.limit} more</button></div>` : '') : `<div class="empty"><h2>No sessions match</h2><p>Try fewer filters.</p></div>`;
}
function courseFilters() {
  const o = HC.filterOptions(COURSES.sessions, sessFilter(), today());
  const langs = o.langs.filter(l => l !== 'English');
  const sel = (id, label, opts) => `<label class="sel"><span class="sel-l">${label}</span><select id="${id}" aria-label="${label}">${opts}</select></label>`;
  const my = myRegion(), stChip = my && CUI.country === homePlace() ? `<div class="segc st-chip" role="group" aria-label="Where">${[[my, my], ['', 'All states']].map(([v, l]) => `<button type="button" data-act="sstate" data-v="${esc(v)}" aria-pressed="${CUI.state === v}">${esc(l)}</button>`).join('')}</div>` : '';
  return `<div class="sess-filters"><div class="filter-top"><span class="count" id="sessCount" role="status"></span>${stChip}<button type="button" class="btn filt-btn" data-act="filters" aria-expanded="${FS.open}" aria-controls="fsheet">${icon('sliders')} Filters</button></div>
    <div class="fsheet" id="fsheet" role="group" aria-label="Filter sessions"><div class="fsheet-head"><span class="grab" aria-hidden="true"></span><h2>Filter sessions</h2><button type="button" class="icon-btn" data-act="filtersclose" aria-label="Close filters">${icon('x')}</button></div><div class="selects">
    ${sel('cCountry', 'Country', `<option value="">All countries</option>${o.countries.map(x => `<option value="${esc(x)}" ${x === CUI.country ? 'selected' : ''}>${esc(HC.countryName(x))}</option>`).join('')}`)}
    ${sel('cLang', 'Language', `<option value="en" ${CUI.lang === 'en' ? 'selected' : ''}>English (or not stated)</option><option value="any" ${CUI.lang === 'any' ? 'selected' : ''}>Any language</option>${langs.map(x => `<option value="${esc(x)}" ${x === CUI.lang ? 'selected' : ''}>Taught in ${esc(x)}</option>`).join('')}`)}
    ${o.states.length > 1 ? sel('cState', 'State or region', `<option value="">All states and regions</option>${o.states.map(x => `<option ${x === CUI.state ? 'selected' : ''}>${esc(x)}</option>`).join('')}`) : ''}
    ${sel('cCity', 'City', `<option value="">All cities</option>${o.cities.map(x => `<option ${x === CUI.city ? 'selected' : ''}>${esc(x)}</option>`).join('')}`)}
    ${sel('cMonth', 'Month', `<option value="">Any month</option>${o.months.map(x => `<option value="${esc(x)}" ${x === CUI.month ? 'selected' : ''}>${esc(monthLabel(x))}</option>`).join('')}`)}</div>
    <div class="fsheet-foot"><button type="button" class="btn primary" data-act="filtersclose">Show sessions</button></div></div><div class="scrim" data-act="filtersclose"></div></div>`;
}
function fact(k, v, note) { return `<div class="fact"><div class="k">${k}</div><div class="v">${v}</div>${note ? `<div class="note">${note}</div>` : ''}</div>`; }
const CHECK = 'Check provider';
function cpdFact(c) {
  if (c.cpdHours > 0 && c.cpdSource) return fact('CPD', esc(c.cpdHours) + ' hours', srcLink(c.cpdSource));
  const rows = (c.cpdByCollege || []).filter(x => x.sourceUrl && x.quote && (!x.appliesTo || String(x.appliesTo).includes(c.id)));
  if (rows.length) return fact('CPD', rows.map(x => `${esc(x.college)}${x.hours ? ' ' + esc(x.hours) + ' h' : x.college === 'RACGP' ? ': pre-approved' : ': recognised'}`).join(' · '), `Check your college · ${srcLink(rows[0].sourceUrl)}`);
  return fact('CPD', CHECK);
}
function feeFact(c) {
  /* the fee, then the source link: curator notes (feeNote, cpdNote, sessionNote) never render (improve item 2) */
  if (c.feeRange && c.feeSource) return fact('Fees', esc(c.feeRange.text), srcLink(c.feeSource));
  const ex = (c.feeExamples || []).filter(x => x.sourceUrl);
  return fact('Fees', CHECK, ex.map(x => srcLink(x.sourceUrl, x.provider + ' ↗')).join(' · '));
}
/* the same kind of certificate from other bodies, and only the recognition statements the catalogue quotes */
function familyPanel(fam, place, lang, cur) {
  const rows = fam.members.map(([id, label]) => ({ c: courseOf(id), label })).filter(x => x.c);
  if (rows.length < 2) return '';
  const rec = HC.recognitionOf(COURSES.cat, fam), where = place ? HC.placeLabel(place) : '';
  const row = ({ c, label }) => { const k = HC.countFor(COURSES.summary[c.id], place, lang), a = HC.countFor(COURSES.summary[c.id], '', 'any'), d = k.n ? new Date(k.next + 'T00:00:00') : null;
    return `<a class="li fam-row${c.id === cur ? ' cur' : ''}${k.n ? '' : ' none'}" href="#/courses/${esc(c.id)}${place ? '?country=' + encodeURIComponent(place) : ''}" ${c.id === cur ? 'aria-current="page"' : ''}>${d ? `<div class="sdate" aria-hidden="true"><b>${d.getDate()}</b><span>${esc(d.toLocaleDateString('en-AU', { month: 'short' }))} ${String(d.getFullYear()).slice(2)}</span></div>` : '<div class="sdate none" aria-hidden="true"><b>–</b></div>'}<div class="grow"><div class="t">${esc(fam.short)} — ${esc(label)}</div><div class="s">${k.n ? `${plural(k.n, 'session')}${place ? ' in ' + esc(where) : ''} · next ${esc(fmtD(k.next))}${k.city ? ', ' + esc(k.city) : ''}` : a.n ? `None${place ? ' in ' + esc(where) : ''} · ${plural(a.n, 'session')} elsewhere` : 'Dates not available yet'}</div></div>${CHEV}</a>`; };
  const here = rows.filter(x => HC.countFor(COURSES.summary[x.c.id], place, lang).n > 0 || x.c.id === cur), away = rows.filter(x => !here.includes(x));
  const main = place && here.length ? here : rows, more = place && here.length ? away : [];
  return `<section class="panel family" aria-label="${esc(fam.label)}"><h3>${esc(fam.label)}</h3><p class="note">Check which your employer accepts.</p>
    <div class="list">${main.map(row).join('')}</div>
    ${more.length ? `<details class="overseas"><summary>Also overseas <span class="tag">${more.length}</span></summary><div class="list">${more.map(row).join('')}</div></details>` : ''}
    ${cur ? rec.map(r => `<p class="note quote">${esc(HC.bodyLabel(r.courseId).replace(/^[^—]*— /, ''))}: “${esc(r.text)}” ${srcLink(r.sourceUrl)}</p>`).join('') : ''}</section>`;
}
function courseView(id) {
  const c = courseOf(id);
  if (!COURSES.cat) return `<a class="back" href="#/courses">← All courses</a><div class="loading" aria-busy="true">Loading…</div>`;
  if (!c) return `<a class="back" href="#/courses">← All courses</a><div class="empty"><h2>Course not found</h2><p><a class="u" href="#/courses">See all courses</a></p></div>`;
  const v = HC.validityOf(c), eq = HC.equivalentLabel(COURSES.cat, c), nz = (COURSES.cat.courses || []).find(x => x.nzEquivalentOf === c.id), ev = (c.audienceEvidence || {}), fv = (c.formatEvidence || {});
  const owner = (c.providers || [])[0] || {}, fam = HC.familyOf(c.id), body = HC.bodyLabel(c.id);
  const head = `<a class="back" href="#/courses">← All courses</a><div class="page-head course-head"><div class="course-plate">${coursePlate(c, 'square')}</div><div>${body ? `<span class="eyebrow">${esc(body)}</span>` : eq ? `<span class="eyebrow">${esc(eq)}</span>` : ''}<h1 class="ch1">${esc(c.name)}</h1><p>${esc(owner.name || '')}${nz ? ` · In New Zealand: <a class="u" href="#/courses/${esc(nz.id)}">${esc(nz.name)}</a>` : ''}</p>${c.providerType === 'commercial' ? '<div class="card-meta"><span class="tag">Commercial</span></div>' : ''}<p class="row"><a class="btn sm" href="#/certs">${icon('cert')} My certificates</a></p></div></div>`
    + (c.userNote ? `<p class="check warn">${esc(c.userNote)}</p>` : '');
  /* key facts first (they decide whether to book), then the sessions, then the longer description */
  const facts = `<div class="facts kfacts">${fact('Length', c.typicalLength ? esc(c.typicalLength) : CHECK)}${fact('Certificate validity', v ? esc(v.years) + ' years' : CHECK, v ? srcLink(v.source) : 'Not confirmed')}${feeFact(c)}${cpdFact(c)}</div>`;
  const about = `<section aria-labelledby="aboutH"><div class="section"><h2 id="aboutH">About</h2></div><div class="facts cfacts">${fact("Who it's for", c.audience ? esc(c.audience) : CHECK, srcLink(ev.sourceUrl))}${fact('Format', c.format ? esc(c.format) : CHECK, srcLink(fv.sourceUrl))}${fact('Renewal', c.recertification ? esc(c.recertification) : CHECK, srcLink((c.recertificationEvidence || {}).sourceUrl))}</div>
    <p class="note">${c.verified === true ? '' : 'Facts not yet reviewed · '}${(c.providers || []).filter(p => p.url).map(p => srcLink(p.url, p.name)).join(' · ')}</p></section>` + (fam ? familyPanel(fam, CUI.country, CUI.lang, c.id) : '');
  const rep = `<p class="note report-line"><button type="button" class="linkbtn" data-act="report" data-kind="course" data-id="${esc(c.id)}">Report a problem</button> · <a class="u" href="/courses/${esc(c.id)}">Link</a></p>`;
  if (!haveSessions(c.id)) return head + facts + '<div class="loading" aria-busy="true">Loading sessions…</div>' + about + rep;
  const ss = HC.filterSessions(COURSES.sessions, { courseId: c.id }, today());
  /* sessions carry their own evidence (provider page, quote, date read), so they show even before the course facts are reviewed */
  if (!ss.length) {
    return head + facts + `<div class="panel nodates"><h2>No dates yet</h2>${c.renameNote ? '<p class="muted">May have been renamed (unconfirmed).</p>' : ''}<div class="row">${(c.providers || []).filter(p => p.url).map(p => extA(p.schedulePage || p.url, 'Check ' + esc(p.name.split(/[(:;]/)[0].trim()))).join('')}</div></div>` + about + rep;
  }
  return head + facts + `<div class="section"><h2>Upcoming sessions</h2></div>${courseFilters()}<div class="list sess-list" id="sessList"></div>
    <p class="note">Checked ${esc(fmtD(ss[0].lastVerified))} · prices not converted · “(inferred)”: end date estimated</p>` + about + rep;
}
/* the page a doctor can open for a session's dates: the course page when the dates came from a provider's booking API */
const seenAt = (s, e) => s && s.coursePage && /\/api\//.test(String(e.sourceUrl)) ? s.coursePage : e.sourceUrl;
function sessionSheet(sid, fallback) {
  const s = sessionById(sid), c = courseOf(s ? s.courseId : fallback && fallback.courseId), e = s ? HC.sessionEvent(s, c) : fallback; if (!e) return;
  if (!CEV.has(e.id) || s) CEV.set(e.id, e);
  const trip = S.trips.find(t => t.confId === e.id), L = links(e), m = s ? sessionMeta(s) : null, name = c ? c.name : e.name, lang = s ? HC.languageLabel(s) : '';
  const opts = s && Array.isArray(s.durationOptions) ? `<div class="section"><h3>Lengths</h3></div><div class="list">${s.durationOptions.map(o => `<div class="li"><div class="grow"><div class="t">${esc(o.days)} day${o.days === 1 ? '' : 's'} · ends ${esc(fmtD(o.end))}</div><div class="s">${o.priceFrom ? esc(money(o.priceFrom, o.currency)) : 'Price: check provider'}${o.seatsStatus === 'closed' ? ' · Booking closed' : ''}</div></div>${extA(o.bookingUrl || o.sourceUrl, 'Book')}</div>`).join('')}</div>` : '';
  const pe = s && s.providerEvidence ? `<p class="note">Price${s.providerEvidence.lastVerified ? ' checked ' + esc(fmtD(s.providerEvidence.lastVerified)) : ''} · ${srcLink(s.providerEvidence.sourceUrl)}</p>` : '';
  const where = s ? placeOf(s) : e.city + ', ' + (e.region || e.country);
  const key = c ? c.id : e.id, lab = dialLabel(e.short || name), sub = range(e) + ' · ' + where;
  const main = `<span class="eyebrow">Course session${c && HC.bodyLabel(c.id) ? ' · ' + esc(HC.bodyLabel(c.id)) : ''}</span><h2>${esc(name)}</h2><p class="dt-line">${esc(e.organiser)} · ${esc(where)}</p>
  <div class="honest"><span class="pill g">Confirmed</span><span>${e.lastVerified ? 'Checked ' + esc(fmtD(e.lastVerified)) : ''}${srcLink(seenAt(s, e)) ? ' · ' + srcLink(seenAt(s, e)) : ''}</span>${s && s.providerType === 'commercial' ? '<span class="pill w">Commercial</span>' : ''}</div>
  ${s ? '' : '<p class="check warn">! No longer listed by the provider</p>'}${lang ? `<p class="check warn">${esc(lang)}</p>` : ''}
  <div class="facts">${fact('When', esc(range(e)), esc(s ? HC.lengthLabel(s) : HC.lengthLabel(e)) + (e.endInferred ? ' · end date inferred' : ''))}${fact('Where', esc(where), e.venue ? esc(e.venue) : 'Venue: check provider')}
    ${fact('Price', m ? esc(m.price) : CHECK, s && s.priceFrom && s.currency && s.currency !== S.profile.currency ? `In ${esc(s.currency)}` : '')}${fact('Places', m && m.seats ? esc(m.seats) : 'Check provider')}${fact('Provider', esc(e.organiser) + (s && s.providerType === 'commercial' ? ' <span class="tag">Commercial</span>' : ''))}${fact('Type', esc(HC.VARIANT_LABEL[e.variant] || 'Full course'), e.cpdVerified ? esc(e.cpdHours) + ' CPD hours' : '')}</div>
  ${opts}${s && s.accessNote ? `<p class="note">${esc(s.accessNote)}</p>` : ''}${pe}
  ${tripSection(e)}
  <div class="row travel"><a class="btn sm" target="_blank" rel="noopener noreferrer" href="${esc(L.flights)}">${icon('plane')} Flights ${icon('ext')}</a><a class="btn sm" target="_blank" rel="noopener noreferrer" href="${esc(L.hotels)}">${icon('bed')} Hotels ${icon('ext')}</a><button class="btn sm" data-act="ics" data-id="${esc(e.id)}">${icon('cal')} Calendar</button>${c ? `<a class="btn sm ghost" href="#/courses/${esc(c.id)}">About course</a>` : ''}</div>`;
  openOverlay(dtFrame({ label: name + ' session', main, bar: '',
    posters: ART ? [ART.dial(key, lab, { size: 'hero', sub })].concat([1, 2, 3, 4].map(v => ART.dial(key + '|' + v, lab, { size: 'square' }))) : [],
    book: s ? dtBook(e, trip ? `<a class="btn primary lg" href="#/trips/${esc(trip.id)}">View trip</a>` : `<button class="btn primary lg" data-act="plancourse" data-id="${esc(s.id)}">Plan trip</button>`, extA(s.bookingUrl, esc(bookLabel(s)), 'btn alt')) : '' }));
}
/* the Courses list: country or region (default: the profile's country), language (default English or not stated), search;
   certificate families grouped with the certifying body named; the rest as cards, most relevant first, paged */
function courseListView() {
  const place = listPlace(), lang = CUI.listLang, q = CUI.q.trim().toLowerCase(), cs = HC.countriesIn(COURSES.summary);
  const tot = HC.courseTotals(COURSES.summary, COURSES.cat), hp = homePlace();
  const placeOpts = [[hp, HC.countryName(hp) + ' (your country)'], ...(hp !== 'AU' ? [['AU', 'Australia']] : []), ...(hp !== 'NZ' ? [['NZ', 'New Zealand']] : []), ['w:Australia and New Zealand', 'Australia and New Zealand'], ...(hp !== 'GB' ? [['GB', 'United Kingdom']] : []), ['w:Europe', 'Europe (all countries)'], ['', 'All countries']]
    .concat(cs.filter(([cc]) => ![hp, 'AU', 'NZ', 'GB'].includes(cc)).map(([cc, n]) => [cc, `${HC.countryName(cc)} (${n})`]).sort((a, b) => a[1].localeCompare(b[1])));
  const langs = HC.languagesIn(COURSES.summary, place).filter(l => l !== 'English');
  const sel = (id, label, opts) => `<label class="sel"><span class="sel-l">${label}</span><select id="${id}" aria-label="${label}">${opts}</select></label>`;
  const nF = (place !== hp ? 1 : 0) + (lang !== 'en' ? 1 : 0);
  const filters = `<div class="filters course-filters"><div class="filter-top"><label class="search">${icon('search')}<input id="cq" type="search" placeholder="Search courses (ALS, ultrasound, IUD…)" aria-label="Search courses" value="${esc(CUI.q)}" autocomplete="off"></label>
    <button type="button" class="btn filt-btn" data-act="filters" aria-expanded="${FS.open}" aria-controls="fsheet">${icon('sliders')} ${esc(place ? HC.placeLabel(place) : 'All countries')}${nF ? `<span class="badge">${nF}</span>` : ''}</button></div>
    <div class="fsheet" id="fsheet" role="group" aria-label="Where and language"><div class="fsheet-head"><span class="grab" aria-hidden="true"></span><h2>Where and language</h2><button type="button" class="icon-btn" data-act="filtersclose" aria-label="Close filters">${icon('x')}</button></div><div class="selects">
    ${sel('cPlace', 'Country or region', placeOpts.map(([v, l]) => `<option value="${esc(v)}" ${v === place ? 'selected' : ''}>${esc(l)}</option>`).join(''))}
    ${sel('cListLang', 'Language', `<option value="en" ${lang === 'en' ? 'selected' : ''}>English (or not stated)</option><option value="any" ${lang === 'any' ? 'selected' : ''}>Any language</option>${langs.map(l => `<option value="${esc(l)}" ${l === lang ? 'selected' : ''}>Taught in ${esc(l)}</option>`).join('')}`)}</div>
    <div class="fsheet-foot"><button type="button" class="btn primary" data-act="filtersclose">Show courses</button></div></div></div><div class="scrim" data-act="filtersclose"></div>`;
  const hits = q ? new Set(HC.searchCourses(COURSES.cat, q, COURSES.summary, { country: homeCountry() }).map(c => c.id)) : null, match = c => !hits || hits.has(c.id);
  const inFam = new Set([].concat(...HC.FAMILIES.map(f => f.members.map(m => m[0]))));
  const here = c => HC.countFor(COURSES.summary[c.id], place, lang).n;
  const fams = HC.FAMILIES.filter(f => f.members.some(([id]) => { const c = courseOf(id); return c && match(c); })).map(f => familyPanel(f, place, lang, '')).join('');
  /* a course shows when it has sessions here, or has none anywhere but names this country (dates not out yet); relevance 0 (ERC) only on request */
  const show = c => match(c) && (here(c) > 0 ? (HC.relevanceOf(c) > 0 || place || lang !== 'en') : !HC.countFor(COURSES.summary[c.id], '', 'any').n && (!place || (c.countries || []).some(cc => HC.inPlace(cc, place))));
  const rest = COURSES.cat.courses.filter(c => !inFam.has(c.id) && show(c))
    .sort((a, b) => HC.relevanceOf(b) - HC.relevanceOf(a) || (here(b) > 0) - (here(a) > 0) || (a.verified === true ? 0 : 1) - (b.verified === true ? 0 : 1) || a.name.localeCompare(b.name));
  /* r3 item 5: course dates the conference list carries (listing "course") are listed here too, one card per course, in the
     place, language and search chosen; and counted in the one dates number below */
  const cdAll = haveRest() ? upcomingAll().filter(c => isCourseDate(c) && (!place || HC.inPlace(c.countryCode, place)) && (lang !== 'en' || inLang(c))) : [], cdN = (NET.counts || window.HoggyStats.homeStats(CONFS, window.HoggyStats.countDay())).courseDates || 0;
  const cdRows = q ? (r => r.exact ? r.rows : [])(HSR.search(cdAll, q, { country: homeCountry() })) : cdAll, cdG = courseDateGroups(cdRows, null, []).cards;
  const cards = rest.slice(0, CUI.lim).map(c => courseCard(c, place, lang)).join('') + (rest.length > CUI.lim ? `<div class="more-row"><button class="btn" data-act="morecourses">Show ${rest.length - CUI.lim} more</button></div>` : '');
  return filters + (fams ? `<div class="section"><h2>Life support and trauma</h2></div><div class="fam-grid">${fams}</div>` : '')
    + (cards || !(q && fams) ? `<div class="section"><h2>${q ? 'Courses matching “' + esc(CUI.q) + '”' : 'Other courses'}${place ? ' · ' + esc(HC.placeLabel(place)) : ''}</h2><span class="count">${plural(rest.length, 'course')}</span></div>`
    + (cards ? `<div class="grid">${cards}</div>` : '<div class="empty"><h2>No other courses here</h2><p style="margin-top:16px"><a class="btn ghost" href="#/list-event">List a session</a></p></div>') : '') /* r4: no "0 courses" after a family matched */
    + (cdG.length ? `<div class="section"><h2 id="cdH2">Listed course dates${place ? ' · ' + esc(HC.placeLabel(place)) : ''}</h2><span class="count">${plural(cdG.length, 'course')} · ${plural(cdRows.length, 'date')}</span></div><div class="grid" aria-labelledby="cdH2">${cdG.slice(0, CUI.lim).map(x => x.html).join('')}</div>` : '')
    + `<p class="note">${n0(tot.sessions + cdN)} course dates · ${n0(tot.types)} course types · ${n0(tot.countries)} countries · checked ${esc(fmtD(COURSES.cat.generated))}</p>`;
}
const n0 = v => Number(v || 0).toLocaleString('en-AU');
function planCourse(sid) {
  const s = sessionById(sid); if (!s) return toast('Session no longer listed');
  const r = HC.planTrip(S.trips, s, courseOf(s.courseId), uid());
  if (r.created) { CEV.set(r.trip.confId, r.trip.event); S.trips.push(r.trip); save(); }
  closeOverlay(); toast(r.created ? 'Trip planned' : 'Already in your trips'); location.hash = '#/trips'; render();
}
const CERT_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
function certDialog(opts = {}) {
  if (!COURSES.cat) return toast('Still loading. Try again');
  const ed = opts.edit ? S.certs.find(x => x.id === opts.edit) : null, v = ed || opts.prefill || {}, cs = COURSES.cat.courses;
  /* r4 item 4: type to find the course (life support first), not a select of 300 */
  const cLabel = c => c ? `${HC.shortName(c)} · ${c.name}` : '';
  simpleDialog(ed ? 'Edit certificate' : 'Add certificate', `${field('ce1q', 'Course', `<input id="ce1q" type="search" autocomplete="off" placeholder="APLS, ALS, EMST…" aria-controls="ce1l" value="${esc(cLabel(courseOf(v.courseId)))}"><input type="hidden" id="ce1" name="courseId" value="${esc(v.courseId || '')}"><ul class="sugg ce-sugg" id="ce1l" role="listbox" aria-label="Courses"></ul>`)}
    <div class="two">${field('ce2', 'Completed on', `<input id="ce2" type="date" name="completed" required max="${today()}" value="${esc(v.completed || '')}">`)}${field('ce3', 'Certificate number (optional)', `<input id="ce3" type="text" name="number" maxlength="40" value="${esc(v.number || '')}">`)}</div>
    <div class="field" id="ceExpWrap"><label for="ce4">Expiry date</label><input id="ce4" type="date" name="expiresEntered" value="${esc(v.expiresEntered || '')}"></div>
    <p class="note" id="ceNote" style="margin:-4px 0 12px"></p>
    ${field('ce5', ed && ed.fileKey ? 'Replace file (optional)' : 'File (optional)', '<input id="ce5" type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp">')}`, async f => {
    const c = courseOf(String(f.get('courseId'))), completed = String(f.get('completed') || ''), entered = String(f.get('expiresEntered') || ''), file = f.get('file');
    if (!c) { toast('Pick a course'); const q = $('#ce1q'); if (q) q.focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(completed) || completed > today()) return toast('Enter a completion date, not in the future');
    const x = HC.expiryFor({ completed, expiresEntered: entered }, c);
    if (!x.expires) return toast('Enter the expiry date');
    if (x.expires < completed) return toast('Expiry is before completion');
    const cert = ed || { id: uid(), created: Date.now() };
    Object.assign(cert, { courseId: c.id, short: HC.shortName(c), courseName: c.name, completed, number: String(f.get('number') || '').trim().slice(0, 40), expiresEntered: x.from === 'user' ? entered : '', expires: x.expires, expiryFrom: x.from, validityYears: x.years || null, validitySource: x.source || '' });
    if (file && file.size) {
      if (!CERT_TYPES.includes(file.type)) return toast('PDF, JPG, PNG or WebP only');
      if (file.size > 15e6) return toast('File over 15 MB');
      const k = 'c-' + cert.id; try { await putFile(k, file, file.name); cert.fileKey = k; cert.fileName = file.name.slice(0, 100); } catch (er) { toast('Couldn\u2019t save the file'); }
    }
    if (!ed) S.certs.push(cert);
    save(); closeOverlay(); toast(ed ? 'Certificate updated' : 'Certificate added'); if (route() !== 'certs') location.hash = '#/certs'; render();
  }, 'Save certificate');
  const sel = $('#ce1'), wrap = $('#ceExpWrap'), inp = $('#ce4'), upd = () => {
    const val = HC.validityOf(courseOf(sel.value)); wrap.hidden = !!val; inp.required = !val;
    $('#ceNote').innerHTML = val ? `Valid ${esc(val.years)} years · ${srcLink(val.source)}` : 'Enter the expiry on your certificate.';
  };
  sel.addEventListener('change', upd); upd();
  const qi = $('#ce1q'), list = $('#ce1l'), fam = [].concat(...HC.FAMILIES.map(f => f.members.map(m => m[0])));
  const draw = () => { const q = qi.value.trim().toLowerCase(), rank = c => { const i = fam.indexOf(c.id); return i < 0 ? 999 : i; };
    const hits = cs.filter(c => !q || cLabel(c).toLowerCase().includes(q)).sort((a, b) => (HC.shortName(b).toLowerCase().startsWith(q) - HC.shortName(a).toLowerCase().startsWith(q)) || rank(a) - rank(b) || cLabel(a).localeCompare(cLabel(b))).slice(0, 8);
    list.innerHTML = hits.map(c => `<li><button type="button" role="option" data-ce="${esc(c.id)}" aria-selected="${c.id === sel.value}"><b>${esc(HC.shortName(c))}</b><small>${esc(c.name)}</small></button></li>`).join('') || '<li class="note">No match</li>'; };
  qi.addEventListener('input', () => { sel.value = ''; draw(); }); qi.addEventListener('focus', draw);
  list.addEventListener('click', e => { const b = e.target.closest('[data-ce]'); if (!b) return; sel.value = b.dataset.ce; qi.value = cLabel(courseOf(sel.value)); list.innerHTML = ''; upd(); });
}
function certItem(x) {
  const ok = COURSES.loaded && haveSessions(x.courseId), near = ok ? HC.nearSessions(COURSES.sessions, x.courseId, myRegion(), today(), 3, homePlace()) : null, reg = myRegion();
  const nearHtml = !ok ? '<p class="note">Loading sessions…</p>' : near.list.length ? `<div class="note">${near.local ? 'Near you (' + esc(reg) + ')' : (reg ? 'None in ' + esc(reg) + ' · soonest elsewhere' : 'Next sessions') }</div>${near.list.map(s => `<button class="near" data-act="session" data-id="${esc(s.id)}"><b>${esc(fmtD(s.start, { day: 'numeric', month: 'short' }))}</b> ${esc(placeOf(s))} · ${esc(s.provider)}</button>`).join('')}<a class="u note" href="${esc(near.local ? findHref(x.courseId) : '#/courses/' + encodeURIComponent(x.courseId))}">All ${esc(x.short || '')} sessions</a>` : '<p class="note">Dates: check provider</p>';
  const days = x.expires ? HC.daysBetween(today(), x.expires) : null;
  return `<article class="panel cert"><div class="cert-top"><div class="thumb plate-thumb">${ART ? ART.dial(x.courseId, dialLabel(x.short || x.courseId), { size: 'mini' }) : icon('cert')}</div><div class="grow"><h3>${esc(x.short || x.courseId)} <span class="cert-name">${esc(x.courseName || '')}</span></h3>
    <div class="s">Completed ${esc(fmtD(x.completed))}${x.number ? ' · No. ' + esc(x.number) : ''}</div>
    <div class="card-meta">${x.expires ? `<span class="exp">${x.st === 'expired' ? 'Expired' : 'Expires'} ${esc(fmtD(x.expires))} (${esc(whenText(x.expires))})</span>` : ''}${statusPill(x.st)}</div>
    <div class="note">${x.expiryFrom === 'catalogue' ? `${esc(x.validityYears)} years from completion${x.validitySource ? ' · ' + srcLink(x.validitySource) : ''}` : 'Expiry entered by you'}</div></div>
    ${days != null && days > 0 ? `<b class="fig sm cert-days">${days < 60 ? days : Math.round(days / 30.44)}<small>${days < 60 ? 'days' : 'months'} left</small></b>` : ''}</div>
    <div class="row cert-acts">${x.fileKey ? `<button class="icon-btn" data-act="opencert" data-id="${esc(x.id)}" aria-label="Download certificate file" title="Download certificate file">${icon('file')}</button>` : ''}<button class="btn sm" data-act="editcert" data-id="${esc(x.id)}">Edit</button><button class="btn sm danger" data-act="rmcert" data-id="${esc(x.id)}">Delete</button></div>
    <div class="cert-near">${nearHtml}</div></article>`;
}

/* ---------- post-render wiring ---------- */
const HOL = (window.HOGGY_HOLIDAYS && window.HOGGY_HOLIDAYS.regions) || [];
const holRegions = code => code === 'AU' ? HOL.filter(r => r.country === 'AU') : code === 'ANZ' ? HOL : HOL.filter(r => r.code === code);
/* the school-holiday regions whose break overlaps this conference (any day of it) */
const holHits = (c, code) => holRegions(code).filter(r => r.holidays.some(h => h.start <= c.end && h.end >= c.start));
/* ---------- "Highest rated by attendees": series with 3+ reviews, by the weighted score (GET /api/top-rated) ---------- */
const TOP_N = { home: 6, discover: 12 };
async function loadTop(spec = '') {
  const r = await api('/api/top-rated?limit=12' + (spec ? '&specialty=' + encodeURIComponent(spec) : ''));
  if (r.error || !Array.isArray(r.series)) return false;
  NET.top[spec] = r.series; return true;
}
function topCard(x, size = 'tall') {
  const c = byId(x.confId); if (!c) return '';
  return `<article class="card topcard" data-act="open" data-id="${esc(c.id)}">
    <div class="art">${plate(c, size)}</div>
    <div class="card-body"><p class="card-when top-score"><span class="stars" aria-hidden="true">${stars(x.avg)}</span> <b>${x.avg.toFixed(1)}</b></p><h3><a class="card-link" href="/conferences/${esc(encodeURIComponent(c.id))}" data-act="open" data-id="${esc(c.id)}" aria-label="${esc(x.title)}: ${esc(x.avg.toFixed(1))} out of 5 from ${esc(plural(x.n, 'review'))}, ${esc(x.verified)} verified">${esc(x.title)}</a></h3>
    <p class="card-where">${esc(c.specialty)} · ${x.upcoming ? 'Next: ' + esc(c.city) + ' · ' + esc(range(c)) : 'Last held ' + esc(c.start.slice(0, 4))}</p>
    <div class="card-meta"><span class="tag top-n">${plural(x.n, 'review')} · ${x.verified} verified</span></div></div></article>`;
}
function topSection() {
  const L = (NET.online && NET.top[''] || []).filter(x => byId(x.confId)).slice(0, TOP_N.home);
  if (!L.length) return '';
  return `<section class="toprated" aria-labelledby="topHomeH"><div class="section"><h2 id="topHomeH">Highest rated by attendees</h2><a href="#/discover" data-act="toplist">See all</a></div>
    <p class="note sec-note">3+ reviews. Verified count in full, others half.</p>
    <div class="grid ex shelf">${L.map(topCard).join('')}</div></section>`;
}
function drawTopList() {
  const el = $('#topList'); if (!el) return;
  if (UI.sort !== 'rating') { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const spec = UI.spec === 'All' ? '' : UI.spec, head = `<div class="section"><h2 id="topH">Highest rated by attendees${spec ? ' · ' + esc(spec) : ''}</h2></div>`;
  if (!NET.online) { el.innerHTML = head + '<p class="note">Scores unavailable. Try again shortly.</p>'; return; }
  const L = NET.top[spec];
  if (!L) { el.innerHTML = head + '<p class="note">Loading scores…</p>'; loadTop(spec).then(ok => { if (ok && route() === 'discover' && UI.sort === 'rating') drawTopList(); }); return; }
  const shown = L.filter(x => byId(x.confId)).slice(0, TOP_N.discover);
  el.innerHTML = head + (shown.length ? `<ol class="toprank">${shown.map((x, i) => `<li><span class="rank" aria-hidden="true">${i + 1}</span>${topCard(x, 'card')}</li>`).join('')}</ol>`
    : `<p class="note top-empty">None with 3 reviews yet · <button type="button" class="linkbtn" data-act="topfind">Review one</button></p>`);
}
const UI = { hol: '', confirmed: '', limit: 48, q: '', spec: 'All', region: '', country: '', city: '', when: '', from: '', to: '', cpd: 0, sort: 'date', do: '', browseAll: false };
/* ---------- Discover: the search pill, the Where/When/Specialty sheet, the filter sheet, specialty tiles ----------
   One state (UI) behind every control; buttons carry data-act="fset" with a key and value, and syncFilters() redraws them. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const REGIONS = [['AU', 'Australia'], ['NZ', 'New Zealand'], ['Asia', 'Asia'], ['Europe', 'Europe'], ['North America', 'North America'], ['Latin America', 'Latin America'], ['Middle East', 'Middle East'], ['Africa', 'Africa']];
const whereKey = () => UI.city ? 'city:' + UI.city : UI.country ? 'country:' + UI.country : UI.region ? 'region:' + UI.region : '';
const whereLabel = () => UI.city || UI.country || (REGIONS.find(r => r[0] === UI.region) || [, ''])[1];
/* S1 (r3): in the search sheet the Australia & NZ switch is a place like the others: one of the two is lit, never both */
const whereOn = v => { const wk = whereKey(); return v === 'anz' ? !wk && scope() === 'ANZ' : v === '' ? !wk && scope() !== 'ANZ' : wk === v; };
const subLine = () => [whereLabel(), whenLabel(), UI.spec !== 'All' ? UI.spec : 'Any specialty'].filter(Boolean).join(' · ');
/* When (item 9): a quick choice or a month range; months carry their year unless it is this one ("Dec", "Mar 2027") */
const WHEN = [['', 'Any time'], ['n3', 'Next 3 months'], ['n6', 'Next 6 months'], ['ty', 'This year'], ['ny', 'Next year']];
const ymLabel = ym => { const [y, m] = String(ym).split('-'); return MONTHS[+m - 1] + (+y === new Date().getFullYear() ? '' : ' ' + y); };
function whenLabel() {
  if (UI.from || UI.to) { const [lo, hi] = UI.from && UI.to && UI.to < UI.from ? [UI.to, UI.from] : [UI.from, UI.to], a = lo && ymLabel(lo), b = hi && ymLabel(hi); return a && b ? (a === b ? a : `${a} – ${b}`) : a ? 'From ' + a : 'Until ' + b; }
  return (WHEN.find(w => w[0] === UI.when) || WHEN[0])[1];
}
const whenOn = () => !!(UI.when || UI.from || UI.to);
/* the months a range can name: this month to the last month any conference starts in */
function ymList() { const d = new Date(), last = upcoming().reduce((a, c) => c.start > a ? c.start : a, ''), out = []; let y = d.getFullYear(), m = d.getMonth(); for (let i = 0; i < 48; i++) { const ym = `${y}-${String(m + 1).padStart(2, '0')}`; if (last && ym > last.slice(0, 7)) break; out.push(ym); if (++m > 11) { m = 0; y++; } } return out; }
const whenPicker = (lab, id) => { const o = ymList().map(x => `<option value="${x}">${esc(ymLabel(x))}</option>`).join('');
  return `<div class="wchips" role="group" aria-labelledby="${lab}">${WHEN.map(([v, l]) => `<button type="button" class="chip" data-act="fset" data-k="when" data-v="${v}" aria-pressed="false">${l}</button>`).join('')}</div>
  <div class="more-sel when-range">${moreSel(id + 'From', 'From', 'from', '<option value="">Any month</option>' + o)}${moreSel(id + 'To', 'To', 'to', '<option value="">Any month</option>' + o)}</div>`; };
const inRegion = (c, r) => r === 'AU' || r === 'NZ' ? c.countryCode === r : r === 'Asia' ? c.region === 'Asia-Pacific' && c.countryCode !== 'AU' && c.countryCode !== 'NZ' : c.region === r;
const specCounts = () => { const m = new Map(); for (const c of upcoming()) m.set(c.specialty, (m.get(c.specialty) || 0) + 1); return m; };
const specPicker = () => { const m = specCounts(), specs = [...m.keys()].sort();
  return `<label class="search fsearch">${icon('search')}<span class="sr-only">Find a specialty</span><input type="search" data-specq placeholder="Search specialties" autocomplete="off"></label>
  <ul class="slist">${['All', ...specs].map(s => `<li><button type="button" data-act="fset" data-k="spec" data-v="${esc(s)}" aria-pressed="false">${s === 'All' ? 'All specialties' : esc(s)}<small>${(s === 'All' ? upcoming().length : m.get(s)).toLocaleString('en-AU')}</small></button></li>`).join('')}</ul>`; };
const moreSel = (id, label, k, opts) => `<label class="sel"><span class="sel-l">${label}</span><select id="${id}" data-fsel="${k}">${opts}</select></label>`;
/* Spotify's "Browse all": a tile per specialty in its poster colour, a small poster tilted off the corner */
function browseTiles() {
  const m = specCounts(), top = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(x => x[0]);
  return (UI.browseAll ? top : top.slice(0, 8)).map(s => { const pal = ART ? ART.palette(s) : ['', '#EAE3D5', '#15130F'], ex = upcoming().find(c => c.specialty === s && dateEv(c) !== 'estimated') || upcoming().find(c => c.specialty === s);
    return `<button type="button" class="tile" data-act="fset" data-k="spec" data-v="${esc(s)}" style="--tg:${pal[1]};--ti:${pal[2]}"><span>${esc(s)}</span>${ex ? `<div class="tile-art" aria-hidden="true">${plate(ex, 'tall')}</div>` : ''}</button>`; }).join('');
}
const filtersOn = () => !!(UI.q.trim() || UI.spec !== 'All' || UI.do || UI.region || UI.country || UI.city || whenOn() || UI.hol || UI.cpd || UI.confirmed);
function setFilter(k, v) {
  if (k === 'spec') UI.spec = UI.spec === v && v !== 'All' ? 'All' : v;
  else if (k === 'when') Object.assign(UI, { when: UI.when === v ? '' : v, from: '', to: '' });
  else if (k === 'region') { Object.assign(UI, { region: v, country: '', city: '' }); if (!v) setScope('any'); }
  else if (k === 'where') { const [t, ...r] = v.split(':'), x = r.join(':'); Object.assign(UI, { region: '', country: '', city: '' }); if (v === 'anz' || v === '') setScope(v === 'anz' ? 'ANZ' : 'any'); else if (whereKey() !== v) UI[t] = x; }
  UI.limit = 48; syncFilters(); results();
}
function syncFilters() {
  const wk = whereKey();
  document.querySelectorAll('[data-act=fset]').forEach(b => { const k = b.dataset.k, v = b.dataset.v;
    const on = k === 'spec' ? UI.spec === v : k === 'when' ? !UI.from && !UI.to && UI.when === v : k === 'region' ? (v ? wk === 'region:' + v : !wk && scope() !== 'ANZ') : k === 'where' ? whereOn(v) : false;
    b.setAttribute('aria-pressed', String(on)); });
  document.querySelectorAll('input[data-fk]').forEach(i => { i.checked = !!UI[i.dataset.fk]; }); { const lg = $('#fLang'); if (lg) lg.checked = !langAll(); }
  document.querySelectorAll('select[data-fsel]').forEach(s => { s.value = String(UI[s.dataset.fsel]); });
  document.querySelectorAll('[data-do]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.do === UI.do)));
  document.querySelectorAll('[data-act=scope]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === scope())));
  const sl = $('#spillSub'); if (sl) sl.textContent = subLine(); const sw = $('#sWhenV'), sp = $('#sSpecV'); if (sw) sw.textContent = whenLabel(); if (sp) sp.textContent = UI.spec !== 'All' ? UI.spec : 'Any specialty';
}
/* the pill's second line opens Where, When and Specialty in one sheet (Airbnb) */
function whereList(q) {
  q = String(q || '').trim().toLowerCase();
  const U = upcoming(), cities = [...new Set(U.map(c => c.city + '|' + c.country))], countries = [...new Set(U.map(c => c.country))];
  const items = !q ? [['anz', 'Australia & NZ', 'Region', 'globe'], ['', 'Anywhere', 'All regions', 'globe']].concat(REGIONS.slice(0, 4).map(([v, l]) => ['region:' + v, l, 'Region', 'globe']))
    : REGIONS.filter(r => r[1].toLowerCase().includes(q)).map(([v, l]) => ['region:' + v, l, 'Region', 'globe'])
      .concat(countries.filter(c => c.toLowerCase().includes(q)).sort().map(c => ['country:' + c, c, 'Country', 'globe']))
      .concat(cities.filter(x => x.toLowerCase().includes(q)).sort().map(x => { const [c, k] = x.split('|'); return ['city:' + c, c, k, 'pin']; })).slice(0, 8);
  return items.length ? items.map(([v, l, s, ic]) => `<li><button type="button" data-act="fset" data-k="where" data-v="${esc(v)}" aria-pressed="${whereOn(v)}"><span class="sic" aria-hidden="true">${icon(ic)}</span><span><b>${esc(l)}</b><small>${esc(s)}</small></span></button></li>`).join('') : '<li class="note">No match</li>';
}
function searchSheet() {
  openOverlay(`<div class="sheet center ssheet" role="dialog" aria-modal="true" aria-label="Search"><button type="button" class="icon-btn close" data-act="close" aria-label="Close">${icon('x')}</button><div class="sbody">
    <section class="sstep" aria-labelledby="sWhereH"><h3 id="sWhereH">Where?</h3><label class="search">${icon('search')}<span class="sr-only">Search destinations</span><input type="search" id="sWhere" placeholder="City, country or region" autocomplete="off" autofocus></label><ul class="sugg" id="sWhereL">${whereList('')}</ul></section>
    <details class="sstep"><summary><h3 id="sWhenH">When</h3><span id="sWhenV">${esc(whenLabel())}</span></summary>${whenPicker('sWhenH', 'sW')}${HOL.length ? '<label class="switch"><span>In AU or NZ school holidays</span><input type="checkbox" role="switch" data-fk="hol"></label>' : ''}</details>
    <details class="sstep"><summary><h3 id="sSpecH">Specialty</h3><span id="sSpecV">${UI.spec !== 'All' ? esc(UI.spec) : 'Any specialty'}</span></summary>${specPicker()}</details>
    <div class="sfoot"><button type="button" class="linkbtn" data-act="clearfilters">Clear all</button><button type="button" class="btn dark" data-act="sshow" id="sShow">Show results</button></div></div></div>`, true);
  pushModal('search'); syncFilters(); results();
}
/* Discover's search and filters live in the address (#/discover?q=…&region=…), so Back, reload and a shared link keep
   them (item 5). Only what differs from the defaults is written. */
const DISC_KEYS = ['q', 'spec', 'region', 'country', 'city', 'when', 'from', 'to', 'hol', 'cpd', 'confirmed', 'sort', 'do'];
const DISC_DEF = { q: '', spec: 'All', region: '', country: '', city: '', when: '', from: '', to: '', hol: '', cpd: 0, confirmed: '', sort: 'date', do: '' };
function discHash() { const u = new URLSearchParams(); for (const k of DISC_KEYS) { const v = k === 'q' ? UI.q.trim() : UI[k]; if (String(v) !== String(DISC_DEF[k])) u.set(k, String(v)); } const t = u.toString().replace(/\+/g, '%20'); return '#/discover' + (t ? '?' + t : ''); }
function readDiscHash(q) { if (![...q.keys()].some(k => DISC_KEYS.includes(k) || k === 'month')) return; for (const k of DISC_KEYS) if (k !== 'do' && k !== 'spec' && k !== 'hol') UI[k] = q.has(k) ? (k === 'cpd' ? +q.get(k) || 0 : q.get(k)) : DISC_DEF[k]; for (const k of ['from', 'to']) if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(UI[k])) UI[k] = ''; if (!['', 'n3', 'n6', 'ty', 'ny'].includes(UI.when)) UI.when = ''; const m = q.get('month'); if (m != null && /^([0-9]|1[01])$/.test(m) && !UI.from && !UI.to) { const d = new Date(), y = d.getFullYear() + (+m < d.getMonth() ? 1 : 0); UI.from = UI.to = y + '-' + String(+m + 1).padStart(2, '0'); } } /* ?month=2 (before item 9): the next March */
/* courses obey the place filter too (r2, N1): a course is in a place when it has an upcoming session there (its summary:
   the cities with sessions, and sessions per country) */
const placeCodes = () => UI.country ? new Set(CONFS.filter(c => c.country === UI.country).map(c => c.countryCode).slice(0, 1)) : UI.region ? new Set(CONFS.filter(c => inRegion(c, UI.region)).map(c => c.countryCode)) : null;
function coursesInPlace(cm) {
  if (!UI.city && !UI.country && !UI.region) return cm;
  const where = UI.city ? { city: UI.city } : { codes: placeCodes() }, out = cm.filter(c => HC.courseInPlace(COURSES.summary[c.id], where));
  if (cm.scores) out.scores = out.map(c => cm.scores[cm.indexOf(c)]);
  return out;
}
/* Course dates in a search (item 8): rows tagged listing "course" are grouped into one card per course, by the acronym in
   the name ("(ATLS)") or else the name without its "(City, date)" tail. A group whose acronym is a catalogue course's short
   name that the search also found folds into that course's card ("+3 listed dates"). Each card opens a sheet of its dates. */
const CDG = new Map();
const cdTail = n => String(n || '').replace(/\s*\([^()]*\b(19|20)\d\d\)\s*$/, '').trim();
const cdKey = c => { const m = String(c.name).match(/\(([A-Z][A-Za-z0-9]{1,7})\)/); return m ? m[1] : cdTail(c.name).toLowerCase(); };
function courseDateGroups(rows, scores, cm) {
  const by = new Map();
  rows.forEach((c, i) => { const k = cdKey(c), g = by.get(k) || { key: k, rows: [], s: 0 }; g.rows.push(c); g.s = Math.max(g.s, scores ? scores[i] : 0); by.set(k, g); });
  const fold = new Map(), cards = [];
  for (const g of by.values()) {
    g.rows.sort((a, b) => a.start.localeCompare(b.start)); CDG.set(g.key, g);
    const into = cm.find(c => HC.shortName(c) === g.key);
    if (into) fold.set(into.id, g); else cards.push({ html: courseDateCard(g), s: g.s });
  }
  return { cards, fold };
}
function courseDateCard(g) {
  const c = g.rows[0], name = g.rows.map(x => cdTail(x.name)).sort((a, b) => a.length - b.length)[0], orgs = [...new Set(g.rows.map(x => x.organiser).filter(Boolean))];
  return `<article class="card course-card" data-act="coursedates" data-id="${esc(g.key)}">
    <div class="art">${plate(c, 'card')}</div>
    <div class="card-body"><p class="card-when"><b>Next ${esc(range(c))}</b> · ${esc(c.city)}</p><h3><a class="card-link" href="/conferences/${esc(encodeURIComponent(c.id))}" data-act="coursedates" data-id="${esc(g.key)}">${esc(name)}</a></h3>
    <p class="card-where">${orgs.length === 1 ? esc(orgs[0]) + ' · ' : ''}${plural(g.rows.length, 'date')}</p>
    <div class="card-meta"><span class="tag">Course</span></div></div></article>`;
}
function courseDatesSheet(key) {
  const g = CDG.get(key); if (!g) return;
  const name = g.rows.map(x => cdTail(x.name)).sort((a, b) => a.length - b.length)[0];
  openOverlay(`<div class="sheet center" role="dialog" aria-modal="true" aria-labelledby="cdH"><div style="padding:22px"><div class="row" style="justify-content:space-between;margin-bottom:12px"><h2 id="cdH" style="font-size:22px;margin:0">${esc(name)}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
    <p class="note" style="margin:0 0 8px">${plural(g.rows.length, 'date')}</p><div class="list">${g.rows.map(c => `<div class="li" style="cursor:pointer" tabindex="0" role="button" data-act="open" data-id="${esc(c.id)}"><div class="grow"><div class="t">${esc(range(c))}</div><div class="s">${esc(c.city)}, ${esc(c.country)}${c.organiser ? ' · ' + esc(c.organiser) : ''}</div></div>${CHEV}</div>`).join('')}</div></div></div>`, true);
}
/* r4 item 1: a list the AU/NZ part can draw by itself (no search, no place outside Australia and New Zealand, the
   Australia & NZ scope) draws at once; the rest of the world loads behind it */
const anzView = () => !UI.q.trim() && !UI.country && !UI.city && (UI.region ? UI.region === 'AU' || UI.region === 'NZ' : scope() === 'ANZ');
function results() {
  if (route() === 'discover' && /^#\/discover(\?|$)/.test(location.hash) && location.hash !== discHash()) history.replaceState(history.state, '', discHash()); /* keeps a sheet's entry marked (N3) */
  if (!DATA.ready || (!haveRest() && !anzView())) { drawTopList(); const R = $('#results'); if (R) { if (REST.failed) { R.removeAttribute('aria-busy'); R.innerHTML = `<div class="empty wide"><h2>Can\u2019t load the list</h2><p style="margin-top:16px"><button class="btn primary" data-act="restretry">Try again</button></p></div>`; $('#count').textContent = ''; return; } R.setAttribute('aria-busy', 'true'); R.innerHTML = skelCards(8); $('#count').textContent = 'Loading…'; } if (DATA.ready) ensureRest().then(ok => { if (ok && route() === 'discover') results(); }); return; }
  if ($('#results')) { $('#results').removeAttribute('aria-busy'); $('#results').classList.toggle('rows', listView() === 'rows'); }
  let L = upcomingAll();
  /* dates typed into the search ("march 2027", "2027") work as the When filter does (item 9); the other words search */
  const dq = HSR.dateQuery(UI.q, today()), q = dq.rest.trim(), HS = window.HoggyStats;
  if (UI.spec !== 'All') L = L.filter(c => c.specialty === UI.spec);
  if (UI.region) L = L.filter(c => inRegion(c, UI.region));
  else if (!q && !UI.country && !UI.city && scope() === 'ANZ') L = L.filter(isANZ); /* the scope (item 4); a search or a place overrides it */
  if (UI.city) L = L.filter(c => c.city === UI.city);
  if (UI.country) L = L.filter(c => c.country === UI.country);
  const wins = [HS.dateWindow({ when: UI.when, from: UI.from, to: UI.to }, today()), dq.window && HS.dateWindow(dq.window, today())].filter(Boolean), past = wins.some(w => w.to < today()); /* S1: a window that has ended */
  for (const w of wins) L = L.filter(c => HS.inWindow(c, w));
  if (UI.hol) L = L.filter(c => holHits(c, UI.hol).length);
  if (UI.cpd) L = L.filter(c => c.cpdVerified && c.cpdHours >= UI.cpd);
  if (UI.confirmed) L = L.filter(c => UI.confirmed === '2' ? dateEv(c) === 'confirmed' : c.datesConfirmed !== false);
  /* other languages (item 19): HL is what the language default hid from this list; the note counts only what it hid from
     what is on screen (r2c, L1) */
  let HL = [], hidLang = 0, langOnly = false; if (!langAll()) { HL = L.filter(c => !inLang(c) && !isCourseDate(c)); L = L.filter(inLang); }
  const CD = L.filter(isCourseDate); L = L.filter(c => !isCourseDate(c)); /* course dates: only a search shows them, as courses (item 8) */
  /* "what do you want to do": still a list of conferences, narrowed to those with something on within 3 days */
  let TM = null;
  if (UI.do && HT) {
    if (!EXP.list) { if ($('#count')) $('#count').textContent = 'Loading…'; $('#results').setAttribute('aria-busy', 'true'); loadExp().then(ok => { $('#results') && $('#results').removeAttribute('aria-busy'); if (ok && route() === 'discover') results(); }); return; }
    TM = new Map(tripSuggest({ interests: [UI.do] }).map(x => [x.conference.id, x])); L = L.filter(c => TM.has(c.id));
  }
  const rowsNow = listView() === 'rows' && matchMedia('(max-width:640px)').matches; /* r3 item 2: rows take the small poster */
  document.body.classList.toggle('disc-q', rowsNow && filtersOn());
  const cardOf = c => { const x = TM && TM.get(c.id); return card(c, x ? (x.matches.length ? x.matches : UI.do === 'ski' ? 'Ski resort' : UI.do === 'beach' ? 'Beach resort' : 'Family-friendly venue') : null, rowsNow ? 'mini' : 'card'); };
  const srt = { date: (a, b) => a.start.localeCompare(b.start), rating: (a, b) => (rating(b) || 0) - (rating(a) || 0), cpd: (a, b) => (b.cpdVerified ? b.cpdHours : 0) - (a.cpdVerified ? a.cpdHours : 0), price: (a, b) => (figPrice(a) || Infinity) - (figPrice(b) || Infinity) || a.start.localeCompare(b.start), match: (a, b) => matchScore(b) - matchScore(a) };
  /* search (lib/search.js): every word must match a field; closest match first unless another sort is chosen. Nothing at all:
     the weakest word is dropped and the rest shown, unless a course matched every word. */
  let cm = [], shown = '', score = null, cg = { cards: [], fold: new Map() };
  if (q) {
    const o = { country: homeCountry(), specialty: S.profile.specialty }, r = HSR.search(L, q, o);
    score = new Map(r.rows.map((c, i) => [c, r.scores[i]]));
    cm = COURSES.cat ? coursesInPlace(HC.searchCourses(COURSES.cat, q, COURSES.summary, o)) : [];
    const cdr = TM ? { rows: [] } : HSR.search(CD, q, o), hr = HL.length && !TM ? HSR.search(HL, q, o) : null;
    hidLang = hr && hr.exact ? hr.rows.length : 0;
    if (r.exact) L = r.rows;
    else if (cm.length || (cdr.exact && cdr.rows.length)) L = [];
    else if (hidLang) { L = hr.rows; langOnly = true; } /* L2: the meeting typed by name is in another language: show it, never a guess */
    else { L = r.rows; shown = r.used.join(' '); if (COURSES.cat) cm = coursesInPlace(HC.searchCourses(COURSES.cat, shown, COURSES.summary, o)); }
    const cdx = cdr.exact || !shown ? cdr : HSR.search(CD, shown, o); /* only rows that match every word used */
    cg = cdx.exact ? courseDateGroups(cdx.rows, cdx.scores, cm) : cg;
    if (UI.sort !== 'date') L.sort(srt[UI.sort]);
  } else { L.sort(srt[UI.sort]); hidLang = TM ? 0 : HL.length; }
  drawTopList();
  if (!$('#results')) return;
  const sr = $('#scopeRow'); if (sr) sr.hidden = !!(q || UI.region || UI.country || UI.city);
  const qn = $('#qnote'); if (qn) { qn.hidden = !shown; qn.textContent = shown ? `No exact match. Showing: ${[shown, dq.said].filter(Boolean).join(' ')}` : ''; }
  const nc = cm.length + cg.cards.length;
  $('#count').textContent = `${L.length.toLocaleString('en-AU')} result${L.length === 1 ? '' : 's'}${nc ? ' · ' + plural(nc, 'course') : ''}${TM ? ` · ${HT.interestOf(UI.do).label.toLowerCase()} within 3 days` : ''}`;
  const ln = $('#langnote'); if (ln) { ln.hidden = !hidLang; ln.innerHTML = !hidLang ? '' : langOnly ? `${plural(hidLang, 'result')} in other languages · <button type="button" class="linkbtn" data-act="langall">Show all languages</button>` : `<button type="button" class="linkbtn" data-act="langall">+${hidLang.toLocaleString('en-AU')} in other languages</button>`; }
  const nf = [UI.region || UI.country || UI.city, whenOn(), langAll(), UI.hol, UI.cpd, UI.confirmed, UI.sort !== 'date', UI.spec !== 'All'].filter(Boolean).length, fn = $('#fN'), show = `Show ${L.length.toLocaleString('en-AU')} result${L.length === 1 ? '' : 's'}`; if (fn) { fn.hidden = !nf; fn.textContent = nf; } for (const b of [$('#fShow'), $('#sShow')]) if (b) b.textContent = show;
  const br = $('#browse'); if (br) br.hidden = filtersOn() || UI.sort !== 'date';
  if (MOTION) MOTION.scan($('#results'));
  /* a search lists courses among the conferences by how well each matched; a conference that matched better comes first */
  const page = L.slice(0, UI.limit), mixed = [];
  /* catalogue courses (with any listed dates folded in) and the courses made of listed dates, closest match first */
  const cc = cm.map((c, i) => ({ html: courseCard(c, undefined, undefined, undefined, cg.fold.get(c.id)), s: cm.scores ? cm.scores[i] : 0 })).concat(cg.cards).sort((a, b) => b.s - a.s);
  if (score && UI.sort === 'date') { let j = 0; for (const c of page) { while (j < cc.length && cc[j].s > (score.get(c) || 0)) mixed.push(cc[j++].html); mixed.push(cardOf(c)); } while (j < cc.length) mixed.push(cc[j++].html); }
  else mixed.push(...cc.map(x => x.html), ...page.map(cardOf));
  $('#results').innerHTML = mixed.join('') + (L.length > UI.limit ? `<div class="more-row"><button class="btn" data-act="more">Show ${L.length - UI.limit} more</button></div>` : '') || (nc ? '' : past ? `<div class="empty wide"><h2>That\u2019s in the past</h2><p style="margin-top:16px"><button class="btn primary" data-act="anytime">Any time</button></p></div>` : q && whereKey() ? `<div class="empty wide"><h2>None in ${esc(whereLabel())}</h2><p style="margin-top:16px"><button class="btn primary" data-act="anywhere">${esc(q.charAt(0).toUpperCase() + q.slice(1))} anywhere</button></p></div>` : `<div class="empty wide"><h2>No conferences match</h2><p style="margin-top:16px"><button class="btn primary" data-act="clearfilters">Clear filters</button></p></div>`);
}
const AFTER = {
  /* Trips and the trip page: the itinerary (and, on a trip page, the airport tables) load after the first paint */
  trips() {
    if (!HI || IT.loading || IT.dataLoading) return;
    const onPage = !!hashParts().parts[1], need = onPage && !IT.data && !IT.dataFailed, stale = (!IT.items && !IT.error) || (NET.user && !IT.error && Date.now() - IT.at > 30e3); /* after an error only "Try again" fetches */
    if (!need && !stale) return;
    if (need) IT.dataLoading = true;
    /* one round, then one re-render: never a loop, even when the server or the tables cannot be reached */
    Promise.all([stale ? itLoad() : null, need ? itData().then(ok => { IT.dataLoading = false; if (!ok) IT.dataFailed = true; }) : null]).then(() => { if (route() === 'trips') bgRender(); });
  },
  home() { if (HI && S.trips.length && (!IT.items || (NET.user && Date.now() - IT.at > 30e3)) && !IT.loading && !IT.error) itLoad().then(() => { if (route() === 'home' && IT.items) bgRender(); }); if ($('#tripShelf') && DATA.ready) loadExp().then(ok => { if (ok && route() === 'home') fillTripShelf(); }); },
  courses() {
    const hp = hashParts().parts; if (hp[1]) needSessions([hp[1]]);
    if (!$('#sessList')) { /* the list page */
      const q = $('#cq'); if (!q) return;
      const keep = () => { const u = new URLSearchParams(); if (CUI.place != null) u.set('country', CUI.place); if (CUI.listLang !== 'en') u.set('lang', CUI.listLang); history.replaceState(null, '', '#/courses' + (u.toString() ? '?' + u : '')); };
      let t = null; q.addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { CUI.q = e.target.value; CUI.lim = 24; render(); const n = $('#cq'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 200); });
      $('#cPlace').addEventListener('change', e => { CUI.place = e.target.value; CUI.listLang = 'en'; CUI.lim = 24; keep(); render(); });
      $('#cListLang').addEventListener('change', e => { CUI.listLang = e.target.value; CUI.lim = 24; keep(); render(); });
      return;
    }
    const keep = () => { const q = new URLSearchParams(); for (const k of ['country', 'state', 'city', 'month']) if (CUI[k]) q.set(k, CUI[k]); if (CUI.lang !== 'en') q.set('lang', CUI.lang); history.replaceState(null, '', '#/courses/' + CUI.course + (q.toString() ? '?' + q : '')); };
    const redraw = () => { keep(); const f = $('.sess-filters'); f.outerHTML = courseFilters(); wire(); sessionList(); };
    const wire = () => {
      $('#cCountry').addEventListener('change', e => { CUI.country = e.target.value; CUI.state = ''; CUI.city = ''; CUI.limit = 25; redraw(); });
      $('#cLang').addEventListener('change', e => { CUI.lang = e.target.value; CUI.limit = 25; redraw(); });
      if ($('#cState')) $('#cState').addEventListener('change', e => { CUI.state = e.target.value; CUI.city = ''; CUI.limit = 25; redraw(); });
      $('#cCity').addEventListener('change', e => { CUI.city = e.target.value; CUI.limit = 25; keep(); sessionList(); });
      $('#cMonth').addEventListener('change', e => { CUI.month = e.target.value; CUI.limit = 25; keep(); sessionList(); });
    };
    wire(); sessionList();
  },
  certs() { needSessions((S.certs || []).map(c => c.courseId)); },
  discover() {
    $('#q').value = UI.q; syncFilters(); results();
    $('#q').addEventListener('input', e => { UI.q = e.target.value; UI.limit = 48; results(); });
    if ($('#doChips')) $('#doChips').addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b) return; UI.do = UI.do === b.dataset.do ? '' : b.dataset.do; UI.limit = 48; history.replaceState(null, '', '#/discover' + (UI.do ? '?do=' + UI.do : '')); syncFilters(); results(); });
  },
  receipts() {
    const dz = $('#drop'); if (!dz) return;
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
    dz.addEventListener('drop', e => { const f = [...e.dataTransfer.files]; if (f.length) receiptDialog({ files: f }); });
    document.querySelectorAll('[data-file]').forEach(async el => { const k = el.dataset.file; if (!k) return; try { const b = await getFile(k); if (b && /^image\//.test(b.type)) { const u = URL.createObjectURL(b); el.innerHTML = `<img alt="" src="${u}">`; } } catch (e) {} });
  },
  settings() {
    if (NET.user && $('#itShares')) shareMod().then(m => m.youPanel()).catch(() => { });
    const pw = $('#pwf'); if (pw) pw.addEventListener('submit', async e => { e.preventDefault(); const f = new FormData(pw), cur = String(f.get('current') || ''), nw = String(f.get('password') || ''), say = t => { $('#pwerr').textContent = t; };
      if (!cur) return say('Enter your current password.'); if (nw.length < PW_MIN) return say(`New password: at least ${PW_MIN} characters.`);
      const b = pw.querySelector('button[type=submit]'); b.disabled = true; const r = await api('/api/password', { method: 'POST', body: { current: cur, password: nw } }); b.disabled = false;
      if (r.error) return say(r.status === 403 ? 'Wrong password' : r.error === 'offline' ? 'Can\u2019t connect. Try again.' : r.error);
      pw.reset(); say(''); toast('Password changed'); });
    wireHospSettings();
  }
};

/* ---------- hospital: organisation, trip approval, study budget, claims to finance ----------
   Optional. Everything here is a server record (lib/hospital-api.js); the synced state blob only keeps the doctor's own
   cost estimate on the trip. Roles are checked again on the server; these checks only decide what to show. */
const HOSP = { org: null, counts: {}, mine: [], claims: [], budget: {}, notes: { unread: 0, items: [] }, pend: null, decided: [], team: null, teamYear: new Date().getFullYear(), finance: null, loaded: false, busy: new Set() };
const HCAN = { approve: ['manager', 'admin'], team: ['manager', 'admin'], finance: ['finance', 'admin'], admin: ['admin'] };
const hcan = what => !!(HOSP.org && HCAN[what].includes(HOSP.org.role));
const inHosp = () => !!(NET.user && HOSP.org);
const hmoney = c => money((c || 0) / 100, HOSP.org ? HOSP.org.currency : S.profile.currency);
const toCents = v => Math.round((+v || 0) * 100);
const COSTS = [['registration', 'Registration'], ['flights', 'Flights'], ['accommodation', 'Accommodation'], ['other', 'Other']];
const ROLE_NAMES = { doctor: 'Doctor', manager: 'Manager', finance: 'Finance', admin: 'Admin' };
const HOSP_ROUTES = [['approvals', 'approve'], ['team', 'team'], ['finance', 'finance']];
const approvalOf = t => HOSP.mine.find(a => a.tripRef === t.id) || null;
const hClaimOf = t => HOSP.claims.find(c => c.tripRef === t.id) || null;
const tripYear = t => { const c = ofTrip(t); return c ? +c.start.slice(0, 4) : new Date().getFullYear(); };
const eventOf = c => ({ name: c.name, city: c.city || '', country: c.country || '', start: c.start, end: c.end || c.start, kind: c.kind === 'course' ? 'course' : 'conference' });
const dayOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const claimsTo = () => EMP().adminEmail || (inHosp() && HOSP.org.claimsEmail) || '';
/* what needs a look: unread notices, plus requests to decide and claims to pay for those roles (Settings badge on phones) */
const hospBadge = () => HOSP.org ? (HOSP.counts.unread || 0) + (hcan('approve') ? HOSP.counts.approvals || 0 : 0) + (hcan('finance') ? HOSP.counts.claims || 0 : 0) : 0;
function resetHosp() { Object.assign(HOSP, { org: null, counts: {}, mine: [], claims: [], budget: {}, notes: { unread: 0, items: [] }, pend: null, decided: [], team: null, finance: null, loaded: false }); HOSP.busy.clear(); }
async function loadHosp() {
  if (!NET.user) return resetHosp();
  const r = await api('/api/org'); if (r.error) return;
  HOSP.org = r.org; HOSP.counts = r.counts || {}; HOSP.loaded = true; HOSP.budget = {};
  if (!r.org) { HOSP.mine = []; HOSP.claims = []; HOSP.notes = { unread: 0, items: [] }; return; }
  const [mine, cl, nt] = await Promise.all([api('/api/approvals/mine'), api('/api/claims/mine'), api('/api/notifications')]);
  if (Array.isArray(mine)) HOSP.mine = mine;
  if (Array.isArray(cl)) { HOSP.claims = cl; syncPaid(); }
  if (!nt.error) HOSP.notes = nt;
}
/* background refresh (every minute with the inbox poll): re-render only when something changed */
async function refreshHosp() { if (!NET.user) return; const sig = () => JSON.stringify([HOSP.org, HOSP.counts, HOSP.mine, HOSP.claims, HOSP.notes.unread]); const a = sig(); await loadHosp(); if (sig() !== a) { if (HOSP_ROUTES.some(([k]) => k === route())) { HOSP.pend = HOSP.team = HOSP.finance = null; } bgRender(); } }
/* finance marked a claim paid: show it on the doctor's receipts too (the server record is the source) */
function syncPaid() {
  let ch = false;
  for (const c of HOSP.claims) {
    if (c.status !== 'paid') continue; const t = S.trips.find(x => x.id === c.tripRef); if (!t) continue;
    S.receipts.forEach(r => { if (r.tripId === t.id && r.status === 'claimed') { r.status = 'paid'; ch = true; } });
    const d = dayOf(c.paid); if (!S.claims[t.id] || S.claims[t.id].paid !== d) { S.claims[t.id] = { ...(S.claims[t.id] || {}), paid: d }; ch = true; }
  }
  if (ch) save();
}
async function loadOnce(key, fn) { if (HOSP.busy.has(key)) return; HOSP.busy.add(key); try { await fn(); } finally { HOSP.busy.delete(key); } }
const loadBudget = year => loadOnce('b' + year, async () => { const r = await api('/api/budget?year=' + year); HOSP.budget[year] = r.error ? false : r; bgRender(); });
const loadApprovals = () => loadOnce('ap', async () => { const [p, d] = await Promise.all([api('/api/approvals'), api('/api/approvals?status=decided')]); HOSP.pend = Array.isArray(p) ? p : []; HOSP.decided = Array.isArray(d) ? d : []; if (route() === 'approvals') bgRender(); });
const loadTeam = y => loadOnce('t' + y, async () => { const r = await api('/api/org/team?year=' + y); HOSP.team = r.error ? { year: y, members: [], error: r.error } : r; if (route() === 'team') bgRender(); });
const loadFinance = () => loadOnce('fin', async () => { const r = await api('/api/claims'); HOSP.finance = Array.isArray(r) ? r : []; if (route() === 'finance') bgRender(); });
const hErr = r => r.error === 'offline' ? 'Can’t connect. Try again.' : r.error;

function budgetCard(year, opts = {}) {
  if (!inHosp()) return '';
  const b = HOSP.budget[year]; if (b === undefined) loadBudget(year);
  const cls = opts.compact ? 'budget compact' : 'panel budget';
  if (!b) return `<section class="${cls}" aria-label="Study budget ${year}"><h3>Study budget ${year}</h3><p class="note">${b === false ? 'Couldn’t load budget.' : 'Loading…'}</p></section>`;
  const used = b.committed + b.spent, pct = b.allowance ? Math.min(100, Math.round(used / b.allowance * 100)) : used ? 100 : 0, over = b.remaining < 0;
  return `<section class="${cls}" aria-label="Study budget ${year}" data-testid="budget-${year}"><div class="budget-head"><h3>Study budget ${year}</h3><span class="note">${esc(HOSP.org.name)}${b.ownAllowance ? ' · your own allowance' : ''}</span></div>
    <dl class="budget-grid">${[['Allowance', b.allowance], ['Committed', b.committed], ['Spent', b.spent], ['Remaining', b.remaining]].map(([k, v]) => `<div class="${k === 'Remaining' ? 'rem' + (over ? ' over' : '') : ''}"><dt>${k}</dt><dd data-k="${k.toLowerCase()}">${hmoney(v)}</dd></div>`).join('')}</dl>
    <div class="bar" aria-hidden="true"><i class="${over ? 'warn' : ''}" style="width:${pct}%"></i></div>
    ${b.pending ? `<p class="note"><b>${hmoney(b.pending)}</b> awaiting approval</p>` : ''}</section>`;
}
function tripHospBox(t) {
  if (!inHosp()) return '';
  const a = approvalOf(t), cl = hClaimOf(t);
  const st = !a ? '<span class="pill">Not requested</span>' : a.status === 'pending' ? '<span class="pill w">Awaiting approval</span>' : a.status === 'approved' ? '<span class="pill g">Approved</span>' : '<span class="pill b">Not approved</span>';
  const cst = cl ? `<span class="pill ${cl.status === 'paid' ? 'g' : 'w'}">${cl.status === 'paid' ? 'Claim paid ' + esc(fmtD(dayOf(cl.paid))) : 'Claim with finance'}</span>` : '';
  const who = a && a.decidedBy ? ' by ' + esc(a.decidedBy) : '';
  const msg = !a ? '' : a.status === 'pending' ? `Sent ${esc(fmtD(dayOf(a.updated)))}` : a.status === 'approved' ? `Approved${who}${a.comment ? ': “' + esc(a.comment) + '”' : ''}` : `Not approved${who}: “${esc(a.comment)}”`;
  const btn = !a ? `<button class="btn sm primary" data-act="reqapproval" data-id="${esc(t.id)}">Request approval</button>` : a.status === 'rejected' ? `<button class="btn sm primary" data-act="reqapproval" data-id="${esc(t.id)}">Edit and resubmit</button>` : '';
  return `<div class="hosp-box" data-testid="trip-approval"><div class="row" style="justify-content:space-between"><div class="pills">${st}${a ? `<span class="pill">Estimate ${hmoney(a.estimateCents)}</span>` : ''}${cst}</div>${btn}</div>${msg ? `<p class="note" style="margin:8px 0 0" data-testid="approval-msg">${msg}</p>` : ''}${budgetCard(tripYear(t), { compact: true })}</div>`;
}
function approvalDialog(tripId) {
  const t = S.trips.find(x => x.id === tripId), c = t && ofTrip(t); if (!c || !inHosp()) return;
  const a = approvalOf(t), cur = HOSP.org.currency, lv = (S.leave || {})[c.id] || {}, sum = ty => (t.bookings || []).filter(b => b.type === ty).reduce((x, b) => x + (+b.amount || 0), 0);
  /* reuse what Hoggy already has: the last request, the trip's own estimate, the study-leave draft, then logged bookings */
  const pre = a ? Object.fromEntries(COSTS.map(([k]) => [k, (a.costs[k] || 0) / 100])) : t.estimate || lv.est || { registration: sum('Registration'), flights: sum('Flight'), accommodation: sum('Hotel'), other: sum('Transport') };
  const b = HOSP.budget[tripYear(t)];
  simpleDialog(a ? 'Edit and resubmit' : 'Request approval', `<p class="note" style="margin:0 0 12px">${esc(c.name)} · ${esc(range(c))}</p>
    ${a && a.status === 'rejected' ? `<p class="check bad" style="margin:0 0 12px">✕ ${esc(a.comment)}</p>` : ''}
    <div class="two">${COSTS.map(([k, l]) => field('ap-' + k, `${l} (${esc(cur)})`, `<input id="ap-${k}" type="number" min="0" step="0.01" inputmode="decimal" name="${k}" value="${+pre[k] ? esc(pre[k]) : ''}">`)).join('')}</div>
    ${field('ap-note', 'Note (optional)', `<textarea id="ap-note" name="note" rows="3" maxlength="500">${esc(a ? a.note : '')}</textarea>`)}
    <p class="note">${b ? `${esc(tripYear(t))} budget left: ${hmoney(b.remaining)} · ` : ''}Estimates only</p>`, async f => {
    const costs = Object.fromEntries(COSTS.map(([k]) => [k, toCents(f.get(k))])), btn = $('#sf button[type=submit]');
    if (!Object.values(costs).some(v => v > 0)) return toast('Add a cost');
    if (btn) btn.disabled = true;
    const r = await api('/api/approvals', { method: 'POST', body: { tripRef: t.id, confId: c.id, event: eventOf(c), costs, note: String(f.get('note') || '') } });
    if (r.error) { if (btn) btn.disabled = false; return toast(hErr(r)); }
    t.estimate = Object.fromEntries(COSTS.map(([k]) => [k, costs[k] / 100])); save();
    await loadHosp(); closeOverlay(); render();
    toast(r.approvers ? (a ? 'Resubmitted for approval' : 'Sent for approval') : 'Saved. No approver yet: ask your admin');
  }, a ? 'Resubmit' : 'Send request');
}
function notesList(max = 5) {
  const items = (HOSP.notes.items || []).slice(0, max); if (!items.length) return '';
  return `<div class="list notes">${items.map(n => `<div class="li${n.seen ? '' : ' unread'}"><div class="grow"><div class="t" style="font-weight:${n.seen ? 500 : 650}">${esc(n.text)}</div><div class="s">${esc(fmtD(dayOf(n.created)))}</div></div>${n.link && /^#\/[a-z]+$/.test(n.link) ? `<a class="btn sm ghost" href="${esc(n.link)}">Open</a>` : ''}</div>`).join('')}</div>${HOSP.notes.unread ? '<p style="margin-top:8px"><button class="btn sm ghost" data-act="hnotesread">Mark all read</button></p>' : ''}`;
}
function hospLinks() {
  const n = HOSP.counts || {};
  return [hcan('approve') ? `<a class="btn sm" href="#/approvals">${icon('check')} Approvals${n.approvals ? ` <span class="pill w">${n.approvals}</span>` : ''}</a>` : '', hcan('team') ? `<a class="btn sm" href="#/team">${icon('users')} Team</a>` : '', hcan('finance') ? `<a class="btn sm" href="#/finance">${icon('claim')} Finance claims${n.claims ? ` <span class="pill w">${n.claims}</span>` : ''}</a>` : ''].filter(Boolean).join('');
}
/* Home: the study budget for the next trip's year (or this year) and what the hospital needs from you */
function hospHome() {
  if (!inHosp()) return '';
  const nextT = S.trips.filter(t => ofTrip(t) && ofTrip(t).end >= today()).sort((a, b) => ofTrip(a).start.localeCompare(ofTrip(b).start))[0], y = nextT ? tripYear(nextT) : new Date().getFullYear(), links = hospLinks();
  return `<div class="hosp-home">${budgetCard(y)}<section class="panel" aria-labelledby="hhH"><h3 id="hhH">${esc(HOSP.org.name)} <span class="pill">${esc(ROLE_NAMES[HOSP.org.role])}</span></h3>${links ? `<div class="row" style="margin-bottom:10px">${links}</div>` : ''}${notesList(3) || '<p class="note" style="margin:0">Nothing new</p>'}</section></div>`;
}
/* Settings, "Your hospital": join with a code, create one, or (members) see it, open the role pages, and (admins) manage it */
function hospPanel() {
  if (!NET.online) return '';
  const head = '<h3>Your hospital</h3>';
  if (!NET.user) return `<div class="panel" id="hosp">${head}<p style="color:var(--muted);margin-bottom:12px">Optional. Approvals, budgets, claims.</p><button class="btn" data-act="signin">Sign in</button></div>`;
  if (!HOSP.loaded) return `<div class="panel" id="hosp">${head}<p class="note">Loading…</p></div>`;
  if (!HOSP.org) return `<div class="panel" id="hosp">${head}<p style="color:var(--muted);margin-bottom:12px">Optional. Approvals, budgets, claims.</p>
    <form id="hjoin" class="hform"><div class="field"><label for="hj">Join with a code</label><input id="hj" name="code" type="text" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH" required></div><button class="btn primary" type="submit">Join hospital</button></form>
    <details class="hnew"><summary>Set up a hospital</summary><form id="hnew" style="margin-top:10px"><p class="note" style="margin:0 0 10px">You’ll be its admin.</p>
      ${field('hn1', 'Hospital or health service', '<input id="hn1" name="name" type="text" maxlength="120" required>')}
      ${field('hn2', 'Claims email (finance)', '<input id="hn2" name="claimsEmail" type="email" maxlength="254" placeholder="claims@hospital.example">')}
      <div class="two">${field('hn3', 'Yearly study allowance per doctor', '<input id="hn3" name="allowance" type="number" min="0" step="1" inputmode="numeric" placeholder="0">')}${field('hn4', 'Currency', `<select id="hn4" name="currency">${['AUD', 'NZD', 'USD', 'GBP', 'EUR', 'CAD', 'SGD'].map(s => `<option ${s === S.profile.currency ? 'selected' : ''}>${s}</option>`).join('')}</select>`)}</div>
      <button class="btn primary" type="submit">Create hospital</button></form></details></div>`;
  const o = HOSP.org, links = hospLinks();
  return `<div class="panel" id="hosp">${head}<div class="li" style="padding:0 0 12px"><div class="grow"><div class="t" data-testid="hosp-name">${esc(o.name)}</div><div class="s">${esc(ROLE_NAMES[o.role])} · claims to ${o.claimsEmail ? esc(o.claimsEmail) : 'no email set'} · ${hmoney(o.defaultAllowanceCents)} a year each</div></div></div>
    ${links ? `<div class="row" style="margin-bottom:12px">${links}</div>` : ''}
    ${notesList(5)}
    ${hcan('admin') ? `<h3 style="margin:16px 0 6px;font-size:15px">Join code</h3><div class="copybox"><span style="flex:1" data-testid="join-code">${esc(o.joinCode)}</span><button class="icon-btn" data-act="copy" data-v="${esc(o.joinCode)}" aria-label="Copy join code">${icon('copy')}</button></div><p class="note">Colleagues join as doctors. <button class="btn sm ghost" data-act="hcode">New code</button></p>
      <details class="hnew"><summary>Hospital settings</summary><form id="hset" style="margin-top:10px">${field('hs1', 'Name', `<input id="hs1" name="name" type="text" maxlength="120" required value="${esc(o.name)}">`)}${field('hs2', 'Claims email (finance)', `<input id="hs2" name="claimsEmail" type="email" maxlength="254" value="${esc(o.claimsEmail)}">`)}${field('hs3', `Yearly study allowance per doctor (${esc(o.currency)})`, `<input id="hs3" name="allowance" type="number" min="0" step="1" value="${esc(o.defaultAllowanceCents / 100)}">`)}<button class="btn primary" type="submit">Save hospital</button></form></details>` : ''}
    <p style="margin-top:14px"><button class="btn sm danger" data-act="hleave">Leave hospital</button></p></div>`;
}
const gate = (title, who) => `<div class="page-head"><div><h1>${esc(title)}</h1></div></div><div class="empty"><h2>${!NET.user ? 'Sign in first' : !HOSP.loaded ? 'Loading…' : HOSP.org ? `For ${who} only` : 'Join a hospital first'}</h2><p>${HOSP.org ? `You are ${esc(ROLE_NAMES[HOSP.org.role])} at ${esc(HOSP.org.name)}.` : 'Set one up in Settings.'}</p><p style="margin-top:16px"><a class="btn" href="#/settings">Settings</a></p></div>`;
function miniBudget(b, extra) { return b ? `<dl class="budget-grid sm">${[['Allowance', b.allowance], ['Committed', b.committed], ['Spent', b.spent], ['Remaining', b.remaining]].map(([k, v]) => `<div class="${k === 'Remaining' && v < 0 ? 'over' : ''}"><dt>${k} ${esc(b.year)}</dt><dd>${hmoney(v)}</dd></div>`).join('')}${extra || ''}</dl>` : ''; }
function approvalCard(a) {
  const ev = a.event || {}, after = a.budget ? a.budget.remaining - a.estimateCents : null;
  return `<article class="panel ap-card" data-testid="approval-req" data-doctor="${esc(a.doctor)}"><div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap"><div style="min-width:0"><h3 style="margin:0">${esc(a.doctor)}</h3><div class="s" style="color:var(--muted)">${esc(ev.name)}${ev.city ? ' · ' + esc(ev.city) : ''} · ${esc(range(ev))}</div></div><div class="ap-total">${hmoney(a.estimateCents)}</div></div>
    <div class="pills" style="margin-top:10px">${COSTS.filter(([k]) => (a.costs || {})[k]).map(([k, l]) => `<span class="pill">${l} ${hmoney(a.costs[k])}</span>`).join('')}<span class="pill">Asked ${esc(fmtD(dayOf(a.updated)))}</span></div>
    ${a.note ? `<p class="note">“${esc(a.note)}”</p>` : ''}
    ${miniBudget(a.budget, after === null ? '' : `<div class="${after < 0 ? 'over' : ''}"><dt>Left if approved</dt><dd>${hmoney(after)}</dd></div>`)}
    ${a.mine ? '<p class="note">Your request. Another manager decides.</p>' : `<div class="field" style="margin-top:12px"><label for="apc-${a.id}">Comment (needed to reject)</label><textarea id="apc-${a.id}" rows="2" maxlength="1000"></textarea></div><div class="row"><button class="btn primary" data-act="apdecide" data-id="${a.id}" data-v="approve">Approve</button><button class="btn danger" data-act="apdecide" data-id="${a.id}" data-v="reject">Reject</button></div>`}</article>`;
}
Object.assign(VIEWS, {
  approvals() {
    if (!hcan('approve')) return gate('Approvals', 'managers and admins');
    if (HOSP.pend === null) loadApprovals();
    const head = `<div class="page-head"><div><h1>Approvals</h1></div></div>`;
    if (HOSP.pend === null) return head + '<div class="loading" aria-busy="true">Loading…</div>';
    return head + (HOSP.pend.length ? HOSP.pend.map(approvalCard).join('') : '<div class="empty"><h2>Nothing waiting</h2></div>')
      + (HOSP.decided.length ? `<div class="section"><h2>Decided recently</h2></div><div class="panel"><div class="list">${HOSP.decided.map(a => `<div class="li"><div class="grow"><div class="t">${esc(a.doctor)} · ${esc((a.event || {}).name)}</div><div class="s">${a.status === 'approved' ? 'Approved' : 'Not approved'}${a.decidedBy ? ' by ' + esc(a.decidedBy) : ''} · ${esc(fmtD(dayOf(a.decided)))}${a.comment ? ' · “' + esc(a.comment) + '”' : ''}</div></div><div class="amt">${hmoney(a.estimateCents)}</div></div>`).join('')}</div></div>` : '');
  },
  team() {
    if (!hcan('team')) return gate('Team', 'managers and admins');
    const y = HOSP.teamYear, T = HOSP.team && HOSP.team.year === y ? HOSP.team : null; if (!T) loadTeam(y);
    const head = `<div class="page-head"><div><h1>Team</h1><p class="note">Default ${hmoney(HOSP.org.defaultAllowanceCents)} a year</p></div><nav class="seg" aria-label="Budget year"><button class="linkbtn" data-act="teamyear" data-v="-1" aria-label="Previous year">← ${y - 1}</button><a aria-current="page">${esc(y)}</a><button class="linkbtn" data-act="teamyear" data-v="1" aria-label="Next year">${y + 1} →</button></nav></div>`;
    if (!T) return head + '<div class="loading" aria-busy="true">Loading…</div>';
    if (T.error) return head + `<div class="empty"><p>${esc(T.error)}</p></div>`;
    return head + T.members.map(m => { const b = m.budget;
      return `<article class="panel team-row" data-testid="team-member" data-email="${esc(m.email)}"><div class="row" style="justify-content:space-between;align-items:flex-start"><div style="min-width:0"><h3 style="margin:0;overflow-wrap:anywhere">${esc(m.name || m.email)}${m.me ? ' <span class="pill">You</span>' : ''}</h3><div class="s" style="color:var(--muted);overflow-wrap:anywhere">${esc(m.email)}</div></div>
        ${T.canAdmin ? `<label class="role-pick">Role <select data-role-user="${m.userId}" aria-label="Role for ${esc(m.name || m.email)}">${Object.entries(ROLE_NAMES).map(([k, l]) => `<option value="${k}" ${k === m.role ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : `<span class="pill">${esc(ROLE_NAMES[m.role])}</span>`}</div>
        ${miniBudget(b, b.pending ? `<div><dt>Waiting</dt><dd>${hmoney(b.pending)}</dd></div>` : '')}
        <div class="row allow-row"><label class="from-field" for="al-${m.userId}">Allowance ${esc(y)} (${esc(T.currency)}) <input id="al-${m.userId}" type="number" min="0" step="1" inputmode="numeric" value="${b.ownAllowance ? esc(b.allowance / 100) : ''}" placeholder="${esc(T.defaultAllowanceCents / 100)} (default)"></label><button class="btn sm" data-act="setallow" data-id="${m.userId}">Save</button>${b.ownAllowance ? `<button class="btn sm ghost" data-act="resetallow" data-id="${m.userId}">Use default</button>` : ''}${T.canAdmin && !m.me ? `<button class="btn sm danger" data-act="rmmember" data-id="${m.userId}" data-v="${esc(m.name || m.email)}">Remove</button>` : ''}</div></article>`; }).join('');
  },
  finance() {
    if (!hcan('finance')) return gate('Finance claims', 'finance and admins');
    if (HOSP.finance === null) loadFinance();
    const head = `<div class="page-head"><div><h1>Finance claims</h1><p class="note">Hoggy doesn’t move money.</p></div></div>`;
    if (HOSP.finance === null) return head + '<div class="loading" aria-busy="true">Loading…</div>';
    const row = c => `<div class="li fin-row" data-testid="fin-claim" data-doctor="${esc(c.doctor)}"><div class="grow"><div class="t">${esc(c.doctor)} · ${esc((c.event || {}).name)}</div><div class="s">${esc(range(c.event || {}))} · submitted ${esc(fmtD(dayOf(c.submitted)))} · ${plural(c.receipts, 'receipt')}${c.approval === 'approved' ? ' · approved trip' : ' · no approval on file'}</div></div><div style="text-align:right"><div class="amt">${hmoney(c.totalCents)}</div>${c.status === 'paid' ? `<span class="status paid">Paid ${esc(fmtD(dayOf(c.paid)))}</span>` : c.mine ? '<span class="note">Your claim: someone else marks it paid</span>' : `<button class="btn sm primary" data-act="markpaid" data-id="${c.id}" data-v="${esc(c.doctor)}">Mark paid</button>`}</div></div>`;
    const todo = HOSP.finance.filter(c => c.status === 'submitted'), done = HOSP.finance.filter(c => c.status === 'paid');
    return head + `<div class="panel"><h3>To pay (${todo.length})</h3>${todo.length ? `<div class="list">${todo.map(row).join('')}</div>` : '<p class="note" style="margin:0">Nothing waiting.</p>'}</div>` + (done.length ? `<div class="panel"><h3>Paid</h3><div class="list">${done.map(row).join('')}</div></div>` : '');
  }
});
Object.assign(ROUTES, { approvals: ['Approvals', 'check', true], team: ['Team', 'users', true], finance: ['Finance claims', 'claim', true] });
async function hospAct(a, el, id) {
  if (a === 'reqapproval') return approvalDialog(id);
  if (a === 'hnotesread') { await api('/api/notifications/read', { method: 'POST' }); await loadHosp(); render(); return; }
  if (a === 'hcode') { if (!(await ask('New join code?\n\nThe old one stops working.', 'New code'))) return; const r = await api('/api/org/code', { method: 'POST' }); if (r.error) return toast(hErr(r)); HOSP.org = r.org; render(); toast('New join code ready'); return; }
  if (a === 'hleave') { if (!(await ask(`Leave ${HOSP.org.name}? Requests and claims stay with the hospital.`, 'Leave', true))) return; const r = await api('/api/org/leave', { method: 'POST' }); if (r.error) return toast(hErr(r)); resetHosp(); await loadHosp(); render(); toast(r.deleted ? 'Hospital removed (last member)' : 'Left hospital'); return; }
  if (a === 'apdecide') {
    const v = el.dataset.v, ta = $('#apc-' + id), comment = ta ? ta.value.trim() : '';
    if (v === 'reject' && !comment) { toast('Add a comment to reject'); if (ta) ta.focus(); return; }
    el.disabled = true; const r = await api('/api/approvals/' + id, { method: 'POST', body: { action: v, comment } });
    if (r.error) { el.disabled = false; return toast(hErr(r)); }
    const x = (HOSP.pend || []).find(p => String(p.id) === String(id)); HOSP.pend = null; await loadHosp(); render();
    toast((v === 'approve' ? 'Approved: ' : 'Not approved: ') + (x ? x.doctor : '')); return;
  }
  if (a === 'teamyear') { HOSP.teamYear += +el.dataset.v; HOSP.team = null; render(); return; }
  if (a === 'setallow' || a === 'resetallow') {
    const inp = $('#al-' + id), v = a === 'resetallow' || !inp || inp.value === '' ? null : Math.round(+inp.value * 100);
    if (v !== null && !(v >= 0)) return toast('Enter 0 or more');
    const r = await api('/api/org/allowance', { method: 'POST', body: { userId: +id, year: HOSP.teamYear, allowanceCents: v } }); if (r.error) return toast(hErr(r));
    HOSP.team = null; HOSP.budget = {}; render(); toast(v === null ? 'Using default' : 'Allowance saved'); return;
  }
  if (a === 'rmmember') { if (!(await ask(`Remove ${el.dataset.v} from ${HOSP.org.name}?`, 'Remove', true))) return; const r = await api('/api/org/members/' + id, { method: 'POST', body: { action: 'remove' } }); if (r.error) return toast(hErr(r)); HOSP.team = null; render(); toast('Removed'); return; }
  if (a === 'markpaid') { if (!(await ask(`Mark ${el.dataset.v}'s claim paid?`, 'Mark paid'))) return; el.disabled = true; const r = await api('/api/claims/' + id + '/paid', { method: 'POST' }); if (r.error) { el.disabled = false; return toast(hErr(r)); } HOSP.finance = null; await loadHosp(); render(); toast('Marked paid'); return; }
}
function wireHospSettings() {
  const on = (sel, fn) => { const f = $(sel); if (f) f.addEventListener('submit', async e => { e.preventDefault(); const b = f.querySelector('button[type=submit]'); b.disabled = true; try { await fn(new FormData(f)); } finally { if (b.isConnected) b.disabled = false; } }); };
  const done = async (r, msg) => { if (r.error) return toast(hErr(r)); await loadHosp(); render(); toast(msg); const p = $('#hosp'); if (p) p.scrollIntoView({ block: 'start' }); };
  on('#hjoin', async f => { const r = await api('/api/org/join', { method: 'POST', body: { code: String(f.get('code') || '') } }); await done(r, r.org ? 'You joined ' + r.org.name : ''); });
  on('#hnew', async f => { const r = await api('/api/org', { method: 'POST', body: { name: String(f.get('name') || ''), claimsEmail: String(f.get('claimsEmail') || ''), defaultAllowanceCents: toCents(f.get('allowance')), currency: String(f.get('currency') || S.profile.currency) } }); await done(r, 'Hospital created'); });
  on('#hset', async f => { const r = await api('/api/org/settings', { method: 'POST', body: { name: String(f.get('name') || ''), claimsEmail: String(f.get('claimsEmail') || ''), defaultAllowanceCents: toCents(f.get('allowance')) } }); await done(r, 'Hospital saved'); });
}
document.addEventListener('change', async e => {
  const s = e.target.closest && e.target.closest('[data-role-user]'); if (!s) return;
  const r = await api('/api/org/members/' + s.dataset.roleUser, { method: 'POST', body: { role: s.value } });
  if (r.error) toast(hErr(r)); else toast('Role changed');
  HOSP.team = null; await loadHosp(); render();
});

/* ---------- overlays ---------- */
function openOverlay(html, center) {
  const o = $('#overlay'), wasOpen = !o.hidden, sh = o.querySelector('.sheet'), top = sh ? sh.scrollTop : 0, act = document.activeElement, actKey = act && o.contains(act) ? act.getAttribute('data-act') || act.id : '';
  o.className = 'overlay' + (center ? ' c' : '') + (wasOpen ? ' still' : ''); o.innerHTML = html;
  if (!wasOpen) { o.hidden = false; o._prev = document.activeElement; document.body.style.overflow = 'hidden'; $('.app').inert = true; const f = o.querySelector('[autofocus],button.close') || o.querySelector('.sheet [data-act=close],.sheet button,.sheet a[href],.sheet input'); f && f.focus({ preventScroll: true }); return; }
  const af = o.querySelector('[autofocus]'); if (af && !o.contains(document.activeElement)) af.focus({ preventScroll: true });
  /* re-render of an open dialog: keep scroll position and focus, no re-animation */
  const ns = o.querySelector('.sheet'); if (ns) ns.scrollTop = top;
  const back = actKey && (o.querySelector(`[data-act="${CSS.escape(actKey)}"]`) || document.getElementById(actKey)); if (back) back.focus({ preventScroll: true });
}
/* ---------- Back goes back (improve item 5) ----------
   Opening a conference pushes #/conference/<id> on top of the page it was opened from (SHEET.under), so the phone's Back,
   the edge swipe and the browser button close the sheet and leave that page as it was: same list, search, filters and
   scroll (nothing re-renders). Closing it with X, Escape, the scrim or a drag goes back the same way. Code that closes the
   sheet and then goes somewhere else (Plan trip) swaps the entry for the page underneath instead. */
const SHEET = { under: null, hash: null };
function openConf(id) {
  const h = '#/conference/' + encodeURIComponent(id);
  if (SHEET.hash && location.hash === SHEET.hash) history.replaceState(null, '', h); /* one conference to another: same entry */
  else if (location.hash !== h) { SHEET.under = location.hash; history.pushState(null, '', h); } /* '' (no hash) is a page too (F9) */
  SHEET.hash = h; SHEET.back = null; detail(id);
}
/* the address of the page under the sheet ('' = the bare site address) */
const underUrl = () => SHEET.under || location.pathname + location.search;
function dismissSheet() {
  if (MODAL.kind && history.state && history.state.hoggySheet === MODAL.kind) { MODAL.kind = null; MODAL.stale = location.href; closeOverlay(true); history.back(); return; } /* search sheet, sign-in (F10); the page keeps what was chosen in it (N3) */
  if (SHEET.hash && location.hash === SHEET.hash && !$('#overlay').hidden) history.back(); else closeOverlay();
}
/* ---------- Back closes the filter sheet, the search sheet and sign-in too (F10) ----------
   Opening one adds an entry with the same address (history.state.hoggySheet); Back (popstate) closes it. Closing it with
   X, Escape or the scrim goes back the same way; code that closes it and moves on swaps the entry instead. */
const MODAL = { kind: null };
function pushModal(kind) { if (MODAL.kind) return; MODAL.kind = kind; MODAL.base = location.href; history.pushState({ hoggySheet: kind }, '', location.href); }
window.addEventListener('popstate', () => {
  if (MODAL.stale) { const h = MODAL.stale; MODAL.stale = null; history.replaceState(null, '', h); return; } /* N3, below */
  if (!MODAL.kind || (history.state && history.state.hoggySheet === MODAL.kind)) return;
  const k = MODAL.kind; MODAL.kind = null; if (k === 'filters') filterSheet(false, true); else closeOverlay(true);
  if (location.href === MODAL.base && route() === 'discover' && /^#\/discover(\?|$)/.test(location.hash)) history.replaceState(null, '', discHash()); /* Back closed it: the filters chosen in it stay (N3); a new address is left alone */
});
/* r4 item 2 (backlog 16): no browser pop-ups. ask() is a Hoggy sheet: true for the main button, false for the other,
   null when closed (X, Escape, the scrim) */
const ASK = { res: null };
function ask(text, ok = 'OK', danger = false, no = 'Cancel') {
  const [t, ...more] = String(text).split('\n\n');
  return new Promise(res => { if (ASK.res) ASK.res(null); ASK.res = res;
    openOverlay(`<div class="sheet center ask" role="alertdialog" aria-modal="true" aria-labelledby="askH" aria-describedby="askD"><div style="padding:22px"><h2 id="askH" style="font-size:20px;margin:0 0 8px">${esc(t)}</h2><p class="note" id="askD" style="margin:0 0 18px">${esc(more.join(' '))}</p><div class="row" style="justify-content:flex-end;gap:8px"><button type="button" class="btn" data-act="askno">${esc(no)}</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-act="askok" autofocus>${esc(ok)}</button></div></div></div>`, true); });
}
function answer(v) { const r = ASK.res; ASK.res = null; closeOverlay(); if (r) r(v); }
/* r4 item 4: every password field gets a Show toggle (wired once, by delegation) */
const pwShow = () => document.querySelectorAll('input[type=password]:not([data-shown]), input[data-pw]:not([data-shown])').forEach(i => { i.dataset.shown = '1'; i.dataset.pw = '1'; const b = document.createElement('button'); b.type = 'button'; b.className = 'linkbtn pw-show'; b.dataset.act = 'pwshow'; b.textContent = 'Show'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Show password'); i.insertAdjacentElement('afterend', b); });
{ const mo = new MutationObserver(pwShow); for (const el of [document.getElementById('overlay'), document.getElementById('main')]) if (el) mo.observe(el, { childList: true, subtree: true }); }
function closeOverlay(keepHash) {
  if (ASK.res) { const r = ASK.res; ASK.res = null; setTimeout(() => r(null), 0); }
  if (MODAL.kind && MODAL.kind !== 'filters') { if (history.state && history.state.hoggySheet === MODAL.kind) history.replaceState(null, '', location.href); MODAL.kind = null; }
  if (SHEET.hash && location.hash === SHEET.hash && SHEET.under != null) history.replaceState(null, '', underUrl());
  SHEET.hash = null; delete $('#overlay').dataset.conf;
  if (!keepHash && reviewHash()) history.replaceState(null, '', '#/discover'); const o = $('#overlay'); const pv = o._prev && o._prev.isConnected ? o._prev : null; o._prev = null; o.hidden = true; o.className = 'overlay'; o.innerHTML = ''; document.body.style.overflow = ''; $('.app').inert = false; if (pv) pv.focus({ preventScroll: true }); }
/* the line under "When": what Hoggy read, where, and when (B30) */
function dateNote(c) {
  const link = (u, t) => u && safeUrl(u) !== '#' ? ` · <a class="u" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(u))}">${t}</a>` : '';
  const st = dateEv(c);
  if (st === 'estimated') return 'Estimate · check organiser';
  if (st === 'confirmed') return `Checked ${esc(fmtD(c.verifiedOn))}${link(c.datesSourceUrl, esc(hostOf(c.datesSourceUrl)) + ' ↗')}<span class="quote">“${esc(c.datesQuote)}”</span>`;
  return `Confirmed earlier · source not yet re-checked${link(c.sourceUrl, esc(hostOf(c.sourceUrl)) + ' ↗')}`;
}
/* the detail page's frame (Airbnb): round buttons over a poster header (a 1+4 mosaic on desktop), the sheet overlapping
   it, and a booking bar (phones) or sticky card (desktop) with the dates, the trip window and the main action */
const dtFrame = ({ label, posters, bar, main, book }) => `<div class="sheet detail dt" role="dialog" aria-modal="true" aria-label="${esc(label)}">
  <div class="dt-bar"><button class="rbtn close" data-act="close" aria-label="Close">${icon('back')}</button><div>${bar}</div></div>
  <div class="sheet-wrap dt-hero"><span class="grab" aria-hidden="true"></span>${posters.map(x => `<div>${x}</div>`).join('')}</div>
  <div class="dt-body"><div class="dt-main">${main}</div>${book}</div></div>`;
const dtSec = (title, body) => `<section class="dt-sec"><h3>${title}</h3>${body}</section>`;
const tripWin = c => { if (!HT || c.datesConfirmed === false) return ''; const w = HT.span(c, { before: TUI.id === c.id ? TUI.days : 2, after: TUI.id === c.id ? TUI.days : 2 }); return w.from === c.start && w.to === c.end ? '' : 'Trip window ' + HT.shortRange(w.from, w.to); };
const dtBook = (c, action, extra = '') => `<aside class="dt-book" aria-label="Plan"><span class="dt-book-h">${c.datesConfirmed === false ? 'Estimate' : 'Dates'}</span><div class="dt-when"><button type="button" class="dt-dates" data-act="tripwin">${esc(range(c))}</button><span class="dt-win">${esc(tripWin(c) || c.city)}</span></div>${action}${extra}</aside>`;
function detail(id, fetchReviews = true) {
  const c = byId(id); if (!c) return;
  if (c.kind === 'course') return sessionSheet(c.sessionId, c);
  /* drawn at once from the list row; the dates quote, source, blurb and links fill in when the full row answers (F3) */
  const rs = rowState(id), full = rs === 'ok'; if (rs === 'loading' && !FULL.has(id)) fillRow(id);
  const rowNote = rs === 'loading' ? '<span class="row-wait" aria-busy="true">Loading details…</span>' : `<span class="row-fail">Can\u2019t load details · <button type="button" class="linkbtn" data-act="rowretry" data-id="${esc(id)}">Try again</button></span>`;
  const on = S.saved.includes(id), trip = S.trips.find(t => t.confId === id), L = links(c), R = reviewsFor(c), sc = scoreOf(c), ev = dateEv(c), hol = holHits(c, 'ANZ');
  const src = ev === 'confirmed' && safeUrl(c.datesSourceUrl) !== '#' ? ` · <a class="u" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(c.datesSourceUrl))}">${esc(hostOf(c.datesSourceUrl))} ↗</a>` : '';
  const honest = `<div class="honest card-meta quality" aria-label="Quality signals">${{ confirmed: '<span class="pill g">Confirmed</span>', unchecked: '<span class="pill">Re-checking</span>', estimated: '<span class="pill w">Estimate</span>' }[ev]}<span>${!full && ev !== 'estimated' ? '' : ev === 'confirmed' ? 'Checked ' + esc(fmtD(c.verifiedOn)) + src : ev === 'estimated' ? '' : 'Source not yet re-checked'}</span>${c.cpdBody && c.cpdVerified ? `<span class="pill g">Accreditation: ${esc(c.cpdBody)}</span>` : ''}${orgPill(c)}${destTags(c)}${sc && sc.avg != null ? `<button type="button" class="tag" data-act="toreviews"><span class="stars" aria-hidden="true">★</span> ${sc.avg.toFixed(1)} · ${plural(sc.n, 'review')}</button>` : ''}</div>`;
  const when = `<p class="v">${esc(range(c))}</p><p class="note">${full || ev === 'estimated' ? dateNote(c) : rowNote}</p>${hol.length ? `<p class="note">School holidays: ${esc(hol.map(r => r.name).join(', '))}</p>` : ''}`;
  const where = `<p class="v">${esc(c.city)}, ${esc(c.country)}</p>${c.datesConfirmed === false ? '<p class="note">City estimated</p>' : ''}<dl class="dl"><div><dt>${figAtt(c) ? 'Size · format' : 'Format'}</dt><dd>${figAtt(c) ? '~' + esc(Number(figAtt(c)).toLocaleString()) + ' · ' : ''}${esc(c.format)}${figAtt(c) >= 3000 ? ' · large (3,000+)' : ''}</dd></div><div><dt>Run by</dt><dd>${esc(c.organiser)}${c.organiserType === 'commercial' ? '<span class="note"> · Commercial, not a college or society</span>' : ''}</dd></div>${c.audience ? `<div><dt>For</dt><dd>${esc(c.audience)}</dd></div>` : ''}</dl>`;
  /* item 10: only what the organiser published; the gaps are one line at the end ("CPD and fees: organiser ↗") */
  const hasCpd = !!(c.cpdVerified && c.cpdHours), hasFee = !!figPrice(c), orgUrl = safeUrl(c.url || c.sourceUrl);
  const cpd = hasCpd || c.accreditation || hasFee ? `${hasCpd ? `<p class="v">${esc(c.cpdHours)} hrs${c.cpdBody ? ' · ' + esc(c.cpdBody) : ''}</p>` : ''}${c.accreditation ? `<p class="note">“${esc(c.accreditation.text)}” · ${srcLink(c.accreditation.sourceUrl)} · check your college</p>` : ''}${hasFee ? `<dl class="dl"><div><dt>Registration (indicative)</dt><dd>about US$${esc(Number(figPrice(c)).toLocaleString())}</dd></div></dl>` : ''}` : '';
  const gaps = [hasCpd ? '' : 'CPD', hasFee ? '' : 'fees'].filter(Boolean), gapLine = gaps.length && orgUrl !== '#' ? `<p class="note org-line">${gaps.join(' and ').replace(/^./, x => x.toUpperCase())}: <a class="u" target="_blank" rel="noopener noreferrer" href="${esc(orgUrl)}">organiser ↗</a></p>` : '';
  const main = `<h2>${esc(c.name)}</h2><p class="dt-line">${esc(c.city)} · ${esc(c.specialty)} · ${esc(c.format)}</p>${honest}
  ${c.blurb ? `<p class="lede">${esc(c.blurb)}</p>` : ''}${schedLine(c, true)}${c.flagged ? '<p class="check warn">! Organiser site changed. Check before booking.</p>' : ''}
  ${dtSec('When', when)}${dtSec('Where', where)}${cpd ? dtSec(hasCpd || c.accreditation ? 'CPD' : 'Fees', cpd) : ''}
  ${tripSection(c)}
  <div class="row travel">${window.HoggyStats.eventUrl(c) ? `<a class="btn sm ghost" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(window.HoggyStats.eventUrl(c)))}">Event page ${icon('ext')}</a>` : ''}<a class="btn sm" target="_blank" rel="noopener noreferrer" href="${esc(L.flights)}">${icon('plane')} Flights ${icon('ext')}</a><a class="btn sm" target="_blank" rel="noopener noreferrer" href="${esc(L.hotels)}">${icon('bed')} Hotels ${icon('ext')}</a><button class="btn sm" data-act="ics" data-id="${esc(id)}">${icon('cal')} Calendar</button><button class="btn sm" data-act="leave" data-id="${esc(id)}">Request leave</button></div>
  <p class="note"><a class="u" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent(c.name + ' ' + c.start.slice(0, 4) + ' review')}">Web reviews ↗</a> · not in Hoggy’s score</p>
  ${gapLine}${c.listingType === 'course' ? '<p class="note">Listed by organiser</p>' : ''}<p class="note report-line"><button type="button" class="linkbtn" data-act="report" data-kind="conference" data-id="${esc(id)}">Report a problem</button>${NET.online ? ` · <button type="button" class="linkbtn" data-act="covsuggest" data-id="${esc(id)}">Suggest a link</button>` : ''} · <a class="u" href="/conferences/${esc(encodeURIComponent(id))}">Link</a></p>
  ${reviewsSection(c, R)}${coverageSection(c)}`;
  openOverlay(dtFrame({ label: c.name, main,
    posters: [plate(c, 'hero')].concat(ART ? [1, 2, 3, 4].map(v => ART.plate(c, { size: 'square', ev, variant: v, bare: true })) : []),
    bar: `<button class="rbtn" data-act="share" data-id="${esc(id)}" aria-label="Share">${icon('share')}</button><button class="rbtn save-btn ${on ? 'on' : ''}" data-act="save" data-id="${esc(id)}" aria-pressed="${on}" aria-label="Save">${icon('heart')}</button>`,
    book: dtBook(c, trip ? `<a class="btn primary lg" href="#/trips/${esc(trip.id)}">View trip</a>` : `<button class="btn primary lg" data-act="plan" data-id="${esc(id)}">Plan trip</button>`) }));
  $('#overlay').dataset.conf = id;
  if (NET.online && fetchReviews) loadCoverage(skey(c)).then(ok => { if (ok && !$('#overlay').hidden && $('#covsec') && $('#covsec').dataset.id === id) $('#covsec').outerHTML = coverageSection(c); });
  if (NET.online && fetchReviews) loadReviews(id).then(ok => { if (ok && !$('#overlay').hidden && $('#rvsec') && $('#rvsec').dataset.id === id) detail(id, false); }); /* fetch once per open; re-rendering with fetch again looped forever */
}
/* ---------- reviews section, review form, proof upload ---------- */
const HOW_SCORES = 'All years. Scores show at 3 reviews. Verified count in full, others half. Verified: an admin checked a receipt or certificate.';
const edLabel = r => 'Attended ' + r.editionYear + (r.city ? ' · ' + r.city : '');
const shareLink = key => location.origin + location.pathname + '#/review/' + key;
function scoreLine(sc) {
  if (!sc || !sc.n) return 'No reviews yet';
  if (sc.avg == null) return `${plural(sc.n, 'review')} · score at 3`;
  return `<span class="stars" aria-hidden="true">${stars(sc.avg)}</span> <b>${sc.avg.toFixed(1)}</b> from ${plural(sc.n, 'review')} (${sc.verified} verified)`;
}
function reviewItem(v, c) {
  const dims = DIM_LABELS.filter(([k]) => v.ratings && v.ratings[k]).map(([k, l]) => `${l} ${v.ratings[k]}`).join(' · ');
  const state = v.verified ? '<span class="pill g">✓ Verified attendee</span>' : '<span class="pill">Attended (not verified)</span>';
  const own = v.mine ? (v.verify === 'pending_proof' ? '<span class="pill w">Proof being checked</span>' : v.verify === 'pending_receipt' ? '<span class="pill w">Receipt being checked</span>' : v.proof === 'rejected' && !v.verified ? '<span class="pill b">Proof not accepted</span>' : '') : '';
  const acts = !NET.user ? '' : v.mine ? `<div class="row rv-acts"><button class="btn sm ghost" data-act="rvedit" data-id="${esc(v.id)}" data-conf="${esc(c.id)}">Edit</button>${v.verified || v.verify === 'pending_proof' || v.verify === 'pending_receipt' ? '' : `<button class="btn sm ghost" data-act="rvproof" data-id="${esc(v.id)}" data-conf="${esc(c.id)}">Add proof</button>`}<button class="btn sm ghost danger" data-act="rvdel" data-id="${esc(v.id)}" data-conf="${esc(c.id)}">Delete</button></div>` : `<div class="row rv-acts"><button class="btn sm ghost" data-act="rvreport" data-id="${esc(v.id)}" data-conf="${esc(c.id)}">Report</button></div>`;
  return `<div class="review"><div class="who rv-who"><span>${esc(v.author)}</span> ${state}${own}<span class="stars rv-stars" aria-label="${esc(Number(v.rating).toFixed(1))} out of 5">${stars(v.rating)}</span></div><div class="note rv-ed">${esc(edLabel(v))}</div>${dims ? `<div class="note rv-dims">${esc(dims)}</div>` : ''}<p>${esc(v.text)}</p>${acts}</div>`;
}
function reviewsSection(c, R) {
  const key = skey(c), sc = scoreOf(c);
  if (!NET.online) return `<div class="section"><h3>Reviews</h3></div><p class="note">Reviews unavailable. Try again shortly.</p>${R.map(v => `<div class="review"><div class="who">${esc(v.author)} <span class="pill">On this device only</span></div><p>${esc(v.text)}</p></div>`).join('')}`;
  const dimsHtml = sc && sc.avg != null ? `<div class="dimgrid wide">${DIM_LABELS.filter(([k]) => sc.dims && sc.dims[k]).map(([k, l]) => `<div class="dim"><span>${l}</span><b>${sc.dims[k].avg.toFixed(1)} <small>(${sc.dims[k].n})</small></b></div>`).join('')}</div>` : '';
  if (!(sc && sc.n) && !R.length) return `<section id="rvsec" data-id="${esc(c.id)}" aria-labelledby="rvh"><div class="section"><h3 id="rvh" tabindex="-1">Reviews</h3></div><p class="note rv-empty">No reviews yet · <button type="button" class="linkbtn" data-act="review" data-id="${esc(c.id)}">Write review</button></p></section>`; /* item 10: one line */
  return `<section id="rvsec" data-id="${esc(c.id)}" aria-labelledby="rvh"><div class="section"><h3 id="rvh" tabindex="-1">Reviews</h3><span class="rv-score">${scoreLine(sc)}</span></div>
  ${dimsHtml}<details class="how"><summary>How scores work</summary><p class="note">${esc(HOW_SCORES)}</p></details>
  <div class="row"><button class="btn sm" data-act="review" data-id="${esc(c.id)}">Write review</button><button class="btn sm ghost" data-act="copy" data-v="${esc(shareLink(key))}">${icon('copy')} Copy link</button></div>
  ${R.length ? R.map(v => reviewItem(v, c)).join('') : '<p class="note">No reviews yet</p>'}</section>`;
}
/* ---------- "Covered in": approved journal and press links for the series (links only, never article text) ---------- */
async function loadCoverage(key) { const r = await api('/api/coverage?series=' + encodeURIComponent(key)); if (r.error || !Array.isArray(r)) return false; NET.cov[key] = r; return true; }
function coverageSection(c) {
  if (!NET.online) return '';
  const key = skey(c), L = NET.cov[key] || [];
  const items = window.HoggyCoverage ? L.map(l => window.HoggyCoverage.itemHtml(l, esc)).join('') : '';
  const suggest = `<button class="btn sm ghost" data-act="covsuggest" data-id="${esc(c.id)}">Suggest a link</button>`;
  if (!items) return `<section id="covsec" class="cov" data-id="${esc(c.id)}" hidden></section>`; /* item 10: nothing to show; "Suggest a link" sits by Report */
  return `<section id="covsec" class="cov" data-id="${esc(c.id)}" aria-labelledby="covh"><div class="section"><h2 id="covh">Covered in</h2></div>
  ${items ? `<ul class="cov-list">${items}</ul>` : '<p class="note">None yet</p>'}
  <div class="row">${suggest}</div></section>`;
}
function coverageDialog(c) {
  const T = window.HoggyCoverage.TYPES, Y = new Date().getFullYear();
  simpleDialog('Suggest a link', `<p class="note" style="margin-top:-6px">${esc(seriesTitleOf(c))}. Publisher’s page only, no article text.</p>
    ${field('cv1', 'Type', `<select id="cv1" name="type">${Object.entries(T).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>`)}
    ${field('cv2', 'Link (https)', '<input id="cv2" type="url" name="url" required maxlength="500" placeholder="https://" inputmode="url">')}
    <div class="two">${field('cv3', 'Publication', '<input id="cv3" type="text" name="publication" required maxlength="120" placeholder="Journal, society or news outlet">')}${field('cv4', 'Year', `<input id="cv4" type="number" name="year" min="1950" max="${Y + 1}" step="1" placeholder="${Y}">`)}</div>
    ${field('cv5', 'Title (optional)', '<input id="cv5" type="text" name="title" maxlength="200">')}<p class="note" id="cverr" role="alert" style="color:var(--bad);min-height:18px"></p>`, async fd => {
    const body = { series: skey(c), type: fd.get('type'), url: String(fd.get('url') || '').trim(), publication: String(fd.get('publication') || '').trim(), year: fd.get('year') ? +fd.get('year') : null, title: String(fd.get('title') || '').trim() };
    const v = window.HoggyCoverage.validate(body); if (!v.ok) return $('#cverr').textContent = v.error;
    const r = await api('/api/coverage', { method: 'POST', body });
    if (r.error) return $('#cverr').textContent = r.error === 'offline' ? 'Can\u2019t connect. Try again shortly.' : r.error;
    toast('Sent for checking'); detail(c.id, false);
  }, 'Send for checking');
}
const seriesTitleOf = c => window.HoggySeries ? window.HoggySeries.seriesTitle(c) : c.name;
const GUIDE = 'About the event only. No names, no patient information.';
/* open the review form for a series; signed-out visitors sign in first and come straight back */
function startReview(key, opts = {}) {
  if (!editionsOf(key).length) { toast('Conference not found'); return false; }
  if (!NET.online) { toast('Reviews unavailable. Try again shortly.'); return false; }
  if (!NET.user) { authDialog('Sign in to review', () => startReview(key, opts)); return true; }
  reviewForm(key, opts); return true;
}
function reviewForm(key, opts = {}) {
  const eds = editionsOf(key), latest = eds[eds.length - 1], title = window.HoggySeries ? window.HoggySeries.seriesTitle(latest) : latest.name, Y = new Date().getFullYear(), td = today();
  const ed = opts.edit || null;
  const years = []; for (let y = Y; y >= Y - 10; y--) { const known = eds.find(c => +c.start.slice(0, 4) === y); years.push({ y, city: known ? known.city : '', future: !!known && known.start > td, done: reviewedYear(key, y) }); }
  const rate = (k, l) => `<div class="rate" role="radiogroup" aria-labelledby="rl-${k}"><span class="rate-l" id="rl-${k}">${l}</span><div class="rate-opts">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="${k}" value="${n}" ${ed && ed.ratings && ed.ratings[k] === n ? 'checked' : ''} aria-label="${l}: ${n} out of 5"><span aria-hidden="true">${n}</span></label>`).join('')}</div></div>`;
  openOverlay(`<div class="sheet center rv-sheet" role="dialog" aria-modal="true" aria-label="Review ${esc(title)}"><form id="rvf" novalidate style="padding:22px"><div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap;margin-bottom:6px"><h2 style="font-size:24px;margin:0">${ed ? 'Edit review' : 'Write review'}</h2><button type="button" class="icon-btn" style="flex:none" data-act="close" aria-label="Close">${icon('x')}</button></div>
  <p class="note" style="margin:0 0 14px">${esc(title)} · ${esc(latest.organiser)}</p>
  ${ed ? `<p class="rv-edline"><b>${esc(edLabel(ed))}</b></p>` : `<fieldset class="years"><legend>Years attended</legend><div class="ychips">${years.map(o => `<label class="ychip"><input type="checkbox" name="year" value="${o.y}" ${o.future || o.done ? 'disabled' : ''} ${opts.year === o.y && !o.done && !o.future ? 'checked' : ''}><span>${o.y}${o.city ? ' · ' + esc(o.city) : ''}${o.done ? ' · reviewed' : o.future ? ' · upcoming' : ''}</span></label>`).join('')}</div></fieldset>
  ${field('rvCity', 'City (optional)', '<input id="rvCity" type="text" name="city" maxlength="60" autocomplete="off">')}`}
  <div class="rates">${DIM_LABELS.map(([k, l]) => rate(k, l)).join('')}</div>
  <div class="field"><label for="rvText">Comment</label><textarea id="rvText" name="text" minlength="10" maxlength="600" required placeholder="What was worth it, what wasn't, tips for next year">${esc(ed ? ed.text : '')}</textarea><div class="note rv-count" id="rvCount" aria-live="polite">${ed ? ed.text.length : 0} / 600</div></div>
  <p class="note rv-guide">${esc(GUIDE)}</p>
  <p class="note" id="rverr" role="alert" style="color:var(--bad);min-height:18px"></p>
  <div class="row" style="justify-content:flex-end;margin:4px 0 20px"><button class="btn primary" type="submit">${ed ? 'Save changes' : 'Post review'}</button></div></form></div>`, true);
  const f = $('#rvf'), txt = $('#rvText');
  txt.addEventListener('input', () => { $('#rvCount').textContent = txt.value.length + ' / 600'; });
  f.addEventListener('submit', async e => {
    e.preventDefault(); const fd = new FormData(f), errEl = $('#rverr');
    const ratings = Object.fromEntries(DIM_LABELS.map(([k]) => [k, +fd.get(k) || 0])), text = String(fd.get('text') || '').trim();
    const yrs = ed ? [] : fd.getAll('year').map(Number);
    if (!ed && !yrs.length) return errEl.textContent = 'Tick a year.';
    const miss = DIM_LABELS.filter(([k]) => !ratings[k]).map(([, l]) => l); if (miss.length) return errEl.textContent = 'Rate every area: ' + miss.join(', ') + '.';
    if (text.length < 10) return errEl.textContent = 'Write at least 10 characters.';
    errEl.textContent = ''; const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    const r = ed ? await api('/api/reviews/' + encodeURIComponent(ed.id), { method: 'PUT', body: { ratings, text } })
      : await api('/api/reviews', { method: 'POST', body: { series: key, editions: yrs.map(y => ({ year: y, city: String(fd.get('city') || '').trim() })), ratings, text } });
    btn.disabled = false;
    if (r.error) return errEl.textContent = r.error === 'offline' ? 'Can\u2019t connect. Try again shortly.' : r.error.charAt(0).toUpperCase() + r.error.slice(1) + '.';
    await refreshReviews(latest.id);
    if (ed) { toast('Review updated'); return backToConf(opts.conf || latest.id); }
    const made = (r.reviews || []).map(x => ({ ...x, seriesKey: key }));
    const need = made.filter(x => x.verify === 'none');
    if (!need.length) { toast(made.some(x => x.verify === 'pending_receipt') ? 'Review posted · receipt being checked' : 'Review posted · verified'); return backToConf(latest.id); }
    proofDialog(need, { conf: latest.id, title, posted: true });
  });
}
function proofDialog(list, opts = {}) {
  openOverlay(`<div class="sheet center rv-sheet" role="dialog" aria-modal="true" aria-label="Add proof of attendance"><div style="padding:22px"><div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap;margin-bottom:10px"><h2 style="font-size:24px;margin:0">${opts.posted ? 'Review posted' : 'Add proof'}</h2><button type="button" class="icon-btn" style="flex:none" data-act="close" aria-label="Close">${icon('x')}</button></div>
  <p style="color:var(--muted);font-size:14px">Add a certificate or receipt to get verified.</p>
  <p class="note">PDF, JPG or PNG, 5 MB max. Admins only; deleted once checked.</p>
  <div class="list" style="margin-top:12px">${list.map(r => `<form class="li pf-row" data-rv="${esc(r.id)}"><div class="grow"><div class="t">${esc(edLabel(r))}</div><div class="two pf-in"><select name="kind" aria-label="Type of proof for ${esc(r.editionYear)}"><option value="certificate">Certificate of attendance</option><option value="cpd">CPD certificate</option><option value="receipt">Registration receipt</option></select><input type="file" name="file" accept="application/pdf,image/jpeg,image/png" aria-label="Proof file for ${esc(r.editionYear)}"></div><div class="note pf-msg" aria-live="polite"></div></div><button class="btn sm primary" type="submit">Upload</button></form>`).join('')}</div>
  <div class="row" style="justify-content:flex-end;margin:16px 0 0"><button class="btn" data-act="rvdone" data-id="${esc(opts.conf || '')}">${opts.posted ? 'Skip' : 'Done'}</button></div></div></div>`, true);
  document.querySelectorAll('.pf-row').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault(); const file = f.elements.file.files[0], msg = f.querySelector('.pf-msg');
    if (!file) return msg.textContent = 'Choose a file first.';
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) return msg.textContent = 'PDF, JPG or PNG only.';
    if (file.size > 5e6) return msg.textContent = 'Over 5 MB.';
    msg.textContent = 'Uploading…'; f.querySelector('[type=submit]').disabled = true;
    let r; try { const x = await fetch(`/api/reviews/${encodeURIComponent(f.dataset.rv)}/proof?kind=${encodeURIComponent(f.elements.kind.value)}&name=${encodeURIComponent(file.name.slice(0, 100))}`, { method: 'POST', headers: { 'X-Requested-With': 'hoggy', 'Content-Type': file.type }, body: file, credentials: 'same-origin' }); r = await x.json().catch(() => ({ error: 'upload failed' })); } catch (er) { r = { error: 'Server not reachable' }; }
    if (r.error) { f.querySelector('[type=submit]').disabled = false; return msg.textContent = r.error.charAt(0).toUpperCase() + r.error.slice(1) + '.'; }
    msg.textContent = 'Sent for checking'; f.querySelector('[type=submit]').textContent = 'Sent';
    const b = document.querySelector('[data-act=rvdone]'); if (b) b.textContent = 'Done';
    refreshReviews(opts.conf);
  }));
}
async function refreshReviews(confId) { NET.top = {}; await Promise.all([confId ? loadReviews(confId) : null, loadRatings(), loadMine(), loadTop('')]); }
function backToConf(confId) { if (confId && byId(confId)) detail(confId, false); else closeOverlay(); if (route() === 'trips') render(); }
function field(id, label, html) { return `<div class="field"><label for="${id}">${label}</label>${html}</div>`; }
function receiptDialog(opts = {}) {
  const ed = opts.edit ? S.receipts.find(r => r.id === opts.edit) : null, v = ed || {}, files = opts.files || [];
  const tripOpts = `<option value="">Choose trip</option>` + S.trips.map(t => `<option value="${esc(t.id)}" ${(v.tripId || opts.tripId) === t.id ? 'selected' : ''}>${esc(ofTrip(t).name)}</option>`).join('');
  openOverlay(`<div class="sheet center" role="dialog" aria-modal="true" aria-label="Receipt"><form id="rf" style="padding:22px"><div class="row" style="justify-content:space-between;margin-bottom:14px"><h2 style="font-size:24px;margin:0">${ed ? 'Edit receipt' : 'Add receipt'}</h2><button type="button" class="icon-btn close" style="position:static;background:var(--card-2);color:inherit" data-act="close" aria-label="Close">${icon('x')}</button></div>
  ${ed ? '' : `<div class="field"><label for="rfile">File</label><input id="rfile" type="file" accept="image/*,application/pdf" multiple></div>`}
  <div class="two">${field('rv1', 'Vendor', `<input id="rv1" type="text" name="vendor" required maxlength="80" value="${esc(v.vendor || '')}">`)}${field('rv3', 'Amount', `<input id="rv3" type="number" step="0.01" min="0" name="amount" required value="${esc(v.amount ?? '')}">`)}</div>
  <div class="two">${field('rv5', 'Date', `<input id="rv5" type="date" name="date" required value="${esc(v.date || '')}">`)}${field('rv2', 'Category', `<select id="rv2" name="category">${CATS.map(k => `<option ${k === (v.category || 'Other') ? 'selected' : ''}>${k}</option>`).join('')}</select>`)}</div>
  ${field('rv6', 'Trip', `<select id="rv6" name="tripId">${tripOpts}</select>`)}
  <details class="rmore" id="rmore" ${ed && (v.currency && v.currency !== S.profile.currency || v.abn || v.gst != null || v.nights || v.personal || v.excuse || v.note) ? 'open' : ''}><summary>More</summary>
  ${ed ? '' : `<div class="field"><label for="rtext">Or paste an email</label><textarea id="rtext"></textarea><p style="margin-top:8px"><button type="button" class="btn sm" id="parse">Read email</button> <span class="note" id="pmsg"></span></p></div>`}
  ${field('rv4', 'Currency', `<input id="rv4" type="text" name="currency" maxlength="3" value="${esc(v.currency || S.profile.currency)}">`)}
  <div class="two rtax">${field('rv12', 'Supplier ABN', `<input id="rv12" type="text" name="abn" inputmode="numeric" maxlength="20" autocomplete="off" value="${esc(v.abn ? HP().fmtAbn(v.abn) : '')}">`)}${field('rv13', 'GST included', `<input id="rv13" type="number" step="0.01" min="0" name="gst" value="${esc(v.gst ?? '')}">`)}</div>
  <label class="tick rtax"><input type="checkbox" name="taxInvoice" ${v.taxInvoice ? 'checked' : ''}> Says “Tax invoice”</label>
  ${field('rv8', 'Rate to ' + S.profile.currency + ' (foreign only)', `<input id="rv8" type="number" step="0.0001" min="0" name="fxRate" value="${esc(v.fxRate || '')}">`)}
  <div class="two">${field('rv9', 'Nights (accommodation)', `<input id="rv9" type="number" min="0" step="1" name="nights" value="${esc(v.nights || '')}">`).replace('class="field"', 'class="field rnights"')}${field('rv10', 'Personal portion', `<input id="rv10" type="number" min="0" step="0.01" name="personal" value="${esc(v.personal || '')}">`)}</div>
  ${field('rv11', 'Reason if over limit', `<input id="rv11" type="text" name="excuse" maxlength="200" value="${esc(v.excuse || '')}">`)}
  ${field('rv7', 'Note (optional)', `<input id="rv7" type="text" name="note" maxlength="200" value="${esc(v.note || '')}">`)}</details>
  ${files.length ? `<p class="note">${files.length} file${files.length > 1 ? 's' : ''} ready: ${esc(files.map(f => f.name).join(', '))}</p>` : ''}
  <div class="row" style="justify-content:space-between;margin:6px 0 20px"><span>${ed ? `<button type="button" class="btn danger" data-act="rmreceipt" data-id="${esc(ed.id)}">Delete</button>` : ''}</span><button class="btn primary" type="submit" autofocus>Save receipt</button></div></form></div>`, true);
  const form = $('#rf'); let pending = files.slice();
  /* r4 item 4 (backlog 24): tax fields only for AUD, nights only for accommodation */
  const fit = () => { const aud = String(form.currency.value || '').toUpperCase() === 'AUD', acc = form.category.value === 'Accommodation';
    form.querySelectorAll('.rtax').forEach(x => { x.hidden = !aud; }); form.querySelectorAll('.rnights').forEach(x => { x.hidden = !acc; }); };
  form.currency.addEventListener('input', fit); form.category.addEventListener('change', fit); fit();
  if (!ed) {
    const fi = $('#rfile'); fi.addEventListener('change', () => { pending = [...fi.files]; });
    $('#parse').addEventListener('click', () => { const p = parseReceipt($('#rtext').value); setTimeout(fit, 0); if (!p.amount && !p.vendor) return $('#pmsg').textContent = 'Nothing found. Fill in by hand.'; if (p.vendor) form.vendor.value = p.vendor; if (p.amount) form.amount.value = p.amount; if (p.currency) form.currency.value = p.currency; if (p.date) form.date.value = p.date; form.category.value = p.category; if (p.abn) form.abn.value = HP().fmtAbn(p.abn); if (p.gst != null) form.gst.value = p.gst; form.taxInvoice.checked = !!p.taxInvoice; $('#pmsg').textContent = 'Filled in. Check it.'; });
    if (files.length) { const n = files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '); form.vendor.value = n.slice(0, 60); form.date.value = today(); }
  }
  form.addEventListener('submit', async e => { e.preventDefault(); const f = new FormData(form), base = { vendor: String(f.get('vendor')).trim().slice(0, 80), category: f.get('category'), amount: Math.round((+f.get('amount') || 0) * 100) / 100, currency: String(f.get('currency') || S.profile.currency).toUpperCase().slice(0, 3), fxRate: +f.get('fxRate') || 0, excuse: String(f.get('excuse') || '').trim().slice(0, 200), nights: Math.max(0, Math.round(+f.get('nights') || 0)), personal: Math.max(0, +f.get('personal') || 0), date: f.get('date'), tripId: f.get('tripId'), note: String(f.get('note') || '').slice(0, 200), ...taxFields(f) };
    if (ed) { Object.assign(ed, base); }
    else { const list = pending.length ? pending : [null]; for (const file of list) { const r = { id: uid(), ...base, status: 'captured', created: Date.now() }; if (file && !['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { toast(file.name + ': PDF, JPG, PNG or WebP only (HEIC: share as JPG)'); continue; }
      if (file) { if (file.size > 15e6) { toast(file.name + ' is over 15 MB, skipped'); continue; } r.fileKey = 'f-' + r.id; r.fileName = file.name; try { await putFile(r.fileKey, file, file.name); } catch (er) { delete r.fileKey; toast('Couldn\u2019t save the file'); } } else if (!$('#rtext').value.trim()) { /* manual entry, no file */ } else { r.fileKey = 't-' + r.id; r.fileName = 'forwarded-email.txt'; try { await putFile(r.fileKey, new Blob([$('#rtext').value.slice(0, 20000)], { type: 'text/plain' }), r.fileName); } catch (er) { delete r.fileKey; } } S.receipts.push(r); } }
    save(); closeOverlay(); toast('Receipt saved'); render(); });
}
/* ABN, GST and "tax invoice" from a receipt form (blank ABN or GST = not on the receipt) */
const taxFields = f => { const abn = String(f.get('abn') || '').replace(/[^\d]/g, '').slice(0, 11), g = String(f.get('gst') || '').trim(); return { abn, gst: g === '' ? null : Math.max(0, Math.round(+g * 100) / 100 || 0), taxInvoice: f.get('taxInvoice') === 'on' }; };
function claimWarn(t, rs) {
  const miss = HP().missingOf(tripChecklist(t)), fl = rs.filter(r => HP().taxFlags(r).some(x => x.code !== 'no-abn-small'));
  if (!miss.length && !fl.length) return '';
  return `<div class="claim-warn" role="note" data-testid="claim-warn">${miss.length ? `<p><b>Missing receipts:</b> ${esc(miss.map(i => i.label).join(', '))}.</p>` : ''}${fl.length ? `<p><b>May not count as a tax invoice:</b> ${esc(fl.map(r => r.vendor || r.category).join(', '))}</p>` : ''}</div>`;
}

/* ---------- Snap receipt: photo or PDF -> "Check this receipt" card -> "Looks right" saves it ----------
   Signed in and online, the file goes to /api/receipts/read (Claude when the server has a key, else the PDF text parser).
   Offline or signed out the photo is still saved with the receipt; there is just no automatic reading. */
const SNAP_STORE = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
const snapBtn = (tripId, big) => `<label class="btn ${big ? 'primary' : 'sm'} snap-btn">${icon('receipt')} Snap receipt<input type="file" class="snap-in" data-snap="${esc(tripId || '')}" accept="image/*,application/pdf" capture="environment" aria-label="Snap receipt${tripId ? ' for this trip' : ''}"></label>`;
const isHeic = f => /^image\/hei[cf]$/i.test(f.type || '') || /\.hei[cf]$/i.test(f.name || '');
/* re-encode a photo as JPEG, at most `max` px on the long side (smaller upload; also turns HEIC into JPEG where the browser can decode it) */
async function toJpeg(file, max) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); if (!b) throw new Error('encode failed'); return b;
}
/* a trip whose dates fit the receipt date (bookings are often made months before) */
const suggestTrip = d => { if (!d) return ''; const fit = S.trips.filter(t => { const c = ofTrip(t); return c && d >= addDays(c.start, -270) && d <= addDays(c.end, 7); }); return fit.length === 1 ? fit[0].id : ''; };
const addDays = (iso, n) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
async function snapDialog(file, tripId) {
  let store = file, name = file.name || 'receipt';
  if (isHeic(file)) { try { store = await toJpeg(file, 3000); name = name.replace(/\.[^.]+$/, '') + '.jpg'; } catch (e) { return toast('Can\u2019t open HEIC here. Share as JPG.'); } }
  else if (!SNAP_STORE.includes(file.type)) return toast((file.name || 'That file') + ': JPG, PNG, WebP or PDF only');
  if (store.size > 15e6) return toast((file.name || 'That file') + ' is over 15 MB.');
  const preview = /^image\//.test(store.type) ? URL.createObjectURL(store) : '', tripOpts = `<option value="">Choose trip</option>` + S.trips.map(t => `<option value="${esc(t.id)}" ${tripId === t.id ? 'selected' : ''}>${esc(ofTrip(t).name)}</option>`).join('');
  openOverlay(`<div class="sheet center" role="dialog" aria-modal="true" aria-labelledby="scH"><form id="scf" class="snap-card" style="padding:22px" data-testid="snap-card"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 id="scH" style="font-size:24px;margin:0">Check this receipt</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
    <div class="snap-top">${preview ? `<img class="snap-prev" alt="Your receipt photo" src="${preview}">` : `<div class="snap-prev pdf">${icon('file')}<span>${esc(name)}</span></div>`}<div class="grow"><p class="snap-msg" id="scmsg" role="status" aria-live="polite">${!NET.online ? 'Offline. Fill in the details.' : !NET.user ? 'Sign in to auto-read. Fill in the details.' : 'Reading…'}</p><p class="note" id="scsrc"></p></div></div>
    <div class="two">${field('sc1', 'Supplier', '<input id="sc1" type="text" name="vendor" required maxlength="80" autocomplete="off">')}${field('sc2', 'Category', `<select id="sc2" name="category">${CATS.map(k => `<option>${k}</option>`).join('')}</select>`)}</div>
    <div class="two">${field('sc3', 'Total', '<input id="sc3" type="number" step="0.01" min="0" name="amount" required inputmode="decimal">')}${field('sc4', 'Currency', `<input id="sc4" type="text" name="currency" maxlength="3" value="${esc(S.profile.currency)}" autocapitalize="characters">`)}</div>
    <div class="two">${field('sc5', 'Date', '<input id="sc5" type="date" name="date" required>')}${field('sc6', 'Trip', `<select id="sc6" name="tripId">${tripOpts}</select>`)}</div>
    <div class="two">${field('sc7', 'Supplier ABN', '<input id="sc7" type="text" name="abn" inputmode="numeric" maxlength="20" autocomplete="off">')}${field('sc8', 'GST included', '<input id="sc8" type="number" step="0.01" min="0" name="gst" inputmode="decimal">')}</div>
    <label class="tick"><input type="checkbox" name="taxInvoice" id="sc9"> Says “Tax invoice”</label>
    <div class="field" id="scfx" hidden><label for="sc10">Rate to ${esc(S.profile.currency)}</label><input id="sc10" type="number" step="0.0001" min="0" name="fxRate"></div>
    <div id="scflags" aria-live="polite"></div>
    <div class="row" style="justify-content:flex-end;margin:10px 0 6px"><button class="btn primary" type="submit" id="scok">Looks right</button></div></form></div>`, true);
  const form = $('#scf'), touched = new Set();
  const flags = () => { const f = new FormData(form), r = { category: f.get('category'), amount: +f.get('amount') || 0, currency: String(f.get('currency') || '').toUpperCase(), ...taxFields(f) }; $('#scfx').hidden = !r.currency || r.currency === S.profile.currency; $('#scflags').innerHTML = taxHtml(r); };
  form.addEventListener('input', e => { if (e.target.name) touched.add(e.target.name); flags(); });
  form.addEventListener('change', flags); flags();
  const put = (k, v) => { if (v == null || v === '' || touched.has(k)) return; const el = form.elements[k]; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; };
  if (NET.online && NET.user) (async () => {
    let body = store; if (/^image\//.test(store.type)) { try { body = await toJpeg(store, 2000); } catch (e) { body = store; } }
    let r = { error: 'skip' };
    if (body.size <= (body.type === 'application/pdf' ? 10e6 : 5e6)) { try { const res = await fetch('/api/receipts/read?cur=' + encodeURIComponent(S.profile.currency), { method: 'POST', headers: { ...RH, 'Content-Type': body.type }, credentials: 'same-origin', body }); r = await res.json().catch(() => ({ error: 'bad' })); if (!res.ok) r.error = r.error || 'failed'; } catch (e) { r = { error: 'offline' }; } }
    if (!form.isConnected) return;
    if (r.error) { $('#scmsg').textContent = r.error === 'offline' ? 'Offline. Fill in the details.' : r.error === 'skip' ? 'Too large to read. Fill in the details.' : r.error; return; }
    put('vendor', r.supplierName); if (r.category && r.category !== 'Other') put('category', r.category); put('amount', r.totalCents != null ? (r.totalCents / 100).toFixed(2) : ''); put('currency', r.currency);
    put('date', r.date); put('abn', r.supplierAbn ? HP().fmtAbn(r.supplierAbn) : ''); put('gst', r.gstCents != null ? (r.gstCents / 100).toFixed(2) : ''); put('taxInvoice', r.isTaxInvoice === true);
    if (!tripId && !touched.has('tripId')) put('tripId', suggestTrip(r.date));
    form.dataset.source = r.source; form.dataset.confidence = r.confidence;
    $('#scmsg').textContent = r.note || 'Check every field.';
    $('#scsrc').innerHTML = r.source === 'none' ? '' : `<span class="pill ${r.confidence === 'high' ? 'g' : r.confidence === 'medium' ? '' : 'w'}" data-testid="snap-confidence">${r.confidence === 'high' ? 'High' : r.confidence === 'medium' ? 'Medium' : 'Low'} confidence</span>`;
    flags();
  })();
  form.addEventListener('submit', async e => {
    e.preventDefault(); const f = new FormData(form), cur = String(f.get('currency') || S.profile.currency).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || S.profile.currency;
    const r = { id: uid(), vendor: String(f.get('vendor')).trim().slice(0, 80), category: f.get('category'), amount: Math.round((+f.get('amount') || 0) * 100) / 100, currency: cur, fxRate: cur === S.profile.currency ? 0 : +f.get('fxRate') || 0, date: f.get('date'), tripId: f.get('tripId'), note: '', excuse: '', nights: 0, personal: 0, ...taxFields(f), status: 'captured', created: Date.now(), read: { source: form.dataset.source || 'none', confidence: form.dataset.confidence || 'low' } };
    $('#scok').disabled = true;
    r.fileKey = 'f-' + r.id; r.fileName = name;
    try { await putFile(r.fileKey, store, name); } catch (er) { delete r.fileKey; delete r.fileName; toast('Couldn\u2019t save the file'); }
    S.receipts.push(r); save(); if (preview) URL.revokeObjectURL(preview); closeOverlay(); toast('Receipt saved'); render();
  });
}
document.addEventListener('change', e => { const i = e.target; if (!i || !i.matches || !i.matches('input[data-snap]')) return; const f = i.files && i.files[0], tid = i.dataset.snap; i.value = ''; if (f) snapDialog(f, tid && S.trips.some(t => t.id === tid) ? tid : ''); });
function noReceiptDialog(tripId, key) {
  const t = S.trips.find(x => x.id === tripId), it = t && tripChecklist(t).find(i => i.key === key); if (!it) return;
  simpleDialog(`No ${it.label.toLowerCase()} receipt`, `<p class="note" style="margin:0 0 12px">Printed on the claim schedule.</p>${field('nr1', 'Reason', '<textarea id="nr1" name="reason" rows="3" required minlength="3" maxlength="300" placeholder="e.g. paid by the department"></textarea>')}`, f => {
    const reason = String(f.get('reason') || '').trim().slice(0, 300); if (reason.length < 3) return toast('Add a reason');
    const c = S.claims[tripId] = { ...(S.claims[tripId] || {}) }; c.waived = { ...(c.waived || {}), [key]: { reason, date: today() } }; save(); closeOverlay(); render();
  }, 'Save reason');
}

function simpleDialog(title, body, onSubmit, cta = 'Save') {
  openOverlay(`<div class="sheet center" role="dialog" aria-modal="true" aria-label="${esc(title)}"><form id="sf" style="padding:22px"><div class="row" style="justify-content:space-between;margin-bottom:14px"><h2 style="font-size:24px;margin:0">${esc(title)}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>${body}<div class="row" style="justify-content:flex-end;margin:6px 0 20px"><button class="btn primary" type="submit" autofocus>${esc(cta)}</button></div></form></div>`, true);
  $('#sf').addEventListener('submit', e => { e.preventDefault(); onSubmit(new FormData(e.target)); });
}


/* ---------- send: an editable email draft (.eml) with the schedule and every receipt attached; the user sends it ---------- */
const EMP = () => S.profile.employer || {};
const policyFor = (t, rs) => window.HoggyPack.evaluate(rs.map(r => ({ ...r, personal: personalOf(r) })), ofTrip(t), { ...EMP(), perReceipt: S.profile.caps }, homeAmt);
function claimBody(t, rs) {
  const c = ofTrip(t), e = EMP(), tot = rs.reduce((a, r) => a + claimAmt(r), 0), fx = rs.filter(r => r.currency && r.currency !== S.profile.currency), notes = rs.filter(r => r.note);
  return ['Hello,', '', `Please find attached my expense claim for ${c.name} (${c.city}, ${range(c)}).`, '',
    `Name: ${S.profile.name || ''}`, e.employeeId ? `Employee ID: ${e.employeeId}` : '', e.costCentre ? `Cost centre: ${e.costCentre}` : '',
    `Total claimed: ${money(tot)} across ${rs.length} receipt${rs.length > 1 ? 's' : ''}`, '',
    'The attached claim-schedule.csv lists every line. Each receipt file is attached and numbered R1, R2 and so on in the same order.',
    fx.length ? `Foreign-currency items use the exchange rates I entered in the schedule (${[...new Set(fx.map(r => r.currency))].join(', ')} to ${S.profile.currency}). ${currencyLine(rs)}` : '',
    (() => { const n = HP().packNotes(tripChecklist(t), rs); return n.lines.length ? '\n' + n.lines.join('\n') : ''; })(),
    notes.length ? '\nNotes on individual items:\n' + notes.map(r => `- ${r.vendor || r.category}: ${r.note}`).join('\n') : '',
    (() => { const ex = policyFor(t, rs); return ex.length ? '\nItems over a policy limit, with my justification:\n' + ex.map(i => `- ${i.t}${(rs.find(r => r.id === i.id) || {}).excuse ? ' Justification: ' + rs.find(r => r.id === i.id).excuse : ''}`).join('\n') : ''; })(),
    planned(t) ? '\n' + tripClaimLines(t).join('\n') : rs.some(r => +r.personal) ? '\nPersonal portions have been excluded from the amounts above and are shown in the schedule.' : '',
    '', 'Regards,', S.profile.name || ''].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}
const claimSubject = (t) => { const c = ofTrip(t), e = EMP(); return `Expense claim - ${S.profile.name || 'Clinician'}${e.employeeId ? ' - ' + e.employeeId : ''} - ${c.name} - ${range(c)}`; };
async function emailPack(t) {
  const e = EMP(), to = claimsTo(); if (!to) { toast('Add a claims email in Settings'); location.hash = '#/settings'; return; }
  const c = ofTrip(t), rs = S.receipts.filter(r => r.tripId === t.id).sort((a, b) => (a.date || '').localeCompare(b.date || '')), atts = [], missing = []; let size = 0;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i], b = r.fileKey && await getFile(r.fileKey); if (!b) { missing.push(r.vendor || 'receipt'); continue; }
    const u8 = new Uint8Array(await b.arrayBuffer()); size += u8.length;
    const ext = ((r.fileName || '').match(/\.[a-z0-9]{2,5}$/i) || [''])[0] || ({ 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[b.type] || '.txt');
    atts.push({ name: `R${i + 1}-${r.vendor || 'receipt'}-${r.date || ''}${ext}`, type: b.type || 'application/octet-stream', data: u8 });
  }
  if (missing.length) return toast('File missing: ' + missing.join(', '));
  atts.unshift({ name: 'claim-schedule.csv', type: 'text/csv', data: new TextEncoder().encode(scheduleCsv(t, true)) });
  const eml = window.HoggyPack.buildEml({ to, subject: claimSubject(t), body: claimBody(t, rs), attachments: atts });
  download(`claim-${c.id}.eml`, eml, 'message/rfc822');
  toast(size > 20e6 ? `Pack is ${(size / 1e6).toFixed(0)} MB. Over 20 MB may bounce.` : 'Open the .eml to send, then Mark submitted');
}
function mailtoPack(t) {
  const e = EMP(), rs = S.receipts.filter(r => r.tripId === t.id).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  download(`claim-${ofTrip(t).id}.csv`, scheduleCsv(t, true));
  location.href = 'mailto:' + encodeURIComponent(claimsTo()) + '?subject=' + encodeURIComponent(claimSubject(t)) + '&body=' + encodeURIComponent(claimBody(t, rs).slice(0, 1500) + '\n\n[Attach the downloaded schedule and your receipt files before sending.]');
  toast('Attach the schedule and receipts, then send');
}
/* study-leave / pre-approval request: a draft email with dates, leave days and a cost estimate. Hoggy never invents CPD hours. */
function leaveDialog(confId) {
  const c = byId(confId); if (!c) return; const e = EMP(), est = c.datesConfirmed === false;
  const cpd = c.cpdVerified && c.cpdHours ? `${c.cpdHours} CPD hours (${c.cpdBody || 'accredited'})` : 'CPD credits to be confirmed with the organiser';
  simpleDialog('Request study leave', `<p class="note" style="margin:0 0 12px">${esc(c.name)}, ${esc(c.city)}, ${esc(range(c))}${est ? ' · <b>Estimate: check organiser</b>' : ''}</p>
    <div class="two">${field('l1', 'Travel days before', '<input id="l1" type="number" min="0" max="7" name="before" value="1">')}${field('l2', 'Travel days after', '<input id="l2" type="number" min="0" max="7" name="after" value="1">')}</div>
    <div class="two">${field('l3', 'Flights (estimate)', '<input id="l3" type="number" min="0" name="fl" value="">')}${field('l4', 'Accommodation (estimate)', '<input id="l4" type="number" min="0" name="ac" value="">')}</div>
    <div class="two">${field('l5', 'Registration (estimate)', '<input id="l5" type="number" min="0" name="rg" value="">')}${field('l6', 'Other (estimate)', '<input id="l6" type="number" min="0" name="ot" value="">')}</div>
    ${field('l7', 'Reason', `<textarea id="l7" name="why" rows="4" maxlength="800">I would like to attend ${esc(c.name)} to keep my knowledge current in ${esc(c.specialty)} and bring it back to the team. ${esc(cpd)}.</textarea>`)}
    <p class="note">${e.approverEmail ? 'To ' + esc(e.approverEmail) + '. ' : ''}You send it.</p>`,
    f => {
      const n = k => Math.max(0, +f.get(k) || 0), total = n('fl') + n('ac') + n('rg') + n('ot'), days = window.HoggyPack.leaveDays(c.start, c.end, n('before'), n('after'));
      const body = ['Hello' + (e.approverName ? ' ' + e.approverName : '') + ',', '', 'I would like to request study leave and approval for the following conference.', '',
        `Conference: ${c.name}`, `Organiser: ${c.organiser || ''}`, `Location: ${c.city}, ${c.country}`, `Dates: ${range(c)}${est ? ' (ESTIMATED, to be confirmed with the organiser)' : ''}`,
        `Leave requested: about ${days} working day${days === 1 ? '' : 's'} including ${n('before')} travel day(s) before and ${n('after')} after (weekends excluded; public holidays not removed)`,
        `Website: ${c.sourceUrl || c.url || ''}`, '', `Estimated costs${S.profile.currency ? ' (' + S.profile.currency + ')' : ''}:`,
        n('fl') ? `- Flights: ${n('fl')}` : '', n('ac') ? `- Accommodation: ${n('ac')}` : '', n('rg') ? `- Registration: ${n('rg')}` : '', n('ot') ? `- Other: ${n('ot')}` : '', `Total estimate: ${total}`, '',
        'Reason:', String(f.get('why') || ''), '', `CPD: ${cpd}`, '', 'Please let me know if you need anything further, and the approval reference to quote on my claim.', '', 'Regards,', S.profile.name || ''].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
      download(`study-leave-${c.id}.eml`, window.HoggyPack.buildEml({ to: e.approverEmail || '', subject: `Study leave request - ${S.profile.name || 'Clinician'} - ${c.name} - ${range(c)}`, body, attachments: [] }), 'message/rfc822');
      S.leave = S.leave || {}; S.leave[c.id] = { drafted: today(), total, est: { flights: n('fl'), accommodation: n('ac'), registration: n('rg'), other: n('ot') } }; save(); closeOverlay(); toast('Draft downloaded. Open it to send.');
    }, 'Create email draft');
}

/* ---------- claim pack ---------- */
const CLAIM_HEAD = () => ['Date', 'Vendor', 'Category', 'Amount', 'Currency', 'FX rate', 'Claimed (' + S.profile.currency + ')', 'Personal portion excluded', 'Nights', 'Note', 'Policy check', 'Policy clause', 'File', 'Conference', 'Supplier ABN', 'GST', 'Tax invoice check'];
const tripReceipts = t => S.receipts.filter(r => r.tripId === t.id).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
/* what the schedule adds under the receipt lines: receipts the doctor does not have (with the reason) and tax-invoice flags */
const notesOf = t => HP().packNotes(tripChecklist(t), tripReceipts(t));
const scheduleCsv = (t, refs) => { const n = notesOf(t), head = refs ? ['Ref', ...CLAIM_HEAD()] : CLAIM_HEAD(), rows = claimRows(t).map((row, i) => refs ? ['R' + (i + 1), ...row] : row); return csv([head, ...rows, ...(n.csvRows.length ? [[], ['Schedule notes'], ...n.csvRows] : []), ...(planned(t) ? [[], ['Trip plan (work portion claimed)'], ...tripClaimLines(t).map(l => [l])] : [])]); };
function claimRows(t) {
  const c = ofTrip(t), rs = S.receipts.filter(r => r.tripId === t.id).sort((a, b) => (a.date || '').localeCompare(b.date || '')), pol = policyFor(t, rs), e = EMP(), lim = !!(e.hotelPerNight || e.mealsPerDay || Object.values(S.profile.caps || {}).some(Boolean));
  return rs.map(r => { const p = pol.filter(i => i.id === r.id); return [r.date, r.vendor, r.category, r.amount, r.currency, r.fxRate || '', Math.round(claimAmt(r) * 100) / 100, personalOf(r) ? Math.round(personalOf(r) * 100) / 100 : '', r.nights || '', [r.note, (splitOf(r) || {}).personal ? splitOf(r).rule : ''].filter(Boolean).join('. '), p.length ? 'OVER LIMIT, justified: ' + (r.excuse || '') : (lim ? 'Within limits entered' : 'No limits entered'), p.length ? (e.clause || '') : '', r.fileName || '', c.name, r.abn ? HP().fmtAbn(r.abn) : '', r.gst ?? '', HP().taxFlags(r).map(x => x.t).join('; ') || ((r.currency || 'AUD') === 'AUD' ? 'OK' : 'Not checked (not AUD)')]; });
}
function printPack(t) {
  const c = ofTrip(t), rs = S.receipts.filter(r => r.tripId === t.id).sort((a, b) => (a.date || '').localeCompare(b.date || '')), tot = rs.reduce((a, r) => a + claimAmt(r), 0);
  let html = '';
  const w = { document: { write: s => { html += s; }, close() { } } };
  const rows = rs.map((r, i) => `<tr><td>R${i + 1}</td><td>${esc(r.date)}</td><td>${esc(r.vendor)}</td><td>${esc(r.category)}</td><td>${esc([r.note, personalOf(r) ? 'Personal portion ' + money(personalOf(r)) + ' excluded' + (splitOf(r) && splitOf(r).personal ? ' (' + splitOf(r).rule + ')' : '') : '', r.excuse ? 'Over limit, justified: ' + r.excuse : ''].filter(Boolean).join('. '))}</td><td style="text-align:right">${esc(money(claimAmt(r)))}${r.currency !== S.profile.currency ? ' (' + esc(money(r.amount, r.currency)) + ' @ ' + esc(r.fxRate) + ')' : ''}</td></tr>`).join('');
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Expense claim — ${esc(c.name)}</title><style>body{font:14px/1.5 -apple-system,Segoe UI,sans-serif;max-width:800px;margin:40px auto;padding:0 20px;color:#111}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left}h1{margin:0}.t{font-size:22px;font-weight:700;text-align:right;margin-top:16px}</style><h1>Expense claim</h1><p>${esc(S.profile.name || 'Clinician')} · ${esc(c.name)}, ${esc(c.city)} · ${esc(range(c))}<br>Prepared with Hoggy on ${esc(fmtD(today()))}. ${rs.length} receipt${rs.length > 1 ? 's' : ''}. The receipt files are sent separately, numbered R1 to R${rs.length} in date order.</p><table><tr><th>Ref</th><th>Date</th><th>Vendor</th><th>Category</th><th>Note</th><th style="text-align:right">Amount</th></tr>${rows}</table><div class="t">Total ${esc(money(tot))}${planned(t) ? ' (work portion)' : ''}</div>${currencyLine(rs) ? `<p>${esc(currencyLine(rs))}</p>` : ''}${planned(t) ? tripPackHtml(t) : ''}${(() => { const n = HP().packNotes(tripChecklist(t), rs); return (n.missing.length ? `<h2>Receipts not attached</h2><table><tr><th>Receipt</th><th>Reason</th></tr>${n.missing.map(i => `<tr><td>${esc(i.label)}</td><td>${esc(i.status === 'waived' ? i.reason : 'Not added yet (no reason given)')}</td></tr>`).join('')}</table>` : '') + (n.flagged.length ? `<h2>Tax invoice check</h2><table><tr><th>Ref</th><th>Vendor</th><th>Note</th></tr>${n.flagged.map(x => `<tr><td>${esc(x.ref)}</td><td>${esc(x.vendor)}</td><td>${esc(x.flags.map(f => f.t).join('; '))}</td></tr>`).join('')}</table>` : ''); })()}`);
  const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-same-origin allow-modals'); f.style.cssText = 'position:fixed;width:0;height:0;border:0'; f.srcdoc = html;
  f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Print failed. Use Export CSV'); } setTimeout(() => f.remove(), 3000); };
  document.body.appendChild(f);
}


/* ---------- backend: auth, sync, shared reviews, inbox ---------- */
async function api(path, o = {}) {
  try {
    const r = await fetch(path, { method: o.method || 'GET', headers: { 'X-Requested-With': 'hoggy', ...(o.body ? { 'Content-Type': 'application/json' } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined, credentials: 'same-origin' });
    const ct = r.headers.get('content-type') || '';
    if (r.status >= 500) noteTrouble(true); else if (r.ok && NET.trouble && NET.online) noteTrouble(false);
    if (!ct.includes('json')) return { error: 'offline', status: r.status };
    const j = await r.json(); return r.ok ? j : { ...j, status: r.status };
  } catch (e) { return { error: 'offline', status: 0 }; }
}
async function loadRatings() { const r = await api('/api/ratings'); if (!r.error) { NET.ratings = r; if (route() === 'discover' && $('#results')) results(); } }
/* reviews of the whole series, plus fresh scores so the score line matches the badges (an admin may have verified one since) */
async function loadReviews(id) { const c = byId(id); if (!c) return false; const key = skey(c), [r, rt] = await Promise.all([api('/api/reviews?series=' + encodeURIComponent(key)), api('/api/ratings')]); if (!rt.error) NET.ratings = rt; if (r.error || !Array.isArray(r)) return false; NET.reviews[key] = r; return true; }
async function loadMine() { if (!NET.user) { NET.mine = []; return; } const r = await api('/api/my-reviews'); if (Array.isArray(r)) NET.mine = r; }
let syncT = null;
function scheduleSync() { if (!NET.user) return; clearTimeout(syncT); syncT = setTimeout(pushState, 1200); }
function syncPayload() { const o = JSON.parse(JSON.stringify(S)); delete o.reviews; if (o.profile && o.profile.employer) for (const k of ['employeeId', 'costCentre', 'approverName', 'approverEmail', 'adminEmail']) delete o.profile.employer[k]; return o; }
/* merge two states by record id so neither side's receipts are lost (local wins on the same id) */
function mergeState(srv, loc) {
  const by = (a, b) => { const m = new Map(); (a || []).forEach(x => m.set(x.id, x)); (b || []).forEach(x => m.set(x.id, x)); return [...m.values()]; };
  const d = defaults();
  return { ...d, ...srv, ...loc, trips: by(srv.trips, loc.trips), receipts: by(srv.receipts, loc.receipts), cpd: by(srv.cpd, loc.cpd), certs: by(srv.certs, loc.certs), saved: [...new Set([...(srv.saved || []), ...(loc.saved || [])])], claims: { ...(srv.claims || {}), ...(loc.claims || {}) }, leave: { ...(srv.leave || {}), ...(loc.leave || {}) }, profile: { ...d.profile, ...(srv.profile || {}), ...(loc.profile || {}), caps: { ...(srv.profile || {}).caps, ...(loc.profile || {}).caps }, employer: { ...((srv.profile || {}).employer || {}), ...((loc.profile || {}).employer || {}) } } };
}
async function pushState() {
  if (!NET.user || NET.busy) return; NET.busy = true;
  const r = await api('/api/state', { method: 'PUT', body: { state: syncPayload(), baseRev: NET.rev } });
  NET.busy = false;
  if (r.status === 409) { const sv = await api('/api/state'); if (!sv.error && sv.state) { S = mergeState(sv.state, { ...S, reviews: undefined }); S.reviews = S.reviews || []; NET.rev = sv.rev; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } NET.busy = false; await pushState(); render(); return toast('Merged with your other device'); } return; }
  if (!r.error) NET.rev = r.rev;
}
async function pullState(force) {
  const r = await api('/api/state'); if (r.error) return;
  const hasLocal = !!(S.trips.length || S.receipts.length || S.cpd.length || (S.certs || []).length), me = String(NET.user.id), owner = getOwner();
  const adopt = st => { const d = defaults(), keep = (S.profile || {}).employer || {}; S = { ...d, ...st, reviews: S.reviews, profile: { ...d.profile, ...(st.profile || {}), caps: { ...((st.profile || {}).caps || {}) }, employer: { ...((st.profile || {}).employer || {}), ...(owner === me ? keep : {}) } } }; S.trips = S.trips.filter(keepTrip); if (hasLegacyCaps(S.profile.caps)) S.profile.caps = {}; if (migrateSpecialty(S.profile)) scheduleSync(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };
  if (owner && owner !== me && hasLocal) { /* another person's data is on this browser: never push it into this account */
    await DB.wipe(); FILES.clear(); UNSAVED.clear(); const th = (S.profile || {}).theme; S = defaults(); if (th) S.profile.theme = th;
    if (r.state) adopt(r.state); else try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
    setOwner(me); NET.rev = r.rev; render(); return;
  }
  if (!owner && hasLocal && r.state && !force) { /* guest data made before signing in: ask, do not assume */
    if ((await ask('Keep trips from this device?\n\nTrips or receipts from before you signed in.', 'Add to account', false, 'Remove')) !== false) { S = mergeState(r.state, S); S.trips = S.trips.filter(keepTrip); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } NET.rev = r.rev; setOwner(me); await pushState(); render(); return; }
    await DB.wipe(); FILES.clear(); adopt(r.state); setOwner(me); NET.rev = r.rev; render(); return;
  }
  if (r.state && (force || !hasLocal)) { adopt(r.state); setOwner(me); NET.rev = r.rev; render(); return; }
  setOwner(me); NET.rev = r.rev; await pushState();
}
async function pullInbox(manual) {
  if (!NET.user) return; const items = await api('/api/inbox'); if (items.error) return; let n = 0;
  for (const it of items) {
    const done = S.receipts.find(r => r.inboxId === it.id);
    if (done) { const c = await api('/api/inbox/' + it.id + '/claim', { method: 'POST', body: { key: done.fileKey || 'none-' + done.id } }); if (!c.error) UNSAVED.delete(done.fileKey); continue; }
    const rcp = { id: uid(), inboxId: it.id, vendor: it.vendor || it.subject || 'Forwarded email', category: it.category || 'Other', amount: it.amount || 0, currency: it.currency || S.profile.currency, date: it.date || '', tripId: '', note: '', status: 'captured', created: Date.now(), via: 'email' };
    if (it.fileId) { let ok = false; try { const f = await fetch('/api/files/' + it.fileId, { headers: { 'X-Requested-With': 'hoggy' }, credentials: 'same-origin' }); if (f.ok) { const b = await f.blob(); rcp.fileKey = 'f-' + rcp.id; rcp.fileName = it.fileName; await DB.put(rcp.fileKey, b); FILES.add(rcp.fileKey); ok = true; } } catch (e) { } if (!ok) continue; /* leave it in the inbox and retry next poll */ }
    const trip = S.trips.filter(t => rcp.date && ofTrip(t)).find(t => { const c = ofTrip(t), d = new Date(rcp.date + 'T00:00:00'); return d >= new Date(c.start + 'T00:00:00') - 864e5 * 60 && d <= new Date(c.end + 'T00:00:00').getTime() + 864e5 * 14; }); if (trip) rcp.tripId = trip.id;
    S.receipts.push(rcp); save(); n++;
    const c = rcp.fileKey ? await api('/api/inbox/' + it.id + '/claim', { method: 'POST', body: { key: rcp.fileKey } }) : await api('/api/inbox/' + it.id, { method: 'DELETE' }); if (c.error && rcp.fileKey) UNSAVED.add(rcp.fileKey);
  }
  if (n) { save(); toast(`${n} receipt${n > 1 ? 's' : ''} arrived by email`); bgRender(); } else if (manual) toast('Inbox is empty');
}
/* the list, once: /api/conferences?view=slim (preloaded by index.html, ETag-cached). Offline or on a static host, the list
   bundled with the app (data/conferences.js) is loaded instead, only then. */
const slimDefaults = c => { if (c.cpdHours == null) c.cpdHours = 0; if (c.cpdBody == null) c.cpdBody = ''; if (c.priceFrom == null) c.priceFrom = 0; if (c.attendees == null) c.attendees = 0; return c; };
const loadScript = src => new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); });
let listUsed = false;
/* the list in start order (then id), as the server keeps it */
const byStart = (a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const okList = r => r && Array.isArray(r.conferences);
/* improve r3 item 1: the rest of the world is asked for only when a page needs it. Home, signed out, Australia & NZ, no
   trips or saved conferences draws from the AU/NZ part alone (with the whole list's counts from the server); Discover, a
   search, "Anywhere", a trip, a saved conference, an account or a conference address bring the rest. */
const REST = { p: null, failed: false };
const haveRest = () => !!(DATA.rest || DATA.full);
const restNeeded = () => route() !== 'home' || scope() !== 'ANZ' || S.trips.length > 0 || S.saved.length > 0 || !!NET.user || /^#\/(conference|report)\//.test(location.hash);
function ensureRest() {
  if (haveRest()) return Promise.resolve(true);
  if (!REST.p) { REST.failed = false; REST.p = listPart('rest').then(b => {
    if (!okList(b)) { REST.p = null; REST.failed = true; if (DATA.ready && NET.started) bgRender(); return false; }
    const have = new Set(CONFS.map(c => c.id)); b.conferences.forEach(c => { if (!have.has(c.id)) CONFS.push(slimDefaults(c)); }); CONFS.sort(byStart); UPC.key = ''; DATA.rest = true;
    if (DATA.ready) { listChecks(); if (route() === 'discover') { const t = $('#browse .tiles'); if (t) t.innerHTML = browseTiles(); } if (NET.started) bgRender(); } /* a late arrival: what confsReady would have checked */
    return true; }); }
  return REST.p;
}
async function loadConferences() {
  /* the request made at start-up, once; a later call (Try again) asks again */
  const pa = LIST && !listUsed ? (listUsed = true, LIST) : listPart('anz');
  if (restNeeded()) ensureRest(); /* asked for alongside, as before, when this page will need it */
  const a = await pa;
  if (okList(a) && a.conferences.length) {
    NET.counts = a.counts || null; NET.confUpdated = a.updated; if (a.fallback) noteTrouble(true);
    if (!DATA.ready || !CONFS.length) { CONFS.length = 0; a.conferences.forEach(c => CONFS.push(slimDefaults(c))); CONFS.sort(byStart); UPC.key = ''; FULL.clear(); DATA.full = false; DATA.rest = false; }
    if (REST.p) { DATA.part = true; if (NET.started && route() === 'home' && homeEarly()) bgRender(); const ok = await ensureRest(); DATA.part = false;
      if (!ok) { CONFS.length = 0; UPC.key = ''; } } /* half a list is no list: the bundled one, below */
  }
  if (!CONFS.length && (await loadScript('/data/conferences.js')) && Array.isArray(window.HOGGY_CONFERENCES)) { window.HOGGY_CONFERENCES.forEach(c => CONFS.push(c)); DATA.full = true; NET.counts = null; }
  confsReady();
}
/* first time the list is in: drop saved ids that are gone, fetch the full rows of the doctor's trips and saved
   conferences, open a waiting deep link, redraw */
/* drop saved ids and trips whose conference is gone: only against the whole list, never the AU/NZ part alone */
function listChecks() { if (!CONFS.length || !haveRest() || DATA.checked) return; DATA.checked = true; S.trips = S.trips.filter(keepTrip); S.saved = S.saved.filter(id => CONFS.some(c => c.id === id)); }
function confsReady() {
  const first = !DATA.ready; DATA.ready = true;
  if (first) listChecks();
  hydrate(S.trips.map(t => t.confId).concat(S.saved)).then(n => { if (n && NET.started) bgRender(); });
  if (DEEP.wait) { const f = DEEP.wait; DEEP.wait = null; f(); }
  if (first) setTimeout(startExp, 0);
  if (first && NET.started) { if (route() === 'discover') { const a = document.activeElement, id = a && a.id, pos = a && a.selectionStart; render(); const n = id && document.getElementById(id); if (n) { n.focus({ preventScroll: true }); try { n.setSelectionRange(pos, pos); } catch (e) { } } } else bgRender(); }
}
/* full rows for conferences the page is about to show (a conference page, trips): one request for up to 60 ids.
   Resolves to the number of rows filled in. A failure leaves the slim row (it is still marked, so nothing loops). */
const FULL = new Set();
/* ROW: rows filled in (ok) and requests that failed (failed, so a conference page can say so and offer Try again) */
const ROW = { ok: new Set(), failed: new Set() };
async function hydrate(ids) {
  if (DATA.full) return 0;
  const want = [...new Set(ids)].filter(id => id && !FULL.has(id) && CONFS.some(c => c.id === id)).slice(0, 60); if (!want.length) return 0;
  want.forEach(id => { FULL.add(id); ROW.failed.delete(id); });
  const r = await api('/api/conferences?ids=' + want.map(encodeURIComponent).join(','));
  if (r.error || !Array.isArray(r.conferences)) { want.forEach(id => { FULL.delete(id); ROW.failed.add(id); }); return 0; }
  let n = 0; for (const f of r.conferences) { const c = CONFS.find(x => x.id === f.id); if (c) { Object.assign(c, f); ROW.ok.add(c.id); n++; } }
  want.forEach(id => { if (!ROW.ok.has(id)) ROW.ok.add(id); }); /* not on the server any more: what the list has is all there is */
  return n;
}
/* a conference page's row state: 'ok' (full), 'loading' or 'failed' */
const rowState = id => DATA.full || ROW.ok.has(id) ? 'ok' : ROW.failed.has(id) ? 'failed' : 'loading';
/* the open conference page is redrawn when its full row arrives or fails (only if it is still the one open) */
function fillRow(id) { hydrate([id]).then(() => { const o = $('#overlay'); if (!o.hidden && o.dataset.conf === id && o.querySelector(`.dt [data-act=report][data-id="${CSS.escape(id)}"]`)) detail(id, false); }); }
/* courses: the catalogue with per-course counts first; a course's sessions when a page needs them. A static host (no API) gets the
   bundled files whole, and the counts are worked out here. */
async function loadStaticCourses() {
  try {
    const [a, b] = await Promise.all(['data/courses/catalogue.json', 'data/courses/sessions.json'].map(u => fetch(u, { credentials: 'same-origin' }).then(x => x.ok ? x.json() : null)));
    if (!a || !b) return false;
    Object.assign(COURSES, { cat: HC.publicCatalogue(a), sessions: HC.upcomingSessions(b.sessions.map(HC.publicSession), today()), full: true, loaded: true });
    COURSES.summary = HC.courseSummary(COURSES.sessions, today()); return true;
  } catch (e) { return false; }
}
function ensureSessions(id) {
  if (!id || haveSessions(id)) return Promise.resolve(true);
  if (COURSES.pending.has(id)) return COURSES.pending.get(id);
  const p = api('/api/courses?course=' + encodeURIComponent(id)).then(async r => {
    if (r.error || !Array.isArray(r.sessions)) return (await loadStaticCourses()) && COURSES.full;
    COURSES.sessions = HC.upcomingSessions(COURSES.sessions.filter(s => s.courseId !== id).concat(r.sessions), today()); COURSES.have.add(id); return true;
  }).finally(() => COURSES.pending.delete(id));
  COURSES.pending.set(id, p); return p;
}
/* load what the current page shows, then redraw once */
function needSessions(ids) {
  const want = [...new Set(ids.filter(id => id && !haveSessions(id)))]; if (!want.length || !COURSES.loaded) return;
  Promise.all(want.map(ensureSessions)).then(() => { if (['courses', 'certs'].includes(route())) bgRender(); });
}
async function loadCourses() {
  const r = await api('/api/courses');
  if (r.error || !Array.isArray(r.courses) || !r.summary) { if (!(await loadStaticCourses())) return; }
  else Object.assign(COURSES, { cat: { generated: r.generated, courses: r.courses }, summary: r.summary, loaded: true });
  if (['courses', 'certs', 'discover'].includes(route())) bgRender(); else renderNav();
}
async function boot() {
  if (NET.booting) return; NET.booting = true;
  try { await boot0(); } finally { NET.booting = false; }
}
async function boot0() {
  /* the account not confirmed within 4 s (a hotel wifi sign-in page, one bar, the server down): the trip page shows the
     saved copy, read-only, until the answer comes (review r14 fix 1) */
  const slow = NET.booted ? 0 : setTimeout(() => { if (NET.online) return; NET.meSlow = true; IT.items = null; bgRender(); }, 4000);
  await loadConferences();
  if (!COURSES.loaded) loadCourses(); /* after the conference list: it would share the line with it */
  const me = await api('/api/me'); clearTimeout(slow);
  if (me.error) { NET.meSlow = false; if (!NET.meFailed) IT.items = null; NET.online = false; NET.meFailed = true; if (me.status >= 500) noteTrouble(true); renderAcct(); syncFiles(); bgRender(); return; }
  NET.online = true; NET.meSlow = NET.meFailed = false; NET.user = me.user; NET.mail = me.mail || { live: false }; noteTrouble(false); await Promise.all([loadRatings(), loadTop('')]);
  if (NET.user) { await pullState(); await pullInbox(); await loadMine(); await loadHosp(); await itUpload(); }
  IT.items = null; IT.at = 0;
  if (ensureTags()) save();
  if (!NET.timer) NET.timer = setInterval(() => { if (NET.user) { pullInbox(); refreshHosp(); } }, 60000);
  syncFiles();
  NET.booted = true; openReviewLink();
  if (window.__capsCleared) { window.__capsCleared = false; toast('Old default caps removed. Set your own in Settings.'); }
  bgRender();
}
/* Sign in / create account. Password rule shown next to the field; errors say what to do next. */
const PW_MIN = 10;
/* the places a profile can say it is in: the conference list's own country spellings, Australia and New Zealand first */
const COUNTRY_LIST = () => { const m = window.HoggyListings ? HoggyListings.countryMap(CONFS) : {}; const L = Object.entries(m).map(([code, v]) => ({ code, name: v.name })).sort((a, b) => a.name.localeCompare(b.name)); return [...L.filter(x => x.code === 'AU' || x.code === 'NZ'), ...L.filter(x => x.code !== 'AU' && x.code !== 'NZ')]; };
const NZ_REGIONS = ['Auckland', 'Wellington', 'Nelson', 'Canterbury', 'Otago', 'Waikato'];
const regionField = (country, cur, id) => { const L = country === 'Australia' ? HC.STATES_AU : country === 'New Zealand' ? NZ_REGIONS : null; return L ? field(id, country === 'Australia' ? 'State or territory' : 'Region', `<select id="${id}" name="region"><option value="">Choose…</option>${L.map(r => `<option ${r === cur ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>`) : ''; };
function authDialog(title, then, opts = {}) {
  if (NET.trouble && !NET.online) return openOverlay(`<div class="sheet center" role="dialog" aria-modal="true" aria-labelledby="atH"><div style="padding:22px"><div class="row" style="justify-content:space-between;margin-bottom:12px"><h2 id="atH" style="font-size:22px;margin:0">Sign-in unavailable</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close" autofocus>${icon('x')}</button></div><p style="color:var(--muted)">${TROUBLE}</p><div class="row" style="margin:18px 0 4px;justify-content:flex-end"><button class="btn" data-act="close">Close</button><button class="btn primary" data-act="retry">Try again</button></div></div></div>`, true);
  let mode = opts.mode || 'login', email = '', msg = '', offerSignin = false;
  const fromPage = $('#overlay').hidden; /* opened over a page (not over a conference): Back closes it (F10) */
  const prof = { name: S.profile.name || '', specialty: S.profile.specialty, country: S.profile.country, region: S.profile.region || '' };
  const specs = window.HoggySpecialties ? HoggySpecialties.DATA.canonical : [...new Set(CONFS.map(c => c.specialty))].sort();
  const draw = () => { const reg = mode === 'register'; openOverlay(`<div class="sheet center" role="dialog" aria-modal="true" aria-labelledby="afH"><form id="af" novalidate style="padding:22px"><div class="row" style="justify-content:space-between;margin-bottom:14px"><h2 id="afH" style="font-size:24px;margin:0">${esc(title || (reg ? 'Create account' : 'Welcome back'))}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon('x')}</button></div>
    ${reg ? field('au1', 'Name', `<input id="au1" type="text" name="name" maxlength="80" autocomplete="name" value="${esc(prof.name)}">`) : ''}${field('au2', 'Email', `<input id="au2" type="email" name="email" required maxlength="254" autocomplete="email" inputmode="email" value="${esc(email)}"${reg ? '' : ' autofocus'}>`)}
    <div class="field"><label for="au3">Password</label><input id="au3" type="password" name="password" required maxlength="200" autocomplete="${reg ? 'new-password' : 'current-password'}"${reg ? ` minlength="${PW_MIN}" aria-describedby="au3h"` : ''}>${reg ? `<p class="note field-hint" id="au3h">At least ${PW_MIN} characters</p>` : ''}</div>
    ${reg ? `${field('au4', 'Specialty', `<select id="au4" name="specialty">${specs.map(x => `<option ${x === prof.specialty ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`)}<div class="two">${field('au5', 'Country', `<select id="au5" name="country">${COUNTRY_LIST().map(x => `<option ${x.name === prof.country ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`)}<div id="au6w">${regionField(prof.country, prof.region, 'au6')}</div></div>` : ''}
    <p class="note" id="aerr" role="alert" style="color:var(--bad);min-height:18px">${esc(msg)}${offerSignin ? ' <button type="button" class="btn ghost sm" id="ato">Sign in instead</button>' : ''}</p><div class="row" style="justify-content:space-between;margin:6px 0 20px"><button type="button" class="btn ghost sm" id="amode">${reg ? 'I have an account' : 'Create account'}</button><button class="btn primary" type="submit" id="asub">${reg ? 'Create account' : 'Sign in'}</button></div></form></div>`, true);
    const pwIn = $('#au3'), hint = $('#au3h');
    const keepProf = () => { if (!$('#au4')) return; prof.name = $('#au1').value; prof.specialty = $('#au4').value; prof.country = $('#au5').value; prof.region = $('#au6') ? $('#au6').value : ''; };
    if ($('#au5')) $('#au5').addEventListener('change', () => { keepProf(); prof.region = ''; $('#au6w').innerHTML = regionField(prof.country, '', 'au6'); });
    if (reg && !opts.focused) { opts.focused = true; $('#au1').focus(); }
    const swap = (m, keepMsg) => { keepProf(); email = $('#au2').value.trim(); mode = m; title = ''; if (!keepMsg) { msg = ''; offerSignin = false; } draw(); };
    $('#amode').addEventListener('click', () => swap(reg ? 'login' : 'register'));
    if ($('#ato')) $('#ato').addEventListener('click', () => { msg = ''; offerSignin = false; swap('login', true); });
    if (hint) pwIn.addEventListener('input', () => { hint.classList.toggle('ok', pwIn.value.length >= PW_MIN); hint.classList.remove('bad'); });
    const say = (text, offer) => { msg = text; offerSignin = !!offer; $('#aerr').innerHTML = esc(text) + (offer ? ' <button type="button" class="btn ghost sm" id="ato">Sign in instead</button>' : ''); if (offer) $('#ato').addEventListener('click', () => { msg = ''; offerSignin = false; swap('login', true); }); };
    $('#af').addEventListener('submit', async e => {
      e.preventDefault(); const f = new FormData(e.target), em = String(f.get('email') || '').trim(), pw = String(f.get('password') || '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { say('Enter a valid email address.'); return $('#au2').focus(); }
      if (reg && pw.length < PW_MIN) { if (hint) hint.classList.add('bad'); say(`Password: at least ${PW_MIN} characters.`); return pwIn.focus(); }
      if (!pw) { say('Enter your password.'); return pwIn.focus(); }
      const btn = $('#asub'); btn.disabled = true; btn.textContent = reg ? 'Creating account…' : 'Signing in…'; say('');
      const r = await api('/api/' + mode, { method: 'POST', body: { email: em, password: pw, name: f.get('name') || '' } });
      if (r.error) {
        btn.disabled = false; btn.textContent = reg ? 'Create account' : 'Sign in';
        if (r.error === 'offline') return say(r.status === 0 ? 'Can\u2019t connect. Try again.' : 'Hoggy isn\u2019t responding. Try again shortly.');
        if (r.status >= 500) return say('Server error. Try again shortly.');
        if (reg && r.status === 409) { email = em; return say(r.error, true); }
        if (r.status === 401) { pwIn.value = ''; pwIn.focus(); }
        return say(r.error);
      }
      if (reg) keepProf();
      NET.user = r.user; IT.items = null; IT.at = 0; itUpload().then(() => itLoad(true)).then(() => bgRender()); if (!S.profile.name && r.user.name) S.profile.name = r.user.name; closeOverlay(true); toast(reg ? 'Account created' : 'Signed in'); await pullState(); await pullInbox(); await loadMine(); await loadHosp(); syncFiles();
      if (reg) { /* after pullState, which may have reset this device for the new account */
        Object.assign(S.profile, { name: prof.name.trim().slice(0, 80) || S.profile.name, specialty: prof.specialty, country: prof.country, region: prof.region }, profileFrom(prof)); S.onboard = { at: Date.now() }; save();
        if (!then) { if (route() !== 'home') location.hash = '#/home'; }
      }
      render(); if (then) then(); }); };
  draw(); if (fromPage) pushModal('signin');
}
function renderAcct() { const a = $('#acct'); if (!a) return; a.innerHTML = !NET.online ? `<span class="acct-note">${NET.trouble ? 'Sign-in unavailable' : 'Saved on this device'}</span>` : NET.user ? `<a class="acct-chip" href="#/settings" title="Signed in as ${esc(NET.user.email || NET.user.name)}"><span class="avatar" aria-hidden="true">${esc((firstName(NET.user.name || NET.user.email || '?') || '?').slice(0, 1).toUpperCase())}</span><span class="acct-name">${esc(firstName(NET.user.name || '') || NET.user.email)}</span></a><button class="btn sm ghost" data-act="signout">Sign out</button>` : '<button class="btn sm" data-act="signin">Sign in</button>'; }

/* ---------- client-ready: connection state, deep links, get started, report a problem, list your event ---------- */
function noteTrouble(on) { if (!!NET.trouble === !!on) return; NET.trouble = !!on; if (NET.started) bgRender(); }
/* links from the server-rendered pages: #/conference/<id>, #/report/conference/<id>, #/report/course/<id> */
const DEEP = { wait: null };
function deepLink() {
  /* a conference address with capitals or a query string still opens it (F9) */
  const m = location.hash.match(/^#\/(conference|report\/conference|report\/course)\/([A-Za-z0-9-]{1,80})(?:[?&].*)?$/); if (!m) return false;
  const id = m[2].toLowerCase();
  if (m[1] === 'report/course') { history.replaceState(null, '', '#/courses/' + id); render(); reportDialog('course', id); return true; }
  history.replaceState(null, '', '#/discover'); render();
  const open = () => { if (!byId(id) && !haveRest()) return ensureRest().then(ok => ok && byId(id) ? open() : toast('Listing removed')); if (!byId(id)) return toast('Listing removed'); if (m[1] === 'conference') return openConf(id); detail(id); if (m[1] === 'report/conference') reportDialog('conference', id); };
  if (byId(id)) open(); else DEEP.wait = open;
  return true;
}
/* after sign-up: a short checklist on Home until dismissed */
function getStarted() {
  if (!NET.user || !S.onboard || S.onboard.dismissed) return '';
  const items = [
    [!!S.profile.specialty, 'Pick specialty', S.profile.specialty ? esc(S.profile.specialty) : '', '#/settings'],
    [S.saved.length > 0, 'Save a conference', '', '#/discover'],
    [!!S.onboard.checked, 'Check college and home airport', esc([S.profile.cpdBody || 'No college', S.profile.homeAirport || S.profile.city || 'No airport'].join(' · ')), '#/settings'],
    [S.trips.length > 0, 'Plan a trip', '', '#/discover'],
    [(S.certs || []).length > 0, 'Add a certificate', '', '#/certs']];
  const done = items.filter(x => x[0]).length;
  return `<section class="panel getstarted" aria-labelledby="gsH"><div class="row panel-head"><h2 id="gsH">Get started <span class="tag">${done} of ${items.length} done</span></h2><button type="button" class="btn sm ghost" data-act="dismissonboard">Hide</button></div>
    <ul class="gs-list">${items.map(([ok, t, d, href], i) => `<li class="${ok ? 'ok' : ''}"><span class="gs-mark" aria-hidden="true">${ok ? '✓' : i + 1}</span><a href="${href}"><b>${t}</b><span class="sr-only">${ok ? ' (done)' : ' (to do)'}</span>${d ? `<span class="s">${d}</span>` : ''}</a></li>`).join('')}</ul></section>`;
}
/* "Report a problem with this listing" */
function reportDialog(kind, id) {
  const name = kind === 'course' ? (courseOf(id) || {}).name || id : (byId(id) || {}).name || id;
  const R = window.HoggyListings ? HoggyListings.REASONS : { other: 'Something else' };
  openOverlay(`<div class="sheet center" role="dialog" aria-modal="true" aria-labelledby="rpH"><form id="rpf" novalidate style="padding:22px"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h2 id="rpH" style="font-size:22px;margin:0">Report a problem</h2><button type="button" class="icon-btn" data-act="${kind === 'conference' ? 'rpback' : 'close'}" data-id="${esc(id)}" aria-label="Close">${icon('x')}</button></div>
    <p class="note" style="margin:0 0 14px">${esc(name)}</p>
    <fieldset class="rp-reasons"><legend>Problem</legend>${Object.entries(R).map(([k, l], i) => `<label class="tick"><input type="radio" name="reason" value="${k}"${i === 0 ? ' autofocus' : ''}> ${esc(l)}</label>`).join('')}</fieldset>
    ${field('rpn', 'Note (optional)', '<textarea id="rpn" name="note" maxlength="500" aria-describedby="rph" placeholder="e.g. the right dates and where you saw them"></textarea>')}<p class="note field-hint" id="rph" style="margin-top:-6px">No patient information.</p>
    <div class="hp" aria-hidden="true"><label>Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    <p class="note" id="rperr" role="alert" style="color:var(--bad);min-height:18px"></p>
    <div class="row" style="justify-content:flex-end;margin:4px 0 20px"><button type="button" class="btn" data-act="${kind === 'conference' ? 'rpback' : 'close'}" data-id="${esc(id)}">Cancel</button><button class="btn primary" type="submit">Send report</button></div></form></div>`, true);
  $('#rpf').addEventListener('submit', async e => {
    e.preventDefault(); const f = new FormData(e.target), body = { kind, id, reason: f.get('reason') || '', note: String(f.get('note') || ''), website: String(f.get('website') || '') };
    const v = window.HoggyListings ? HoggyListings.validateReport(body) : { ok: true };
    if (!v.ok) { $('#rperr').textContent = v.error; return (body.reason ? $('#rpn') : e.target.querySelector('input[name=reason]')).focus(); }
    const btn = e.target.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Sending…';
    const r = await api('/api/reports', { method: 'POST', body });
    if (r.error) { btn.disabled = false; btn.textContent = 'Send report'; $('#rperr').textContent = r.status === 0 ? 'Offline. Try again when connected.' : r.status >= 500 || r.error === 'offline' ? TROUBLE : r.error; return; }
    toast('Report sent'); if (kind === 'conference' && byId(id)) detail(id, false); else closeOverlay();
  });
}
/* "List your event": organisers, no account needed */
const LE = { sent: false, err: '', field: '', vals: {} };
VIEWS['list-event'] = function () {
  const head = `<div class="page-head"><div><span class="eyebrow">For organisers</span><h1>List your event</h1><p class="note">Checked before publishing. Email never shown.</p></div></div>`;
  if (LE.sent) return head + `<section class="panel le-done" aria-labelledby="leDoneH" tabindex="-1" id="leDone"><h2 id="leDoneH">Listing sent</h2><p style="color:var(--muted);margin-top:8px">We’ll check it against your event page.</p><div class="row" style="margin-top:16px"><button class="btn primary" data-act="leagain">List another</button></div></section>`;
  const v = LE.vals, specs = window.HoggySpecialties ? HoggySpecialties.DATA.canonical : [], ctry = COUNTRY_LIST();
  const inv = k => LE.field === k ? ` aria-invalid="true" aria-describedby="le-err"` : '';
  const val = k => esc(v[k] == null ? '' : v[k]);
  const sel = (k, opts, ph) => `<select id="le-${k}" name="${k}"${inv(k)} required><option value="">${ph}</option>${opts.map(([o, l]) => `<option value="${esc(o)}" ${String(v[k] || '') === String(o) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  return head + `<div class="cols le-cols"><form id="lef" class="panel le-form" novalidate aria-describedby="le-intro">
    <p class="note" id="le-intro" style="margin:0 0 14px">All fields required unless optional.</p>
    <div id="le-err" class="form-err" role="alert">${LE.err ? esc(LE.err) : ''}</div>
    ${field('le-kind', 'Type of event', sel('kind', [['conference', 'Conference or scientific meeting'], ['course', 'Course session']], 'Choose…'))}
    ${field('le-name', 'Event name', `<input id="le-name" name="name" type="text" maxlength="160" required value="${val('name')}"${inv('name')} placeholder="e.g. Annual Scientific Meeting 2027">`)}
    ${field('le-organiser', 'Organiser or society', `<input id="le-organiser" name="organiser" type="text" maxlength="120" required value="${val('organiser')}"${inv('organiser')}>`)}
    <div class="field"><label for="le-url">Official event page</label><input id="le-url" name="url" type="url" inputmode="url" maxlength="500" required value="${val('url')}" placeholder="https://"${LE.field === 'url' ? ' aria-invalid="true"' : ''} aria-describedby="le-urlh${LE.field === 'url' ? ' le-err' : ''}"><p class="note field-hint" id="le-urlh">Your page with the dates. Not a home page.</p></div>
    <div class="two">${field('le-start', 'Start date', `<input id="le-start" name="start" type="date" required value="${val('start')}"${inv('start')}>`)}${field('le-end', 'End date', `<input id="le-end" name="end" type="date" required value="${val('end')}"${inv('end')}>`)}</div>
    <div class="two">${field('le-city', 'City', `<input id="le-city" name="city" type="text" maxlength="80" required value="${val('city')}"${inv('city')}>`)}${field('le-countryCode', 'Country', sel('countryCode', ctry.map(x => [x.code, x.name]), 'Choose…'))}</div>
    <div class="two">${field('le-specialty', 'Specialty', sel('specialty', specs.map(x => [x, x]), 'Choose…'))}${field('le-format', 'Format', sel('format', [['In-person', 'In person'], ['Hybrid', 'Hybrid (in person and online)']], 'Choose…'))}</div>
    <fieldset class="le-cpd"><legend>CPD (optional, as stated on your page)</legend><div class="two">${field('le-cpdHours', 'CPD hours (optional)', `<input id="le-cpdHours" name="cpdHours" type="number" min="0" max="100" step="0.25" value="${val('cpdHours')}"${inv('cpdHours')}>`)}${field('le-cpdBody', 'Accredited by (optional)', `<input id="le-cpdBody" name="cpdBody" type="text" maxlength="60" value="${val('cpdBody')}" placeholder="e.g. RACP, ACEM">`)}</div></fieldset>
    ${field('le-blurb', 'One-line description (optional)', `<input id="le-blurb" name="blurb" type="text" maxlength="240" value="${val('blurb')}"${inv('blurb')}>`)}
    <div class="field"><label for="le-contactEmail">Contact email</label><input id="le-contactEmail" name="contactEmail" type="email" inputmode="email" autocomplete="email" maxlength="254" required value="${esc(v.contactEmail != null ? v.contactEmail : NET.user ? NET.user.email : '')}"${LE.field === 'contactEmail' ? ' aria-invalid="true"' : ''} aria-describedby="le-emh${LE.field === 'contactEmail' ? ' le-err' : ''}"><p class="note field-hint" id="le-emh">Private. Never shown.</p></div>
    <label class="tick le-auth"><input type="checkbox" name="authorised" id="le-authorised" ${v.authorised ? 'checked' : ''}${inv('authorised')}> I’m authorised to list this event</label>
    <div class="hp" aria-hidden="true"><label>Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    <div class="row" style="justify-content:space-between;margin-top:8px"><span class="note" style="margin:0">${NET.user ? `Signed in as ${esc(NET.user.email)}` : NET.online ? '<button type="button" class="linkbtn" data-act="signin">Sign in</button> (optional)' : ''}</span><button class="btn primary" type="submit" id="le-send">Send for checking</button></div>
  </form>
  <aside class="panel le-how" aria-labelledby="leHowH"><h2 id="leHowH">Next</h2><ol class="le-steps"><li>We check name, dates and city on your page.</li><li>It goes live as Confirmed.</li><li>Questions? We email you first.</li></ol><p class="note"><a class="u" href="/terms">Terms</a> · <a class="u" href="/privacy">Privacy</a></p></aside></div>`;
};
AFTER['list-event'] = () => {
  if (LE.sent) { const d = $('#leDone'); if (d) d.focus(); return; }
  const f = $('#lef'); if (!f) return;
  if (LE.field) { const el = $('#le-' + LE.field); if (el) el.focus(); }
  f.addEventListener('submit', async e => {
    e.preventDefault(); const fd = new FormData(f), b = Object.fromEntries(fd); b.authorised = !!fd.get('authorised'); LE.vals = { ...b };
    const L = window.HoggyListings, today0 = today();
    const v = L ? L.validateSubmission(b, { countries: L.countryMap(CONFS), today: today0 }) : { ok: true };
    const c = v.ok && L ? L.validateContact(b) : v;
    if (!v.ok || !c.ok) { const x = !v.ok ? v : c; LE.err = x.error; LE.field = x.field; return render(); }
    const btn = $('#le-send'); btn.disabled = true; btn.textContent = 'Sending…';
    const r = await api('/api/submissions', { method: 'POST', body: { ...b, cpdHours: b.cpdHours === '' ? null : +b.cpdHours } });
    if (r.error) { LE.err = r.status === 0 ? 'Offline. Send again when connected.' : r.status >= 500 || r.error === 'offline' ? TROUBLE : r.error; LE.field = r.field || ''; return render(); }
    Object.assign(LE, { sent: true, err: '', field: '', vals: {} }); render(); window.scrollTo(0, 0);
  });
};
/* keep keyboard focus inside an open dialog; the page behind it is inert */
document.addEventListener('keydown', e => {
  const o = $('#overlay'); if (e.key !== 'Tab' || o.hidden) return;
  const f = [...o.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([tabindex="-1"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null || x === document.activeElement);
  if (!f.length) { e.preventDefault(); return; }
  const first = f[0], last = f[f.length - 1];
  if (!o.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
window.addEventListener('offline', () => { NET.offline = true; bgRender(); });
window.addEventListener('online', () => { NET.offline = false; bgRender(); if (!NET.online) boot(); });

/* ---------- global events ---------- */
let md = null; document.addEventListener('mousedown', e => { md = e.target; });
document.addEventListener('input', e => { const f = e.target.closest && e.target.closest('[data-from]'); if (!f) return; const t = S.trips.find(x => x.id === f.dataset.from); if (!t) return; t.from = String(f.value).slice(0, 40).trim(); const a = document.querySelector(`[data-flights="${CSS.escape(t.id)}"]`); if (a) a.href = links(ofTrip(t), t.from || undefined).flights; save(); });
document.addEventListener('change', e => { if (e.target && e.target.id === 'nzBody') { S.profile.nzBody = String(e.target.value).slice(0, 20); save(); render(); } });
/* trip builder: the fare rule and moving a pinned experience to another day */
document.addEventListener('change', e => {
  const f = e.target.closest && e.target.closest('[data-fares],[data-pinmove]'); if (!f || !HT) return;
  const t = S.trips.find(x => x.id === (f.dataset.fares || f.dataset.pinmove)); if (!t) return;
  const p = HT.normPlan(t.plan);
  if (f.dataset.fares) p.fares = f.value; else { const x = p.pins.find(y => y.id === f.dataset.v); if (x) x.day = f.value; }
  t.plan = p; OPEN_PLAN.set(t.id, true); save(); render();
  const back = document.getElementById(f.id) || document.querySelector(f.dataset.fares ? `[data-fares="${CSS.escape(t.id)}"]` : `[data-pinmove="${CSS.escape(t.id)}"][data-v="${CSS.escape(f.dataset.v)}"]`); if (back) back.focus({ preventScroll: true });
});
/* Discover filters: toggles, selects, and the type-to-narrow lists in the sheets */
document.addEventListener('change', e => {
  const t = e.target; if (!t || !t.matches) return;
  if (t.matches('[data-pf]')) { profileField(t); return; }
  if (t.matches('input[data-lang]')) { setLangAll(!t.checked); UI.limit = 48; results(); return; }
  if (t.matches('input[data-fk]')) { const k = t.dataset.fk; UI[k] = k === 'cpd' ? (t.checked ? 1 : 0) : t.checked ? 'ANZ' : ''; UI.limit = 48; syncFilters(); results(); }
  else if (t.matches('select[data-fsel]')) { const k = t.dataset.fsel; UI[k] = t.value; if (k === 'country') Object.assign(UI, { region: '', city: '' }); if (k === 'from' || k === 'to') { UI.when = ''; if (UI.from && UI.to && UI.to < UI.from) UI[k === 'from' ? 'to' : 'from'] = t.value; } UI.limit = 48; syncFilters(); results(); }
});
document.addEventListener('input', e => {
  const t = e.target; if (!t || !t.matches) return;
  if (t.matches('[data-specq]')) { const q = t.value.trim().toLowerCase(), list = t.closest('.fgroup, .sstep').querySelector('.slist'); list.querySelectorAll('li').forEach(li => { li.hidden = !!q && !li.textContent.toLowerCase().includes(q); }); }
  else if (t.id === 'sWhere') { $('#sWhereL').innerHTML = whereList(t.value); }
});
document.addEventListener('toggle', e => { const d = e.target; if (d && d.matches && d.matches('details.tplan')) { OPEN_PLAN.set(d.dataset.trip, d.open); } }, true);
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); const ov = $('#overlay');
  if (e.target === ov && md === ov) return dismissSheet();
  if (!el) return;
  const a = el.dataset.act, id = el.dataset.id;
  if (a !== 'open' || !el.matches('a')) { /* allow links to proceed */ }
  if (a === 'open' && el.matches('a') && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0)) return; /* new tab: the page link */
  if (a === 'open' && el.matches('a')) e.preventDefault();
  if (a === 'skip') { e.preventDefault(); $('#main').focus(); return; }
  if (a.startsWith('it-') && await itAct(a, el)) return;
  if (a === 'register') return authDialog('', null, { mode: 'register' });
  if (a === 'retry') { noteTrouble(false); toast('Trying again…'); closeOverlay(); NET.online = false; await boot(); if (NET.trouble) toast('Still can\u2019t connect'); return; }
  if (a === 'report') return reportDialog(el.dataset.kind, id);
  if (a === 'rpback') { if (byId(id)) return detail(id, false); return closeOverlay(); }
  if (a === 'dismissonboard') { S.onboard = { ...(S.onboard || {}), dismissed: true }; save(); render(); toast('Checklist hidden'); return; }
  if (a === 'leagain') { LE.sent = false; render(); const n = $('#le-kind'); if (n) n.focus(); return; }
  if (a === 'rowretry') { fillRow(id); detail(id, false); return; }
  if (a === 'scope') { setScope(el.dataset.v); document.querySelectorAll('[data-act=scope]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === scope()))); if (route() === 'discover' && $('#results')) { UI.limit = 48; syncFilters(); results(); } else bgRender(); return; }
  if (a === 'clearfilters') { setLangAll(false); Object.assign(UI, { q: '', spec: 'All', region: '', country: '', city: '', when: '', from: '', to: '', cpd: 0, confirmed: '', hol: '', limit: 48, do: '', sort: 'date' }); history.replaceState(null, '', '#/discover'); if (!$('#overlay').hidden || FS.open) { const q = $('#q'); if (q) q.value = ''; syncFilters(); results(); return; } render(); const q = $('#q'); if (q) q.focus(); return; } /* don't put #main in the hash: the router would read it as a route */
  if (a === 'langall') { setLangAll(true); const s = $('#fLang'); if (s) s.checked = false; UI.limit = 48; results(); return; }
  if (a === 'view') { setListView(el.dataset.v); document.querySelectorAll('[data-act=view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === listView()))); const R = $('#results'); if (R) R.classList.toggle('rows', listView() === 'rows'); return; }
  if (a === 'anytime') { Object.assign(UI, { when: '', from: '', to: '', q: HSR.dateQuery(UI.q, today()).rest, limit: 48 }); const qi = $('#q'); if (qi) qi.value = UI.q; syncFilters(); results(); return; }
  if (a === 'theme') { S.profile.theme = ['auto', 'light', 'dark'].includes(el.dataset.v) ? el.dataset.v : 'auto'; save(); applyTheme(); document.querySelectorAll('[data-act=theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === S.profile.theme))); return; }
  if (a === 'pwshow') { const i = el.previousElementSibling; if (i && i.dataset.pw) { const on = i.type === 'password'; i.type = on ? 'text' : 'password'; el.textContent = on ? 'Hide' : 'Show'; el.setAttribute('aria-pressed', String(on)); } return; }
  if (a === 'restretry') { ensureRest().then(ok => { if (route() === 'discover') results(); }); results(); return; }
  if (a === 'anywhere') { Object.assign(UI, { region: '', country: '', city: '', limit: 48 }); syncFilters(); results(); return; }
  if (a === 'fset') { setFilter(el.dataset.k, el.dataset.v); if (el.classList.contains('tile')) { const h = $('#resH'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } } return; }
  if (a === 'searchsheet') return searchSheet();
  if (a === 'sshow') { dismissSheet(); return results(); }
  if (a === 'browseall') { UI.browseAll = !UI.browseAll; const t = $('#browse .tiles'); if (t) t.innerHTML = browseTiles(); el.textContent = UI.browseAll ? 'Show fewer' : 'Show all'; el.setAttribute('aria-expanded', String(UI.browseAll)); syncFilters(); return; }
  if (a === 'tripwin') { const m = $('#mtrip'); if (m) { m.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); const f = m.querySelector('[aria-pressed=true]') || m.querySelector('button'); if (f) f.focus({ preventScroll: true }); } return; }
  if (a === 'share') { const c = byId(id); if (!c) return; const url = location.origin + '/conferences/' + encodeURIComponent(c.id); try { if (navigator.share) await navigator.share({ title: c.name, url }); else { await navigator.clipboard.writeText(url); toast('Link copied'); } } catch (er) { } return; }
  if (a === 'howto') { const h = $('#how'); if (h) { h.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); h.focus({ preventScroll: true }); } return; }
  if (a === 'close') return dismissSheet();
  if (a === 'filters') return filterSheet(!FS.open, true);
  if (a === 'filtersclose') return filterSheet(false, el.matches('button'));
  if (a === 'toreviews') { const h = $('#rvh'); if (h) { h.scrollIntoView({ block: 'start' }); h.focus({ preventScroll: true }); } return; }
  if (a === 'tickpause') { const t = el.closest('.ticker'), on = !t.classList.contains('paused'); t.classList.toggle('paused', on); el.setAttribute('aria-pressed', String(on)); el.setAttribute('aria-label', on ? 'Play' : 'Pause'); el.innerHTML = icon(on ? 'play' : 'pause'); return; }
  if (a === 'review') { const c = byId(id); if (c) startReview(skey(c), { year: el.dataset.year ? +el.dataset.year : undefined }); return; }
  if (a === 'rvdone') return backToConf(id);
  if (a === 'rvedit' || a === 'rvproof' || a === 'rvdel') {
    const c = byId(el.dataset.conf), v = c && reviewsFor(c).find(x => String(x.id) === String(id)); if (!v) return;
    if (a === 'rvedit') return reviewForm(skey(c), { edit: v, conf: c.id });
    if (a === 'rvproof') return proofDialog([v], { conf: c.id });
    if (await ask(`Delete your review for ${v.editionYear}?`, 'Delete', true)) { const r = await api('/api/reviews/' + encodeURIComponent(id), { method: 'DELETE' }); if (r.error) return toast(r.error); await refreshReviews(c.id); toast('Review deleted'); detail(c.id, false); }
    return;
  }
  if (a === 'rvreport') { if (!(await ask('Report this review for moderation?', 'Report'))) return; const r = await api('/api/reviews/' + encodeURIComponent(id) + '/report', { method: 'POST' }); toast(r.error ? r.error : 'Reported'); return; }
  if (a === 'more') { UI.limit += 48; return results(); }
  if (a === 'toplist') { e.preventDefault(); UI.sort = 'rating'; UI.limit = 48; location.hash = '#/discover'; if (route() === 'discover') render(); return; }
  if (a === 'topfind') { UI.sort = 'date'; render(); const q = $('#q'); if (q) q.focus(); toast('Find a conference you attended, then Write review'); return; }
  if (a === 'covsuggest') { const c = byId(id); if (!c) return; if (!NET.user) return authDialog('Sign in to suggest a link', () => coverageDialog(c)); return coverageDialog(c); }
  if (a === 'ext') return; /* external link inside a clickable row: let it open, do nothing else */
  if (a === 'opencourse') { location.hash = '#/courses/' + id; return; }
  if (a === 'coursedates') return courseDatesSheet(id);
  if (a === 'session') return sessionSheet(id);
  if (a === 'plancourse') return planCourse(id);
  if (a === 'moresess') { CUI.limit += 25; return sessionList(); }
  if (a === 'sstate') { const u = new URLSearchParams(); if (CUI.country) u.set('country', CUI.country); u.set('state', el.dataset.v); if (CUI.lang !== 'en') u.set('lang', CUI.lang); history.replaceState(null, '', '#/courses/' + CUI.course + '?' + u); render(); return; }
  if (a === 'morecourses') { CUI.lim += 24; return bgRender(); }
  if (a === 'addcert') return certDialog();
  if (a === 'editcert') return certDialog({ edit: id });
  if (a === 'opencert') { const c = S.certs.find(x => x.id === id); return c && openFile(c); }
  if (a === 'rmcert') { const c = S.certs.find(x => x.id === id); if (c && await ask(`Delete your ${c.short || ''} certificate?`, 'Delete', true)) { if (c.fileKey) delFile(c.fileKey); S.certs = S.certs.filter(x => x.id !== id); save(); render(); toast('Certificate deleted'); } return; }
  if (a === 'ics') { const c = byId(id); if (c) download(c.id + '.ics', ics(c), 'text/calendar'); return; }
  if (a === 'signin') return authDialog();
  if (a === 'signout') { await pushState(); await api('/api/logout', { method: 'POST' }); NET.user = null; IT.items = null; IT.at = 0; try { localStorage.removeItem(IT_SAVED); } catch (e) { } if (window.caches) caches.open('hoggy-data-v1').then(c => c.keys().then(ks => Promise.all(ks.filter(k => /[?&]ids=/.test(k.url)).map(k => c.delete(k))))).catch(() => { }); /* the conferences opened (review r14 fix 7) */ NET.rev = 0; resetHosp(); if (await ask('Signed out. Remove your data from this device too?\n\nOK: remove (shared computers). Your account copy stays.\nCancel: keep it.', 'OK')) { await DB.wipe(); FILES.clear(); UNSAVED.clear(); const th = S.profile.theme; S = defaults(); if (th) S.profile.theme = th; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } setOwner(''); } toast('Signed out'); render(); return; }
  if (a === 'checkinbox') return pullInbox(true);
  if (a === 'delaccount') { return delAccountSheet(); }
  if (a === 'askok') return answer(true);
  if (a === 'askno') return answer(false);
  if (a === 'tripdays' || a === 'tripall' || (a === 'pinexp' && !el.dataset.trip)) {
    const c = byId(id); if (!c || !HT) return;
    if (a === 'pinexp') { pinExp(c, el.dataset.v); if (c.kind === 'course') sessionSheet(c.sessionId, c); else detail(c.id, false); }
    else { if (a === 'tripdays') { if (el.dataset.v === 'pick') TUI.pick = true; else { TUI.pick = false; TUI.days = +el.dataset.v; } } else TUI.all = !TUI.all; rerenderTrip(c); }
    const back = document.querySelector(`#mtrip [data-act="${a}"]${a === 'tripall' ? '' : `[data-v="${CSS.escape(el.dataset.v)}"]`}`); if (back) back.focus({ preventScroll: true });
    return;
  }
  if (a === 'tdays' || a === 'tpick' || a === 'tmatch') {
    const t = S.trips.find(x => x.id === id), c = t && ofTrip(t); if (!c || !HT) return;
    if (a === 'tdays') { TPICK.delete(t.id); return setWindow(t, +el.dataset.v, +el.dataset.v); }
    if (a === 'tpick') { TPICK.add(t.id); OPEN_PLAN.set(t.id, true); render(); const f = document.getElementById('tp-' + t.id + '-a'); if (f) f.focus(); return; }
    /* Match my flights: shown first, applied only on "Set dates" */
    if (!IT.items) await itLoad();
    const m = HT.matchFlights(c, tripItems(t)); if (!m) return toast('No flights in this trip');
    if (m.error) return toast(m.error);
    simpleDialog('Match my flights', `<p>Arrive ${esc(dayHead(m.arrive))} · leave ${esc(dayHead(m.leave))}</p><p class="note">${plural(m.before, 'day')} before, ${plural(m.after, 'day')} after the conference.</p>`, () => { closeOverlay(); TPICK.add(t.id); setWindow(t, m.before, m.after); toast('Trip dates set'); }, 'Set dates');
    return;
  }
  if (a === 'pinexp' || a === 'tplan' || a === 'ttravel' || a === 'unpin') {
    const t = a === 'pinexp' ? null : S.trips.find(x => x.id === id);
    if (a === 'pinexp') { const c = byId(id); if (!c) return; pinExp(c, el.dataset.v); const tr = S.trips.find(x => x.confId === c.id); if (tr) OPEN_PLAN.set(tr.id, true); render(); return; }
    if (!t || !HT) return; const c = ofTrip(t), p = HT.normPlan(t.plan);
    if (a === 'tplan') { const [k, d] = el.dataset.v.split(':'); p[k] = Math.max(0, Math.min(HT.MAX_EXTRA, p[k] + +d)); const sp = HT.span(c, p); p.travel = p.travel.filter(x => x >= sp.from && x <= sp.to); p.pins.forEach(x => { if (x.day < sp.from) x.day = sp.from; if (x.day > sp.to) x.day = sp.to; }); }
    if (a === 'ttravel') { const d = el.dataset.v; p.travel = p.travel.includes(d) ? p.travel.filter(x => x !== d) : p.travel.concat(d); }
    if (a === 'unpin') p.pins = p.pins.filter(x => x.id !== el.dataset.v);
    t.plan = p; OPEN_PLAN.set(t.id, true); save(); render();
    const back = document.querySelector(`[data-act="${a}"][data-id="${CSS.escape(id)}"][data-v="${CSS.escape(el.dataset.v)}"]`) || document.querySelector(`details.tplan[data-trip="${CSS.escape(id)}"] summary`); if (back && !back.disabled) back.focus({ preventScroll: true }); else { const st = document.querySelector(`details.tplan[data-trip="${CSS.escape(id)}"] .stepper button:not([disabled])`); if (st) st.focus({ preventScroll: true }); }
    return;
  }
  if (a === 'open') { if (e.target.closest('[data-act=save]')) return; return openConf(id); }
  if (a === 'save') { e.stopPropagation(); const i = S.saved.indexOf(id); i < 0 ? S.saved.push(id) : S.saved.splice(i, 1); save(); toast(i < 0 ? 'Saved' : 'Removed from saved'); renderNav(); if (!$('#overlay').hidden) detail(id); else { if (route() === 'discover') results(); else render(); } return; }
  if (a === 'plan') { if (!S.trips.some(t => t.confId === id)) { const t = { id: uid(), confId: id, status: 'planned', bookings: [] }; S.trips.push(t); OPEN_PLAN.set(t.id, true); if (!S.saved.includes(id)) S.saved.push(id); save(); } closeOverlay(); toast('Trip planned'); location.hash = '#/trips'; render(); return; }
  if (a === 'rmtrip') {
    /* the trip's bookings go with it, after a confirm that names them; receipts stay (review r3 decision 7) */
    const t0 = S.trips.find(x => x.id === id); if (!t0) return;
    if (HI && !IT.items) await itLoad();
    const its = HI ? tripItems(t0) : [], n = its.length;
    if (!(await ask(n ? `Remove this trip and its ${plural(n, 'booking')}?\n\nReceipts stay, unlinked.` : 'Remove this trip?\n\nReceipts stay, unlinked.', 'Remove', true))) return;
    if (n) {
      const loc = localItems(), mine = its.filter(x => !x.local);
      if (loc.some(x => x.tripId === id)) itWrite(IT_LOCAL, loc.filter(x => x.tripId !== id));
      if (mine.length && !NET.user) return toast('Sign in to remove its bookings');
      const left = [];
      for (const x of mine) { const r = await api('/api/itinerary/items/' + x.id, { method: 'DELETE' }); if (r.error && r.status !== 404) left.push(x); }
      if (left.length) { IT.items = (IT.items || []).filter(x => x.tripId !== id || left.includes(x)); render(); return toast(left[0] && 'Can\u2019t connect. Trip kept; try again'); }
      IT.items = (IT.items || []).filter(x => x.tripId !== id); if (NET.user) itWrite(IT_SAVED, { uid: NET.user.id, items: IT.items, at: Date.now() });
    }
    S.trips = S.trips.filter(t => t.id !== id); S.receipts.forEach(r => { if (r.tripId === id) r.tripId = ''; }); save(); if (hashParts().parts[1] === id) location.hash = '#/trips'; render(); return;
  }
  if (a === 'attend') { const t = S.trips.find(x => x.id === id), c = ofTrip(t); simpleDialog('Mark attended', `${field('h', 'CPD hours earned', `<input id="h" type="number" name="hours" min="0" step="0.5" value="${c.cpdVerified && c.cpdHours ? esc(c.cpdHours) : ''}" placeholder="From your certificate" autofocus>`)}${themeBoxes()}`, f => { t.status = 'attended'; S.cpd.push({ id: uid(), title: c.name, date: c.end, hours: Math.max(0, +f.get('hours') || 0), source: 'conference', tripId: t.id, themes: themeKeys(f) }); save(); closeOverlay(); toast('CPD hours logged'); render(); if (c.kind === 'course' && COURSES.cat && !S.certs.some(x => x.courseId === c.courseId && x.completed === c.end)) certDialog({ prefill: { courseId: c.courseId, completed: c.end <= today() ? c.end : '' } }); }, 'Log hours'); return; }
  if (a === 'addbook') { simpleDialog('Log a booking', `<div class="two">${field('b1', 'Type', '<select id="b1" name="type"><option>Flight</option><option>Hotel</option><option>Registration</option><option>Transport</option></select>')}${field('b2', 'Provider', '<input id="b2" type="text" name="vendor" required maxlength="60">')}</div><div class="two">${field('b3', 'Confirmation ref', '<input id="b3" type="text" name="ref" maxlength="30">')}${field('b4', 'Cost', '<input id="b4" type="number" step="0.01" min="0" name="amount" required>')}</div>`, f => { const t = S.trips.find(x => x.id === id); t.bookings.push({ id: uid(), type: f.get('type'), vendor: String(f.get('vendor')).slice(0, 60), ref: String(f.get('ref')).slice(0, 30), amount: +f.get('amount') || 0, date: today() }); save(); closeOverlay(); render(); }); return; }
  if (a === 'rmbook') { const t = S.trips.find(x => x.id === id); t.bookings = t.bookings.filter(b => b.id !== el.dataset.b); save(); render(); return; }
  if (a === 'addreceipt') { if (location.hash.includes('receipts') || true) { const inp = document.createElement('input'); } return receiptDialog({ tripId: id && S.trips.some(t => t.id === id) ? id : '' }); }
  if (a === 'openfile') { const r = S.receipts.find(x => x.id === id); return r && openFile(r); }
  if (a === 'editreceipt') { e.preventDefault(); return receiptDialog({ edit: id }); }
  if (a === 'rmreceipt') { if (await ask('Delete this receipt?', 'Delete', true)) { const r = S.receipts.find(x => x.id === id); if (r?.fileKey) delFile(r.fileKey); S.receipts = S.receipts.filter(x => x.id !== id); save(); closeOverlay(); render(); } return; }
  if (a === 'copy') { try { await navigator.clipboard.writeText(el.dataset.v); toast('Copied'); } catch (er) { toast('Copy failed'); } return; }
  if (a === 'exportcsv') { const t = S.trips.find(x => x.id === id); download(`claim-${ofTrip(t).id}.csv`, scheduleCsv(t, false)); return; }
  if (a === 'printpack') return printPack(S.trips.find(x => x.id === id));
  if (a === 'emailpack') return emailPack(S.trips.find(x => x.id === id));
  if (a === 'mailtopack') return mailtoPack(S.trips.find(x => x.id === id));
  if (a === 'leave') return leaveDialog(id);
  if (a === 'noreceipt') return noReceiptDialog(id, el.dataset.v);
  if (a === 'undonoreceipt') { const c = S.claims[id]; if (c && c.waived) { const w = { ...c.waived }; delete w[el.dataset.v]; S.claims[id] = { ...c, waived: w }; save(); render(); } return; }
  if (['reqapproval', 'hnotesread', 'hcode', 'hleave', 'apdecide', 'teamyear', 'setallow', 'resetallow', 'rmmember', 'markpaid'].includes(a)) return hospAct(a, el, id);
  if (a === 'submitclaim') { const t = S.trips.find(x => x.id === id);
    if (inHosp()) { /* a server record finance can see; the local status follows only once the server has it */
      const c = ofTrip(t), rs = S.receipts.filter(r => r.tripId === id), tot = rs.reduce((x, r) => x + claimAmt(r), 0); el.disabled = true;
      const r = await api('/api/claims', { method: 'POST', body: { tripRef: id, confId: c.id, event: eventOf(c), totalCents: Math.round(tot * 100), currency: S.profile.currency, receipts: rs.length } });
      if (r.error) { el.disabled = false; return toast(hErr(r)); }
      await loadHosp();
    }
    S.receipts.forEach(r => { if (r.tripId === id && r.status === 'captured') r.status = 'claimed'; }); S.claims[id] = { ...(S.claims[id] || {}), submitted: today() }; save(); toast(inHosp() ? 'Sent to ' + HOSP.org.name + ' finance' : 'Marked submitted'); render(); return; }
  if (a === 'paidclaim') { S.receipts.forEach(r => { if (r.tripId === id && r.status === 'claimed') r.status = 'paid'; }); S.claims[id] = { ...(S.claims[id] || {}), paid: today() }; save(); toast('Reimbursement recorded'); render(); return; }
  if (a === 'addcpd') { simpleDialog('Add CPD entry', `${field('c1', 'Activity', '<input id="c1" type="text" name="title" required maxlength="100" autofocus>')}<div class="two">${field('c2', 'Date', `<input id="c2" type="date" name="date" required value="${today()}">`)}${field('c3', 'Hours', '<input id="c3" type="number" name="hours" min="0.25" step="0.25" required>')}</div>${cpdTypeField()}${themeBoxes()}<p class="note" id="cpdHrs" role="alert" hidden></p>`, f => { const ty = String(f.get('type') || ''), h = +f.get('hours') || 0, w = $('#cpdHrs'); if (h > 24 && w && w.hidden) { w.hidden = false; w.textContent = `${h} hours in one entry? Save again to keep it.`; $('#c3').focus(); return; } S.cpd.push({ id: uid(), title: String(f.get('title')).slice(0, 100), date: f.get('date'), hours: +f.get('hours') || 0, source: 'manual', themes: themeKeys(f), ...(CPD_TYPES.some(t => t[0] === ty) ? { type: ty } : {}) }); save(); closeOverlay(); render(); }); return; }
  if (a === 'rmcpd') { S.cpd = S.cpd.filter(x => x.id !== id); save(); render(); return; }
  if (a === 'exportcpd') return download('cpd-log.csv', csv([['Date', 'Activity', 'Type', 'Source', 'Hours'], ...S.cpd.map(e => [e.date, e.title, cpdTypeLabel(e.type), e.source, e.hours])]));
  if (a === 'backup') return download('hoggy-backup.json', JSON.stringify(S, null, 2), 'application/json');
  if (a === 'wipe') { if (await ask('Erase Hoggy data on this device?' + (NET.user ? '\n\nYour account copy stays and reloads.' : '\n\nThis can\u2019t be undone.'), 'Erase', true)) { await DB.wipe(); FILES.clear(); UNSAVED.clear(); S = defaults(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } setOwner(''); if (NET.user) { await pullState(true); await syncFiles(); } render(); toast('Erased on this device'); } return; }
});
document.addEventListener('submit', e => { if (e.target && e.target.id === 'heroSearch') { e.preventDefault(); UI.q = String(new FormData(e.target).get('q') || '').trim(); UI.limit = 48; location.hash = '#/discover'; } });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#overlay').hidden) dismissSheet(); else if (e.key === 'Escape' && FS.open) filterSheet(false, true);
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card, .sess')) { e.preventDefault(); const d = e.target.dataset; if (d.act === 'opencourse') location.hash = '#/courses/' + d.id; else if (d.act === 'session') sessionSheet(d.id); else if (d.act === 'coursedates') courseDatesSheet(d.id); else openConf(d.id); }
});
window.addEventListener('hashchange', () => {
  /* Back from a conference to the page it was opened from: close the sheet, leave the page as it is (item 5) */
  if (SHEET.hash && location.hash !== SHEET.hash && location.hash === SHEET.under && !$('#overlay').hidden) { const back = { hash: SHEET.hash, under: SHEET.under }; SHEET.hash = null; closeOverlay(true); SHEET.back = back; return; }
  /* Forward into the conference just closed: open it on its own entry, no new one (F9) */
  if (SHEET.back && location.hash === SHEET.back.hash && $('#overlay').hidden) { const id = decodeURIComponent(location.hash.slice('#/conference/'.length)); if (byId(id)) { SHEET.under = SHEET.back.under; SHEET.hash = location.hash; SHEET.back = null; detail(id); return; } }
  if (deepLink()) return; if (reviewHash()) { closeOverlay(true); render(); return openReviewLink(); } if (!knownRoute()) return; if (HOSP_ROUTES.some(([k]) => k === route())) { HOSP.pend = HOSP.team = HOSP.finance = null; } closeOverlay(); const go = () => { render(); $('#main').focus({ preventScroll: true }); window.scrollTo(0, 0); }; if (MOTION && FS.route !== hashParts().parts.join('/')) MOTION.swap(go); else go(); });
S.certs = Array.isArray(S.certs) ? S.certs : []; /* trips and saved ids are checked against the list when it arrives (confsReady) */
NET.offline = navigator.onLine === false;
/* N3 (r2): a sheet's history entry outlives a reload. Step back onto the page's own entry and give it this address (with
   the place chosen in the sheet), so one Back leaves the page */
if (history.state && history.state.hoggySheet && history.length > 1) { MODAL.stale = location.href; history.back(); }
if (!deepLink()) render();
NET.started = true;
boot();
/* offline (itinerary slice 7): a service worker keeps the shell so a trip opens in the air; /sw-off turns it off here */
window.addEventListener('load', () => {
  if (!window.isSecureContext || !navigator.serviceWorker) return;
  let off = false; try { off = !!localStorage.getItem('hoggy.sw.off'); } catch (e) { }
  /* HOGGY_SW=off on the server: no worker, and any this browser has goes, with its caches (review r14 fix 3) */
  if (document.querySelector('meta[name="hoggy-sw"][content="off"]')) return navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.map(r => r.unregister()))).then(() => window.caches && caches.keys()).then(ks => Promise.all((ks || []).filter(k => k.startsWith('hoggy-')).map(k => caches.delete(k)))).catch(() => { });
  if (!off) navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { }); /* update(): a deploy is picked up on this load, the new shell serves the next */
});
/* what's on around each conference: fetched once the list is in and drawn (confsReady), so it never shares the line with
   the list or delays the first cards; Home's shelf and the conference sheet then have it ready */
function startExp() { (window.requestIdleCallback || (f => setTimeout(f, 1200)))(() => loadExp().then(ok => { if (ok && route() === 'home') fillTripShelf(); }), { timeout: 4000 }); }
if (DATA.ready) startExp();
})();
