'use strict';
/* Courses wave 13 (29 Nov 2026): the hand-read rows for tools/courses/x10/courses13-build.js.
   ({ lines, pageText, has, html, today, warn }) => { courses, sessions }
   Every date below is read from the provider's own course page or course listing (never a site root, never an aggregator).
   The build checks each quote against the cached page text and drops any row whose quote is not there. Fees only where the
   page states them; CPD is always "check provider". A session already held in data/courses/sessions.json from another source
   (same course, start and city) is not repeated. Online-only events, exam preparation, ceremonies, trainer courses and events
   for a hospital's own staff only are left out. */
const fs = require('node:fs'), path = require('node:path');
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const mon = s => MON[String(s).slice(0, 3).toLowerCase()];
const slug = (...p) => p.filter(Boolean).join('-').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const SUP = { 'ˢ': 's', 'ᵗ': 't', 'ʰ': 'h', 'ⁿ': 'n', 'ᵈ': 'd', 'ʳ': 'r' };
const plain = s => String(s).replace(/[ˢᵗʰⁿᵈʳ]/g, c => SUP[c]);
/* "11–12 January 2027", "4 May 2027", "3–18 March 2027", "14 April–8 June 2027" -> [start, end] */
function range(s) {
  s = plain(s).replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/[–—]/g, '-').trim();
  let m;
  if ((m = s.match(/^(\d{1,2}) (\w+) (20\d\d)$/))) { const d = iso(m[3], mon(m[2]), m[1]); return [d, d]; }
  if ((m = s.match(/^(\d{1,2}) ?- ?(\d{1,2}) (\w+) (20\d\d)$/))) return [iso(m[4], mon(m[3]), m[1]), iso(m[4], mon(m[3]), m[2])];
  if ((m = s.match(/^(\d{1,2}) (\w+) ?- ?(\d{1,2}) (\w+) (20\d\d)$/))) return [iso(m[5], mon(m[2]), m[1]), iso(m[5], mon(m[4]), m[3])];
  return null;
}

