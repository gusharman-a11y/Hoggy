'use strict';
/* Courses wave 14 (30 Nov 2026): course centres' own date lists for course types the intl desk owns (RCUK ALS/NLS, ATLS, BSS).
   Why here: tools/merge-courses.js lets only the owning source add sessions to a course id (no --allow-shared in the weekly
   refresh), so a centre's own dates for an intl-owned course must come out of intl-run.js, or the refresh drops them.
   Courses wave 13 read these pages (tools/courses/x10/courses13-groups.js) but had to leave the rows out for that reason.
   Pages (read through tools/courses/http.js: robots.txt, >= 3 s per host, generic User-Agent, https only):
     ruh     ruh.nhs.uk ALS_course.asp "Course dates, costs and availability" table (Royal United Hospitals Bath): e-ALS, NLS, ATLS
     rcpsg   rcpsg.ac.uk/education listing (title, blurb, date, venue, "Find out more"), 10 pages sorted soonest: BSS, CCrISP
     cpgmc   cam-pgmc.ac.uk/courses listing (status, title, date, venue, price), 6 pages: BSS, CCrISP
     rcsi    RCSI "find a course" CPD pages (one page per run, "Next start date"), listed in www.rcsi.com/online/sitemap.xml: BSS, CCrISP
             (courses wave 14; RCSI's ATLS pages are read by courses14-groups.js under atls-acs, since intl's atls id is the UK course)
   Only rows with a date the page states are kept. intl-run.js drops a centre row when the RCUK, RCS England or RCSEd list
   already holds the same course, variant, start and town (the course owner's row wins). Rows for course types another
   source owns (APLS is a core id; courses13 keeps it) and Cambridge's ALS dates (RCUK lists Addenbrooke's ALS itself) are not
   taken here. Each row's datesQuote is made of whole lines of the page text.
   parse*(html, { today, pageUrl }) -> { sessions, skipped } ; fetchAll(client, { today, log }) -> { sessions, skipped, blocked } */
const { text, slug } = require('../util');

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const mon = s => MON[String(s).slice(0, 3).toLowerCase()];
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const okDate = d => !isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const linesOf = html => text(html).split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
const base = (o, today) => ({ variant: 'full', venue: null, endInferred: false, priceFrom: null, currency: null, seatsStatus: null, ...o, lastVerified: today, datesConfirmed: true });

const RUH_URL = 'https://ruh.nhs.uk/careers/training/ALS_course.asp';
const RUH_P = 'Royal United Hospitals Bath NHS Foundation Trust';
const RUH_T = { ATLS: ['atls', 'full'], NLS: ['rcuk-nls', 'full'], 'e-ALS': ['rcuk-als', 'e-als'] };
function parseRuh(html, { today, pageUrl = RUH_URL } = {}) {
  const L = linesOf(html), a = L.indexOf('External Cost'), sessions = [], skipped = [];
  if (a < 0) return { sessions, skipped: [{ reason: 'no course table' }] };
  for (let i = a + 1; i < L.length - 1; i++) {
    const t = RUH_T[L[i]]; if (!t) continue;
    const d = L[i + 1].replace(/[–—]/g, '-'); let m, start, end;
    if ((m = d.match(/^(\d\d)-(\w{3})-(\d\d)$/))) start = end = iso('20' + m[3], mon(m[2]), m[1]);
    else if ((m = d.match(/^(\d\d)-(\d\d) (\w{3}) (20\d\d)$/))) { start = iso(m[4], mon(m[3]), m[1]); end = iso(m[4], mon(m[3]), m[2]); }
    if (!start || !okDate(start) || !okDate(end)) { skipped.push({ reason: 'date not read', row: `${L[i]} ${L[i + 1]}` }); continue; }
    if (end < today) { skipped.push({ reason: 'finished', row: `${L[i]} ${L[i + 1]}` }); continue; }
    const fee = (L[i + 3] || '').match(/^£(\d+)$/);
    sessions.push(base({
      id: slug(t[0], t[1] === 'full' ? null : t[1], 'bath', start, 'ruh'), courseId: t[0], variant: t[1], provider: RUH_P,
      city: 'Bath', region: 'UK', country: 'GB', venue: 'Royal United Hospital, Bath', venueNote: 'the page names the hospital as course centre',
      start, end, priceFrom: fee ? +fee[1] : null, currency: fee ? 'GBP' : null,
      ...(fee ? { priceNote: `external cost on the page ("${L[i + 3]}"); RUH staff pay the internal cost` } : {}),
      bookingUrl: pageUrl, bookingUrlNote: 'apply with the Candidate Form linked on the same page', sourceUrl: pageUrl,
      datesQuote: `${L[i]} | ${L[i + 1]}`, sourceKind: 'Royal United Hospitals Bath course dates, costs and availability table (the course centre\'s own page)',
      ...(t[1] === 'e-als' ? { sessionNote: 'e-ALS: e-learning plus this one face-to-face day' } : {})
    }, today));
  }
  return { sessions, skipped };
}

