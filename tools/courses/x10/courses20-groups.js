'use strict';
/* Courses wave 20 (6 Dec 2026): the hand-read rows for tools/courses/x10/courses20-build.js.
   ({ lines, pageText, has, html, file, today, warn }) => { courses, sessions }
   Same rules as courses waves 13 to 19: every date is read from the course owner's or the certifying body's own page or calendar
   (never an aggregator); the build drops any row whose quote is not on its cached page; fees only where the page states them; CPD
   is "check provider"; online-only events, webinars, seminars, symposia, congresses, meetings, exam preparation, instructor
   courses, self-directed practice and courses for other professions only are left out; a session another source already holds
   (same course, start and city) is not repeated, and course ids another source owns are not used (core ids, kept fresh by
   tools/refresh-courses.js, may take sessions from any source, as merge-courses.js allows). Course leaders' names, phones and
   e-mails are never copied.
   Pages (cached by tools/courses/x10/cache-fetch.js):
     Health Workforce Queensland (www.healthworkforce.com.au/events and each workshop's page): the 2027 Professional Development
       Workshop calendar for remote and rural general practitioners (dates, town, accreditation).
     RACGP Rural, GP ALS2 (www.racgp.org.au/.../gp-als2-advanced-life-support-for-general-practice and the RACGP events list,
       www.racgp.org.au/education/courses/racgpevents?page=N): the ARC-accredited two-day ALS2 course for GPs, with dates, venue
       and fees. Sessions go to the core course id als2.
     SingHealth Duke-NUS Institute for Medical Simulation (SIMS), Academia (SGH campus), Singapore: course pages not used in wave
       19 that now give dated 2027 runs and name doctors in their target audience. */
const fs = require('node:fs'), path = require('node:path');
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const slug = (...p) => p.filter(Boolean).join('-').toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90).replace(/-+$/, '');
const okDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

