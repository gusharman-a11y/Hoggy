/* Hoggy home page facts (computed from the conference list) and travel search links. Shared by the browser (window.HoggyStats) and tests.
   Honest numbers only: counts are exact, percentages are rounded DOWN, nothing is padded. */
(function (root) {
'use strict';
/* Date status of a conference row (B30):
   'confirmed'  read on the organiser's page with the page link, a verbatim quote and the date it was read stored
                (tools/merge-shards.js downgrades rows whose evidence breaks the rule in tools/evidence.js, so presence is enough here);
   'unchecked'  confirmed before Hoggy stored quotes (legacyConfirmed), or by any path without the evidence: dates kept, badge differs;
   'estimated'  not confirmed. */
function dateEvidence(c) {
  if (!c || c.datesConfirmed === false) return 'estimated';
  if (c.ev && !c.datesQuote) return c.ev; /* a slim list row carries the server's answer (slimConference) */
  if (c.datesSourceUrl && c.datesQuote && c.verifiedOn && !c.legacyConfirmed && !c.estimateReason) return 'confirmed';
  return 'unchecked';
}
/* A row the data team tagged listing: "course" is one dated run of a course (improve item 8), not a conference: it is
   counted as a course date and kept off the conference shelves and counts. No listing means a conference. */
const isCourseDate = c => !!c && c.listing === 'course';
function homeStats(list, todayIso) {
  const all = Array.isArray(list) ? list : [];
  const up0 = todayIso ? all.filter(c => c && c.end >= todayIso) : all, up = up0.filter(c => !isCourseDate(c));
  const confirmed = up.filter(c => dateEvidence(c) === 'confirmed').length, unchecked = up.filter(c => dateEvidence(c) === 'unchecked').length;
  return {
    conferences: up.length,
    countries: new Set(up.map(c => c.countryCode).filter(Boolean)).size,
    specialties: new Set(up.map(c => c.specialty).filter(Boolean)).size,
    confirmed,
    confirmedPct: up.length ? Math.floor(confirmed / up.length * 100) : 0,
    unchecked,
    uncheckedPct: up.length ? Math.floor(unchecked / up.length * 100) : 0,
    estimated: up.length - confirmed - unchecked,
    courseDates: up0.length - up.length
  };
}
/* Discover subtitle facts: the same exact counts as the home page plus the span of start dates actually listed,
   so the copy never claims a year or region the data does not hold. */
function discoverSummary(list, todayIso) {
  const all = Array.isArray(list) ? list : [];
  const up = todayIso ? all.filter(c => c && c.end >= todayIso) : all;
  const starts = up.filter(c => !isCourseDate(c)).map(c => c.start).filter(Boolean).sort();
  return Object.assign(homeStats(all, todayIso), { from: starts[0] || '', to: starts[starts.length - 1] || '' });
}
/* A few upcoming conferences with organiser-confirmed dates, soonest first, one per specialty: rows with stored evidence first,
   then (only to fill the row) confirmed rows whose source has not been re-checked. The caller labels the section from the result.
   With a home country code (r2, N2), its rows are picked first, up to half the row, so a New Zealander's shelf opens on New
   Zealand however many Australian meetings come sooner; then the row fills from the whole list. */
function exampleConfs(list, todayIso, n, home) {
  const seen = new Set(), out = [], k = n || 4;
  const L = (Array.isArray(list) ? list : []).filter(c => c && c.end >= todayIso && (c.sourceUrl || c.ev) && !isCourseDate(c)).sort((a, b) => a.start.localeCompare(b.start));
  const pick = (rows, max) => { for (const want of ['confirmed', 'unchecked']) for (const c of rows) {
    if (out.length >= max) return;
    if (dateEvidence(c) !== want || seen.has(c.specialty)) continue; seen.add(c.specialty); out.push(c);
  } };
  if (home) pick(L.filter(c => c.countryCode === home), Math.ceil(k / 2));
  pick(L, k);
  const rank = c => dateEvidence(c) === 'confirmed' ? 0 : 1;
  return home ? out.map((c, i) => [c, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].start.localeCompare(b[0].start) || a[1] - b[1]).map(x => x[0]) : out;
}
/* Pick real dates (improve item 9). The When filter as a date window { from, to } (ISO days), or null for any time:
   when 'n3' / 'n6' = from today for 3 or 6 months, 'ty' = the rest of this year, 'ny' = next year; or a month range
   from 'YYYY-MM' to 'YYYY-MM' (either end open). A row is in the window when its days overlap it. */
const pad2 = n => String(n).padStart(2, '0');
const lastDay = ym => { const [y, m] = ym.split('-').map(Number); return `${ym}-${pad2(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; };
function addMonthsIso(iso, n) { const [y, m, d] = iso.split('-').map(Number), t = new Date(Date.UTC(y, m - 1 + n, 1)), last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(Math.min(d, last))}`; }
const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
function dateWindow(w, todayIso) {
  const o = w || {}, y = +String(todayIso).slice(0, 4), from = YM.test(o.from || '') ? o.from : '', to = YM.test(o.to || '') ? o.to : '';
  if (from || to) { const a = from || to, b = to || from, lo = a <= b ? a : b, hi = a <= b ? b : a; return { from: from || !to ? lo + '-01' : todayIso, to: to || !from ? lastDay(hi) : '9999-12-31' }; }
  if (o.when === 'n3' || o.when === 'n6') return { from: todayIso, to: addMonthsIso(todayIso, o.when === 'n3' ? 3 : 6) };
  if (o.when === 'ty') return { from: todayIso, to: y + '-12-31' };
  if (o.when === 'ny') return { from: (y + 1) + '-01-01', to: (y + 1) + '-12-31' };
  return null;
}
const inWindow = (c, win) => !win || (!!c && c.start <= win.to && c.end >= win.from);
/* Prefilled search links (Hoggy does not book). Google Flights reads "Flights to X from Y on DATE through DATE". */
function addDays(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function travelLinks(c, from) {
  const q = encodeURIComponent, where = c.city + ', ' + c.country, out = c.start, back = c.end > c.start ? c.end : addDays(c.start, 1), f = String(from || '').trim();
  return {
    flights: `https://www.google.com/travel/flights?q=${q(`Flights to ${where} ${f ? 'from ' + f + ' ' : ''}on ${out} through ${back}`)}&hl=en`,
    hotels: `https://www.booking.com/searchresults.html?ss=${q(where)}&checkin=${out}&checkout=${back}&group_adults=1&no_rooms=1`,
    stays: `https://www.google.com/travel/hotels/${q(c.city)}?q=${q('hotels in ' + where)}&dates=${out},${back}`
  };
}
/* The list the app downloads first (improve item 3): what cards, shelves, filters, search and sorting read, nothing else.
   The page of one conference fetches the full row (GET /api/conferences?ids=). Long text (blurb, quotes), URLs and
   evidence fields stay on the server; `ev` is dateEvidence() worked out there. Zero and empty values are left out. */
const SLIM_KEEP = ['id', 'name', 'organiser', 'specialty', 'city', 'country', 'countryCode', 'region', 'lat', 'lng', 'start', 'end', 'format', 'tags', 'schedule', 'organiserType', 'kind', 'listing', 'listingType', 'flagged'];
function slimConference(c) {
  const o = { ev: dateEvidence(c) };
  for (const k of SLIM_KEEP) if (c[k] != null && c[k] !== '' && !(Array.isArray(c[k]) && !c[k].length)) o[k] = c[k];
  if (c.datesConfirmed === false) o.datesConfirmed = false;
  if (c.cpdVerified) { o.cpdVerified = true; o.cpdHours = c.cpdHours || 0; if (c.cpdBody) o.cpdBody = c.cpdBody; }
  if (c.priceFrom > 0 && c.priceSourceUrl) { o.priceFrom = c.priceFrom; o.priceSourceUrl = c.priceSourceUrl; }
  if (c.attendees > 0 && c.attendeesSourceUrl) { o.attendees = c.attendees; o.attendeesSourceUrl = c.attendeesSourceUrl; }
  return o;
}
/* Local first (improve item 4). Scope 'ANZ' (Australia & NZ) or '' (anywhere): a known doctor's country decides; signed
   out, the time zone does (an unknown one counts as AU). localOrder keeps a list's order but puts the home country
   first, then Australia and New Zealand, then the rest. */
const isANZ = c => !!c && (c.countryCode === 'AU' || c.countryCode === 'NZ');
const ANZ_TZ = /^(Australia\/|Pacific\/(Auckland|Chatham)$|Antarctica\/Macquarie$)/;
function defaultScope({ known, country, timeZone }) {
  if (known) return ['Australia', 'New Zealand', 'AU', 'NZ'].includes(country) ? 'ANZ' : '';
  return !timeZone || ANZ_TZ.test(timeZone) || /^(Etc\/)?UTC$/.test(timeZone) ? 'ANZ' : '';
}
/* signed out, the time zone stands in for the doctor's country and state (F8): null when it says neither */
const TZ_STATE = { Sydney: 'NSW', NSW: 'NSW', Broken_Hill: 'NSW', Lord_Howe: 'NSW', LHI: 'NSW', Yancowinna: 'NSW', ACT: 'ACT', Canberra: 'ACT', Melbourne: 'VIC', Victoria: 'VIC',
  Brisbane: 'QLD', Lindeman: 'QLD', Queensland: 'QLD', Adelaide: 'SA', South: 'SA', Perth: 'WA', West: 'WA', Eucla: 'WA', Hobart: 'TAS', Tasmania: 'TAS', Currie: 'TAS', Darwin: 'NT', North: 'NT' };
function tzHome(timeZone) {
  const z = String(timeZone || ''), m = z.match(/^Australia\/(\w+)$/);
  if (m) return TZ_STATE[m[1]] ? { country: 'Australia', code: 'AU', state: TZ_STATE[m[1]] } : { country: 'Australia', code: 'AU', state: '' };
  if (z === 'Antarctica/Macquarie') return { country: 'Australia', code: 'AU', state: 'TAS' };
  if (/^(Pacific\/(Auckland|Chatham)|NZ|NZ-CHAT)$/.test(z)) return { country: 'New Zealand', code: 'NZ', state: '' };
  return null;
}
const localRank = (c, home) => (c.countryCode === home ? 2 : 0) + (isANZ(c) ? 1 : 0);
const localOrder = (list, home) => list.map((c, i) => [c, i]).sort((a, b) => localRank(b[0], home) - localRank(a[0], home) || a[1] - b[1]).map(x => x[0]);
/* one day for every count (r2b): Australia's eastern date, on the server (/about) and in every browser (Home, Discover),
   so the numbers agree whatever the time zone of the viewer or the server */
const countDay = () => { try { return new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }); } catch (e) { return new Date().toISOString().slice(0, 10); } };
/* "Event page" (backlog item 11, r3 item 3): the organiser's page for this event. A row's url is often the society's home
   page; then the page the dates were read from (sourceUrl) is the event's own page. '' when there is neither */
const urlPath = u => { try { return new URL(u).pathname.replace(/\/+$/, ''); } catch (e) { return null; } };
function eventUrl(c) {
  const u = c && c.url, s = c && c.sourceUrl, up = u ? urlPath(u) : null;
  if (u && up) return u;
  if (s && urlPath(s) != null) return s;
  return u || '';
}
const api = { eventUrl, countDay, dateWindow, inWindow, addMonthsIso, isCourseDate, tzHome, isANZ, defaultScope, localOrder, slimConference, SLIM_KEEP, dateEvidence, homeStats, discoverSummary, exampleConfs, travelLinks, addDays };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HoggyStats = api;
})(typeof window !== 'undefined' ? window : globalThis);
