'use strict';
/* Courses wave 14 (30 Nov 2026): the hand-read rows for tools/courses/x10/courses14-build.js.
   ({ lines, pageText, has, html, today, warn }) => { courses, sessions }
   Same rules as courses wave 13: every date is read from the course owner's or the course centre's own page (never an
   aggregator); the build drops any row whose quote is not on its cached page; fees only where the page states them; CPD is
   "check provider"; online-only events, exam preparation, instructor courses, skills-check-only slots and courses that are not
   open to the public (NAEMT "Open to the public: No", "Private, by invitation only") are left out; a session another source
   already holds (same course, start and city) is not repeated, and course ids another source owns are not used.
   Pages:
     NAEMT course directory detail pages (www.naemt.org/education/CourseDirectory?mode=Details&coursenumber=...): PHTLS and AMLS,
       open to the public only. The course numbers (tools/courses/x10/courses14-naemt.txt) come from paging the directory with
       tools/courses/x10/courses14-naemt-list.js; each row is built from its own detail page. Coordinator names, phones and e-mails are
       not copied; the provider is the NAEMT training center named on the page.
     RCSI ATLS pages (one page per run, "Next start date"), from www.rcsi.com/online/sitemap.xml.
     South Dakota Department of Health trauma education page (2027 ATLS courses).
     Hospital Authority Hong Kong A&E Training Centre AHA course page (ACLS, ACLS renewal, PALS).
     University of Toledo life support training course listing (ACLS, PALS).
     Society for Acute Medicine FAMUS course listing and its course pages.
     Added in courses wave 15: the AUC - Akademie der Unfallchirurgie course overview (ATLS provider courses in Germany and Austria).
     Added in courses wave 16: ATLS Sverige course pages (atls.se/kurs/...).
     Added in courses wave 17: ReAlive training centre, Würzburg (re-alive.de/veranstaltungen/acls-YYMMDD/ and pals-YYMMDD/): one
       page per AHA ACLS / PALS provider run (dates, address, places left); found through the DIVI Akademie calendar, read on
       ReAlive's own pages. Rebuilt with --keep-unread so the other centres' rows stand without re-reading their pages.
     Added in courses wave 17: MediCademy, Abensberg (shop.medicademy.org/products/acls-provider-kurs, pals-provider-kurs): AHA
       ACLS / PALS provider dates with the venue on each date line.
     Added in courses wave 17: FranziskusSIM, St. Franziskus-Hospital Münster (sfh-muenster.de/.../fortbildungsangebote/
       acls-providerkurs-aha, pals-providerkurs-aha): blended AHA courses (AHA e-learning, then two days in person).
     Added in courses wave 18: the KACPR course schedule (Korea; www.kacpr.org/education/application-list.php, one page per day; parser
       in courses18-kacpr.js): AHA ACLS and PALS provider courses at training sites tagged with a metropolitan city.
     Added in courses wave 18: ATLS India (www.atls.in/detailscourse.aspx?id=N; ids in courses18-atlsin.txt): ATLS provider runs in India. */
