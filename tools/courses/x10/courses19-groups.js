'use strict';
/* Courses wave 19 (3 Dec 2026): the hand-read rows for tools/courses/x10/courses19-build.js.
   ({ lines, pageText, has, html, file, today, warn }) => { courses, sessions }
   Same rules as courses waves 13 to 18: every date is read from the course owner's or the certifying body's own page or calendar
   (never an aggregator); the build drops any row whose quote is not on its cached page; fees only where the page states them; CPD
   is "check provider"; online-only events, webinars, seminars, symposia, congresses, meetings, exam preparation, instructor
   courses, self-directed practice and courses for other professions only are left out; a session another source already holds
   (same course, start and city) is not repeated, and course ids another source owns are not used. Course leaders' names, phones
   and e-mails are never copied.
   Pages (cached by tools/courses/x10/cache-fetch.js):
     SingHealth Duke-NUS Institute for Medical Simulation (SIMS), Academia (SGH campus), Singapore
       (www.singhealthacademy.edu.sg/sims/events-programmes/academia/<course>.html): one page per course with its target audience,
       dates, fee and venue. Only courses whose page names doctors and gives dated 2027 runs; "dates by e-mail" courses are left out.
     AHLS (Advanced Hazmat Life Support, University of Arizona with the American Academy of Clinical Toxicology) calendar
       (www.ahls.org/calendar): provider courses with dates and city; virtual runs left out. */
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const slug = (...p) => p.filter(Boolean).join('-').toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90).replace(/-+$/, '');
const okDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