module.exports = ({ lines, has, warn }) => {
  const courses = [], sessions = [];
  const ROOT = path.join(__dirname, '..', '..', '..');
  const held = new Set();
  for (const s of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/courses/sessions.json'), 'utf8')).sessions) {
    if (s.fromSource === 'courses13') continue;
    held.add([s.courseId, s.start, String(s.city).toLowerCase()].join('|'));
  }
  /* course ids another source owns (tools/merge-courses.js refuses this source's sessions on them unless --allow-shared) */
  const SD = path.join(ROOT, 'data/courses/sources'), owned = new Set();
  for (const f of fs.readdirSync(SD)) if (/\.catalogue\.json$/.test(f) && f !== 'courses13.catalogue.json')
    for (const c of JSON.parse(fs.readFileSync(path.join(SD, f), 'utf8')).courses || []) owned.add(c.id);
  const ids = new Set();
  const sess = (o) => {
    if (owned.has(o.courseId)) { warn(`course owned by another source, left out: ${o.courseId} ${o.start} ${o.city}`); return; }
    if (o.end < o.start) { warn(`${o.id}: end before start`); return; }
    if (held.has([o.courseId, o.start, String(o.city).toLowerCase()].join('|'))) { warn(`held already: ${o.courseId} ${o.start} ${o.city}`); return; }
    let id = o.id, n = 2; while (ids.has(id)) id = `${o.id}-${n++}`; ids.add(id);
    sessions.push({
      id, courseId: o.courseId, variant: o.variant || 'full', provider: o.provider, city: o.city, region: o.region, country: o.country,
      venue: o.venue || null, ...(o.venueNote ? { venueNote: o.venueNote } : {}), start: o.start, end: o.end || o.start, endInferred: !!o.endInferred,
      ...(o.endNote ? { endNote: o.endNote } : {}),
      priceFrom: o.priceFrom || null, currency: o.priceFrom ? o.currency : null, ...(o.priceFrom && o.priceNote ? { priceNote: o.priceNote } : {}),
      seatsStatus: o.seatsStatus || null, ...(o.availabilityText ? { availabilityText: o.availabilityText } : {}),
      bookingUrl: o.bookingUrl || o.src, sourceUrl: o.src, datesQuote: o.quote, sourceKind: o.sourceKind,
      ...(o.sessionNote ? { sessionNote: o.sessionNote } : {})
    });
  };
  const course = (o) => courses.push({ cpdHours: 0, verified: true, cpdNote: 'check provider', ...o });
  const need = u => { if (!has(u)) { warn('not cached ' + u); return false; } return true; };

  /* ================= RCPSG, Glasgow: education listing (rcpsg.ac.uk/education, sorted soonest, 9 pages) ================= */
  {
    const P = 'Royal College of Physicians and Surgeons of Glasgow (RCPSG)';
    const pages = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => i === 1 ? 'https://rcpsg.ac.uk/events' : `https://rcpsg.ac.uk/education?&sort=earliest&page=${i}`);
    const T = [ /* title on the listing -> course id (null: course id is a held catalogue id) */
      [/^Basic Laparoscopic Skills Course$/, 'rcpsg-basic-laparoscopic-skills'],
      [/^Care of the Critically Ill Surgical Patient \(CCrISP\)$/, 'ccrisp'],
      [/^Basic Surgical Skills Course$/, 'bss'],
      [/^Head and Neck Dissection Course$/, 'rcpsg-head-neck-dissection'],
      [/^Principles of Casting for Orthopaedic Trainees Course$/, 'rcpsg-casting-orthopaedic-trainees'],
      [/^Basic Orthopaedic Procedural Skills Course$/, 'rcpsg-basic-orthopaedic-procedural-skills'],
      [/^GI Anastomosis Techniques Course$/, 'rcpsg-gi-anastomosis'],
      [/^Vascular Anastomosis Techniques Course$/, 'rcpsg-vascular-anastomosis'],
      [/^Basic Surgery Cadaver Skills \(BaSICS\)$/, 'rcpsg-basics-cadaver'],
      [/^Advanced Surgery Cadaver Skills \(ASiCS\)$/, 'rcpsg-asics-cadaver'],
      [/^IMPACT$/, 'impact-acute-medicine'],
      [/^Procedural Skills for Medical Trainees$/, 'rcpsg-procedural-skills-medical-trainees'],
      [/^Advanced Ear Surgery Dissection Course$/, 'rcpsg-advanced-ear-dissection']
    ];
    const seen = new Set();
    for (const u of pages) {
      if (!need(u)) continue;
      const L = lines(u);
      for (let i = 4; i < L.length; i++) {
        if (L[i] !== 'Find out more') continue;
        const title = L[i - 4], blurb = L[i - 3], date = L[i - 2], venue = L[i - 1];
        const t = T.find(([re]) => re.test(title)); if (!t) continue;
        if (/^Online$/i.test(venue)) continue;
        const r = range(date); if (!r) { warn('rcpsg: date not parsed ' + date); continue; }
        const k = title + date; if (seen.has(k)) continue; seen.add(k);
        const cas = /Clinical Anatomy Skills Centre/i.test(venue);
        sess({ id: slug(t[1], 'glasgow', r[0], 'rcpsg'), courseId: t[1], provider: P, city: 'Glasgow', region: 'UK', country: 'GB',
          venue: cas ? venue + ' (University of Glasgow)' : '232–242 St Vincent Street, Glasgow (RCPSG)', venueNote: cas ? undefined : 'listing names the College; address from the page footer',
          start: r[0], end: r[1], src: u, bookingUrl: 'https://rcpsg.ac.uk/education', quote: `${title} | ${blurb.slice(0, 80)} | ${date} | ${venue}`,
          sourceKind: 'RCPSG education listing (course, date and venue)' });
      }
    }
    const R = 'https://rcpsg.ac.uk/education';
    const pc = (id, name, notes, len) => course({ id, name, providers: [{ name: P, url: R, verified: true }], countries: ['GB'], typicalLength: len, notes });
    pc('rcpsg-basic-laparoscopic-skills', 'Basic Laparoscopic Skills Course (RCPSG)', 'One-day course for junior doctors around core trainee 1 with an interest in general surgery, paediatric surgery, urology and gynaecology (RCPSG listing).', '1 day');
    pc('rcpsg-head-neck-dissection', 'Head and Neck Dissection Course (RCPSG, Clinical Anatomy Skills Centre)', 'Cadaveric head and neck dissection course at the University of Glasgow Clinical Anatomy Skills Centre.', '2 days');
    pc('rcpsg-casting-orthopaedic-trainees', 'Principles of Casting for Orthopaedic Trainees (RCPSG)', 'Practical casting course for orthopaedic trainees.', '1 day');
    pc('rcpsg-basic-orthopaedic-procedural-skills', 'Basic Orthopaedic Procedural Skills Course (RCPSG)', 'Hands-on course in basic orthopaedic procedures.', '1 day');
    pc('rcpsg-gi-anastomosis', 'GI Anastomosis Techniques Course (RCPSG)', 'One-day techniques course on the theory and practice of GI anastomosis.', '1 day');
    pc('rcpsg-vascular-anastomosis', 'Vascular Anastomosis Techniques Course (RCPSG)', 'One-day techniques course on the theory and practice of vascular anastomosis.', '1 day');
    pc('rcpsg-basics-cadaver', 'Basic Surgery Cadaver Skills (BaSICS), RCPSG', 'Cadaveric course for CT1/ST2 trainees covering ISCP curriculum areas needed for entry to ST3; a Basic Surgical Skills course comes first.', '2 days');
    pc('rcpsg-asics-cadaver', 'Advanced Surgery Cadaver Skills (ASiCS), RCPSG', 'Advanced cadaveric surgical skills course at the Clinical Anatomy Skills Centre, University of Glasgow.', '2 days');
    pc('impact-acute-medicine', 'IMPACT (Ill Medical Patients\' Acute Care and Treatment)', 'Two-day course on the principles and practice of acute medical care (RCPSG listing).', '2 days');
    pc('rcpsg-procedural-skills-medical-trainees', 'Procedural Skills for Medical Trainees (RCPSG)', 'Practical procedures day for internal medicine trainees.', '1 day');
    pc('rcpsg-advanced-ear-dissection', 'Advanced Ear Surgery Dissection Course (RCPSG)', 'Temporal bone and ear surgery dissection course at the Clinical Anatomy Skills Centre, Glasgow.', '2 days');
  }

  /* ================= RCGP minor surgery skills (rcgp.org.uk/learning-resources/courses-and-events/minor-surgery) ================= */
  {
    const B = 'https://www.rcgp.org.uk/learning-resources/courses-and-events/minor-surgery';
    let any = false;
    for (const u of [B, B + '?page=2']) {
      if (!need(u)) continue;
      const L = lines(u);
      for (let i = 0; i < L.length - 3; i++) {
        const m = L[i].match(/^Minor Surgery Skills \| Entry Level \(includes DOPS\) \| (.+)$/);
        if (!m || L[i + 2] !== 'Date') continue;
        const dm = L[i + 3].match(/^(\d{2}) (\w+) (20\d\d)$/); if (!dm) continue;
        const start = iso(dm[3], mon(dm[2]), dm[1]), full = L.slice(i + 4, i + 12).some(x => x === 'Sold out') && L[i + 8] === '0';
        const places = L[i + 6] === 'Places left' ? +L[i + 7] : null;
        any = true;
        sess({ id: slug('rcgp-minor-surgery-entry', m[1], start), courseId: 'rcgp-minor-surgery-entry', provider: 'Royal College of General Practitioners (RCGP)',
          city: m[1], region: 'UK', country: 'GB', venueNote: 'the listing names the city, not the venue', start, end: addDays(start, 1), endInferred: true,
          endNote: 'end = start + 1: the listing says "This two day beginners course"', seatsStatus: places === 0 ? 'full' : places > 0 ? 'open' : null,
          src: u, quote: `${L[i]} | This two day beginners course | Date | ${L[i + 3]}`, sourceKind: 'RCGP minor surgery course listing' });
      }
    }
    if (any) course({ id: 'rcgp-minor-surgery-entry', name: 'RCGP Minor Surgery Skills: Entry Level (includes DOPS)',
      providers: [{ name: 'Royal College of General Practitioners (RCGP)', url: B, verified: true }], countries: ['GB'], typicalLength: '2 days',
      formatEvidence: { sourceUrl: B, quote: 'This two day beginners course is a mixture of theoretical and practical sessions and is intended for all GPs who wish to carry out Minor Surgery in their practices.' },
      notes: 'Two-day hands-on minor surgery course for GPs on models and simulated tissue, with the Direct Observation of Procedural Skills (DOPS) assessment. The RCGP\'s joint injection and refresher days are not included: the listing gives no length for them.' });
  }

  /* ================= BASIC collaboration registration list (aic.cuhk.edu.hk/basic/registration.php) ================= */
  {
    const u = 'https://www.aic.cuhk.edu.hk/basic/registration.php';
    const W = { /* runner text on the list -> place */
      'Hong Kong, Provider course (2 days)': { city: 'Hong Kong', region: 'HK', country: 'HK', provider: 'BASIC collaboration, Hong Kong (CUHK)', venueNote: 'the list names Hong Kong, not the venue' },
      'Changi Simulation Institute, Changi General Hospital': { city: 'Singapore', region: 'SG', country: 'SG', provider: 'Changi Simulation Institute, Changi General Hospital', venue: 'Changi Simulation Institute, Changi General Hospital' },
      'Newcastle ,Calvary Mater Newcastle, NSW': { city: 'Newcastle', region: 'NSW', country: 'AU', provider: 'Calvary Mater Newcastle', venue: 'Calvary Mater Newcastle' },
      "St Vincent's Hospital Melbourne": { city: 'Melbourne', region: 'VIC', country: 'AU', provider: "St Vincent's Hospital Melbourne", venue: "St Vincent's Hospital Melbourne" },
      'Mater Hospital Brisbane': { city: 'Brisbane', region: 'QLD', country: 'AU', provider: 'Mater Hospital Brisbane', venue: 'Mater Hospital Brisbane' },
      'Bunbury Regional Hospital, WA': { city: 'Bunbury', region: 'WA', country: 'AU', provider: 'Bunbury Regional Hospital', venue: 'Bunbury Regional Hospital' }
    };
    if (need(u)) for (const l of lines(u)) {
      const m = l.match(/^(.+?)\s*, (\d\d)\/(\d\d)\/(20\d\d) - (\d\d)\/(\d\d)\/(20\d\d)$/); if (!m) continue;
      const w = W[m[1].trim()]; if (!w) continue;
      const start = iso(m[4], m[3], m[2]), end = iso(m[7], m[6], m[5]);
      sess({ id: slug('basic-icu', w.country === 'AU' ? w.region : w.country, w.city, start), courseId: 'basic-icu', ...w, start, end, src: u, quote: l,
        sourceKind: 'BASIC collaboration course registration list (the course owner\'s list of course runners)' });
    }
  }

  /* ================= UHCW Coventry: anaesthetics courses and anaesthetic simulation courses ================= */
  {
    const P = 'University Hospitals Coventry and Warwickshire NHS Trust (UHCW)';
    const pages = ['https://uhmeded.uhcw.nhs.uk/Courses/Anaesthetics', 'https://uhmeded.uhcw.nhs.uk/Simulation/Sim-Courses/Anaesthetic-Simulation-Courses'];
    const T = [
      [/^Airway Management for Anaesthetists$/, 'uhcw-airway-management-anaesthetists', 'Airway Management for Anaesthetists (UHCW Coventry)', 'Ten 30-minute hands-on airway workshops for anaesthetists, maximum four candidates each.', '1 day'],
      [/^Coventry Adult Transfer$/, 'uhcw-adult-transfer', 'Coventry Adult Transfer course (UHCW)', 'Course on the safe transfer of critically ill adults.', '1 day'],
      [/^Coventry Bronchoscopy Course$/, 'uhcw-bronchoscopy', 'Coventry Bronchoscopy Course (UHCW)', 'Indications and complications of bronchoscopy, with hands-on practice.', '1 day'],
      [/^Coventry Neurosim Course$|^MDT Approach to Neuro Emergencies$/, 'uhcw-neurosim', 'Coventry Neurosim: MDT Approach to Neuro Emergencies (UHCW)', 'Full-day course of lectures, practical stations and high-fidelity simulation on managing neurosurgical patients.', '1 day'],
      [/^Coventry Perioperative & Intensive Care Ultrasound$/, 'uhcw-periop-icu-ultrasound', 'Coventry Perioperative & Intensive Care Ultrasound (UHCW)', 'Introduction to point-of-care ultrasound topics for perioperative and intensive care doctors.', '1 day'],
      [/^Human Factors & Patient Safety in Airway Management( Course)?$/, 'uhcw-human-factors-airway', 'Human Factors & Patient Safety in Airway Management (SMART, UHCW)', 'One-day simulation course on human factors in airway management.', '1 day'],
      [/^PEA - Paediatric Emergencies in Anaesthesia$/, 'uhcw-paediatric-emergencies-anaesthesia', 'PEA: Paediatric Emergencies in Anaesthesia (UHCW simulation)', 'Simulation course on common and rare emergencies in paediatric anaesthesia.', '1 day']
    ];
    const used = new Set(), seen = new Set();
    for (const u of pages) {
      if (!need(u)) continue;
      const L = lines(u);
      for (let i = 0; i < L.length; i++) {
        if (L[i] !== 'Book now') continue;
        let j = i - 1; const date = L[j];
        let k = j - 1; while (k > i - 6 && !/Clinical Sciences Building|Clinical Skills Lab/.test(L[k])) k--;
        if (!/Clinical Sciences Building/.test(L[k])) continue;
        const venue = L[k];
        let title = null, tIdx;
        for (let q = k - 1; q >= k - 3; q--) if (T.some(([re]) => re.test(L[q]))) { title = L[q]; tIdx = q; break; }
        if (!title) continue;
        const t = T.find(([re]) => re.test(title));
        const price = (L[i + 1] || '').match(/^£(\d+)$/);
        const ds = plain(date).replace(/(\d)(st|nd|rd|th)\b/g, '$1');
        const parts = ds.split(/ (?:and|or) /);
        let yr = (ds.match(/(20\d\d)$/) || [])[1]; if (!yr) continue;
        for (const p0 of parts) {
          const p = /20\d\d$/.test(p0) ? p0 : p0 + ' ' + yr;
          const r = range(p); if (!r) continue;
          const key = t[1] + r[0]; if (seen.has(key)) continue; seen.add(key); used.add(t[1]);
          sess({ id: slug(t[1], 'coventry', r[0]), courseId: t[1], provider: P, city: 'Coventry', region: 'UK', country: 'GB',
            venue: 'Clinical Sciences Building, University Hospital Coventry', start: r[0], end: r[1],
            priceFrom: price ? +price[1] : null, currency: 'GBP', priceNote: price ? `listing price "${L[i + 1]}"` : undefined,
            src: u, quote: `${title} | ${venue} | ${date}`, sourceKind: 'UHCW medical education course listing' });
        }
      }
    }
    for (const t of T) if (used.has(t[1])) course({ id: t[1], name: t[2], providers: [{ name: P, url: pages[0], verified: true }], countries: ['GB'], typicalLength: t[4], notes: t[3] });
  }

  /* ================= Royal College of Ophthalmologists courses calendar ================= */
  {
    const u = 'https://www.rcophth.ac.uk/events-courses/', P = 'The Royal College of Ophthalmologists (RCOphth)';
    const T = [
      [/^Minimally Invasive Glaucoma Surgery \(MIGS\)$/, 'rcophth-migs', 'Minimally Invasive Glaucoma Surgery (MIGS) skills course (RCOphth)', 'Hands-on MIGS training with a range of devices, led by UK glaucoma surgeons.'],
      [/^Human Factors in Action: simulation-based training for cataract surgery complication management$/, 'rcophth-cataract-complications-simulation', 'Human Factors in Action: cataract surgery complication simulation (RCOphth)', 'Simulation course on technical and human-factors skills in managing cataract surgery complications.'],
      [/^Glaucoma simulated surgery skills$/, 'rcophth-glaucoma-simulated-surgery', 'Glaucoma simulated surgery skills: trabeculectomy (RCOphth)', 'One-day trabeculectomy simulation course (Moorfields Safe Surgery technique, scleral flap, sclerostomy, suturing).'],
      [/^Manual Small Incision Cataract Surgery$/, 'rcophth-msics', 'Manual Small Incision Cataract Surgery simulation course (RCOphth)', 'One-day blended simulation course in manual small-incision cataract surgery for OST3+, SAS doctors and consultants.']
    ];
    const used = new Set();
    if (need(u)) {
      const L = lines(u);
      for (let i = 0; i < L.length; i++) {
        const t = T.find(([re]) => re.test(L[i])); if (!t) continue;
        let d = i - 1; while (d > i - 3 && !/^\d{1,2} \w+ 20\d\d$/.test(L[d])) d--;
        const r = range(L[d] || ''); if (!r) continue;
        let c = i + 1; while (c < i + 7 && !/^\d{1,2}:\d\d [ap]m$/.test(L[c])) c++;
        const city = L[c - 1]; if (!/^(London|Birmingham|Edinburgh|York|Manchester|Glasgow|Leeds|Bristol)$/.test(city)) continue;
        used.add(t[1]);
        sess({ id: slug(t[1], city, r[0]), courseId: t[1], provider: P, city, region: 'UK', country: 'GB', venueNote: 'the calendar names the city, not the venue',
          start: r[0], end: r[1], src: u, quote: `${L[d]} | ${L[i]} | ${city}`, sourceKind: 'RCOphth courses and events calendar' });
      }
    }
    for (const t of T) if (used.has(t[1])) course({ id: t[1], name: t[2], providers: [{ name: P, url: u, verified: true }], countries: ['GB'], typicalLength: '1 day', notes: t[3] });
  }

  /* ================= Maidstone and Tunbridge Wells NHS Trust simulation courses ================= */
  {
    const u = 'https://me.mtw.nhs.uk/programmes/simulation/courses/', P = 'Maidstone and Tunbridge Wells NHS Trust (simulation team)';
    const T = [
      [/^HEAT$/, 'mtw-heat', 'HEAT: High-Fidelity Emergency Airway Training (Maidstone and Tunbridge Wells)', 'High-fidelity simulation day on emergency airway management.'],
      [/^Trauma Day$/, 'mtw-trauma-simulation', 'Trauma Simulation Day (Maidstone and Tunbridge Wells)', 'Simulation day on trauma management.'],
      [/^Transfer Day$/, 'mtw-transfer-simulation', 'Transfer Simulation Day (Maidstone and Tunbridge Wells)', 'Simulation day on the transfer of critically ill patients.'],
      [/^Neonatal Simulation$/, 'mtw-neonatal-simulation', 'Neonatal Simulation (Maidstone and Tunbridge Wells)', 'Neonatal emergency simulation training.']
    ];
    const used = new Set();
    if (need(u)) for (const l of lines(u)) {
      const m = l.match(/^(\d{1,2} \w+ 20\d\d) – (.+?) – (Tunbridge Wells Hospital|Maidstone Hospital)$/); if (!m) continue;
      const t = T.find(([re]) => re.test(m[2])); if (!t) continue;
      const r = range(m[1]); if (!r) continue;
      const tw = /Tunbridge/.test(m[3]);
      used.add(t[1]);
      sess({ id: slug(t[1], tw ? 'tunbridge-wells' : 'maidstone', r[0]), courseId: t[1], provider: P, city: tw ? 'Tunbridge Wells' : 'Maidstone', region: 'UK', country: 'GB',
        venue: tw ? 'Tunbridge Wells Hospital, Pembury' : 'Maidstone Hospital', start: r[0], end: r[1], src: u, quote: l,
        sourceKind: 'MTW medical education simulation course list', sessionNote: 'run for the Kent, Surrey and Sussex training region; check eligibility with the simulation team' });
    }
    for (const t of T) if (used.has(t[1])) course({ id: t[1], name: t[2], providers: [{ name: P, url: u, verified: true }], countries: ['GB'], typicalLength: '1 day', notes: t[3] });
  }

  /* ================= Great Ormond Street Hospital Clinical Simulation Centre ================= */
  {
    const B = 'https://www.gosh.nhs.uk/learning/gosh-learning-academy/education-and-training/clinical-simulation-centre/clinical-simulation-centre-courses-and-events/';
    const P = 'Great Ormond Street Hospital Clinical Simulation Centre';
    const T = [
      [/^Managing Emergencies in Paediatric Anaesthesia for Trainees$/, 'mepa', 'MEPA: Managing Emergencies in Paediatric Anaesthesia (for trainees)', 'One-day simulation course on paediatric anaesthesia emergencies, designed by paediatric anaesthetists internationally.'],
      [/^Neonatal Airway Training Course/, 'gosh-neonatal-airway', 'Neonatal Airway Training Course (GOSH)', 'One-day RCoA CPD-approved course on managing artificial neonatal airways.'],
      [/^Emergencies in General Paediatrics$/, 'gosh-emergencies-general-paediatrics', 'Emergencies in General Paediatrics (GOSH simulation)', 'Immersive simulation course on common paediatric emergencies and their human factors.'],
      [/^CATS Stabilisation and Transport Course \(CAST\) Course$/, 'cats-cast', 'CAST: CATS Stabilisation and Transport Course', 'Resuscitation and stabilisation of the critically ill child, with five high-fidelity simulations (CATS / GOSH).'],
      [/^Paediatric Intensive Care Airway Course$/, 'gosh-picu-airway', 'Paediatric Intensive Care Airway Course (GOSH)', 'Course on difficult airway management in paediatric intensive care.']
    ];
    const used = new Set();
    for (const u of [B, B + '?page=2']) {
      if (!need(u)) continue;
      const L = lines(u);
      for (let i = 0; i < L.length - 5; i++) {
        const t = T.find(([re]) => re.test(L[i])); if (!t) continue;
        const a = L[i + 1].match(/^(\d{1,2}) (\w{3}) (20\d\d)$/), b = (L[i + 4] || '').match(/^(\d{1,2}) (\w{3}) (20\d\d) /);
        if (!a || !b || L[i + 3] !== 'to') continue;
        const start = iso(a[3], mon(a[2]), a[1]), end = iso(b[3], mon(b[2]), b[1]);
        used.add(t[1]);
        sess({ id: slug(t[1], 'london', start), courseId: t[1], provider: P, city: 'London', region: 'UK', country: 'GB', venue: 'Great Ormond Street Hospital, London WC1N 3JH',
          start, end, src: u, quote: `${L[i]} | ${L[i + 1]} | ${L[i + 4]}`, sourceKind: 'GOSH Clinical Simulation Centre courses and events list' });
      }
    }
    for (const t of T) if (used.has(t[1])) course({ id: t[1], name: t[2], providers: [{ name: P, url: B, verified: true }], countries: ['GB'], typicalLength: '1 day', notes: t[3] });
  }

  /* ================= Cambridge Postgraduate Medical Centre (Addenbrooke's) course list ================= */
  {
    const pages = [1, 2, 3, 4, 5, 6].map(i => i === 1 ? 'https://cam-pgmc.ac.uk/courses' : `https://cam-pgmc.ac.uk/courses?page=${i}`);
    const P = 'Cambridge Postgraduate Medical Centre (Cambridge University Hospitals)';
    const T = [
      [/^Cambridge Emergency Urology Course/, 'cam-emergency-urology', 'Cambridge Emergency Urology Course', 'One-day emergency urology course at the Clinical School, Addenbrooke\'s.'],
      [/^Simulation: SAVE \(Simulator Airway Ventilation Emergency Course\)/, 'cam-save', 'SAVE: Simulator Airway Ventilation Emergency course (Cambridge)', 'Simulation course on airway and ventilation emergencies.'],
      [/^ALERT \d/, 'alert-course', 'ALERT (Acute Life-threatening Events Recognition and Treatment)', 'One-day course on recognising and treating the acutely deteriorating adult.'],
      [/^Simulation: COMETS/, 'cam-comets', 'COMETS simulation course (Cambridge)', 'Simulation course run by the Cambridge simulation centre.'],
      [/^Simulation: Neonatal MAGIC/, 'cam-neonatal-magic', 'Neonatal MAGIC: Managing Ill Children simulation (Cambridge)', 'Neonatal emergency simulation day.'],
      [/^Simulation: Paediatric MAGIC/, 'cam-paediatric-magic', 'Paediatric MAGIC: Managing Ill Children simulation (Cambridge)', 'Paediatric emergency simulation day.'],
      [/^Care of the Critically ill Surgical Patient \( CCrISP \)/, 'ccrisp', null],
      [/^Basic Surgical Skills \(BSS\)/, 'bss', null],
      [/^Cambridge University Hospitals Masterclass in Anastomosis/, 'cam-anastomosis-masterclass', 'Masterclass in Anastomosis (Cambridge Surgical Training Centre)', 'Multi-day anastomosis masterclass at the Cambridge Surgical Training Centre.'],
      [/^Advanced Life Support \(ALS\) - /, 'rcuk-als', null]
    ];
    const used = new Set();
    for (const u of pages) {
      if (!need(u)) continue;
      const L = lines(u);
      for (let i = 1; i < L.length - 3; i++) {
        const t = T.find(([re]) => re.test(L[i])); if (!t) continue;
        if (/ONLY|only\)/.test(L[i])) continue;
        const st = L[i - 1]; if (!/^(Places Available|Course Full)$/.test(st)) continue;
        const ds = L[i + 1].replace(/(\d)(st|nd|rd|th)\b/g, '$1');
        let m, start, end;
        if ((m = ds.match(/^\w{3} (\d{1,2}) (\w{3}) - \w{3} (\d{1,2}) (\w{3}) (20\d\d)$/))) { start = iso(m[5], mon(m[2]), m[1]); end = iso(m[5], mon(m[4]), m[3]); }
        else if ((m = ds.match(/^\w{3} (\d{1,2}) (\w{3}) (20\d\d)$/))) { start = end = iso(m[3], mon(m[2]), m[1]); }
        else continue;
        const venue = L[i + 2];
        const price = (L[i + 3] || '').match(/^£([\d,]+)\.00$/);
        used.add(t[1]);
        sess({ id: slug(t[1], 'cambridge', start, 'cpgmc'), courseId: t[1], provider: P, city: /Huntingdon/.test(venue) ? 'Huntingdon' : 'Cambridge', region: 'UK', country: 'GB',
          venue, start, end, seatsStatus: st === 'Course Full' ? 'full' : 'open', priceFrom: price && +price[1].replace(/,/g, '') > 0 ? +price[1].replace(/,/g, '') : null, currency: 'GBP',
          priceNote: price ? `listing price "${L[i + 3]}"` : undefined, src: u, quote: `${st} | ${L[i]} | ${L[i + 1]} | ${venue}`, sourceKind: 'Cambridge PGMC course list' });
      }
    }
    for (const t of T) if (t[2] && used.has(t[1])) course({ id: t[1], name: t[2], providers: [{ name: P, url: pages[0], verified: true }], countries: ['GB'], typicalLength: t[1] === 'cam-anastomosis-masterclass' ? '4 days' : '1 day', notes: t[3] });
  }

  /* ================= Royal United Hospitals Bath: resuscitation and trauma course dates (ruh.nhs.uk) ================= */
  {
    const u = 'https://ruh.nhs.uk/careers/training/ALS_course.asp', P = 'Royal United Hospitals Bath NHS Foundation Trust';
    const T = { APLS: ['apls', 'full'], ATLS: ['atls', 'full'], NLS: ['rcuk-nls', 'full'], 'e-ALS': ['rcuk-als', 'e-als'] };
    if (need(u)) {
      const L = lines(u), a = L.indexOf('External Cost');
      for (let i = a + 1; i < L.length - 1; i++) {
        const t = T[L[i]]; if (!t) continue;
        const d = L[i + 1]; let m, start, end;
        if ((m = d.match(/^(\d\d)-(\w{3})-(\d\d)$/))) start = end = iso('20' + m[3], mon(m[2]), m[1]);
        else if ((m = d.match(/^(\d\d)–(\d\d) (\w{3}) (20\d\d)$/))) { start = iso(m[4], mon(m[3]), m[1]); end = iso(m[4], mon(m[3]), m[2]); }
        else continue;
        const fee = (L[i + 3] || '').match(/^£(\d+)$/);
        sess({ id: slug(t[0], t[1] === 'full' ? null : t[1], 'bath', start, 'ruh'), courseId: t[0], variant: t[1], provider: P, city: 'Bath', region: 'UK', country: 'GB',
          venue: 'Royal United Hospital, Bath', venueNote: 'the page names the hospital as course centre', start, end,
          priceFrom: fee ? +fee[1] : null, currency: 'GBP', priceNote: fee ? `external cost on the page ("${L[i + 3]}")` : undefined,
          src: u, quote: `${L[i]} | ${d}`, sourceKind: 'RUH Bath course dates, costs and availability table',
          sessionNote: t[0] === 'apls' ? 'APLS (ALSG) course; the page: "APLS is a three-day course combining e-learning and face-to-face training"' : (t[1] === 'e-als' ? 'e-ALS: e-learning plus this one face-to-face day' : undefined) });
      }
    }
  }

  /* ================= RCOG Basic Practical Skills and ROBuST: one EventsAir page per course (linked from rcog.org.uk upcoming events) ================= */
  {
    const E = 'https://rcog.eventsair.com/', P = 'Royal College of Obstetricians and Gynaecologists (RCOG)';
    const PL = [ /* venue text -> place */
      [/Pune, Maharashtra/, { city: 'Pune', region: 'MH', country: 'IN' }], [/Abu Dhabi/, { city: 'Abu Dhabi', region: 'AE', country: 'AE' }],
      [/Sheffield/, { city: 'Sheffield', region: 'UK', country: 'GB' }], [/Nottingham/, { city: 'Nottingham', region: 'UK', country: 'GB' }],
      [/County Durham/, { city: 'Bishop Auckland', region: 'UK', country: 'GB' }], [/^In-person \| RCOG, London$/, { city: 'London', region: 'UK', country: 'GB' }]
    ];
    const pages = ['basic-practical-skills-course-symbiosis-centre-for-health-skills-schs-india-8-january-2027', 'bps-january-2027',
      'rcog-basic-practical-skills-course-nottingham-university-hospitals-nhs-trust', 'rcog-assisted-birth-simulation-training-robust-corniche-hospital',
      'rcog-assisted-birth-simulation-training-robust-symbiosis-centre-for-health-skills-schs-india-09-january-2027', 'robust-nhs-health-education-england-north-east-april-2027',
      'robust-sheffield-teaching-hospitals-nhs-foundation-trust-19-february-2027', 'robust-symbiosis-centre-for-health-skills-schs'];
    const used = new Set();
    for (const pg of pages) {
      const u = E + pg; if (!need(u)) continue;
      const L = lines(u);
      const bps = /Basic Practical Skills/i.test(L[0]), courseId = bps ? 'rcog-basic-practical-skills' : 'rcog-robust';
      const di = L.findIndex(l => /^\w+day \d{1,2}( OR \w+day \d{1,2})? \w+ 20\d\d$/.test(l)); if (di < 0) { warn('rcog: no date ' + u); continue; }
      const vl = L.find(l => /^Venue \| /.test(l)) || (L[di + 1] && /^In-person \| /.test(L[di + 1]) ? L[di + 1] : null);
      if (!vl) { warn('rcog: no venue ' + u); continue; }
      const pl = PL.find(([re]) => re.test(vl)); if (!pl) { warn('rcog: place not known ' + vl); continue; }
      const m = L[di].match(/^\w+day (\d{1,2})(?: OR \w+day (\d{1,2}))? (\w+) (20\d\d)$/);
      const one = bps ? L.find(l => /^This one-day course/.test(l)) : null;
      if (bps && !one) { warn('rcog: BPS length not stated ' + u); continue; }
      used.add(courseId);
      for (const d of [m[1], m[2]].filter(Boolean)) {
        const start = iso(m[4], mon(m[3]), d);
        sess({ id: slug(courseId, pl[1].city, start), courseId, provider: P, ...pl[1], venue: vl.replace(/^(Venue|In-person) \| /, ''), start, end: start,
          src: u, quote: `${L[di]} | ${vl}${one ? ' | This one-day course' : ''}`, sourceKind: 'RCOG course page (EventsAir)',
          ...(m[2] ? { sessionNote: 'the page offers two one-day dates: "' + L[di] + '"' } : {}) });
      }
    }
    if (used.has('rcog-basic-practical-skills')) course({ id: 'rcog-basic-practical-skills', name: 'RCOG Basic Practical Skills in Obstetrics and Gynaecology',
      providers: [{ name: P, url: 'https://www.rcog.org.uk/upcoming-events-and-courses/', verified: true }], countries: ['GB', 'IN'], typicalLength: '1 day (some centres run 2 days)',
      notes: 'Hands-on course for ST1–2 trainees: instrument handling, knots and suturing, hysteroscopy, perineal repair, laparoscopy, opening and closing the abdomen; needed for progression to ST3.' });
    if (used.has('rcog-robust')) course({ id: 'rcog-robust', name: 'RCOG Assisted Birth Simulation Training (ROBuST)',
      providers: [{ name: P, url: 'https://www.rcog.org.uk/upcoming-events-and-courses/', verified: true }], countries: ['GB', 'IN', 'AE'], typicalLength: '1 day',
      notes: 'Practical course in all methods of assisted vaginal birth (non-rotational and rotational), with lectures, hands-on workshops and small-group discussion toward the RCOG OSATS competencies.' });
  }

  /* ================= University Hospitals Birmingham: course pages in the UHB Charity shop (hospitalcharity.org/products/...) ================= */
  {
    const H = 'https://hospitalcharity.org/products/', P = 'University Hospitals Birmingham NHS Foundation Trust (UHB)';
    const used = new Set();
    const put = (courseId, start, end, venue, src, quote, extra = {}) => { used.add(courseId);
      sess({ id: slug(courseId, 'birmingham', start, 'uhb'), courseId, provider: P, city: 'Birmingham', region: 'UK', country: 'GB', venue, start, end, src, quote,
        sourceKind: 'UHB Charity course booking page', ...extra }); };
    /* Core Surgical Skills Programme, Section 3: "Future Dates" list, date then site */
    let u = H + 'core-surgical-skills-programme-section-3';
    if (need(u)) { const L = lines(u), f = L.indexOf('Future Dates');
      const SITE = { BHH: 'Birmingham Heartlands Hospital', IMCEN: 'IMCEN, Queen Elizabeth Hospital Birmingham site' };
      for (let i = f + 1; f > 0 && i < L.length - 1 && !/^Contact/.test(L[i]); i++) {
        const m = L[i].match(/^(\d\d) (\w{3}) (20\d\d)$/); if (!m || !SITE[L[i + 1]]) continue;
        const d = iso(m[3], mon(m[2]), m[1]);
        put('uhb-core-surgical-skills-section-3', d, d, SITE[L[i + 1]], u, `Core Surgical Skills Programme - Section 3 | Future Dates | ${L[i]} | ${L[i + 1]}`,
          { venueNote: `the page gives the site as "${L[i + 1]}"`, sessionNote: 'open to resident doctors involved in or interested in surgery (page)' }); } }
    /* Surgical Sculpture Constructive Neck Course */
    u = H + 'west-midlands-surgical-sculpture-constructive-neck-course';
    if (need(u)) { const L = lines(u), v = L.find(l => /^ENT Sim Suite/.test(l));
      for (const l of L) { const m = plain(l).match(/^\w+day (\d{1,2})(?:st|nd|rd|th)-\w+day (\d{1,2})(?:st|nd|rd|th) (\w+) (20\d\d)$/); if (!m || !v) continue;
        put('uhb-constructive-neck-course', iso(m[4], mon(m[3]), m[1]), iso(m[4], mon(m[3]), m[2]), v, u, `${l} | ${v}`, { priceFrom: 50, currency: 'GBP', priceNote: 'page price "£50.00" (lowest booking option)' }); } }
    /* LeNSS ophthalmology simulation */
    u = H + 'lenss-leadership-non-technical-skills-simulation-human-factors-in-ophthalmology';
    if (need(u)) { const L = lines(u), d = L.find(l => /^Date: /.test(l)), loc = L.find(l => /^Location: /.test(l));
      const m = d && plain(d).match(/^Date: (\d{1,2})(?:st|nd|rd|th) (\w+) (20\d\d)$/);
      if (m && loc) { const x = iso(m[3], mon(m[2]), m[1]); put('uhb-lenss-ophthalmology', x, x, loc.replace(/^Location: /, ''), u, `${d} | ${loc}`, { priceFrom: 261.97, currency: 'GBP', priceNote: 'page price "£261.97"' }); } }
    /* RCOG Basic Practical Skills at Heartlands */
    u = H + 'basic-practical-skills-course-bps';
    if (need(u)) { const L = lines(u), d = L.find(l => /^Date: /.test(l)), loc = L.find(l => /^Location: /.test(l));
      const m = d && plain(d).match(/^Date: (\d{1,2})(?:st|nd|rd|th) (\w+) (20\d\d)$/);
      if (m && loc && L.some(l => /full one-day programme/.test(l))) { const x = iso(m[3], mon(m[2]), m[1]);
        put('rcog-basic-practical-skills', x, x, loc.replace(/^Location: /, ''), u, `${d} | ${loc} | full one-day programme`, { priceFrom: 550, currency: 'GBP', priceNote: 'page price "£550.00"' }); } }
    /* Queen Elizabeth echocardiography and POCUS course (FUSIC) */
    u = H + 'queen-elizabeth-echocardiography-and-point-of-care-ultrasound-course-13th-14th-january-2027';
    if (need(u)) { const L = lines(u), t = L.find(l => /^Queen Elizabeth Echocardiography and Point of Care Ultrasound Course \d.*20\d\d$/.test(l));
      const m = t && plain(t).match(/(\d{1,2})(?:st|nd|rd|th)-(\d{1,2})(?:st|nd|rd|th) (\w+) (20\d\d)$/);
      if (m) put('uhb-qe-echo-pocus', iso(m[4], mon(m[3]), m[1]), iso(m[4], mon(m[3]), m[2]), 'Queen Elizabeth Hospital Birmingham', u,
        `${t} | Day 1 - Echocardiography (FUSIC Heart)`, { venueNote: 'the page names the course after Queen Elizabeth Hospital; no room given', priceFrom: 250, currency: 'GBP', priceNote: 'page price "£250.00"' }); }
    /* Birmingham Neuro-Ophthalmology Afferent & Efferent course */
    u = H + 'neuroopthbirm';
    if (need(u)) { const L = lines(u), t = L.find(l => /^The Birmingham Afferent & Efferent Course /.test(l));
      const m = t && plain(t).match(/(\d{1,2})(?:st|nd|rd|th) ?-\w+day (\d{1,2})(?:st|nd|rd|th) (\w+) (20\d\d)$/);
      if (m) put('uhb-neuro-ophthalmology-afferent-efferent', iso(m[4], mon(m[3]), m[1]), iso(m[4], mon(m[3]), m[2]), null, u, t,
        { venueNote: 'the page does not name the venue', priceFrom: 230, currency: 'GBP', priceNote: 'page price "£230" (Afferent day, doctors)' }); }
    const uc = (id, name, len, notes, url) => { if (used.has(id)) course({ id, name, providers: [{ name: P, url: H + url, verified: true }], countries: ['GB'], typicalLength: len, notes }); };
    uc('uhb-core-surgical-skills-section-3', 'Core Surgical Skills Programme, Section 3: surgical simulation day (UHB)', '1 day', 'Full-day high-fidelity simulation around six common surgical scenarios plus supervised skills stations, aligned to the core surgical curriculum.', 'core-surgical-skills-programme-section-3');
    uc('uhb-constructive-neck-course', 'Surgical Sculpture Constructive Neck Course (UHB, head and neck simulation)', '2 days', 'Cadaver-free neck anatomy course: candidates build an anatomical model of the neck, taught by consultant surgeons.', 'west-midlands-surgical-sculpture-constructive-neck-course');
    uc('uhb-lenss-ophthalmology', 'LeNSS: Leadership and Non-Technical Skills Simulation in Ophthalmology (UHB)', '1 day', 'High-fidelity simulation on leadership and non-technical skills in ophthalmology practice.', 'lenss-leadership-non-technical-skills-simulation-human-factors-in-ophthalmology');
    uc('uhb-qe-echo-pocus', 'Queen Elizabeth Echocardiography and Point of Care Ultrasound Course (FUSIC Heart, Lung, Abdo, DVT; UHB)', '2 days', 'Day 1 focused echocardiography (FUSIC Heart); day 2 lung, abdominal and DVT ultrasound (FUSIC and FAMUS).', 'queen-elizabeth-echocardiography-and-point-of-care-ultrasound-course-13th-14th-january-2027');
    uc('uhb-neuro-ophthalmology-afferent-efferent', 'Birmingham Neuro-Ophthalmology Afferent and Efferent Course (UHB)', '2 days', 'Two-day neuro-ophthalmology teaching course (afferent day, efferent day).', 'neuroopthbirm');
  }

  /* ================= Thames Valley Air Ambulance education centre: Tickettailor box office (the charity's own event list) ================= */
  {
    const u = 'https://www.tickettailor.com/events/thamesvalleyairambulance', P = 'Thames Valley Air Ambulance (education centre)';
    if (need(u)) {
      const L = lines(u), seen = new Set();
      for (let i = 0; i < L.length - 1; i++) {
        if (!/^(Thames Valley|TVAA) - Trauma Team Leader Course/.test(L[i])) continue;
        const m = L[i + 1].match(/^\w{3} (\d{1,2}) (\w{3}) (20\d\d) [\d:]+ [AP]M - \w{3} (\d{1,2}) (\w{3}) (20\d\d) /); if (!m) continue;
        const start = iso(m[3], mon(m[2]), m[1]), end = iso(m[6], mon(m[5]), m[4]); if (seen.has(start)) continue; seen.add(start);
        const venue = L.find((l, j) => j > i && /Education Centre, HP14 3SX$/.test(l));
        sess({ id: slug('tvaa-trauma-team-leader', 'stokenchurch', start), courseId: 'tvaa-trauma-team-leader', provider: P, city: 'Stokenchurch', region: 'UK', country: 'GB',
          venue: venue || 'Thames Valley Air Ambulance Education Centre, HP14 3SX', venueNote: 'HP14 3SX is Stokenchurch, Buckinghamshire', start, end,
          seatsStatus: L.slice(i + 2, i + 5).some(l => /waiting list/i.test(l)) ? 'waitlist' : null, src: u, quote: `${L[i]} | ${L[i + 1]}`,
          sourceKind: "Thames Valley Air Ambulance's Tickettailor event list" });
      }
      if (seen.size) course({ id: 'tvaa-trauma-team-leader', name: 'Trauma Team Leader Course (Thames Valley Air Ambulance)',
        providers: [{ name: P, url: u, verified: true }], countries: ['GB'], typicalLength: '2 days', notes: 'Two-day trauma team leadership course at the TVAA pre-hospital education centre.' });
    }
  }

  /* ================= University of Auckland short courses (Canvas catalogue course pages; found from the site's sitemap) =================
     EMAC at the Simulation Centre for Patient Safety (SCPS); suturing, perineal repair and OASIS workshops at the Auckland Clinical Skills Centre (ACSC). */
  {
    const B = 'https://shortcourses.auckland.ac.nz/courses/', P = 'Waipapa Taumata Rau, University of Auckland (short courses)';
    const PAGES = [
      ['effective-management-of-anaesthetic-crises-emac-march-2027', 'uoa-emac'], ['effective-management-of-anaesthetic-crises-emac-june-2027', 'uoa-emac'],
      ['effective-management-of-anaesthetic-crises-emac-october-2027', 'uoa-emac'], ['effective-management-of-anaesthetic-crises-emac-november-2027', 'uoa-emac'],
      ['effective-management-of-anaesthetic-crises-emac-december-2027', 'uoa-emac'],
      ['suturing-course-wound-repair-2027', 'uoa-suturing-wound-repair'], ['suturing-course-wound-repair-may-2027', 'uoa-suturing-wound-repair'],
      ['suturing-course-wound-repair-august-2027', 'uoa-suturing-wound-repair'],
      ['perineal-repair-2027', 'uoa-perineal-repair'], ['perineal-repair-2027-june', 'uoa-perineal-repair'], ['perineal-repair-2027-august', 'uoa-perineal-repair'],
      ['obstetric-anal-sphincter-injury-workshop-2027', 'uoa-oasis-workshop']
    ];
    const used = new Set();
    for (const [pg, courseId] of PAGES) {
      const u = B + pg; if (!need(u)) continue;
      const L = lines(u), ti = L.findIndex(l => /2027/.test(l) && L[L.indexOf(l) - 1] === 'Course'); if (ti < 0) { warn('uoa: no title ' + u); continue; }
      const d = L[ti + 1]; let m, start, end;
      if ((m = d.match(/^(\d{1,2}) (\w{3}) (20\d\d) - (\d{1,2}) (\w{3}) (20\d\d)$/))) { start = iso(m[3], mon(m[2]), m[1]); end = iso(m[6], mon(m[5]), m[4]); }
      else if ((m = d.match(/^(\d{1,2}) (\w{3}) (20\d\d)$/))) start = end = iso(m[3], mon(m[2]), m[1]);
      else { warn('uoa: date not parsed ' + d); continue; }
      if (!L.some(l => /^Modality ?: In-person/.test(l))) { warn('uoa: not in person ' + u); continue; }
      const price = (L[ti + 3] || '').match(/^\$([\d,]+) Enrol$/), spots = (L[ti + 2] || '').match(/^Spots remaining: (\d+)$/);
      const emac = courseId === 'uoa-emac';
      used.add(courseId);
      sess({ id: slug(courseId, 'auckland', start), courseId, provider: P, city: 'Auckland', region: 'Auckland', country: 'NZ',
        venue: emac ? 'Simulation Centre for Patient Safety (SCPS), Grafton Campus, University of Auckland' : 'Auckland Clinical Skills Centre (ACSC), University of Auckland',
        venueNote: emac ? 'EMAC runs at SCPS, Grafton (University of Auckland EMAC pages)' : 'the page refers enquiries to the ACSC; no room given',
        start, end, priceFrom: price ? +price[1].replace(/,/g, '') : null, currency: 'NZD', priceNote: price ? `page price "$${price[1]}" (incl. GST)` : undefined,
        seatsStatus: spots ? (+spots[1] > 0 ? 'open' : 'full') : null, src: u, quote: `${L[ti]} | ${d}`, sourceKind: 'University of Auckland short course page' });
    }
    const uc = (id, name, len, notes, url) => { if (used.has(id)) course({ id, name, providers: [{ name: P, url: B + url, verified: true }], countries: ['NZ'], typicalLength: len, notes }); };
    uc('uoa-emac', 'EMAC: Effective Management of Anaesthetic Crises (Auckland SCPS)', '3 days', 'ANZCA EMAC course: simulation-based crisis management, non-technical and teamwork skills for anaesthetists, at the University of Auckland Simulation Centre for Patient Safety.', 'effective-management-of-anaesthetic-crises-emac-march-2027');
    uc('uoa-suturing-wound-repair', 'Suturing Course: Wound Repair (Auckland Clinical Skills Centre)', '1 day', 'Hands-on suturing and wound repair workshop for doctors needing revision, junior doctors, nurses and midwives.', 'suturing-course-wound-repair-2027');
    uc('uoa-perineal-repair', 'Perineal Repair workshop (Auckland Clinical Skills Centre)', '1 day', 'Workshop for doctors practising obstetrics who repair perineal tears; limited to 16, NZ trainees have priority.', 'perineal-repair-2027');
    uc('uoa-oasis-workshop', 'Obstetric Anal Sphincter Injury (OASIS) Workshop (Auckland Clinical Skills Centre)', '1 day', 'One-day hands-on workshop on recognising and repairing obstetric anal sphincter injuries.', 'obstetric-anal-sphincter-injury-workshop-2027');
  }

  return { courses, sessions };
};