/* RCPSG listing: ... title, blurb, date, venue, "Find out more" */
const RCPSG_P = 'Royal College of Physicians and Surgeons of Glasgow (RCPSG)';
const RCPSG_PAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => i === 1 ? 'https://rcpsg.ac.uk/events' : `https://rcpsg.ac.uk/education?&sort=earliest&page=${i}`);
const RCPSG_T = [[/^Basic Surgical Skills Course$/, 'bss'], [/^Care of the Critically Ill Surgical Patient \(CCrISP\)$/, 'ccrisp']];
function range(s) {
  s = String(s).replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/[–—]/g, '-').trim();
  let m;
  if ((m = s.match(/^(\d{1,2}) (\w+) (20\d\d)$/))) { const d = iso(m[3], mon(m[2]), m[1]); return [d, d]; }
  if ((m = s.match(/^(\d{1,2}) ?- ?(\d{1,2}) (\w+) (20\d\d)$/))) return [iso(m[4], mon(m[3]), m[1]), iso(m[4], mon(m[3]), m[2])];
  if ((m = s.match(/^(\d{1,2}) (\w+) ?- ?(\d{1,2}) (\w+) (20\d\d)$/))) return [iso(m[5], mon(m[2]), m[1]), iso(m[5], mon(m[4]), m[3])];
  return null;
}
function parseRcpsg(html, { today, pageUrl }) {
  const L = linesOf(html), sessions = [], skipped = [];
  for (let i = 4; i < L.length; i++) {
    if (L[i] !== 'Find out more') continue;
    const title = L[i - 4], blurb = L[i - 3], date = L[i - 2], venue = L[i - 1];
    const t = RCPSG_T.find(([re]) => re.test(title)); if (!t) continue;
    if (/^Online$/i.test(venue)) { skipped.push({ reason: 'online', title, date }); continue; }
    const r = range(date); if (!r || !r.every(okDate)) { skipped.push({ reason: 'date not read', title, date }); continue; }
    if (r[1] < today) continue;
    const cas = /Clinical Anatomy Skills Centre/i.test(venue);
    sessions.push(base({
      id: slug(t[1], 'glasgow', r[0], 'rcpsg'), courseId: t[1], provider: RCPSG_P, city: 'Glasgow', region: 'UK', country: 'GB',
      venue: cas ? venue + ' (University of Glasgow)' : '232–242 St Vincent Street, Glasgow (RCPSG)',
      ...(cas ? {} : { venueNote: 'listing names the College; address from the page footer' }),
      start: r[0], end: r[1], bookingUrl: 'https://rcpsg.ac.uk/education', sourceUrl: pageUrl,
      datesQuote: `${title} | ${blurb.slice(0, 80)} | ${date} | ${venue}`.slice(0, 200), sourceKind: 'RCPSG education listing (course, date and venue)'
    }, today));
  }
  return { sessions, skipped };
}