module.exports = ({ has, html, lines, file, warn }) => {
  const courses = [], sessions = [];
  const ROOT = path.join(__dirname, '..', '..', '..');
  const held = new Set();
  for (const s of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/sessions.json'), 'utf8')).sessions) {
    if (s.fromSource === 'courses19') continue;
    held.add([s.courseId, s.start, String(s.city).toLowerCase()].join('|'));
  }
  const SD = path.join(ROOT, 'data/courses/sources'), owned = new Set();
  for (const f of fs.readdirSync(SD)) if (/\.catalogue\.json$/.test(f) && f !== 'courses19.catalogue.json')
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


  /* ================= SingHealth SIMS (Academia, SGH campus, Singapore) ================= */
  {
    const B = 'https://www.singhealthacademy.edu.sg/sims/events-programmes/academia/', VENUE = 'Academia, 20 College Road, Singapore 169856 (SGH campus)';
    const PROV = 'SingHealth Duke-NUS Institute for Medical Simulation (SIMS), SingHealth Academy';
    /* page, course id, name, length, audience quote, runs: [start, end, date quote], fee {n, quote, note}, title quote */
    const C = [
      ['emergency-airway-management-course.html', 'sims-emergency-airway-management', 'Emergency Airway Management Course (EAMC), SingHealth SIMS', '2 days', 'Target Audience | Medical Doctors',
        [['2027-04-05', '2027-04-06', '05 & 06 April 2027 (Mon & Tue)']], { n: 1035.5, quote: 'S$1035.50 w/ prevailing GST at 9% (S$950.00)', note: 'including GST (S$950.00 before GST)' }, 'Emergency Airway Management Course',
        'A two-day course in emergency airway management (lectures, skills stations and scenarios: assessment, difficult airway, videolaryngoscopy, surgical airway, ventilation) at SingHealth\'s simulation institute; the page lists medical doctors first, then nurses and respiratory therapists.'],
      ['fccs.html', 'sims-fccs', 'Fundamental Critical Care Support (FCCS), SingHealth SIMS with the Society of Critical Care Medicine', '1 day (after e-learning)', 'To better prepare the non-intensivist for the first 24 hours of management of the critically ill patient until transfer or appropriate critical care consultation can be arranged.',
        [['2027-01-19', '2027-01-19', '2027: Limited slots available on 19 Jan 2027 and 02 Mar 2027.'], ['2027-03-02', '2027-03-02', '2027: Limited slots available on 19 Jan 2027 and 02 Mar 2027.']], { n: 719.4, quote: 'S$719.40 ($660.00 before GST)', note: 'including GST (S$660.00 before GST)' }, 'Fundamental Critical Care Support (FCCS)',
        'The Society of Critical Care Medicine\'s FCCS provider course (e-learning, then a one-day skills station day) for non-intensivist doctors and other staff who manage critically ill patients, run with the Singapore Society of Intensive Care Medicine at SingHealth\'s simulation institute.'],
      ['snrc.html', 'sims-snrc-full-provider', 'Singapore Neonatal Resuscitation Course (SNRC), full provider, SingHealth SIMS', '1 day', 'Medical, Nursing and Allied Health staff who attend births and are responsible for resuscitation of newborns (E.g. doctors',
        [['2027-01-06', '2027-01-06', 'Full Provider (8am to 5pm) | 6 or 7 January 2027'], ['2027-01-07', '2027-01-07', 'Full Provider (8am to 5pm) | 6 or 7 January 2027'], ['2027-04-08', '2027-04-08', 'Full Provider (8am to 5pm) | 8 or 9 April 2027'], ['2027-04-09', '2027-04-09', 'Full Provider (8am to 5pm) | 8 or 9 April 2027'],
         ['2027-07-08', '2027-07-08', 'Full Provider (8am to 5pm) | 8 or 9 July 2027'], ['2027-07-09', '2027-07-09', 'Full Provider (8am to 5pm) | 8 or 9 July 2027'], ['2027-10-07', '2027-10-07', 'Full Provider (8am to 5pm) | 7 or 8 October 2027'], ['2027-10-08', '2027-10-08', 'Full Provider (8am to 5pm) | 7 or 8 October 2027']],
        null, 'Singapore Neonatal Resuscitation Course (SNRC)',
        'Singapore\'s neonatal resuscitation course, full provider level (initial steps, ventilation, compressions, intubation, medications, preterm resuscitation; high-fidelity scenarios), for doctors, nurses and others who attend births. The page offers each run on either of two days ("6 or 7 January 2027"); both days are listed. The basic level (for nursing staff) is not listed.'],
      ['point-of-care-ultrasound.html', 'sims-basic-pocus-workshop', 'Basic Point-of-Care Ultrasound (POCUS) Workshop, SingHealth SIMS', 'half day', 'Recommended for House Officers, Medical Officers',
        [['2027-05-07', '2027-05-07', '7 May 2027'], ['2027-09-24', '2027-09-24', '24 September 2027']], { n: 420, quote: 'Course Fees (GST Inclusive) | S$420', note: 'including GST' }, 'Basic Point-of-Care Ultrasound (POCUS) Workshop',
        'A half-day point-of-care ultrasound workshop (physics, knobology, basic and advanced techniques) taught by emergency physicians and other clinicians, for house officers, medical officers, residents and general practitioners.'],
      ['fact.html', 'sims-fact-airway-central-line', 'FACT Workshop (Fundamentals of Airway and Central Line Insertion Techniques), SGH Anaesthesiology at SingHealth SIMS', '1 day', 'Doctors in all fields including Energency Medicine, General Surgery, ENT, Intensive Care as well as Internal medicine.',
        [['2027-04-25', '2027-04-25', '25 April 2027'], ['2027-09-24', '2027-09-24', '24 Sept 2027']], { n: 414.2, quote: 'Half-day: $414.20 | Full day: $490.50', note: 'half day (airway or haemodynamic part); full day S$490.50' }, 'Fundamentals of Airway and Central Line Insertion Techniques (FACT) Workshop',
        'A one-day hands-on workshop run by Singapore General Hospital\'s Department of Anaesthesiology: core and advanced airway skills in the morning, haemodynamic monitoring and central, arterial line and chest tube insertion in the afternoon; for anaesthesia residents and doctors in emergency medicine, surgery, ENT, intensive care and internal medicine.'],
      ['basic-laparoscopy.html', 'sims-basic-laparoscopy-workshop', 'Basic Laparoscopy Workshop, SingHealth SIMS', 'half day', 'House Officers, Medical Officers',
        [['2027-03-05', '2027-03-05', '5 March & 6 August 2027'], ['2027-08-06', '2027-08-06', '5 March & 6 August 2027']], { n: 136.25, quote: 'Public: S$136.25', note: 'public fee incl. GST (SingHealth staff S$109)' }, 'Basic Laparoscopy Workshop',
        'A half-day workshop in basic laparoscopic technique (camera and instrument handling, suturing and knot-tying, electrosurgery, safe access) for surgical residents, house officers, medical officers and clinicians; SingHealth residents have priority.'],
      ['obstet.html', 'sims-obstet', 'OBSTET (Obstetric Skills Training for Emergency Teams) Course, SingHealth SIMS', '1 day', 'Target Audience | Emergency Room Doctors & Nurses',
        [['2027-05-12', '2027-05-12', '1) 12 May 2027, Wednesday'], ['2027-10-20', '2027-10-20', '2) 20 October 2027, Wednesday']], { n: 697.6, quote: 'For Healthcare Professionals from Restructured Hospitals | S$697.60 | For Others | S$915.60', note: 'restructured-hospital staff, incl. GST; others S$915.60' }, 'Obstetric Skills Training for Emergency Teams OBSTET Course',
        'A one-day multi-professional course in obstetric emergencies for emergency teams (drills, lectures and simulated scenarios), designed by obstetricians; for emergency doctors and nurses, emergency and family medicine trainees and GPs.']
    ];
    for (const [pg, id, name, len, aud, runs, fee, title, notes] of C) {
      const u = B + pg; if (!need(u)) continue;
      for (const [start, end, dq] of runs)
        sess({ id: slug(id, start), courseId: id, provider: PROV, city: 'Singapore', region: 'SG', country: 'SG', venue: VENUE, start, end, languages: ['English'],
          ...(fee ? { priceFrom: fee.n, currency: 'SGD', priceNote: fee.note } : {}), src: u, quote: [title, dq, fee ? fee.quote : null].filter(Boolean).join(' | '),
          sourceKind: 'SingHealth SIMS course page (audience, dates, fee, venue)', bookingUrlNote: 'registration by e-mail to SIMS (address on the course page)' });
      if (used(id)) course({ id, name, providers: [{ name: PROV, url: 'https://www.singhealthacademy.edu.sg/sims/events-programmes/academia.html', verified: true }], countries: ['SG'], typicalLength: len,
        formatEvidence: { sourceUrl: u, quote: aud }, relatedCourses: [], notes: notes + ' Dates, fee and venue from the course\'s SIMS page.' });
    }
  }

  /* ================= AHLS: Advanced Hazmat Life Support provider courses ================= */
  {
    const u = 'https://www.ahls.org/calendar', info = 'https://www.ahls.org/ahls-courses/course-types/ahls-provider', id = 'ahls-provider';
    const MO = { Jan: 1, Feb: 2, March: 3, April: 4, May: 5, June: 6, July: 7, Aug: 8, Sept: 9, Oct: 10, Nov: 11, Dec: 12 };
    const CC = { IT: 'IT', NL: 'NL', AR: 'AR', CA: 'CA' };
    if (need(u)) {
      const L = lines(u);
      for (let i = 0; i < L.length - 2; i++) {
        const t = L[i].match(/^AHLS Provider(?: \((\w+)\))?$/); if (!t) continue;
        const d = L[i + 1].match(/(Jan|Feb|March|April|May|June|July|Aug|Sept|Oct|Nov|Dec)\.? (\d{1,2}) – (?:(Jan|Feb|March|April|May|June|July|Aug|Sept|Oct|Nov|Dec)\.? )?(\d{1,2}), (20\d\d)$/);
        const p = L[i + 2].match(/^(.+), ([A-Z]{2}) \w{3} 20\d\d( \(Virtual\))?$/);
        if (!d || !p) { warn('ahls: not read ' + L.slice(i, i + 3).join(' / ')); continue; }
        if (p[3]) continue; /* virtual */
        const parts = p[1].split(', '), st = p[2], cc = CC[st] || 'US';
        const start = iso(d[5], MO[d[1]], d[2]), end = iso(d[5], MO[d[3] || d[1]], d[4]);
        sess({ id: slug(id, parts[0], start), courseId: id, provider: 'AHLS (University of Arizona) course host', city: parts[0], region: cc === 'US' ? st : (parts[1] || cc), country: cc, start, end,
          languages: [t[1] || 'English'], src: u, quote: [L[i], L[i + 1], L[i + 2]].join(' | '), sourceKind: 'AHLS calendar of upcoming courses (title, dates, city)', bookingUrlNote: 'AHLS calendar; each course links to its registration' });
      }
      if (used(id)) course({ id, name: 'Advanced Hazmat Life Support (AHLS) Provider course', certifyingBody: 'University of Arizona (Arizona Emergency Medicine Research Center) with the American Academy of Clinical Toxicology',
        providers: [{ name: 'AHLS (University of Arizona) and licensed course hosts', url: info, calendar: u, verified: true }], countries: countries(id), typicalLength: '2 days (16 hours)',
        formatEvidence: { sourceUrl: info, quote: 'AMA PRA Category 1 Credit™ – CME – 16.25 credit hours per completed course' }, relatedCourses: [],
        notes: 'A 16-hour, two-day course in the medical management of patients exposed to hazardous materials (chemical, biological, radiological), co-presented by the American Academy of Clinical Toxicology; it carries AMA PRA Category 1 credit for physicians and verifies healthcare professionals as AHLS providers. Dates and cities from the AHLS calendar; virtual runs and instructor courses are not listed.' });
    }
  }

  /* ================= ESRA (European Society of Regional Anaesthesia & Pain Therapy): workshops and cadaver courses ================= */
  {
    const M = 'https://esraeurope.org/meetings/', W = 'https://esraeurope.org/workshops/', E = 'https://esraeurope.org/meeting/';
    const AUD = 'This is a two-days intensive hands-on cadaver workshop offered to physicians to improve their skills in regional anaesthesia.';
    /* [course id, name, length, src, quote pieces, start, end, city, region, country, venue, kind, yearNote] */
    const R = [
      ['esra-ra-cadaver-workshop-innsbruck', 'ESRA Regional Anaesthesia Cadaver Workshop, Innsbruck', '2 days', E + '40th-esra-ra-cadaver-workshop/', ['DATE : 26th – 27th February 2027', 'Medical University Innsbruck', 'Institute of Clinical and Functional Anatomy'], '2027-02-26', '2027-02-27', 'Innsbruck', 'Tyrol', 'AT', 'Medical University Innsbruck, Institute of Clinical and Functional Anatomy', 'ESRA workshop page (dates, venue)'],
      ['esra-pain-cadaver-workshop-innsbruck', 'ESRA Pain Cadaver Workshop (interventional pain procedures), Innsbruck', '2 days', E + '16th-esra-pain-cadaver-workshop/', ['DATE : 24th – 25th February 2027', 'Medical University Innsbruck'], '2027-02-24', '2027-02-25', 'Innsbruck', 'Tyrol', 'AT', 'Medical University Innsbruck', 'ESRA workshop page (dates, venue)'],
      ['esra-eastern-european-cadaver-workshop', 'ESRA Eastern European Cadaver Workshop (regional anaesthesia), Prague', '3 days', M, ['2027', '14 - 16', '24th ESRA Eastern European Cadaver Workshop', 'Prague, Czech Republic'], '2027-05-14', '2027-05-16', 'Prague', 'CZ', 'CZ', null, 'ESRA events list (dates, title, city)', 'year from the events list\'s "2027" heading'],
      ['esra-residents-trainees-workshop', 'ESRA Residents & Trainees Workshop (regional anaesthesia)', '2 days', M, ['2027', '06 - 07', '9th ESRA Residents & Trainees Workshop', 'Porto, Portugal'], '2027-05-06', '2027-05-07', 'Porto', 'PT', 'PT', null, 'ESRA events list (dates, title, city)', 'year from the events list\'s "2027" heading'],
      ['esra-listed-regenerative-medicine-usg-cadaver-course', 'Regenerative Medicine Ultrasound-Guided Cadaver Course, Bangalore (listed by ESRA)', '4 days', M, ['2027', '29 Jan', '01 Feb', '3rd International Regenerative Medicine USG Cadaver Course', 'Ramaiah Advanced Learning Center, Bangalore, India'], '2027-01-29', '2027-02-01', 'Bangalore', 'Karnataka', 'IN', 'Ramaiah Advanced Learning Center', 'ESRA events list, affiliated and other meetings (dates, title, venue)', 'year from the events list\'s "2027" heading'],
      ['esra-listed-east-surrey-regional-anaesthesia-course', 'East Surrey Regional Anaesthesia Course (listed by ESRA)', '3 days', M, ['2027', '03 - 05', '25th East Surrey regional anaesthesia course', 'Holiday INN London Gatwick, London'], '2027-03-03', '2027-03-05', 'London', 'England', 'GB', 'Holiday Inn London Gatwick', 'ESRA events list, affiliated and other meetings (dates, title, venue)', 'year from the events list\'s "2027" heading'],
      ['esra-listed-unc-ultrasound-guided-regional-anesthesia', 'Ultrasound-Guided Regional Anesthesia Course, University of North Carolina at Chapel Hill (listed by ESRA)', '2 days', M, ['2027', '20 - 21', 'Ultrasound-Guided Regional Anesthesia Course', 'University of North Carolina at Chapel Hill'], '2027-03-20', '2027-03-21', 'Chapel Hill', 'NC', 'US', 'University of North Carolina at Chapel Hill', 'ESRA events list, affiliated and other meetings (dates, title, venue)', 'year from the events list\'s "2027" heading'],
      ['esra-listed-aberdeen-interventional-pain-workshop', 'Aberdeen Interventional Pain Management Workshop (listed by ESRA)', '2 days', M, ['2027', '27 - 28', 'Aberdeen Interventional Pain Management Workshop', 'Suttie Centre, University of Aberdeen, Scotland, UK'], '2027-05-27', '2027-05-28', 'Aberdeen', 'Scotland', 'GB', 'Suttie Centre, University of Aberdeen', 'ESRA events list, affiliated and other meetings (dates, title, venue)', 'year from the events list\'s "2027" heading'],
      ['esra-accredited-kocaeli-cadaveric-regional-anaesthesia', 'Hands-on Cadaveric and Clinical Regional Anaesthesia Course, Kocaeli University (ESRA-accredited)', '1 day', W, ['2026', '12', 'Hands-on Cadaveric and Clinical Regional Anaesthesia Course', 'Kocaeli University, Faculty of Medicine Umuttepe Kocaeli Türkiye'], '2026-12-12', '2026-12-12', 'Kocaeli', 'TR', 'TR', 'Kocaeli University, Faculty of Medicine (Umuttepe)', 'ESRA accredited workshops list (date, title, venue, points)', 'year from the list\'s "2026" heading'],
      ['esra-accredited-rafa-watford', 'Regional Anaesthesia For All (RAFA), Watford (ESRA-accredited workshop)', '2 days', W, ['2027', '15 - 16', 'Regional Anaesthesia For All (RAFA)', 'Watford WD17 1JW'], '2027-03-15', '2027-03-16', 'Watford', 'England', 'GB', null, 'ESRA accredited workshops list (dates, title, venue, points)', 'year from the list\'s "2027" heading'],
      ['esra-accredited-basic-peripheral-nerve-blocks-ubbergen', 'Basic peripheral nerve blocks, Sint Maartenskliniek (ESRA-accredited workshop)', '1 day', W, ['2027', '22', 'Basic peripheral nerve blocks', 'Sint Maartenskliniek Hengstdal 3 Ubbergen 6574 NA Netherlands'], '2027-05-22', '2027-05-22', 'Ubbergen', 'Gelderland', 'NL', 'Sint Maartenskliniek, Hengstdal 3', 'ESRA accredited workshops list (date, title, venue, points)', 'year from the list\'s "2027" heading'],
      ['esra-accredited-abdominal-chest-wall-blocks-nieuwegein', 'Abdominal and chest wall blocks, Nieuwegein (ESRA-accredited workshop)', '1 day', W, ['2027', '05', 'Abdominal and Chest wall blocks', 'QT Time, Drenthehaven 1 Nieuwegein 3433 PB Netherlands'], '2027-06-05', '2027-06-05', 'Nieuwegein', 'Utrecht', 'NL', 'QT Time, Drenthehaven 1', 'ESRA accredited workshops list (date, title, venue, points)', 'year from the list\'s "2027" heading']
    ];
    for (const [id, name, len, src, q, start, end, city, region, cc, venue, kind, yn] of R) {
      if (!need(src)) continue;
      sess({ id: slug(id, start), courseId: id, provider: /esra-listed|esra-accredited/.test(id) ? 'Workshop organiser (listed by ESRA)' : 'ESRA (European Society of Regional Anaesthesia & Pain Therapy)', city, region, country: cc, venue, start, end,
        ...(yn ? { yearInferred: true, yearNote: yn } : {}), src, quote: q.join(' | '), sourceKind: kind, bookingUrlNote: 'ESRA page; registration with the organiser' });
      if (used(id)) course({ id, name, certifyingBody: 'European Society of Regional Anaesthesia & Pain Therapy (ESRA)', providers: [{ name: 'ESRA and workshop organisers', url: src, calendar: M, verified: true }], countries: [cc], typicalLength: len,
        formatEvidence: { sourceUrl: E + '40th-esra-ra-cadaver-workshop/', quote: AUD }, relatedCourses: [],
        notes: (/esra-accredited/.test(id) ? 'A hands-on regional anaesthesia workshop accredited by ESRA (it counts towards the hands-on workshops required for the ESRA Diploma exam).'
          : /esra-listed/.test(id) ? 'A hands-on regional anaesthesia or pain course listed on ESRA\'s events calendar among affiliated and other meetings.'
          : 'An ESRA hands-on workshop for physicians (anaesthesiologists and pain physicians) with expert lectures and practice on ultrasound and fresh frozen specimens.') + ' For anaesthesiologists and pain physicians. Dates and venue from ESRA\'s pages; congresses, symposia, online events and instructor courses on the same calendar are not listed.' });
    }
  }

  /* ================= ESSO (European Society of Surgical Oncology): in-person courses ================= */
  {
    const LIST = 'https://www.essoweb.org/education/courses-and-webinars/', B = 'https://www.essoweb.org/courses-and-webinars/';
    const PAGES = ['advanced-course-on-the-management-of-hipec-after-crs', 'artificial-intelligence-in-healthcare-hands-on-workshop-for-surgeons-and-radiologists', 'esso-hands-on-course-on-thyroid-cancer-surgery-2',
      'esso-kbcs-minimally-invasive-breast-surgery-mibs-masterclass-and-workshop-2', 'esso-surgical-anatomy-course-on-pancreatic-cancer', 'esso-video-based-workshop-on-cytoreductive-surgery', 'hands-on-course-on-liver-surgery-2',
      'hands-on-course-on-minimally-invasive-colorectal-cancer-surgery', 'hands-on-course-on-minimally-invasive-oesophagectomy-and-gastrectomy-3'];
    for (const pg of PAGES) {
      const u = B + pg + '/'; if (!need(u)) continue;
      const L = lines(u), w = L.indexOf('When'), title = L[w - 1] === 'Share on' ? L[w - 2] : null;
      const d = (L[w + 1] || '').match(/^(\d\d)-(\d\d)\.(\d\d)\.(20\d\d)$/), wh = L[w + 2] === 'Where' && L[w + 3], lv = L[w + 4] === 'Level' && L[w + 5];
      const ti = L.findIndex(x => /^target participants$/i.test(x)), aud = ti > 0 ? L[ti + 1] : null;
      if (w < 0 || !title || !d || !wh || !aud) { warn('esso: not read ' + u); continue; }
      const [city, ...rest] = wh.split(', '), country = rest.join(', ');
      const cc = { Germany: 'DE', Italy: 'IT', Austria: 'AT', 'The Netherlands': 'NL', 'The United Arab Emirates': 'AE' }[country]; if (!cc) { warn('esso: country ' + wh); continue; }
      if (/webinar|online/i.test(title)) continue;
      const start = iso(d[4], d[3], d[1]), end = iso(d[4], d[3], d[2]), id = 'esso-' + slug(title.replace(/^ESSO[- ]/, '').replace(/^KBCS /, ''));
      sess({ id: slug(id, city, start), courseId: id, provider: 'European Society of Surgical Oncology (ESSO)', city, region: cc, country: cc, start, end, languages: ['English'],
        ...(L.includes('Status: Coming soon') ? { seatsStatus: 'not-yet-open' } : L.includes('Status: Open for registration') ? { seatsStatus: 'open' } : {}),
        src: u, quote: [title, 'When', L[w + 1], 'Where', wh].join(' | '), sourceKind: 'ESSO course page (dates, city, level, target participants)', sessionNote: lv ? `ESSO ${lv}` : undefined });
      if (used(id) && !courses.some(c => c.id === id)) course({ id, name: `${title} (ESSO)`, certifyingBody: 'European Society of Surgical Oncology (ESSO)',
        providers: [{ name: 'European Society of Surgical Oncology (ESSO)', url: LIST, calendar: LIST, verified: true }], countries: [cc], typicalLength: start === end ? '1 day' : `${days(start, end) + 1} days`,
        formatEvidence: { sourceUrl: u, quote: aud }, relatedCourses: [],
        notes: `An in-person course of the European Society of Surgical Oncology for surgeons; the course page's target participants: "${aud}" Dates and city from ESSO's course page; ESSO webinars are not listed.` });
    }
  }

  /* ================= IATSIC: Definitive Surgical Trauma Care (DSTC) courses ================= */
  {
    const u = 'https://www.iatsic.org/DSTC-Courses/', id = 'iatsic-dstc';
    const CC = { Lithuania: 'LT', Spain: 'ES', Japan: 'JP', Estonia: 'EE', Finland: 'FI', 'South Africa': 'ZA', Norway: 'NO', Canada: 'CA', Australia: 'AU' };
    const heldDstc = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/sessions.json'), 'utf8')).sessions.filter(s => s.courseId === 'dstc-datc').map(s => s.start));
    if (need(u)) {
      const L = lines(u);
      for (let i = 0; i < L.length - 1; i++) {
        const h = L[i].match(/^\d{3} \/ (?:\d+ )?- ([A-Za-z ]+), ([A-Za-z ]+?)( - \(includes DATC\))?$/), d = (L[i + 1] || '').match(/^Dates: (\d\d)\.(\d\d)\.(20\d\d) - (\d\d)\.(\d\d)\.(20\d\d)$/);
        if (!h || !d) continue;
        const cc = CC[h[1]]; if (!cc) { warn('dstc: country ' + h[1]); continue; }
        const start = iso(d[3], d[2], d[1]), end = iso(d[6], d[5], d[4]);
        if (heldDstc.has(start)) { warn(`dstc: ${h[2]} ${start} held already (dstc-datc, swslhd-liverpool)`); continue; }
        sess({ id: slug(id, h[2], start), courseId: id, provider: `DSTC course, ${h[2]} (IATSIC-recognised)`, city: h[2], region: cc, country: cc, start, end,
          src: u, quote: [L[i], L[i + 1]].join(' | '), sourceKind: 'IATSIC list of planned DSTC/DATC courses (country, city, dates)', sessionNote: h[3] ? 'Includes a DATC (Definitive Anaesthetic Trauma Care) course for anaesthetists' : undefined,
          bookingUrlNote: 'IATSIC list; contact the course coordinator named there' });
      }
      if (used(id)) course({ id, name: 'Definitive Surgical Trauma Care (DSTC) course, IATSIC', certifyingBody: 'International Association for Trauma Surgery and Intensive Care (IATSIC)',
        providers: [{ name: 'National DSTC course organisers recognised by IATSIC', url: 'https://www.iatsic.org/DSTC/', calendar: u, verified: true }], countries: countries(id), typicalLength: '2.5–3 days',
        relatedCourses: ['dstc-datc'],
        notes: 'IATSIC\'s Definitive Surgical Trauma Care course: decision-making and operative techniques for severe trauma, for surgeons (and, where the run includes DATC, a parallel Definitive Anaesthetic Trauma Care course for anaesthetists). Dates and cities from IATSIC\'s list of planned courses; the Sydney (Liverpool) run is listed under dstc-datc.' });
    }
  }

  return { courses, sessions };
};