const fs = require('node:fs'), path = require('node:path');
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const mon = s => MON[String(s).slice(0, 3).toLowerCase()];
const slug = (...p) => p.filter(Boolean).join('-').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90).replace(/-+$/, '');
const okDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const title = s => String(s).toLowerCase().replace(/(^|[\s'-])([a-z])/g, (m, a, b) => a + b.toUpperCase());

/* NAEMT country names -> ISO; US state codes stay as region */
const NAEMT_CC = { USA: 'US', 'UNITED KINGDOM': 'GB', SPAIN: 'ES', MEXICO: 'MX', BELGIUM: 'BE', ARGENTINA: 'AR', 'SAUDI ARABIA': 'SA', BOLIVIA: 'BO', PERU: 'PE', CHILE: 'CL', DENMARK: 'DK', 'UNITED ARAB EMIRATES': 'AE', 'TRINIDAD AND TOBAGO': 'TT', 'TRINIDAD & TOBAGO': 'TT', GREECE: 'GR', PORTUGAL: 'PT', INDIA: 'IN', JAPAN: 'JP', MOLDOVA: 'MD', AUSTRALIA: 'AU', CANADA: 'CA', 'EL SALVADOR': 'SV', POLAND: 'PL', SWITZERLAND: 'CH', KENYA: 'KE', 'KOREA, SOUTH': 'KR', ITALY: 'IT', FRANCE: 'FR', COLOMBIA: 'CO', ECUADOR: 'EC', GERMANY: 'DE', NETHERLANDS: 'NL', IRELAND: 'IE', ISRAEL: 'IL', 'COSTA RICA': 'CR', 'DOMINICAN REPUBLIC': 'DO', GUATEMALA: 'GT', HONDURAS: 'HN', PANAMA: 'PA', PARAGUAY: 'PY', URUGUAY: 'UY', VENEZUELA: 'VE', BRAZIL: 'BR', NORWAY: 'NO', SWEDEN: 'SE', AUSTRIA: 'AT', 'SOUTH AFRICA': 'ZA', SINGAPORE: 'SG', MALAYSIA: 'MY', PHILIPPINES: 'PH', THAILAND: 'TH', TAIWAN: 'TW', 'HONG KONG': 'HK', CHINA: 'CN', QATAR: 'QA', KUWAIT: 'KW', OMAN: 'OM', BAHRAIN: 'BH', JORDAN: 'JO', LEBANON: 'LB', EGYPT: 'EG', TURKEY: 'TR', ROMANIA: 'RO', SERBIA: 'RS', SLOVENIA: 'SI', SLOVAKIA: 'SK', 'CZECH REPUBLIC': 'CZ', LITHUANIA: 'LT', LATVIA: 'LV', ESTONIA: 'EE', CYPRUS: 'CY', MALTA: 'MT', LUXEMBOURG: 'LU', ICELAND: 'IS', FINLAND: 'FI', NIGERIA: 'NG', GHANA: 'GH', INDONESIA: 'ID', MONGOLIA: 'MN', ARMENIA: 'AM', GEORGIA: 'GE', KAZAKHSTAN: 'KZ', UKRAINE: 'UA', 'NEW ZEALAND': 'NZ', TUNISIA: 'TN', IRAQ: 'IQ' };

module.exports = ({ lines, has, html, warn }) => {
  const courses = [], sessions = [];
  const ROOT = path.join(__dirname, '..', '..', '..');
  const held = new Set();
  for (const s of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/sessions.json'), 'utf8')).sessions) {
    if (s.fromSource === 'courses14') continue;
    held.add([s.courseId, s.start, String(s.city).toLowerCase()].join('|'));
  }
  const SD = path.join(ROOT, 'data/courses/sources'), owned = new Set();
  for (const f of fs.readdirSync(SD)) if (/\.catalogue\.json$/.test(f) && f !== 'courses14.catalogue.json')
    for (const c of JSON.parse(fs.readFileSync(path.join(SD, f), 'utf8')).courses || []) owned.add(c.id);
  const ids = new Set();
  const sess = (o) => {
    if (owned.has(o.courseId)) { warn(`course owned by another source, left out: ${o.courseId} ${o.start} ${o.city}`); return; }
    if (!okDate(o.start) || !okDate(o.end || o.start) || (o.end || o.start) < o.start) { warn(`${o.id}: bad dates ${o.start} ${o.end}`); return; }
    if (held.has([o.courseId, o.start, String(o.city).toLowerCase()].join('|'))) { warn(`held already: ${o.courseId} ${o.start} ${o.city}`); return; }
    let id = o.id, n = 2; while (ids.has(id)) id = `${o.id}-${n++}`; ids.add(id);
    sessions.push({
      id, courseId: o.courseId, variant: o.variant || 'full', provider: o.provider, city: o.city, region: o.region, country: o.country,
      venue: o.venue || null, ...(o.venueNote ? { venueNote: o.venueNote } : {}), start: o.start, end: o.end || o.start, endInferred: !!o.endInferred,
      ...(o.endNote ? { endNote: o.endNote } : {}),
      ...(o.yearInferred ? { yearInferred: true, yearNote: o.yearNote } : {}),
      priceFrom: o.priceFrom || null, currency: o.priceFrom ? o.currency : null, ...(o.priceFrom && o.priceNote ? { priceNote: o.priceNote } : {}),
      seatsStatus: o.seatsStatus || null, ...(o.availabilityText ? { availabilityText: o.availabilityText } : {}),
      bookingUrl: o.bookingUrl || o.src, ...(o.bookingUrlNote ? { bookingUrlNote: o.bookingUrlNote } : {}), sourceUrl: o.src, datesQuote: o.quote, sourceKind: o.sourceKind,
      ...(o.sourceRef ? { sourceRef: o.sourceRef } : {}), ...(o.sessionNote ? { sessionNote: o.sessionNote } : {})
    });
  };
  const course = (o) => courses.push({ cpdHours: 0, verified: true, cpdNote: 'check provider', ...o });
  const need = u => { if (!has(u)) { warn('not cached ' + u); return false; } return true; };

  /* ================= NAEMT course directory: PHTLS and AMLS detail pages ================= */
  {
    const D = 'https://www.naemt.org/education/CourseDirectory';
    const urls = fs.readFileSync(path.join(__dirname, 'courses14-naemt.txt'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'))
      .map(n => `${D}?mode=Details&coursenumber=${n}`);
    const TYPES = { /* NAEMT program + course type -> course id, variant */
      'PHTLS|10th Edition Provider': ['phtls', 'full'], 'PHTLS|10th Edition Hybrid Provider': ['phtls', 'hybrid'], 'PHTLS|10th Edition Refresher': ['phtls', 'refresher'],
      'AMLS|4th Edition Provider': ['amls', 'full'], 'AMLS|3rd Edition Provider': ['amls', 'full'], 'AMLS|4th Edition Hybrid Provider': ['amls', 'hybrid'], 'AMLS|4th Edition Refresher': ['amls', 'refresher']
    };
    const used = new Set();
    for (const u of urls) {
      if (!need(u)) continue;
      const L = lines(u), v = k => { const i = L.indexOf(k), x = i >= 0 ? L[i + 1] : null; return x && !/:$/.test(x) && !/^(N\/A|NPA|\.|-)$/i.test(x) ? x : null; };
      const pub = v('Open to the public:'), prog = v('Program Type:'), type = v('Course Type:'), num = v('Course Number:');
      const sd = v('Start Date:'), ed = v('End Date:'), tc = v('Training Center Name:'), fac = v('Facility Name:'), addr = v('Facility Address:');
      const city = v('Facility City:'), state = v('Facility State:'), ctry = v('Facility Country:');
      if (pub !== 'Yes') { warn(`naemt ${num}: not open to the public`); continue; }
      const t = TYPES[`${prog}|${type}`]; if (!t) { warn(`naemt ${num}: type not kept: ${prog} ${type}`); continue; }
      const dm = s => { const m = String(s).match(/^(\d\d)-(\d\d)-(20\d\d)$/); return m ? iso(m[3], m[1], m[2]) : null; };
      const start = dm(sd), end = dm(ed), cc = NAEMT_CC[String(ctry).toUpperCase()];
      if (!start || !end) { warn(`naemt ${num}: dates not read ${sd} ${ed}`); continue; }
      if (!cc) { warn(`naemt ${num}: country not mapped ${ctry}`); continue; }
      if (!city || !tc) { warn(`naemt ${num}: no city or training center`); continue; }
      if ((Date.parse(end) - Date.parse(start)) / 864e5 > 14) { warn(`naemt ${num}: spans more than 14 days`); continue; }
      const cityT = /[a-z]/.test(city) && /[A-Z]/.test(city) ? city.trim() : title(city.trim());
      const region = cc === 'US' || cc === 'CA' || cc === 'AU' ? (state || cc) : cc;
      const venue = [...new Set([fac, addr, cityT, state && state !== city ? state : null].filter(x => x && !/^[.,\s]*$/.test(x)).map(x => x.replace(/[,\s]+$/, '')))].join(', ');
      used.add(t[0]);
      sess({
        id: slug(t[0], t[1] === 'full' ? null : t[1], cc, cityT, start, 'naemt'), courseId: t[0], variant: t[1], provider: tc, city: cityT, region, country: cc,
        venue, start, end, seatsStatus: 'open', src: u, bookingUrl: u, bookingUrlNote: 'NAEMT sign-up form on the same page goes to the course coordinator',
        quote: `${prog} | ${type} | Course Number: | ${num} | Start Date: | ${sd} | End Date: | ${ed} | Facility City: | ${city}`,
        sourceKind: 'NAEMT course directory, course details page (training center, facility, dates)', sourceRef: 'naemt:' + num,
        ...((Date.parse(end) - Date.parse(start)) / 864e5 > 3 ? { sessionNote: `NAEMT gives a start and an end date ${(Date.parse(end) - Date.parse(start)) / 864e5} days apart; the class may meet on some of these days only${t[1] === 'hybrid' ? ' (hybrid: online modules first)' : ''}` }
          : t[1] === 'hybrid' ? { sessionNote: 'hybrid course: online modules first, then the in-person skills days on these dates' } : {})
      });
    }
    if (used.has('phtls')) course({ id: 'phtls', name: 'Prehospital Trauma Life Support (PHTLS), NAEMT', certifyingBody: 'National Association of Emergency Medical Technicians (NAEMT)',
      providers: [{ name: 'NAEMT; delivered by NAEMT-authorised training centers', url: 'https://www.naemt.org/education/trauma-education/phtls', calendar: D, verified: true }],
      countries: [...new Set(sessions.filter(s => s.courseId === 'phtls').map(s => s.country))].sort(), typicalLength: '2 days (hybrid: online modules + in-person days; refresher: 1 day)',
      variants: { full: '10th Edition Provider (two days in person)', hybrid: '10th Edition Hybrid Provider (online modules, then in-person skills)', refresher: '10th Edition Refresher' },
      relatedCourses: ['atls', 'atls-acs', 'erc-etc'],
      notes: 'NAEMT\'s prehospital trauma course for EMS practitioners, nurses, physician assistants and physicians. Dates, city and training center from each course\'s NAEMT directory page; only courses marked "Open to the public: Yes" are listed. First-responder and instructor courses are not included.' });
    if (used.has('amls')) course({ id: 'amls', name: 'Advanced Medical Life Support (AMLS), NAEMT', certifyingBody: 'National Association of Emergency Medical Technicians (NAEMT)',
      providers: [{ name: 'NAEMT; delivered by NAEMT-authorised training centers', url: 'https://www.naemt.org/education/medical-education/amls', calendar: D, verified: true }],
      countries: [...new Set(sessions.filter(s => s.courseId === 'amls').map(s => s.country))].sort(), typicalLength: '2 days (hybrid: online modules + in-person day; refresher: 1 day)',
      variants: { full: 'Provider course', hybrid: 'Hybrid Provider (online modules, then in-person skills)', refresher: 'Refresher' },
      notes: 'NAEMT\'s assessment-based course on medical emergencies (EMS practitioners, nurses, physician assistants, physicians). Dates, city and training center from each course\'s NAEMT directory page; only courses open to the public are listed; instructor courses are not included.' });
  }

  /* ================= ATLS outside the UK (American College of Surgeons programme) ================= */
  const atlsUsed = [];
  {
    /* RCSI (ATLS Ireland): one page per run; city from the title, or from the venue line when the title and venue disagree */
    const S = 'https://www.rcsi.com/online/sitemap.xml';
    const urls = has(S) ? [...new Set((html(S).match(/<loc>[^<]+<\/loc>/g) || []).map(x => x.slice(5, -6)))].filter(u => /advanced-trauma-life-support-provider-/.test(u)) : [];
    const { rcsiDates } = require('./intl-centres');
    for (const u of urls) {
      if (!need(u)) continue;
      const L = lines(u), i = L.indexOf('Next start date'); if (i < 0) continue;
      const d = L[i + 1], r = rcsiDates(d); if (!r) { warn(`rcsi atls: no exact date "${d}" ${u}`); continue; }
      const t = (html(u).match(/<title>([^<]*?)\s*-\s*RCSI/) || [])[1] || '';
      const where = L.find(x => /course takes place at /.test(x)) || '';
      const venue = where ? where.replace(/^.*course takes place at\s+(the\s+)?/, '').replace(/\s*\.$/, '').trim() : null;
      const tcity = (t.match(/\)\s+([A-Z][a-z]+)$/) || [])[1];
      const towns = ['Galway', 'Cork', 'Sligo', 'Limerick', 'Kilkenny', 'Drogheda', 'Dublin'];
      const vcity = towns.find(x => venue && venue.includes(x));
      const city = vcity || tcity; if (!city) { warn('rcsi atls: no city ' + u); continue; }
      atlsUsed.push('IE');
      sess({ id: slug('atls-acs', 'ie', city, r[0], 'rcsi'), courseId: 'atls-acs', provider: 'RCSI University of Medicine and Health Sciences (ATLS Ireland)', city, region: 'IE', country: 'IE',
        venue, ...(vcity && tcity && vcity !== tcity ? { cityNote: `page title says ${tcity}; the venue line names ${vcity}` } : {}),
        start: r[0], end: r[1], src: u, quote: `${t} | Next start date | ${d}${where ? ' | ' + where.slice(0, 90) : ''}`, sourceKind: 'RCSI course page ("Next start date")' });
    }
    /* South Dakota DOH: "February 23-24, 2027 – Sioux Falls" */
    const SDU = 'https://doh.sd.gov/healthcare-professionals/ems-trauma/trauma-system/trauma-education-symposiums/';
    if (need(SDU)) {
      const L = lines(SDU), a = L.indexOf('2027 ATLS Courses');
      for (let i = a + 1; a >= 0 && i < L.length && i < a + 20; i++) {
        const m = L[i].replace(/[‐-―−]/g, '-').match(/^([A-Z][a-z]+) (\d{1,2})-(\d{1,2}), (20\d\d) ?- ?([A-Z][A-Za-z ]+?)(?:, SD)?( \| FULL)?$/); if (!m) continue;
        if (/^FULL$/i.test(m[5].trim())) { warn('sd atls: no city on the line ' + L[i]); continue; }
        const start = iso(m[4], mon(m[1]), m[2]), end = iso(m[4], mon(m[1]), m[3]), full = !!m[6] || L[i + 1] === 'FULL';
        atlsUsed.push('US');
        sess({ id: slug('atls-acs', 'us-sd', m[5], start), courseId: 'atls-acs', provider: 'South Dakota Department of Health, SD Trauma Education', city: m[5].trim(), region: 'SD', country: 'US',
          venueNote: 'the page names the city, not the venue', start, end, seatsStatus: full ? 'full' : null, priceFrom: 875, currency: 'USD', priceNote: 'provider fee on the page ("Providers: $875.00"); audit $325',
          src: SDU, bookingUrlNote: 'register by e-mail to SD Trauma Education (the page says registrations are e-mailed 12 weeks before each course)',
          quote: `2027 ATLS Courses | ${L[i]} | Providers: $875.00`, sourceKind: 'South Dakota Department of Health trauma education page (2027 ATLS courses)' });
      }
    }
    /* courses wave 18: ATLS India provider course calendar (www.atls.in). The calendar page is an ASP.NET form (one month per postback);
       the months December 2026 to December 2027 were read once to list the course ids (scratch script, robots.txt checked: none),
       and each run is read from its own page, detailscourse.aspx?id=N: dates ("17-19" / "December, 2026"), title ("Provider Course
       17 Dec 2026"), site and address. The city must be named in the site name or the address block; names, phones and e-mails on
       the page are not copied. A run whose two date lines disagree is left out. */
    {
      const ids = fs.readFileSync(path.join(__dirname, 'courses18-atlsin.txt'), 'utf8').split('\n').map(x => x.trim()).filter(x => /^\d+$/.test(x));
      const CITIES = ['Pune', 'Secunderabad', 'Hyderabad', 'Panjim', 'Ranipet', 'Kochi', 'Patna', 'Ahmedabad', 'Mumbai', 'Bangalore', 'Bengaluru', 'Kolkata', 'Pondicherry', 'Puducherry', 'Guwahati',
        'Lucknow', 'Manipal', 'New Delhi', 'Chennai', 'Nagpur', 'Bhopal', 'Jodhpur', 'Rishikesh', 'Bareilly', 'Vellore', 'Mangalore', 'Chandigarh', 'Visakhapatnam', 'Bhubaneswar', 'Jaipur', 'Coimbatore'];
      const MO = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
      const MS = { Jan: 1, Feb: 2, Mar: 3, March: 3, Apr: 4, April: 4, May: 5, June: 6, Jun: 6, July: 7, Jul: 7, Aug: 8, August: 8, Sep: 9, Sept: 9, Oct: 10, Nov: 11, Dec: 12 };
      for (const id of ids) {
        const u = `https://www.atls.in/detailscourse.aspx?id=${id}`; if (!has(u)) continue;
        const L = lines(u), i = L.indexOf('Course Detail'); if (i < 0) continue;
        const dd = (L[i + 1] || '').match(/^(\d{1,2})-(\d{1,2})$/), my = (L[i + 2] || '').match(/^(\w+), (20\d\d)$/), tt = (L[i + 3] || '').match(/^Provider Course (\d{1,2}) (\w+) (20\d\d)$/), site = L[i + 4];
        if (!dd || !my || !tt || !MO[my[1]] || !MS[tt[2]]) { warn(`atls india ${id}: date lines not read`); continue; }
        const m1 = MO[my[1]], y = +my[2], d1 = +dd[1], d2 = +dd[2];
        if (+tt[1] !== d1 || MS[tt[2]] !== m1 || +tt[3] !== y) { warn(`atls india ${id}: dates disagree (${L[i + 1]} ${L[i + 2]} / ${L[i + 3]}), left out`); continue; }
        const start = iso(y, m1, d1), end = d2 >= d1 ? iso(y, m1, d2) : iso(m1 === 12 ? y + 1 : y, m1 === 12 ? 1 : m1 + 1, d2);
        const a = L.indexOf('ADDRESS INFORMATION'), b = L.findIndex((x, j) => j > a && /^(E-?mail|Email|COURSE FEE|Fees|Tel|Mob)/i.test(x));
        const block = [site].concat(a > 0 ? L.slice(a + 1, b > a ? b : a + 8) : []).join(' | ');
        const city = CITIES.find(c => new RegExp('\\b' + c + '\\b', 'i').test(block)); if (!city) { warn(`atls india ${id}: no city in the site name or address (${site})`); continue; }
        const fee = L.find(x => /^(?:COURSE FEE DETAILS:)?Rs\.? ?[\d,]+\/-$/.test(x));
        atlsUsed.push('IN');
        sess({ id: slug('atls-acs', 'in', city, start, id), courseId: 'atls-acs', provider: `${site.replace(/\.$/, '')} (ATLS India site)`, city, region: 'IN', country: 'IN', venue: site.replace(/\.$/, ''),
          start, end, ...(fee ? { priceFrom: +fee.replace(/[^\d]/g, ''), currency: 'INR', priceNote: 'course fee on the ATLS India course page (participants from India and SAARC countries)' } : {}),
          src: u, quote: [L[i + 1], L[i + 2], L[i + 3], site].join(' | '), sourceKind: 'ATLS India course page (dates, site, address)', sourceRef: 'atls-in:' + id,
          bookingUrlNote: 'ATLS India: registration form and fee go to the course site; contact the site before paying' });
      }
    }
    /* courses wave 18: two US hospital ATLS pages. University of Iowa Health Care, Center for Procedural Skills & Simulation (Iowa City):
       "Upcoming Courses: 2026/2027" with day and month only (the year follows from the heading and the order: December 2026, then
       2027; yearNote says so); hybrid (online then 1.5 days) and refresher (half day) courses with their fees. UnityPoint Health,
       Iowa Methodist Medical Center (Des Moines): one event page with dates, address and fee. */
    {
      const U = 'https://medicine.uiowa.edu/cpss/content/atls-information-page';
      if (has(U)) {
        const L = lines(U), h = L.indexOf('Upcoming Courses: 2026/2027'), addr = L.includes('Iowa City, IA 52242');
        const fee = { Hybrid: L.includes('- Registration Fee: $1000') ? 1000 : null, Refresher: L.includes('- Registration Fee: $600') ? 600 : null };
        let y = 2026, last = 0;
        for (let i = h + 1; h > 0 && addr && i < h + 12 && !/^Additional dates/.test(L[i]); i++) {
          const m = L[i].match(/^([A-Z][a-z]+) (\d{1,2})(?:st|nd|rd|th)(?: & (\d{1,2})(?:st|nd|rd|th))? - (Hybrid|Refresher) Course \((?:1\.5|\.5) Day\)( FULL)?$/); if (!m || !mon(m[1])) continue;
          const mo = mon(m[1]); if (mo < last) y++; last = mo;
          const start = iso(y, mo, m[2]), end = iso(y, mo, m[3] || m[2]);
          atlsUsed.push('US');
          sess({ id: slug('atls-acs', 'us-ia', 'iowa-city', start, m[4]), courseId: 'atls-acs', variant: m[4] === 'Hybrid' ? 'hybrid' : 'refresher',
            provider: 'University of Iowa Health Care, Center for Procedural Skills & Simulation (CPSS)', city: 'Iowa City', region: 'IA', country: 'US', venue: 'University of Iowa Health Care, 200 Hawkins Drive, Iowa City',
            start, end, yearInferred: true, yearNote: 'the page gives day and month under "Upcoming Courses: 2026/2027"; December is 2026, the months after it 2027',
            ...(fee[m[4]] ? { priceFrom: fee[m[4]], currency: 'USD', priceNote: `${m[4].toLowerCase()} course registration fee` } : {}), seatsStatus: m[5] ? 'full' : null,
            sessionNote: m[4] === 'Hybrid' ? 'Hybrid: online modules, then 1.5 days in person (for new providers or expired certification)' : 'Refresher: half day, for providers renewing a current ATLS certification',
            src: U, quote: ['Upcoming Courses: 2026/2027', L[i], 'Iowa City, IA 52242'].join(' | '), sourceKind: 'hospital simulation centre\'s ATLS page (upcoming courses, fees, address)' });
        }
      }
      for (const P of ['https://www.unitypoint.org/patients-and-visitors/classes-and-events/a2jhs000000mczfqay', 'https://www.unitypoint.org/patients-and-visitors/classes-and-events/a2jhs000000mcrbqay']) {
        if (!has(P)) continue;
        const L = lines(P), i = L.indexOf('Event Details'), d = L[i + 1], v = L[i + 2], a = L[i + 3], f = L[i + 5], title = L.find(x => /^ATLS (Provider|Refresher) Course /.test(x));
        const m = (d || '').match(/^(\w{3}) (\d{1,2}), (20\d\d)(?: - (\w{3}) (\d{1,2}), (20\d\d))?$/);
        if (!m || !title || !/Des Moines, Iowa/.test(a || '')) { warn('unitypoint atls: event lines not read ' + P); continue; }
        const start = iso(m[3], mon(m[1]), m[2]), end = m[4] ? iso(m[6], mon(m[4]), m[5]) : start, refresher = /^ATLS Refresher/.test(title);
        atlsUsed.push('US');
        sess({ id: slug('atls-acs', 'us-ia', 'des-moines', start, refresher ? 'refresher' : ''), courseId: 'atls-acs', variant: refresher ? 'refresher' : 'full',
          provider: 'UnityPoint Health, Iowa Methodist Medical Center (Trauma Services)', city: 'Des Moines', region: 'IA', country: 'US',
          venue: `${v}, ${a.replace(/ Des Moines, Iowa \d+$/, '')}`, start, end, ...(/^\$\d+$/.test(f || '') ? { priceFrom: +f.slice(1), currency: 'USD' } : {}),
          src: P, quote: [title, 'Event Details', d, v, a].join(' | '), sourceKind: 'hospital event page (dates, venue, address, fee)' });
      }
    }
    /* courses wave 15: AUC - Akademie der Unfallchirurgie (ATLS Germany / Austria) course overview, "Providerkurs ATLS®" blocks:
       title | subtitle | places | "09. - 10.01.2027" | city | fee; venue from the "Ort:" lines that follow */
    const AUC = 'https://kurse.auc-online.de/terminuebersicht.html';
    if (has(AUC)) {
      const L = lines(AUC);
      for (let i = 0; i < L.length; i++) {
        const dm = L[i].match(/^(\d\d)\. - (\d\d)\.(\d\d)\.(20\d\d)$/); if (!dm) continue;
        let j = i - 1; const placesLine = /frei|Platz|Plätze|ausgebucht|Warteliste/i.test(L[j]) ? L[j--] : null;
        if (!/^Providerkurs ATLS® - Advanced Trauma Life Support$/.test(L[j - 1])) continue;
        const city = L[i + 1], price = (L[i + 2] || '').match(/^([\d.]+),- EUR$/);
        const start = iso(dm[4], dm[3], dm[1]), end = iso(dm[4], dm[3], dm[2]);
        const k = L.indexOf('Ort:', i), stop = L.indexOf('Weitere Informationen', i);
        let venue = null;
        if (k > 0 && (stop < 0 || k < stop)) { const V = []; for (let q = k + 1; q < k + 6 && !/:$/.test(L[q]) && !/^(Deutschland|Österreich|Weitere Informationen)$/.test(L[q]); q++) V.push(L[q].replace(/,\s*$/, '')); venue = V.join(', ') || null; }
        const cc = /Salzburg|Wien|Graz|Innsbruck|Linz|Klagenfurt/.test(city) ? 'AT' : 'DE';
        atlsUsed.push(cc);
        sess({ id: slug('atls-acs', cc, city, start, 'auc'), courseId: 'atls-acs', provider: 'AUC - Akademie der Unfallchirurgie (ATLS Germany)', city, region: cc, country: cc,
          venue, ...(venue ? {} : { venueNote: 'the overview names the city, not the venue' }), start, end,
          priceFrom: price ? +price[1].replace(/\./g, '') : null, currency: 'EUR', priceNote: price ? `course fee on the overview: ${L[i + 2]} (VAT-free)` : undefined,
          seatsStatus: placesLine && /frei/.test(placesLine) ? 'open' : placesLine && /ausgebucht/i.test(placesLine) ? 'full' : null, ...(placesLine ? { availabilityText: placesLine } : {}),
          src: AUC, quote: `${L[j - 1]} | ${L[j]} | ${L[i]} | ${city}`, sourceKind: 'AUC course overview (Terminübersicht: course, places, dates, city, fee, venue)' });
      }
    }
    /* courses wave 16: ATLS Sweden (atls.se), one shop page per provider course (Grundkurs): "Plats: <site>", "Datum: 21-23 april 2027 (v.16)",
       fee, places left. Pages sold as "lokala platser" (places kept for the local region's staff) are not read; refresher and instructor courses neither. */
    const SE = ['stockholm-ks-huddinge-21-23-april-2027', 'karlstad-7-9-april-2027', 'lund-17-19-maj-2027', 'lund-19-21-maj-2027', 'uppsala-24-26-maj-2027', 'uppsala-26-28-maj-2027',
      'umea-12-14-april-2027', 'gavle-5-7-april-2027', 'kristianstad-20-22-april-2027', 'goteborg-10-12-maj-2027', 'goteborg-12-14-maj-2027'].map(x => `https://atls.se/kurs/${x}/`);
    const SV = { januari: 1, februari: 2, mars: 3, april: 4, maj: 5, juni: 6, juli: 7, augusti: 8, september: 9, oktober: 10, november: 11, december: 12 };
    const ent = t => t.replace(/&auml;/g, 'ä').replace(/&ouml;/g, 'ö').replace(/&aring;/g, 'å').replace(/&Auml;/g, 'Ä').replace(/&Ouml;/g, 'Ö').replace(/&Aring;/g, 'Å');
    for (const u of SE) {
      if (!has(u)) continue;
      const L = lines(u), pl = L.find(x => /^Plats: /.test(x)), dl = L.find(x => /^Datum: /.test(x)), fee = L.find(x => /^[\d ]+ kr exkl\. moms$/.test(x)), left = L.find(x => /^\d+ platser kvar$/.test(x));
      const dm = dl && dl.match(/^Datum: (\d{1,2})-(\d{1,2}) ([a-zé]+) (20\d\d)/);
      if (!pl || !dm || !SV[dm[3]]) { warn('atls.se: not read ' + u); continue; }
      const site = ent(pl.slice(7)), start = iso(dm[4], SV[dm[3]], dm[1]), end = iso(dm[4], SV[dm[3]], dm[2]);
      const city = /^Stockholm/.test(site) ? 'Stockholm' : site === 'Kristiansstad' ? 'Kristianstad' : site === 'Göteborg' ? 'Gothenburg' : site;
      atlsUsed.push('SE');
      sess({ id: slug('atls-acs', 'se', city, start, site.replace(/^Stockholm ?/, '')), courseId: 'atls-acs', provider: 'ATLS Sverige', city, region: 'SE', country: 'SE',
        venue: null, venueNote: `the page names the course site, not the venue: "${site}"`, ...(site === 'Kristiansstad' ? { cityNote: 'the page spells the site "Kristiansstad"' } : {}), start, end,
        priceFrom: fee ? +fee.replace(/\D/g, '') : null, currency: 'SEK', priceNote: fee ? `course fee on the page: ${fee}` : undefined,
        seatsStatus: left ? 'open' : null, ...(left ? { availabilityText: left } : {}), languages: ['Swedish'],
        src: u, quote: `${pl} | ${dl}`, sourceKind: 'ATLS Sverige course page (Grundkurs: site, dates, fee, places left)' });
    }
    /* courses wave 20: Academy of Sciences (AOS), Riyadh, an ACS-accredited ATLS course site (www.aos-ksa.com/en/course/N; see
       courses20-aos.js): the provider course (11th edition), the hybrid course (day 1 online, day 2 on site) and the refresher. The
       page names doctors and interns as the audience. Runs whose city cell is not a city we can name are left out. */
    {
      const aos = require('./courses20-aos');
      for (const [n, variant] of [[73, 'full'], [89, 'hybrid'], [545, 'refresher']]) {
        const u = `https://www.aos-ksa.com/en/course/${n}`; if (!has(u)) continue;
        const L = lines(u), M = aos.meta(L);
        if (!M.accredited.includes('American College of Surgeons') || M.attendance !== 'On-Site Courses') { warn(`aos ${n}: not an ACS-accredited on-site course`); continue; }
        for (const r of aos.rows(L)) {
          if (!r.city) { warn(`aos ${n}: city not named: ${r.cell}`); continue; }
          atlsUsed.push('SA');
          sess({ id: slug('atls-acs', variant === 'full' ? null : variant, 'sa', r.city, r.start, 'aos'), courseId: 'atls-acs', variant, provider: 'Academy of Sciences (AOS), Saudi Arabia (ACS-accredited ATLS course site)',
            city: r.city, region: 'SA', country: 'SA', venueNote: 'the page names the city; the venue is sent to participants the day before', start: r.start, end: r.end, languages: ['English'],
            ...(variant === 'hybrid' || r.hybrid ? { sessionNote: 'Hybrid: the first day is online (Zoom lectures, after 13 online modules), the second day is on site (skills and exam)' } : {}),
            src: u, quote: [M.title, r.quote].join(' | '), sourceKind: 'Academy of Sciences (AOS) course page (accreditation, audience, available dates and city)', sourceRef: `aos:${n}:${r.start}:${r.city}`,
            bookingUrlNote: 'book on the AOS course page' });
        }
      }
    }
    if (atlsUsed.length) course({ id: 'atls-acs', name: 'Advanced Trauma Life Support (ATLS), American College of Surgeons programme (outside the UK)', certifyingBody: 'American College of Surgeons Committee on Trauma',
      providers: [{ name: 'RCSI (ATLS Ireland)', url: 'https://www.rcsi.com/online/find-a-course/cpd/a/d/advanced-trauma-life-support-provider-04-dublin', verified: true },
        { name: 'South Dakota Department of Health (SD Trauma Education)', url: SDU, verified: true },
        ...(atlsUsed.some(c => c === 'DE' || c === 'AT') ? [{ name: 'AUC - Akademie der Unfallchirurgie (ATLS Germany)', url: 'https://kurse.auc-online.de/', calendar: AUC, verified: true }] : []),
        ...(atlsUsed.includes('SE') ? [{ name: 'ATLS Sverige', url: 'https://atls.se/', calendar: 'https://atls.se/grundkurser/', verified: true }] : []),
        ...(atlsUsed.includes('SA') ? [{ name: 'Academy of Sciences (AOS), Saudi Arabia (ACS-accredited ATLS course site)', url: 'https://www.aos-ksa.com/en/course/73', verified: true }] : []),
        ...(atlsUsed.includes('IN') ? [{ name: 'ATLS India (course sites approved by ATLS India)', url: 'https://www.atls.in/', calendar: 'https://www.atls.in/coursecalenders.aspx?type=prov', verified: true }] : []),
        ...(sessions.some(x => x.courseId === 'atls-acs' && x.region === 'IA') ? [{ name: 'Iowa hospital ATLS sites (University of Iowa Health Care CPSS; UnityPoint Health Iowa Methodist)', url: 'https://medicine.uiowa.edu/cpss/content/atls-information-page', verified: true }] : [])],
      countries: [...new Set(atlsUsed)].sort(), typicalLength: '2 days (India: 3 days; hybrid: online modules, then 1.5 days)',
      variants: { full: 'ATLS provider course', hybrid: 'Hybrid provider course (online modules, then the in-person part)', refresher: 'Refresher (half day, current ATLS certificate needed)' },
      formatEvidence: { sourceUrl: 'https://www.rcsi.com/online/find-a-course/cpd/a/d/advanced-trauma-life-support-provider-04-dublin', quote: 'You will receive the ATLS Provider course manual and access to the ATLS learning platform where 13 one-hour modules must be completed prior to being allowed attend the two-day face-to-face course.' },
      relatedCourses: ['atls', 'emst'], notes: 'The ACS ATLS provider course as run by national chapters and course sites outside the UK (UK courses are under "atls", run by RCS England / RCSEd). RCSI says applicants must practise in Ireland and be registered with the Medical Council of Ireland. AUC (ATLS Germany) describes its provider course as "Schockraummanagement für Ärzte aller Fachrichtungen" (for doctors of all specialties).' });
  }

  /* ================= Hospital Authority Hong Kong, A&E Training Centre (AHA courses) ================= */
  {
    const u = 'https://hkec.ha.org.hk/rtskh/AETC/course/aha', P = 'Accident & Emergency Training Centre, Hospital Authority Hong Kong (AETC)';
    const BLOCKS = [['ACLS Provider course (2 Days)', 'aha-acls', 'full'], ['PALS Provider course (2 Days)', 'aha-pals', 'full'], ['ACLS Renewal course (1 Day)', 'aha-acls', 'renewal']];
    if (need(u)) {
      const L = lines(u);
      for (const [hdr, cid, variant] of BLOCKS) {
        const a = L.indexOf(hdr); if (a < 0) continue;
        for (let i = a + 1; i < L.length - 2; i++) {
          if (/^(Pediatric Advanced Life Support|AHA Advanced Stroke|Advanced Cardiovascular Life Support Renewal|ABOUT US)/.test(L[i])) break;
          const s = L[i].replace(/&\s*(\d)/g, '& $1');
          let m, start, end;
          if ((m = s.match(/^(\d{1,2}) & (\d{1,2}) ([A-Za-z]{3}) (20\d\d)\b/))) { start = iso(m[4], mon(m[3]), m[1]); end = iso(m[4], mon(m[3]), m[2]); }
          else if ((m = s.match(/^(\d{1,2}) ([A-Za-z]{3}) & (\d{1,2}) ([A-Za-z]{3}) (20\d\d)\b/))) { start = iso(m[5], mon(m[2]), m[1]); end = iso(m[5], mon(m[4]), m[3]); }
          else if ((m = s.match(/^(\d{1,2}) ([A-Za-z]{3}) (20\d\d) [A-Z]{3}\b/))) { start = end = iso(m[3], mon(m[2]), m[1]); }
          else continue;
          const st = L[i + 2], seats = /Full/i.test(st) ? 'full' : /Closed/i.test(st) ? 'closed' : /Open|Left/i.test(st) ? 'open' : null;
          sess({ id: slug(cid, variant === 'full' ? null : variant, 'hong-kong', start, 'aetc'), courseId: cid, variant, provider: P, city: 'Hong Kong', region: 'HK', country: 'HK',
            venue: "3/F Tang Shiu Kin Hospital Community Ambulatory Care Centre, 282 Queen's Road East, Wan Chai, Hong Kong", start, end, seatsStatus: seats, availabilityText: st,
            ...(end !== start && (Date.parse(end) - Date.parse(start)) / 864e5 > 1 ? { sessionNote: `two course days, not consecutive: "${L[i]}"` } : {}),
            src: u, quote: `${hdr} | ${L[i]} | ${L[i + 1]} | ${st}`, sourceKind: 'Hospital Authority A&E Training Centre AHA course page (dates, time, enrolment status)' });
        }
      }
    }
  }

  /* ================= University of Toledo life support training: course listing ================= */
  {
    const u = 'https://www.utoledo.edu/lifesupport/';
    const T = { 'ACLS Full Provider': ['aha-acls', 'full'], 'ACLS Renewal Course': ['aha-acls', 'renewal'], 'PALS Full Provider': ['aha-pals', 'full'], 'PALS Renewal': ['aha-pals', 'renewal'] };
    if (need(u)) {
      const L = lines(u), a = L.indexOf('Course Listing');
      for (let i = a + 1; a >= 0 && i < L.length - 3; i++) {
        const t = T[L[i]]; if (!t) continue;
        const m = L[i + 1].match(/^(\d\d)\/(\d\d)\/(\d\d)$/); if (!m) continue;
        const start = iso('20' + m[3], m[1], m[2]), op = L[i + 3];
        sess({ id: slug(t[0], t[1] === 'full' ? null : t[1], 'toledo', start, 'utoledo'), courseId: t[0], variant: t[1], provider: 'University of Toledo, Life Support Training (Health Science Campus)',
          city: 'Toledo', region: 'OH', country: 'US', venue: 'Health Science Campus, University of Toledo', venueNote: 'the listing names the Health Science Campus; the city is in the page footer',
          start, end: start, seatsStatus: /^Closed$/i.test(op) ? 'closed' : /^\d+$/.test(op) ? (+op > 0 ? 'open' : 'full') : null, ...(/^\d+$/.test(op) ? { availabilityText: `Openings: ${op}` } : {}),
          src: u, quote: `${L[i]} | ${L[i + 1]} | ${L[i + 2]} | Toledo, OH 43606-3390`, sourceKind: 'University of Toledo life support training course listing' });
      }
    }
  }
  /* ================= ReAlive training centre, Würzburg: AHA ACLS / PALS provider runs (courses wave 17) ================= */
  {
    const MO = { januar: 1, februar: 2, 'märz': 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };
    const RUNS = { acls: ['261205', '270123', '270220', '270417', '270508', '270619', '270717', '270918', '271016', '271113', '271211'],
      pals: ['261205', '270123', '270220', '270320', '270417', '270508', '270619', '270717', '271016', '271113', '271211'] };
    for (const [k, list] of Object.entries(RUNS)) for (const r of list) {
      const u = `https://re-alive.de/veranstaltungen/${k}-${r}/`; if (!has(u)) continue;
      const L = lines(u), id = k === 'acls' ? 'aha-acls' : 'aha-pals';
      const t = L.find(x => /^(Advanced Cardiovascular|Pediatric Advanced) Life Support – Provider Kurs \((ACLS|PALS)\)$/.test(x));
      const dl = L.find(x => /^[A-ZÄÖÜ][a-zäöü]+ \d{1,2}, 20\d\d - [A-ZÄÖÜ][a-zäöü]+ \d{1,2}, 20\d\d$/.test(x));
      const pl = L.find(x => /^Noch verfügbare Plätze: \d+$/.test(x)), addr = L.find(x => /^Landsteinerstr\. 4, Würzburg/.test(x));
      if (!t || !dl || !addr) { warn('re-alive: page not read ' + u); continue; }
      const m = dl.match(/^(\S+) (\d{1,2}), (20\d\d) - (\S+) (\d{1,2}), (20\d\d)$/);
      const start = iso(m[3], MO[m[1].toLowerCase()], m[2]), end = iso(m[6], MO[m[4].toLowerCase()], m[5]);
      const left = pl ? +pl.match(/\d+$/)[0] : null;
      sess({ id: slug(id, 'wuerzburg', start), courseId: id, variant: 'full', provider: 'ReAlive training centre (AHA courses), Würzburg', city: 'Würzburg', region: 'Bavaria', country: 'DE',
        venue: 'infosim base, Landsteinerstraße 4, Würzburg', start, end, seatsStatus: left == null ? null : left > 0 ? 'open' : 'full', ...(pl ? { availabilityText: pl } : {}), languages: ['German'],
        src: u, quote: [t, dl, addr, pl].filter(Boolean).join(' | '), sourceKind: 'training centre\'s run page (dates, address, places left)', sourceRef: 're-alive:' + k + '-' + r });
    }
  }

  /* ================= MediCademy, Abensberg: AHA ACLS / PALS provider dates (courses wave 17) ================= */
  for (const [pth, id] of [['acls-provider-kurs', 'aha-acls'], ['pals-provider-kurs', 'aha-pals']]) {
    const u = 'https://shop.medicademy.org/products/' + pth; if (!has(u)) continue;
    const L = lines(u), aud = L.find(x => /^Ärzte, Pflegekräfte/.test(x)), done = new Set();
    for (const x of L) {
      const m = x.match(/^(\d\d)\.(\d\d)\. \+ (\d\d)\.(\d\d)\.(20\d\d) - Ärztehaus Abensberg$/); if (!m || done.has(x)) continue; done.add(x);
      const start = iso(m[5], +m[2], +m[1]), end = iso(m[5], +m[4], +m[3]);
      sess({ id: slug(id, 'abensberg', start), courseId: id, variant: 'full', provider: 'MediCademy (AHA courses), Abensberg', city: 'Abensberg', region: 'Bavaria', country: 'DE',
        venue: 'Ärztehaus Abensberg, Werner-von-Siemens-Str. 1', start, end, languages: ['German'],
        src: u, quote: [x, aud].filter(Boolean).join(' | '), sourceKind: 'training centre\'s course page (date and venue lines)' });
    }
  }

  /* ================= FranziskusSIM Münster: AHA ACLS / PALS (blended; courses wave 17) ================= */
  for (const [pth, id] of [['acls-providerkurs-aha', 'aha-acls'], ['pals-providerkurs-aha', 'aha-pals']]) {
    const u = 'https://www.sfh-muenster.de/fachbereiche-kompetenzen/fachuebergreifende-kompetenzen/simulationszentrum-franziskussim/unsere-angebote/fortbildungsangebote/' + pth;
    if (!has(u)) continue;
    const L = lines(u), fee = L.find(x => /^750,00 € für externe Teilnehmende im Jahr 2027$/.test(x));
    for (let i = 0; i < L.length; i++) {
      const k = L[i].match(/^Kurs \d\/(20\d\d)$/); if (!k) continue;
      const dl = L.slice(i + 1, i + 6).find(x => /^\d\d\.\d\d\. ?- ?\d\d[.-]\d\d[.-]20\d\d$/.test(x)); if (!dl) continue;
      const m = dl.match(/^(\d\d)\.(\d\d)\. ?- ?(\d\d)[.-](\d\d)[.-](20\d\d)$/), start = iso(m[5], +m[2], +m[1]), end = iso(m[5], +m[4], +m[3]);
      sess({ id: slug(id, 'muenster', start), courseId: id, variant: 'full', provider: 'FranziskusSIM simulation centre, St. Franziskus-Hospital Münster', city: 'Münster', region: 'North Rhine-Westphalia', country: 'DE',
        venue: 'Simulationszentrum FranziskusSIM, St. Franziskus-Hospital Münster', start, end, languages: ['German'], ...(fee && m[5] === '2027' ? { priceFrom: 750, currency: 'EUR', priceNote: 'external participants, 2027' } : {}),
        sessionNote: 'Blended: AHA e-learning phase 2-3 weeks before, then the two in-person days', src: u, quote: [L[i], dl, 'Simulationszentrum FranziskusSIM'].join(' | '),
        sourceKind: 'hospital simulation centre\'s course page (course numbers and in-person dates)' });
    }
  }

  /* ================= KACPR (Korea): AHA ACLS / PALS provider courses on KACPR's schedule (courses wave 18) ================= */
  {
    const kacpr = require('./courses18-kacpr');
    const T = { AP: 'aha-acls', PP: 'aha-pals' };
    for (const r of kacpr.rows({ html, lines, has, warn: () => {}, from: '2026-12-01', to: '2027-05-31' })) {
      const id = T[r.code]; if (!id || !/Provider$/.test(r.name)) continue;
      const d = r.detail; if (!d || !kacpr.open(d.audience)) continue; /* closed groups (one hospital's staff, one college's students) and runs not naming doctors */
      const pm0 = d.period.match(/^(\d{4})\.(\d\d)\.(\d\d)(?: ~ (\d{4})\.(\d\d)\.(\d\d))?$/), pm = pm0 && (pm0[4] ? pm0 : [...pm0.slice(0, 4), pm0[1], pm0[2], pm0[3]]); if (!pm) continue;
      sess({ id: slug(id, 'kr', r.city, pm[1] + '-' + pm[2] + '-' + pm[3], r.ref), courseId: id, variant: 'full', provider: `${r.site} (KACPR training site)`, city: r.city, region: 'KR', country: 'KR', venue: d.venue || r.site,
        start: `${pm[1]}-${pm[2]}-${pm[3]}`, end: `${pm[4]}-${pm[5]}-${pm[6]}`,
        ...(d.fee ? { priceFrom: d.fee, currency: 'KRW', priceNote: 'course fee; KACPR associate membership and the AHA e-book are paid on top' } : {}),
        seatsStatus: r.status === 'open' && r.applied != null && r.applied >= r.places ? 'full' : r.status, ...(r.places != null ? { availabilityText: `${r.applied} applied / ${r.places} places (KACPR schedule)` } : {}),
        bookingUrlNote: 'KACPR course page (registration needs a KACPR account)',
        src: d.url, quote: d.quote, sourceKind: 'KACPR (AHA training center) course page: site, dates, audience', sourceRef: 'kacpr:' + r.ref,
        sessionNote: `Taught in Korean at a KACPR training site; KACPR is an AHA-authorised training center that oversees these training sites. ${kacpr.CITY[r.cityKo] ? `City from the site's tag [${r.cityKo}]` : 'City from the venue address'}` });
    }
  }

  /* ================= Academy of Sciences (AOS), Saudi Arabia: AHA ACLS / PALS provider courses (courses wave 20) ================= */
  {
    const aos = require('./courses20-aos');
    for (const [n, id] of [[83, 'aha-acls'], [84, 'aha-pals']]) {
      const u = `https://www.aos-ksa.com/en/course/${n}`; if (!has(u)) continue;
      const L = lines(u), M = aos.meta(L);
      if (!M.accredited.includes('American Heart Association') || M.attendance !== 'On-Site Courses') { warn(`aos ${n}: not an AHA on-site course`); continue; }
      for (const r of aos.rows(L)) {
        if (!r.city) { warn(`aos ${n}: city not named: ${r.cell}`); continue; }
        sess({ id: slug(id, 'sa', r.city, r.start, 'aos'), courseId: id, variant: 'full', provider: 'Academy of Sciences (AOS), Saudi Arabia (AHA training site)', city: r.city, region: 'SA', country: 'SA',
          venueNote: 'the page names the city; the venue is sent to participants the day before', start: r.start, end: r.end, languages: ['English'],
          src: u, quote: [M.title, r.quote].join(' | '), sourceKind: 'Academy of Sciences (AOS) course page (accreditation, audience, available dates and city)', sourceRef: `aos:${n}:${r.start}:${r.city}`,
          sessionNote: id === 'aha-acls' ? 'Two-day classroom ACLS provider course (8 am to 5 pm); the page names doctors, paramedics and nurses' : 'Two-day classroom PALS provider course (8 am to 5 pm); the page names doctors and nurses specialising in paediatrics',
          bookingUrlNote: 'book on the AOS course page' });
      }
    }
  }

  /* ================= Society for Acute Medicine: FAMUS courses (listing + course pages) ================= */
  {
    const LU = 'https://www.acutemedicine.org.uk/famus/courses/';
    if (need(LU)) {
      const L = lines(LU), a = L.findIndex(x => /^\d+ courses found$/.test(x));
      const links = [...html(LU).slice(html(LU).indexOf('courses found')).matchAll(/href="([^"]+)"[^>]*>\s*Course details/g)].map(m => m[1]);
      let k = 0;
      for (let i = a + 1; a >= 0 && i < L.length - 6; i++) {
        if (!/^Course details/.test(L[i])) continue;
        /* block: day | Mon | year | kind | title | place | [price] [price] | Course details */
        let j = i - 1; const price = []; while (/^£/.test(L[j])) price.unshift(L[j--]);
        const place = L[j], name = L[j - 1], kind = L[j - 2], yr = L[j - 3], mo = L[j - 4], day = L[j - 5];
        const link = links[k++];
        const dm = String(day).replace(/[–—]/g, '-').match(/^(\d{1,2})(?:-(\d{1,2}))?$/);
        if (!dm || !mon(mo) || !/^20\d\d$/.test(yr)) { warn('famus: block not read ' + [day, mo, yr, name].join(' ')); continue; }
        if (/^Ireland$/.test(place)) { warn('famus: no city (Ireland) ' + name); continue; }
        const start = iso(yr, mon(mo), dm[1]), end = iso(yr, mon(mo), dm[2] || dm[1]);
        const D = link && has(link) ? lines(link) : [], venueLine = D.find(x => /^Venue: /.test(x)), costLine = D.find(x => /^Cost: /.test(x));
        const city = place.replace(/ & online$/, '');
        const IE = /Dublin/.test(place);
        sess({ id: slug('famus', slug(name), city, start), courseId: 'famus', variant: slug(name), provider: 'FAMUS-approved course centre (listed by the Society for Acute Medicine)',
          city, region: IE ? 'IE' : 'UK', country: IE ? 'IE' : 'GB', venue: venueLine ? venueLine.replace(/^Venue: /, '') : null, ...(venueLine ? {} : { venueNote: 'the listing names the place, not the venue' }),
          start, end, priceFrom: price.length ? +price[0].replace(/[£,]/g, '') : null, currency: 'GBP', priceNote: price.length ? `listing price${price.length > 1 ? 's' : ''} ${price.join(' / ')}` : undefined,
          ...(/online/.test(place) ? { sessionNote: 'listed as "' + place + '": part of the course is online' } : {}),
          bookingUrl: link || LU, src: LU, quote: [day, mo, yr, kind, name, place].join(' | '), sourceKind: 'Society for Acute Medicine FAMUS course listing',
          ...(costLine && !price.length ? { availabilityText: costLine } : {}) });
      }
    }
    if (sessions.some(s => s.courseId === 'famus')) course({ id: 'famus', name: 'FAMUS: Focused Acute Medicine Ultrasound (SAM-approved courses)', certifyingBody: 'Society for Acute Medicine (SAM)',
      providers: [{ name: 'Society for Acute Medicine; courses run by approved course centres', url: LU, calendar: LU, verified: true }], countries: ['GB', 'IE'], typicalLength: '1–3 days',
      notes: 'Point-of-care ultrasound courses approved for the FAMUS accreditation pathway (SAM says attendance at a FAMUS-approved course is strongly recommended). Some runs are combined with FUSIC or RCEM POCUS; the variant is the course name on the listing.' });
  }

  return { courses, sessions };
};