/* Cambridge PGMC listing: status, title, date, venue, price */
const CPGMC_P = 'Cambridge Postgraduate Medical Centre (Cambridge University Hospitals)';
const CPGMC_PAGES = [1, 2, 3, 4, 5, 6].map(i => i === 1 ? 'https://cam-pgmc.ac.uk/courses' : `https://cam-pgmc.ac.uk/courses?page=${i}`);
const CPGMC_T = [[/^Basic Surgical Skills \(BSS\)/, 'bss'], [/^Care of the Critically ill Surgical Patient \( CCrISP \)/, 'ccrisp']];
function parseCpgmc(html, { today, pageUrl }) {
  const L = linesOf(html), sessions = [], skipped = [];
  for (let i = 1; i < L.length - 3; i++) {
    const t = CPGMC_T.find(([re]) => re.test(L[i])); if (!t) continue;
    if (/ONLY|only\)/.test(L[i])) { skipped.push({ reason: 'own staff only', title: L[i] }); continue; }
    const st = L[i - 1]; if (!/^(Places Available|Course Full)$/.test(st)) continue;
    const ds = L[i + 1].replace(/(\d)(st|nd|rd|th)\b/g, '$1');
    let m, start, end;
    if ((m = ds.match(/^\w{3} (\d{1,2}) (\w{3}) - \w{3} (\d{1,2}) (\w{3}) (20\d\d)$/))) { start = iso(m[5], mon(m[2]), m[1]); end = iso(m[5], mon(m[4]), m[3]); }
    else if ((m = ds.match(/^\w{3} (\d{1,2}) (\w{3}) (20\d\d)$/))) { start = end = iso(m[3], mon(m[2]), m[1]); }
    if (!start || !okDate(start) || !okDate(end)) { skipped.push({ reason: 'date not read', title: L[i], date: L[i + 1] }); continue; }
    if (end < today) continue;
    const venue = L[i + 2], price = (L[i + 3] || '').match(/^£([\d,]+)\.00$/), p = price ? +price[1].replace(/,/g, '') : 0;
    sessions.push(base({
      id: slug(t[1], 'cambridge', start, 'cpgmc'), courseId: t[1], provider: CPGMC_P, city: /Huntingdon/.test(venue) ? 'Huntingdon' : 'Cambridge',
      region: 'UK', country: 'GB', venue, start, end, seatsStatus: st === 'Course Full' ? 'full' : 'open',
      priceFrom: p > 0 ? p : null, currency: p > 0 ? 'GBP' : null, ...(p > 0 ? { priceNote: `listing price "${L[i + 3]}"` } : {}),
      bookingUrl: pageUrl, sourceUrl: pageUrl, datesQuote: `${st} | ${L[i]} | ${L[i + 1]} | ${venue}`.slice(0, 200), sourceKind: 'Cambridge PGMC course list'
    }, today));
  }
  return { sessions, skipped };
}

