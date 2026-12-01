'use strict';
/* Courses wave 18 (1 Dec 2026): the hand-read rows for tools/courses/x10/courses18-build.js.
   ({ lines, pageText, has, html, file, today, warn }) => { courses, sessions }
   Same rules as courses waves 13 to 17: every date is read from the course owner's or the certifying body's own page or calendar
   (never an aggregator); the build drops any row whose quote is not on its cached page; fees only where the page states them; CPD
   is "check provider"; online-only events, webinars, seminars, symposia, congresses, meetings, exam preparation, instructor
   courses, self-directed practice and courses for other professions only are left out; a session another source already holds
   (same course, start and city) is not repeated, and course ids another source owns are not used. Course leaders' names, phones
   and e-mails are never copied.
   Pages (cached by tools/courses/x10/cache-fetch.js; a PDF is kept as the PDF plus its pdftotext -layout text):
     DGK-Akademie, "Akademie-Kurse 2027" (herzmedizin.de/asset/37304/Kalendarium-2027_v19.pdf, linked from herzmedizin.de/akademiekurse):
       the German Cardiac Society's 2027 course programme. Each PDF page is a spread of two printed pages; each printed page holds
       one column of courses: a title, then one line per run ("City   DD. – DD.MM.YYYY"), then the course leaders and fees. The parser
       cuts each spread into its two printed pages with pdftotext -x/-W (so the columns cannot run into each other), reads title and
       run lines, and quotes the title and run line, which the build checks against the whole PDF's text. Online runs, runs given
       as blocks or parts ("Block 1", "1. Teil") and courses that are exam preparation, refreshers, meetings, Young DGK events or
       web sessions are left out, and so is a run line that names no city.
     KACPR course schedule for health professionals (Korea; see courses18-kacpr.js): KALS (Korean Advanced Life Support) and KALS EP
       provider courses; the AHA ACLS/PALS provider courses on the same pages go to courses14 (which owns aha-acls / aha-pals).
     Bayside Health (The Alfred) "What's on" (www.alfredhealth.org.au/events/tag/trauma): The Procedures Course (National Trauma
       Research Institute with Monash University) runs whose listing names the city.
     EFSUMB endorsed-courses list (efsumb.org/endorsed-courses/) and Euroson Schools list (efsumb.org/euroson-schools): in-person
       ultrasound courses with a date and venue; online events are left out.
     AAFP ALSO course pages (www.aafp.org/cme-and-events/topics/maternity-reproductive-womens-health/<place>-also-<month>-2027, found
       through AAFP's sitemap; instructor courses left out).
     RCPSG education listing (rcpsg.ac.uk/education?&sort=earliest&page=N): the college's own in-person courses for doctors held in
       Glasgow (at the college or at its Clinical Anatomy Skills Centre where the listing names Glasgow University).
     BHB Sonokurse, Salzburg (www.bhb-sonokurse.at/termine.htm, kurse.htm, anreise.htm): ultrasound courses listed on the ÖGUM
       calendar (courses-17 lead); 2027 dates from the organiser's own list.
     (The Difficult Airway Course calendar was read too, but its two physician runs, Boston April 2027, are already conference rows.) */
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const kacpr = require('./courses18-kacpr');
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const slug = (...p) => p.filter(Boolean).join('-').toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90).replace(/-+$/, '');
const okDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