module.exports = ({ has, lines, warn }) => {
  const courses = [], sessions = [];
  const ROOT = path.join(__dirname, '..', '..', '..');
  const held = new Set();
  for (const s of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/sessions.json'), 'utf8')).sessions) {
    if (s.fromSource === 'courses20') continue;
    held.add([s.courseId, s.start, String(s.city).toLowerCase()].join('|'));
  }
  /* course ids other sources own (core ids are not owned by a source: merge-courses.js lets any source add sessions to them) */
  const SD = path.join(ROOT, 'data/courses/sources'), owned = new Set(), core = new Set();
  for (const f of fs.readdirSync(SD)) if (/\.catalogue\.json$/.test(f) && f !== 'courses20.catalogue.json')
    for (const c of JSON.parse(fs.readFileSync(path.join(SD, f), 'utf8')).courses || []) owned.add(c.id);
  for (const c of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/catalogue.json'), 'utf8')).courses) if (!c.fromSource) core.add(c.id);
  const ids = new Set(), natural = new Set();
  const sess = (o) => {
    if (owned.has(o.courseId) && !core.has(o.courseId)) { warn(`course owned by another source, left out: ${o.courseId} ${o.start} ${o.city}`); return; }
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
      ...(o.yearInferred ? { yearInferred: true, yearNote: o.yearNote } : {}),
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

  /* ================= Health Workforce Queensland: 2027 Professional Development Workshops (rural GPs) ================= */
  {
    const LIST = 'https://www.healthworkforce.com.au/events', B = 'https://www.healthworkforce.com.au/events/';
    const AUD = 'Health Workforce Queensland delivers Professional Development Workshops throughout the year, which are specifically targeted to remote and rural general practitioners.';
    const PROV = 'Health Workforce Queensland';
    /* page, course id, name, length, start, end, city, quote pieces, notes */
    const W = [
      ['rural-emergency-medicine-5', 'hwq-rural-emergency-medicine', 'Rural Emergency Medicine workshop, Health Workforce Queensland', '2.5 days', '2027-03-05', '2027-03-07', 'Brisbane',
        ['Rural Emergency Medicine', '5 - 7 March 2027', 'Brisbane'],
        'A practical two-and-a-half-day workshop for remote and rural GPs led by emergency physicians: the critically ill patient, cardiac emergencies, CPR, ECGs and pacing, paediatric and obstetric emergencies, airway management and emergency procedures, orthopaedics and trauma, with case-based learning, skills stations and simulation. The page says it is eligible for the ACRRM and RACGP Rural Procedural Training Grant (emergency medicine) and is BLS (not ALS) accredited.'],
      ['emergency-mental-health-workshop', 'hwq-emergency-mental-health', 'Emergency Mental Health Workshop, Health Workforce Queensland', '2 days', '2027-06-12', '2027-06-13', 'Cairns',
        ['Emergency Mental Health Workshop', '12 - 13 June 2027', 'Cairns'],
        'A practical two-day workshop for rural GPs and rural generalists, taught by psychiatrists and a rural generalist: mental state examination, suicide and violence risk, acute crisis management, alcohol and other drug presentations, and the legal and ethical side of mental health emergencies. The page says it is eligible for the ACRRM and RACGP Rural Procedural Training Grant (emergency medicine or emergency mental health).'],
      ['skin-cancer-workshop-1', 'hwq-skin-cancer-workshop', 'Skin Cancer Workshop, Health Workforce Queensland', '2 days', '2027-08-21', '2027-08-22', 'Gladstone',
        ['Skin Cancer Workshop', '21 - 22 August 2027', 'Gladstone'],
        'A practical two-day workshop for rural GPs, taught by a dermatologist and a plastic surgeon: skin examination, dermoscopy, biopsy techniques and elliptical excision and closure, with supervised practical sessions. The page says it is eligible for the RACGP Rural Procedural Training Grant (surgery).']
    ];
    for (const [pg, id, name, len, start, end, city, q, notes] of W) {
      const u = B + pg; if (!need(u)) continue;
      sess({ id: slug(id, city, start), courseId: id, provider: PROV, city, region: 'QLD', country: 'AU', start, end, languages: ['English'], src: u, quote: q.join(' | '),
        sourceKind: 'Health Workforce Queensland workshop page (dates, town, program, accreditation)', bookingUrlNote: 'register on the workshop page; HWQ bursaries may cover fees and travel' });
      if (used(id)) course({ id, name, providers: [{ name: PROV, url: LIST, calendar: LIST, verified: true }], countries: ['AU'], typicalLength: len,
        formatEvidence: { sourceUrl: LIST, quote: AUD }, relatedCourses: [],
        notes: notes + ' For remote and rural general practitioners (Health Workforce Queensland\'s workshops are targeted to them); submitted for ACRRM and RACGP CPD accreditation. Dates and town from the 2027 workshop calendar and the workshop\'s own page.' });
    }
  }

  /* ================= RACGP Rural: GP ALS2 (ARC-accredited Advanced Life Support Level 2 for general practice) ================= */
  {
    const P = 'https://www.racgp.org.au/the-racgp/faculties/rural/education-and-training/gp-als2-advanced-life-support-for-general-practice';
    const EV = n => `https://www.racgp.org.au/education/courses/racgpevents?page=${n}`;
    const PROV = 'RACGP Rural (GP ALS2)', FEE = 'RACGP member: $2450 | Non-member: $2950';
    const R = [
      [P, '2027-02-12', '2027-02-13', 'Melbourne', 'VIC', 'Sunshine Hospital', ['Friday 12 and Saturday 13 February', 'Sunshine Hospital - Victoria', FEE], true,
        'the venue is Sunshine Hospital (Victoria), in Melbourne\'s west'],
      [P, '2027-03-05', '2027-03-06', 'Brisbane', 'QLD', 'Greenslopes', ['Friday 5 and Saturday 6 March 2027', 'Greenslopes, Brisbane', FEE]],
      [EV(2), '2027-03-12', '2027-03-13', 'Wollongong', 'NSW', null, ['12 Mar 2027 - 13 Mar 2027', 'GP ALS2 NSW (Wollongong)', '$2,450 for RACGP members | $2,950 for non-members.']],
      [P, '2027-04-23', '2027-04-24', 'Darwin', 'NT', null, ['Friday 23 and Saturday 24 April 2027', 'Darwin, NT', FEE]],
      [P, '2027-05-07', '2027-05-08', 'Cairns', 'QLD', null, ['Friday 7 and Saturday 8 May 2027', 'Cairns Qld', FEE]],
      [P, '2027-06-25', '2027-06-26', 'Burnie', 'TAS', 'Rural Clinical School, UTAS Health', ['Friday 25 and Saturday 26 June 2027', 'Rural Clinical School, UTAS Health, Burnie', FEE]]
    ];
    for (const [u, start, end, city, st, venue, q, yr, cn] of R) {
      if (!need(u)) continue;
      sess({ id: slug('als2', 'racgp-gp-als2', city, start), courseId: 'als2', provider: PROV, city, region: st, country: 'AU', venue, start, end, languages: ['English'],
        priceFrom: 2450, currency: 'AUD', priceNote: 'RACGP members; non-members $2,950',
        ...(yr ? { yearInferred: true, yearNote: 'the GP ALS2 page prints "Friday 12 and Saturday 13 February" without a year, under its 2027 runs; the RACGP events list gives GP ALS2 Victoria as 12 Feb 2027 - 13 Feb 2027' } : {}),
        ...(cn ? { cityNote: cn } : {}), src: u, quote: q.join(' | '),
        sourceKind: u === P ? 'RACGP GP ALS2 course page (dates, venue, fees)' : 'RACGP events list (dates, title with town, fees)',
        sessionNote: 'RACGP Rural\'s GP ALS2: an ARC-accredited two-day ALS2 course delivered by GPs for GPs, with rurally contextualised simulations; pre-course online learning, manual and MCQ required; assessed',
        bookingUrl: P, bookingUrlNote: 'register through the RACGP GP ALS2 page' });
    }
  }

  /* ================= SingHealth SIMS (Academia, SGH campus, Singapore): further course pages ================= */
  {
    const B = 'https://www.singhealthacademy.edu.sg/sims/events-programmes/academia/', VENUE = 'Academia, 20 College Road, Singapore 169856 (SGH campus)';
    const PROV = 'SingHealth Duke-NUS Institute for Medical Simulation (SIMS), SingHealth Academy';
    const C = [
      ['Singhealth-Pleural-Disease-and-Thoracic-Ultrasound-Workshop.html', 'sims-pleural-disease-thoracic-ultrasound-workshop', 'SingHealth Pleural Disease and Thoracic Ultrasound Workshop, SingHealth SIMS', '2.5 days',
        'Practitioners with an interest in pleural and respiratory medicine, including physicians, trainees, residents, nurses and allied health professionals',
        [['2027-01-29', '2027-01-31', '29 - 31 January 2027 (Friday - Sunday)']], { n: 980, quote: 'Full Workshop | SGD 980 | SGD 1400', note: 'full workshop, early bird (normal SGD 1,400; lectures only SGD 250/360)' }, '2nd SingHealth Pleural Disease and Thoracic Ultrasound Workshop',
        'A 2.5-day workshop in pleural medicine: lectures and case discussions with small-group hands-on thoracic ultrasound and pleural procedures (thoracoscopy, indwelling pleural catheter insertion, image-guided pleural biopsy), taught by respiratory, radiology, cardiothoracic and oncology faculty; for physicians, trainees and residents in respiratory, general, emergency and critical care medicine, thoracic surgery and oncology, and for nurses and allied health staff.'],
      ['basic-surgical-skills.html', 'sims-basic-surgical-skills-workshop', 'Basic Surgical Skills Workshop, SingHealth SIMS', 'half day (after e-learning)',
        'House Officers, Residents, Medical Officers Clinicians who seek to equip themselves with good basic surgical techniques.',
        [['2027-02-27', '2027-02-27', '27 February & 21 August 2027'], ['2027-08-21', '2027-08-21', '27 February & 21 August 2027']], { n: 463.25, quote: 'Public: S$463.25', note: 'public fee incl. GST (SingHealth staff S$114.45)' }, 'Basic Surgical Skills Workshop',
        'SingHealth\'s basic surgical skills workshop (running since 2009): pre-course e-learning, then demonstrations and hands-on practice of basic surgical techniques on synthetic models, pork tissue and laparoscopic simulators, taught by surgeons; recommended for surgical residents (general surgery, orthopaedics, ENT, O&G, hand, plastic surgery and urology), house officers and medical officers. SingHealth surgical trainees have priority. Not the RCS England intercollegiate BSS course.']
    ];
    for (const [pg, id, name, len, aud, runs, fee, title, notes] of C) {
      const u = B + pg; if (!need(u)) continue;
      for (const [start, end, dq] of runs)
        sess({ id: slug(id, start), courseId: id, provider: PROV, city: 'Singapore', region: 'SG', country: 'SG', venue: VENUE, start, end, languages: ['English'],
          priceFrom: fee.n, currency: 'SGD', priceNote: fee.note, src: u, quote: [title, dq, fee.quote].join(' | '),
          sourceKind: 'SingHealth SIMS course page (audience, dates, fee, venue)', bookingUrlNote: 'registration through the course page' });
      if (used(id)) course({ id, name, providers: [{ name: PROV, url: 'https://www.singhealthacademy.edu.sg/sims/events-programmes/academia.html', verified: true }], countries: ['SG'], typicalLength: len,
        formatEvidence: { sourceUrl: u, quote: aud }, relatedCourses: [], notes: notes + ' Dates, fee and venue from the course\'s SIMS page.' });
    }
  }

  /* ================= Academy of Sciences (AOS), Saudi Arabia: doctors' skills courses (see courses20-aos.js) ================= */
  {
    const aos = require('./courses20-aos'), PROV = 'Academy of Sciences (AOS), Saudi Arabia';
    /* page, course id, name, length, audience quote pieces, required accreditation, notes */
    const C = [
      [194, 'aos-basic-operative-surgical-course', 'Basic Operative Surgical Course (BOS-c), Academy of Sciences (Saudi Arabia)', '2 days', ['Target Audience:', 'Emergency physicians', 'Residents of all specialties'], null,
        'A two-day hands-on course in basic surgical techniques (instruments, knots, suturing, wound and skin procedures) taught by senior surgeons; for emergency physicians, residents of all specialties, obstetrics and gynaecology, interns and other health practitioners.'],
      [253, 'aos-atom', 'Advanced Trauma Operative Management (ATOM), Academy of Sciences (Saudi Arabia)', '1 day', ['The Advanced Trauma Operative Management (ATOM), the course is designed for', 'surgeons to increase their surgical competency and confidence when operating on'], 'American College of Surgeons',
        'The American College of Surgeons\' ATOM course: lectures and an animal lab in which each surgeon identifies and manages 12 penetrating thoracic and abdominal injuries with a 1:1 instructor ratio; for senior surgical residents, registrars, trauma fellows and general and subspecialty surgeons.'],
      [348, 'aos-pocus', 'Point of Care Ultrasound (POCUS) Course, Academy of Sciences (Saudi Arabia)', '2 days', ['Target Audience:', 'Emergency Physicians', 'General Practitioners', 'General Surgeons', 'Anesthesiologists'], null,
        'A two-day point-of-care ultrasound course (8 am to 5:30 pm) for emergency physicians, general practitioners, general surgeons, anaesthesiologists and residents.'],
      [85, 'aos-basic-suturing-knotting', 'Basic Suturing and Knotting Course, Academy of Sciences (Saudi Arabia)', '1 day', ['Target Audience', 'Medical Students', 'Interns', 'Residents'], null,
        'A one-day workshop in basic knotting and suturing taught by board-certified surgeons; for interns and residents (also medical students, dentists and nurses).'],
      [507, 'aos-sha-nrp', 'Neonatal Resuscitation Program (SHA NRP), Saudi Heart Association, at the Academy of Sciences (Saudi Arabia)', '1 day', ['is intended to all healthcare professionals who are involved in the care of critically or seriously ill neonates including neonatologists'], null,
        'The Saudi Heart Association\'s neonatal resuscitation provider course (four modules) for professionals who care for critically ill newborns, including neonatologists, paramedics, respiratory therapists and nurses.']
    ];
    for (const [n, id, name, len, aud, accReq, notes] of C) {
      const u = `https://www.aos-ksa.com/en/course/${n}`; if (!need(u)) continue;
      const L = lines(u), M = aos.meta(L);
      if (M.attendance !== 'On-Site Courses' || (accReq && !M.accredited.includes(accReq))) { warn(`aos ${n}: not an on-site course${accReq ? ' accredited by ' + accReq : ''}`); continue; }
      for (const r of aos.rows(L)) {
        if (!r.city || r.hybrid) { warn(`aos ${n}: city not named or online part: ${r.cell}`); continue; }
        sess({ id: slug(id, r.city, r.start), courseId: id, provider: PROV, city: r.city, region: 'SA', country: 'SA', venueNote: 'the page names the city; the venue is sent to participants the day before',
          start: r.start, end: r.end, languages: ['English'], src: u, quote: [M.title, r.quote].join(' | '), sourceKind: 'Academy of Sciences (AOS) course page (accreditation, audience, available dates and city)',
          sourceRef: `aos:${n}:${r.start}:${r.city}`, bookingUrlNote: 'book on the AOS course page' });
      }
      if (used(id)) course({ id, name, ...(accReq ? { certifyingBody: accReq } : {}), providers: [{ name: PROV, url: u, verified: true }], countries: ['SA'], typicalLength: len,
        formatEvidence: { sourceUrl: u, quote: aud.join(' | ') }, relatedCourses: [],
        notes: notes + ` Accredited by ${M.accredited.join(' and ') || 'the Academy of Sciences'} (as the page states). Dates and city from the course page; the page's prices are not given because it prints no currency.` });
    }
  }

  return { courses, sessions };
};