/* RCSI course page: title "Basic Surgical Skills (Dublin)", price "€750", "Next start date" then "25/26 February 2027" */
const RCSI_SITEMAP = 'https://www.rcsi.com/online/sitemap.xml';
const RCSI_P = 'RCSI University of Medicine and Health Sciences (Royal College of Surgeons in Ireland)';
const RCSI_T = [[/\/basic-surgical-skills-[^/]+$/, 'bss'], [/\/care-of-the-critically-ill-surgical-patient-[^/]+$/, 'ccrisp']];
function rcsiDates(d) {
  const s = String(d).replace(/[–—]/g, '-').replace(/\s*([/-])\s*/g, '$1').trim();
  let m;
  if ((m = s.match(/^(\d{1,2})[/-](\d{1,2}) ([A-Za-z]+) (20\d\d)$/)) && mon(m[3])) return [iso(m[4], mon(m[3]), m[1]), iso(m[4], mon(m[3]), m[2])];
  if ((m = s.match(/^(\d{1,2}) ([A-Za-z]+) (20\d\d)$/)) && mon(m[2])) { const x = iso(m[3], mon(m[2]), m[1]); return [x, x]; }
  return null;
}
function parseRcsi(html, { today, pageUrl }) {
  const L = linesOf(html), sessions = [], skipped = [];
  const i = L.indexOf('Next start date'), title = (String(html).match(/<title>([^<]*?)\s*-\s*RCSI/) || [])[1] || '';
  if (i < 0 || !title) return { sessions, skipped: [{ reason: 'no start date line', pageUrl }], title };
  const d = L[i + 1], r = rcsiDates(d);
  if (!r || !r.every(okDate) || r[1] < r[0]) return { sessions, skipped: [{ reason: 'no exact date', date: d, pageUrl }], title };
  const t = RCSI_T.find(([re]) => re.test(pageUrl));
  const city = (title.match(/\(([^)]+)\)\s*$/) || title.match(/\)\s+([A-Z][a-z]+)$/) || [])[1];
  const where = L.find(x => /course takes place at /.test(x)), venue = where ? where.replace(/^.*course takes place at\s+(the\s+)?/, '').replace(/\s*\.$/, '').trim() : null;
  const fee = L.slice(0, i).map(x => x.match(/^€([\d,]+)$/)).find(Boolean);
  if (!t || !city || r[1] < today) return { sessions, skipped: t && city ? [] : [{ reason: 'not mapped', title, pageUrl }], title, dates: r, city, venue, dateLine: d };
  sessions.push(base({
    id: slug(t[1], city, r[0], 'rcsi'), courseId: t[1], provider: RCSI_P, city: city === 'Tallaght' ? 'Dublin' : city, region: 'IE', country: 'IE',
    venue: venue || null, ...(venue ? {} : { venueNote: 'the page names the city, not the venue' }), start: r[0], end: r[1],
    priceFrom: fee ? +fee[1].replace(/,/g, '') : null, currency: fee ? 'EUR' : null, ...(fee ? { priceNote: `course fee on the page ("${fee[0]}")` } : {}),
    bookingUrl: pageUrl, sourceUrl: pageUrl, datesQuote: `${title} | Next start date | ${d}`, sourceKind: 'RCSI course page ("Next start date")'
  }, today));
  return { sessions, skipped, title, dates: r, city, venue, dateLine: d };
}
const rcsiPages = xml => [...new Set((String(xml).match(/<loc>[^<]+<\/loc>/g) || []).map(x => x.slice(5, -6)))].filter(u => RCSI_T.some(([re]) => re.test(u)));

const PAGES = [[RUH_URL, parseRuh], ...RCPSG_PAGES.map(u => [u, parseRcpsg]), ...CPGMC_PAGES.map(u => [u, parseCpgmc])];

async function fetchAll(client, { today, log = () => {} } = {}) {
  const sessions = [], skipped = [], blocked = [], seen = new Set();
  let pages = PAGES;
  try { pages = PAGES.concat(rcsiPages(await client.get(RCSI_SITEMAP)).map(u => [u, parseRcsi])); } catch (e) { blocked.push({ url: RCSI_SITEMAP, error: e.message }); }
  for (const [u, parse] of pages) {
    let html;
    try { html = await client.get(u); } catch (e) { blocked.push({ url: u, error: e.message }); log(`centres ${u}: ${e.message}`); continue; }
    const r = parse(html, { today, pageUrl: u });
    for (const s of r.sessions) { const k = s.id; if (seen.has(k)) continue; seen.add(k); sessions.push(s); }
    skipped.push(...r.skipped);
    log(`centres ${u}: ${r.sessions.length}`);
  }
  return { sessions, skipped, blocked };
}

/* the course owner's row wins: drop centre rows whose course, variant, start and town another intl row already has */
function dropHeld(centreRows, ownerRows) {
  const k = s => [s.courseId, s.variant || 'full', s.start, String(s.city).toLowerCase()].join('|');
  const held = new Set(ownerRows.map(k)), kept = [], dropped = [];
  for (const s of centreRows) (held.has(k(s)) ? dropped : kept).push(s);
  return { kept, dropped };
}

module.exports = { parseRuh, parseRcpsg, parseCpgmc, parseRcsi, rcsiDates, rcsiPages, fetchAll, dropHeld, PAGES };