module.exports = ({ has, html, lines, file, warn }) => {
  const courses = [], sessions = [];
  const ROOT = path.join(__dirname, '..', '..', '..');
  const held = new Set();
  for (const s of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/sessions.json'), 'utf8')).sessions) {
    if (s.fromSource === 'courses18') continue;
    held.add([s.courseId, s.start, String(s.city).toLowerCase()].join('|'));
  }
  const SD = path.join(ROOT, 'data/courses/sources'), owned = new Set();
  for (const f of fs.readdirSync(SD)) if (/\.catalogue\.json$/.test(f) && f !== 'courses18.catalogue.json')
    for (const c of JSON.parse(fs.readFileSync(path.join(SD, f), 'utf8')).courses || []) owned.add(c.id);
  for (const c of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/catalogue.json'), 'utf8')).courses) if (!c.fromSource) owned.add(c.id);
  const ids = new Set(), natural = new Set();
  const sess = (o) => {
    if (owned.has(o.courseId)) { warn(`course owned by another source, left out: ${o.courseId} ${o.start} ${o.city}`); return; }
    if (!okDate(o.start) || !okDate(o.end || o.start) || (o.end || o.start) < o.start) { warn(`${o.id}: bad dates ${o.start} ${o.end}`); return; }
    if (days(o.start, o.end || o.start) > 14) { warn(`${o.id}: spans ${days(o.start, o.end)} days (> 14), left out`); return; }
    if (held.has([o.courseId, o.start, String(o.city).toLowerCase()].join('|'))) { warn(`held already: ${o.courseId} ${o.start} ${o.city}`); return; }
    const nk = [o.courseId, o.variant || 'full', o.start, o.end || o.start, String(o.city).toLowerCase(), o.venue || ''].join('|');
    if (natural.has(nk)) { warn(`listed twice (same course, variant, dates, city and venue), kept once: ${o.id}`); return; }
    natural.add(nk);
    let id = o.id, n = 2; while (ids.has(id)) id = `${o.id}-${n++}`; ids.add(id);
    sessions.push({
      id, courseId: o.courseId, variant: o.variant || 'full', provider: o.provider, city: o.city, region: o.region, country: o.country,
      venue: o.venue || null, ...(o.venueNote ? { venueNote: o.venueNote } : {}), ...(o.cityNote ? { cityNote: o.cityNote } : {}),
      start: o.start, end: o.end || o.start, endInferred: !!o.endInferred,
      priceFrom: o.priceFrom || null, currency: o.priceFrom ? o.currency : null, ...(o.priceFrom && o.priceNote ? { priceNote: o.priceNote } : {}),
      seatsStatus: o.seatsStatus || null, ...(o.availabilityText ? { availabilityText: o.availabilityText } : {}),
      ...(o.languages ? { languages: o.languages } : {}),
      bookingUrl: o.bookingUrl || o.src, ...(o.bookingUrlNote ? { bookingUrlNote: o.bookingUrlNote } : {}), sourceUrl: o.src, datesQuote: o.quote, sourceKind: o.sourceKind,
      ...(o.sourceRef ? { sourceRef: o.sourceRef } : {}), ...(o.sessionNote ? { sessionNote: o.sessionNote } : {})
    });
  };
  const course = (o) => courses.push({ cpdHours: 0, verified: true, cpdNote: 'check provider', ...o });
  const need = u => { if (!has(u)) { warn('not cached ' + u); return false; } return true; };
  const used = id => sessions.some(s => s.courseId === id);
  const countries = id => [...new Set(sessions.filter(s => s.courseId === id).map(s => s.country))].sort();

  /* ================= DGK-Akademie: Akademie-Kurse 2027 (PDF, two printed pages per PDF page) ================= */
  {
    const u = 'https://herzmedizin.de/asset/37304/Kalendarium-2027_v19.pdf', PAGE = 'https://herzmedizin.de/akademiekurse';
    const BOOK = 'https://herzmedizin.de/fuer-aerzte-und-fachpersonal/dgk/fortbilden/fortbildungskalender';
    const CITY = { Frankfurt: 'Frankfurt am Main' };
    const SKIP = /Vorbereitung|Young DGK|Expertenmeeting|AGIK Web|Refresher|Zertifizierung|Summit: Lungen|Fellowship|Psychosomatische/;
    /* English names for the course titles (the German title is kept in the session note) */
    const EN = {
      'Sportkardiologie (Grund- und Aufbaukurs)': 'Sports cardiology (basic and advanced course)',
      'Einsatz der Spiroergometrie im Sport': 'Cardiopulmonary exercise testing in sport',
      'Arterielle Hypertonie Sachkundekurs': 'Arterial hypertension (DGK expertise course)',
      'AGIK Interventionelle Echokardiographie Sachkundekurs': 'Interventional echocardiography (AGIK expertise course)',
      'AGIK Interventions-Akademie': 'AGIK Interventions-Akademie (parallel PCI courses: ACS and cardiogenic shock, bifurcations, CTO, complex lesions, first PCIs, first steps in the cath lab)',
      'AGIK Simulationstraining Basiskurs Koronarangiographie': 'Simulation training: basic coronary angiography (AGIK)',
      'AGIK Simulationstraining – Basiskurs PCI': 'Simulation training: basic PCI (AGIK)',
      'AGIK Summit: Koronare Physiologie und Bildgebung – Grundkurs': 'Coronary physiology and imaging, basic course (AGIK Summit)',
      'AGIK Summit: Physiologie und Bildgebung – Aufbaukurs': 'Coronary physiology and imaging, advanced course (AGIK Summit)',
      'AGIK AV-Klappen Akademie': 'AV valve academy (AGIK; mitral and tricuspid interventions)',
      'AGIK TAVI Akademie': 'TAVI academy (AGIK)',
      'AGIK Women 2027 – Kalzifizierte Läsion': 'AGIK Women 2027: calcified lesions',
      'Echokardiographie Grundkurs nach KBV-Richtlinie': 'Echocardiography basic course (KBV guideline)',
      'Stress-Echokardiographiekurs nach Richtlinien der KBV und DEGUM **': 'Stress echocardiography course (KBV and DEGUM guidelines)',
      'Transösophageale Echokardiographie – TEE': 'Transoesophageal echocardiography (TEE)',
      'Kardio-CT Grundkurs': 'Cardiac CT basic course',
      'Kardio-CT Aufbaukurs': 'Cardiac CT advanced course',
      'Kardiale MRT Diagnostik Aufbaukurs': 'Cardiac MRI diagnostics advanced course',
      'Spiroergometrie in der Kardiologie Grundkurs': 'Cardiopulmonary exercise testing in cardiology, basic course',
      'Spiroergometrie in der Kardiologie Aufbaukurs': 'Cardiopulmonary exercise testing in cardiology, advanced course',
      'Advanced Cardiovascular Life Support (ACLS)': 'Advanced Cardiovascular Life Support (ACLS), DGK-Akademie'
    };
    const f = need(u) && file(u), pdf = f && f.replace(/\.txt$/, '.pdf');
    if (pdf && fs.existsSync(pdf)) {
      const n = +(execFileSync('pdfinfo', [pdf], { encoding: 'utf8' }).match(/Pages:\s+(\d+)/) || [])[1];
      const DR = /^(\S.*?)\s{2,}(\d\d)\.\s*(?:[–-]\s*(\d\d)\s?\.)?(\d\d)\.\s?(20\d\d)(.*)$/;
      const runs = [];
      for (let p = 1; p <= n; p++) {
        const box = execFileSync('pdfinfo', ['-f', String(p), '-l', String(p), '-box', pdf], { encoding: 'utf8' }).match(/MediaBox:\s+[\d.]+\s+[\d.]+\s+([\d.]+)\s+([\d.]+)/);
        const W = Math.ceil(+box[1] / 2), H = Math.ceil(+box[2]);
        for (const x of [0, W]) {
          const t = execFileSync('pdftotext', ['-layout', '-enc', 'UTF-8', '-f', String(p), '-l', String(p), '-x', String(x), '-y', '0', '-W', String(W), '-H', String(H), pdf, '-'], { encoding: 'utf8' });
          let title = [], afterRun = true;
          for (const raw of t.split('\n')) {
            if (!raw.trim()) continue;
            const ind = raw.match(/^\s*/)[0].length, s = raw.trim();
            const dm = raw.slice(ind).match(DR);
            if (dm && ind < 12) {
              afterRun = true; const city = dm[1].trim(), rest = dm[6] || '';
              runs.push({ title: title.join(' '), titleLines: title.slice(), line: dm[0].slice(0, dm[0].length - (dm[6] || '').length).replace(/\s+/g, ' ').trim(), city, raw: dm, rest });
              continue;
            }
            if (ind >= 12 || /Wiss\. Leitung|DGK-Mitglieder|€/.test(s) || /^(Notfallmedizin|angeborenen Herzfehlern|On-demand|\(|Themenbereich|Wiss\. Leitung|Weitere Termine|Diese Kurse|\*\)|b\)|herzmedizin|statt\.|Anmeldung auf|Ihre Wunsch|die Interessenten|Änderungen|NEU$|•|\d+$)/.test(s)) continue;
            if (afterRun) { title = []; afterRun = false; }
            title.push(s);
          }
        }
      }
      for (const r of runs) {
        const m = r.raw, de = r.title;
        if (!de || SKIP.test(de)) continue;
        if (/^online/i.test(r.city) || /\(b\)|\(s\)/.test(r.city)) continue;
        if (/Block|Teil|Uhr/.test(r.rest)) continue;
        const y = +m[5], mo = +m[4], dStart = +m[2], dEnd = m[3] ? +m[3] : dStart;
        const start = iso(y, mo, dStart), end = iso(y, mo, dEnd);
        if (m[3] && dEnd < dStart) { warn('dgk: odd range ' + r.line); continue; }
        const en = EN[de]; if (!en) { warn('dgk: no English name for "' + de + '" (' + r.line + ')'); continue; }
        const city = CITY[r.city] || r.city, id = 'dgk-' + slug(de.replace(/\s*\*+$/, '').replace(/\b2027\b/, ''));
        sess({ id: slug(id, city, start), courseId: id, provider: 'DGK-Akademie (German Cardiac Society)', city, region: 'DE', country: 'DE', start, end, languages: [/CHIP International/.test(de) ? 'German, English' : 'German'],
          ...(CITY[r.city] ? { cityNote: `The programme prints "${r.city}"` } : {}),
          src: u, quote: [r.titleLines.join(' | '), r.line].join(' | '), sourceKind: 'DGK-Akademie annual course programme 2027 (PDF): course title, city and dates',
          bookingUrl: BOOK, bookingUrlNote: 'DGK course calendar on herzmedizin.de; detailed programmes about 3 months before each course',
          sessionNote: `Programme title: ${de}` });
        if (!courses.some(c => c.id === id)) course({ id, name: `${en} (DGK-Akademie)`, certifyingBody: 'Deutsche Gesellschaft für Kardiologie (DGK), DGK-Akademie',
          providers: [{ name: 'DGK-Akademie (German Cardiac Society)', url: PAGE, calendar: u, verified: true }], countries: ['DE'], typicalLength: m[3] ? `${+m[3] - +m[2] + 1} days` : '1 day',
          formatEvidence: { sourceUrl: u, quote: 'CME-zertifizierte Akademie-Kurse | Fortbildung für den kardiologischen Nachwuchs' }, relatedCourses: [],
          notes: `A CME-certified course of the German Cardiac Society's academy (DGK-Akademie), taught in German, for cardiologists and cardiologists in training; DGK aligns its courses with its additional qualifications (Zusatzqualifikationen). Dates and cities from the DGK-Akademie 2027 programme; online runs and runs taught in blocks are not listed. Original title: ${de}.` });
      }
      for (const c of courses) if (c.id.startsWith('dgk-')) c.countries = countries(c.id);
    } else warn('dgk: PDF not cached');
  }

  /* ================= KACPR (Korea): KALS and KALS EP provider courses ================= */
  {
    const CITY_NOTE = r => kacpr.CITY[r.cityKo] ? `The KACPR list tags the site [${r.cityKo}] (${r.city})` : `City from the course page's venue address (site tagged [${r.cityKo}])`;
    const INFO = 'https://www.kacpr.org/page/page.php?category_idx=1&category1_code=1247206237&category2_code=1528172801&page_idx=';
    const T = { KP: ['kals', 'Korean Advanced Life Support (KALS) provider course, Korean Association of CPR', INFO + '1109', '1 day (4.5 to 6 hours)'],
      KEP: ['kals-ep', 'Korean Advanced Life Support Experienced Provider (KALS EP) course, Korean Association of CPR', INFO + '1269', '1 day'],
      KPP: ['kpals', 'Korean Pediatric Advanced Life Support (KPALS) provider course, Korean Association of CPR', INFO + '1270', '1 day'] };
    const aud = id => { const L = lines(T[id][2]), i = L.indexOf('인증 요건'); return i > 0 && /^의사, /.test(L[i + 1] || '') ? L[i + 1] : null; };
    for (const r of kacpr.rows({ html, lines, has, warn, from: '2026-12-01', to: '2027-02-28' })) {
      const t = T[r.code]; if (!t) continue;
      const d = r.detail; if (!d) { warn(`kacpr ${r.ref}: course page not cached`); continue; }
      if (!kacpr.open(d.audience)) { warn(`kacpr ${r.ref}: audience does not name doctors or is a closed group: ${d.audience.slice(0, 60)}`); continue; }
      const pm0 = d.period.match(/^(\d{4})\.(\d\d)\.(\d\d)(?: ~ (\d{4})\.(\d\d)\.(\d\d))?$/), pm = pm0 && (pm0[4] ? pm0 : [...pm0.slice(0, 4), pm0[1], pm0[2], pm0[3]]); if (!pm) { warn(`kacpr ${r.ref}: period ${d.period}`); continue; }
      sess({ id: slug(t[0], r.city, pm[1] + '-' + pm[2] + '-' + pm[3], r.ref), courseId: t[0], provider: `${r.site} (KACPR training site)`, city: r.city, region: 'KR', country: 'KR', venue: d.venue || r.site,
        cityNote: CITY_NOTE(r), start: `${pm[1]}-${pm[2]}-${pm[3]}`, end: `${pm[4]}-${pm[5]}-${pm[6]}`, languages: ['Korean'],
        ...(d.fee ? { priceFrom: d.fee, currency: 'KRW', priceNote: 'course fee on the KACPR course page' } : {}),
        seatsStatus: r.status === 'open' && r.applied != null && r.applied >= r.places ? 'full' : r.status, ...(r.places != null ? { availabilityText: `${r.applied} applied / ${r.places} places (KACPR schedule)` } : {}),
        src: d.url, quote: d.quote, sourceKind: 'KACPR course page (site, dates, audience); listed on KACPR\'s course schedule for health professionals', sourceRef: 'kacpr:' + r.ref,
        bookingUrlNote: 'KACPR course page (registration needs a KACPR account)' });
    }
    for (const k of Object.keys(T)) {
      const [id, name, info, len] = T[k]; if (!used(id)) continue;
      const a = aud(k);
      course({ id, name, certifyingBody: 'Korean Association of Cardiopulmonary Resuscitation (KACPR)', providers: [{ name: 'KACPR-registered training sites (hospitals, universities and training centres in Korea)', url: info, calendar: kacpr.DAY('2026-12-01'), verified: true }],
        countries: countries(id), typicalLength: len, ...(a ? { formatEvidence: { sourceUrl: info, quote: a } } : {}), relatedCourses: ['aha-acls'],
        notes: 'KACPR\'s own advanced life support course for health professionals, developed, certified and quality-assured by the Korean Association of Cardiopulmonary Resuscitation; KACPR\'s course page lists doctors first among those who may take it. Taught in Korean at hospitals and training centres. Dates, audience, fee and site from each course\'s page on KACPR\'s schedule. Only runs whose audience names doctors and is not a closed group (one hospital\'s staff, one college\'s students) are listed, and only where the city is stated (a metropolitan-city tag or the venue address).' });
    }
  }

  /* ================= Bayside Health (The Alfred): The Procedures Course ================= */
  {
    const u = 'https://www.alfredhealth.org.au/events/tag/trauma', id = 'ntri-procedures-course';
    if (need(u)) {
      const L = lines(u);
      const MO = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
      const PL = { 'Germany - Berlin': ['Berlin', 'DE'], 'UK - Cambridge': ['Cambridge', 'GB'] };
      for (let i = 0; i < L.length; i++) {
        const m = L[i].match(/^The Procedures Course - Europe \((.+)\)$/); if (!m || !PL[m[1]]) continue;
        const a = (L[i + 1] || '').match(/^(\d{1,2}) (\w+) (20\d\d)$/), b = L[i + 2] === '—' && (L[i + 3] || '').match(/^(\d{1,2}) (\w+) (20\d\d)$/);
        if (!a || !b) continue;
        const [city, cc] = PL[m[1]], start = iso(a[3], MO[a[2]], a[1]), end = iso(b[3], MO[b[2]], b[1]);
        sess({ id: slug(id, city, start), courseId: id, provider: 'National Trauma Research Institute (The Alfred) with Monash University', city, region: cc, country: cc, start, end,
          src: u, quote: [L[i], L[i + 1], L[i + 3], L[i + 4] || ''].filter(Boolean).join(' | '), sourceKind: 'Bayside Health (The Alfred) events listing (title with country and city, dates)' });
      }
      const blurb = L.find(x => /^Master resuscitative procedures in a hands-on workshop developed by the National Trauma Research Institute/.test(x));
      if (used(id)) course({ id, name: 'The Procedures Course (resuscitative procedures workshop), National Trauma Research Institute and Monash University',
        providers: [{ name: 'National Trauma Research Institute (The Alfred, Melbourne) with Monash University', url: u, verified: true }], countries: countries(id), typicalLength: '2 days',
        ...(blurb ? { formatEvidence: { sourceUrl: u, quote: blurb } } : {}), relatedCourses: [],
        notes: 'A two-day hands-on workshop in resuscitative and life-saving procedures for emergency and trauma doctors, developed by the National Trauma Research Institute at The Alfred with Monash University; these runs are held in Europe. Dates from The Alfred\'s events listing, which tags them emergency & trauma education.' });
    }
  }

  /* ================= EFSUMB: endorsed courses and Euroson Schools ================= */
  {
    const E = 'https://efsumb.org/endorsed-courses/', S = 'https://efsumb.org/euroson-schools';
    const MO = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12, January: 1, February: 2, March: 3, April: 4, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
    const PLACE = [[/\bThessaloniki Greece$/, 'Thessaloniki', 'GR'], [/\bSerres Greece$/, 'Serres', 'GR'], [/\bLiverpool L7 3FA$/, 'Liverpool', 'GB'], [/\b8200 Aarhus, Denmark$/, 'Aarhus', 'DK'], [/^Berlin, Germany$/, 'Berlin', 'DE']];
    const add = (u, title, dl, vl, kind) => {
      const m = dl.match(/^(\w{3}) (\d\d)(?: - (\d\d))? (20\d\d)$/) || dl.match(/^(\d{1,2}) - (\d{1,2}) (\w+) (20\d\d)$/);
      if (!m) return;
      let start, end;
      if (/^\d/.test(dl)) { start = iso(m[4], MO[m[3]], m[1]); end = iso(m[4], MO[m[3]], m[2]); } else { start = iso(m[4], MO[m[1]], m[2]); end = iso(m[4], MO[m[1]], m[3] || m[2]); }
      const pl = PLACE.find(([re]) => re.test(vl)); if (!pl) { if (!/Online/.test(vl)) warn('efsumb: no city in ' + vl); return; }
      const name = title.replace(/^(Endorsed Course|EUROSON SCHOOL): /, '').replace(/[“”]/g, '"');
      const id = 'efsumb-' + slug(name.replace(/^The \d+th /, '').replace(/\b2027\b/, '')).slice(0, 60).replace(/-+$/, '');
      sess({ id: slug(id, pl[1], start), courseId: id, provider: kind === 'school' ? 'EFSUMB (Euroson School)' : 'EFSUMB-endorsed course organiser', city: pl[1], region: pl[2], country: pl[2], venue: /^Berlin, Germany$/.test(vl) ? null : vl,
        start, end, src: u, quote: [dl, title, vl].join(' | '), sourceKind: kind === 'school' ? 'EFSUMB Euroson Schools list (dates, title, city)' : 'EFSUMB endorsed-courses list (date, title, venue)',
        bookingUrlNote: 'EFSUMB list; each entry links to the organiser\'s details' });
      if (!courses.some(c => c.id === id)) course({ id, name: `${name} (${kind === 'school' ? 'Euroson School, EFSUMB' : 'EFSUMB-endorsed course'})`, certifyingBody: 'European Federation of Societies for Ultrasound in Medicine and Biology (EFSUMB)',
        providers: [{ name: kind === 'school' ? 'EFSUMB' : 'Course organiser (EFSUMB-endorsed)', url: u, verified: true }], countries: [pl[2]], typicalLength: start === end ? '1 day' : `${days(start, end) + 1} days`, relatedCourses: [],
        notes: kind === 'school' ? 'A Euroson School: EFSUMB\'s own in-person postgraduate ultrasound course for doctors who perform ultrasound. Dates and city from EFSUMB\'s Euroson Schools list.'
          : `An in-person ultrasound course endorsed by EFSUMB (European Federation of Societies for Ultrasound in Medicine and Biology), for doctors who perform ultrasound in this field${/Radiologists and Gynecologists/.test(name) ? ' (radiologists and gynaecologists)' : ''}. Date and venue from EFSUMB's endorsed-courses list.` });
    };
    if (need(E)) { const L = lines(E); for (let i = 0; i < L.length - 2; i++) if (/^Endorsed Course: /.test(L[i + 1]) && /^\w{3} \d\d( - \d\d)? 20\d\d$/.test(L[i])) add(E, L[i + 1], L[i], L[i + 2], 'endorsed'); }
    if (need(S)) { const L = lines(S); for (let i = 0; i < L.length - 2; i++) if (/^EUROSON SCHOOL: /.test(L[i + 1]) && /^\d{1,2} - \d{1,2} \w+ 20\d\d$/.test(L[i])) add(S, L[i + 1], L[i], L[i + 2], 'school'); }
  }

  /* ================= AAFP: Advanced Life Support in Obstetrics (ALSO) courses ================= */
  {
    const B = 'https://www.aafp.org/cme-and-events/topics/maternity-reproductive-womens-health/', id = 'aafp-also';
    const MO = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Sept: 9, Oct: 10, Nov: 11, Dec: 12 };
    let aud = null;
    for (const p of ['leawood-also-january-2027', 'jonesboro-also-march-2027', 'leawood-also-april-2027']) {
      const u = B + p; if (!need(u)) continue;
      const L = lines(u), i = L.findIndex(x => /^Advanced Life Support in Obstetrics \(ALSO®\) Course: \w+ 20\d\d$/.test(x)); if (i < 0) { warn('also: no title on ' + u); continue; }
      const blk = L.slice(i, i + 8), dl = blk.find(x => /\b\w{3,4}\. \d{1,2}, 20\d\d \(\w{3}\)$/.test(x)), pl = blk.find(x => /^[A-Z][a-z]+(?: [A-Z][a-z]+)*, [A-Z]{2}$/.test(x)), fee = blk.find(x => /^Registration fee \$\d+$/.test(x));
      if (!dl || !pl) { warn('also: date or place missing on ' + u); continue; }
      const m = dl.match(/(\w{3,4})\. (\d{1,2}), (20\d\d)/), start = iso(m[3], MO[m[1]], m[2]), [city, st] = pl.split(', ');
      sess({ id: slug(id, city, start), courseId: id, provider: 'American Academy of Family Physicians (AAFP)', city, region: st, country: 'US', start, end: start, languages: ['English'],
        ...(fee ? { priceFrom: +fee.match(/\d+/)[0], currency: 'USD', priceNote: 'registration fee; sales tax may apply' } : {}),
        sessionNote: 'Blended: online modules first, then the in-person skills day', src: u, quote: [L[i], dl, pl, fee].filter(Boolean).join(' | '), sourceKind: 'AAFP course page (date, place, fee)' });
      if (!aud) { const j = L.indexOf('The ALSO course is designed for:'); if (j >= 0 && L[j + 1] === 'Physicians') aud = { sourceUrl: u, quote: 'The ALSO course is designed for: | Physicians' }; }
    }
    if (used(id)) course({ id, name: 'Advanced Life Support in Obstetrics (ALSO), American Academy of Family Physicians', certifyingBody: 'American Academy of Family Physicians (AAFP)',
      providers: [{ name: 'American Academy of Family Physicians (AAFP)', url: 'https://www.aafp.org/cme/programs/also', verified: true }], countries: countries(id), typicalLength: '1 day in person (after online modules)',
      ...(aud ? { formatEvidence: aud } : {}), relatedCourses: [],
      notes: 'AAFP\'s course in managing obstetric emergencies, for physicians, residents and the pregnancy care team: online modules, then an in-person skills day. Dates, places and fees from AAFP\'s course pages. Instructor courses are not included.' });
  }

  /* ================= RCPSG (Glasgow): college courses for doctors ================= */
  {
    const PAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(i => `https://rcpsg.ac.uk/education?&sort=earliest&page=${i}`);
    const MO = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
    /* titles kept (doctors' courses); everything else on the listing (webinars, conferences, exam and interview preparation, dental,
       podiatry and non-clinical workshops, symposia, update days) is left out. BSS and CCrISP belong to intl (rcpsg centre rows). */
    const KEEP = { 'Basic Laparoscopic Skills Course': '1 day', 'Principles of Casting for Orthopaedic Trainees Course': '1 day', 'Basic Orthopaedic Procedural Skills Course': '1 day',
      'GI Anastomosis Techniques Course': '1 day', 'Vascular Anastomosis Techniques Course': '1 day', 'IMPACT': '2 days', 'Procedural Skills for Medical Trainees': '1 day',
      'Advanced Surgery Cadaver Skills (ASiCS)': '2 days' };
    const VENUE = /^(Royal College of Physicians and Surgeons (?:of )?Glasgow|Clinical Anatomy Skills Centre \(CASC\) Glasgow University)$/;
    const seen = new Set();
    for (const u of PAGES) {
      if (!has(u)) continue;
      const L = lines(u);
      for (let i = 4; i < L.length; i++) {
        if (L[i] !== 'Find out more') continue;
        const title = L[i - 4], blurb = L[i - 3], dl = L[i - 2], vl = L[i - 1];
        if (!KEEP[title] || !VENUE.test(vl)) continue;
        const m = dl.match(/^(\d{1,2})(?:–(\d{1,2}))? (\w+) (20\d\d)$/); if (!m || !MO[m[3]]) continue;
        const start = iso(m[4], MO[m[3]], m[1]), end = iso(m[4], MO[m[3]], m[2] || m[1]); if (seen.has(title + start)) continue; seen.add(title + start);
        const id = 'rcpsg-' + slug(title.replace(/ Course$/, ''));
        sess({ id: slug(id, 'glasgow', start), courseId: id, provider: 'Royal College of Physicians and Surgeons of Glasgow (RCPSG)', city: 'Glasgow', region: 'GB', country: 'GB', venue: vl,
          start, end, languages: ['English'], src: u, quote: [title, blurb, dl, vl].join(' | '), sourceKind: 'RCPSG education listing (title, summary, dates, venue)', bookingUrl: 'https://rcpsg.ac.uk/education',
          bookingUrlNote: 'RCPSG education listing; each course has its own booking page' });
        if (!courses.some(c => c.id === id)) course({ id, name: `${title.replace(/ Course$/, '')}${title === 'IMPACT' ? ' (Ill Medical Patients\' Acute Care and Treatment)' : ''}, Royal College of Physicians and Surgeons of Glasgow`,
          providers: [{ name: 'Royal College of Physicians and Surgeons of Glasgow', url: 'https://rcpsg.ac.uk/education', verified: true }], countries: ['GB'], typicalLength: KEEP[title],
          formatEvidence: { sourceUrl: u, quote: blurb }, relatedCourses: [],
          notes: `A course run by the Royal College of Physicians and Surgeons of Glasgow for doctors in training; the college's summary: "${blurb}" Dates and venue from RCPSG's education listing.` });
      }
    }
  }

  /* ================= BHB Sonokurse, Salzburg (ÖGUM-listed ultrasound courses) ================= */
  {
    const T = 'https://www.bhb-sonokurse.at/termine.htm', K = 'https://www.bhb-sonokurse.at/kurse.htm', A = 'https://www.bhb-sonokurse.at/anreise.htm';
    const C = { 'Ultraschall Grundkurs Abdomen': ['bhb-ultrasound-abdomen-basic', 'Abdominal ultrasound basic course (Grundkurs Abdomen), BHB Sonokurse Salzburg', '2 days'],
      'Ultraschall Kurs Gastrointestinaltrakt': ['bhb-ultrasound-gi-tract', 'Gastrointestinal tract ultrasound course, BHB Sonokurse Salzburg', '2 days'],
      'Ultraschall Gefäßbasiskurs/Small Parts Kurs': ['bhb-ultrasound-vascular-small-parts', 'Vascular basics and small parts ultrasound course, BHB Sonokurse Salzburg', '2 days'] };
    if (need(T) && need(A)) {
      const L = lines(T), addr = lines(A).find(x => /^Die Adresse \(für ihr Navi\) lautet: Adolf Kolping Strasse 10, 5020 Salzburg$/.test(x)), dfp = has(K) && lines(K).includes('20 DFP');
      const y0 = L.indexOf('Kursübersicht 2027');
      for (let i = y0 + 1; addr && y0 >= 0 && i < L.length - 1 && !/^Kursübersicht/.test(L[i]); i++) {
        const m = L[i].match(/^(\d\d)\.(\d\d)\. - (\d\d)\.(\d\d)\.(20\d\d)$/), c = m && C[L[i + 1]]; if (!c) continue;
        const start = iso(m[5], m[2], m[1]), end = iso(m[5], m[4], m[3]);
        sess({ id: slug(c[0], 'salzburg', start), courseId: c[0], provider: 'BHB Sonokurse (Salzburg)', city: 'Salzburg', region: 'AT', country: 'AT', venue: 'Kolpinghaus Salzburg, Adolf Kolping Strasse 10, 5020 Salzburg',
          venueNote: 'venue from the organiser\'s directions page (anreise.htm)', start, end, languages: ['German'], src: T, quote: ['Kursübersicht 2027', L[i], L[i + 1]].join(' | '),
          sourceKind: 'course organiser\'s date list (Kursübersicht 2027)', bookingUrl: 'https://www.bhb-sonokurse.at/anmeldung.htm' });
      }
      for (const k of Object.keys(C)) {
        const [id, name, len] = C[k]; if (!used(id)) continue;
        course({ id, name, providers: [{ name: 'BHB Sonokurse, Salzburg', url: 'https://www.bhb-sonokurse.at/', calendar: T, verified: true }], countries: ['AT'], typicalLength: len,
          ...(dfp ? { formatEvidence: { sourceUrl: K, quote: '20 DFP' } } : {}), relatedCourses: [],
          notes: 'A two-day ultrasound course for doctors in Salzburg, Austria, run by hospital radiologists and listed on the Austrian ultrasound society (ÖGUM) calendar; the abdominal basic course carries 20 DFP points (the Austrian Medical Chamber\'s CPD for doctors). Dates from the organiser\'s 2027 course list; taught in German.' });
      }
    }
  }

  return { courses, sessions };
};
